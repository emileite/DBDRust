use dbd_core::{apply_model, Document, ExportOptions, Model, ModelSummary};
use serde::{Deserialize, Serialize};
use tauri::Manager;

/// Payload returned to the frontend after loading a model: counts, the typed
/// model and the re-serialized XML (so the UI can save a round-tripped file).
#[derive(Serialize)]
pub struct LoadedModel {
    pub summary: ModelSummary,
    pub model: Model,
    pub xml: String,
}

#[tauri::command]
pub fn load_model(path: String) -> Result<LoadedModel, String> {
    let raw = std::fs::read_to_string(&path).map_err(|e| format!("read {path}: {e}"))?;
    let doc = Document::parse(&raw).map_err(|e| format!("parse {path}: {e}"))?;
    let model = Model::from_document(&doc);
    let summary = ModelSummary::from_model(&model, &doc);
    Ok(LoadedModel {
        summary,
        model,
        xml: doc.to_xml_string(),
    })
}

/// Saves the model. When `model` is provided (edited in the canvas), its tables
/// and relations replace those of the loaded `xml`, preserving the rest of the
/// document (settings, datatypes, notes, images, plugins). Returns the saved XML.
#[tauri::command]
pub fn save_model(
    path: String,
    xml: String,
    model: Option<Model>,
) -> Result<String, String> {
    let mut doc = Document::parse(&xml).map_err(|e| format!("invalid XML: {e}"))?;
    if let Some(model) = &model {
        apply_model(&mut doc, model);
    }
    let out = doc.to_xml_string();
    std::fs::write(&path, &out).map_err(|e| format!("write {path}: {e}"))?;
    Ok(out)
}

/// Generates the SQL script for the given model and export options.
#[tauri::command]
pub fn generate_sql(model: Model, options: ExportOptions) -> Result<String, String> {
    Ok(dbd_core::generate_sql(&model, &options))
}

/// Writes arbitrary text (used to save the generated `.sql` script).
#[tauri::command]
pub fn save_text(path: String, contents: String) -> Result<(), String> {
    std::fs::write(&path, contents).map_err(|e| format!("write {path}: {e}"))
}

/// Reads a file and returns its bytes as a lowercase hex string (used for images).
#[tauri::command]
pub fn read_file_hex(path: String) -> Result<String, String> {
    use std::fmt::Write as _;
    let bytes = std::fs::read(&path).map_err(|e| format!("read {path}: {e}"))?;
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        let _ = write!(out, "{byte:02x}");
    }
    Ok(out)
}

/// Reverse engineers a SQLite database into a model (and a fresh DBDesigner XML).
#[tauri::command]
pub fn reverse_engineer_sqlite(path: String) -> Result<LoadedModel, String> {
    let model = dbd_core::reverse_engineer_sqlite(&path)
        .map_err(|e| format!("reverse engineering {path}: {e}"))?;
    let doc = dbd_core::model_to_document(&model);
    let summary = ModelSummary::from_model(&model, &doc);
    Ok(LoadedModel {
        summary,
        model,
        xml: doc.to_xml_string(),
    })
}

/// Executes a single SQL statement against a SQLite database.
#[tauri::command]
pub fn query_sqlite(path: String, sql: String) -> Result<dbd_core::QueryResult, String> {
    dbd_core::query_sqlite(&path, &sql)
}

/// Synchronises the model with a SQLite database (creates/alters; optional drops).
#[tauri::command]
pub fn sync_sqlite(
    path: String,
    model: Model,
    drop_extra: bool,
) -> Result<dbd_core::SyncReport, String> {
    dbd_core::sync_sqlite(&path, &model, drop_extra)
}

/// Writes base64-encoded blob bytes to a file.
#[tauri::command]
pub fn save_blob(path: String, data: String) -> Result<(), String> {
    dbd_core::save_blob_base64(&path, &data)
}

/// Executes a single SQL statement against MySQL.
#[tauri::command]
pub fn mysql_query(url: String, sql: String) -> Result<dbd_core::QueryResult, String> {
    dbd_core::query_mysql(&url, &sql)
}

/// Reverse engineers a MySQL database into a model.
#[tauri::command]
pub fn mysql_reverse_engineer(url: String) -> Result<LoadedModel, String> {
    let model = dbd_core::reverse_engineer_mysql(&url)
        .map_err(|e| format!("reverse engineering MySQL: {e}"))?;
    let doc = dbd_core::model_to_document(&model);
    let summary = ModelSummary::from_model(&model, &doc);
    Ok(LoadedModel {
        summary,
        model,
        xml: doc.to_xml_string(),
    })
}

/// Synchronises the model with a MySQL database (additive, optional drops).
#[tauri::command]
pub fn sync_mysql(
    url: String,
    model: Model,
    drop_extra: bool,
) -> Result<dbd_core::SyncReport, String> {
    dbd_core::sync_mysql(&url, &model, drop_extra)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavedConnection {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub target: String,
}

fn connections_file(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("connections.json"))
}

#[tauri::command]
pub fn load_connections(app: tauri::AppHandle) -> Result<Vec<SavedConnection>, String> {
    let path = connections_file(&app)?;
    if !path.exists() {
        return Ok(Vec::new());
    }
    let data = std::fs::read_to_string(&path)
        .map_err(|e| format!("read {}: {e}", path.display()))?;
    serde_json::from_str(&data).map_err(|e| format!("parse connections: {e}"))
}

#[tauri::command]
pub fn save_connections(
    app: tauri::AppHandle,
    connections: Vec<SavedConnection>,
) -> Result<(), String> {
    let path = connections_file(&app)?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let data = serde_json::to_string_pretty(&connections).map_err(|e| e.to_string())?;
    std::fs::write(&path, data).map_err(|e| format!("write {}: {e}", path.display()))
}

/// Reads a file and returns base64 bytes (used to replace BLOBs).
#[tauri::command]
pub fn read_file_base64(path: String) -> Result<String, String> {
    dbd_core::read_file_base64(&path)
}

/// Replaces a SQLite BLOB cell by rowid.
#[tauri::command]
pub fn update_blob_sqlite(
    path: String,
    table: String,
    row_id: i64,
    column: String,
    data: String,
) -> Result<(), String> {
    dbd_core::update_blob_sqlite(&path, &table, row_id, &column, &data)
}

/// Executes a single SQL statement against an ODBC data source.
#[tauri::command]
pub fn query_odbc(connection_string: String, sql: String) -> Result<dbd_core::QueryResult, String> {
    dbd_core::query_odbc(&connection_string, &sql)
}

/// Reverse engineers a database through ODBC (INFORMATION_SCHEMA).
#[tauri::command]
pub fn reverse_engineer_odbc(connection_string: String) -> Result<LoadedModel, String> {
    let model = dbd_core::reverse_engineer_odbc(&connection_string)
        .map_err(|e| format!("reverse engineering ODBC: {e}"))?;
    let doc = dbd_core::model_to_document(&model);
    let summary = ModelSummary::from_model(&model, &doc);
    Ok(LoadedModel {
        summary,
        model,
        xml: doc.to_xml_string(),
    })
}

/// Generates an HTML report of the model (Plugins -> HTML Report).
#[tauri::command]
pub fn html_report(model: Model) -> Result<String, String> {
    Ok(dbd_core::generate_html_report(&model))
}

/// Reads a UTF-8 text file.
#[tauri::command]
pub fn read_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| format!("read {path}: {e}"))
}

/// Converts CSV text into Standard Inserts for a table.
#[tauri::command]
pub fn csv_to_inserts(
    csv: String,
    table_name: String,
    columns: Vec<String>,
) -> Result<String, String> {
    dbd_core::csv_to_inserts(&csv, &table_name, &columns)
}

/// Generates a PHP SimpleWebFront from the model (Plugins -> SimpleWebFront).
#[tauri::command]
pub fn simple_web_front(model: Model) -> Result<String, String> {
    Ok(dbd_core::generate_simple_web_front(&model))
}

/// Applies an edited model to the XML and returns the serialized result.
#[tauri::command]
pub fn serialize_model(xml: String, model: Option<Model>) -> Result<String, String> {
    let mut doc = Document::parse(&xml).map_err(|e| format!("invalid XML: {e}"))?;
    if let Some(model) = &model {
        apply_model(&mut doc, model);
    }
    Ok(doc.to_xml_string())
}

#[tauri::command]
pub fn save_model_sqlite(path: String, name: String, xml: String) -> Result<(), String> {
    dbd_core::save_model_sqlite(&path, &name, &xml)
}

#[tauri::command]
pub fn list_models_sqlite(path: String) -> Result<Vec<dbd_core::StoredModelInfo>, String> {
    dbd_core::list_models_sqlite(&path)
}

/// Loads a model stored in a SQLite database.
#[tauri::command]
pub fn load_model_from_db(path: String, name: String) -> Result<LoadedModel, String> {
    let xml = dbd_core::load_model_sqlite(&path, &name)?;
    let doc = Document::parse(&xml).map_err(|e| e.to_string())?;
    let model = Model::from_document(&doc);
    let summary = ModelSummary::from_model(&model, &doc);
    Ok(LoadedModel {
        summary,
        model,
        xml: doc.to_xml_string(),
    })
}
