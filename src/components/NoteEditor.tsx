import { useModelStore } from "../state/useModelStore";
import { deleteNote, updateNote } from "../lib/modelOps";

function commitNote(
  noteId: number,
  patch: Parameters<typeof updateNote>[2],
) {
  const state = useModelStore.getState();
  if (state.loaded) {
    state.updateModel(updateNote(state.loaded.model, noteId, patch));
  }
}

export default function NoteEditor() {
  const loaded = useModelStore((s) => s.loaded);
  const selectedId = useModelStore((s) => s.selectedNoteId);
  const selectNote = useModelStore((s) => s.selectNote);

  if (!loaded) return null;
  const note = loaded.model.notes.find((n) => n.id === selectedId);
  if (!note) {
    return (
      <aside className="sidebar">
        <div className="sidebar-empty">Selecione uma nota no canvas.</div>
      </aside>
    );
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-section">
        <label className="field">
          Nota
          <input
            key={`note-name-${note.id}`}
            defaultValue={note.name}
            onBlur={(e) => commitNote(note.id, { name: e.target.value })}
          />
        </label>
        <label className="field">
          Texto
          <textarea
            key={`note-text-${note.id}`}
            rows={10}
            defaultValue={note.text}
            onBlur={(e) => commitNote(note.id, { text: e.target.value })}
          />
        </label>
        <div className="muted">x {Math.round(note.x)} · y {Math.round(note.y)}</div>
        <button
          className="danger"
          onClick={() => {
            const state = useModelStore.getState();
            if (state.loaded) {
              state.updateModel(deleteNote(state.loaded.model, note.id));
            }
            selectNote(null);
          }}
        >
          Excluir nota
        </button>
      </div>
    </aside>
  );
}
