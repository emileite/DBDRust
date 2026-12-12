//! CSV import: generates Standard Inserts for a table.

fn parse_csv(text: &str) -> Vec<Vec<String>> {
    let mut rows = Vec::new();
    let mut row = Vec::new();
    let mut field = String::new();
    let mut in_quotes = false;
    let mut chars = text.chars().peekable();

    while let Some(ch) = chars.next() {
        if in_quotes {
            if ch == '"' {
                if chars.peek() == Some(&'"') {
                    field.push('"');
                    chars.next();
                } else {
                    in_quotes = false;
                }
            } else {
                field.push(ch);
            }
            continue;
        }

        match ch {
            '"' => in_quotes = true,
            ',' => row.push(std::mem::take(&mut field)),
            '\r' => {
                if chars.peek() == Some(&'\n') {
                    chars.next();
                }
                row.push(std::mem::take(&mut field));
                rows.push(std::mem::take(&mut row));
            }
            '\n' => {
                row.push(std::mem::take(&mut field));
                rows.push(std::mem::take(&mut row));
            }
            _ => field.push(ch),
        }
    }

    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        rows.push(row);
    }
    rows.retain(|r| !(r.len() == 1 && r[0].trim().is_empty()));
    rows
}

fn sql_literal(value: Option<&str>) -> String {
    match value {
        None => "NULL".to_string(),
        Some(value) => {
            let value = value.trim();
            if value.is_empty() {
                "NULL".to_string()
            } else if value.parse::<f64>().is_ok() {
                value.to_string()
            } else {
                format!("'{}'", value.replace('\'', "''"))
            }
        }
    }
}

/// Converts CSV text into `INSERT` statements for `table_name`.
///
/// The first CSV row is the header; headers are matched to `columns` case-insensitively.
/// Unmatched table columns are inserted as `NULL`.
pub fn csv_to_inserts(csv: &str, table_name: &str, columns: &[String]) -> Result<String, String> {
    let rows = parse_csv(csv);
    if rows.len() < 2 {
        return Err("CSV must have a header and at least one data row".to_string());
    }

    let header: Vec<String> = rows[0].iter().map(|h| h.trim().to_lowercase()).collect();
    let mapping: Vec<Option<usize>> = columns
        .iter()
        .map(|column| header.iter().position(|h| h == &column.to_lowercase()))
        .collect();

    let mut inserts = Vec::new();
    for row in &rows[1..] {
        let values: Vec<String> = mapping
            .iter()
            .map(|index| sql_literal(index.and_then(|i| row.get(i)).map(|s| s.as_str())))
            .collect();
        inserts.push(format!(
            "INSERT INTO {} ({}) VALUES ({});",
            table_name,
            columns.join(", "),
            values.join(", ")
        ));
    }

    Ok(inserts.join("\n"))
}
