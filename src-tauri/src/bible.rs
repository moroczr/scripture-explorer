use super::{message, CommandResult, Store};
use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    path::{Path, PathBuf},
};
use tauri::State;

#[derive(Clone, Serialize)]
pub struct Book {
    id: String,
    name: String,
    chapters: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    abbreviation: Option<String>,
    #[serde(rename = "alternateName", skip_serializing_if = "Option::is_none")]
    alternate_name: Option<String>,
}

#[derive(Serialize)]
pub struct Verse {
    verse: u32,
    text: String,
}

#[derive(Serialize)]
pub struct BibleData {
    books: Vec<Book>,
    verses: Vec<(String, u32, u32, String)>,
}

struct InstalledBible {
    id: String,
    name: String,
    path: PathBuf,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BibleEdition {
    id: String,
    name: String,
    file_name: String,
    enabled: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BibleSettings {
    databases: Vec<BibleEdition>,
    default_id: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct BiblePreferences {
    enabled_ids: Option<HashSet<String>>,
    default_id: Option<String>,
}

pub(super) fn language_folder(name: &str) -> bool {
    (2..=3).contains(&name.len()) && name.bytes().all(|byte| byte.is_ascii_lowercase())
}

fn bible_files(directory: &Path) -> CommandResult<Vec<PathBuf>> {
    let mut paths = Vec::new();
    for entry in fs::read_dir(directory).map_err(message)? {
        let entry = entry.map_err(message)?;
        let path = entry.path();
        if entry.file_type().map_err(message)?.is_file()
            && path.extension().is_some_and(|ext| ext == "sqlite3")
        {
            paths.push(path);
        }
    }
    paths.sort_unstable();
    Ok(paths)
}

fn installed_bibles(root: &Path) -> CommandResult<Vec<InstalledBible>> {
    let mut direct = bible_files(root)?;
    for entry in fs::read_dir(root).map_err(message)? {
        let entry = entry.map_err(message)?;
        if entry.file_type().map_err(message)?.is_dir()
            && entry.file_name().to_str().is_some_and(language_folder)
        {
            direct.extend(bible_files(&entry.path())?);
        }
    }
    direct.sort_unstable();

    let mut installed = BTreeMap::new();
    for path in direct {
        let Some(id) = path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .filter(|id| valid_translation_id(id))
        else {
            continue;
        };
        let name = open_bible_file(&path).and_then(|db| {
            db.query_row("SELECT name FROM translations WHERE id = ?1", [id], |row| {
                row.get::<_, String>(0)
            })
        });
        if let Ok(name) = name {
            installed
                .entry(id.to_ascii_lowercase())
                .or_insert(InstalledBible {
                    id: id.into(),
                    name,
                    path,
                });
        }
    }

    // Lighthouse registers imports in its own workspace database. Their edition IDs
    // are also in the shared files, including files that contain several translations.
    let imported = root.join("imported");
    if imported
        .symlink_metadata()
        .is_ok_and(|entry| entry.is_dir())
    {
        for path in bible_files(&imported)? {
            if let Ok(editions) = open_bible_file(&path)
                .map_err(message)
                .and_then(|db| validate_editions(&db))
            {
                for (id, name) in editions {
                    installed
                        .entry(id.to_ascii_lowercase())
                        .or_insert_with(|| InstalledBible {
                            id,
                            name,
                            path: path.clone(),
                        });
                }
            }
        }
    }
    let mut editions: Vec<_> = installed.into_values().collect();
    editions.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(editions)
}

pub(super) fn is_installed(root: &Path, id: &str) -> CommandResult<bool> {
    Ok(installed_bibles(root)?
        .iter()
        .any(|edition| edition.id.eq_ignore_ascii_case(id)))
}

impl Store {
    fn open_bible(&self, translation: &str) -> CommandResult<Connection> {
        if !valid_translation_id(translation) {
            return Err("Invalid Bible translation ID.".into());
        }
        let edition = installed_bibles(&self.bible_directory)?
            .into_iter()
            .find(|edition| edition.id == translation)
            .ok_or("This translation is not installed.")?;
        open_bible_file(&edition.path).map_err(message)
    }
}

fn preferences(db: &Connection) -> CommandResult<BiblePreferences> {
    let json: Option<String> = db
        .query_row(
            "SELECT value FROM app_state WHERE key = 'bible_preferences'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(message)?;
    match json {
        Some(json) => serde_json::from_str(&json).map_err(message),
        None => Ok(BiblePreferences {
            enabled_ids: None,
            default_id: Some("WEBP".into()),
        }),
    }
}

fn settings(installed: Vec<InstalledBible>, preferences: &BiblePreferences) -> BibleSettings {
    let databases: Vec<_> = installed
        .into_iter()
        .map(|edition| BibleEdition {
            enabled: preferences
                .enabled_ids
                .as_ref()
                .is_none_or(|ids| ids.contains(&edition.id.to_ascii_lowercase())),
            file_name: edition
                .path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
            id: edition.id,
            name: edition.name,
        })
        .collect();
    let default_id = databases
        .iter()
        .find(|edition| edition.enabled && preferences.default_id.as_ref() == Some(&edition.id))
        .or_else(|| databases.iter().find(|edition| edition.enabled))
        .map(|edition| edition.id.clone());
    BibleSettings {
        databases,
        default_id,
    }
}

fn save_preferences(db: &Connection, settings: BibleSettings) -> CommandResult<BibleSettings> {
    let preferences = BiblePreferences {
        enabled_ids: Some(
            settings
                .databases
                .iter()
                .filter(|edition| edition.enabled)
                .map(|edition| edition.id.to_ascii_lowercase())
                .collect(),
        ),
        default_id: settings.default_id.clone(),
    };
    db.execute(
        "INSERT INTO app_state VALUES ('bible_preferences', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [serde_json::to_string(&preferences).map_err(message)?],
    )
    .map_err(message)?;
    Ok(settings)
}

#[tauri::command]
pub fn load_bible_settings(store: State<'_, Store>) -> CommandResult<BibleSettings> {
    let db = store.db()?;
    Ok(settings(
        installed_bibles(&store.bible_directory)?,
        &preferences(&db)?,
    ))
}

pub(super) fn set_enabled(store: &Store, id: &str, enabled: bool) -> CommandResult<BibleSettings> {
    let db = store.db()?;
    let installed = installed_bibles(&store.bible_directory)?;
    let edition = installed
        .iter()
        .find(|edition| edition.id.eq_ignore_ascii_case(id))
        .ok_or("This translation is not installed.")?;
    let mut preferences = preferences(&db)?;
    let ids = preferences.enabled_ids.get_or_insert_with(|| {
        installed
            .iter()
            .map(|edition| edition.id.to_ascii_lowercase())
            .collect()
    });
    if enabled {
        ids.insert(edition.id.to_ascii_lowercase());
    } else {
        ids.remove(&edition.id.to_ascii_lowercase());
    }
    save_preferences(&db, settings(installed, &preferences))
}

#[tauri::command]
pub fn set_bible_enabled(
    store: State<'_, Store>,
    id: String,
    enabled: bool,
) -> CommandResult<BibleSettings> {
    set_enabled(&store, &id, enabled)
}

#[tauri::command]
pub fn set_default_bible(store: State<'_, Store>, id: String) -> CommandResult<BibleSettings> {
    let db = store.db()?;
    let mut preferences = preferences(&db)?;
    preferences.default_id = Some(id.clone());
    let resolved = settings(installed_bibles(&store.bible_directory)?, &preferences);
    if resolved.default_id.as_ref() != Some(&id) {
        return Err("Enable this translation before setting it as the default.".into());
    }
    save_preferences(&db, resolved)
}

// Bible schema queries and verse markup cleanup from Lighthouse Media Center.
pub(super) fn valid_translation_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
}

pub(super) fn open_bible_file(path: &Path) -> rusqlite::Result<Connection> {
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    db.pragma_update(None, "trusted_schema", false)?;
    Ok(db)
}

fn read_books(db: &Connection, translation: &str) -> CommandResult<Vec<Book>> {
    let sql = "SELECT b.id, b.name, b.chapters, NULLIF(a.hungarian_abbreviation, ''),
                      NULLIF(a.source_book_name, b.name)
               FROM books b LEFT JOIN book_aliases a ON a.translation = b.translation AND a.book = b.id
               WHERE b.translation = ?1 ORDER BY b.position";
    let mut statement = db.prepare(sql).map_err(message)?;
    let rows = statement
        .query_map([translation], |row| {
            Ok(Book {
                id: row.get(0)?,
                name: row.get(1)?,
                chapters: row.get(2)?,
                abbreviation: row.get(3)?,
                alternate_name: row.get(4)?,
            })
        })
        .map_err(message)?;
    rows.collect::<Result<_, _>>().map_err(message)
}

fn verse_text(text: String) -> String {
    if !text.contains('<') {
        return text;
    }

    // The source places section headings inside some verse records.
    let mut remaining = text.as_str();
    let mut plain = String::with_capacity(text.len());
    while let Some((before, after)) = remaining.split_once("<TS>") {
        plain.push_str(before);
        match after.split_once("<Ts>") {
            Some((_, verse)) => remaining = verse,
            None => {
                remaining = after;
                break;
            }
        }
    }
    plain.push_str(remaining);
    plain
        .replace("<CL>", "\n")
        .replace("<CM>", "\n")
        .replace("<FI>", "")
        .replace("<Fi>", "")
        .replace("<Ts>", "")
        .trim()
        .to_owned()
}

#[tauri::command]
pub fn books(store: State<'_, Store>, translation: String) -> CommandResult<Vec<Book>> {
    read_books(&store.open_bible(&translation)?, &translation)
}

#[tauri::command]
pub fn verses(
    store: State<'_, Store>,
    translation: String,
    book: String,
    chapter: u32,
) -> CommandResult<Vec<Verse>> {
    let db = store.open_bible(&translation)?;
    let mut statement = db.prepare(
        "SELECT verse, text FROM verses WHERE translation = ?1 AND book = ?2 AND chapter = ?3 ORDER BY verse"
    ).map_err(message)?;
    let rows = statement
        .query_map(params![translation, book, chapter], |row| {
            Ok(Verse {
                verse: row.get(0)?,
                text: verse_text(row.get(1)?),
            })
        })
        .map_err(message)?;
    rows.collect::<Result<_, _>>().map_err(message)
}

#[tauri::command]
pub async fn bible_search_data(
    store: State<'_, Store>,
    translation: String,
) -> CommandResult<BibleData> {
    let db = store.open_bible(&translation)?;
    let books = read_books(&db, &translation)?;
    let mut statement = db
        .prepare(
            "SELECT v.book, v.chapter, v.verse, v.text
             FROM verses v JOIN books b ON b.translation = v.translation AND b.id = v.book
             WHERE v.translation = ?1 ORDER BY b.position, v.chapter, v.verse",
        )
        .map_err(message)?;
    let rows = statement
        .query_map([&translation], |row| {
            Ok((
                row.get(0)?,
                row.get(1)?,
                row.get(2)?,
                verse_text(row.get(3)?),
            ))
        })
        .map_err(message)?;
    let verses = rows.collect::<Result<_, _>>().map_err(message)?;
    Ok(BibleData { books, verses })
}

pub(super) fn validate_editions(target: &Connection) -> CommandResult<Vec<(String, String)>> {
    let mut statement = target
        .prepare("SELECT id, name FROM translations ORDER BY id")
        .map_err(message)?;
    let editions = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(message)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(message)?;
    let mut ids = HashSet::new();
    for (id, name) in &editions {
        let books = read_books(target, id)?;
        let has_verses = target.query_row(
            "SELECT EXISTS(SELECT 1 FROM verses v JOIN books b ON b.translation = v.translation AND b.id = v.book
                WHERE v.translation = ?1 AND v.chapter BETWEEN 1 AND b.chapters AND v.verse > 0 AND length(v.text) > 0)",
            [id], |row| row.get::<_, bool>(0),
        ).map_err(message)?;
        if !valid_translation_id(id)
            || !ids.insert(id.to_ascii_lowercase())
            || name.trim().is_empty()
            || books.is_empty()
            || !has_verses
        {
            return Err("This file does not contain valid Bible editions.".into());
        }
    }
    if editions.is_empty() {
        return Err(
            "This file does not contain any editions in the Lighthouse Media Center Bible schema."
                .into(),
        );
    }
    Ok(editions)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write_edition(path: &Path, id: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        let db = Connection::open(path).unwrap();
        db.execute_batch(
            "CREATE TABLE translations (id TEXT, name TEXT);
             CREATE TABLE books (translation TEXT, id TEXT, name TEXT, chapters INTEGER, position INTEGER);
             CREATE TABLE book_aliases (translation TEXT, book TEXT, source_book_name TEXT, hungarian_abbreviation TEXT);
             CREATE TABLE verses (translation TEXT, book TEXT, chapter INTEGER, verse INTEGER, text TEXT);",
        ).unwrap();
        db.execute("INSERT INTO translations VALUES (?1, 'Edition')", [id])
            .unwrap();
        db.execute("INSERT INTO books VALUES (?1, 'JOH', 'János', 21, 1)", [id])
            .unwrap();
        db.execute(
            "INSERT INTO book_aliases VALUES (?1, 'JOH', 'John', 'Jn')",
            [id],
        )
        .unwrap();
        db.execute(
            "INSERT INTO verses VALUES (?1, 'JOH', 3, 16, '<TS>Cím<Ts>Szöveg<CL>Folytatás')",
            [id],
        )
        .unwrap();
    }

    #[test]
    fn reads_lighthouse_files_and_keeps_app_preferences_independent() {
        let sandbox = tempfile::tempdir().unwrap();
        let root = sandbox.path().join(".verse-database");
        let private = sandbox.path().join("explorer");
        let downloaded = root.join("hu/H_Test.sqlite3");
        let imported = root.join("imported/4c4ae.sqlite3");
        write_edition(&downloaded, "H_Test");
        write_edition(&imported, "Local_Edition");
        {
            let store = Store::open(&private, root.clone()).unwrap();
            let books = read_books(&store.open_bible("H_Test").unwrap(), "H_Test").unwrap();
            assert_eq!(books[0].abbreviation.as_deref(), Some("Jn"));
            assert_eq!(books[0].alternate_name.as_deref(), Some("John"));
            assert!(is_installed(&root, "Local_Edition").unwrap());
            assert_eq!(
                set_enabled(&store, "H_Test", false)
                    .unwrap()
                    .default_id
                    .as_deref(),
                Some("Local_Edition")
            );
        }
        let store = Store::open(&private, root.clone()).unwrap();
        let db = store.db().unwrap();
        let result = settings(installed_bibles(&root).unwrap(), &preferences(&db).unwrap());
        assert!(
            !result
                .databases
                .iter()
                .find(|edition| edition.id == "H_Test")
                .unwrap()
                .enabled
        );
        assert!(downloaded.is_file() && imported.is_file());
        assert_eq!(
            verse_text("<TS>Cím<Ts>Szöveg<CL>Folytatás".into()),
            "Szöveg\nFolytatás"
        );
    }
}
