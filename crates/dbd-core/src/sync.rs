//! Additive database synchronisation: creates missing tables and columns.

use std::collections::HashSet;

use rusqlite::Connection;
use serde::Serialize;

use crate::model::Model;
use crate::sql::{generate_add_column, generate_create_table, Dialect, ExportOptions, ScriptMode};

#[derive(Debug, Clone, Serialize)]
pub struct SyncReport {
    pub tables_created: usize,
    pub tables_dropped: usize,
    pub columns_added: usize,
    pub warnings: Vec<String>,
}

fn quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

/// Synchronises the model with a SQLite database (additive only).
///
/// Creates missing tables and adds missing columns to existing tables. It never
/// drops or alters existing columns; unsupported additions are reported as warnings.
pub fn sync_sqlite(path: &str, model: &Model, drop_extra: bool) -> Result<SyncReport, String> {
    let conn = Connection::open(path).map_err(|e| format!("open {path}: {e}"))?;
    let options = ExportOptions {
        dialect: Dialect::Sqlite,
        mode: ScriptMode::Creates,
        standard_inserts: false,
        ..Default::default()
    };

    let mut report = SyncReport {
        tables_created: 0,
        tables_dropped: 0,
        columns_added: 0,
        warnings: Vec::new(),
    };

    let existing: HashSet<String> = {
        let mut stmt = conn
            .prepare(
                "SELECT name FROM sqlite_master \
                 WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<HashSet<_>, _>>()
            .map_err(|e| e.to_string())?
    };

    if drop_extra {
        let model_names: HashSet<&str> = model.tables.iter().map(|t| t.name.as_str()).collect();
        for name in existing.iter() {
            if !model_names.contains(name.as_str()) {
                conn.execute(&format!("DROP TABLE {}", quote_ident(name)), [])
                    .map_err(|e| format!("drop {name}: {e}"))?;
                report.tables_dropped += 1;
            }
        }
    }

    for table in &model.tables {
        if !existing.contains(&table.name) {
            if let Some(ddl) = generate_create_table(model, table, &options) {
                conn.execute_batch(&ddl)
                    .map_err(|e| format!("create {}: {e}", table.name))?;
                report.tables_created += 1;
            }
            continue;
        }

        let existing_columns: HashSet<String> = {
            let mut stmt = conn
                .prepare(&format!("PRAGMA table_info({})", quote_ident(&table.name)))
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map([], |r| r.get::<_, String>(1))
                .map_err(|e| e.to_string())?;
            rows.collect::<Result<HashSet<_>, _>>()
                .map_err(|e| e.to_string())?
        };

        for column in &table.columns {
            if existing_columns.contains(&column.name) {
                continue;
            }
            if column.primary_key || (column.not_null && column.default_value.is_empty()) {
                report.warnings.push(format!(
                    "{}.{}: skipped (PRIMARY KEY / NOT NULL without default)",
                    table.name, column.name
                ));
                continue;
            }
            let alter = generate_add_column(model, table, column, &options);
            conn.execute(&alter, [])
                .map_err(|e| format!("alter {}.{}: {e}", table.name, column.name))?;
            report.columns_added += 1;
        }
    }

    Ok(report)
}
