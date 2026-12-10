import { Layers } from "lucide-react";
import type { Model } from "../types/model";

interface Props {
  model: Model;
  selectedTableId: number | null;
  onSelectTable: (id: number) => void;
}

export default function ModelPalette({
  model,
  selectedTableId,
  onSelectTable,
}: Props) {
  return (
    <aside className="model-palette">
      <div className="palette-header">
        <Layers size={14} strokeWidth={1.75} />
        DB Model
      </div>
      <div className="palette-body">
        {model.tables.map((table) => (
          <button
            key={table.id}
            className={`palette-row${table.id === selectedTableId ? " selected" : ""}`}
            onClick={() => onSelectTable(table.id)}
            title={`${table.columns.length} colunas`}
          >
            <span className="palette-row-name">{table.name}</span>
            <span className="palette-row-count">{table.columns.length}</span>
          </button>
        ))}
        {model.tables.length === 0 && (
          <div className="muted">Sem tabelas.</div>
        )}
      </div>
    </aside>
  );
}
