use dbd_core::{query_mysql, reverse_engineer_mysql, sync_mysql, Column};
use mysql::prelude::*;
use mysql::{Conn, Opts};

fn mysql_url() -> Option<String> {
    std::env::var("DBDRUST_MYSQL_URL").ok()
}

#[test]
fn mysql_reverse_query_and_sync() {
    let Some(url) = mysql_url() else {
        eprintln!("DBDRUST_MYSQL_URL not set; skipping MySQL integration test");
        return;
    };

    let opts = Opts::from_url(&url).unwrap();
    let mut conn = Conn::new(opts).unwrap();
    conn.query_drop("DROP TABLE IF EXISTS orders").unwrap();
    conn.query_drop("DROP TABLE IF EXISTS customers").unwrap();
    conn.query_drop(
        "CREATE TABLE customers (
           id INT AUTO_INCREMENT PRIMARY KEY,
           name VARCHAR(100) NOT NULL,
           email VARCHAR(150),
           UNIQUE KEY uq_email (email)
         )",
    )
    .unwrap();
    conn.query_drop(
        "CREATE TABLE orders (
           id INT AUTO_INCREMENT PRIMARY KEY,
           customer_id INT NOT NULL,
           total DECIMAL(10,2) NOT NULL DEFAULT 0,
           CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id)
             REFERENCES customers(id) ON DELETE CASCADE
         )",
    )
    .unwrap();
    conn.query_drop("INSERT INTO customers(name, email) VALUES ('Alice', 'a@example.com')")
        .unwrap();

    let mut model = reverse_engineer_mysql(&url).expect("reverse engineer");
    assert_eq!(model.tables.len(), 2);
    assert!(model.tables.iter().any(|t| t.name == "customers"));
    assert!(model
        .relations
        .iter()
        .any(|r| r.name == "fk_orders_customer"));

    let result = query_mysql(&url, "SELECT name, email FROM customers ORDER BY id").expect("query");
    assert_eq!(result.columns, vec!["name", "email"]);
    assert_eq!(result.rows.len(), 1);
    assert_eq!(result.rows[0][0].as_deref(), Some("Alice"));

    let next_id = model
        .tables
        .iter()
        .flat_map(|t| t.columns.iter().map(|c| c.id))
        .max()
        .unwrap()
        + 1;
    let customers = model
        .tables
        .iter_mut()
        .find(|t| t.name == "customers")
        .unwrap();
    let varchar_id = customers
        .columns
        .iter()
        .find(|c| c.name == "name")
        .unwrap()
        .id_datatype;
    customers.columns.push(Column {
        id: next_id,
        name: "phone".to_string(),
        pos: customers.columns.len() as i32,
        id_datatype: varchar_id,
        datatype_params: "(30)".to_string(),
        width: -1,
        prec: -1,
        primary_key: false,
        not_null: false,
        auto_inc: false,
        is_foreign_key: false,
        default_value: String::new(),
        comments: String::new(),
        option_selected: Vec::new(),
    });

    let report = sync_mysql(&url, &model, false).expect("sync");
    assert!(report.columns_added >= 1);

    let check = query_mysql(&url, "SHOW COLUMNS FROM customers LIKE 'phone'").unwrap();
    assert_eq!(check.rows.len(), 1);
}
