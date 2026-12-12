use dbd_core::{generate_html_report, Document, Model};

#[test]
fn generates_html_report() {
    let path = format!(
        "{}/tests/fixtures/db-sql-create-test.xml",
        env!("CARGO_MANIFEST_DIR")
    );
    let xml = std::fs::read_to_string(path).unwrap();
    let doc = Document::parse(&xml).unwrap();
    let model = Model::from_document(&doc);

    let html = generate_html_report(&model);
    assert!(html.contains("<!doctype html>"));
    assert!(html.contains("Table: <code>CLIENT</code>"));
    assert!(html.contains("Table: <code>CONTACT</code>"));
    assert!(html.contains("Relations"));
    assert!(html.contains("<table>"));
}
