import type { Node, NodeProps } from "@xyflow/react";
import type { Region } from "../types/model";
import { regionColor } from "../lib/modelOps";

export type RegionFlowNode = Node<{ region: Region }, "region">;

export default function RegionNode({ data, selected }: NodeProps) {
  const { region } = data as unknown as { region: Region };
  return (
    <div
      className={`region-node${selected ? " selected" : ""}`}
      style={{
        width: region.width,
        height: region.height,
        backgroundColor: regionColor(region.color),
      }}
    >
      <div className="region-node-label">{region.name}</div>
    </div>
  );
}
