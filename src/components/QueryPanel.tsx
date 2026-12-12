import { useEffect, useState } from "react";
import { Database, Play, Save, Trash2 } from "lucide-react";
import {
  mysqlQuery,
  pickBinaryFile,
  queryOdbc,
  querySqlite,
  readFileBase64,
  saveBlobFile,
  updateBlobSqlite,
} from "../lib/tauri";
import {
  addQueryCommand,
  deleteQueryCommand,
  queryCommandLabel,
} from "../lib/modelOps";
import { useModelStore } from "../state/useModelStore";
import type { QueryResult } from "../types/query";

interface BlobContext {
  dataUrl: string;
  table?: string;
  rowId?: number;
  column?: string;
}

interface Props {
  path: string | null;
  onPick: () => void;
  mysqlUrl: string | null;
  onPickMysql: () => void;
  odbcUrl: string | null;
  onPickOdbc: () => void;
}

export default function QueryPanel({
  path,
  onPick,
  mysqlUrl,
  onPickMysql,
  odbcUrl,
  onPickOdbc,
}: Props) {
  const [source, setSource] = useState<"sqlite" | "mysql" | "odbc">("sqlite");

  useEffect(() => {
    if (mysqlUrl) setSource("mysql");
  }, [mysqlUrl]);

  useEffect(() => {
    if (odbcUrl) setSource("odbc");
  }, [odbcUrl]);
  const loaded = useModelStore((s) => s.loaded);
  const [sql, setSql] = useState(
    "SELECT name, type FROM sqlite_master ORDER BY name;",
  );
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [lastSql, setLastSql] = useState("");
  const [blobView, setBlobView] = useState<BlobContext | null>(null);

  const commands = loaded?.model.query_commands ?? [];
  const [builderTables, setBuilderTables] = useState<number[]>([]);

  const modelTables = loaded?.model.tables ?? [];

  function addBuilderTable(id: number) {
    setBuilderTables((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function removeBuilderTable(id: number) {
    setBuilderTables((prev) => prev.filter((x) => x !== id));
  }

  function quoteIdent(name: string): string {
    return `"${name.replace(/"/g, '""')}"`;
  }

  function buildSql() {
    if (!loaded || builderTables.length === 0) return;
    const model = loaded.model;
    const tables = builderTables
      .map((id) => model.tables.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => t !== undefined);
    if (tables.length === 0) return;

    let sql = `SELECT *\nFROM ${quoteIdent(tables[0].name)}`;
    for (let i = 1; i < tables.length; i += 1) {
      const table = tables[i];
      let joined = false;
      for (let j = 0; j < i; j += 1) {
        const other = tables[j];
        const relation = model.relations.find(
          (r) =>
            (r.src_table === other.id && r.dest_table === table.id) ||
            (r.src_table === table.id && r.dest_table === other.id),
        );
        if (relation) {
          const srcTable = model.tables.find(
            (t) => t.id === relation.src_table,
          );
          const destTable = model.tables.find(
            (t) => t.id === relation.dest_table,
          );
          const conditions = relation.fk_fields
            .map(
              ([src, dest]) =>
                `${quoteIdent(srcTable?.name ?? "")}.${quoteIdent(src)} = ` +
                `${quoteIdent(destTable?.name ?? "")}.${quoteIdent(dest)}`,
            )
            .join(" AND ");
          sql += `\nJOIN ${quoteIdent(table.name)} ON ${conditions}`;
          joined = true;
          break;
        }
      }
      if (!joined) {
        sql += `\nCROSS JOIN ${quoteIdent(table.name)}`;
      }
    }
    setSql(`${sql};`);
  }

  async function run() {
    if (source === "sqlite" && !path) {
      setError("Choose a SQLite database first.");
      return;
    }
    if (source === "mysql" && !mysqlUrl) {
      setError("Connect to MySQL first.");
      return;
    }
    if (source === "odbc" && !odbcUrl) {
      setError("Connect ODBC first.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const result =
        source === "mysql"
          ? await mysqlQuery(mysqlUrl!, sql)
          : source === "odbc"
            ? await queryOdbc(odbcUrl!, sql)
            : await querySqlite(path!, sql);
      setResult(result);
      setLastSql(sql);
      const state = useModelStore.getState();
      if (state.loaded && sql.trim()) {
        const model = state.loaded.model;
        const last = model.query_commands[model.query_commands.length - 1];
        if (!last || last.sql_text.trim() !== sql.trim()) {
          state.updateModel(
            addQueryCommand(
              model,
              sql,
              `History/SQLCmd ${new Date().toLocaleString("en-US")}`,
            ),
          );
        }
      }
    } catch (e) {
      setError(String(e));
      setResult(null);
    } finally {
      setRunning(false);
    }
  }

  function saveCommand() {
    const state = useModelStore.getState();
    if (!state.loaded || !sql.trim()) return;
    state.updateModel(addQueryCommand(state.loaded.model, sql));
  }

  function removeCommand(index: number) {
    const state = useModelStore.getState();
    if (state.loaded) {
      state.updateModel(deleteQueryCommand(state.loaded.model, index));
    }
  }

  const rowIdIndex = result
    ? result.columns.findIndex((column) => column.toLowerCase() === "rowid")
    : -1;
  const currentTable = source === "sqlite" ? tableFromSql(lastSql) : undefined;

  async function replaceBlob() {
    if (
      !path ||
      !blobView?.table ||
      blobView.rowId === undefined ||
      !blobView.column
    ) {
      return;
    }
    try {
      const selected = await pickBinaryFile();
      if (!selected) return;
      const data = await readFileBase64(selected);
      await updateBlobSqlite(
        path,
        blobView.table,
        blobView.rowId,
        blobView.column,
        data,
      );
      setBlobView(null);
      await run();
    } catch (e) {
      setError(String(e));
    }
  }

  const shortPath = path ? path.split(/[\\/]/).pop() : null;

  return (
    <section className="query-panel">
      <div className="query-toolbar">
        <strong>Query</strong>
        <select
          value={source}
          onChange={(e) =>
            setSource(e.target.value as "sqlite" | "mysql" | "odbc")
          }
        >
          <option value="sqlite">SQLite</option>
          <option value="mysql">MySQL</option>
          <option value="odbc">ODBC</option>
        </select>
        {source === "sqlite" ? (
          <button onClick={onPick} title={path ?? undefined}>
            <Database size={14} strokeWidth={1.75} />
            {shortPath ?? "Choose SQLite database..."}
          </button>
        ) : source === "mysql" ? (
          <button onClick={onPickMysql} title={mysqlUrl ?? undefined}>
            <Database size={14} strokeWidth={1.75} />
            {mysqlUrl ? maskMysqlUrl(mysqlUrl) : "Connect MySQL..."}
          </button>
        ) : (
          <button onClick={onPickOdbc} title={odbcUrl ?? undefined}>
            <Database size={14} strokeWidth={1.75} />
            {odbcUrl ? "ODBC connected" : "Connect ODBC..."}
          </button>
        )}
        <span className="muted">
          {source === "sqlite"
            ? (path ?? "no database selected")
            : source === "mysql"
              ? mysqlUrl
                ? "MySQL connected"
                : "not connected"
              : odbcUrl
                ? "ODBC connected"
                : "not connected"}
        </span>
        <button onClick={saveCommand} title="Save SQL command">
          <Save size={14} strokeWidth={1.75} />
          Save
        </button>
        <button
          className="query-exec"
          onClick={run}
          disabled={
            running ||
            (source === "sqlite"
              ? !path
              : source === "mysql"
                ? !mysqlUrl
                : !odbcUrl)
          }
        >
          <Play size={14} strokeWidth={1.75} />
          {running ? "Running..." : "Execute (F9)"}
        </button>
      </div>

      <details className="query-saved">
        <summary>Saved commands ({commands.length})</summary>
        <div className="query-saved-list">
          {commands.map((command, index) => (
            <div className="query-saved-row" key={index}>
              <button
                className="query-saved-load"
                title={command.stored_position}
                onClick={() => setSql(command.sql_text)}
              >
                {queryCommandLabel(command)}
              </button>
              <button
                className="query-saved-del"
                title="Delete command"
                onClick={() => removeCommand(index)}
              >
                <Trash2 size={12} strokeWidth={1.75} />
              </button>
            </div>
          ))}
          {commands.length === 0 && (
            <div className="muted">No saved commands.</div>
          )}
        </div>
      </details>

      <details className="query-builder">
        <summary>Query builder</summary>
        <div className="builder-tables">
          {modelTables.map((table) => (
            <span
              key={table.id}
              className="builder-chip"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", String(table.id));
                e.dataTransfer.effectAllowed = "copy";
              }}
              title="Drag to the target below"
            >
              {table.name}
            </span>
          ))}
          {modelTables.length === 0 && (
            <span className="muted">No tables in the model.</span>
          )}
        </div>
        <div
          className="builder-target"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const id = Number(e.dataTransfer.getData("text/plain"));
            if (id) addBuilderTable(id);
          }}
        >
          {builderTables.length === 0
            ? "Drop tables here"
            : builderTables.map((id) => {
                const table = modelTables.find((t) => t.id === id);
                return (
                  <span className="builder-pill" key={id}>
                    {table?.name ?? id}
                    <button
                      title="Remove table"
                      onClick={() => removeBuilderTable(id)}
                    >
                      x
                    </button>
                  </span>
                );
              })}
        </div>
        <div className="builder-actions">
          <button onClick={buildSql} disabled={builderTables.length === 0}>
            Build SQL
          </button>
          <button
            onClick={() => setBuilderTables([])}
            disabled={builderTables.length === 0}
          >
            Clear
          </button>
        </div>
      </details>

      {error && <div className="error">Error: {error}</div>}

      <textarea
        className="query-editor"
        value={sql}
        rows={4}
        spellCheck={false}
        onChange={(e) => setSql(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "F9" ||
            ((e.ctrlKey || e.metaKey) && e.key === "Enter")
          ) {
            e.preventDefault();
            void run();
          }
        }}
      />

      <div className="query-result">
        {result ? (
          result.columns.length > 0 ? (
            <table>
              <thead>
                <tr>
                  {result.columns.map((column, index) => (
                    <th key={index}>{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex}>
                        {cell === null ? (
                          <span className="null">NULL</span>
                        ) : cell.startsWith(
                            "data:application/octet-stream;base64,",
                          ) ? (
                          <button
                            className="blob-cell"
                            onClick={() =>
                              setBlobView({
                                dataUrl: cell,
                                table: currentTable,
                                rowId:
                                  rowIdIndex >= 0
                                    ? Number(row[rowIdIndex])
                                    : undefined,
                                column: result.columns[cellIndex],
                              })
                            }
                          >
                            BLOB
                          </button>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="muted">{result.rows_affected} row(s) affected.</div>
          )
        ) : (
          <div className="muted">No results yet.</div>
        )}
      </div>

      {blobView && (
        <div className="modal-backdrop" onMouseDown={() => setBlobView(null)}>
          <div
            className="modal blob-modal"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <span>BLOB</span>
              <button onClick={() => setBlobView(null)}>Close</button>
            </div>
            <div className="blob-body">
              <p className="muted">
                Binary data ({blobSize(blobView.dataUrl)} bytes)
              </p>
              <div className="blob-actions">
                <button onClick={() => void saveBlobFile(blobView.dataUrl)}>
                  Save BLOB...
                </button>
                {blobView.table &&
                  blobView.rowId !== undefined &&
                  blobView.column && (
                    <button onClick={() => void replaceBlob()}>
                      Replace from file...
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function maskMysqlUrl(url: string): string {
  return url.replace(/^(mysql:\/\/)([^@]*)@/, (_match, protocol, credentials) => {
    const user = credentials.split(":")[0];
    return `${protocol}${user}@`;
  });
}

function tableFromSql(sql: string): string | undefined {
  const match = sql.match(/\bfrom\s+[`"\[]?([A-Za-z_][\w$]*)/i);
  return match?.[1];
}

function blobSize(dataUrl: string): number {
  const prefix = "data:application/octet-stream;base64,";
  const base64 = dataUrl.slice(prefix.length);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}
