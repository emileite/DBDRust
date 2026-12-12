import { invoke } from "@tauri-apps/api/core";
import { confirm, open, save } from "@tauri-apps/plugin-dialog";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";
import type { LoadedModel, Model } from "../types/model";
import type { ExportOptions } from "../types/export";
import type { QueryResult, SyncReport } from "../types/query";
import type { SavedConnection, StoredModelInfo } from "../types/connection";

/** Opens the native file picker and loads a DBDesigner XML model. */
export async function openModelDialog(): Promise<LoadedModel | null> {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "DBDesigner model", extensions: ["xml"] }],
  });

  if (selected === null || Array.isArray(selected)) {
    return null;
  }

  return invoke<LoadedModel>("load_model", { path: selected });
}

/** Opens a SQLite database file and reverse engineers it into a model. */
export async function reverseEngineerSqliteDialog(): Promise<LoadedModel | null> {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "SQLite database", extensions: ["db", "sqlite", "sqlite3"] }],
  });
  if (selected === null || Array.isArray(selected)) {
    return null;
  }
  return invoke<LoadedModel>("reverse_engineer_sqlite", { path: selected });
}

/** Opens a SQLite database file (for Query mode). */
export async function pickSqliteFile(): Promise<string | null> {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "SQLite database", extensions: ["db", "sqlite", "sqlite3"] }],
  });
  if (selected === null || Array.isArray(selected)) {
    return null;
  }
  return selected;
}

/** Asks for confirmation before dropping extra tables during synchronisation. */
export async function confirmDropExtraTables(): Promise<boolean> {
  return confirm(
    "Drop tables that are not present in the model? This cannot be undone.",
    { title: "DBDRust - Synchronise", kind: "warning" },
  );
}

/** Picks a SQLite database and synchronises the model into it. */
export async function syncSqliteDialog(
  model: Model,
  dropExtra: boolean,
): Promise<{ path: string; report: SyncReport } | null> {
  const path = await pickSqliteFile();
  if (!path) return null;
  const report = await invoke<SyncReport>("sync_sqlite", {
    path,
    model,
    dropExtra,
  });
  return { path, report };
}

/** Opens a file picker for any binary file. */
export async function pickBinaryFile(): Promise<string | null> {
  const selected = await open({ multiple: false, directory: false });
  if (selected === null || Array.isArray(selected)) {
    return null;
  }
  return selected;
}

/** Reads a file and returns base64 bytes. */
export function readFileBase64(path: string): Promise<string> {
  return invoke<string>("read_file_base64", { path });
}

/** Replaces a SQLite BLOB cell by rowid. */
export function updateBlobSqlite(
  path: string,
  table: string,
  rowId: number,
  column: string,
  data: string,
): Promise<void> {
  return invoke<void>("update_blob_sqlite", {
    path,
    table,
    rowId,
    column,
    data,
  });
}

/** Opens a CSV file picker. */
export async function pickCsvFile(): Promise<string | null> {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "CSV", extensions: ["csv", "txt"] }],
  });
  if (selected === null || Array.isArray(selected)) {
    return null;
  }
  return selected;
}

/** Reads a UTF-8 text file. */
export function readTextFile(path: string): Promise<string> {
  return invoke<string>("read_text_file", { path });
}

/** Converts CSV text into Standard Inserts for a table. */
export function csvToInserts(
  csv: string,
  tableName: string,
  columns: string[],
): Promise<string> {
  return invoke<string>("csv_to_inserts", {
    csv,
    tableName,
    columns,
  });
}

/** Applies edited model data to XML and returns the serialized result. */
export function serializeModel(
  xml: string,
  model: Model | null,
): Promise<string> {
  return invoke<string>("serialize_model", { xml, model });
}

/** Saves a model XML inside a SQLite database. */
export function saveModelSqlite(
  path: string,
  name: string,
  xml: string,
): Promise<void> {
  return invoke<void>("save_model_sqlite", { path, name, xml });
}

/** Lists models stored in a SQLite database. */
export function listModelsSqlite(path: string): Promise<StoredModelInfo[]> {
  return invoke<StoredModelInfo[]>("list_models_sqlite", { path });
}

/** Loads a model stored in a SQLite database. */
export function loadModelFromDb(
  path: string,
  name: string,
): Promise<LoadedModel> {
  return invoke<LoadedModel>("load_model_from_db", { path, name });
}

/** Generates a PHP SimpleWebFront from the model. */
export function generateSimpleWebFront(model: Model): Promise<string> {
  return invoke<string>("simple_web_front", { model });
}

/** Saves a PHP file. */
export async function savePhpDialog(php: string): Promise<string | null> {
  const path = await save({
    filters: [{ name: "PHP", extensions: ["php"] }],
    defaultPath: "index.php",
  });
  if (!path) return null;
  await invoke<void>("save_text", { path, contents: php });
  return path;
}

/** Generates an HTML report of the model. */
export function generateHtmlReport(model: Model): Promise<string> {
  return invoke<string>("html_report", { model });
}

/** Saves the HTML report to a file. */
export async function saveHtmlDialog(html: string): Promise<string | null> {
  const path = await save({
    filters: [{ name: "HTML", extensions: ["html"] }],
    defaultPath: "model-report.html",
  });
  if (!path) return null;
  await invoke<void>("save_text", { path, contents: html });
  return path;
}

/** Saves a data-URL PDF to a file. */
export async function savePdfDialog(dataUrl: string): Promise<string | null> {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  const path = await save({
    filters: [{ name: "PDF", extensions: ["pdf"] }],
    defaultPath: "model.pdf",
  });
  if (!path) return null;
  await invoke<void>("save_blob", {
    path,
    data: dataUrl.slice(comma + 1),
  });
  return path;
}

/** Saves a data-URL image (PNG/JPEG) to a file. */
export async function saveImageDialog(dataUrl: string): Promise<string | null> {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  const isJpeg = dataUrl.startsWith("data:image/jpeg");
  const extension = isJpeg ? "jpg" : "png";
  const path = await save({
    filters: [{ name: isJpeg ? "JPEG" : "PNG", extensions: [extension] }],
    defaultPath: `model.${extension}`,
  });
  if (!path) return null;
  await invoke<void>("save_blob", {
    path,
    data: dataUrl.slice(comma + 1),
  });
  return path;
}

/** Saves a data-URL blob (application/octet-stream, base64) to a file. */
export async function saveBlobFile(dataUrl: string): Promise<string | null> {
  const prefix = "data:application/octet-stream;base64,";
  if (!dataUrl.startsWith(prefix)) return null;
  const path = await save({
    filters: [{ name: "Binary", extensions: ["bin"] }],
    defaultPath: "blob.bin",
  });
  if (!path) return null;
  await invoke<void>("save_blob", {
    path,
    data: dataUrl.slice(prefix.length),
  });
  return path;
}

/** Loads the saved connection list. */
export function loadConnections(): Promise<SavedConnection[]> {
  return invoke<SavedConnection[]>("load_connections");
}

/** Persists the saved connection list. */
export function saveConnections(
  connections: SavedConnection[],
): Promise<void> {
  return invoke<void>("save_connections", { connections });
}

/** Executes a single SQL statement against a SQLite database. */
export function querySqlite(path: string, sql: string): Promise<QueryResult> {
  return invoke<QueryResult>("query_sqlite", { path, sql });
}

/** Executes a single SQL statement against a MySQL database. */
export function mysqlQuery(url: string, sql: string): Promise<QueryResult> {
  return invoke<QueryResult>("mysql_query", { url, sql });
}

/** Reverse engineers a MySQL database into a model. */
export function mysqlReverseEngineer(url: string): Promise<LoadedModel> {
  return invoke<LoadedModel>("mysql_reverse_engineer", { url });
}

/** Executes a single SQL statement against an ODBC data source. */
export function queryOdbc(
  connectionString: string,
  sql: string,
): Promise<QueryResult> {
  return invoke<QueryResult>("query_odbc", { connectionString, sql });
}

/** Reverse engineers a database through ODBC (INFORMATION_SCHEMA). */
export function reverseEngineerOdbc(
  connectionString: string,
): Promise<LoadedModel> {
  return invoke<LoadedModel>("reverse_engineer_odbc", { connectionString });
}

/** Synchronises the model with a MySQL database (additive, optional drops). */
export function syncMysql(
  url: string,
  model: Model,
  dropExtra: boolean,
): Promise<SyncReport> {
  return invoke<SyncReport>("sync_mysql", { url, model, dropExtra });
}

/** Loads a model from an explicit path (useful for tests / recent files). */
export function loadModel(path: string): Promise<LoadedModel> {
  return invoke<LoadedModel>("load_model", { path });
}

/**
 * Saves the DBDesigner XML. When `model` is provided (canvas edits), only the
 * tables/relations are rewritten; the rest of the document is preserved.
 * Returns the serialized XML that was written.
 */
export function saveModelXml(
  path: string,
  xml: string,
  model: Model | null,
): Promise<string> {
  return invoke<string>("save_model", { path, xml, model });
}

export interface SavedModel {
  path: string;
  xml: string;
}

/** Opens a native save dialog and writes the model. */
export async function saveModelDialog(
  xml: string,
  model: Model | null,
): Promise<SavedModel | null> {
  const path = await save({
    filters: [{ name: "DBDesigner model", extensions: ["xml"] }],
    defaultPath: "model.xml",
  });
  if (!path) {
    return null;
  }
  const savedXml = await saveModelXml(path, xml, model);
  return { path, xml: savedXml };
}

/** Generates the SQL script on the Rust side. */
export function generateSql(
  model: Model,
  options: ExportOptions,
): Promise<string> {
  return invoke<string>("generate_sql", { model, options });
}

/** Copies text to the system clipboard. */
export async function copyText(text: string): Promise<void> {
  await writeText(text);
}

/** Reads text from the system clipboard. */
export async function readClipboardText(): Promise<string> {
  return readText();
}

/** Opens a save dialog and writes the given SQL text to a file. */
export async function saveSqlDialog(sql: string): Promise<string | null> {
  const path = await save({
    filters: [{ name: "SQL script", extensions: ["sql"] }],
    defaultPath: "model.sql",
  });
  if (!path) {
    return null;
  }
  await invoke<void>("save_text", { path, contents: sql });
  return path;
}
