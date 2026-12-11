//! SQLite reverse engineering: builds a [`Model`] from an existing database.

use std::collections::{BTreeMap, HashMap};

use rusqlite::Connection;

use crate::model::{Column, Datatype, GlobalSettings, Index, IndexColumn, Model, Relation, Table};

type RawFk = (i32, String, String, Option<String>, String, String);
type FkRow = (String, String, Option<String>, String, String);

fn quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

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

fn action_code(action: &str) -> i32 {
    match action.to_ascii_uppercase().as_str() {
        "CASCADE" => 1,
        "SET NULL" => 2,
        "RESTRICT" => 0,
        "SET DEFAULT" => 4,
        _ => 3,
    }
}

fn default_pk_name(model: &Model, table_id: i32) -> String {
    model
        .tables
        .iter()
        .find(|t| t.id == table_id)
        .and_then(|t| t.columns.iter().find(|c| c.primary_key))
        .map(|c| c.name.clone())
        .unwrap_or_else(|| "id".to_string())
}

/// Reads the schema of a SQLite database and returns a DBDesigner model.
pub fn reverse_engineer_sqlite(path: &str) -> Result<Model, String> {
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    let model_name = std::path::Path::new(path)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("model")
        .to_string();

    let mut model = Model {
        settings: GlobalSettings {
            model_name,
            database_type: "SQLite".to_string(),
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

    let tables: Vec<(String, String)> = {
        let mut stmt = conn
            .prepare(
                "SELECT name, COALESCE(sql, '') FROM sqlite_master \
                 WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?
    };

    for (index, (name, sql)) in tables.iter().enumerate() {
        let table_id = next_id;
        next_id += 1;
        table_ids.insert(name.clone(), table_id);

        let mut columns: Vec<Column> = Vec::new();
        let mut col_names: Vec<(String, i32)> = Vec::new();
        let mut pk_cols: Vec<(i32, i32)> = Vec::new();

        {
            let mut stmt = conn
                .prepare(&format!("PRAGMA table_info({})", quote_ident(name)))
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map([], |r| {
                    Ok((
                        r.get::<_, i32>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                        r.get::<_, i32>(3)?,
                        r.get::<_, Option<String>>(4)?,
                        r.get::<_, i32>(5)?,
                    ))
                })
                .map_err(|e| e.to_string())?;

            for row in rows {
                let (cid, col_name, col_type, not_null, default, pk) =
                    row.map_err(|e| e.to_string())?;
                let (base, params) = split_type(&col_type);
                let key = base.to_ascii_uppercase();
                let datatype_id = *datatype_ids.entry(key).or_insert_with(|| {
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
                if pk > 0 {
                    pk_cols.push((pk, column_id));
                }
                col_names.push((col_name.clone(), column_id));
                columns.push(Column {
                    id: column_id,
                    name: col_name,
                    pos: cid,
                    id_datatype: datatype_id,
                    datatype_params: params,
                    width: -1,
                    prec: -1,
                    primary_key: pk > 0,
                    not_null: not_null != 0,
                    auto_inc: false,
                    is_foreign_key: false,
                    default_value: default.unwrap_or_default(),
                    comments: String::new(),
                    option_selected: Vec::new(),
                });
            }
        }

        let has_autoincrement = sql.to_ascii_uppercase().contains("AUTOINCREMENT");
        if has_autoincrement && pk_cols.len() == 1 {
            if let Some((_, column_id)) = pk_cols.first() {
                if let Some(column) = columns.iter_mut().find(|c| c.id == *column_id) {
                    column.auto_inc = true;
                    column.not_null = true;
                }
            }
        }

        let mut indices: Vec<Index> = Vec::new();
        pk_cols.sort_by_key(|(order, _)| *order);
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

        {
            let mut stmt = conn
                .prepare(&format!("PRAGMA index_list({})", quote_ident(name)))
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map([], |r| {
                    Ok((
                        r.get::<_, String>(1)?,
                        r.get::<_, i32>(2)?,
                        r.get::<_, String>(3)?,
                    ))
                })
                .map_err(|e| e.to_string())?;
            for row in rows {
                let (index_name, unique, origin) = row.map_err(|e| e.to_string())?;
                if origin == "pk" {
                    continue;
                }
                let mut index_columns = Vec::new();
                let mut info = conn
                    .prepare(&format!("PRAGMA index_info({})", quote_ident(&index_name)))
                    .map_err(|e| e.to_string())?;
                let info_rows = info
                    .query_map([], |r| r.get::<_, Option<String>>(2))
                    .map_err(|e| e.to_string())?;
                for info_row in info_rows {
                    let column_name = info_row.map_err(|e| e.to_string())?;
                    if let Some(column_name) = column_name {
                        if let Some((_, column_id)) =
                            col_names.iter().find(|(n, _)| n == &column_name)
                        {
                            index_columns.push(IndexColumn {
                                id_column: *column_id,
                                length_param: 0,
                            });
                        }
                    }
                }
                if !index_columns.is_empty() {
                    indices.push(Index {
                        id: next_id,
                        name: index_name,
                        kind: if unique != 0 { 2 } else { 1 },
                        fk_ref_def_obj_id: -1,
                        columns: index_columns,
                    });
                    next_id += 1;
                }
            }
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
        let fk_rows: Vec<RawFk> = {
            let mut stmt = conn
                .prepare(&format!(
                    "PRAGMA foreign_key_list({})",
                    quote_ident(&dest_name)
                ))
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map([], |r| {
                    Ok((
                        r.get::<_, i32>(0)?,
                        r.get::<_, String>(2)?,
                        r.get::<_, String>(3)?,
                        r.get::<_, Option<String>>(4)?,
                        r.get::<_, String>(5)?,
                        r.get::<_, String>(6)?,
                    ))
                })
                .map_err(|e| e.to_string())?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?
        };

        let mut groups: BTreeMap<i32, Vec<FkRow>> = BTreeMap::new();
        for (id, parent, from, to, on_update, on_delete) in fk_rows {
            groups
                .entry(id)
                .or_default()
                .push((parent, from, to, on_update, on_delete));
        }

        for (_id, rows) in groups {
            let parent_name = rows[0].0.clone();
            let parent_id = match table_ids.get(&parent_name) {
                Some(id) => *id,
                None => continue,
            };
            let on_update = action_code(&rows[0].3);
            let on_delete = action_code(&rows[0].4);

            let mut fk_fields = Vec::new();
            for (_parent, from, to, _on_update, _on_delete) in rows {
                let src_field = to.unwrap_or_else(|| default_pk_name(&model, parent_id));
                fk_fields.push((src_field, from.clone()));
                if let Some(table) = model.tables.iter_mut().find(|t| t.id == dest_id) {
                    if let Some(column) = table.columns.iter_mut().find(|c| c.name == from) {
                        column.is_foreign_key = true;
                    }
                }
            }

            let relation_id = next_id;
            next_id += 1;
            model.relations.push(Relation {
                id: relation_id,
                name: format!("{dest_name}_{parent_name}_fk"),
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
