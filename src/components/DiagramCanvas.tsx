import { useEffect, useMemo } from "react";
import {
  Background,
  BackgroundVariant,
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

function cardinalityText(kind: number, notation: string): string {
  if (notation === "eer_intervals") {
    switch (kind) {
      case 3:
        return "n..m";
      case 0:
      case 4:
      case 5:
        return "1..1";
      default:
        return "1..n";
    }
  }
  return cardinality(kind);
}

function endpoints(kind: number): { source: string; target: string } {
  switch (kind) {
    case 3:
      return { source: "many", target: "many" };
    case 0:
    case 4:
    case 5:
      return { source: "one", target: "one" };
    default:
      return { source: "one", target: "many" };
  }
}

function idFrom(nodeId: string, prefix: string): number {
  return Number(nodeId.startsWith(prefix) ? nodeId.slice(prefix.length) : nodeId);
}

function nodeCenter(node: Node): { x: number; y: number } {
  const width = node.measured?.width ?? node.width ?? 180;
  const height = node.measured?.height ?? node.height ?? 90;
  return {
    x: node.position.x + width / 2,
    y: node.position.y + height / 2,
  };
}

function closestEdgeHandles(
  source: Node,
  target: Node,
): { sourceHandle: string; targetHandle: string } {
  const from = nodeCenter(source);
  const to = nodeCenter(target);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { sourceHandle: "s-right", targetHandle: "t-left" }
      : { sourceHandle: "s-left", targetHandle: "t-right" };
  }
  return dy >= 0
    ? { sourceHandle: "s-bottom", targetHandle: "t-top" }
    : { sourceHandle: "s-top", targetHandle: "t-bottom" };
}

export default function DiagramCanvas({
  onEditTable,
}: {
  onEditTable?: (id: number) => void;
}) {
  const loaded = useModelStore((s) => s.loaded);
  const selectedTableId = useModelStore((s) => s.selectedTableId);
  const selectedRelationId = useModelStore((s) => s.selectedRelationId);
  const selectedNoteId = useModelStore((s) => s.selectedNoteId);
  const selectedImageId = useModelStore((s) => s.selectedImageId);
  const selectedRegionId = useModelStore((s) => s.selectedRegionId);
  const display = useModelStore((s) => s.display);
  const multiSelection = useModelStore((s) => s.multiSelection);
  const setMultiSelection = useModelStore((s) => s.setMultiSelection);
  const toggleMultiSelection = useModelStore((s) => s.toggleMultiSelection);
  const setViewport = useModelStore((s) => s.setViewport);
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
      selected:
        multiSelection.includes(`region-${region.id}`) ||
        (multiSelection.length === 0 && region.id === selectedRegionId),
      draggable: true,
      zIndex: -1,
      data: { region },
    }));
    const tableNodes: Node[] = model.tables.map((table) => ({
      id: String(table.id),
      type: "table",
      position: { x: table.x, y: table.y },
      selected:
        multiSelection.includes(String(table.id)) ||
        (multiSelection.length === 0 && table.id === selectedTableId),
      data: { table, datatypes: model.datatypes, display },
    }));
    const noteNodes: Node[] = (model.notes ?? []).map((note) => ({
      id: `note-${note.id}`,
      type: "note",
      position: { x: note.x, y: note.y },
      selected:
        multiSelection.includes(`note-${note.id}`) ||
        (multiSelection.length === 0 && note.id === selectedNoteId),
      data: { note },
    }));
    const imageNodes: Node[] = (model.images ?? []).map((image) => ({
      id: `image-${image.id}`,
      type: "image",
      position: { x: image.x, y: image.y },
      selected:
        multiSelection.includes(`image-${image.id}`) ||
        (multiSelection.length === 0 && image.id === selectedImageId),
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
    multiSelection,
    setNodes,
  ]);

  const edges: Edge[] = useMemo(() => {
    if (!model) return [];
    const ids = new Set(model.tables.map((t) => t.id));
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    return model.relations
      .filter((r) => ids.has(r.src_table) && ids.has(r.dest_table))
      .map((r) => {
        const selected =
          r.id === selectedRelationId ||
          multiSelection.includes(`rel-${r.id}`);
        const useCrow =
          display.notation === "traditional" ||
          display.notation === "crowsfoot";
        const ends = endpoints(r.kind);
        const text = cardinalityText(r.kind, display.notation);
        const sourceNode = nodeById.get(String(r.src_table));
        const targetNode = nodeById.get(String(r.dest_table));
        const handles =
          sourceNode && targetNode
            ? closestEdgeHandles(sourceNode, targetNode)
            : { sourceHandle: "s-right", targetHandle: "t-left" };
        return {
          id: `rel-${r.id}`,
          source: String(r.src_table),
          target: String(r.dest_table),
          sourceHandle: handles.sourceHandle,
          targetHandle: handles.targetHandle,
          label:
            display.showRelationNames && r.name
              ? `${r.name} (${text})`
              : text,
          type: "smoothstep",
          data: { relationId: r.id },
          markerStart: useCrow ? `url(#dbd-${ends.source})` : undefined,
          markerEnd: useCrow
            ? `url(#dbd-${ends.target})`
            : { type: MarkerType.ArrowClosed },
          style: selected
            ? { strokeWidth: 2.5, stroke: "#1d4ed8" }
            : { strokeWidth: 1.5 },
          labelStyle: selected ? { fill: "#1d4ed8", fontWeight: 700 } : undefined,
        };
      });
  }, [
    model,
    nodes,
    selectedRelationId,
    display.showRelationNames,
    display.notation,
    multiSelection,
  ]);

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
      state.activeRelationKind,
    );
    if (next === state.loaded.model) return;

    state.updateModel(next);
    const created = next.relations[next.relations.length - 1];
    state.selectRelation(created.id);
  };

  return (
    <div className="diagram-canvas">
      <svg className="edge-markers" aria-hidden="true">
        <defs>
          <marker
            id="dbd-one"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="10"
            markerHeight="10"
            orient="auto-start-reverse"
          >
            <path d="M8,1 L8,9" stroke="#64748b" strokeWidth="1.5" />
          </marker>
          <marker
            id="dbd-many"
            viewBox="0 0 12 10"
            refX="10"
            refY="5"
            markerWidth="12"
            markerHeight="10"
            orient="auto-start-reverse"
          >
            <path
              d="M10,5 L2,1 M10,5 L2,5 M10,5 L2,9"
              stroke="#64748b"
              strokeWidth="1.5"
              fill="none"
            />
          </marker>
        </defs>
      </svg>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={handleDragStop}
        onNodeDoubleClick={(_event, node) => {
          if (node.type === "table" && onEditTable) onEditTable(Number(node.id));
        }}
        onNodeClick={(event, node) => {
          if (event.shiftKey || event.ctrlKey || event.metaKey) {
            toggleMultiSelection(node.id);
            return;
          }
          setMultiSelection([]);
          if (node.type === "region") selectRegion(idFrom(node.id, "region-"));
          else if (node.type === "note") selectNote(idFrom(node.id, "note-"));
          else if (node.type === "image") selectImage(idFrom(node.id, "image-"));
          else selectTable(Number(node.id));
        }}
        onEdgeClick={(event, edge) => {
          const id = (edge.data as { relationId?: number } | undefined)
            ?.relationId;
          if (id === undefined) return;
          if (event.shiftKey || event.ctrlKey || event.metaKey) {
            toggleMultiSelection(edge.id);
            return;
          }
          setMultiSelection([]);
          selectRelation(id);
        }}
        onInit={(instance) => {
          setViewport({
            zoomIn: () => instance.zoomIn({ duration: 150 }),
            zoomOut: () => instance.zoomOut({ duration: 150 }),
            fitView: () => instance.fitView({ padding: 0.2, duration: 200 }),
          });
        }}
        onConnect={handleConnect}
        onPaneClick={() => {
          setMultiSelection([]);
          selectTable(null);
        }}
        multiSelectionKeyCode={null}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        fitView
        minZoom={0.2}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={18} />
        {display.showPageGrid && (
          <Background
            id="page-grid"
            variant={BackgroundVariant.Lines}
            gap={[794, 1123]}
            color="#d5deea"
            lineWidth={1}
          />
        )}
        <Controls />
        <MiniMap pannable zoomable />
      </ReactFlow>
    </div>
  );
}
