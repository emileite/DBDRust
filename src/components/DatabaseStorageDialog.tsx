import { useEffect, useState } from "react";
import type { StoredModelInfo } from "../types/connection";
import {
  listModelsSqlite,
  loadModelFromDb,
  pickSqliteFile,
  saveModelSqlite,
  serializeModel,
} from "../lib/tauri";
import { useModelStore } from "../state/useModelStore";

interface Props {
  initialPath: string | null;
  onClose: () => void;
}

export default function DatabaseStorageDialog({ initialPath, onClose }: Props) {
  const loaded = useModelStore((s) => s.loaded);
  const [path, setPath] = useState(initialPath ?? "");
  const [name, setName] = useState(loaded?.summary.model_name ?? "model");
  const [models, setModels] = useState<StoredModelInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function refresh(usePath = path) {
    if (!usePath) return;
    try {
      setModels(await listModelsSqlite(usePath));
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }

  useEffect(() => {
    if (initialPath) void refresh(initialPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  async function chooseFile() {
    try {
      const selected = await pickSqliteFile();
      if (!selected) return;
      setPath(selected);
      await refresh(selected);
    } catch (e) {
      setError(String(e));
    }
  }

  async function saveCurrent() {
    const state = useModelStore.getState();
    if (!path || !state.loaded) return;
    try {
      const xml = await serializeModel(
        state.loaded.xml,
        state.dirty ? state.loaded.model : null,
      );
      await saveModelSqlite(path, name.trim() || "model", xml);
      state.markSaved(xml);
      setInfo(`Saved "${name.trim() || "model"}" in the database.`);
      setError(null);
      await refresh();
    } catch (e) {
      setError(String(e));
    }
  }

  async function openModel(model: StoredModelInfo) {
    try {
      const result = await loadModelFromDb(path, model.name);
      useModelStore.getState().setLoaded(result);
      onClose();
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal connections-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>Database Storage</span>
          <button onClick={onClose}>Close</button>
        </div>
        <div className="connections-body">
          <div className="connections-add">
            <button onClick={chooseFile}>Choose SQLite database...</button>
            <span className="muted">{path || "no database selected"}</span>
          </div>

          <label className="field">
            Model name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>

          <div className="connections-add">
            <button onClick={() => void saveCurrent()} disabled={!path || !loaded}>
              Save current model
            </button>
            <button onClick={() => void refresh()} disabled={!path}>
              Refresh list
            </button>
          </div>

          {error && <div className="error">Error: {error}</div>}
          {info && <div className="info">{info}</div>}

          <div className="connections-list">
            {models.map((model) => (
              <div className="connection-row" key={model.name}>
                <div className="connection-info">
                  <strong>{model.name}</strong>
                  <span className="muted">{model.updated_at}</span>
                </div>
                <button onClick={() => void openModel(model)}>Open</button>
              </div>
            ))}
            {models.length === 0 && (
              <div className="muted">No models stored.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
