import { validateLayerDocument } from "./imageLayers.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const canvasAnchors = ["Top left", "Top center", "Top right", "Middle left", "Center", "Middle right", "Bottom left", "Bottom center", "Bottom right"];

export function canvasSizeRect(document, width, height, anchor = 4) {
  if (!Number.isInteger(anchor) || anchor < 0 || anchor > 8) throw new Error("Choose a canvas anchor.");
  return { x: -Math.round((width - document.width) * (anchor % 3) / 2),
    y: -Math.round((height - document.height) * Math.floor(anchor / 3) / 2), width, height };
}

export function reframeRasterCanvas(document, rect, crop = false) {
  if (![rect.x, rect.y, rect.width, rect.height].every(Number.isInteger)) throw new Error("Use whole-pixel canvas dimensions.");
  if (crop && (rect.x < 0 || rect.y < 0 || rect.x + rect.width > document.width || rect.y + rect.height > document.height))
    throw new Error("Keep the crop inside the current canvas.");
  // Shift every layer equally, including hidden/locked layers; never rewrite source pixels or masks.
  const next = { ...document, width: rect.width, height: rect.height,
    layers: document.layers.map(layer => ({ ...layer, x: layer.x - rect.x, y: layer.y - rect.y })) };
  validateLayerDocument(next);
  return next;
}

export function fitRasterCrop(rect, canvas, ratio = 0) {
  let width = clamp(Math.round(rect.width), 1, canvas.width), height = clamp(Math.round(rect.height), 1, canvas.height);
  if (ratio > 0) {
    height = Math.min(height, width / ratio); width = Math.max(1, Math.round(height * ratio)); height = Math.max(1, Math.round(height));
  }
  return { x: clamp(Math.round(rect.x + (rect.width - width) / 2), 0, canvas.width - width),
    y: clamp(Math.round(rect.y + (rect.height - height) / 2), 0, canvas.height - height), width, height };
}

export function dragRasterCrop(rect, handle, dx, dy, canvas, ratio = 0) {
  if (handle === "move") return { ...rect, x: clamp(Math.round(rect.x + dx), 0, canvas.width - rect.width), y: clamp(Math.round(rect.y + dy), 0, canvas.height - rect.height) };
  const west = handle.includes("w"), north = handle.includes("n"), horizontal = west || handle.includes("e"), vertical = north || handle.includes("s");
  const anchorX = west ? rect.x + rect.width : rect.x, anchorY = north ? rect.y + rect.height : rect.y;
  const maxWidth = west ? anchorX : canvas.width - anchorX, maxHeight = north ? anchorY : canvas.height - anchorY;
  let width = horizontal ? clamp(rect.width + (west ? -dx : dx), 1, maxWidth) : rect.width;
  let height = vertical ? clamp(rect.height + (north ? -dy : dy), 1, maxHeight) : rect.height;
  if (ratio > 0) {
    height = clamp((width * ratio + height) / (ratio * ratio + 1), Math.min(1, 1 / ratio), Math.min(maxHeight, maxWidth / ratio));
    width = height * ratio;
  }
  width = Math.max(1, Math.round(width)); height = Math.max(1, Math.round(height));
  return { x: west ? anchorX - width : rect.x, y: north ? anchorY - height : rect.y, width, height };
}
