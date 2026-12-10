//! Public API of the DBDRust core.
//!
//! Phase 1 scope: a lossless-ish DOM for the DBDesigner `<DBMODEL Version="4.0">`
//! XML format plus a typed [`Model`] view on top of it.

pub mod model;
pub mod serialize;
pub mod sql;
pub mod xml;

pub use model::{
    Column, Datatype, GlobalSettings, ImageObj, Index, IndexColumn, Model, ModelSummary, Note,
    Region, Relation, Table,
};
pub use serialize::apply_model;
pub use sql::{generate_sql, Dialect, ExportOptions, ScriptMode};
pub use xml::{Child, Document, Element, XmlError};
