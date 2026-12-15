import { useRef, useState } from "react";
import DatatypeAutocomplete from "./DatatypeAutocomplete";
import { useModelStore } from "../state/useModelStore";
import {
  INDEX_KINDS,
  addColumn,
  addIndex,
  deleteColumn,
  deleteIndex,
  deleteTable,
  nextId,
  toggleIndexColumn,
  updateColumn,
  updateIndex,
  updateTable,
} from "../lib/modelOps";

type Tab = "columns" | "indices" | "options";

function commitModel(build: (model: import("../types/model").Model) => import("../types/model").Model) {
  const state = useModelStore.getState();
  if (state.loaded) {
    state.updateModel(build(state.loaded.model));
  }
}

export default function TableEditor({
  tableId,
  onClose,
}: {
  tableId: number;
  onClose: () => void;
}) {
  const loaded = useModelStore((s) => s.loaded);
  const [tab, setTab] = useState<Tab>("columns");
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const nameRefs = useRef(new Map<number, HTMLInputElement>());
  const modalRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null>(null);

  const handleHeaderPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if ((event.target as HTMLElement).closest("button")) return;
    const modal = modalRef.current;
    if (!modal) return;
    const rect = modal.getBoundingClientRect();
    const baseLeft = rect.left - offset.x;
    const baseTop = rect.top - offset.y;
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      offsetX: offset.x,
      offsetY: offset.y,
      minX: -baseLeft,
      maxX: window.innerWidth - rect.width - baseLeft,
      minY: -baseTop,
      maxY: window.innerHeight - rect.height - baseTop,
    };
    const handleMove = (moveEvent: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const minX = drag.minX;
      const maxX = Math.max(drag.minX, drag.maxX);
      const minY = drag.minY;
      const maxY = Math.max(drag.minY, drag.maxY);
      const x = Math.min(
        Math.max(drag.offsetX + moveEvent.clientX - drag.startX, minX),
        maxX,
      );
      const y = Math.min(
        Math.max(drag.offsetY + moveEvent.clientY - drag.startY, minY),
        maxY,
      );
      setOffset({ x, y });
    };
    const handleUp = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    event.preventDefault();
  };

  if (!loaded) return null;
  const table = loaded.model.tables.find((t) => t.id === tableId);
  if (!table) return null;

  const datatypes = loaded.model.datatypes;
  const prefixes = loaded.model.table_prefixes ?? [];

  function commitTable(patch: Parameters<typeof updateTable>[2]) {
    commitModel((m) => updateTable(m, tableId, patch));
  }

  function commitColumn(
    columnId: number,
    patch: Parameters<typeof updateColumn>[3],
  ) {
    commitModel((m) => updateColumn(m, tableId, columnId, patch));
  }

  function commitIndex(
    indexId: number,
    patch: Parameters<typeof updateIndex>[3],
  ) {
    commitModel((m) => updateIndex(m, tableId, indexId, patch));
  }

  const focusColumn = (columnId: number, select = false) => {
    setTimeout(() => {
      const input = nameRefs.current.get(columnId);
      if (!input) return;
      input.focus();
      if (select) input.select();
    }, 0);
  };

  const focusFirstColumn = () => {
    const first = table.columns[0];
    if (first) focusColumn(first.id);
  };

  const addColumnAndFocus = () => {
    const current = useModelStore.getState().loaded?.model;
    if (!current) return;
    const newId = nextId(current);
    commitModel((m) => addColumn(m, tableId));
    setTab("columns");
    focusColumn(newId, true);
  };

  const handleNameKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      setTab("columns");
      focusFirstColumn();
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  const handleColumnNameKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const row = event.currentTarget.closest(".te-grid-row");
      row?.querySelector<HTMLInputElement>(".datatype-input")?.focus();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = table.columns[index + 1];
      if (next) focusColumn(next.id);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const previous = table.columns[index - 1];
      if (previous) focusColumn(previous.id);
    } else if (event.key === "PageDown") {
      event.preventDefault();
      addColumnAndFocus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "Tab" && !event.shiftKey) {
      // Let Tab move to the datatype select naturally.
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        ref={modalRef}
        className="modal table-editor-modal"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
      >
        <div
          className="modal-header draggable"
          onPointerDown={handleHeaderPointerDown}
        >
          <span>Table Editor</span>
          <button onPointerDown={(e) => e.stopPropagation()} onClick={onClose}>
            Close
          </button>
        </div>

        <div className="table-editor-name-row">
          <label className="field">
            Table name
            <input
              autoFocus
              key={`te-name-${table.id}`}
              defaultValue={table.name}
              onBlur={(e) => commitTable({ name: e.target.value })}
              onKeyDown={handleNameKeyDown}
            />
          </label>
          <span className="muted">
            {table.columns.length} column(s) · Enter → first column · PgDn → new
            column · Esc → close
          </span>
        </div>

        <div className="table-editor-tabs">
          <button
            className={tab === "columns" ? "active" : ""}
            onClick={() => setTab("columns")}
          >
            Columns
          </button>
          <button
            className={tab === "indices" ? "active" : ""}
            onClick={() => setTab("indices")}
          >
            Indices
          </button>
          <button
            className={tab === "options" ? "active" : ""}
            onClick={() => setTab("options")}
          >
            Options
          </button>
        </div>

        <div className="table-editor-body">
          {tab === "columns" && (
            <div>
              <div className="te-grid-header">
                <span>Name</span>
                <span>Type</span>
                <span>PK</span>
                <span>NN</span>
                <span>AI</span>
                <span>Default</span>
                <span>Comment</span>
                <span />
              </div>
              {table.columns.map((column, index) => (
                <div className="te-grid-row" key={column.id}>
                  <input
                    ref={(el) => {
                      if (el) nameRefs.current.set(column.id, el);
                      else nameRefs.current.delete(column.id);
                    }}
                    key={`name-${column.id}`}
                    defaultValue={column.name}
                    onBlur={(e) =>
                      commitColumn(column.id, { name: e.target.value })
                    }
                    onKeyDown={(e) =>
                      handleColumnNameKeyDown(e, index)
                    }
                  />
                  <DatatypeAutocomplete
                    column={column}
                    datatypes={datatypes}
                    onCommit={(patch) => commitColumn(column.id, patch)}
                    onEnterNext={() => {
                      const next = table.columns[index + 1];
                      if (next) focusColumn(next.id);
                      else addColumnAndFocus();
                    }}
                  />
                  <input
                    type="checkbox"
                    checked={column.primary_key}
                    onChange={(e) =>
                      commitColumn(column.id, {
                        primary_key: e.target.checked,
                      })
                    }
                  />
                  <input
                    type="checkbox"
                    checked={column.not_null}
                    onChange={(e) =>
                      commitColumn(column.id, { not_null: e.target.checked })
                    }
                  />
                  <input
                    type="checkbox"
                    checked={column.auto_inc}
                    onChange={(e) =>
                      commitColumn(column.id, { auto_inc: e.target.checked })
                    }
                  />
                  <input
                    key={`default-${column.id}`}
                    placeholder="default"
                    defaultValue={column.default_value}
                    onBlur={(e) =>
                      commitColumn(column.id, {
                        default_value: e.target.value,
                      })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const next = table.columns[index + 1];
                        if (next) focusColumn(next.id);
                      }
                    }}
                  />
                  <input
                    key={`comment-${column.id}`}
                    placeholder="comment"
                    defaultValue={column.comments}
                    onBlur={(e) =>
                      commitColumn(column.id, { comments: e.target.value })
                    }
                  />
                  <button
                    className="tiny danger"
                    title="Remove column"
                    onClick={() =>
                      commitModel((m) =>
                        deleteColumn(m, tableId, column.id),
                      )
                    }
                  >
                    x
                  </button>
                </div>
              ))}
              <button className="te-add" onClick={addColumnAndFocus}>
                + Column
              </button>
            </div>
          )}

          {tab === "indices" && (
            <div>
              <div className="sidebar-header">
                <h4>Indices</h4>
                <button onClick={() => commitModel((m) => addIndex(m, tableId))}>
                  + Index
                </button>
              </div>
              {table.indices
                .filter((index) => index.kind !== 0)
                .map((index) => (
                  <div className="column-editor" key={index.id}>
                    <input
                      key={`idx-name-${index.id}`}
                      defaultValue={index.name}
                      onBlur={(e) =>
                        commitIndex(index.id, { name: e.target.value })
                      }
                    />
                    <select
                      value={index.kind}
                      onChange={(e) =>
                        commitIndex(index.id, {
                          kind: Number(e.target.value),
                        })
                      }
                    >
                      {INDEX_KINDS.map((kind) => (
                        <option key={kind.value} value={kind.value}>
                          {kind.label}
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
                                  tableId,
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
                        commitModel((m) =>
                          deleteIndex(m, tableId, index.id),
                        )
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
          )}

          {tab === "options" && (
            <div className="table-editor-options">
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
                    onChange={(e) =>
                      commitTable({ nm_table: e.target.checked })
                    }
                  />
                  is n:m Table
                </label>
              </div>

              <label className="field">
                Comments
                <textarea
                  key={`te-comments-${table.id}`}
                  rows={3}
                  defaultValue={table.comments}
                  onBlur={(e) => commitTable({ comments: e.target.value })}
                />
              </label>

              <label className="field">
                Standard Inserts
                <textarea
                  key={`te-inserts-${table.id}`}
                  rows={5}
                  defaultValue={table.standard_inserts}
                  onBlur={(e) =>
                    commitTable({ standard_inserts: e.target.value })
                  }
                />
              </label>

              <label className="field">
                Table Options (MySQL)
                <textarea
                  key={`te-options-${table.id}`}
                  rows={4}
                  defaultValue={table.table_options}
                  onBlur={(e) =>
                    commitTable({ table_options: e.target.value })
                  }
                />
              </label>

              <button
                className="danger"
                onClick={() => {
                  commitModel((m) => deleteTable(m, tableId));
                  onClose();
                }}
              >
                Delete table
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
