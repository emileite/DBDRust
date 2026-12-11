import { Info } from "lucide-react";
import type { LoadedModel } from "../types/model";
import { summaryFromModel } from "../lib/modelOps";
import { useModelStore } from "../state/useModelStore";

export default function InfoPalette({ loaded }: { loaded: LoadedModel }) {
  const multiSelection = useModelStore((s) => s.multiSelection);
  const selectedTableId = useModelStore((s) => s.selectedTableId);
  const selectedRelationId = useModelStore((s) => s.selectedRelationId);
  const selectedNoteId = useModelStore((s) => s.selectedNoteId);
  const selectedImageId = useModelStore((s) => s.selectedImageId);
  const selectedRegionId = useModelStore((s) => s.selectedRegionId);
  const selectedDatatypeId = useModelStore((s) => s.selectedDatatypeId);
  const model = loaded.model;

  let info: { type: string; name: string; detail: string } | null = null;
  if (selectedTableId !== null) {
    const table = model.tables.find((t) => t.id === selectedTableId);
    if (table) {
      info = {
        type: "Table",
        name: table.name,
        detail: `${table.columns.length} columns · x ${Math.round(table.x)} y ${Math.round(table.y)}`,
      };
    }
  } else if (selectedRelationId !== null) {
    const relation = model.relations.find((r) => r.id === selectedRelationId);
    if (relation) {
      info = {
        type: "Relation",
        name: relation.name,
        detail: relation.fk_fields
          .map(([src, dest]) => `${src} → ${dest}`)
          .join(", "),
      };
    }
  } else if (selectedNoteId !== null) {
    const note = model.notes.find((n) => n.id === selectedNoteId);
    if (note) info = { type: "Note", name: note.name, detail: note.text };
  } else if (selectedRegionId !== null) {
    const region = model.regions.find((r) => r.id === selectedRegionId);
    if (region) {
      info = {
        type: "Region",
        name: region.name,
        detail: `${Math.round(region.width)}×${Math.round(region.height)}`,
      };
    }
  } else if (selectedImageId !== null) {
    const image = model.images.find((i) => i.id === selectedImageId);
    if (image) {
      info = {
        type: "Image",
        name: image.name,
        detail: `${image.img_format} · ${Math.round(image.width)}×${Math.round(image.height)}`,
      };
    }
  } else if (selectedDatatypeId !== null) {
    const datatype = model.datatypes.find((d) => d.id === selectedDatatypeId);
    if (datatype) {
      info = {
        type: "Datatype",
        name: datatype.type_name,
        detail: datatype.description,
      };
    }
  }

  const summary = summaryFromModel(model, loaded.summary);

  return (
    <aside className="model-palette info-palette">
      <div className="palette-header">
        <Info size={14} strokeWidth={1.75} />
        Navigator / Info
      </div>
      <div className="info-body">
        <div className="info-counts">
          {summary.tables} tables · {summary.columns} columns ·{" "}
          {summary.relations} relations · {summary.indices} indices
        </div>
        {multiSelection.length > 0 ? (
          <div className="info-selected">
            <strong>{multiSelection.length}</strong> objects selected
          </div>
        ) : info ? (
          <div className="info-selected">
            <strong>{info.type}:</strong> <code>{info.name}</code>
            <div className="muted">{info.detail}</div>
          </div>
        ) : (
          <div className="muted">No selection.</div>
        )}
      </div>
    </aside>
  );
}
