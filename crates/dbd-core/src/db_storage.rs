//! Stores DBDesigner model XML inside a SQLite database.

use rusqlite::{params, Connection};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct StoredModelInfo {
    pub name: String,
    pub updated_at: String,
}

const TABLE_SQL: &str = "CREATE TABLE IF NOT EXISTS dbd_models (\
    name TEXT PRIMARY KEY, xml TEXT NOT NULL, updated_at TEXT NOT NULL)";

fn open(path: &str) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| format!("open {path}: {e}"))?;
    conn.execute_batch(TABLE_SQL).map_err(|e| e.to_string())?;
    Ok(conn)
}

/// Inserts or replaces a model in the database.
pub fn save_model_sqlite(path: &str, name: &str, xml: &str) -> Result<(), String> {
    let conn = open(path)?;
    conn.execute(
        "INSERT INTO dbd_models(name, xml, updated_at) VALUES(?1, ?2, datetime('now')) \
         ON CONFLICT(name) DO UPDATE SET xml = excluded.xml, updated_at = excluded.updated_at",
        params![name, xml],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Lists stored models (newest first).
pub fn list_models_sqlite(path: &str) -> Result<Vec<StoredModelInfo>, String> {
    let conn = open(path)?;
    let mut stmt = conn
        .prepare("SELECT name, updated_at FROM dbd_models ORDER BY updated_at DESC, name")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(StoredModelInfo {
                name: row.get(0)?,
                updated_at: row.get(1)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

/// Loads a stored model XML by name.
pub fn load_model_sqlite(path: &str, name: &str) -> Result<String, String> {
    let conn = open(path)?;
    conn.query_row(
        "SELECT xml FROM dbd_models WHERE name = ?1",
        params![name],
        |row| row.get::<_, String>(0),
    )
    .map_err(|e| format!("load {name}: {e}"))
}
