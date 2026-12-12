use dbd_core::{query_sqlite, save_blob_base64, update_blob_sqlite};
use rusqlite::Connection;

fn temp_db() -> String {
    let path = std::env::temp_dir().join(format!("dbdrust_qry_{}.sqlite", std::process::id()));
    let _ = std::fs::remove_file(&path);
    path.to_string_lossy().to_string()
}

#[test]
fn executes_queries_against_sqlite() {
    let path = temp_db();
    {
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch(
            "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT);
             INSERT INTO t VALUES (1, 'a'), (2, NULL), (3, x'01FF');",
        )
        .unwrap();
    }

    let result = query_sqlite(&path, "SELECT id, name FROM t ORDER BY id").unwrap();
    assert_eq!(result.columns, vec!["id", "name"]);
    assert_eq!(result.rows.len(), 3);
    assert_eq!(result.rows[0][0].as_deref(), Some("1"));
    assert_eq!(result.rows[1][1], None);

    let update = query_sqlite(&path, "UPDATE t SET name = 'b' WHERE id = 2").unwrap();
    assert_eq!(update.rows_affected, 1);

    let blob = query_sqlite(&path, "SELECT name FROM t WHERE id = 3").unwrap();
    let data_url = blob.rows[0][0].as_deref().unwrap();
    let prefix = "data:application/octet-stream;base64,";
    assert!(data_url.starts_with(prefix));

    let blob_path = std::env::temp_dir().join(format!("dbdrust_blob_{}.bin", std::process::id()));
    let blob_path = blob_path.to_string_lossy().to_string();
    save_blob_base64(&blob_path, &data_url[prefix.len()..]).unwrap();
    assert_eq!(std::fs::read(&blob_path).unwrap(), vec![0x01, 0xFF]);
    let _ = std::fs::remove_file(&blob_path);

    update_blob_sqlite(&path, "t", 3, "name", "AgM=").unwrap();
    let updated = query_sqlite(&path, "SELECT name FROM t WHERE id = 3").unwrap();
    assert_eq!(
        updated.rows[0][0].as_deref(),
        Some("data:application/octet-stream;base64,AgM=")
    );

    let _ = std::fs::remove_file(&path);
}
