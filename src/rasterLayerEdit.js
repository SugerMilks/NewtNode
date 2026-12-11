import { layerWorldToLocal } from "./rasterLayerGeometry.js";
import { managedLayerUrl } from "./imageLayers.js";
import { sameRasterLayers } from "./rasterLayerSelection.js";
import { rasterSourceAppearance } from "./rasterLayerAdjustments.js";

export function rasterLayerEditPoint(clientX, clientY, layer, rect, scale) {
  const point = layerWorldToLocal({ x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale }, layer);
  return { x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) };
}

export function applyRasterLayerEdit(layers, target, result) {
  const current = layers.find(layer => layer.id === target.id);
  if (!current || current.locked || !sameRasterLayers([current], [target])) throw new Error("This layer changed while editing. Keep the generated image in History and reopen Edit Layer.");
  if (!managedLayerUrl(result?.url) || result.preserveAlpha !== true || result.alphaUrl !== result.url)
    throw new Error("The edit did not return a transparency-preserved layer. The original layer is unchanged.");
  if (JSON.stringify(result.sourceAppearance) !== JSON.stringify(rasterSourceAppearance(target))) throw new Error("The edit does not match this layer's adjustments. Keep the result in History and reopen Edit Layer.");
  return layers.map(layer => {
    if (layer.id !== target.id) return layer;
    const { adjustments, text, ...original } = layer;
    return { ...original, url: result.url };
  });
}
