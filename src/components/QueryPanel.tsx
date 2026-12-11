import { useState } from "react";
import { Database, Play } from "lucide-react";
import { querySqlite } from "../lib/tauri";
import type { QueryResult } from "../types/query";

interface Props {
  path: string | null;
  onPick: () => void;
}

export default function QueryPanel({ path, onPick }: Props) {
  const [sql, setSql] = useState(
    "SELECT name, type FROM sqlite_master ORDER BY name;",
  );
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  async function run() {
    if (!path) {
      setError("Choose a SQLite database first.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      setResult(await querySqlite(path, sql));
    } catch (e) {
      setError(String(e));
      setResult(null);
    } finally {
      setRunning(false);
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
        <button
          className="query-exec"
          onClick={run}
          disabled={running || !path}
        >
          <Play size={14} strokeWidth={1.75} />
          {running ? "Running..." : "Execute (F9)"}
        </button>
      </div>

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
