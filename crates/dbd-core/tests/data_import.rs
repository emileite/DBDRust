use dbd_core::csv_to_inserts;

#[test]
fn csv_import_generates_inserts() {
    let csv = "id,name\n1,Alice\n2,\"Bob, Jr\"\n";
    let columns = vec!["id".to_string(), "name".to_string()];
    let inserts = csv_to_inserts(csv, "customers", &columns).unwrap();

    assert!(inserts.contains("INSERT INTO customers (id, name) VALUES (1, 'Alice');"));
    assert!(inserts.contains("INSERT INTO customers (id, name) VALUES (2, 'Bob, Jr');"));
}

#[test]
fn csv_import_handles_missing_columns_as_null() {
    let csv = "name\nAlice\n";
    let columns = vec!["id".to_string(), "name".to_string()];
    let inserts = csv_to_inserts(csv, "customers", &columns).unwrap();
    assert_eq!(
        inserts,
        "INSERT INTO customers (id, name) VALUES (NULL, 'Alice');"
    );
}
