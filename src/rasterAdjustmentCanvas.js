import { adjustedRasterSvg, hasRasterAdjustments, rasterBlurEdges, rasterBlurExpansion, applyRasterNoise } from "./rasterLayerAdjustments.js";
import { loadRasterImage } from "./rasterMaskCanvas.js";

export async function adjustedRasterImage(image, layer, documentSize) {
  if (!hasRasterAdjustments(layer)) return image;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth || image.width; canvas.height = image.naturalHeight || image.height;
  try {
    canvas.getContext("2d").drawImage(image, 0, 0);
    const pad = rasterBlurExpansion(layer, documentSize, canvas.width, canvas.height), expanded = Boolean(pad.x || pad.y);
    const svg = adjustedRasterSvg(canvas.toDataURL("image/png"), layer, canvas.width, canvas.height, { repeatEdges: rasterBlurEdges(layer, documentSize), expandBlur: expanded, padded: expanded });
    const sourceSize = { width: canvas.width, height: canvas.height };
    let result = await loadRasterImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    if (layer.adjustments?.noise) {
      canvas.width = result.naturalWidth; canvas.height = result.naturalHeight;
      const context = canvas.getContext("2d"); context.drawImage(result, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      applyRasterNoise(pixels.data, canvas.width, canvas.height, layer.adjustments.noise, { offsetX: pad.x, offsetY: pad.y, invert: layer.adjustments.invert });
      context.putImageData(pixels, 0, 0);
      result = await loadRasterImage(canvas.toDataURL("image/png"));
    }
    if (expanded) result.contentBounds = { ...sourceSize, left: pad.x, top: pad.y };
    return result;
  } finally { canvas.width = canvas.height = 1; }
}
