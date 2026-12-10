import { useModelStore } from "../state/useModelStore";
import { deleteImage, updateImage } from "../lib/modelOps";
import { hexToDataUrl } from "../lib/images";

function commitImage(
  imageId: number,
  patch: Parameters<typeof updateImage>[2],
) {
  const state = useModelStore.getState();
  if (state.loaded) {
    state.updateModel(updateImage(state.loaded.model, imageId, patch));
  }
}

export default function ImageEditor() {
  const loaded = useModelStore((s) => s.loaded);
  const selectedId = useModelStore((s) => s.selectedImageId);
  const selectImage = useModelStore((s) => s.selectImage);

  if (!loaded) return null;
  const image = loaded.model.images.find((i) => i.id === selectedId);
  if (!image) {
    return (
      <aside className="sidebar">
        <div className="sidebar-empty">Selecione uma imagem no canvas.</div>
      </aside>
    );
  }

  const src = hexToDataUrl(image.img_format, image.img_data);

  return (
    <aside className="sidebar">
      <div className="sidebar-section">
        <label className="field">
          Imagem
          <input
            key={`img-name-${image.id}`}
            defaultValue={image.name}
            onBlur={(e) => commitImage(image.id, { name: e.target.value })}
          />
        </label>

        <div className="image-preview">
          {src ? <img src={src} alt={image.name} /> : <span>sem dados</span>}
        </div>

        <div className="image-size-row">
          <label className="field">
            Largura
            <input
              type="number"
              key={`img-w-${image.id}`}
              defaultValue={image.width}
              onBlur={(e) =>
                commitImage(image.id, { width: Number(e.target.value) })
              }
            />
          </label>
          <label className="field">
            Altura
            <input
              type="number"
              key={`img-h-${image.id}`}
              defaultValue={image.height}
              onBlur={(e) =>
                commitImage(image.id, { height: Number(e.target.value) })
              }
            />
          </label>
        </div>

        <div className="col-flags" style={{ marginBottom: 10 }}>
          <label>
            <input
              type="checkbox"
              checked={image.stretch}
              onChange={(e) =>
                commitImage(image.id, { stretch: e.target.checked })
              }
            />
            Esticar
          </label>
        </div>

        <div className="muted">
          x {Math.round(image.x)} · y {Math.round(image.y)} · {image.img_format}
        </div>
        <button
          className="danger"
          onClick={() => {
            const state = useModelStore.getState();
            if (state.loaded) {
              state.updateModel(deleteImage(state.loaded.model, image.id));
            }
            selectImage(null);
          }}
        >
          Excluir imagem
        </button>
      </div>
    </aside>
  );
}
