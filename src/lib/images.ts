import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

export function hexToDataUrl(format: string, hex: string): string | null {
  const clean = (hex ?? "").replace(/[^0-9a-fA-F]/g, "");
  if (clean.length === 0 || clean.length % 2 !== 0) {
    return null;
  }
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const base64 = btoa(binary);
  const fmt = (format || "png").toLowerCase();
  const mime =
    fmt === "bmp"
      ? "image/bmp"
      : fmt === "jpg" || fmt === "jpeg"
        ? "image/jpeg"
        : "image/png";
  return `data:${mime};base64,${base64}`;
}

export interface PickedImage {
  hex: string;
  format: string;
  width: number;
  height: number;
  name: string;
}

function imageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = dataUrl;
  });
}

/** Opens a file dialog and reads the selected image (PNG/BMP/JPG) as hex. */
export async function pickImage(): Promise<PickedImage | null> {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "Images", extensions: ["png", "bmp", "jpg", "jpeg"] }],
  });
  if (selected === null || Array.isArray(selected)) {
    return null;
  }

  const hex = await invoke<string>("read_file_hex", { path: selected });
  const fileName = selected.split(/[\\/]/).pop() ?? "image";
  const ext = fileName.includes(".")
    ? fileName.split(".").pop()!.toLowerCase()
    : "png";
  const format = ext === "jpeg" ? "JPG" : ext.toUpperCase();

  const dataUrl = hexToDataUrl(format, hex);
  const size = dataUrl
    ? await imageSize(dataUrl)
    : { width: 0, height: 0 };

  return {
    hex,
    format,
    width: size.width || 200,
    height: size.height || 120,
    name: fileName.replace(/\.[^.]+$/, ""),
  };
}
