use dbd_core::{generate_simple_web_front, Document, Model};

#[test]
fn generates_php_front_end() {
    let path = format!(
        "{}/tests/fixtures/db-sql-create-test.xml",
        env!("CARGO_MANIFEST_DIR")
    );
    let xml = std::fs::read_to_string(path).unwrap();
    let doc = Document::parse(&xml).unwrap();
    let model = Model::from_document(&doc);

    let php = generate_simple_web_front(&model);
    assert!(php.starts_with("<?php"));
    assert!(php.contains("'CLIENT'"));
    assert!(php.contains("'CONTACT'"));
    assert!(php.contains("fetch_assoc"));
    assert!(php.contains("SimpleWebFront"));
}
