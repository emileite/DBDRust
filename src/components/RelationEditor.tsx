import { useModelStore } from "../state/useModelStore";
import {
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
          Selecione uma relação (aresta) no canvas para editar.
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
          Relação
          <input
            key={`rel-name-${relation.id}`}
            defaultValue={relation.name}
            onBlur={(e) =>
              commitRelation(relation.id, { name: e.target.value })
            }
          />
        </label>

        <label className="field">
          Cardinalidade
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

        <div className="muted">
          Referenciada: <code>{srcTable?.name ?? "?"}</code> → FK em{" "}
          <code>{destTable?.name ?? "?"}</code>
        </div>
      </div>

      <div className="sidebar-section">
        <div className="sidebar-header">
          <h4>Campos da FK</h4>
          <button onClick={addPair}>+ Campo</button>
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
                title="Remover campo"
                onClick={() => removePair(index)}
              >
                x
              </button>
            </div>
          ))}
          {relation.fk_fields.length === 0 && (
            <div className="muted">Nenhum campo mapeado.</div>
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
              checked={relation.create_ref_def}
              onChange={(e) =>
                commitRelation(relation.id, {
                  create_ref_def: e.target.checked,
                })
              }
            />
            Gerar FK no SQL
          </label>
          <label>
            <input
              type="checkbox"
              checked={relation.invisible}
              onChange={(e) =>
                commitRelation(relation.id, { invisible: e.target.checked })
              }
            />
            Invisível
          </label>
        </div>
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
          Excluir relação
        </button>
      </div>
    </aside>
  );
}

