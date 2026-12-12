//! Read/write SQL execution against SQLite databases.

use base64::{engine::general_purpose::STANDARD, Engine as _};
use rusqlite::types::ValueRef;
use rusqlite::Connection;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct QueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<Option<String>>>,
    pub rows_affected: u64,
}

/// Executes a single SQL statement against a SQLite database.
///
/// `SELECT`-like statements return up to 1000 rows; other statements return the
/// number of affected rows.
pub fn query_sqlite(path: &str, sql: &str) -> Result<QueryResult, String> {
    let conn = Connection::open(path).map_err(|e| format!("open {path}: {e}"))?;
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let column_count = stmt.column_count();

    if column_count == 0 {
        let affected = stmt.execute([]).map_err(|e| e.to_string())?;
        return Ok(QueryResult {
            columns: Vec::new(),
            rows: Vec::new(),
            rows_affected: affected as u64,
        });
    }

    let columns = stmt
        .column_names()
        .iter()
        .map(|name| name.to_string())
        .collect::<Vec<_>>();

    let mut rows = Vec::new();
    let mut query = stmt.query([]).map_err(|e| e.to_string())?;
    while let Some(row) = query.next().map_err(|e| e.to_string())? {
        let mut values = Vec::with_capacity(column_count);
        for index in 0..column_count {
            let value = row.get_ref(index).map_err(|e| e.to_string())?;
            let cell = match value {
                ValueRef::Null => None,
                ValueRef::Integer(number) => Some(number.to_string()),
                ValueRef::Real(number) => Some(number.to_string()),
                ValueRef::Text(text) => Some(String::from_utf8_lossy(text).to_string()),
                ValueRef::Blob(blob) => Some(format!(
                    "data:application/octet-stream;base64,{}",
                    STANDARD.encode(blob)
                )),
            };
            values.push(cell);
        }
        rows.push(values);
        if rows.len() >= 1000 {
            break;
        }
    }

    Ok(QueryResult {
        columns,
        rows,
        rows_affected: 0,
    })
}

/// Decodes a base64 blob and writes it to `path`.
pub fn save_blob_base64(path: &str, encoded: &str) -> Result<(), String> {
    let bytes = STANDARD
        .decode(encoded)
        .map_err(|e| format!("decode blob: {e}"))?;
    std::fs::write(path, bytes).map_err(|e| format!("write {path}: {e}"))
}

fn quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

/// Reads a file and returns its bytes as base64.
pub fn read_file_base64(path: &str) -> Result<String, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("read {path}: {e}"))?;
    Ok(STANDARD.encode(bytes))
}

/// Replaces a BLOB cell by SQLite `rowid` (requires the table to have rowid).
pub fn update_blob_sqlite(
    path: &str,
    table: &str,
    row_id: i64,
    column: &str,
    data_base64: &str,
) -> Result<(), String> {
    let bytes = STANDARD
        .decode(data_base64)
        .map_err(|e| format!("decode blob: {e}"))?;
    let conn = Connection::open(path).map_err(|e| format!("open {path}: {e}"))?;
    let sql = format!(
        "UPDATE {} SET {} = ?1 WHERE rowid = ?2",
        quote_ident(table),
        quote_ident(column)
    );
    let affected = conn
        .execute(&sql, rusqlite::params![bytes, row_id])
        .map_err(|e| e.to_string())?;
    if affected == 0 {
        return Err("row not found".to_string());
    }
    Ok(())
}
