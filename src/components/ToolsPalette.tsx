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

interface Props {
  canDelete: boolean;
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
        className="tool-btn active"
        title="Select / move (pointer)"
        aria-label="Select"
      >
        <MousePointer2 size={18} strokeWidth={1.75} />
      </button>
      <button
        className="tool-btn"
        onClick={onNewTable}
        title="New table"
        aria-label="New table"
      >
        <Table2 size={18} strokeWidth={1.75} />
      </button>
      <button
        className={`tool-btn${activeRelationKind === 0 ? " active" : ""}`}
        onClick={() => onSelectRelationKind(0)}
        title="New 1:1 relation (then drag between tables)"
        aria-label="1:1 relation"
      >
        1:1
      </button>
      <button
        className={`tool-btn${activeRelationKind === 1 ? " active" : ""}`}
        onClick={() => onSelectRelationKind(1)}
        title="New 1:n relation (then drag between tables)"
        aria-label="1:n relation"
      >
        1:N
      </button>
      <button
        className={`tool-btn${activeRelationKind === 3 ? " active" : ""}`}
        onClick={() => onSelectRelationKind(3)}
        title="New n:m relation (then drag between tables)"
        aria-label="n:m relation"
      >
        N:M
      </button>

      <div className="tool-sep" />

      <button
        className="tool-btn"
        onClick={onNewRegion}
        title="New region"
        aria-label="New region"
      >
        <SquareDashed size={18} strokeWidth={1.75} />
      </button>
      <button
        className="tool-btn"
        onClick={onNewNote}
        title="New note"
        aria-label="New note"
      >
        <StickyNote size={18} strokeWidth={1.75} />
      </button>
      <button
        className="tool-btn"
        onClick={onNewImage}
        title="Add image from file"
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
