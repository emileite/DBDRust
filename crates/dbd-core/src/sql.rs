//! SQL script generation, ported from `EERModel.pas::TEERTable.GetSQLCreateCode`
//! and `EERExportSQLScript.pas`.
//!
//! The MVP implements MySQL/MariaDB, SQLite and PostgreSQL. Formatting follows the
//! original closely enough to be valid SQL; exact whitespace is not guaranteed.

use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use crate::model::{
    Column, Index, Model, Region, Relation, Table, IK_FULLTEXT, IK_INDEX, IK_PRIMARY, IK_UNIQUE,
};

/// Target database of the export.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Dialect {
    MySql,
    Sqlite,
    Postgres,
    Oracle,
    SqlServer,
}

impl Dialect {
    /// Maps a DBDesigner target name (as shown in the original combo box) to a dialect.
    pub fn from_target(name: &str) -> Option<Self> {
        match name.trim().to_ascii_lowercase().as_str() {
            "my sql" | "mysql" | "mariadb" | "mysql/mariadb" => Some(Self::MySql),
            "sqlite" | "sqlite3" => Some(Self::Sqlite),
            "postgresql" | "postgres" | "pgsql" => Some(Self::Postgres),
            "oracle" => Some(Self::Oracle),
            "sql server" | "sqlserver" | "mssql" => Some(Self::SqlServer),
            _ => None,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::MySql => "MySQL/MariaDB",
            Self::Sqlite => "SQLite",
            Self::Postgres => "PostgreSQL",
            Self::Oracle => "Oracle",
            Self::SqlServer => "SQL Server",
        }
    }
}

/// What kind of script to produce (`TEERExportSQLScriptFrom.ScriptMode`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScriptMode {
    Creates,
    Drops,
    Optimize,
    Repair,
}

/// Options mirroring the original *Export SQL Script* dialog.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ExportOptions {
    pub dialect: Dialect,
    pub mode: ScriptMode,
    pub define_pk: bool,
    pub create_indices: bool,
    pub define_fk: bool,
    pub table_options: bool,
    pub output_comments: bool,
    pub standard_inserts: bool,
    /// MySQL only: hide the `NULL` keyword on nullable columns.
    pub hide_null_field: bool,
    /// MySQL only: emit non-PK indices as separate `CREATE INDEX` statements.
    pub portable_indices: bool,
    pub hide_on_delete_update_no_action: bool,
    pub default_before_not_null: bool,
    pub add_quotes_to_def_vals: bool,
    pub enclose_names: bool,
    pub drop_tables: bool,
    /// `None` = original default (IF EXISTS only for MySQL).
    pub drop_if_exists: Option<bool>,
    /// Sort tables by foreign-key references (original default: true).
    pub physical_order: bool,
    pub linux_line_breaks: bool,
    /// Original `DoNotUseRelNameInRefDef` (default: true).
    pub do_not_use_rel_name_in_refdef: bool,
}

impl Default for ExportOptions {
    fn default() -> Self {
        Self {
            dialect: Dialect::MySql,
            mode: ScriptMode::Creates,
            define_pk: true,
            create_indices: true,
            define_fk: true,
            table_options: true,
            output_comments: true,
            standard_inserts: true,
            hide_null_field: false,
            portable_indices: false,
            hide_on_delete_update_no_action: false,
            default_before_not_null: false,
            add_quotes_to_def_vals: false,
            enclose_names: false,
            drop_tables: false,
            drop_if_exists: None,
            physical_order: true,
            linux_line_breaks: true,
            do_not_use_rel_name_in_refdef: true,
        }
    }
}

/// Generates the full SQL script for the given model and options.
pub fn generate_sql(model: &Model, opts: &ExportOptions) -> String {
    let nl = if opts.linux_line_breaks { "\n" } else { "\r\n" };

    let mut tables: Vec<&Table> = model
        .tables
        .iter()
        .filter(|t| model.settings.create_sql_for_linked_objects || !t.is_linked_object)
        .collect();

    // Original always sorts alphabetically first, then by FK order if requested.
    tables.sort_by(|a, b| {
        a.name
            .to_lowercase()
            .cmp(&b.name.to_lowercase())
            .then(a.id.cmp(&b.id))
    });
    if opts.physical_order {
        tables = sort_tables_by_fk(&tables, &model.relations);
    }

    let mut parts: Vec<String> = Vec::new();

    match opts.mode {
        ScriptMode::Creates => {
            if opts.drop_tables {
                for t in tables.iter().rev() {
                    parts.push(drop_sql(t, model, opts));
                }
            }
            for t in &tables {
                let create = create_table_sql(t, model, opts);
                if !create.is_empty() {
                    parts.push(create);
                }
            }
        }
        ScriptMode::Drops => {
            for t in tables.iter().rev() {
                parts.push(drop_sql(t, model, opts));
            }
        }
        ScriptMode::Optimize => {
            for t in &tables {
                parts.push(format!("OPTIMIZE TABLE {};", table_name(t, model, opts)));
            }
        }
        ScriptMode::Repair => {
            for t in &tables {
                parts.push(format!("REPAIR TABLE {};", table_name(t, model, opts)));
            }
        }
    }

    let script = parts.join(&format!("{nl}{nl}"));
    if script.is_empty() {
        script
    } else {
        script + nl
    }
}

fn quote(ident: &str, model: &Model, opts: &ExportOptions) -> String {
    if opts.enclose_names && !model.settings.db_quote_character.is_empty() {
        let q = &model.settings.db_quote_character;
        format!("{q}{ident}{q}")
    } else {
        ident.to_string()
    }
}

/// The most specific region whose rectangle contains the table's top-left corner.
/// Generates the `CREATE TABLE` statement (plus portable indexes) for one table.
pub fn generate_create_table(model: &Model, table: &Table, opts: &ExportOptions) -> Option<String> {
    let sql = create_table_sql(table, model, opts);
    if sql.is_empty() {
        None
    } else {
        Some(sql)
    }
}

/// Generates `ALTER TABLE ... ADD COLUMN ...` for one column.
pub fn generate_add_column(
    model: &Model,
    table: &Table,
    column: &Column,
    opts: &ExportOptions,
) -> String {
    format!(
        "ALTER TABLE {} ADD COLUMN {};",
        table_name(table, model, opts),
        column_def(table, column, model, opts)
    )
}

fn region_for_table<'a>(table: &Table, model: &'a Model) -> Option<&'a Region> {
    model
        .regions
        .iter()
        .filter(|r| {
            table.x >= r.x
                && table.x <= r.x + r.width
                && table.y >= r.y
                && table.y <= r.y + r.height
        })
        .min_by(|a, b| {
            (a.width * a.height)
                .partial_cmp(&(b.width * b.height))
                .unwrap_or(std::cmp::Ordering::Equal)
        })
}

fn effective_table_type(table: &Table, model: &Model) -> i32 {
    if let Some(region) = region_for_table(table, model) {
        if region.overwrite_table_type {
            return region.table_type;
        }
    }
    table.table_type
}

fn table_name(table: &Table, model: &Model, opts: &ExportOptions) -> String {
    let name = quote(&table.name, model, opts);
    let prefix_index = region_for_table(table, model)
        .filter(|r| r.overwrite_table_prefix)
        .map(|r| r.table_prefix)
        .unwrap_or(table.table_prefix);
    if prefix_index > 0 && (prefix_index as usize) < model.table_prefixes.len() {
        format!(
            "{}.{}",
            quote(&model.table_prefixes[prefix_index as usize], model, opts),
            name
        )
    } else {
        name
    }
}

fn drop_if_exists(opts: &ExportOptions) -> bool {
    opts.drop_if_exists
        .unwrap_or(matches!(opts.dialect, Dialect::MySql))
}

fn drop_sql(table: &Table, model: &Model, opts: &ExportOptions) -> String {
    let if_exists = if drop_if_exists(opts) {
        "IF EXISTS "
    } else {
        ""
    };
    format!("DROP TABLE {if_exists}{};", table_name(table, model, opts))
}

fn datatype_for<'a>(model: &'a Model, col: &Column) -> Option<&'a crate::model::Datatype> {
    model.datatypes.iter().find(|d| d.id == col.id_datatype)
}

fn is_sqlite_autoinc_pk(table: &Table, col: &Column, model: &Model) -> bool {
    if !col.auto_inc || !col.primary_key {
        return false;
    }
    let Some(pk) = table.indices.iter().find(|i| i.kind == IK_PRIMARY) else {
        return false;
    };
    if pk.columns.len() != 1 || pk.columns[0].id_column != col.id {
        return false;
    }
    let Some(dt) = datatype_for(model, col) else {
        return false;
    };
    matches!(
        dt.sql_type_name().trim().to_ascii_uppercase().as_str(),
        "INTEGER" | "INT" | "BIGINT" | "MEDIUMINT" | "SMALLINT" | "TINYINT"
    )
}

fn escape_single_quotes(value: &str) -> String {
    value.replace('\'', "''")
}

fn column_def(table: &Table, col: &Column, model: &Model, opts: &ExportOptions) -> String {
    let mut out = format!("{} ", quote(&col.name, model, opts));

    let sqlite_autoinc = opts.dialect == Dialect::Sqlite && is_sqlite_autoinc_pk(table, col, model);
    let postgres_autoinc = opts.dialect == Dialect::Postgres && col.auto_inc;
    let sqlserver_autoinc = opts.dialect == Dialect::SqlServer && col.auto_inc;
    let oracle_autoinc = opts.dialect == Dialect::Oracle && col.auto_inc;

    if postgres_autoinc {
        out.push_str("SERIAL");
    } else if sqlite_autoinc {
        out.push_str("INTEGER");
    } else {
        if let Some(dt) = datatype_for(model, col) {
            out.push_str(dt.sql_type_name());
            out.push_str(&col.datatype_params);
        } else {
            out.push_str(&col.datatype_params);
        }

        if opts.dialect == Dialect::MySql {
            if let Some(dt) = datatype_for(model, col) {
                for (name, selected) in dt.option_names.iter().zip(col.option_selected.iter()) {
                    if *selected {
                        out.push(' ');
                        out.push_str(name);
                    }
                }
            }
        }

        if sqlserver_autoinc {
            out.push_str(" IDENTITY(1,1)");
        } else if oracle_autoinc {
            out.push_str(" GENERATED BY DEFAULT ON NULL AS IDENTITY");
        }
    }

    let null_tag = if col.not_null {
        "NOT NULL".to_string()
    } else if opts.hide_null_field {
        String::new()
    } else {
        "NULL".to_string()
    };

    let default_tag = if col.default_value.is_empty() {
        String::new()
    } else if opts.add_quotes_to_def_vals {
        format!("DEFAULT '{}'", escape_single_quotes(&col.default_value))
    } else {
        format!("DEFAULT {}", col.default_value)
    };

    if opts.default_before_not_null {
        push_token(&mut out, &default_tag);
        push_token(&mut out, &null_tag);
    } else {
        push_token(&mut out, &null_tag);
        push_token(&mut out, &default_tag);
    }

    match opts.dialect {
        Dialect::MySql => {
            if col.auto_inc {
                push_token(&mut out, "AUTO_INCREMENT");
            }
        }
        Dialect::Sqlite => {
            if sqlite_autoinc {
                push_token(&mut out, "PRIMARY KEY AUTOINCREMENT");
            }
        }
        Dialect::Postgres | Dialect::Oracle | Dialect::SqlServer => {}
    }

    if opts.output_comments && opts.dialect == Dialect::MySql {
        let comment = col.comments.trim();
        if !comment.is_empty() {
            push_token(
                &mut out,
                &format!("COMMENT '{}'", escape_single_quotes(comment)),
            );
        }
    }

    out.trim_end().to_string()
}

fn push_token(out: &mut String, token: &str) {
    if token.is_empty() {
        return;
    }
    if !out.ends_with(' ') {
        out.push(' ');
    }
    out.push_str(token);
}

fn index_columns(table: &Table, idx: &Index, model: &Model, opts: &ExportOptions) -> String {
    idx.columns
        .iter()
        .map(|ic| {
            let name = table
                .column_by_id(ic.id_column)
                .map(|c| c.name.as_str())
                .unwrap_or("");
            let mut rendered = quote(name, model, opts);
            if opts.dialect == Dialect::MySql && ic.length_param > 0 {
                rendered.push_str(&format!("({})", ic.length_param));
            }
            rendered
        })
        .collect::<Vec<_>>()
        .join(", ")
}

fn inline_index_sql(table: &Table, idx: &Index, model: &Model, opts: &ExportOptions) -> String {
    let cols = index_columns(table, idx, model, opts);
    let name = quote(&idx.name, model, opts);
    match idx.kind {
        IK_PRIMARY => format!("PRIMARY KEY({cols})"),
        IK_UNIQUE => format!("UNIQUE INDEX {name}({cols})"),
        IK_FULLTEXT => {
            if opts.dialect == Dialect::Sqlite {
                format!("INDEX {name}({cols})")
            } else {
                format!("FULLTEXT INDEX {name}({cols})")
            }
        }
        IK_INDEX => format!("INDEX {name}({cols})"),
        _ => format!("INDEX {name}({cols})"),
    }
}

fn portable_index_sql(table: &Table, idx: &Index, model: &Model, opts: &ExportOptions) -> String {
    let cols = index_columns(table, idx, model, opts);
    let name = quote(&idx.name, model, opts);
    let prefix = match idx.kind {
        IK_UNIQUE => "CREATE UNIQUE INDEX ",
        IK_FULLTEXT if opts.dialect == Dialect::MySql => "CREATE FULLTEXT INDEX ",
        _ => "CREATE INDEX ",
    };
    format!(
        "{prefix}{name} ON {} ({cols});",
        table_name(table, model, opts)
    )
}

fn action_sql(code: i32, is_delete: bool) -> Option<&'static str> {
    Some(match (code, is_delete) {
        (0, true) => "ON DELETE RESTRICT",
        (0, false) => "ON UPDATE RESTRICT",
        (1, true) => "ON DELETE CASCADE",
        (1, false) => "ON UPDATE CASCADE",
        (2, true) => "ON DELETE SET NULL",
        (2, false) => "ON UPDATE SET NULL",
        (3, true) => "ON DELETE NO ACTION",
        (3, false) => "ON UPDATE NO ACTION",
        (4, true) => "ON DELETE SET DEFAULT",
        (4, false) => "ON UPDATE SET DEFAULT",
        _ => return None,
    })
}

fn fk_sql(rel: &Relation, model: &Model, opts: &ExportOptions) -> String {
    let dests = rel
        .fk_fields
        .iter()
        .map(|(_, dest)| quote(dest, model, opts))
        .collect::<Vec<_>>()
        .join(", ");
    let srcs = rel
        .fk_fields
        .iter()
        .map(|(src, _)| quote(src, model, opts))
        .collect::<Vec<_>>()
        .join(", ");

    let name = quote(&rel.name, model, opts);
    let head = if opts.do_not_use_rel_name_in_refdef {
        format!("FOREIGN KEY({dests})")
    } else if opts.dialect == Dialect::MySql {
        format!("FOREIGN KEY {name}({dests})")
    } else {
        format!("CONSTRAINT {name} FOREIGN KEY({dests})")
    };

    let src_table = model
        .tables
        .iter()
        .find(|t| t.id == rel.src_table)
        .map(|t| table_name(t, model, opts))
        .unwrap_or_default();

    let mut out = format!("{head}\n    REFERENCES {src_table}({srcs})");

    if let Some(a) = action_sql(rel.on_delete, true) {
        if !(opts.hide_on_delete_update_no_action && rel.on_delete == 3) {
            out.push_str("\n      ");
            out.push_str(a);
        }
    }
    if let Some(a) = action_sql(rel.on_update, false) {
        if !(opts.hide_on_delete_update_no_action && rel.on_update == 3) {
            out.push_str("\n      ");
            out.push_str(a);
        }
    }

    out
}

fn append_table_options(sql: &mut String, raw: &str, nl: &str) {
    use std::collections::HashMap;
    let mut map: HashMap<&str, &str> = HashMap::new();
    for line in raw.split('\n') {
        let line = line.trim_end_matches('\r').trim();
        if let Some((key, value)) = line.split_once('=') {
            map.insert(key.trim(), value.trim());
        }
    }
    let get = |key: &str| map.get(key).copied().unwrap_or("");

    let next_auto = get("NextAutoIncVal");
    if !next_auto.is_empty() {
        sql.push_str(&format!("{nl}AUTO_INCREMENT = {next_auto}"));
    }
    let avg_len = get("AverageRowLength");
    if !avg_len.is_empty() {
        sql.push_str(&format!("{nl}AVG_ROW_LENGTH = {avg_len}"));
    }
    let checksum = get("RowChecksum");
    if !checksum.is_empty() && checksum != "0" {
        sql.push_str(&format!("{nl}CHECKSUM = {checksum}"));
    }
    let max_rows = get("MaxRowNumber");
    if !max_rows.is_empty() {
        sql.push_str(&format!("{nl}MAX_ROWS = {max_rows}"));
    }
    let min_rows = get("MinRowNumber");
    if !min_rows.is_empty() {
        sql.push_str(&format!("{nl}MIN_ROWS = {min_rows}"));
    }
    let pack_keys = get("PackKeys");
    if !pack_keys.is_empty() && pack_keys != "0" {
        sql.push_str(&format!("{nl}PACK_KEYS = {pack_keys}"));
    }
    let password = get("TblPassword");
    if !password.is_empty() {
        sql.push_str(&format!("{nl}PASSWORD = \"{password}\""));
    }
    let delay = get("DelayKeyTblUpdates");
    if !delay.is_empty() && delay != "0" {
        sql.push_str(&format!("{nl}DELAY_KEY_WRITE = {delay}"));
    }
    match get("RowFormat") {
        "1" => sql.push_str(&format!("{nl}ROW_FORMAT = dynamic")),
        "2" => sql.push_str(&format!("{nl}ROW_FORMAT = fixed")),
        "3" => sql.push_str(&format!("{nl}ROW_FORMAT = compressed")),
        _ => {}
    }
    if get("UseRaid") == "1" {
        if get("RaidType") == "0" {
            sql.push_str(&format!("{nl}RAID_TYPE = STRIPED"));
        }
        let chunks = get("Chunks");
        let chunk_size = get("ChunkSize");
        if !chunks.is_empty() && !chunk_size.is_empty() {
            sql.push_str(&format!(
                "{nl}RAID_CHUNKS = {chunks} RAID_CHUNKSIZE = {chunk_size}"
            ));
        }
    }
    let data_dir = get("TblDataDir");
    if !data_dir.is_empty() {
        sql.push_str(&format!("{nl}DATA DIRECTORY = \"{data_dir}\""));
    }
    let index_dir = get("TblIndexDir");
    if !index_dir.is_empty() {
        sql.push_str(&format!("{nl}INDEX DIRECTORY = \"{index_dir}\""));
    }
}

fn create_table_sql(table: &Table, model: &Model, opts: &ExportOptions) -> String {
    if table.columns.is_empty() {
        return String::new();
    }

    let nl = if opts.linux_line_breaks { "\n" } else { "\r\n" };
    let mut items: Vec<String> = Vec::new();

    for col in &table.columns {
        items.push(column_def(table, col, model, opts));
    }

    let mut portable: Vec<String> = Vec::new();

    for idx in &table.indices {
        if idx.columns.is_empty() {
            continue;
        }
        if !opts.define_pk && idx.kind == IK_PRIMARY {
            continue;
        }
        if !opts.create_indices && idx.kind != IK_PRIMARY {
            continue;
        }
        // SQLite: AUTOINCREMENT is emitted inline; skip the table PK constraint.
        if opts.dialect == Dialect::Sqlite
            && idx.kind == IK_PRIMARY
            && idx.columns.len() == 1
            && table
                .column_by_id(idx.columns[0].id_column)
                .map(|c| is_sqlite_autoinc_pk(table, c, model))
                .unwrap_or(false)
        {
            continue;
        }

        // Only MySQL accepts inline INDEX clauses. SQLite/PostgreSQL need a
        // separate CREATE INDEX statement (deliberate validity fix over the original).
        let use_portable =
            idx.kind != IK_PRIMARY && (opts.portable_indices || opts.dialect != Dialect::MySql);

        if use_portable {
            portable.push(portable_index_sql(table, idx, model, opts));
        } else {
            items.push(inline_index_sql(table, idx, model, opts));
        }
    }

    if opts.define_fk {
        for rel in model
            .relations
            .iter()
            .filter(|r| r.dest_table == table.id && r.create_ref_def)
        {
            if !rel.fk_fields.is_empty() {
                items.push(fk_sql(rel, model, opts));
            }
        }
    }

    let mut sql = format!(
        "CREATE TABLE {} ({nl}  {}{nl})",
        table_name(table, model, opts),
        items.join(&format!(",{nl}  "))
    );

    if opts.dialect == Dialect::MySql {
        if opts.table_options {
            let engine = match effective_table_type(table, model) {
                1 | 3 => Some("InnoDB"),
                2 => Some("MEMORY"),
                5 => Some("MERGE"),
                _ => None,
            };
            if let Some(engine) = engine {
                sql.push_str(&format!("{nl}ENGINE={engine}"));
            }
            append_table_options(&mut sql, &table.table_options, nl);
        }
        if opts.output_comments {
            let comment = table.comments.replace(['\r', '\n'], " ");
            let comment = comment.trim();
            if !comment.is_empty() {
                sql.push_str(&format!(
                    "{nl}COMMENT = '{}'",
                    escape_single_quotes(comment)
                ));
            }
        }
    }

    sql.push(';');

    if !portable.is_empty() {
        sql.push_str(&format!("{nl}{nl}{}", portable.join(nl)));
    }

    if opts.standard_inserts {
        let inserts = table.standard_inserts.trim();
        if !inserts.is_empty() {
            sql.push_str(&format!("{nl}{nl}{inserts}"));
        }
    }

    sql
}

/// Topologically orders tables so referenced tables are created first, keeping an
/// alphabetical tie-break (mirrors `SortEERTableListByForeignKeyReferences`).
fn sort_tables_by_fk<'a>(tables: &[&'a Table], relations: &[Relation]) -> Vec<&'a Table> {
    let ids: Vec<i32> = tables.iter().map(|t| t.id).collect();
    let id_set: HashSet<i32> = ids.iter().copied().collect();

    let mut indegree: HashMap<i32, usize> = ids.iter().map(|&i| (i, 0)).collect();
    let mut adjacency: HashMap<i32, Vec<i32>> = ids.iter().map(|&i| (i, Vec::new())).collect();

    for rel in relations {
        if rel.src_table != rel.dest_table
            && id_set.contains(&rel.src_table)
            && id_set.contains(&rel.dest_table)
        {
            let edges = adjacency.get_mut(&rel.src_table).expect("table present");
            if !edges.contains(&rel.dest_table) {
                edges.push(rel.dest_table);
                *indegree.get_mut(&rel.dest_table).expect("table present") += 1;
            }
        }
    }

    let by_id: HashMap<i32, &Table> = tables.iter().map(|t| (t.id, *t)).collect();
    let name_of: HashMap<i32, String> = tables
        .iter()
        .map(|t| (t.id, t.name.to_lowercase()))
        .collect();
    let cmp = |a: &i32, b: &i32| name_of[a].cmp(&name_of[b]).then_with(|| a.cmp(b));

    let mut ready: Vec<i32> = ids.iter().copied().filter(|i| indegree[i] == 0).collect();
    ready.sort_by(cmp);

    let mut ordered: Vec<&Table> = Vec::with_capacity(tables.len());
    while let Some(id) = ready.first().copied() {
        ready.remove(0);
        ordered.push(by_id[&id]);
        for next in adjacency[&id].clone() {
            let deg = indegree.get_mut(&next).expect("table present");
            *deg -= 1;
            if *deg == 0 {
                ready.push(next);
            }
        }
        ready.sort_by(cmp);
    }

    if ordered.len() < tables.len() {
        // Cycles: append the remainder alphabetically.
        let mut remaining: Vec<&Table> = tables
            .iter()
            .copied()
            .filter(|t| !ordered.iter().any(|o| o.id == t.id))
            .collect();
        remaining.sort_by(|a, b| {
            a.name
                .to_lowercase()
                .cmp(&b.name.to_lowercase())
                .then(a.id.cmp(&b.id))
        });
        ordered.extend(remaining);
    }

    ordered
}
