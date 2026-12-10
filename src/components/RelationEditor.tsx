import { useModelStore } from "../state/useModelStore";
import {
  MATCHING_OPTIONS,
  REF_ACTIONS,
  RELATION_KINDS,
  deleteRelation,
  updateRelation,
} from "../lib/modelOps";
function commitRelation(
  relationId: number,
  patch: Parameters<typeof updateRelation>[2],
) {
  const state = useModelStore.getState();
  if (state.loaded) {
    state.updateModel(updateRelation(state.loaded.model, relationId, patch));
  }
}

export default function RelationEditor() {
  const loaded = useModelStore((s) => s.loaded);
  const selectedId = useModelStore((s) => s.selectedRelationId);
  const selectRelation = useModelStore((s) => s.selectRelation);

  if (!loaded) return null;
  const relation = loaded.model.relations.find((r) => r.id === selectedId);
  if (!relation) {
    return (
      <aside className="sidebar">
        <div className="sidebar-empty">
          Select a relation (edge) on the canvas to edit.
        </div>
      </aside>
    );
  }

  const srcTable = loaded.model.tables.find((t) => t.id === relation.src_table);
  const destTable = loaded.model.tables.find((t) => t.id === relation.dest_table);
  const srcColumns = srcTable?.columns ?? [];
  const destColumns = destTable?.columns ?? [];

  function setPair(index: number, src: string, dest: string) {
    const pairs = relation!.fk_fields.map((pair, i) =>
      i === index ? ([src, dest] as [string, string]) : pair,
    );
    commitRelation(relation!.id, { fk_fields: pairs });
  }

  function removePair(index: number) {
    const pairs = relation!.fk_fields.filter((_, i) => i !== index);
    commitRelation(relation!.id, { fk_fields: pairs });
  }

  function addPair() {
    const src = srcColumns[0]?.name ?? "";
    const dest = destColumns[0]?.name ?? "";
    commitRelation(relation!.id, {
      fk_fields: [...relation!.fk_fields, [src, dest] as [string, string]],
    });
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-section">
        <label className="field">
          Relation
          <input
            key={`rel-name-${relation.id}`}
            defaultValue={relation.name}
            onBlur={(e) =>
              commitRelation(relation.id, { name: e.target.value })
            }
          />
        </label>

        <label className="field">
          Cardinality
          <select
            value={relation.kind}
            onChange={(e) =>
              commitRelation(relation.id, { kind: Number(e.target.value) })
            }
          >
            {RELATION_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          Matching
          <select
            value={relation.matching}
            onChange={(e) =>
              commitRelation(relation.id, { matching: Number(e.target.value) })
            }
          >
            {MATCHING_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>

        <div className="muted">
          Referenced: <code>{srcTable?.name ?? "?"}</code> → FK in{" "}
          <code>{destTable?.name ?? "?"}</code>
        </div>
      </div>

      <div className="sidebar-section">
        <div className="sidebar-header">
          <h4>FK columns</h4>
          <button onClick={addPair}>+ Field</button>
        </div>
        <div className="columns-editor">
          {relation.fk_fields.map(([src, dest], index) => (
            <div className="fk-pair" key={`${relation.id}-${index}`}>
              <select
                value={src}
                onChange={(e) => setPair(index, e.target.value, dest)}
              >
                {srcColumns.map((c) => (
                  <option key={c.id} value={c.name}>
                    {srcTable?.name}.{c.name}
                  </option>
                ))}
              </select>
              <span className="fk-arrow">→</span>
              <select
                value={dest}
                onChange={(e) => setPair(index, src, e.target.value)}
              >
                {destColumns.map((c) => (
                  <option key={c.id} value={c.name}>
                    {destTable?.name}.{c.name}
                  </option>
                ))}
              </select>
              <button
                className="tiny danger"
                title="Remove field"
                onClick={() => removePair(index)}
              >
                x
              </button>
            </div>
          ))}
          {relation.fk_fields.length === 0 && (
            <div className="muted">No fields mapped.</div>
          )}
        </div>
      </div>

      <div className="sidebar-section">
        <label className="field">
          ON DELETE
          <select
            value={relation.on_delete}
            onChange={(e) =>
              commitRelation(relation.id, {
                on_delete: Number(e.target.value),
              })
            }
          >
            {REF_ACTIONS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          ON UPDATE
          <select
            value={relation.on_update}
            onChange={(e) =>
              commitRelation(relation.id, {
                on_update: Number(e.target.value),
              })
            }
          >
            {REF_ACTIONS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <div className="col-flags" style={{ marginBottom: 10 }}>
          <label>
            <input
              type="checkbox"
              checked={relation.optional_start}
              onChange={(e) =>
                commitRelation(relation.id, {
                  optional_start: e.target.checked,
                })
              }
            />
            Optional start
          </label>
          <label>
            <input
              type="checkbox"
              checked={relation.optional_end}
              onChange={(e) =>
                commitRelation(relation.id, { optional_end: e.target.checked })
              }
            />
            Optional end
          </label>
        </div>
        <div className="col-flags" style={{ marginBottom: 10 }}>
          <label>
            <input
              type="checkbox"
              checked={relation.create_ref_def}
              onChange={(e) =>
                commitRelation(relation.id, {
                  create_ref_def: e.target.checked,
                })
              }
            />
            Emit FK in SQL
          </label>
          <label>
            <input
              type="checkbox"
              checked={relation.invisible}
              onChange={(e) =>
                commitRelation(relation.id, { invisible: e.target.checked })
              }
            />
            Invisible
          </label>
        </div>
        <label className="field">
          Comments
          <textarea
            key={`rel-comments-${relation.id}`}
            rows={3}
            defaultValue={relation.comments}
            onBlur={(e) =>
              commitRelation(relation.id, { comments: e.target.value })
            }
          />
        </label>
        <button
          className="danger"
          onClick={() => {
            const state = useModelStore.getState();
            if (state.loaded) {
              state.updateModel(
                deleteRelation(state.loaded.model, relation.id),
              );
            }
            selectRelation(null);
          }}
        >
          Delete relation
        </button>
      </div>
    </aside>
  );
}

