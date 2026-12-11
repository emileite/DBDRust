//! Read/write SQL execution against SQLite databases.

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
                ValueRef::Blob(blob) => Some(format!("<blob {} bytes>", blob.len())),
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
