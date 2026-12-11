import sharp from "sharp";
import { adjustedRasterSvg, hasRasterAdjustments, rasterBlurPadding, rasterBlurEdges, rasterBlurExpansion, applyRasterNoise } from "../src/rasterLayerAdjustments.js";

export async function applyLayerAdjustments(source, layer, canvas) {
  if (!hasRasterAdjustments(layer)) return source;
  const pad = rasterBlurPadding(layer, source.width, source.height);
  const expansion = rasterBlurExpansion(layer, canvas, source.width, source.height), expand = Boolean(expansion.x || expansion.y);
  // librsvg clips filter intermediates to the root viewport, so render the border padding before cropping it off.
  const svg = adjustedRasterSvg(`data:image/png;base64,${source.buffer.toString("base64")}`, layer, source.width, source.height, { padded: true, repeatEdges: rasterBlurEdges(layer, canvas), expandBlur: expand });
  // Only this generated filter graph uses unlimited XML: validated raster PNGs can exceed libxml's 10 MB attribute limit.
  let render = sharp(Buffer.from(svg), { limitInputPixels: 64000000, unlimited: true });
  if (!expand) render = render.extract({ left: pad.x, top: pad.y, width: source.width, height: source.height });
  let buffer;
  if (layer.adjustments?.noise) {
    const { data, info } = await render.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    applyRasterNoise(data, info.width, info.height, layer.adjustments.noise, { offsetX: expansion.x, offsetY: expansion.y, invert: layer.adjustments.invert });
    buffer = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  } else buffer = await render.png().toBuffer();
  return { ...source, buffer, ...(expand ? { width: source.width + 2 * pad.x, height: source.height + 2 * pad.y,
    contentBounds: { width: source.width, height: source.height, left: pad.x, top: pad.y } } : {}) };
}
