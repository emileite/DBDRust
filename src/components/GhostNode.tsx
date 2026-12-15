import type { Node, NodeProps } from "@xyflow/react";
import type { ActiveTool } from "../state/useModelStore";
import type { PickedImage } from "../lib/images";
import { hexToDataUrl } from "../lib/images";

export type GhostNodeData = {
  kind: ActiveTool;
  pendingImage?: PickedImage | null;
};

export type GhostFlowNode = Node<GhostNodeData, "ghost">;

export default function GhostNode({ data }: NodeProps) {
  const { kind, pendingImage } = data as unknown as GhostNodeData;

  if (kind === "new-table") {
    return (
      <div className="ghost-node ghost-table">
        <div className="ghost-table-header">New Table</div>
        <div className="ghost-table-row">id</div>
      </div>
    );
  }
  if (kind === "new-note") {
    return <div className="ghost-node ghost-note">New Note</div>;
  }
  if (kind === "new-region") {
    return <div className="ghost-node ghost-region">New Region</div>;
  }
  const src =
    kind === "new-image" && pendingImage
      ? hexToDataUrl(pendingImage.format, pendingImage.hex)
      : null;
  return (
    <div className="ghost-node ghost-image">
      {src ? <img src={src} alt={pendingImage?.name ?? "image"} /> : <span>Image</span>}
    </div>
  );
}
