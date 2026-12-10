import type { Model } from "../types/model";
import type { ScriptMode } from "../types/export";
import SqlPanel from "./SqlPanel";

interface Props {
  model: Model;
  mode: ScriptMode;
  onClose: () => void;
}

export default function ExportSqlDialog({ model, mode, onClose }: Props) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal export-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span>Export SQL Script</span>
          <button onClick={onClose}>Fechar</button>
        </div>
        <div className="modal-body">
          <SqlPanel key={mode} model={model} initialMode={mode} />
        </div>
      </div>
    </div>
  );
}
