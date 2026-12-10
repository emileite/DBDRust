import type { Node, NodeProps } from "@xyflow/react";
import type { Note } from "../types/model";

export type NoteFlowNode = Node<{ note: Note }, "note">;

export default function NoteNode({ data, selected }: NodeProps) {
  const { note } = data as unknown as { note: Note };
  return (
    <div className={`note-node${selected ? " selected" : ""}`}>
      <div className="note-node-header">{note.name}</div>
      <div className="note-node-text">{note.text || " "}</div>
    </div>
  );
}
