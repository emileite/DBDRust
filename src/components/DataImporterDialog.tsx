import { useState } from "react";
import type { Model } from "../types/model";
import { csvToInserts, pickCsvFile, readTextFile } from "../lib/tauri";
import { useModelStore } from "../state/useModelStore";
import { updateTable } from "../lib/modelOps";

interface Props {
  model: Model;
  onClose: () => void;
}

export default function DataImporterDialog({ model, onClose }: Props) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [tableId, setTableId] = useState<number>(model.tables[0]?.id ?? 0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function chooseFile() {
    try {
      const path = await pickCsvFile();
      if (!path) return;
      setFileName(path.split(/[\\/]/).pop() ?? path);
      setCsv(await readTextFile(path));
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }

  async function runImport() {
    const table = model.tables.find((t) => t.id === tableId);
    if (!table) return;
    try {
      const inserts = await csvToInserts(
        csv,
        table.name,
        table.columns.map((column) => column.name),
      );
      const state = useModelStore.getState();
      if (!state.loaded) return;
      const current =
        state.loaded.model.tables
          .find((t) => t.id === table.id)
          ?.standard_inserts.trim() ?? "";
      const next = current ? `${current}\n${inserts}` : inserts;
      state.updateModel(
        updateTable(state.loaded.model, table.id, {
          standard_inserts: next,
        }),
      );
      setInfo(
        `Imported ${inserts.split("\n").length} row(s) into Standard Inserts.`,
      );
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal mysql-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>DataImporter (CSV)</span>
          <button onClick={onClose}>Close</button>
        </div>
        <div className="mysql-body">
          <div className="connections-add">
            <button onClick={chooseFile}>Choose CSV...</button>
            <span className="muted">{fileName || "no file selected"}</span>
          </div>

          <label className="field">
            Table
            <select
              value={tableId}
              onChange={(e) => setTableId(Number(e.target.value))}
            >
              {model.tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name}
                </option>
              ))}
            </select>
          </label>

          {error && <div className="error">Error: {error}</div>}
          {info && <div className="info">{info}</div>}

          <button
            className="mysql-connect"
            onClick={() => void runImport()}
            disabled={!csv || model.tables.length === 0}
          >
            Import into Standard Inserts
          </button>
        </div>
      </div>
    </div>
  );
}
