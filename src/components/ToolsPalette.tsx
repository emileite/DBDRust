import {
  GitBranch,
  Image as ImageIcon,
  MousePointer2,
  SquareDashed,
  StickyNote,
  Table2,
  Trash2,
} from "lucide-react";

interface Props {
  canDelete: boolean;
  onNewTable: () => void;
  onNewRegion: () => void;
  onNewNote: () => void;
  onNewImage: () => void;
  onDelete: () => void;
}

export default function ToolsPalette({
  canDelete,
  onNewTable,
  onNewRegion,
  onNewNote,
  onNewImage,
  onDelete,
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
        className="tool-btn"
        disabled
        title="Relation: drag from a table's right edge onto another"
        aria-label="Relation"
      >
        <GitBranch size={18} strokeWidth={1.75} />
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
    </aside>
  );
}
