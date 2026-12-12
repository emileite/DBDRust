import { useEffect, useState } from "react";
import type { Model } from "../types/model";
import {
  defaultExportOptions,
  type Dialect,
  type ExportOptions,
  type ScriptMode,
} from "../types/export";
import { copyText, generateSql, saveSqlDialog } from "../lib/tauri";

interface Props {
  model: Model;
  initialMode?: ScriptMode;
}

const DIALECTS: { value: Dialect; label: string }[] = [
  { value: "my_sql", label: "MySQL/MariaDB" },
  { value: "sqlite", label: "SQLite" },
  { value: "postgres", label: "PostgreSQL" },
  { value: "oracle", label: "Oracle" },
  { value: "sql_server", label: "SQL Server" },
];

const MODES: { value: ScriptMode; label: string }[] = [
  { value: "creates", label: "Creates" },
  { value: "drops", label: "Drops" },
  { value: "optimize", label: "Optimize (MySQL)" },
  { value: "repair", label: "Repair (MySQL)" },
];

const FLAGS: { key: keyof ExportOptions; label: string }[] = [
  { key: "define_pk", label: "Define Primary Keys" },
  { key: "create_indices", label: "Create Indices" },
  { key: "define_fk", label: "Foreign Key References" },
  { key: "table_options", label: "Output Table Options (MySQL)" },
  { key: "output_comments", label: "Output Comments" },
  { key: "standard_inserts", label: "Output Standard Inserts" },
  { key: "drop_tables", label: "Output Drop Tables" },
  { key: "portable_indices", label: "Portable Indexes (MySQL)" },
  { key: "hide_null_field", label: "Hide NULL Field (MySQL)" },
  { key: "hide_on_delete_update_no_action", label: "Hide NO ACTION" },
  { key: "default_before_not_null", label: "DEFAULT before NOT NULL" },
  { key: "add_quotes_to_def_vals", label: "Quote Default Values" },
  { key: "do_not_use_rel_name_in_refdef", label: "Omit FK Relation Name" },
  { key: "enclose_names", label: "Quote Identifiers" },
  { key: "physical_order", label: "Order by Foreign Keys" },
];

export default function SqlPanel({ model, initialMode }: Props) {
  const [options, setOptions] = useState<ExportOptions>(() => ({
    ...defaultExportOptions,
    mode: initialMode ?? defaultExportOptions.mode,
  }));
  const [sql, setSql] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    generateSql(model, options)
      .then((text) => {
        if (!cancelled) setSql(text);
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [model, options]);

  function update(patch: Partial<ExportOptions>) {
    setOptions((prev) => ({ ...prev, ...patch }));
  }

  async function handleCopy() {
    try {
      await copyText(sql);
      setInfo("SQL copied to clipboard.");
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }

  async function handleSave() {
    try {
      const path = await saveSqlDialog(sql);
      if (path) {
        setInfo(`SQL saved to ${path}`);
        setError(null);
      }
    } catch (e) {
      setError(String(e));
    }
  }

  const dialect = options.dialect;

  return (
    <section className="sql-panel">
      <h3>Export SQL Script</h3>

      <div className="sql-controls">
        <label>
          Database
          <select
            value={dialect}
            onChange={(e) => {
              const next = e.target.value as Dialect;
              const keepMode =
                next === "my_sql" ||
                (options.mode !== "optimize" && options.mode !== "repair");
              update({
                dialect: next,
                mode: keepMode ? options.mode : "creates",
              });
            }}
          >
            {DIALECTS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Mode
          <select
            value={options.mode}
            onChange={(e) => update({ mode: e.target.value as ScriptMode })}
          >
            {MODES.map((m) => (
              <option
                key={m.value}
                value={m.value}
                disabled={
                  dialect !== "my_sql" &&
                  (m.value === "optimize" || m.value === "repair")
                }
              >
                {m.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="sql-flags">
        {FLAGS.map((flag) => {
          const disabled =
            ((flag.key === "portable_indices" ||
              flag.key === "table_options" ||
              flag.key === "hide_null_field") &&
              dialect !== "my_sql");
          return (
            <label key={flag.key} className={disabled ? "disabled" : undefined}>
              <input
                type="checkbox"
                checked={Boolean(options[flag.key])}
                disabled={disabled}
                onChange={(e) => update({ [flag.key]: e.target.checked } as Partial<ExportOptions>)}
              />
              {flag.label}
            </label>
          );
        })}
      </div>

      {error && <div className="error">Error: {error}</div>}
      {info && <div className="info">{info}</div>}

      <div className="sql-actions">
        <button onClick={handleCopy} disabled={!sql}>
          Copy SQL
        </button>
        <button onClick={handleSave} disabled={!sql}>
          Save .sql
        </button>
        <span className="sql-size">{sql.length} characters</span>
      </div>

      <pre className="sql-preview">{sql}</pre>
    </section>
  );
}
