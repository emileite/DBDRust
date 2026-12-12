//! SimpleWebFront plugin: generates a small PHP front-end from the model.

use crate::model::Model;

fn html(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn php_string(value: &str) -> String {
    value.replace('\\', "\\\\").replace('\'', "\\'")
}

/// Generates a single PHP page that lists and displays the model tables.
pub fn generate_simple_web_front(model: &Model) -> String {
    let tables = model
        .tables
        .iter()
        .map(|table| format!("'{}'", php_string(&table.name)))
        .collect::<Vec<_>>()
        .join(", ");
    let model_name = html(&model.settings.model_name);

    format!(
        r#"<?php
// DBDRust SimpleWebFront (generated)
$host = 'localhost';
$user = 'root';
$password = '';
$database = 'database';
$tables = [{tables}];

$mysqli = @new mysqli($host, $user, $password, $database);
if ($mysqli->connect_errno) {{
    die('Connection failed: ' . $mysqli->connect_error);
}}

$table = isset($_GET['table']) && in_array($_GET['table'], $tables, true)
    ? $_GET['table']
    : (count($tables) > 0 ? $tables[0] : null);
?>
<!doctype html>
<html lang="en-US">
<head>
  <meta charset="utf-8">
  <title>{model_name} - SimpleWebFront</title>
  <style>
    body {{ font-family: system-ui, sans-serif; margin: 24px; color: #0f172a; }}
    nav a {{ margin-right: 12px; }}
    table {{ border-collapse: collapse; margin-top: 12px; }}
    th, td {{ border: 1px solid #cbd5e1; padding: 4px 8px; font-size: 13px; }}
    th {{ background: #f1f5f9; }}
  </style>
</head>
<body>
  <h1>{model_name}</h1>
  <nav>
    <?php foreach ($tables as $name): ?>
      <a href="?table=<?= urlencode($name) ?>"><?= htmlspecialchars($name) ?></a>
    <?php endforeach; ?>
  </nav>

  <?php if ($table !== null): ?>
    <h2><?= htmlspecialchars($table) ?></h2>
    <?php
      $escaped = '`' . str_replace('`', '``', $table) . '`';
      $result = $mysqli->query('SELECT * FROM ' . $escaped . ' LIMIT 200');
    ?>
    <?php if ($result): ?>
      <table>
        <thead>
          <tr>
            <?php while ($field = $result->fetch_field()): ?>
              <th><?= htmlspecialchars($field->name) ?></th>
            <?php endwhile; ?>
          </tr>
        </thead>
        <tbody>
          <?php while ($row = $result->fetch_assoc()): ?>
            <tr>
              <?php foreach ($row as $value): ?>
                <td><?= htmlspecialchars((string) $value) ?></td>
              <?php endforeach; ?>
            </tr>
          <?php endwhile; ?>
        </tbody>
      </table>
    <?php else: ?>
      <p>Error: <?= htmlspecialchars($mysqli->error) ?></p>
    <?php endif; ?>
  <?php endif; ?>
</body>
</html>
"#
    )
}
