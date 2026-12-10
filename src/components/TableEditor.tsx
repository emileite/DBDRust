import { useModelStore } from "../state/useModelStore";
import {
  INDEX_KINDS,
  addColumn,
  addIndex,
  deleteColumn,
  deleteIndex,
  deleteTable,
  toggleIndexColumn,
  updateColumn,
  updateIndex,
  updateTable,
} from "../lib/modelOps";
import type { Datatype, Model, Table } from "../types/model";

function datatypeLabel(dt: Datatype): string {
  return dt.physical_type_name
    ? `${dt.type_name} → ${dt.physical_type_name}`
    : dt.type_name;
}

function commitModel(build: (model: Model) => Model) {
  const state = useModelStore.getState();
  if (state.loaded) {
    state.updateModel(build(state.loaded.model));
  }
}

export default function TableEditor() {
  const loaded = useModelStore((s) => s.loaded);
  const selectedId = useModelStore((s) => s.selectedTableId);
  const selectTable = useModelStore((s) => s.selectTable);

  if (!loaded) return null;

  const table: Table | undefined = loaded.model.tables.find(
    (t) => t.id === selectedId,
  );
  const datatypes = loaded.model.datatypes;
  const prefixes = loaded.model.table_prefixes ?? [];

  if (!table) {
    return (
      <aside className="sidebar">
        <div className="sidebar-empty">
          Select a table on the canvas to edit its columns.
        </div>
      </aside>
    );
  }

  function commitTable(patch: Parameters<typeof updateTable>[2]) {
    commitModel((m) => updateTable(m, table!.id, patch));
  }

  function commitColumn(colId: number, patch: Parameters<typeof updateColumn>[3]) {
    commitModel((m) => updateColumn(m, table!.id, colId, patch));
  }

  function commitIndex(
    indexId: number,
    patch: Parameters<typeof updateIndex>[3],
  ) {
    commitModel((m) => updateIndex(m, table!.id, indexId, patch));
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-section">
        <label className="field">
          Table
          <input
            key={`name-${table.id}`}
            defaultValue={table.name}
            onBlur={(e) => commitTable({ name: e.target.value })}
          />
        </label>
        <div className="muted">
          id {table.id} · x {Math.round(table.x)} · y {Math.round(table.y)}
        </div>

        <label className="field">
          Table Type (MySQL)
          <select
            value={table.table_type}
            onChange={(e) =>
              commitTable({ table_type: Number(e.target.value) })
            }
          >
            <option value={0}>MyISAM (default)</option>
            <option value={1}>InnoDB</option>
            <option value={2}>MEMORY</option>
            <option value={5}>MERGE</option>
          </select>
        </label>

        <label className="field">
          Table Prefix (MySQL)
          <select
            value={table.table_prefix}
            onChange={(e) =>
              commitTable({ table_prefix: Number(e.target.value) })
            }
          >
            <option value={0}>Default (no prefix)</option>
            {prefixes.map((name, index) =>
              index > 0 ? (
                <option key={index} value={index}>
                  {name}
                </option>
              ) : null,
            )}
          </select>
        </label>

        <div className="col-flags" style={{ marginBottom: 10 }}>
          <label>
            <input
              type="checkbox"
              checked={table.nm_table}
              onChange={(e) => commitTable({ nm_table: e.target.checked })}
            />
            is n:m Table
          </label>
        </div>

        <label className="field">
          Table Options (MySQL)
          <textarea
            key={`to-${table.id}`}
            rows={4}
            defaultValue={table.table_options}
            placeholder="Key=Value (one per line)"
            onBlur={(e) => commitTable({ table_options: e.target.value })}
          />
        </label>

        <label className="field">
          Standard Inserts
          <textarea
            key={`si-${table.id}`}
            rows={5}
            defaultValue={table.standard_inserts}
            placeholder="INSERT INTO ...;"
            onBlur={(e) => commitTable({ standard_inserts: e.target.value })}
          />
        </label>

        <button
          className="danger"
          onClick={() => {
            commitModel((m) => deleteTable(m, table.id));
            selectTable(null);
          }}
        >
          Delete table
        </button>
      </div>

      <div className="sidebar-section">
        <div className="sidebar-header">
          <h4>Columns</h4>
          <button onClick={() => commitModel((m) => addColumn(m, table.id))}>
            + Column
          </button>
        </div>

        <div className="columns-editor">
          {table.columns.map((column) => (
            <div className="column-editor" key={column.id}>
              <input
                className="col-input"
                key={`name-${column.id}`}
                defaultValue={column.name}
                onBlur={(e) => commitColumn(column.id, { name: e.target.value })}
              />
              <select
                value={column.id_datatype}
                onChange={(e) =>
                  commitColumn(column.id, {
                    id_datatype: Number(e.target.value),
                  })
                }
              >
                {datatypes.map((dt) => (
                  <option key={dt.id} value={dt.id}>
                    {datatypeLabel(dt)}
                  </option>
                ))}
              </select>
              <input
                className="col-input"
                key={`params-${column.id}`}
                placeholder="params"
                defaultValue={column.datatype_params}
                onBlur={(e) =>
                  commitColumn(column.id, { datatype_params: e.target.value })
                }
              />
              <div className="col-flags">
                <label>
                  <input
                    type="checkbox"
                    checked={column.primary_key}
                    onChange={(e) =>
                      commitColumn(column.id, { primary_key: e.target.checked })
                    }
                  />
                  PK
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={column.not_null}
                    onChange={(e) =>
                      commitColumn(column.id, { not_null: e.target.checked })
                    }
                  />
                  NN
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={column.auto_inc}
                    onChange={(e) =>
                      commitColumn(column.id, { auto_inc: e.target.checked })
                    }
                  />
                  AI
                </label>
                <button
                  className="tiny danger"
                  title="Remove column"
                  onClick={() =>
                    commitModel((m) => deleteColumn(m, table.id, column.id))
                  }
                >
                  x
                </button>
              </div>
              <input
                className="col-input"
                key={`def-${column.id}`}
                placeholder="default"
                defaultValue={column.default_value}
                onBlur={(e) =>
                  commitColumn(column.id, { default_value: e.target.value })
                }
              />
              <input
                className="col-input"
                key={`comment-${column.id}`}
                placeholder="comment"
                defaultValue={column.comments}
                onBlur={(e) =>
                  commitColumn(column.id, { comments: e.target.value })
                }
              />
            </div>
          ))}
          {table.columns.length === 0 && (
            <div className="muted">No columns.</div>
          )}
        </div>
      </div>

      <div className="sidebar-section">
        <div className="sidebar-header">
          <h4>Indices</h4>
          <button onClick={() => commitModel((m) => addIndex(m, table.id))}>
            + Index
          </button>
        </div>
        <div className="columns-editor">
          {table.indices
            .filter((index) => index.kind !== 0)
            .map((index) => (
              <div className="column-editor" key={index.id}>
                <input
                  className="col-input"
                  key={`idx-name-${index.id}`}
                  defaultValue={index.name}
                  onBlur={(e) =>
                    commitIndex(index.id, { name: e.target.value })
                  }
                />
                <select
                  value={index.kind}
                  onChange={(e) =>
                    commitIndex(index.id, { kind: Number(e.target.value) })
                  }
                >
                  {INDEX_KINDS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
                <div className="index-cols">
                  {table.columns.map((column) => (
                    <label key={column.id}>
                      <input
                        type="checkbox"
                        checked={index.columns.some(
                          (ic) => ic.id_column === column.id,
                        )}
                        onChange={(e) =>
                          commitModel((m) =>
                            toggleIndexColumn(
                              m,
                              table.id,
                              index.id,
                              column.id,
                              e.target.checked,
                            ),
                          )
                        }
                      />
                      {column.name}
                    </label>
                  ))}
                </div>
                <button
                  className="tiny danger"
                  title="Remove index"
                  onClick={() =>
                    commitModel((m) => deleteIndex(m, table.id, index.id))
                  }
                >
                  x
                </button>
              </div>
            ))}
          {table.indices.every((index) => index.kind === 0) && (
            <div className="muted">
              No extra indices (PRIMARY comes from PK columns).
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
