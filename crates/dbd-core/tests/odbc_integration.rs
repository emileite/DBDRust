use dbd_core::{query_odbc, reverse_engineer_odbc};

fn connection_string() -> Option<String> {
    std::env::var("DBDRUST_ODBC_CONNECTION_STRING").ok()
}

#[test]
fn odbc_reverse_and_query() {
    let Some(cs) = connection_string() else {
        eprintln!("DBDRUST_ODBC_CONNECTION_STRING not set; skipping ODBC integration test");
        return;
    };

    let _ = query_odbc(&cs, "DROP TABLE IF EXISTS odbc_orders");
    let _ = query_odbc(&cs, "DROP TABLE IF EXISTS odbc_customers");

    query_odbc(
        &cs,
        "CREATE TABLE odbc_customers (id INTEGER PRIMARY KEY, name VARCHAR(100) NOT NULL)",
    )
    .expect("create customers");
    query_odbc(
        &cs,
        "CREATE TABLE odbc_orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL)",
    )
    .expect("create orders");
    query_odbc(
        &cs,
        "INSERT INTO odbc_customers (id, name) VALUES (1, 'Alice')",
    )
    .expect("insert");

    let model = reverse_engineer_odbc(&cs).expect("reverse engineer ODBC");
    assert!(model
        .tables
        .iter()
        .any(|table| table.name.eq_ignore_ascii_case("odbc_customers")));
    assert!(model
        .tables
        .iter()
        .any(|table| table.name.eq_ignore_ascii_case("odbc_orders")));

    let result = query_odbc(&cs, "SELECT name FROM odbc_customers WHERE id = 1").expect("query");
    assert_eq!(result.rows.len(), 1);
    assert_eq!(result.rows[0][0].as_deref(), Some("Alice"));
}
