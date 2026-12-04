use super::{message, CommandResult, Store};
use rusqlite::{Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Reference {
    translation: String,
    book: String,
    chapter: u32,
    verse: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    end_verse: Option<u32>,
}

#[derive(Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum NoteItem {
    Text {
        id: String,
        text: String,
    },
    Scripture {
        id: String,
        reference: Reference,
        label: String,
        excerpt: String,
    },
}

#[derive(Deserialize, Serialize)]
pub struct Note {
    id: String,
    title: String,
    items: Vec<NoteItem>,
}

#[tauri::command]
pub fn load_notes(store: State<'_, Store>) -> CommandResult<Vec<Note>> {
    let db = store.db()?;
    load_document(&db)
}

fn load_document(db: &Connection) -> CommandResult<Vec<Note>> {
    let stored: Option<String> = db
        .query_row(
            "SELECT value FROM app_state WHERE key = 'notes'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(message)?;
    match stored {
        Some(text) => serde_json::from_str(&text).map_err(message),
        None => Ok(Vec::new()),
    }
}

#[tauri::command]
pub fn save_notes(store: State<'_, Store>, notes: Vec<Note>) -> CommandResult<()> {
    let db = store.db()?;
    save_document(&db, &notes)
}

fn save_document(db: &Connection, notes: &[Note]) -> CommandResult<()> {
    let json = serde_json::to_string(notes).map_err(message)?;
    db.execute(
        "INSERT INTO app_state VALUES ('notes', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [json],
    )
    .map_err(message)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn notebook_reopens_with_note_order_and_mixed_entry_order() {
        let temp = tempfile::tempdir().unwrap();
        let data = temp.path().join("explorer");
        let bibles = temp.path().join(".verse-database");
        let notes = json!([
            {
                "id": "second", "title": "Gospel study", "items": [
                    {
                        "kind": "scripture", "id": "ref", "label": "John 3:16–18", "excerpt": "Verse text",
                        "reference": {"translation": "WEBP", "book": "JOH", "chapter": 3, "verse": 16, "endVerse": 18}
                    },
                    {"kind": "text", "id": "text", "text": "Study entry"}
                ]
            },
            {"id": "first", "title": "Earlier note", "items": []}
        ]);
        {
            let store = Store::open(&data, bibles.clone()).unwrap();
            let document: Vec<Note> = serde_json::from_value(notes.clone()).unwrap();
            save_document(&store.db().unwrap(), &document).unwrap();
        }
        let store = Store::open(&data, bibles).unwrap();
        let saved = load_document(&store.db().unwrap()).unwrap();
        assert_eq!(serde_json::to_value(saved).unwrap(), notes);
    }
}
