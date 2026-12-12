//! Public API of the DBDRust core.
//!
//! Phase 1 scope: a lossless-ish DOM for the DBDesigner `<DBMODEL Version="4.0">`
//! XML format plus a typed [`Model`] view on top of it.

pub mod data_import;
pub mod db_storage;
pub mod html_report;
pub mod model;
pub mod mysql_db;
pub mod odbc_db;
pub mod query;
pub mod reverse;
pub mod serialize;
pub mod simple_web_front;
pub mod sql;
pub mod sync;
pub mod xml;

pub use data_import::csv_to_inserts;
pub use db_storage::{list_models_sqlite, load_model_sqlite, save_model_sqlite, StoredModelInfo};
pub use html_report::generate_html_report;
pub use model::{
    Column, Datatype, GlobalSettings, ImageObj, Index, IndexColumn, Model, ModelSummary, Note,
    QueryCommand, Region, Relation, Table,
};
pub use mysql_db::{query_mysql, reverse_engineer_mysql, sync_mysql};
pub use odbc_db::{query_odbc, reverse_engineer_odbc};
pub use query::{
    query_sqlite, read_file_base64, save_blob_base64, update_blob_sqlite, QueryResult,
};
pub use reverse::reverse_engineer_sqlite;
pub use serialize::{apply_model, model_to_document};
pub use simple_web_front::generate_simple_web_front;
pub use sql::{
    generate_add_column, generate_create_table, generate_sql, Dialect, ExportOptions, ScriptMode,
};
pub use sync::{sync_sqlite, SyncReport};
pub use xml::{Child, Document, Element, XmlError};
