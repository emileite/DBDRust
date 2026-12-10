use dbd_core::{Document, Model, ModelSummary};

fn fixture(name: &str) -> String {
    let path = format!("{}/tests/fixtures/{}", env!("CARGO_MANIFEST_DIR"), name);
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"))
}

#[test]
fn loads_order_model() {
    let xml = fixture("order.xml");
    let doc = Document::parse(&xml).expect("parse order.xml");
    let model = Model::from_document(&doc);
    let summary = ModelSummary::from_model(&model, &doc);

    assert_eq!(summary.model_name, "order");
    assert_eq!(summary.database_type, "MySQL");
    assert_eq!(summary.tables, 14);
    assert_eq!(summary.columns, 58);
    assert_eq!(summary.relations, 11);
    assert_eq!(summary.indices, 16);
    assert_eq!(summary.notes, 3);
    assert_eq!(summary.images, 2);
    assert_eq!(summary.datatypes, 36);
}

#[test]
fn roundtrip_order_model_is_lossless() {
    let xml = fixture("order.xml");
    let doc = Document::parse(&xml).expect("parse order.xml");
    let serialized = doc.to_xml_string();
    let reparsed = Document::parse(&serialized).expect("re-parse serialized order.xml");

    assert_eq!(doc, reparsed, "round-trip must preserve the XML tree");

    let model = Model::from_document(&reparsed);
    assert_eq!(model.tables.len(), 14);
    assert_eq!(model.column_count(), 58);
    assert_eq!(model.relations.len(), 11);
    assert_eq!(model.index_count(), 16);
}

#[test]
fn loads_simple_model() {
    let xml = fixture("db-sql-create-test.xml");
    let doc = Document::parse(&xml).expect("parse db-sql-create-test.xml");
    let model = Model::from_document(&doc);
    let summary = ModelSummary::from_model(&model, &doc);

    assert_eq!(summary.tables, 2);
    assert_eq!(summary.columns, 8);
    assert_eq!(summary.relations, 1);
    assert_eq!(summary.indices, 4);
}

#[test]
fn parses_settings_relations_and_roundtrips() {
    let xml = fixture("db-sql-create-test.xml");
    let doc = Document::parse(&xml).expect("parse db-sql-create-test.xml");
    let model = Model::from_document(&doc);

    assert_eq!(model.settings.database_type, "MySQL");
    assert_eq!(model.settings.db_quote_character, "`");

    let relation = model.relations.first().expect("one relation");
    assert!(!relation.name.is_empty());
    assert!(!relation.fk_fields.is_empty());

    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    assert_eq!(doc, reparsed);
}

#[test]
fn loads_bookshop_example() {
    let xml = fixture("bookshop.xml");
    let doc = Document::parse(&xml).expect("parse bookshop.xml");
    let model = Model::from_document(&doc);
    let summary = ModelSummary::from_model(&model, &doc);

    assert_eq!(summary.tables, 10);
    assert_eq!(summary.columns, 51);
    assert_eq!(summary.relations, 12);
    assert_eq!(summary.indices, 22);
    assert_eq!(summary.notes, 0);
    assert_eq!(summary.images, 0);
    assert_eq!(summary.datatypes, 43);

    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    assert_eq!(doc, reparsed);
}
