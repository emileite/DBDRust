//! HTML report generation (Plugins → HTML Report).

use crate::model::{
    Model, IK_FULLTEXT, IK_INDEX, IK_PRIMARY, IK_UNIQUE, RK_11, RK_11_NONID, RK_11_SUB, RK_NM,
};

fn escape(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn index_kind_label(kind: i32) -> &'static str {
    match kind {
        IK_PRIMARY => "PRIMARY",
        IK_UNIQUE => "UNIQUE",
        IK_FULLTEXT => "FULLTEXT",
        IK_INDEX => "INDEX",
        _ => "INDEX",
    }
}

fn relation_kind_label(kind: i32) -> &'static str {
    match kind {
        RK_11 => "1:1",
        RK_11_SUB => "1:1 subtype",
        RK_11_NONID => "1:1 non-identifying",
        RK_NM => "n:m",
        _ => "1:n",
    }
}

fn column_type(model: &Model, datatype_id: i32, params: &str) -> String {
    let base = model
        .datatypes
        .iter()
        .find(|d| d.id == datatype_id)
        .map(|d| d.sql_type_name().to_string())
        .unwrap_or_default();
    format!("{base}{params}")
}

/// Generates a self-contained HTML report of the model.
pub fn generate_html_report(model: &Model) -> String {
    let mut html = String::new();
    html.push_str("<!doctype html>\n<html lang=\"en-US\">\n<head>\n<meta charset=\"utf-8\">\n");
    html.push_str("<title>DBDRust report</title>\n<style>\n");
    html.push_str(
        "body{font-family:system-ui,sans-serif;margin:24px;color:#0f172a}\
         h1{margin:0 0 4px}h2{margin-top:28px;border-bottom:1px solid #cbd5e1;padding-bottom:4px}\
         table{border-collapse:collapse;margin:8px 0 16px;width:100%}\
         th,td{border:1px solid #e2e8f0;padding:4px 8px;text-align:left;font-size:13px}\
         th{background:#f1f5f9}.muted{color:#64748b;font-size:12px}\
         code{font-family:ui-monospace,monospace}",
    );
    html.push_str("</style>\n</head>\n<body>\n");

    html.push_str(&format!(
        "<h1>{}</h1>\n<p class=\"muted\">Database: {} · Tables: {} · Columns: {} · Relations: {} · Indices: {}</p>\n",
        escape(&model.settings.model_name),
        escape(&model.settings.database_type),
        model.tables.len(),
        model.column_count(),
        model.relations.len(),
        model.index_count(),
    ));

    for table in &model.tables {
        html.push_str(&format!(
            "<h2>Table: <code>{}</code></h2>\n",
            escape(&table.name)
        ));
        if !table.comments.trim().is_empty() {
            html.push_str(&format!(
                "<p class=\"muted\">{}</p>\n",
                escape(&table.comments)
            ));
        }
        html.push_str("<table>\n<thead><tr><th>Column</th><th>Type</th><th>PK</th><th>Not Null</th><th>Auto Inc</th><th>Default</th><th>Comment</th></tr></thead>\n<tbody>\n");
        for column in &table.columns {
            html.push_str(&format!(
                "<tr><td><code>{}</code></td><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td>{}</td></tr>\n",
                escape(&column.name),
                escape(&column_type(model, column.id_datatype, &column.datatype_params)),
                if column.primary_key { "yes" } else { "" },
                if column.not_null { "yes" } else { "" },
                if column.auto_inc { "yes" } else { "" },
                escape(&column.default_value),
                escape(&column.comments),
            ));
        }
        html.push_str("</tbody>\n</table>\n");

        if !table.indices.is_empty() {
            html.push_str("<p class=\"muted\">Indices:</p>\n<ul>\n");
            for index in &table.indices {
                let columns = index
                    .columns
                    .iter()
                    .filter_map(|ic| table.column_by_id(ic.id_column))
                    .map(|c| c.name.clone())
                    .collect::<Vec<_>>()
                    .join(", ");
                html.push_str(&format!(
                    "<li><code>{}</code> ({}) — {}</li>\n",
                    escape(&index.name),
                    index_kind_label(index.kind),
                    escape(&columns),
                ));
            }
            html.push_str("</ul>\n");
        }
    }

    if !model.relations.is_empty() {
        html.push_str("<h2>Relations</h2>\n<table>\n<thead><tr><th>Name</th><th>Kind</th><th>Source</th><th>Destination</th><th>Fields</th></tr></thead>\n<tbody>\n");
        for relation in &model.relations {
            let source = model
                .tables
                .iter()
                .find(|t| t.id == relation.src_table)
                .map(|t| t.name.clone())
                .unwrap_or_default();
            let destination = model
                .tables
                .iter()
                .find(|t| t.id == relation.dest_table)
                .map(|t| t.name.clone())
                .unwrap_or_default();
            let fields = relation
                .fk_fields
                .iter()
                .map(|(src, dest)| format!("{src}={dest}"))
                .collect::<Vec<_>>()
                .join(", ");
            html.push_str(&format!(
                "<tr><td><code>{}</code></td><td>{}</td><td><code>{}</code></td><td><code>{}</code></td><td>{}</td></tr>\n",
                escape(&relation.name),
                relation_kind_label(relation.kind),
                escape(&source),
                escape(&destination),
                escape(&fields),
            ));
        }
        html.push_str("</tbody>\n</table>\n");
    }

    html.push_str("</body>\n</html>\n");
    html
}
