//! ODBC reverse engineering and query execution.

use std::collections::{HashMap, HashSet};

use odbc_api::buffers::TextRowSet;
use odbc_api::{Connection, ConnectionOptions, Cursor, Environment, ResultSetMetadata};

use crate::model::{Column, Datatype, GlobalSettings, Index, IndexColumn, Model, Relation, Table};
use crate::query::QueryResult;

type OdbcRows = Vec<Vec<Option<String>>>;

fn with_connection<T>(
    connection_string: &str,
    f: impl FnOnce(&mut Connection<'_>) -> Result<T, String>,
) -> Result<T, String> {
    let environment = Environment::new().map_err(|e| e.to_string())?;
    let mut connection = environment
        .connect_with_connection_string(connection_string, ConnectionOptions::default())
        .map_err(|e| e.to_string())?;
    f(&mut connection)
}

fn run_query(conn: &mut Connection<'_>, sql: &str) -> Result<(Vec<String>, OdbcRows), String> {
    let Some(mut cursor) = conn.execute(sql, (), None).map_err(|e| e.to_string())? else {
        return Ok((Vec::new(), Vec::new()));
    };

    if cursor.num_result_cols().map_err(|e| e.to_string())? == 0 {
        return Ok((Vec::new(), Vec::new()));
    }

    let columns: Vec<String> = cursor
        .column_names()
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut buffers =
        TextRowSet::for_cursor(200, &mut cursor, Some(65536)).map_err(|e| e.to_string())?;
    let mut row_cursor = cursor
        .bind_buffer(&mut buffers)
        .map_err(|e| e.to_string())?;

    let mut rows = Vec::new();
    while let Some(batch) = row_cursor.fetch().map_err(|e| e.to_string())? {
        for row_index in 0..batch.num_rows() {
            let mut values = Vec::with_capacity(columns.len());
            for column_index in 0..batch.num_cols() {
                values.push(
                    batch
                        .at(column_index, row_index)
                        .map(|bytes| String::from_utf8_lossy(bytes).to_string()),
                );
            }
            rows.push(values);
            if rows.len() >= 1000 {
                break;
            }
        }
        if rows.len() >= 1000 {
            break;
        }
    }

    Ok((columns, rows))
}

/// Executes a single SQL statement against an ODBC data source.
pub fn query_odbc(connection_string: &str, sql: &str) -> Result<QueryResult, String> {
    with_connection(connection_string, |conn| {
        let (columns, rows) = run_query(conn, sql)?;
        Ok(QueryResult {
            columns,
            rows,
            rows_affected: 0,
        })
    })
}

fn sql_string(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

fn split_type(raw: &str) -> (String, String) {
    let raw = raw.trim();
    if raw.is_empty() {
        return ("TEXT".to_string(), String::new());
    }
    match raw.find('(') {
        Some(pos) => {
            let base = raw[..pos].trim();
            (
                if base.is_empty() {
                    "TEXT".to_string()
                } else {
                    base.to_string()
                },
                raw[pos..].trim().to_string(),
            )
        }
        None => (raw.to_string(), String::new()),
    }
}

fn cell(row: &[Option<String>], index: usize) -> String {
    row.get(index).cloned().flatten().unwrap_or_default()
}

/// Reverse engineers a database through an ODBC connection string using
/// `INFORMATION_SCHEMA` (works for drivers that expose it, e.g. SQL Server).
pub fn reverse_engineer_odbc(connection_string: &str) -> Result<Model, String> {
    with_connection(connection_string, |conn| {
        let mut model = Model {
            settings: GlobalSettings {
                model_name: "ODBC".to_string(),
                database_type: "ODBC".to_string(),
                db_quote_character: "\"".to_string(),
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

        let (_, table_rows) = run_query(
            conn,
            "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES \
             WHERE TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
        )?;
        let table_names: Vec<String> = table_rows
            .iter()
            .filter_map(|row| row.first().cloned().flatten())
            .collect();

        for (index, name) in table_names.iter().enumerate() {
            let table_id = next_id;
            next_id += 1;
            table_ids.insert(name.clone(), table_id);

            let columns_sql = format!(
                "SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT, \
                 CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION, NUMERIC_SCALE \
                 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = {} \
                 ORDER BY ORDINAL_POSITION",
                sql_string(name)
            );
            let (_, column_rows) = run_query(conn, &columns_sql)?;

            let pk_sql = format!(
                "SELECT k.COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k \
                 JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS t \
                 ON k.CONSTRAINT_NAME = t.CONSTRAINT_NAME AND k.TABLE_NAME = t.TABLE_NAME \
                 WHERE t.CONSTRAINT_TYPE = 'PRIMARY KEY' AND k.TABLE_NAME = {}",
                sql_string(name)
            );
            let pk_names: HashSet<String> = run_query(conn, &pk_sql)
                .map(|(_, rows)| {
                    rows.iter()
                        .filter_map(|row| row.first().cloned().flatten())
                        .collect()
                })
                .unwrap_or_default();

            let mut columns: Vec<Column> = Vec::new();
            let mut pk_cols: Vec<(i32, i32)> = Vec::new();

            for (position, row) in column_rows.iter().enumerate() {
                let column_name = cell(row, 0);
                let data_type = cell(row, 1);
                let nullable = cell(row, 2);
                let default_value = cell(row, 3);
                let char_length = cell(row, 4);
                let numeric_precision = cell(row, 5);
                let numeric_scale = cell(row, 6);

                let (base, mut params) = split_type(&data_type);
                if params.is_empty() {
                    if !char_length.is_empty() {
                        params = format!("({char_length})");
                    } else if !numeric_precision.is_empty() && !numeric_scale.is_empty() {
                        params = format!("({numeric_precision},{numeric_scale})");
                    } else if !numeric_precision.is_empty() {
                        params = format!("({numeric_precision})");
                    }
                }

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
                let primary = pk_names.contains(&column_name);
                if primary {
                    pk_cols.push((position as i32, column_id));
                }
                columns.push(Column {
                    id: column_id,
                    name: column_name,
                    pos: position as i32,
                    id_datatype: datatype_id,
                    datatype_params: params,
                    width: -1,
                    prec: -1,
                    primary_key: primary,
                    not_null: nullable.eq_ignore_ascii_case("NO"),
                    auto_inc: false,
                    is_foreign_key: false,
                    default_value,
                    comments: String::new(),
                    option_selected: Vec::new(),
                });
            }

            let mut indices = Vec::new();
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

            let x = 40.0 + (index % 5) as f64 * 320.0;
            let y = 40.0 + (index / 5) as f64 * 300.0;
            model.tables.push(Table {
                id: table_id,
                name: name.clone(),
                x,
                y,
                table_type: 0,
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
            let fk_sql = format!(
                "SELECT k.CONSTRAINT_NAME, k.COLUMN_NAME, k.REFERENCED_TABLE_NAME, \
                 k.REFERENCED_COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k \
                 WHERE k.TABLE_NAME = {} AND k.REFERENCED_TABLE_NAME IS NOT NULL \
                 ORDER BY k.CONSTRAINT_NAME, k.ORDINAL_POSITION",
                sql_string(&dest_name)
            );
            let Ok((_, fk_rows)) = run_query(conn, &fk_sql) else {
                continue;
            };

            let mut grouped: std::collections::BTreeMap<String, (String, Vec<(String, String)>)> =
                std::collections::BTreeMap::new();
            for row in &fk_rows {
                let constraint = cell(row, 0);
                let column = cell(row, 1);
                let parent = cell(row, 2);
                let ref_column = cell(row, 3);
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
                    on_delete: 3,
                    on_update: 3,
                    invisible: false,
                    optional_start: false,
                    optional_end: false,
                    comments: String::new(),
                    fk_fields_comments: String::new(),
                });
            }
        }

        Ok(model)
    })
}
