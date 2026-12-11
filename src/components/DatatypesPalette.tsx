import { Type } from "lucide-react";
import type { Model } from "../types/model";
import { addDatatype } from "../lib/modelOps";
import { useModelStore } from "../state/useModelStore";

interface Props {
  model: Model;
  selectedDatatypeId: number | null;
}

export default function DatatypesPalette({ model, selectedDatatypeId }: Props) {
  function handleAdd() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    const next = addDatatype(state.loaded.model);
    state.updateModel(next);
    state.selectDatatype(next.datatypes[next.datatypes.length - 1].id);
  }

  return (
    <aside className="model-palette datatypes-palette">
      <div className="palette-header">
        <Type size={14} strokeWidth={1.75} />
        Datatypes
        <button
          className="palette-add"
          onClick={handleAdd}
          title="Add datatype"
        >
          +
        </button>
      </div>
      <div className="palette-body">
        {model.datatypes.map((datatype) => (
          <button
            key={datatype.id}
            className={`palette-row${
              datatype.id === selectedDatatypeId ? " selected" : ""
            }`}
            onClick={() =>
              useModelStore.getState().selectDatatype(datatype.id)
            }
            title={datatype.description}
          >
            <span className="palette-row-name">{datatype.type_name}</span>
            <span className="palette-row-count">
              {datatype.params.length > 0 ? `(${datatype.params.join(", ")})` : ""}
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}
