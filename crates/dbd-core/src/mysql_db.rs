//! MySQL reverse engineering and query execution.

use std::collections::{BTreeMap, HashMap, HashSet};

use base64::{engine::general_purpose::STANDARD, Engine as _};
use mysql::prelude::*;
use mysql::{Conn, Opts, Row, Value};

use crate::model::{Column, Datatype, GlobalSettings, Index, IndexColumn, Model, Relation, Table};
use crate::query::QueryResult;
use crate::sql::{generate_add_column, generate_create_table, Dialect, ExportOptions, ScriptMode};
use crate::sync::SyncReport;

fn split_type(raw: &str) -> (String, String) {
    let raw = raw.trim();
    if raw.is_empty() {
        return ("TEXT".to_string(), String::new());
    }
    match raw.find('(') {
        Some(pos) => {
            let base = raw[..pos].trim();
            let params = raw[pos..].trim().to_string();
            (
                if base.is_empty() {
                    "TEXT".to_string()
                } else {
                    base.to_string()
                },
                params,
            )
        }
        None => (raw.to_string(), String::new()),
    }
}

fn action_code(rule: &str) -> i32 {
    match rule.to_ascii_uppercase().as_str() {
        "CASCADE" => 1,
        "SET NULL" => 2,
        "RESTRICT" => 0,
        "SET DEFAULT" => 4,
        _ => 3,
    }
}

fn value_to_cell(value: Option<&Value>) -> Option<String> {
    match value {
        None | Some(Value::NULL) => None,
        Some(Value::Bytes(bytes)) => match std::str::from_utf8(bytes) {
            Ok(text) => Some(text.to_string()),
            Err(_) => Some(format!(
                "data:application/octet-stream;base64,{}",
                STANDARD.encode(bytes)
            )),
        },
        Some(Value::Int(number)) => Some(number.to_string()),
        Some(Value::UInt(number)) => Some(number.to_string()),
        Some(Value::Float(number)) => Some(number.to_string()),
        Some(Value::Double(number)) => Some(number.to_string()),
        Some(Value::Date(y, mo, d, h, mi, s, us)) => Some(format!(
            "{y:04}-{mo:02}-{d:02} {h:02}:{mi:02}:{s:02}.{us:06}"
        )),
        Some(Value::Time(neg, days, h, mi, s, us)) => Some(format!(
            "{}{}d {h:02}:{mi:02}:{s:02}.{us:06}",
            if *neg { "-" } else { "" },
            days
        )),
    }
}

fn open(url: &str) -> Result<Conn, String> {
    let opts = Opts::from_url(url).map_err(|e| e.to_string())?;
    Conn::new(opts).map_err(|e| e.to_string())
}

fn exec_rows(
    conn: &mut Conn,
    sql: &str,
    params: impl Into<mysql::Params>,
) -> Result<Vec<Row>, String> {
    conn.exec(sql, params).map_err(|e| e.to_string())
}

/// Runs a single SQL statement against a MySQL database.
pub fn query_mysql(url: &str, sql: &str) -> Result<QueryResult, String> {
    let mut conn = open(url)?;
    let mut result = conn.query_iter(sql).map_err(|e| e.to_string())?;
    let columns: Vec<String> = result
        .columns()
        .as_ref()
        .iter()
        .map(|column| column.name_str().to_string())
        .collect();
    let affected = result.affected_rows();

    let mut rows = Vec::new();
    for row in result.by_ref() {
        let row = row.map_err(|e| e.to_string())?;
        let mut values = Vec::with_capacity(columns.len());
        for index in 0..columns.len() {
            values.push(value_to_cell(row.as_ref(index)));
        }
        rows.push(values);
        if rows.len() >= 1000 {
            break;
        }
    }

    Ok(QueryResult {
        columns,
        rows,
        rows_affected: affected,
    })
}

/// Reverse engineers a MySQL database into a model.
pub fn reverse_engineer_mysql(url: &str) -> Result<Model, String> {
    let mut conn = open(url)?;
    let database: Option<String> = conn
        .query_first("SELECT DATABASE()")
        .map_err(|e| e.to_string())?;
    let database = database.ok_or_else(|| "no database selected in the URL".to_string())?;

    let mut model = Model {
        settings: GlobalSettings {
            model_name: database.clone(),
            database_type: "MySQL".to_string(),
            db_quote_character: "`".to_string(),
            ..Default::default()
        },
        table_prefixes: Vec::new(),
        datatypes: Vec::new(),
        tables: Vec::new(),
        relations: Vec::new(),
        notes: Vec::new(),
        images: Vec::new(),
        regions: Vec::new(),
        query_commands: Vec::new(),
    };

    let mut next_id: i32 = 1;
    let mut datatype_ids: HashMap<String, i32> = HashMap::new();
    let mut table_ids: HashMap<String, i32> = HashMap::new();

    let table_rows = exec_rows(
        &mut conn,
        "SELECT TABLE_NAME FROM information_schema.TABLES \
         WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
        (database.clone(),),
    )?;

    for (index, row) in table_rows.iter().enumerate() {
        let name = row.get::<String, _>(0).unwrap_or_default();
        let table_id = next_id;
        next_id += 1;
        table_ids.insert(name.clone(), table_id);

        let column_rows = exec_rows(
            &mut conn,
            "SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY, \
             EXTRA, COLUMN_COMMENT FROM information_schema.COLUMNS \
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
            (database.clone(), name.clone()),
        )?;

        let mut columns: Vec<Column> = Vec::new();
        let mut col_names: Vec<(String, i32)> = Vec::new();
        let mut pk_cols: Vec<(i32, i32)> = Vec::new();

        for (position, column_row) in column_rows.iter().enumerate() {
            let column_name = column_row.get::<String, _>(0).unwrap_or_default();
            let column_type = column_row.get::<String, _>(1).unwrap_or_default();
            let nullable = column_row.get::<String, _>(2).unwrap_or_default();
            let default_value: Option<String> = column_row.get::<Option<String>, _>(3).flatten();
            let key = column_row.get::<String, _>(4).unwrap_or_default();
            let extra = column_row.get::<String, _>(5).unwrap_or_default();
            let comment = column_row.get::<String, _>(6).unwrap_or_default();

            let (base, params) = split_type(&column_type);
            let datatype_key = base.to_ascii_uppercase();
            let datatype_id = *datatype_ids.entry(datatype_key).or_insert_with(|| {
                let id = next_id;
                next_id += 1;
                model.datatypes.push(Datatype {
                    id,
                    id_group: 0,
                    type_name: base.clone(),
                    param_count: 0,
                    option_count: 0,
                    param_required: false,
                    synonym_group: 0,
                    physical_mapping: false,
                    physical_type_name: String::new(),
                    description: String::new(),
                    edit_params_as_string: false,
                    params: Vec::new(),
                    option_names: Vec::new(),
                    option_defaults: Vec::new(),
                });
                id
            });

            let column_id = next_id;
            next_id += 1;
            let primary = key == "PRI";
            if primary {
                pk_cols.push((position as i32, column_id));
            }
            col_names.push((column_name.clone(), column_id));
            columns.push(Column {
                id: column_id,
                name: column_name,
                pos: position as i32,
                id_datatype: datatype_id,
                datatype_params: params,
                width: -1,
                prec: -1,
                primary_key: primary,
                not_null: nullable == "NO",
                auto_inc: extra.to_ascii_lowercase().contains("auto_increment"),
                is_foreign_key: false,
                default_value: default_value.unwrap_or_default(),
                comments: comment,
                option_selected: Vec::new(),
            });
        }

        let mut indices: Vec<Index> = Vec::new();
        if !pk_cols.is_empty() {
            indices.push(Index {
                id: next_id,
                name: "PRIMARY".to_string(),
                kind: 0,
                fk_ref_def_obj_id: -1,
                columns: pk_cols
                    .iter()
                    .map(|(_, column_id)| IndexColumn {
                        id_column: *column_id,
                        length_param: 0,
                    })
                    .collect(),
            });
            next_id += 1;
        }

        let index_rows = exec_rows(
            &mut conn,
            "SELECT INDEX_NAME, NON_UNIQUE, COLUMN_NAME FROM information_schema.STATISTICS \
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY INDEX_NAME, SEQ_IN_INDEX",
            (database.clone(), name.clone()),
        )?;
        let mut grouped: BTreeMap<String, (bool, Vec<String>)> = BTreeMap::new();
        for index_row in &index_rows {
            let index_name = index_row.get::<String, _>(0).unwrap_or_default();
            if index_name == "PRIMARY" {
                continue;
            }
            let non_unique = index_row.get::<i64, _>(1).unwrap_or(1);
            if let Some(column_name) = index_row.get::<Option<String>, _>(2).flatten() {
                grouped
                    .entry(index_name)
                    .or_insert_with(|| (non_unique == 0, Vec::new()))
                    .1
                    .push(column_name);
            }
        }
        for (index_name, (unique, column_names)) in grouped {
            let index_columns: Vec<IndexColumn> = column_names
                .iter()
                .filter_map(|column_name| {
                    col_names
                        .iter()
                        .find(|(n, _)| n == column_name)
                        .map(|(_, column_id)| IndexColumn {
                            id_column: *column_id,
                            length_param: 0,
                        })
                })
                .collect();
            if !index_columns.is_empty() {
                indices.push(Index {
                    id: next_id,
                    name: index_name,
                    kind: if unique { 2 } else { 1 },
                    fk_ref_def_obj_id: -1,
                    columns: index_columns,
                });
                next_id += 1;
            }
        }

        let x = 40.0 + (index % 5) as f64 * 320.0;
        let y = 40.0 + (index / 5) as f64 * 300.0;
        model.tables.push(Table {
            id: table_id,
            name,
            x,
            y,
            table_type: 1,
            table_prefix: 0,
            nm_table: false,
            temporary: false,
            comments: String::new(),
            standard_inserts: String::new(),
            table_options: String::new(),
            is_linked_object: false,
            columns,
            indices,
        });
    }

    for (dest_name, dest_id) in table_ids.clone() {
        let fk_rows = exec_rows(
            &mut conn,
            "SELECT CONSTRAINT_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, \
             REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE \
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND REFERENCED_TABLE_NAME IS NOT NULL \
             ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION",
            (database.clone(), dest_name.clone()),
        )?;
        let rule_rows = exec_rows(
            &mut conn,
            "SELECT CONSTRAINT_NAME, UPDATE_RULE, DELETE_RULE \
             FROM information_schema.REFERENTIAL_CONSTRAINTS \
             WHERE CONSTRAINT_SCHEMA = ? AND TABLE_NAME = ?",
            (database.clone(), dest_name.clone()),
        )?;
        let mut rules: HashMap<String, (i32, i32)> = HashMap::new();
        for rule_row in &rule_rows {
            let constraint = rule_row.get::<String, _>(0).unwrap_or_default();
            let update_rule = rule_row.get::<String, _>(1).unwrap_or_default();
            let delete_rule = rule_row.get::<String, _>(2).unwrap_or_default();
            rules.insert(
                constraint,
                (action_code(&update_rule), action_code(&delete_rule)),
            );
        }

        let mut grouped: BTreeMap<String, (String, Vec<(String, String)>)> = BTreeMap::new();
        for fk_row in &fk_rows {
            let constraint = fk_row.get::<String, _>(0).unwrap_or_default();
            let column = fk_row.get::<String, _>(1).unwrap_or_default();
            let parent = fk_row.get::<String, _>(2).unwrap_or_default();
            let ref_column = fk_row
                .get::<Option<String>, _>(3)
                .flatten()
                .unwrap_or_else(|| "id".to_string());
            grouped
                .entry(constraint)
                .or_insert_with(|| (parent, Vec::new()))
                .1
                .push((column, ref_column));
        }

        for (constraint, (parent_name, pairs)) in grouped {
            let parent_id = match table_ids.get(&parent_name) {
                Some(id) => *id,
                None => continue,
            };
            let (on_update, on_delete) = rules.get(&constraint).copied().unwrap_or((3, 3));
            let mut fk_fields = Vec::new();
            for (column, ref_column) in pairs {
                fk_fields.push((ref_column, column.clone()));
                if let Some(table) = model.tables.iter_mut().find(|t| t.id == dest_id) {
                    if let Some(target) = table.columns.iter_mut().find(|c| c.name == column) {
                        target.is_foreign_key = true;
                    }
                }
            }
            let relation_id = next_id;
            next_id += 1;
            model.relations.push(Relation {
                id: relation_id,
                name: constraint,
                kind: 1,
                src_table: parent_id,
                dest_table: dest_id,
                fk_fields,
                create_ref_def: true,
                matching: 0,
                on_delete,
                on_update,
                invisible: false,
                optional_start: false,
                optional_end: false,
                comments: String::new(),
                fk_fields_comments: String::new(),
            });
        }
    }

    Ok(model)
}

/// Synchronises the model with a MySQL database (additive, optional drops).
pub fn sync_mysql(url: &str, model: &Model, drop_extra: bool) -> Result<SyncReport, String> {
    let mut conn = open(url)?;
    let database: Option<String> = conn
        .query_first("SELECT DATABASE()")
        .map_err(|e| e.to_string())?;
    let database = database.ok_or_else(|| "no database selected in the URL".to_string())?;

    let options = ExportOptions {
        dialect: Dialect::MySql,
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

    let existing_rows = exec_rows(
        &mut conn,
        "SELECT TABLE_NAME FROM information_schema.TABLES \
         WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'",
        (database.clone(),),
    )?;
    let mut existing: HashSet<String> = existing_rows
        .iter()
        .filter_map(|row| row.get::<String, _>(0))
        .collect();

    if drop_extra {
        let model_names: HashSet<&str> = model.tables.iter().map(|t| t.name.as_str()).collect();
        for name in existing.clone() {
            if !model_names.contains(name.as_str()) {
                conn.query_drop(format!("DROP TABLE `{}`", name.replace('`', "``")))
                    .map_err(|e| format!("drop {name}: {e}"))?;
                report.tables_dropped += 1;
                existing.remove(&name);
            }
        }
    }

    let mut pending: Vec<&Table> = model
        .tables
        .iter()
        .filter(|table| !existing.contains(&table.name))
        .collect();

    loop {
        if pending.is_empty() {
            break;
        }
        let mut progressed = false;
        let mut last_error = None;
        let mut still = Vec::new();
        for table in pending.drain(..) {
            if let Some(ddl) = generate_create_table(model, table, &options) {
                match conn.query_drop(&ddl) {
                    Ok(()) => {
                        report.tables_created += 1;
                        progressed = true;
                    }
                    Err(e) => {
                        last_error = Some(format!("create {}: {e}", table.name));
                        still.push(table);
                    }
                }
            }
        }
        pending = still;
        if !pending.is_empty() && !progressed {
            return Err(last_error.unwrap_or_else(|| "could not create tables".to_string()));
        }
    }

    for table in &model.tables {
        if !existing.contains(&table.name) {
            continue;
        }
        let column_rows = exec_rows(
            &mut conn,
            "SELECT COLUMN_NAME FROM information_schema.COLUMNS \
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?",
            (database.clone(), table.name.clone()),
        )?;
        let existing_columns: HashSet<String> = column_rows
            .iter()
            .filter_map(|row| row.get::<String, _>(0))
            .collect();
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
            conn.query_drop(&alter)
                .map_err(|e| format!("alter {}.{}: {e}", table.name, column.name))?;
            report.columns_added += 1;
        }
    }

    Ok(report)
}
