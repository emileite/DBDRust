use dbd_core::{apply_model, Document, Model, ModelSummary};

fn load(name: &str) -> (Document, Model) {
    let path = format!("{}/tests/fixtures/{}", env!("CARGO_MANIFEST_DIR"), name);
    let xml = std::fs::read_to_string(&path).expect("read fixture");
    let doc = Document::parse(&xml).expect("parse fixture");
    let model = Model::from_document(&doc);
    (doc, model)
}

#[test]
fn apply_model_roundtrips_counts_and_preserves_metadata() {
    let (mut doc, model) = load("order.xml");

    apply_model(&mut doc, &model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);
    let summary = ModelSummary::from_model(&model2, &reparsed);

    assert_eq!(summary.tables, 14);
    assert_eq!(summary.columns, 58);
    assert_eq!(summary.relations, 11);
    // Notes/images/plugin data live outside TABLES/RELATIONS and are preserved.
    assert_eq!(summary.notes, 3);
    assert_eq!(summary.images, 2);
    assert_eq!(summary.datatypes, 36);
    assert_eq!(summary.model_name, "order");
}

#[test]
fn apply_model_persists_table_rename_and_new_table() {
    let (mut doc, mut model) = load("db-sql-create-test.xml");

    model.tables[0].name = "RENAMED".to_string();
    let new_id = model.tables.iter().map(|t| t.id).max().unwrap_or(0) + 1;
    model.tables.push(dbd_core::Table {
        id: new_id,
        name: "ADDED".to_string(),
        x: 10.0,
        y: 20.0,
        table_type: 0,
        table_prefix: 0,
        nm_table: false,
        temporary: false,
        comments: String::new(),
        standard_inserts: String::new(),
        table_options: String::new(),
        is_linked_object: false,
        columns: vec![dbd_core::Column {
            id: new_id + 1,
            name: "id".to_string(),
            pos: 0,
            id_datatype: 5,
            datatype_params: String::new(),
            width: -1,
            prec: -1,
            primary_key: true,
            not_null: true,
            auto_inc: true,
            is_foreign_key: false,
            default_value: String::new(),
            comments: String::new(),
            option_selected: Vec::new(),
        }],
        indices: vec![dbd_core::Index {
            id: new_id + 2,
            name: "PRIMARY".to_string(),
            kind: 0,
            fk_ref_def_obj_id: -1,
            columns: vec![dbd_core::IndexColumn {
                id_column: new_id + 1,
                length_param: 0,
            }],
        }],
    });

    apply_model(&mut doc, &model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);

    assert!(model2.tables.iter().any(|t| t.name == "RENAMED"));
    assert!(model2.tables.iter().any(|t| t.name == "ADDED"));
    assert_eq!(model2.tables.len(), 3);
    assert_eq!(model2.relations.len(), 1);
    // The relation FK still points at a real table/column.
    let rel = &model2.relations[0];
    assert!(!rel.fk_fields.is_empty());
}

#[test]
fn apply_model_preserves_standard_inserts() {
    let (mut doc, model) = load("order.xml");
    apply_model(&mut doc, &model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);
    let product = model2
        .tables
        .iter()
        .find(|t| t.name == "product")
        .expect("product table");
    assert!(product.standard_inserts.contains("INSERT INTO product"));
}

#[test]
fn apply_model_preserves_notes_and_images() {
    let (mut doc, model) = load("order.xml");
    assert_eq!(model.notes.len(), 3);
    assert_eq!(model.images.len(), 2);

    apply_model(&mut doc, &model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);

    assert_eq!(model2.notes.len(), 3);
    assert_eq!(model2.images.len(), 2);
    assert!(model2.notes.iter().any(|n| !n.text.is_empty()));
    assert!(model2.images.iter().any(|i| !i.img_data.is_empty()));
    assert!(model2.images.iter().all(|i| !i.img_format.is_empty()));
}

#[test]
fn apply_model_preserves_regions() {
    let (mut doc, model) = load("order.xml");
    assert_eq!(model.regions.len(), 3);

    apply_model(&mut doc, &model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);

    assert_eq!(model2.regions.len(), 3);
    assert!(model2.regions.iter().any(|r| r.name == "OnlineStore"));
    assert!(model2
        .regions
        .iter()
        .all(|r| r.width > 0.0 && r.height > 0.0));
}

#[test]
fn apply_model_preserves_table_options() {
    let (mut doc, model) = load("order.xml");
    let product = model.tables.iter().find(|t| t.name == "product").unwrap();
    assert!(product.table_options.contains("NextAutoIncVal=100"));

    apply_model(&mut doc, &model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);
    let product2 = model2.tables.iter().find(|t| t.name == "product").unwrap();
    assert!(product2.table_options.contains("NextAutoIncVal=100"));
}

#[test]
fn apply_model_preserves_relation_details() {
    let (mut doc, model) = load("order.xml");
    assert!(model
        .relations
        .iter()
        .any(|r| r.optional_start && r.optional_end));
    assert!(model.relations.iter().any(|r| !r.comments.is_empty()));

    apply_model(&mut doc, &model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);

    assert!(model2
        .relations
        .iter()
        .any(|r| r.optional_start && r.optional_end));
    assert!(model2.relations.iter().any(|r| !r.comments.is_empty()));
}

#[test]
fn apply_model_preserves_datatypes() {
    let (mut doc, model) = load("order.xml");
    assert_eq!(model.datatypes.len(), 36);
    assert!(model.datatypes.iter().any(|d| !d.params.is_empty()));
    assert!(model.datatypes.iter().any(|d| !d.option_names.is_empty()));

    apply_model(&mut doc, &model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);
    assert_eq!(model2.datatypes, model.datatypes);
}

#[test]
fn apply_model_preserves_query_commands() {
    let (mut doc, model) = load("order.xml");
    assert_eq!(model.query_commands.len(), 11);

    apply_model(&mut doc, &model);
    let reparsed = Document::parse(&doc.to_xml_string()).expect("re-parse");
    let model2 = Model::from_document(&reparsed);
    assert_eq!(model2.query_commands, model.query_commands);
}
