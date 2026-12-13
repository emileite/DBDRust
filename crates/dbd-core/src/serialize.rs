//! Writes an edited [`Model`] back into a DBDesigner [`Document`].
//!
//! The model only owns tables/relations; everything else (settings, datatypes,
//! notes, images, plugin/query data) stays untouched. This lets the app persist
//! canvas edits while preserving the rest of the loaded file.

use crate::model::{
    Column, Datatype, ImageObj, Index, Model, Note, QueryCommand, Region, Relation, Table,
};
use crate::xml::{Child, Document, Element};

fn el(name: &str, attributes: Vec<(String, String)>, children: Vec<Child>) -> Element {
    Element {
        name: name.to_string(),
        attributes,
        children,
    }
}

fn a(key: &str, value: impl Into<String>) -> (String, String) {
    (key.to_string(), value.into())
}

fn a_int(key: &str, value: i32) -> (String, String) {
    (key.to_string(), value.to_string())
}

fn a_bool(key: &str, value: bool) -> (String, String) {
    (key.to_string(), if value { "1" } else { "0" }.to_string())
}

fn a_num(key: &str, value: f64) -> (String, String) {
    let text = if value.fract().abs() < 1e-9 {
        format!("{}", value as i64)
    } else {
        format!("{value:.2}")
    };
    (key.to_string(), text)
}

fn column_element(column: &Column) -> Element {
    let attrs = vec![
        a_int("ID", column.id),
        a("ColName", &column.name),
        a("PrevColName", ""),
        a_int("Pos", column.pos),
        a_int("idDatatype", column.id_datatype),
        a("DatatypeParams", &column.datatype_params),
        a_int("Width", column.width),
        a_int("Prec", column.prec),
        a_bool("PrimaryKey", column.primary_key),
        a_bool("NotNull", column.not_null),
        a_bool("AutoInc", column.auto_inc),
        a_bool("IsForeignKey", column.is_foreign_key),
        a("DefaultValue", &column.default_value),
        a("Comments", &column.comments),
    ];

    let mut children = Vec::new();
    if !column.option_selected.is_empty() {
        let options = column
            .option_selected
            .iter()
            .map(|selected| {
                Child::Element(el(
                    "OPTIONSELECT",
                    vec![a("Value", if *selected { "1" } else { "0" })],
                    vec![],
                ))
            })
            .collect();
        children.push(Child::Element(el("OPTIONSELECTED", vec![], options)));
    }

    el("COLUMN", attrs, children)
}

fn index_element(index: &Index) -> Element {
    let index_columns = index
        .columns
        .iter()
        .map(|ic| {
            Child::Element(el(
                "INDEXCOLUMN",
                vec![
                    a_int("idColumn", ic.id_column),
                    a_int("LengthParam", ic.length_param),
                ],
                vec![],
            ))
        })
        .collect();

    el(
        "INDEX",
        vec![
            a_int("ID", index.id),
            a("IndexName", &index.name),
            a_int("IndexKind", index.kind),
            a_int("FKRefDef_Obj_id", index.fk_ref_def_obj_id),
        ],
        vec![Child::Element(el("INDEXCOLUMNS", vec![], index_columns))],
    )
}

fn table_element(table: &Table, order_pos: i32) -> Element {
    let columns = table
        .columns
        .iter()
        .map(|c| Child::Element(column_element(c)))
        .collect();
    let indices = table
        .indices
        .iter()
        .map(|i| Child::Element(index_element(i)))
        .collect();

    let use_standard_inserts = !table.standard_inserts.trim().is_empty();

    el(
        "TABLE",
        vec![
            a_int("ID", table.id),
            a("Tablename", &table.name),
            a("PrevTableName", ""),
            a_num("XPos", table.x),
            a_num("YPos", table.y),
            a_int("TableType", table.table_type),
            a_int("TablePrefix", table.table_prefix),
            a_bool("nmTable", table.nm_table),
            a_bool("Temporary", table.temporary),
            a_bool("UseStandardInserts", use_standard_inserts),
            a("StandardInserts", &table.standard_inserts),
            a("TableOptions", &table.table_options),
            a("Comments", &table.comments),
            a("Collapsed", "0"),
            a_bool("IsLinkedObject", table.is_linked_object),
            a("IDLinkedModel", "-1"),
            a("Obj_id_Linked", "-1"),
            a_int("OrderPos", order_pos),
        ],
        vec![
            Child::Element(el("COLUMNS", vec![], columns)),
            Child::Element(el("INDICES", vec![], indices)),
        ],
    )
}

fn relation_element(relation: &Relation, order_pos: i32) -> Element {
    let fk_fields = relation
        .fk_fields
        .iter()
        .map(|(src, dest)| format!("{src}={dest}"))
        .collect::<Vec<_>>()
        .join("\n");
    let fk_fields = if fk_fields.is_empty() {
        String::new()
    } else {
        format!("{fk_fields}\n")
    };
    let ref_def = format!(
        "Matching={}\nOnDelete={}\nOnUpdate={}\n",
        relation.matching, relation.on_delete, relation.on_update
    );

    el(
        "RELATION",
        vec![
            a_int("ID", relation.id),
            a("RelationName", &relation.name),
            a_int("Kind", relation.kind),
            a_int("SrcTable", relation.src_table),
            a_int("DestTable", relation.dest_table),
            a("FKFields", fk_fields),
            a("FKFieldsComments", &relation.fk_fields_comments),
            a("relDirection", "1"),
            a("MidOffset", "0"),
            a_bool("OptionalStart", relation.optional_start),
            a_bool("OptionalEnd", relation.optional_end),
            a("CaptionOffsetX", "0"),
            a("CaptionOffsetY", "0"),
            a("StartIntervalOffsetX", "0"),
            a("StartIntervalOffsetY", "0"),
            a("EndIntervalOffsetX", "0"),
            a("EndIntervalOffsetY", "0"),
            a_bool("CreateRefDef", relation.create_ref_def),
            a_bool("Invisible", relation.invisible),
            a("RefDef", ref_def),
            a("Comments", &relation.comments),
            a("FKRefDefIndex_Obj_id", "-1"),
            a("Splitted", "0"),
            a("IsLinkedObject", "0"),
            a("IDLinkedModel", "-1"),
            a("Obj_id_Linked", "-1"),
            a_int("OrderPos", order_pos),
        ],
        vec![],
    )
}

fn note_element(note: &Note, order_pos: i32) -> Element {
    el(
        "NOTE",
        vec![
            a_int("ID", note.id),
            a("NoteName", &note.name),
            a_num("XPos", note.x),
            a_num("YPos", note.y),
            a("NoteText", &note.text),
            a("IsLinkedObject", "0"),
            a("IDLinkedModel", "-1"),
            a("Obj_id_Linked", "-1"),
            a_int("OrderPos", order_pos),
        ],
        vec![],
    )
}

fn image_element(image: &ImageObj, order_pos: i32) -> Element {
    el(
        "IMAGE",
        vec![
            a_int("ID", image.id),
            a("ImageName", &image.name),
            a_num("XPos", image.x),
            a_num("YPos", image.y),
            a_num("Width", image.width),
            a_num("Height", image.height),
            a_bool("StrechImg", image.stretch),
            a_num("ImgWidth", image.img_width),
            a_num("ImgHeight", image.img_height),
            a("ImgFormat", &image.img_format),
            a("ImgData", &image.img_data),
            a("IsLinkedObject", "0"),
            a("IDLinkedModel", "-1"),
            a("Obj_id_Linked", "-1"),
            a_int("OrderPos", order_pos),
        ],
        vec![],
    )
}

fn region_element(region: &Region, order_pos: i32) -> Element {
    el(
        "REGION",
        vec![
            a_int("ID", region.id),
            a("RegionName", &region.name),
            a_num("XPos", region.x),
            a_num("YPos", region.y),
            a_num("Width", region.width),
            a_num("Height", region.height),
            a_int("RegionColor", region.color),
            a_int("TablePrefix", region.table_prefix),
            a_int("TableType", region.table_type),
            a_bool("OverwriteTablePrefix", region.overwrite_table_prefix),
            a_bool("OverwriteTableType", region.overwrite_table_type),
            a("Comments", &region.comments),
            a("IsLinkedObject", "0"),
            a("IDLinkedModel", "-1"),
            a("Obj_id_Linked", "-1"),
            a_int("OrderPos", order_pos),
        ],
        vec![],
    )
}

fn query_record_element(command: &QueryCommand) -> Element {
    el(
        "QUERYRECORD",
        vec![
            a_int("SQLCmdType", command.sql_cmd_type),
            a("StoredPosition", &command.stored_position),
            a("SQLText", &command.sql_text),
        ],
        vec![],
    )
}

fn query_data_element(model: &Model) -> Element {
    let records = model
        .query_commands
        .iter()
        .map(|command| Child::Element(query_record_element(command)))
        .collect();
    el(
        "QUERYDATA",
        vec![],
        vec![Child::Element(el("QUERYRECORDS", vec![], records))],
    )
}

fn datatype_element(datatype: &Datatype) -> Element {
    let mut children = Vec::new();
    if !datatype.params.is_empty() {
        let params = datatype
            .params
            .iter()
            .map(|name| Child::Element(el("PARAM", vec![a("Name", name)], vec![])))
            .collect();
        children.push(Child::Element(el("PARAMS", vec![], params)));
    }
    if !datatype.option_names.is_empty() {
        let options = datatype
            .option_names
            .iter()
            .enumerate()
            .map(|(index, name)| {
                let default = datatype
                    .option_defaults
                    .get(index)
                    .copied()
                    .unwrap_or(false);
                Child::Element(el(
                    "OPTION",
                    vec![a("Name", name), a_bool("Default", default)],
                    vec![],
                ))
            })
            .collect();
        children.push(Child::Element(el("OPTIONS", vec![], options)));
    }

    el(
        "DATATYPE",
        vec![
            a_int("ID", datatype.id),
            a_int("IDGroup", datatype.id_group),
            a("TypeName", &datatype.type_name),
            a("Description", &datatype.description),
            a_int("ParamCount", datatype.param_count),
            a_int("OptionCount", datatype.option_count),
            a_bool("ParamRequired", datatype.param_required),
            a_bool("EditParamsAsString", datatype.edit_params_as_string),
            a_int("SynonymGroup", datatype.synonym_group),
            a_bool("PhysicalMapping", datatype.physical_mapping),
            a("PhysicalTypeName", &datatype.physical_type_name),
        ],
        children,
    )
}

fn datatypes_element(model: &Model) -> Element {
    let datatypes = model
        .datatypes
        .iter()
        .map(|datatype| Child::Element(datatype_element(datatype)))
        .collect();
    el("DATATYPES", vec![], datatypes)
}

fn metadata_index(root: &mut Element) -> usize {
    if let Some(pos) = root
        .children
        .iter()
        .position(|c| matches!(c, Child::Element(e) if e.name == "METADATA"))
    {
        return pos;
    }
    root.children
        .push(Child::Element(el("METADATA", vec![], vec![])));
    root.children.len() - 1
}

fn set_child(parent: &mut Element, new: Element) {
    if let Some(pos) = parent
        .children
        .iter()
        .position(|c| matches!(c, Child::Element(e) if e.name == new.name))
    {
        parent.children[pos] = Child::Element(new);
    } else {
        parent.children.push(Child::Element(new));
    }
}

/// Replaces the `<TABLES>` and `<RELATIONS>` containers in `doc` with the ones
/// described by `model`, keeping every other element of the document intact.
pub fn apply_model(doc: &mut Document, model: &Model) {
    let idx = metadata_index(&mut doc.root);
    let metadata = match &mut doc.root.children[idx] {
        Child::Element(e) => e,
        _ => unreachable!("metadata is an element"),
    };

    let mut order = 1;
    let tables = model
        .tables
        .iter()
        .map(|table| {
            let element = table_element(table, order);
            order += 1;
            Child::Element(element)
        })
        .collect();
    set_child(metadata, el("TABLES", vec![], tables));

    let relations = model
        .relations
        .iter()
        .map(|relation| {
            let element = relation_element(relation, order);
            order += 1;
            Child::Element(element)
        })
        .collect();
    set_child(metadata, el("RELATIONS", vec![], relations));

    let regions = model
        .regions
        .iter()
        .map(|region| {
            let element = region_element(region, order);
            order += 1;
            Child::Element(element)
        })
        .collect();
    set_child(metadata, el("REGIONS", vec![], regions));

    let notes = model
        .notes
        .iter()
        .map(|note| {
            let element = note_element(note, order);
            order += 1;
            Child::Element(element)
        })
        .collect();
    set_child(metadata, el("NOTES", vec![], notes));

    let images = model
        .images
        .iter()
        .map(|image| {
            let element = image_element(image, order);
            order += 1;
            Child::Element(element)
        })
        .collect();
    set_child(metadata, el("IMAGES", vec![], images));

    // Persist datatype definitions under SETTINGS.
    let settings_index = doc
        .root
        .children
        .iter()
        .position(|c| matches!(c, Child::Element(e) if e.name == "SETTINGS"))
        .unwrap_or_else(|| {
            doc.root
                .children
                .insert(0, Child::Element(el("SETTINGS", vec![], vec![])));
            0
        });
    if let Child::Element(settings) = &mut doc.root.children[settings_index] {
        set_child(settings, datatypes_element(model));
    }

    set_child(&mut doc.root, query_data_element(model));
}

/// Builds a fresh DBDesigner document from a model (used for reverse-engineered models).
pub fn model_to_document(model: &Model) -> Document {
    let globals = el(
        "GLOBALSETTINGS",
        vec![
            a("ModelName", &model.settings.model_name),
            a("DatabaseType", &model.settings.database_type),
            a("DBQuoteCharacter", &model.settings.db_quote_character),
            a_num("ZoomFac", model.settings.zoom_factor),
            a_num("XPos", model.settings.x_pos),
            a_num("YPos", model.settings.y_pos),
            a_int("CanvasWidth", model.settings.canvas_width),
            a_int("CanvasHeight", model.settings.canvas_height),
            a_int("DefaultDataType", model.settings.default_data_type),
            a_int("DefaultTablePrefix", model.settings.default_table_prefix),
            a_bool(
                "CreateSQLforLinkedObjects",
                model.settings.create_sql_for_linked_objects,
            ),
            a_bool("TableNameInRefs", model.settings.table_name_in_refs),
            a_bool(
                "ActivateRefDefForNewRelations",
                model.settings.activate_ref_def_for_new_relations,
            ),
            a("FKPrefix", &model.settings.fk_prefix),
            a("FKPostfix", &model.settings.fk_postfix),
            a_bool(
                "CreateFKRefDefIndex",
                model.settings.create_fk_ref_def_index,
            ),
        ],
        vec![],
    );
    let settings = el("SETTINGS", vec![], vec![Child::Element(globals)]);

    let datatypes_el = datatypes_element(model);
    let metadata = el("METADATA", vec![], vec![]);

    let mut doc = Document {
        declaration: Some("<?xml version=\"1.0\" standalone=\"yes\" ?>".to_string()),
        root: el(
            "DBMODEL",
            vec![a("Version", "4.0")],
            vec![
                Child::Element(settings),
                Child::Element(datatypes_el),
                Child::Element(metadata),
            ],
        ),
    };
    apply_model(&mut doc, model);
    doc
}
