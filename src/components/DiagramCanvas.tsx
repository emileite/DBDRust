import { useEffect, useMemo } from "react";
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeTypes,
  type OnNodeDrag,
} from "@xyflow/react";
import { useModelStore } from "../state/useModelStore";
import {
  createRelation,
  setImagePosition,
  setNotePosition,
  setRegionPosition,
  setTablePosition,
} from "../lib/modelOps";
import TableNode from "./TableNode";
import NoteNode from "./NoteNode";
import ImageNode from "./ImageNode";
import RegionNode from "./RegionNode";

const nodeTypes: NodeTypes = {
  table: TableNode,
  note: NoteNode,
  image: ImageNode,
  region: RegionNode,
};

function cardinality(kind: number): string {
  switch (kind) {
    case 3:
      return "N:M";
    case 0:
    case 4:
    case 5:
      return "1:1";
    default:
      return "1:N";
  }
}

function idFrom(nodeId: string, prefix: string): number {
  return Number(nodeId.startsWith(prefix) ? nodeId.slice(prefix.length) : nodeId);
}

export default function DiagramCanvas() {
  const loaded = useModelStore((s) => s.loaded);
  const selectedTableId = useModelStore((s) => s.selectedTableId);
  const selectedRelationId = useModelStore((s) => s.selectedRelationId);
  const selectedNoteId = useModelStore((s) => s.selectedNoteId);
  const selectedImageId = useModelStore((s) => s.selectedImageId);
  const selectedRegionId = useModelStore((s) => s.selectedRegionId);
  const display = useModelStore((s) => s.display);
  const selectTable = useModelStore((s) => s.selectTable);
  const selectRelation = useModelStore((s) => s.selectRelation);
  const selectNote = useModelStore((s) => s.selectNote);
  const selectImage = useModelStore((s) => s.selectImage);
  const selectRegion = useModelStore((s) => s.selectRegion);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);

  const model = loaded?.model;

  useEffect(() => {
    if (!model) {
      setNodes([]);
      return;
    }
    const regionNodes: Node[] = (model.regions ?? []).map((region) => ({
      id: `region-${region.id}`,
      type: "region",
      position: { x: region.x, y: region.y },
      selected: region.id === selectedRegionId,
      draggable: true,
      zIndex: -1,
      data: { region },
    }));
    const tableNodes: Node[] = model.tables.map((table) => ({
      id: String(table.id),
      type: "table",
      position: { x: table.x, y: table.y },
      selected: table.id === selectedTableId,
      data: { table, datatypes: model.datatypes, display },
    }));
    const noteNodes: Node[] = (model.notes ?? []).map((note) => ({
      id: `note-${note.id}`,
      type: "note",
      position: { x: note.x, y: note.y },
      selected: note.id === selectedNoteId,
      data: { note },
    }));
    const imageNodes: Node[] = (model.images ?? []).map((image) => ({
      id: `image-${image.id}`,
      type: "image",
      position: { x: image.x, y: image.y },
      selected: image.id === selectedImageId,
      data: { image },
    }));
    setNodes([...regionNodes, ...tableNodes, ...noteNodes, ...imageNodes]);
  }, [
    model,
    display,
    selectedTableId,
    selectedNoteId,
    selectedImageId,
    selectedRegionId,
    setNodes,
  ]);

  const edges: Edge[] = useMemo(() => {
    if (!model) return [];
    const ids = new Set(model.tables.map((t) => t.id));
    return model.relations
      .filter((r) => ids.has(r.src_table) && ids.has(r.dest_table))
      .map((r) => {
        const selected = r.id === selectedRelationId;
        return {
          id: `rel-${r.id}`,
          source: String(r.src_table),
          target: String(r.dest_table),
          label:
            display.showRelationNames && r.name
              ? `${r.name} (${cardinality(r.kind)})`
              : cardinality(r.kind),
          type: "smoothstep",
          data: { relationId: r.id },
          markerEnd: { type: MarkerType.ArrowClosed },
          style: selected
            ? { strokeWidth: 2.5, stroke: "#1d4ed8" }
            : { strokeWidth: 1.5 },
          labelStyle: selected ? { fill: "#1d4ed8", fontWeight: 700 } : undefined,
        };
      });
  }, [model, selectedRelationId, display.showRelationNames]);

  const handleDragStop: OnNodeDrag = (_event, node) => {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    if (node.type === "region") {
      state.updateModel(
        setRegionPosition(
          state.loaded.model,
          idFrom(node.id, "region-"),
          node.position.x,
          node.position.y,
        ),
      );
    } else if (node.type === "note") {
      state.updateModel(
        setNotePosition(
          state.loaded.model,
          idFrom(node.id, "note-"),
          node.position.x,
          node.position.y,
        ),
      );
    } else if (node.type === "image") {
      state.updateModel(
        setImagePosition(
          state.loaded.model,
          idFrom(node.id, "image-"),
          node.position.x,
          node.position.y,
        ),
      );
    } else {
      state.updateModel(
        setTablePosition(
          state.loaded.model,
          Number(node.id),
          node.position.x,
          node.position.y,
        ),
      );
    }
  };

  const handleConnect = (connection: Connection) => {
    if (connection.source === null || connection.target === null) return;
    const state = useModelStore.getState();
    if (!state.loaded) return;

    const next = createRelation(
      state.loaded.model,
      Number(connection.source),
      Number(connection.target),
    );
    if (next === state.loaded.model) return;

    state.updateModel(next);
    const created = next.relations[next.relations.length - 1];
    state.selectRelation(created.id);
  };

  return (
    <div className="diagram-canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={handleDragStop}
        onNodeClick={(_event, node) => {
          if (node.type === "region") selectRegion(idFrom(node.id, "region-"));
          else if (node.type === "note") selectNote(idFrom(node.id, "note-"));
          else if (node.type === "image") selectImage(idFrom(node.id, "image-"));
          else selectTable(Number(node.id));
        }}
        onEdgeClick={(_event, edge) => {
          const id = (edge.data as { relationId?: number } | undefined)
            ?.relationId;
          if (id !== undefined) selectRelation(id);
        }}
        onConnect={handleConnect}
        onPaneClick={() => selectTable(null)}
        deleteKeyCode={null}
        fitView
        minZoom={0.2}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={18} />
        <Controls />
        <MiniMap pannable zoomable />
      </ReactFlow>
    </div>
  );
}
