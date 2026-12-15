import {
  Image as ImageIcon,
  Maximize,
  MousePointer2,
  SquareDashed,
  StickyNote,
  Table2,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ActiveTool } from "../state/useModelStore";

interface Props {
  canDelete: boolean;
  activeTool: ActiveTool;
  onPointer: () => void;
  onNewTable: () => void;
  onNewRegion: () => void;
  onNewNote: () => void;
  onNewImage: () => void;
  onDelete: () => void;
  activeRelationKind: number;
  onSelectRelationKind: (kind: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
}

export default function ToolsPalette({
  canDelete,
  activeTool,
  onPointer,
  onNewTable,
  onNewRegion,
  onNewNote,
  onNewImage,
  onDelete,
  activeRelationKind,
  onSelectRelationKind,
  onZoomIn,
  onZoomOut,
  onFitView,
}: Props) {
  return (
    <aside className="tools-palette" aria-label="Barra de ferramentas">
      <button
        className={`tool-btn${activeTool === "pointer" ? " active" : ""}`}
        onClick={onPointer}
        title="Select / move (pointer)"
        aria-label="Select"
      >
        <MousePointer2 size={18} strokeWidth={1.75} />
      </button>
      <button
        className={`tool-btn${activeTool === "new-table" ? " active" : ""}`}
        onClick={onNewTable}
        title="New table (then click on the diagram)"
        aria-label="New table"
      >
        <Table2 size={18} strokeWidth={1.75} />
      </button>
      <button
        className={`tool-btn${activeTool === "relation" && activeRelationKind === 0 ? " active" : ""}`}
        onClick={() => onSelectRelationKind(0)}
        title="New 1:1 relation (click source table, then destination table)"
        aria-label="1:1 relation"
      >
        1:1
      </button>
      <button
        className={`tool-btn${activeTool === "relation" && activeRelationKind === 2 ? " active" : ""}`}
        onClick={() => onSelectRelationKind(2)}
        title="New 1:n relation (click source table, then destination table)"
        aria-label="1:n relation"
      >
        1:N
      </button>
      <button
        className={`tool-btn${activeTool === "relation" && activeRelationKind === 3 ? " active" : ""}`}
        onClick={() => onSelectRelationKind(3)}
        title="New n:m relation (click source table, then destination table)"
        aria-label="n:m relation"
      >
        N:M
      </button>

      <div className="tool-sep" />

      <button
        className={`tool-btn${activeTool === "new-region" ? " active" : ""}`}
        onClick={onNewRegion}
        title="New region (then click on the diagram)"
        aria-label="New region"
      >
        <SquareDashed size={18} strokeWidth={1.75} />
      </button>
      <button
        className={`tool-btn${activeTool === "new-note" ? " active" : ""}`}
        onClick={onNewNote}
        title="New note (then click on the diagram)"
        aria-label="New note"
      >
        <StickyNote size={18} strokeWidth={1.75} />
      </button>
      <button
        className={`tool-btn${activeTool === "new-image" ? " active" : ""}`}
        onClick={onNewImage}
        title="Add image from file (then click on the diagram)"
        aria-label="Add image"
      >
        <ImageIcon size={18} strokeWidth={1.75} />
      </button>

      <div className="tool-sep" />

      <button
        className="tool-btn danger"
        disabled={!canDelete}
        onClick={onDelete}
        title="Delete selected (Delete)"
        aria-label="Delete"
      >
        <Trash2 size={18} strokeWidth={1.75} />
      </button>

      <div className="tool-sep" />

      <button
        className="tool-btn"
        onClick={onZoomIn}
        title="Zoom in"
        aria-label="Zoom in"
      >
        <ZoomIn size={18} strokeWidth={1.75} />
      </button>
      <button
        className="tool-btn"
        onClick={onZoomOut}
        title="Zoom out"
        aria-label="Zoom out"
      >
        <ZoomOut size={18} strokeWidth={1.75} />
      </button>
      <button
        className="tool-btn"
        onClick={onFitView}
        title="Fit model to view"
        aria-label="Fit to view"
      >
        <Maximize size={18} strokeWidth={1.75} />
      </button>
    </aside>
  );
}
