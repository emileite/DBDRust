use dbd_core::{generate_sql, Dialect, Document, ExportOptions, Model, ScriptMode};

fn load(name: &str) -> Model {
    let path = format!("{}/tests/fixtures/{}", env!("CARGO_MANIFEST_DIR"), name);
    let xml = std::fs::read_to_string(&path).expect("read fixture");
    let doc = Document::parse(&xml).expect("parse fixture");
    Model::from_document(&doc)
}

fn opts(dialect: Dialect, mode: ScriptMode) -> ExportOptions {
    ExportOptions {
        dialect,
        mode,
        linux_line_breaks: true,
        ..Default::default()
    }
}

fn count(haystack: &str, needle: &str) -> usize {
    haystack.matches(needle).count()
}

#[test]
fn mysql_creates_simple_model() {
    let model = load("db-sql-create-test.xml");
    let sql = generate_sql(&model, &opts(Dialect::MySql, ScriptMode::Creates));

    assert_eq!(count(&sql, "CREATE TABLE"), 2);
    assert!(sql.contains("CREATE TABLE CLIENT ("));
    assert!(sql.contains("CLIENT_ID INTEGER NOT NULL AUTO_INCREMENT"));
    assert!(sql.contains("CLIENT_NAME VARCHAR(100) NOT NULL"));
    assert!(sql.contains("CLIENT_FLAG CHAR(1) NULL"));
    assert!(sql.contains("PRIMARY KEY(CLIENT_ID)"));
    assert!(sql.contains("UNIQUE INDEX CLIENT_ID_CODE(CLIENT_CODE)"));
    assert!(sql.contains("FOREIGN KEY(CLIENT_ID)"));
    assert!(sql.contains("REFERENCES CLIENT(CLIENT_ID)"));
    assert!(sql.contains("ON DELETE CASCADE"));

    // DBDesigner escapes must be decoded (no literal backslash-n in output).
    assert!(!sql.contains("\\n"));
    // Comments were decoded to real apostrophes and doubled for SQL.
    assert!(sql.contains("COMMENT 'Client''s PK'"));
}

#[test]
fn mysql_drops_reverse_order() {
    let model = load("db-sql-create-test.xml");
    let sql = generate_sql(&model, &opts(Dialect::MySql, ScriptMode::Drops));

    assert_eq!(count(&sql, "DROP TABLE"), 2);
    assert!(sql.contains("DROP TABLE IF EXISTS"));

    let client = sql.find("DROP TABLE IF EXISTS CLIENT;").unwrap();
    let contact = sql.find("DROP TABLE IF EXISTS CONTACT;").unwrap();
    assert!(contact < client, "drops must be in reverse create order");
}

#[test]
fn drop_tables_before_creates() {
    let model = load("db-sql-create-test.xml");
    let options = ExportOptions {
        drop_tables: true,
        ..opts(Dialect::MySql, ScriptMode::Creates)
    };
    let sql = generate_sql(&model, &options);

    let first_drop = sql.find("DROP TABLE").unwrap();
    let first_create = sql.find("CREATE TABLE").unwrap();
    assert!(first_drop < first_create);
}

#[test]
fn sqlite_uses_inline_autoincrement_and_separate_indexes() {
    let model = load("db-sql-create-test.xml");
    let sql = generate_sql(&model, &opts(Dialect::Sqlite, ScriptMode::Creates));

    assert!(sql.contains("CLIENT_ID INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT"));
    assert!(!sql.contains("AUTO_INCREMENT"));
    // SQLite has no inline INDEX clause, so it must be a separate statement.
    assert!(sql.contains("CREATE UNIQUE INDEX CLIENT_ID_CODE ON CLIENT"));
    assert!(!sql.contains("UNIQUE INDEX CLIENT_ID_CODE(CLIENT_CODE)"));
}

#[test]
fn postgres_uses_serial_and_separate_indexes() {
    let model = load("db-sql-create-test.xml");
    let sql = generate_sql(&model, &opts(Dialect::Postgres, ScriptMode::Creates));

    assert!(sql.contains("CLIENT_ID SERIAL"));
    assert!(sql.contains("CREATE UNIQUE INDEX CLIENT_ID_CODE ON CLIENT"));
    assert!(!sql.contains("AUTO_INCREMENT"));
}

#[test]
fn mysql_order_fixture_has_relations_and_no_escapes() {
    let mut model = load("order.xml");
    assert_eq!(model.tables.len(), 14);

    // Two tables belong to linked models; the original omits them unless
    // CreateSQLforLinkedObjects is enabled.
    let exported = model
        .tables
        .iter()
        .filter(|t| !t.is_linked_object && !t.columns.is_empty())
        .count();
    let sql = generate_sql(&model, &opts(Dialect::MySql, ScriptMode::Creates));
    assert_eq!(count(&sql, "CREATE TABLE"), exported);

    model.settings.create_sql_for_linked_objects = true;
    let all = generate_sql(&model, &opts(Dialect::MySql, ScriptMode::Creates));
    assert_eq!(count(&all, "CREATE TABLE"), 14);

    assert!(all.contains("FOREIGN KEY("));
    assert!(all.contains("REFERENCES"));
    assert!(!all.contains("\\n"));
}

#[test]
fn physical_order_puts_referenced_table_first() {
    let model = load("order.xml");
    let sql = generate_sql(&model, &opts(Dialect::MySql, ScriptMode::Creates));

    // "product" has a FK to "productgroup"; FK order must create productgroup first,
    // even though alphabetical order would put product first.
    let product = sql.find("CREATE TABLE product (").unwrap();
    let productgroup = sql.find("CREATE TABLE productgroup (").unwrap();
    assert!(productgroup < product);
}

#[test]
fn enclose_names_quotes_identifiers() {
    let model = load("db-sql-create-test.xml");
    let options = ExportOptions {
        enclose_names: true,
        ..opts(Dialect::MySql, ScriptMode::Creates)
    };
    let sql = generate_sql(&model, &options);
    assert!(sql.contains("CREATE TABLE `CLIENT`"));
    assert!(sql.contains("`CLIENT_ID`"));
}

#[test]
fn standard_inserts_follow_the_option() {
    let model = load("order.xml");
    let product = model.tables.iter().find(|t| t.name == "product").unwrap();
    assert!(product.standard_inserts.contains("INSERT INTO product"));

    let with = generate_sql(&model, &opts(Dialect::MySql, ScriptMode::Creates));
    assert!(with.contains("INSERT INTO product"));

    let mut without_opts = opts(Dialect::MySql, ScriptMode::Creates);
    without_opts.standard_inserts = false;
    let without = generate_sql(&model, &without_opts);
    assert!(!without.contains("INSERT INTO product"));
}

#[test]
fn table_prefix_is_applied_to_sql() {
    let mut model = load("order.xml");
    assert_eq!(model.table_prefixes.len(), 3);
    let product = model
        .tables
        .iter_mut()
        .find(|t| t.name == "product")
        .expect("product");
    product.table_prefix = 1; // "OnlineStore"

    let sql = generate_sql(&model, &opts(Dialect::MySql, ScriptMode::Creates));
    assert!(sql.contains("CREATE TABLE OnlineStore.product ("));
}

#[test]
fn region_table_type_override_is_applied() {
    let model = load("order.xml");
    let sql = generate_sql(&model, &opts(Dialect::MySql, ScriptMode::Creates));
    // SystemTables region sets OverwriteTableType=1 / TableType=1 (InnoDB).
    assert!(sql.contains("ENGINE=InnoDB"));
}

#[test]
fn mysql_table_options_are_exported() {
    let model = load("order.xml");
    let product = model.tables.iter().find(|t| t.name == "product").unwrap();
    assert!(product.table_options.contains("NextAutoIncVal=100"));

    let sql = generate_sql(&model, &opts(Dialect::MySql, ScriptMode::Creates));
    assert!(sql.contains("AUTO_INCREMENT = 100"));
    assert!(sql.contains("PASSWORD = \"theproducts123\""));
    assert!(sql.contains("CHECKSUM = 1"));

    let mut without_opts = opts(Dialect::MySql, ScriptMode::Creates);
    without_opts.table_options = false;
    let without = generate_sql(&model, &without_opts);
    assert!(!without.contains("AUTO_INCREMENT = 100"));
}

#[test]
fn oracle_and_sqlserver_dialects() {
    let model = load("db-sql-create-test.xml");

    let oracle = generate_sql(&model, &opts(Dialect::Oracle, ScriptMode::Creates));
    assert!(oracle.contains("CREATE TABLE CLIENT ("));
    assert!(oracle.contains("GENERATED BY DEFAULT ON NULL AS IDENTITY"));
    assert!(!oracle.contains("AUTO_INCREMENT"));
    assert!(oracle.contains("CREATE UNIQUE INDEX CLIENT_ID_CODE ON CLIENT"));

    let mssql = generate_sql(&model, &opts(Dialect::SqlServer, ScriptMode::Creates));
    assert!(mssql.contains("CREATE TABLE CLIENT ("));
    assert!(mssql.contains("IDENTITY(1,1)"));
    assert!(mssql.contains("FOREIGN KEY(CLIENT_ID)"));
    assert!(!mssql.contains("AUTO_INCREMENT"));
}
