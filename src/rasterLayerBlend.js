export const rasterBlendModes = [
  { value: "normal", label: "Normal" },
  { value: "multiply", label: "Multiply" },
  { value: "screen", label: "Screen" },
  { value: "overlay", label: "Overlay" },
  { value: "soft-light", label: "Soft Light" },
  { value: "darken", label: "Darken" },
  { value: "lighten", label: "Lighten" }
];

export function normalizeRasterBlendMode(value = "normal") {
  if (!rasterBlendModes.some(mode => mode.value === value)) throw Object.assign(new Error("Unsupported layer blend mode."), { status: 400 });
  return value;
}

export const rasterBlendMode = layer => normalizeRasterBlendMode(layer?.blendMode);
export const sharpLayerBlend = layer => rasterBlendMode(layer) === "normal" ? "over" : rasterBlendMode(layer);
export const canvasLayerBlend = layer => rasterBlendMode(layer) === "normal" ? "source-over" : rasterBlendMode(layer);
export const psdLayerBlend = layer => rasterBlendMode(layer).replaceAll("-", " ");
