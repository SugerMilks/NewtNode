import { layerWorldToLocal } from "./rasterLayerGeometry.js";
import { curveLookup, defaultCurvePoints, maxCurvePoints, sortedCurvePoints } from "./imageAdjustments.js";

export const rasterAdjustmentControls = [
  { key: "blur", label: "Blur", min: 0, max: 30, step: .1, unit: "px", title: "Soften this layer, keeping canvas borders filled while other edges fade naturally" },
  { key: "sharpen", label: "Sharpen", min: 0, max: 100, step: 1, unit: "%", title: "Increase edge detail without changing transparency" },
  { key: "noise", label: "Noise", min: 0, max: 100, step: 1, unit: "%", title: "Add fixed monochrome grain without changing transparency" },
  { key: "warmth", label: "Warm/Cool", min: -100, max: 100, step: 1, unit: "", title: "Cooler tones to the left, warmer tones to the right; zero is unchanged" },
  { key: "hue", label: "Hue", min: -180, max: 180, step: 1, unit: "deg", title: "Rotate the layer's colors" },
  { key: "saturation", label: "Saturation", min: -100, max: 100, step: 1, unit: "%", title: "Reduce or increase color intensity" },
  { key: "contrast", label: "Contrast", min: -100, max: 100, step: 1, unit: "%", title: "Adjust the difference between light and dark" },
  { key: "levels", label: "Levels", min: -100, max: 100, step: 1, unit: "", title: "Adjust midtones while preserving black and white endpoints" },
  { key: "brightness", label: "Brightness", min: -100, max: 100, step: 1, unit: "%", title: "Darken or brighten this layer" }
];
const invalid = () => Object.assign(new Error("Invalid layer image adjustments."), { status: 400 });
export const curveChannels = ["rgb", "red", "green", "blue"];

function normalizeLayerCurves(curves) {
  if (!curves || typeof curves !== "object" || Array.isArray(curves) ||
      Object.keys(curves).some(key => !curveChannels.includes(key))) throw invalid();
  const result = {};
  for (const channel of curveChannels) {
    const points = curves[channel];
    if (points === undefined) continue;
    if (!Array.isArray(points) || points.length < 2 || points.length > maxCurvePoints ||
        points[0]?.x !== 0 || points.at(-1)?.x !== 100) throw invalid();
    for (const [index, point] of points.entries()) {
      if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y) || point.y < 0 || point.y > 100 ||
          (index && point.x - points[index - 1].x <= 0.5)) throw invalid();
      for (const handle of [point.inHandle, point.outHandle]) {
        if (handle !== undefined && (![handle?.x, handle?.y].every(v => Number.isFinite(v) && Math.abs(v) <= 100))) throw invalid();
      }
    }
    const clean = sortedCurvePoints(points);
    if (JSON.stringify(clean) !== JSON.stringify(defaultCurvePoints)) result[channel] = clean;
  }
  return result;
}

export function normalizeRasterAdjustments(raw) {
  if (raw === undefined) return {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).some(key => key !== "invert" && key !== "curves" && !rasterAdjustmentControls.some(control => control.key === key))) throw invalid();
  if (raw.invert !== undefined && typeof raw.invert !== "boolean") throw invalid();
  const result = {};
  for (const { key, min, max } of rasterAdjustmentControls) {
    const value = raw[key] === undefined ? 0 : raw[key];
    if (!Number.isFinite(value) || value < min || value > max) throw invalid();
    if (value) result[key] = value;
  }
  if (raw.invert) result.invert = true;
  if (raw.curves !== undefined) {
    const curves = normalizeLayerCurves(raw.curves);
    if (Object.keys(curves).length) result.curves = curves;
  }
  return result;
}
export function toggleRasterInvert(layer) {
  const adjustments = normalizeRasterAdjustments(layer.adjustments);
  if (adjustments.invert) delete adjustments.invert;
  else adjustments.invert = true;
  const { adjustments: previous, ...original } = layer;
  return { ...original, ...(Object.keys(adjustments).length ? { adjustments } : {}) };
}
export const hasRasterAdjustments = layer => Object.keys(normalizeRasterAdjustments(layer?.adjustments)).length > 0;
export const hasRasterDetailAdjustments = layer => ["sharpen", "noise", "warmth"].some(key => Boolean(layer?.adjustments?.[key]));
export const sameRasterAdjustments = (a, b) => JSON.stringify(normalizeRasterAdjustments(a)) === JSON.stringify(normalizeRasterAdjustments(b));

export function rasterSourceAppearance(layer) {
  if (layer !== undefined && (!layer || typeof layer !== "object" || Array.isArray(layer))) throw invalid();
  if (!hasRasterAdjustments(layer)) return undefined;
  const { width, height } = layer;
  if (![width, height].every(value => Number.isInteger(value) && value >= 1 && value <= 8192) || width * height > 36000000) throw invalid();
  return { width, height, adjustments: normalizeRasterAdjustments(layer.adjustments) };
}

export function rasterBlurPadding(layer, width = layer.width, height = layer.height) {
  const blur = normalizeRasterAdjustments(layer.adjustments).blur || 0;
  return { x: blur ? Math.ceil(4 * blur * width / layer.width) + 2 : 0, y: blur ? Math.ceil(4 * blur * height / layer.height) + 2 : 0 };
}

export function rasterBlurEdges(layer, canvas) {
  if (!canvas) return { left: true, right: true, top: true, bottom: true };
  // A boundary needs repetition only when the entire canvas lies on its interior side.
  const corners = [[0, 0], [canvas.width, 0], [0, canvas.height], [canvas.width, canvas.height]].map(([x, y]) => {
    const point = layerWorldToLocal({ x, y }, layer); return { x: point.x * layer.width, y: point.y * layer.height };
  });
  return { left: Math.min(...corners.map(p => p.x)) >= -.5, right: Math.max(...corners.map(p => p.x)) <= layer.width + .5,
    top: Math.min(...corners.map(p => p.y)) >= -.5, bottom: Math.max(...corners.map(p => p.y)) <= layer.height + .5 };
}

export function rasterBlurExpansion(layer, canvas, width = layer.width, height = layer.height) {
  return canvas && Object.values(rasterBlurEdges(layer, canvas)).some(repeat => !repeat)
    ? rasterBlurPadding(layer, width, height) : { x: 0, y: 0 };
}

export const rasterFilterAttributes = { x: "0", y: "0", width: "1", height: "1", filterUnits: "objectBoundingBox", primitiveUnits: "objectBoundingBox", colorInterpolationFilters: "sRGB" };
export function rasterAdjustmentBounds(layer, size = layer) {
  const pad = rasterBlurPadding(layer, size.width, size.height);
  return pad.x || pad.y || layer.adjustments?.sharpen ? { ...rasterFilterAttributes, x: -pad.x, y: -pad.y, width: size.width + 2 * pad.x, height: size.height + 2 * pad.y, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse" } : rasterFilterAttributes;
}

function repeatedEdgeBlur(layer, size, blur, { repeatEdges = rasterBlurEdges(layer), expandBlur = false } = {}) {
  const bounds = rasterAdjustmentBounds(layer, size), px = -bounds.x, py = -bounds.y, w = size.width, h = size.height;
  const region = (x, y, width, height) => `x="${x}" y="${y}" width="${width}" height="${height}"`;
  const expanded = region(bounds.x, bounds.y, bounds.width, bounds.height);
  // Gaussian edgeMode is ignored by common renderers. Tile the four one-pixel borders and corners explicitly.
  const edges = [
    [repeatEdges.left, -px, 0, px, h, 0, 0, 1, h], [repeatEdges.right, w, 0, px, h, w - 1, 0, 1, h],
    [repeatEdges.top, 0, -py, w, py, 0, 0, w, 1], [repeatEdges.bottom, 0, h, w, py, 0, h - 1, w, 1],
    [repeatEdges.left && repeatEdges.top, -px, -py, px, py, 0, 0, 1, 1], [repeatEdges.right && repeatEdges.top, w, -py, px, py, w - 1, 0, 1, 1],
    [repeatEdges.left && repeatEdges.bottom, -px, h, px, py, 0, h - 1, 1, 1], [repeatEdges.right && repeatEdges.bottom, w, h, px, py, w - 1, h - 1, 1, 1]
  ].filter(([enabled]) => enabled).map(([, ...edge]) => edge);
  return `<feOffset dx="0" dy="0" ${region(0, 0, w, h)} result="blurSource"/>`
    + edges.map(([x, y, w, h, ix, iy, iw, ih], i) => `<feOffset in="blurSource" dx="0" dy="0" ${region(ix, iy, iw, ih)} result="blurEdge"/><feTile in="blurEdge" ${region(x, y, w, h)} result="blurEdge${i}"/>`).join("")
    + `<feMerge ${expanded}><feMergeNode in="blurSource"/>${edges.map((_, i) => `<feMergeNode in="blurEdge${i}"/>`).join("")}</feMerge>`
    + `<feGaussianBlur stdDeviation="${blur * w / layer.width} ${blur * h / layer.height}" ${expanded}/>`
    + (expandBlur ? "" : `<feOffset dx="0" dy="0" ${region(0, 0, w, h)}/>`);
}

// Compose the master and per-channel lookups into one transfer, leaving alpha alone.
function curveFilter(curves) {
  if (!curves) return "";
  const master = curves.rgb && curveLookup(curves.rgb);
  const channels = curveChannels.slice(1).map(channel => {
    const lookup = curves[channel] && curveLookup(curves[channel]);
    if (!lookup && !master) return "";
    const values = Array.from({ length: 256 }, (_, input) => {
      const value = master ? master[input] : input;
      return ((lookup ? lookup[value] : value) / 255).toFixed(6);
    });
    return `<feFunc${channel[0].toUpperCase()} type="table" tableValues="${values.join(" ")}"/>`;
  });
  return `<feComponentTransfer>${channels.join("")}</feComponentTransfer>`;
}

// One bounded, sRGB filter graph is shared by the live view and local PNG/PSD rendering.
export function rasterAdjustmentFilter(layer, size = layer, options) {
  const { blur = 0, sharpen = 0, warmth = 0, hue = 0, saturation = 0, contrast = 0, levels = 0, brightness = 0, invert = false, curves } = normalizeRasterAdjustments(layer.adjustments);
  const detail = sharpen / 100, temperature = warmth / 100;
  const clamp = value => Math.max(0, Math.min(1, value));
  const tones = contrast || levels || brightness ? Array.from({ length: 256 }, (_, index) => clamp(clamp(index / 255 * (1 + contrast / 100) - contrast / 200) ** (2 ** (-levels / 100)) + brightness / 100).toFixed(6)).join(" ") : "";
  return [
    hue ? `<feColorMatrix type="hueRotate" values="${hue}"/>` : "",
    saturation ? `<feColorMatrix type="saturate" values="${1 + saturation / 100}"/>` : "",
    contrast || levels || brightness ? `<feComponentTransfer>${["R", "G", "B"].map(channel => `<feFunc${channel} type="table" tableValues="${tones}"/>`).join("")}</feComponentTransfer>` : "",
    warmth ? `<feComponentTransfer><feFuncR type="linear" slope="${1 + temperature * .25}"/><feFuncG type="linear" slope="${1 + temperature * .05}"/><feFuncB type="linear" slope="${1 - temperature * .25}"/></feComponentTransfer>` : "",
    curveFilter(curves),
    sharpen ? `<feConvolveMatrix order="3" kernelMatrix="0 ${-detail} 0 ${-detail} ${1 + 4 * detail} ${-detail} 0 ${-detail} 0" divisor="1" edgeMode="duplicate" preserveAlpha="true"/>` : "",
    blur ? repeatedEdgeBlur(layer, size, blur, options) : "",
    invert ? `<feComponentTransfer>${["R", "G", "B"].map(channel => `<feFunc${channel} type="linear" slope="-1" intercept="1"/>`).join("")}</feComponentTransfer>` : ""
  ].join("") || '<feOffset dx="0" dy="0"/>';
}

// Native SVG turbulence differs across renderers. Use identical coordinate-based grain on owned RGBA buffers.
export function applyRasterNoise(data, width, height, amount, { offsetX = 0, offsetY = 0, invert = false } = {}) {
  if (!Number.isFinite(amount) || amount < 0 || amount > 100 || ![width, height].every(n => Number.isInteger(n) && n > 0) || width * height > 64000000 || data.length !== width * height * 4) throw invalid();
  if (!amount) return data;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (!data[i + 3]) continue;
    let hash = Math.imul(x - offsetX, 374761393) ^ Math.imul(y - offsetY, 668265263) ^ 2718;
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
    const grain = (((hash ^ (hash >>> 16)) >>> 0) / 4294967295 - .5) * amount * (invert ? -1 : 1);
    for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, Math.round(data[i + c] + grain)));
  }
  return data;
}

export function adjustedRasterSvg(dataUrl, layer, width, height, { padded = false, repeatEdges, expandBlur = false } = {}) {
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || ![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 8192) || width * height > 36000000) throw invalid();
  rasterSourceAppearance(layer);
  const size = { width, height }, bounds = rasterAdjustmentBounds(layer, size), border = rasterBlurPadding(layer, width, height), pad = padded ? border : { x: 0, y: 0 };
  const outputWidth = width + 2 * pad.x, outputHeight = height + 2 * pad.y;
  if ((width + 2 * border.x) * (height + 2 * border.y) > 64000000) throw new Error("Blur at this layer size exceeds the rendering limit. Reduce Blur or increase the layer size before exporting.");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${outputWidth}" height="${outputHeight}" viewBox="${-pad.x} ${-pad.y} ${outputWidth} ${outputHeight}"><defs><filter id="adjust" x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" filterUnits="${bounds.filterUnits}" primitiveUnits="${bounds.primitiveUnits}" color-interpolation-filters="sRGB">${rasterAdjustmentFilter(layer, size, { repeatEdges, expandBlur })}</filter></defs><image width="${width}" height="${height}" xlink:href="${dataUrl}" filter="url(#adjust)"/></svg>`;
}
