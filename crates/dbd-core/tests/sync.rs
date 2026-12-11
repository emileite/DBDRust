use dbd_core::{
    sync_sqlite, Column, Datatype, GlobalSettings, Index, IndexColumn, Model, Relation, Table,
};
use rusqlite::Connection;

fn datatype(id: i32, name: &str) -> Datatype {
    Datatype {
        id,
        id_group: 0,
        type_name: name.to_string(),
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
    }
}

fn column(id: i32, name: &str, datatype_id: i32, pk: bool, not_null: bool) -> Column {
    Column {
        id,
        name: name.to_string(),
        pos: 0,
        id_datatype: datatype_id,
        datatype_params: String::new(),
        width: -1,
        prec: -1,
        primary_key: pk,
        not_null,
        auto_inc: false,
        is_foreign_key: false,
        default_value: String::new(),
        comments: String::new(),
        option_selected: Vec::new(),
    }
}

fn table(id: i32, name: &str, columns: Vec<Column>, pk_column: i32) -> Table {
    Table {
        id,
        name: name.to_string(),
        x: 0.0,
        y: 0.0,
        table_type: 0,
        table_prefix: 0,
        nm_table: false,
        temporary: false,
        comments: String::new(),
        standard_inserts: String::new(),
        table_options: String::new(),
        is_linked_object: false,
        columns,
        indices: vec![Index {
            id: id * 100,
            name: "PRIMARY".to_string(),
            kind: 0,
            fk_ref_def_obj_id: -1,
            columns: vec![IndexColumn {
                id_column: pk_column,
                length_param: 0,
            }],
        }],
    }
}

fn model() -> Model {
    Model {
        settings: GlobalSettings {
            database_type: "SQLite".to_string(),
            db_quote_character: "\"".to_string(),
            ..Default::default()
        },
        table_prefixes: Vec::new(),
        datatypes: vec![datatype(1, "INTEGER"), datatype(2, "TEXT")],
        tables: vec![
            table(
                1,
                "t1",
                vec![
                    column(11, "id", 1, true, true),
                    column(12, "name", 2, false, false),
                ],
                11,
            ),
            table(
                2,
                "t2",
                vec![
                    column(21, "id", 1, true, true),
                    column(22, "t1_id", 1, false, true),
                ],
                21,
            ),
        ],
        relations: vec![Relation {
            id: 3,
            name: "t2_t1_fk".to_string(),
            kind: 1,
            src_table: 1,
            dest_table: 2,
            fk_fields: vec![("id".to_string(), "t1_id".to_string())],
            create_ref_def: true,
            matching: 0,
            on_delete: 3,
            on_update: 3,
            invisible: false,
            optional_start: false,
            optional_end: false,
            comments: String::new(),
            fk_fields_comments: String::new(),
        }],
        notes: Vec::new(),
        images: Vec::new(),
        regions: Vec::new(),
        query_commands: Vec::new(),
    }
}

#[test]
fn sync_creates_tables_and_columns() {
    let path = std::env::temp_dir().join(format!("dbdrust_sync_{}.sqlite", std::process::id()));
    let _ = std::fs::remove_file(&path);
    let path_str = path.to_string_lossy().to_string();

    {
        let conn = Connection::open(&path_str).unwrap();
        conn.execute_batch("CREATE TABLE t1 (id INTEGER PRIMARY KEY);")
            .unwrap();
    }

    let report = sync_sqlite(&path_str, &model(), false).expect("sync");
    assert_eq!(report.tables_created, 1);
    assert_eq!(report.columns_added, 1);
    assert!(report.warnings.is_empty());

    let conn = Connection::open(&path_str).unwrap();
    let t1_columns: Vec<String> = {
        let mut stmt = conn.prepare("PRAGMA table_info(t1)").unwrap();
        let rows = stmt.query_map([], |r| r.get::<_, String>(1)).unwrap();
        rows.collect::<Result<_, _>>().unwrap()
    };
    assert!(t1_columns.iter().any(|c| c == "name"));

    let has_t2: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='t2'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(has_t2, 1);

    let _ = std::fs::remove_file(&path);
}

#[test]
fn sync_drops_extra_tables_when_requested() {
    let path = std::env::temp_dir().join(format!("dbdrust_syncdrop_{}.sqlite", std::process::id()));
    let _ = std::fs::remove_file(&path);
    let path_str = path.to_string_lossy().to_string();

    {
        let conn = Connection::open(&path_str).unwrap();
        conn.execute_batch(
            "CREATE TABLE t1 (id INTEGER PRIMARY KEY);
             CREATE TABLE extra (x INTEGER);",
        )
        .unwrap();
    }

    let report = sync_sqlite(&path_str, &model(), true).expect("sync");
    assert_eq!(report.tables_dropped, 1);

    let conn = Connection::open(&path_str).unwrap();
    let extra: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='extra'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(extra, 0);

    let _ = std::fs::remove_file(&path);
}
