import { validateRasterText } from "./rasterText.js";

export function textLayerPlacement(text, layer, document) {
  validateRasterText(text);
  // Let text bounds grow without fitting the glyphs back into the canvas.
  const width = Math.max(1, Math.round(text.width * (layer?.text ? layer.width / layer.text.width : 1)));
  const height = Math.max(1, Math.round(text.height * (layer?.text ? layer.height / layer.text.height : 1)));
  return { width, height, x: layer?.x ?? Math.max(0, Math.round((document.width - width) / 2)), y: layer?.y ?? Math.max(0, Math.round((document.height - height) / 2)) };
}
