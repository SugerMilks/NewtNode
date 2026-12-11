import { validateLayerDocument } from "./imageLayers.js";
import { editableRasterLayers, rasterSelectionBounds, resizeRasterSelection } from "./rasterLayerSelection.js";
import { normalizeLayerRotation } from "./rasterLayerGeometry.js";

export function flipRasterSelection(document, ids, axis) {
  if (!["x", "y"].includes(axis)) throw new Error("Choose a horizontal or vertical flip.");
  const selected = editableRasterLayers(document.layers, ids, document.folders), bounds = rasterSelectionBounds(document.layers, ids, document.folders);
  if (!bounds) return document.layers;
  const key = axis === "x" ? "flipX" : "flipY";
  return validateLayerDocument({ ...document, layers: document.layers.map(layer => {
    if (!selected.includes(layer)) return layer;
    const next = { ...layer, [key]: !layer[key] };
    // A group mirrors around its shared canvas axes; one layer mirrors in its own rotated frame.
    if (selected.length > 1) {
      const size = axis === "x" ? "width" : "height";
      next[axis] = Math.round(2 * bounds[axis] + bounds[size] - layer[axis] - layer[size]);
      next.rotation = normalizeLayerRotation(-(layer.rotation || 0));
    }
    return next;
  }) }).layers;
}

export function sizeRasterSelection(document, ids, dimension, value, linked = true) {
  if (!["width", "height"].includes(dimension) || !Number.isInteger(value) || value < 1 || value > 8192) throw new Error("Use a layer size between 1 and 8192 pixels.");
  const selected = editableRasterLayers(document.layers, ids, document.folders);
  if (!selected.length) return document.layers;
  if (selected.length === 1) {
    const layer = selected[0], other = dimension === "width" ? "height" : "width";
    const next = { ...layer, [dimension]: value, ...(linked ? { [other]: Math.max(1, Math.round(layer[other] * value / layer[dimension])) } : {}) };
    next.x = Math.round(layer.x + (layer.width - next.width) / 2); next.y = Math.round(layer.y + (layer.height - next.height) / 2);
    return validateLayerDocument({ ...document, layers: document.layers.map(item => item.id === next.id ? next : item) }).layers;
  }
  const bounds = rasterSelectionBounds(document.layers, ids, document.folders), ratio = value / bounds[dimension];
  return resizeRasterSelection(document, ids, "se", (bounds.width * (ratio - 1)) / 2, (bounds.height * (ratio - 1)) / 2, true);
}
