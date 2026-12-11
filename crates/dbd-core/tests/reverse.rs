use dbd_core::{
    generate_sql, model_to_document, reverse_engineer_sqlite, Dialect, Document, ExportOptions,
    Model, ScriptMode,
};
use rusqlite::Connection;

fn temp_db() -> String {
    let path = std::env::temp_dir().join(format!("dbdrust_rev_{}.sqlite", std::process::id()));
    let _ = std::fs::remove_file(&path);
    path.to_string_lossy().to_string()
}

#[test]
fn reverse_engineers_sqlite_schema() {
    let path = temp_db();
    {
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch(
            r#"
            PRAGMA foreign_keys=ON;
            CREATE TABLE customer (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name VARCHAR(100) NOT NULL,
              email TEXT UNIQUE
            );
            CREATE TABLE orders (
              id INTEGER PRIMARY KEY,
              customer_id INTEGER NOT NULL,
              total DECIMAL(10,2) DEFAULT 0,
              FOREIGN KEY(customer_id) REFERENCES customer(id) ON DELETE CASCADE
            );
            CREATE INDEX idx_orders_customer ON orders(customer_id);
            "#,
        )
        .unwrap();
    }

    let model = reverse_engineer_sqlite(&path).expect("reverse engineer");

    assert_eq!(model.tables.len(), 2);
    assert_eq!(model.column_count(), 6);
    assert_eq!(model.relations.len(), 1);
    assert_eq!(model.index_count(), 4);

    let customer = model.tables.iter().find(|t| t.name == "customer").unwrap();
    let id = customer.columns.iter().find(|c| c.name == "id").unwrap();
    assert!(id.primary_key && id.auto_inc);

    let relation = &model.relations[0];
    assert_eq!(
        relation.fk_fields,
        vec![("id".to_string(), "customer_id".to_string())]
    );
    assert_eq!(relation.on_delete, 1); // CASCADE

    let options = ExportOptions {
        dialect: Dialect::MySql,
        mode: ScriptMode::Creates,
        ..Default::default()
    };
    let sql = generate_sql(&model, &options);
    assert!(sql.contains("CREATE TABLE customer"));
    assert!(sql.contains("AUTO_INCREMENT"));
    assert!(sql.contains("REFERENCES customer(id)"));

    let doc = model_to_document(&model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);
    assert_eq!(model2.tables.len(), 2);
    assert_eq!(model2.relations.len(), 1);

    let _ = std::fs::remove_file(&path);
}
