import { maskPixelLimit } from "./rasterLayerMask.js";
import { traceMaskPen } from "./rasterMaskPen.js";

export const maskShapePointLimit = 4096;

// Native Canvas paths provide antialiased shape coverage and close freehand lassos.
export function traceMaskShape(context, tool, points, constrain = false) {
  if (tool === "pen") return traceMaskPen(context, points, true);
  if (!["circle", "rectangle", "lasso"].includes(tool) || !Array.isArray(points) || points.length > maskShapePointLimit || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
    throw new Error("Invalid mask shape.");
  if (points.length < (tool === "lasso" ? 3 : 2)) return false;
  context.beginPath();
  const start = points[0], end = points.at(-1);
  if (tool === "lasso") {
    context.moveTo(start.x, start.y);
    for (const p of points.slice(1)) context.lineTo(p.x, p.y);
  } else {
    let dx = end.x - start.x, dy = end.y - start.y;
    if (constrain) { const side = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * side; dy = Math.sign(dy || 1) * side; }
    if (Math.abs(dx) < 1 || Math.abs(dy) < 1) return false;
    if (tool === "rectangle") context.rect(start.x, start.y, dx, dy);
    else context.ellipse(start.x + dx / 2, start.y + dy / 2, Math.abs(dx) / 2, Math.abs(dy) / 2, 0, 0, Math.PI * 2);
  }
  context.closePath();
  return true;
}

export function maskShapeCoverage(width, height, tool, points, constrain = false) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0) || width * height > maskPixelLimit) throw new Error("Mask editing supports layers up to 24 megapixels.");
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  try {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!traceMaskShape(context, tool, points, constrain)) return null;
    context.fillStyle = "#fff"; context.fill("evenodd");
    const data = context.getImageData(0, 0, width, height).data, coverage = new Uint8ClampedArray(width * height);
    for (let i = 0; i < coverage.length; i++) coverage[i] = data[i * 4 + 3];
    return coverage;
  } finally { canvas.width = canvas.height = 1; }
}

export function loadRasterImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image(); image.crossOrigin = "anonymous";
    image.onload = () => resolve(image); image.onerror = () => reject(new Error("Could not load the layer or mask. The original is unchanged.")); image.src = url;
  });
}

export function maskCanvas(pixels, width, height, alpha = false) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true }), data = ctx.createImageData(width, height);
  for (let i = 0; i < pixels.length; i++) {
    data.data[i * 4] = data.data[i * 4 + 1] = data.data[i * 4 + 2] = alpha ? 255 : pixels[i];
    data.data[i * 4 + 3] = alpha ? pixels[i] : 255;
  }
  ctx.putImageData(data, 0, 0); return canvas;
}

export async function loadLayerMask(layer, size) {
  if (!layer.maskUrl) return null;
  const image = await loadRasterImage(layer.maskUrl);
  if (image.naturalWidth !== size.width || image.naturalHeight !== size.height) throw new Error("The mask dimensions do not match this layer.");
  const canvas = document.createElement("canvas"); canvas.width = size.width; canvas.height = size.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true }); ctx.drawImage(image, 0, 0);
  const rgba = ctx.getImageData(0, 0, size.width, size.height).data, pixels = new Uint8ClampedArray(size.width * size.height);
  for (let i = 0; i < pixels.length; i++) {
    if (rgba[i * 4] !== rgba[i * 4 + 1] || rgba[i * 4] !== rgba[i * 4 + 2] || rgba[i * 4 + 3] !== 255) throw new Error("Layer masks must contain opaque grayscale pixels.");
    pixels[i] = rgba[i * 4];
  }
  canvas.width = canvas.height = 1; return pixels;
}

export const canvasPng = canvas => new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not prepare the mask.")), "image/png"));

export function maskedRasterImage(image, pixels) {
  const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth || image.width; canvas.height = image.naturalHeight || image.height;
  const ctx = canvas.getContext("2d"); ctx.drawImage(image, 0, 0);
  if (pixels) {
    const mask = maskCanvas(pixels, canvas.width, canvas.height, true);
    ctx.globalCompositeOperation = "destination-in"; ctx.drawImage(mask, 0, 0); ctx.globalCompositeOperation = "source-over";
    mask.width = mask.height = 1;
  }
  return canvas;
}
