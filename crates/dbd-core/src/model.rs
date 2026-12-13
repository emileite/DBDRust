//! Typed view over the DBDesigner `<DBMODEL>` tree.
//!
//! Constants and attribute names mirror the original `EERModel.pas` so that files
//! exported by DBDesigner can be read without loss.

use crate::xml::{Document, Element};
use serde::{Deserialize, Serialize};

// Relation kinds (EERModel.pas: rk_*).
pub const RK_11: i32 = 0;
pub const RK_1N: i32 = 1;
pub const RK_1N_NONID: i32 = 2;
pub const RK_NM: i32 = 3;
pub const RK_11_SUB: i32 = 4;
pub const RK_11_NONID: i32 = 5;

// Index kinds (EERModel.pas: ik_*).
pub const IK_PRIMARY: i32 = 0;
pub const IK_INDEX: i32 = 1;
pub const IK_UNIQUE: i32 = 2;
pub const IK_FULLTEXT: i32 = 3;

// Referential actions (RefDef OnDelete/OnUpdate codes).
pub const ACTION_RESTRICT: i32 = 0;
pub const ACTION_CASCADE: i32 = 1;
pub const ACTION_SET_NULL: i32 = 2;
pub const ACTION_NO_ACTION: i32 = 3;
pub const ACTION_SET_DEFAULT: i32 = 4;

fn attr<'a>(el: &'a Element, name: &str) -> &'a str {
    el.attr(name).unwrap_or("")
}

fn attr_string(el: &Element, name: &str) -> String {
    el.attr(name).unwrap_or("").to_string()
}

fn attr_i32(el: &Element, name: &str, default: i32) -> i32 {
    el.attr(name)
        .and_then(|v| v.trim().parse::<i32>().ok())
        .unwrap_or(default)
}

fn attr_f64(el: &Element, name: &str, default: f64) -> f64 {
    el.attr(name)
        .and_then(|v| v.trim().parse::<f64>().ok())
        .unwrap_or(default)
}

fn attr_bool(el: &Element, name: &str, default: bool) -> bool {
    match el.attr(name) {
        Some("1") | Some("true") | Some("True") => true,
        Some("0") | Some("false") | Some("False") => false,
        _ => default,
    }
}

/// Global model settings (`<SETTINGS><GLOBALSETTINGS/>`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GlobalSettings {
    pub model_name: String,
    pub database_type: String,
    pub db_quote_character: String,
    pub zoom_factor: f64,
    pub x_pos: f64,
    pub y_pos: f64,
    pub canvas_width: i32,
    pub canvas_height: i32,
    pub default_data_type: i32,
    pub default_table_prefix: i32,
    pub create_sql_for_linked_objects: bool,
    /// Use the source table name as part of generated FK column names.
    pub table_name_in_refs: bool,
    /// Emit the FK definition for newly created relations.
    pub activate_ref_def_for_new_relations: bool,
    /// Prefix/suffix added to generated FK column names.
    pub fk_prefix: String,
    pub fk_postfix: String,
    /// Create an index for each relation's FK definition.
    pub create_fk_ref_def_index: bool,
}

impl Default for GlobalSettings {
    fn default() -> Self {
        Self {
            model_name: String::new(),
            database_type: "MySQL".to_string(),
            db_quote_character: "`".to_string(),
            zoom_factor: 100.0,
            x_pos: 0.0,
            y_pos: 0.0,
            canvas_width: 4096,
            canvas_height: 2842,
            default_data_type: 5,
            default_table_prefix: 0,
            create_sql_for_linked_objects: false,
            table_name_in_refs: false,
            activate_ref_def_for_new_relations: false,
            fk_prefix: String::new(),
            fk_postfix: String::new(),
            create_fk_ref_def_index: false,
        }
    }
}

impl GlobalSettings {
    pub fn from_element(el: Option<&Element>) -> Self {
        match el {
            Some(e) => Self {
                model_name: attr_string(e, "ModelName"),
                database_type: {
                    let v = attr_string(e, "DatabaseType");
                    if v.is_empty() {
                        "MySQL".to_string()
                    } else {
                        v
                    }
                },
                db_quote_character: {
                    let v = attr_string(e, "DBQuoteCharacter");
                    if v.is_empty() {
                        "`".to_string()
                    } else {
                        v
                    }
                },
                zoom_factor: attr_f64(e, "ZoomFac", 100.0),
                x_pos: attr_f64(e, "XPos", 0.0),
                y_pos: attr_f64(e, "YPos", 0.0),
                canvas_width: attr_i32(e, "CanvasWidth", 4096),
                canvas_height: attr_i32(e, "CanvasHeight", 2842),
                default_data_type: attr_i32(e, "DefaultDataType", 5),
                default_table_prefix: attr_i32(e, "DefaultTablePrefix", 0),
                create_sql_for_linked_objects: attr_bool(e, "CreateSQLforLinkedObjects", false),
                table_name_in_refs: attr_bool(e, "TableNameInRefs", false),
                activate_ref_def_for_new_relations: attr_bool(
                    e,
                    "ActivateRefDefForNewRelations",
                    false,
                ),
                fk_prefix: attr_string(e, "FKPrefix"),
                fk_postfix: attr_string(e, "FKPostfix"),
                create_fk_ref_def_index: attr_bool(e, "CreateFKRefDefIndex", false),
            },
            None => Self::default(),
        }
    }
}

/// A datatype definition (`<DATATYPE>`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Datatype {
    pub id: i32,
    pub id_group: i32,
    pub type_name: String,
    pub param_count: i32,
    pub option_count: i32,
    pub param_required: bool,
    pub synonym_group: i32,
    pub physical_mapping: bool,
    pub physical_type_name: String,
    /// Human-readable description (DBDesigner `Description`).
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub edit_params_as_string: bool,
    /// Names of the type parameters in order (e.g. `length`, `decimals`).
    #[serde(default)]
    pub params: Vec<String>,
    /// Names of the type options in order (e.g. `UNSIGNED`, `ZEROFILL` for MySQL).
    pub option_names: Vec<String>,
    /// Default selected state for each option.
    #[serde(default)]
    pub option_defaults: Vec<bool>,
}

impl Datatype {
    pub fn from_element(el: &Element) -> Self {
        let params = el
            .child("PARAMS")
            .map(|p| {
                p.children_named("PARAM")
                    .map(|param| attr_string(param, "Name"))
                    .collect()
            })
            .unwrap_or_default();

        let option_names = el
            .child("OPTIONS")
            .map(|o| {
                o.children_named("OPTION")
                    .map(|opt| attr_string(opt, "Name"))
                    .collect()
            })
            .unwrap_or_default();

        let option_defaults = el
            .child("OPTIONS")
            .map(|o| {
                o.children_named("OPTION")
                    .map(|opt| attr_bool(opt, "Default", false))
                    .collect()
            })
            .unwrap_or_default();

        Self {
            id: attr_i32(el, "ID", 0),
            id_group: attr_i32(el, "IDGroup", 0),
            type_name: attr_string(el, "TypeName"),
            param_count: attr_i32(el, "ParamCount", 0),
            option_count: attr_i32(el, "OptionCount", 0),
            param_required: attr_bool(el, "ParamRequired", false),
            synonym_group: attr_i32(el, "SynonymGroup", 0),
            physical_mapping: attr_bool(el, "PhysicalMapping", false),
            physical_type_name: attr_string(el, "PhysicalTypeName"),
            description: attr_string(el, "Description"),
            edit_params_as_string: attr_bool(el, "EditParamsAsString", false),
            params,
            option_names,
            option_defaults,
        }
    }

    /// The name used in SQL: `PhysicalTypeName` when set, else `TypeName`.
    pub fn sql_type_name(&self) -> &str {
        if self.physical_type_name.is_empty() {
            &self.type_name
        } else {
            &self.physical_type_name
        }
    }
}

/// A table column (`<COLUMN>`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Column {
    pub id: i32,
    pub name: String,
    pub pos: i32,
    pub id_datatype: i32,
    pub datatype_params: String,
    pub width: i32,
    pub prec: i32,
    pub primary_key: bool,
    pub not_null: bool,
    pub auto_inc: bool,
    pub is_foreign_key: bool,
    pub default_value: String,
    pub comments: String,
    pub option_selected: Vec<bool>,
}

impl Column {
    pub fn from_element(el: &Element) -> Self {
        let option_selected = el
            .child("OPTIONSELECTED")
            .map(|o| {
                o.children_named("OPTIONSELECT")
                    .map(|opt| opt.attr("Value") == Some("1"))
                    .collect()
            })
            .unwrap_or_default();

        Self {
            id: attr_i32(el, "ID", 0),
            name: attr_string(el, "ColName"),
            pos: attr_i32(el, "Pos", 0),
            id_datatype: attr_i32(el, "idDatatype", 0),
            datatype_params: attr_string(el, "DatatypeParams"),
            width: attr_i32(el, "Width", -1),
            prec: attr_i32(el, "Prec", -1),
            primary_key: attr_bool(el, "PrimaryKey", false),
            not_null: attr_bool(el, "NotNull", false),
            auto_inc: attr_bool(el, "AutoInc", false),
            is_foreign_key: attr_bool(el, "IsForeignKey", false),
            default_value: attr_string(el, "DefaultValue"),
            comments: attr_string(el, "Comments"),
            option_selected,
        }
    }
}

/// A single column inside an index (`<INDEXCOLUMN>`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct IndexColumn {
    pub id_column: i32,
    pub length_param: i32,
}

/// An index (`<INDEX>`), nested inside a table.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Index {
    pub id: i32,
    pub name: String,
    pub kind: i32,
    pub fk_ref_def_obj_id: i32,
    pub columns: Vec<IndexColumn>,
}

impl Index {
    pub fn from_element(el: &Element) -> Self {
        let columns = el
            .child("INDEXCOLUMNS")
            .map(|c| {
                c.children_named("INDEXCOLUMN")
                    .map(|col| IndexColumn {
                        id_column: attr_i32(col, "idColumn", 0),
                        length_param: attr_i32(col, "LengthParam", 0),
                    })
                    .collect()
            })
            .unwrap_or_default();

        Self {
            id: attr_i32(el, "ID", 0),
            name: attr_string(el, "IndexName"),
            kind: attr_i32(el, "IndexKind", IK_INDEX),
            fk_ref_def_obj_id: attr_i32(el, "FKRefDef_Obj_id", -1),
            columns,
        }
    }
}

/// A table (`<TABLE>`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Table {
    pub id: i32,
    pub name: String,
    pub x: f64,
    pub y: f64,
    pub table_type: i32,
    pub table_prefix: i32,
    pub nm_table: bool,
    pub temporary: bool,
    pub comments: String,
    pub standard_inserts: String,
    pub table_options: String,
    pub is_linked_object: bool,
    pub columns: Vec<Column>,
    pub indices: Vec<Index>,
}

impl Table {
    /// Looks up a column by its DBDesigner object id.
    pub fn column_by_id(&self, id: i32) -> Option<&Column> {
        self.columns.iter().find(|c| c.id == id)
    }

    pub fn from_element(el: &Element) -> Self {
        let columns = el
            .child("COLUMNS")
            .map(|c| {
                c.children_named("COLUMN")
                    .map(Column::from_element)
                    .collect()
            })
            .unwrap_or_default();
        let indices = el
            .child("INDICES")
            .map(|i| i.children_named("INDEX").map(Index::from_element).collect())
            .unwrap_or_default();

        Self {
            id: attr_i32(el, "ID", 0),
            name: attr_string(el, "Tablename"),
            x: attr_f64(el, "XPos", 0.0),
            y: attr_f64(el, "YPos", 0.0),
            table_type: attr_i32(el, "TableType", 0),
            table_prefix: attr_i32(el, "TablePrefix", 0),
            nm_table: attr_bool(el, "nmTable", false),
            temporary: attr_bool(el, "Temporary", false),
            comments: attr_string(el, "Comments"),
            standard_inserts: attr_string(el, "StandardInserts"),
            table_options: attr_string(el, "TableOptions"),
            is_linked_object: attr_bool(el, "IsLinkedObject", false),
            columns,
            indices,
        }
    }
}

/// A relation between two tables (`<RELATION>`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Relation {
    pub id: i32,
    pub name: String,
    pub kind: i32,
    pub src_table: i32,
    pub dest_table: i32,
    pub fk_fields: Vec<(String, String)>,
    pub create_ref_def: bool,
    pub matching: i32,
    pub on_delete: i32,
    pub on_update: i32,
    pub invisible: bool,
    #[serde(default)]
    pub optional_start: bool,
    #[serde(default)]
    pub optional_end: bool,
    #[serde(default)]
    pub comments: String,
    #[serde(default)]
    pub fk_fields_comments: String,
}

fn parse_fk_fields(raw: &str) -> Vec<(String, String)> {
    raw.split('\n')
        .filter(|line| !line.trim().is_empty())
        .filter_map(|line| {
            line.split_once('=')
                .map(|(src, dest)| (src.trim().to_string(), dest.trim().to_string()))
        })
        .collect()
}

/// Looks up a container element that DBDesigner nests either directly under the
/// root or inside `<METADATA>` / `<SETTINGS>` depending on the file version.
fn find_container<'a>(root: &'a Element, name: &str) -> Option<&'a Element> {
    root.child(name)
        .or_else(|| root.child("METADATA").and_then(|m| m.child(name)))
        .or_else(|| root.child("SETTINGS").and_then(|s| s.child(name)))
}

fn parse_ref_def(raw: &str) -> (i32, i32, i32) {
    let (mut matching, mut on_delete, mut on_update) = (0, ACTION_NO_ACTION, ACTION_NO_ACTION);
    for line in raw.split('\n') {
        if let Some((key, value)) = line.split_once('=') {
            let parsed = value.trim().parse::<i32>().unwrap_or(0);
            match key.trim() {
                "Matching" => matching = parsed,
                "OnDelete" => on_delete = parsed,
                "OnUpdate" => on_update = parsed,
                _ => {}
            }
        }
    }
    (matching, on_delete, on_update)
}

impl Relation {
    pub fn from_element(el: &Element) -> Self {
        let (matching, on_delete, on_update) = parse_ref_def(attr(el, "RefDef"));
        Self {
            id: attr_i32(el, "ID", 0),
            name: attr_string(el, "RelationName"),
            kind: attr_i32(el, "Kind", RK_1N),
            src_table: attr_i32(el, "SrcTable", 0),
            dest_table: attr_i32(el, "DestTable", 0),
            fk_fields: parse_fk_fields(attr(el, "FKFields")),
            create_ref_def: attr_bool(el, "CreateRefDef", false),
            matching,
            on_delete,
            on_update,
            invisible: attr_bool(el, "Invisible", false),
            optional_start: attr_bool(el, "OptionalStart", false),
            optional_end: attr_bool(el, "OptionalEnd", false),
            comments: attr_string(el, "Comments"),
            fk_fields_comments: attr_string(el, "FKFieldsComments"),
        }
    }
}

/// A free-text note placed on the canvas (`<NOTE>`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Note {
    pub id: i32,
    pub name: String,
    pub x: f64,
    pub y: f64,
    pub text: String,
}

impl Note {
    pub fn from_element(el: &Element) -> Self {
        Self {
            id: attr_i32(el, "ID", 0),
            name: attr_string(el, "NoteName"),
            x: attr_f64(el, "XPos", 0.0),
            y: attr_f64(el, "YPos", 0.0),
            text: attr_string(el, "NoteText"),
        }
    }
}

/// An image placed on the canvas (`<IMAGE>`). `img_data` is the hex-encoded bitmap.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ImageObj {
    pub id: i32,
    pub name: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub img_width: f64,
    pub img_height: f64,
    pub stretch: bool,
    pub img_format: String,
    pub img_data: String,
}

impl ImageObj {
    pub fn from_element(el: &Element) -> Self {
        Self {
            id: attr_i32(el, "ID", 0),
            name: attr_string(el, "ImageName"),
            x: attr_f64(el, "XPos", 0.0),
            y: attr_f64(el, "YPos", 0.0),
            width: attr_f64(el, "Width", 0.0),
            height: attr_f64(el, "Height", 0.0),
            img_width: attr_f64(el, "ImgWidth", 0.0),
            img_height: attr_f64(el, "ImgHeight", 0.0),
            stretch: attr_bool(el, "StrechImg", false),
            img_format: attr_string(el, "ImgFormat"),
            img_data: attr_string(el, "ImgData"),
        }
    }
}

/// A colored region on the canvas (`<REGION>`), optionally overriding table settings.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Region {
    pub id: i32,
    pub name: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub color: i32,
    pub table_prefix: i32,
    pub table_type: i32,
    pub overwrite_table_prefix: bool,
    pub overwrite_table_type: bool,
    pub comments: String,
}

impl Region {
    pub fn from_element(el: &Element) -> Self {
        Self {
            id: attr_i32(el, "ID", 0),
            name: attr_string(el, "RegionName"),
            x: attr_f64(el, "XPos", 0.0),
            y: attr_f64(el, "YPos", 0.0),
            width: attr_f64(el, "Width", 0.0),
            height: attr_f64(el, "Height", 0.0),
            color: attr_i32(el, "RegionColor", 0),
            table_prefix: attr_i32(el, "TablePrefix", 0),
            table_type: attr_i32(el, "TableType", 0),
            overwrite_table_prefix: attr_bool(el, "OverwriteTablePrefix", false),
            overwrite_table_type: attr_bool(el, "OverwriteTableType", false),
            comments: attr_string(el, "Comments"),
        }
    }
}

/// A stored SQL command / history entry (`<QUERYRECORD>`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct QueryCommand {
    #[serde(default)]
    pub sql_cmd_type: i32,
    #[serde(default)]
    pub stored_position: String,
    #[serde(default)]
    pub sql_text: String,
}

impl QueryCommand {
    pub fn from_element(el: &Element) -> Self {
        Self {
            sql_cmd_type: attr_i32(el, "SQLCmdType", 0),
            stored_position: attr_string(el, "StoredPosition"),
            sql_text: attr_string(el, "SQLText"),
        }
    }
}

/// Typed model assembled from a [`Document`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Model {
    pub settings: GlobalSettings,
    #[serde(default)]
    pub table_prefixes: Vec<String>,
    pub datatypes: Vec<Datatype>,
    pub tables: Vec<Table>,
    pub relations: Vec<Relation>,
    #[serde(default)]
    pub notes: Vec<Note>,
    #[serde(default)]
    pub images: Vec<ImageObj>,
    #[serde(default)]
    pub regions: Vec<Region>,
    #[serde(default)]
    pub query_commands: Vec<QueryCommand>,
}

impl Model {
    pub fn from_document(doc: &Document) -> Self {
        let root = &doc.root;

        let settings = GlobalSettings::from_element(
            root.child("SETTINGS")
                .and_then(|s| s.child("GLOBALSETTINGS")),
        );

        let datatypes = find_container(root, "DATATYPES")
            .map(|d| {
                d.children_named("DATATYPE")
                    .map(Datatype::from_element)
                    .collect()
            })
            .unwrap_or_default();

        let tables = find_container(root, "TABLES")
            .map(|t| t.children_named("TABLE").map(Table::from_element).collect())
            .unwrap_or_default();

        let relations = find_container(root, "RELATIONS")
            .map(|r| {
                r.children_named("RELATION")
                    .map(Relation::from_element)
                    .collect()
            })
            .unwrap_or_default();

        let table_prefixes = find_container(root, "TABLEPREFIXES")
            .map(|p| {
                p.children_named("TABLEPREFIX")
                    .map(|e| attr_string(e, "Name"))
                    .collect()
            })
            .unwrap_or_default();

        let notes = find_container(root, "NOTES")
            .map(|n| n.children_named("NOTE").map(Note::from_element).collect())
            .unwrap_or_default();

        let images = find_container(root, "IMAGES")
            .map(|i| {
                i.children_named("IMAGE")
                    .map(ImageObj::from_element)
                    .collect()
            })
            .unwrap_or_default();

        let query_commands = find_container(root, "QUERYDATA")
            .and_then(|q| q.child("QUERYRECORDS"))
            .map(|records| {
                records
                    .children_named("QUERYRECORD")
                    .map(QueryCommand::from_element)
                    .collect()
            })
            .unwrap_or_default();

        let regions = find_container(root, "REGIONS")
            .map(|r| {
                r.children_named("REGION")
                    .map(Region::from_element)
                    .collect()
            })
            .unwrap_or_default();

        Self {
            settings,
            table_prefixes,
            datatypes,
            tables,
            relations,
            notes,
            images,
            regions,
            query_commands,
        }
    }

    /// Total number of columns across all tables.
    pub fn column_count(&self) -> usize {
        self.tables.iter().map(|t| t.columns.len()).sum()
    }

    /// Total number of indices across all tables.
    pub fn index_count(&self) -> usize {
        self.tables.iter().map(|t| t.indices.len()).sum()
    }
}

/// Lightweight counts, sent to the UI after loading a model.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ModelSummary {
    pub model_name: String,
    pub database_type: String,
    pub tables: usize,
    pub columns: usize,
    pub relations: usize,
    pub indices: usize,
    pub notes: usize,
    pub images: usize,
    pub datatypes: usize,
}

impl ModelSummary {
    pub fn from_model(model: &Model, _doc: &Document) -> Self {
        Self {
            model_name: model.settings.model_name.clone(),
            database_type: model.settings.database_type.clone(),
            tables: model.tables.len(),
            columns: model.column_count(),
            relations: model.relations.len(),
            indices: model.index_count(),
            notes: model.notes.len(),
            images: model.images.len(),
            datatypes: model.datatypes.len(),
        }
    }
}
