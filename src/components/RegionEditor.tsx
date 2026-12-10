import { useModelStore } from "../state/useModelStore";
import {
  REGION_COLORS,
  deleteRegion,
  regionColor,
  updateRegion,
} from "../lib/modelOps";

function commitRegion(
  regionId: number,
  patch: Parameters<typeof updateRegion>[2],
) {
  const state = useModelStore.getState();
  if (state.loaded) {
    state.updateModel(updateRegion(state.loaded.model, regionId, patch));
  }
}

export default function RegionEditor() {
  const loaded = useModelStore((s) => s.loaded);
  const selectedId = useModelStore((s) => s.selectedRegionId);
  const selectRegion = useModelStore((s) => s.selectRegion);

  if (!loaded) return null;
  const region = loaded.model.regions.find((r) => r.id === selectedId);
  if (!region) {
    return (
      <aside className="sidebar">
        <div className="sidebar-empty">Selecione uma região no canvas.</div>
      </aside>
    );
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-section">
        <label className="field">
          Região
          <input
            key={`region-name-${region.id}`}
            defaultValue={region.name}
            onBlur={(e) => commitRegion(region.id, { name: e.target.value })}
          />
        </label>

        <label className="field">
          Cor
          <select
            value={region.color}
            onChange={(e) =>
              commitRegion(region.id, { color: Number(e.target.value) })
            }
          >
            {REGION_COLORS.map((_, i) => (
              <option key={i} value={i + 1}>
                Cor {i + 1}
              </option>
            ))}
          </select>
        </label>

        <div className="image-size-row">
          <label className="field">
            Largura
            <input
              type="number"
              key={`region-w-${region.id}`}
              defaultValue={region.width}
              onBlur={(e) =>
                commitRegion(region.id, { width: Number(e.target.value) })
              }
            />
          </label>
          <label className="field">
            Altura
            <input
              type="number"
              key={`region-h-${region.id}`}
              defaultValue={region.height}
              onBlur={(e) =>
                commitRegion(region.id, { height: Number(e.target.value) })
              }
            />
          </label>
        </div>

        <div className="region-color-preview" style={{ background: regionColor(region.color) }} />

        <label className="field">
          Table Type
          <select
            value={region.table_type}
            onChange={(e) =>
              commitRegion(region.id, { table_type: Number(e.target.value) })
            }
          >
            <option value={0}>MyISAM</option>
            <option value={1}>InnoDB</option>
            <option value={2}>MEMORY</option>
            <option value={5}>MERGE</option>
          </select>
        </label>
        <div className="col-flags" style={{ marginBottom: 10 }}>
          <label>
            <input
              type="checkbox"
              checked={region.overwrite_table_type}
              onChange={(e) =>
                commitRegion(region.id, {
                  overwrite_table_type: e.target.checked,
                })
              }
            />
            Aplicar Table Type às tabelas da região
          </label>
        </div>

        <label className="field">
          Comentários
          <textarea
            key={`region-comments-${region.id}`}
            rows={3}
            defaultValue={region.comments}
            onBlur={(e) =>
              commitRegion(region.id, { comments: e.target.value })
            }
          />
        </label>

        <div className="muted">
          x {Math.round(region.x)} · y {Math.round(region.y)}
        </div>
        <button
          className="danger"
          onClick={() => {
            const state = useModelStore.getState();
            if (state.loaded) {
              state.updateModel(deleteRegion(state.loaded.model, region.id));
            }
            selectRegion(null);
          }}
        >
          Excluir região
        </button>
      </div>
    </aside>
  );
}
