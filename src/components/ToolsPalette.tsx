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
  onDelete: () => void;
}

export default function ToolsPalette({
  canDelete,
  onNewTable,
  onNewRegion,
  onNewNote,
  onDelete,
}: Props) {
  return (
    <aside className="tools-palette" aria-label="Barra de ferramentas">
      <button
        className="tool-btn active"
        title="Selecionar / mover (pointer)"
        aria-label="Selecionar"
      >
        <MousePointer2 size={18} strokeWidth={1.75} />
      </button>
      <button
        className="tool-btn"
        onClick={onNewTable}
        title="Nova tabela"
        aria-label="Nova tabela"
      >
        <Table2 size={18} strokeWidth={1.75} />
      </button>
      <button
        className="tool-btn"
        disabled
        title="Relação: arraste da borda direita de uma tabela até outra"
        aria-label="Relação"
      >
        <GitBranch size={18} strokeWidth={1.75} />
      </button>

      <div className="tool-sep" />

      <button
        className="tool-btn"
        onClick={onNewRegion}
        title="Nova região"
        aria-label="Nova região"
      >
        <SquareDashed size={18} strokeWidth={1.75} />
      </button>
      <button
        className="tool-btn"
        onClick={onNewNote}
        title="Nova nota"
        aria-label="Nova nota"
      >
        <StickyNote size={18} strokeWidth={1.75} />
      </button>
      <button
        className="tool-btn"
        disabled
        title="Imagem (não implementado)"
        aria-label="Imagem"
      >
        <ImageIcon size={18} strokeWidth={1.75} />
      </button>

      <div className="tool-sep" />

      <button
        className="tool-btn danger"
        disabled={!canDelete}
        onClick={onDelete}
        title="Excluir selecionado (Delete)"
        aria-label="Excluir"
      >
        <Trash2 size={18} strokeWidth={1.75} />
      </button>
    </aside>
  );
}
