use dbd_core::query_sqlite;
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
             INSERT INTO t VALUES (1, 'a'), (2, NULL);",
        )
        .unwrap();
    }

    let result = query_sqlite(&path, "SELECT id, name FROM t ORDER BY id").unwrap();
    assert_eq!(result.columns, vec!["id", "name"]);
    assert_eq!(result.rows.len(), 2);
    assert_eq!(result.rows[0][0].as_deref(), Some("1"));
    assert_eq!(result.rows[1][1], None);

    let update = query_sqlite(&path, "UPDATE t SET name = 'b' WHERE id = 2").unwrap();
    assert_eq!(update.rows_affected, 1);

    let _ = std::fs::remove_file(&path);
}
