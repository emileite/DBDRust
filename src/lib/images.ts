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
