import FloodFill from "q-floodfill/dist/index.bundle.esm.js";

export const rasterPaintPixelLimit = 4096 * 4096;
const bytesLimit = 64 * 1024 * 1024;
export function checkPaintImage(image) {
  if (!image || !Number.isInteger(image.width) || !Number.isInteger(image.height) || image.width < 1 || image.height < 1 || image.width * image.height > rasterPaintPixelLimit || image.data?.length !== image.width * image.height * 4) throw new Error("Paint tools support layers up to 16.8 megapixels.");
}
export const paintHex = value => {
  if (!/^#[\da-f]{6}$/i.test(value)) throw new Error("Choose a six-digit hex color.");
  return [1, 3, 5].map(index => parseInt(value.slice(index, index + 2), 16));
};

export function bucketPixels(image, point, { color, tolerance = 24, opacity = 1, contiguous = true, lockAlpha = false, mask = null }) {
  checkPaintImage(image); const rgb = paintHex(color), { width, height, data } = image;
  const x = Math.floor(point.x), y = Math.floor(point.y);
  if (![point.x, point.y, tolerance, opacity].every(Number.isFinite) || tolerance < 0 || tolerance > 255 || opacity < 0 || opacity > 1 || mask && mask.length !== width * height) throw new Error("Invalid paint settings.");
  if (x < 0 || y < 0 || x >= width || y >= height || !opacity) return image;
  const visited = new Uint8Array(width * height);
  const pixel = (_image, px, py) => {
    const p = py * width + px, i = p * 4, a = data[i + 3];
    return { r: data[i] * a / 255, g: data[i + 1] * a / 255, b: data[i + 2] * a / 255, a,
      blocked: Boolean(visited[p] || mask && !mask[p] || lockAlpha && !a) };
  };
  const matches = (a, b) => !a.blocked && !b.blocked && Math.abs(a.r - b.r) <= tolerance && Math.abs(a.g - b.g) <= tolerance && Math.abs(a.b - b.b) <= tolerance && Math.abs(a.a - b.a) <= tolerance;
  const seed = pixel(image, x, y); if (seed.blocked) return image;
  if (contiguous) {
    const fill = new FloodFill(image);
    // The library walks the region; a separate coverage map leaves source pixels intact.
    fill.colorToRGBA = () => ({ blocked: true }); fill.getColorAtPixel = pixel; fill.isSameColor = matches;
    fill.setColorAtPixel = (_image, _color, px, py) => { visited[py * width + px] = 1; };
    fill.fill(color, x, y, tolerance);
  } else for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) if (matches(seed, pixel(image, px, py))) visited[py * width + px] = 1;
  const result = { width, height, data: data.slice() };
  for (let p = 0; p < visited.length; p++) if (visited[p]) {
    const i = p * 4, alpha = data[i + 3] / 255, nextAlpha = lockAlpha ? alpha : opacity + alpha * (1 - opacity);
    for (let c = 0; c < 3; c++) result.data[i + c] = lockAlpha ? rgb[c] * opacity + data[i + c] * (1 - opacity) : (rgb[c] * opacity + data[i + c] * alpha * (1 - opacity)) / nextAlpha;
    result.data[i + 3] = Math.round(nextAlpha * 255);
  }
  return result;
}

export class RasterPaintHistory {
  constructor(image) { checkPaintImage(image); this.image = image; this.past = []; this.future = []; this.changed = false; }
  replace(image) {
    checkPaintImage(image);
    if (image.width !== this.image.width || image.height !== this.image.height) throw new Error("The painted layer size changed.");
    if (!image.data.some((value, index) => value !== this.image.data[index])) return false;
    this.past.push({ before: this.image, after: image, changedBefore: this.changed }); this.image = image; this.future = []; this.changed = true;
    while (this.past.length > 1 && (this.past.length > 40 || (this.past.length + 1) * image.data.byteLength > bytesLimit)) this.past.shift();
    return true;
  }
  undo(redo = false) {
    const from = redo ? this.future : this.past, to = redo ? this.past : this.future, step = from.pop();
    if (!step) return;
    this.image = redo ? step.after : step.before; this.changed = redo || step.changedBefore; to.push(step);
  }
}

export function constrainGradient(start, end, shift) {
  if (!shift) return end;
  const distance = Math.hypot(end.x - start.x, end.y - start.y), angle = Math.round(Math.atan2(end.y - start.y, end.x - start.x) / (Math.PI / 4)) * Math.PI / 4;
  return { x: start.x + Math.cos(angle) * distance, y: start.y + Math.sin(angle) * distance };
}
