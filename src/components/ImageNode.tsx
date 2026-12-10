import type { Node, NodeProps } from "@xyflow/react";
import type { ModelImage } from "../types/model";
import { hexToDataUrl } from "../lib/images";

export type ImageFlowNode = Node<{ image: ModelImage }, "image">;

export default function ImageNode({ data, selected }: NodeProps) {
  const { image } = data as unknown as { image: ModelImage };
  const src = hexToDataUrl(image.img_format, image.img_data);
  return (
    <div className={`image-node${selected ? " selected" : ""}`}>
      {src ? (
        <img
          src={src}
          alt={image.name}
          draggable={false}
          style={{
            width: image.width || undefined,
            height: image.height || undefined,
            objectFit: image.stretch ? "fill" : "contain",
          }}
        />
      ) : (
        <div className="image-node-empty">{image.name || "imagem"}</div>
      )}
    </div>
  );
}
