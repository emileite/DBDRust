import { useState } from "react";
import { Database, Play, Save, Trash2 } from "lucide-react";
import { querySqlite } from "../lib/tauri";
import {
  addQueryCommand,
  deleteQueryCommand,
  queryCommandLabel,
} from "../lib/modelOps";
import { useModelStore } from "../state/useModelStore";
import type { QueryResult } from "../types/query";

interface Props {
  path: string | null;
  onPick: () => void;
}

export default function QueryPanel({ path, onPick }: Props) {
  const loaded = useModelStore((s) => s.loaded);
  const [sql, setSql] = useState(
    "SELECT name, type FROM sqlite_master ORDER BY name;",
  );
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const commands = loaded?.model.query_commands ?? [];

  async function run() {
    if (!path) {
      setError("Choose a SQLite database first.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      setResult(await querySqlite(path, sql));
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

  const shortPath = path ? path.split(/[\\/]/).pop() : null;

  return (
    <section className="query-panel">
      <div className="query-toolbar">
        <strong>Query</strong>
        <button onClick={onPick} title={path ?? undefined}>
          <Database size={14} strokeWidth={1.75} />
          {shortPath ?? "Choose SQLite database..."}
        </button>
        <span className="muted">{path ?? "no database selected"}</span>
        <button onClick={saveCommand} title="Save SQL command">
          <Save size={14} strokeWidth={1.75} />
          Save
        </button>
        <button
          className="query-exec"
          onClick={run}
          disabled={running || !path}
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
    </section>
  );
}
