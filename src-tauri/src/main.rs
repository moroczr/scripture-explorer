#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bible;
mod downloads;
mod notes;

use rusqlite::Connection;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
};
use tauri::Manager;

type CommandResult<T> = Result<T, String>;

fn message(error: impl std::fmt::Display) -> String {
    error.to_string()
}

struct Store {
    bible_directory: PathBuf,
    database: Mutex<Connection>,
}

impl Store {
    fn open(
        directory: &Path,
        bible_directory: PathBuf,
    ) -> Result<Self, Box<dyn std::error::Error>> {
        fs::create_dir_all(directory)?;
        fs::create_dir_all(&bible_directory)?;
        let database = Connection::open(directory.join("scripture-explorer.sqlite3"))?;
        database.execute_batch(
            "CREATE TABLE IF NOT EXISTS app_state (
                key TEXT PRIMARY KEY NOT NULL,
                value TEXT NOT NULL
            );",
        )?;
        Ok(Self {
            bible_directory,
            database: Mutex::new(database),
        })
    }

    fn db(&self) -> CommandResult<MutexGuard<'_, Connection>> {
        self.database
            .lock()
            .map_err(|_| "Could not open app data.".into())
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let directory = app.path().app_data_dir()?;
            let bibles = app.path().home_dir()?.join(".verse-database");
            app.manage(Store::open(&directory, bibles)?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bible::load_bible_settings,
            bible::set_bible_enabled,
            bible::set_default_bible,
            bible::books,
            bible::verses,
            bible::bible_search_data,
            downloads::fetch_bible_catalog,
            downloads::download_bible,
            notes::load_notes,
            notes::save_notes
        ])
        .run(tauri::generate_context!())
        .expect("Scripture Explorer could not start");
}
