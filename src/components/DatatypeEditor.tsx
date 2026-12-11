import { useModelStore } from "../state/useModelStore";
import { datatypeUsage, deleteDatatype, updateDatatype } from "../lib/modelOps";
import type { Datatype } from "../types/model";

function commitDatatype(
  datatypeId: number,
  patch: Parameters<typeof updateDatatype>[2],
) {
  const state = useModelStore.getState();
  if (state.loaded) {
    state.updateModel(
      updateDatatype(state.loaded.model, datatypeId, patch),
    );
  }
}

function parseOptions(raw: string): Partial<Datatype> {
  const optionNames: string[] = [];
  const optionDefaults: boolean[] = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [name, value] = trimmed.split("=");
    const optionName = name?.trim();
    if (!optionName) continue;
    optionNames.push(optionName);
    const flag = (value ?? "0").trim().toLowerCase();
    optionDefaults.push(flag === "1" || flag === "true");
  }
  return {
    option_names: optionNames,
    option_defaults: optionDefaults,
    option_count: optionNames.length,
  };
}

export default function DatatypeEditor() {
  const loaded = useModelStore((s) => s.loaded);
  const selectedId = useModelStore((s) => s.selectedDatatypeId);
  const selectDatatype = useModelStore((s) => s.selectDatatype);

  if (!loaded) return null;
  const datatype = loaded.model.datatypes.find((d) => d.id === selectedId);
  if (!datatype) {
    return (
      <aside className="sidebar">
        <div className="sidebar-empty">
          Select a datatype in the Datatypes palette.
        </div>
      </aside>
    );
  }

  const usage = datatypeUsage(loaded.model, datatype.id);
  const paramsText = datatype.params.join("\n");
  const optionsText = datatype.option_names
    .map((name, index) => `${name}=${datatype.option_defaults[index] ? 1 : 0}`)
    .join("\n");

  return (
    <aside className="sidebar">
      <div className="sidebar-section">
        <label className="field">
          Type Name
          <input
            key={`dt-name-${datatype.id}`}
            defaultValue={datatype.type_name}
            onBlur={(e) =>
              commitDatatype(datatype.id, { type_name: e.target.value })
            }
          />
        </label>
        <label className="field">
          Physical Type
          <input
            key={`dt-physical-${datatype.id}`}
            defaultValue={datatype.physical_type_name}
            onBlur={(e) =>
              commitDatatype(datatype.id, {
                physical_type_name: e.target.value,
              })
            }
          />
        </label>
        <label className="field">
          Description
          <input
            key={`dt-desc-${datatype.id}`}
            defaultValue={datatype.description}
            onBlur={(e) =>
              commitDatatype(datatype.id, { description: e.target.value })
            }
          />
        </label>
        <label className="field">
          Parameters (one per line)
          <textarea
            key={`dt-params-${datatype.id}`}
            rows={3}
            defaultValue={paramsText}
            onBlur={(e) => {
              const params = e.target.value
                .split("\n")
                .map((p) => p.trim())
                .filter(Boolean);
              commitDatatype(datatype.id, {
                params,
                param_count: params.length,
              });
            }}
          />
        </label>
        <label className="field">
          Options (Name=0/1)
          <textarea
            key={`dt-options-${datatype.id}`}
            rows={3}
            defaultValue={optionsText}
            onBlur={(e) =>
              commitDatatype(datatype.id, parseOptions(e.target.value))
            }
          />
        </label>
        <div className="col-flags" style={{ marginBottom: 10 }}>
          <label>
            <input
              type="checkbox"
              checked={datatype.param_required}
              onChange={(e) =>
                commitDatatype(datatype.id, {
                  param_required: e.target.checked,
                })
              }
            />
            Parameter required
          </label>
        </div>
        <div className="muted">Used by {usage} column(s)</div>
        <button
          className="danger"
          disabled={usage > 0}
          title={
            usage > 0 ? "Datatype is used by columns" : "Delete datatype"
          }
          onClick={() => {
            const state = useModelStore.getState();
            if (state.loaded) {
              state.updateModel(
                deleteDatatype(state.loaded.model, datatype.id),
              );
            }
            selectDatatype(null);
          }}
        >
          Delete datatype
        </button>
      </div>
    </aside>
  );
}
