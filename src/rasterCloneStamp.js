import { layerLocalToWorld, layerWorldToLocal } from "./rasterLayerGeometry.js";
import { managedLayerUrl } from "./imageLayers.js";
import { sameRasterLayers } from "./rasterLayerSelection.js";

export const cloneStampPixelLimit = 36000000;
const tileSize = 32;
const historyLimit = 32 * 1024 * 1024;

export function stampPixelToWorld(point, layer, size) {
  return layerLocalToWorld({ x: point.x / size.width, y: point.y / size.height }, layer);
}

export function stampWorldToPixel(point, layer, size) {
  const p = layerWorldToLocal(point, layer);
  return { x: p.x * size.width, y: p.y * size.height };
}

export function applyCloneStamp(layers, target, url) {
  const current = layers.find(layer => layer.id === target.id);
  if (!current || current.locked || !sameRasterLayers([current], [target])) throw new Error("This layer changed. Reopen Clone Stamp before applying edits.");
  if (!managedLayerUrl(url)) throw new Error("The stamped layer could not be saved. Your original layer is unchanged.");
  return layers.map(layer => {
    if (layer.id !== target.id) return layer;
    const { adjustments, text, ...original } = layer;
    return { ...original, url };
  });
}

// Interpolate premultiplied pixels so transparent margins cannot bleed dark RGB.
function sample(source, x, y, out) {
  x -= .5; y -= .5;
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  out.fill(0);
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const px = ix + dx, py = iy + dy;
    if (px < 0 || py < 0 || px >= source.width || py >= source.height) continue;
    const index = (py * source.width + px) * 4;
    const a = source.data[index + 3] / 255 * (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy);
    for (let c = 0; c < 3; c++) out[c] += source.data[index + c] * a;
    out[3] += a;
  }
  if (out[3]) for (let c = 0; c < 3; c++) out[c] /= out[3];
}

export class CloneStampPixels {
  constructor(image) {
    if (!Number.isInteger(image.width) || !Number.isInteger(image.height) || image.width < 1 || image.height < 1 || image.width * image.height > cloneStampPixelLimit || image.data.length !== image.width * image.height * 4)
      throw new Error("This layer is too large for Clone Stamp (36 megapixels maximum).");
    this.image = image;
    this.past = []; this.future = []; this.stroke = null; this.changed = false;
  }

  begin({ source, map, size = 40, hardness = .75, opacity = 1, lockAlpha = false }) {
    if (this.stroke) this.cancel();
    this.stroke = { source, map, radius: Math.max(.5, Math.min(250, size / 2)), hardness: Math.max(0, Math.min(1, hardness)), opacity: Math.max(0, Math.min(1, opacity)), lockAlpha, tiles: new Map(), last: null, tail: null, carry: 0 };
  }

  tile(x, y) {
    const s = this.stroke, tx = Math.floor(x / tileSize) * tileSize, ty = Math.floor(y / tileSize) * tileSize, key = `${tx}:${ty}`;
    if (!s.tiles.has(key)) {
      const width = Math.min(tileSize, this.image.width - tx), height = Math.min(tileSize, this.image.height - ty);
      const before = new Uint8ClampedArray(width * height * 4);
      for (let row = 0; row < height; row++) before.set(this.image.data.subarray(((ty + row) * this.image.width + tx) * 4, ((ty + row) * this.image.width + tx + width) * 4), row * width * 4);
      s.tiles.set(key, { x: tx, y: ty, width, height, before, coverage: new Float32Array(width * height) });
    }
    return s.tiles.get(key);
  }

  dab(point) {
    const s = this.stroke, image = this.image, r = s.radius;
    const left = Math.max(0, Math.floor(point.x - r)), top = Math.max(0, Math.floor(point.y - r));
    const right = Math.min(image.width, Math.ceil(point.x + r)), bottom = Math.min(image.height, Math.ceil(point.y + r));
    if (right <= left || bottom <= top) return;
    const old = this.dirty;
    this.dirty = old ? { left: Math.min(old.left, left), top: Math.min(old.top, top), right: Math.max(old.right, right), bottom: Math.max(old.bottom, bottom) } : { left, top, right, bottom };
    const color = new Float64Array(4);
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
      const distance = Math.hypot(x + .5 - point.x, y + .5 - point.y) / r;
      if (distance >= 1) continue;
      const coverage = s.opacity * (distance <= s.hardness ? 1 : (1 - distance) / (1 - s.hardness));
      const i = (y * image.width + x) * 4;
      if (!coverage || (s.lockAlpha && !image.data[i + 3])) continue;
      const p = s.map({ x: x + .5, y: y + .5 });
      sample(s.source, p.x, p.y, color);
      if (!color[3]) continue;
      const tile = this.tile(x, y), pixel = (y - tile.y) * tile.width + x - tile.x, index = pixel * 4;
      if (coverage <= tile.coverage[pixel]) continue;
      tile.coverage[pixel] = coverage;
      const alpha = color[3] * coverage, originalAlpha = tile.before[index + 3] / 255;
      const resultAlpha = s.lockAlpha ? originalAlpha : alpha + originalAlpha * (1 - alpha);
      for (let c = 0; c < 3; c++) image.data[i + c] = s.lockAlpha
        ? color[c] * alpha + tile.before[index + c] * (1 - alpha)
        : (color[c] * alpha + tile.before[index + c] * originalAlpha * (1 - alpha)) / resultAlpha;
      image.data[i + 3] = s.lockAlpha ? tile.before[index + 3] : resultAlpha * 255;
    }
  }

  paint(point) {
    const s = this.stroke;
    if (!s || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    if (!s.last) { this.dab(point); s.last = point; s.tail = point; return; }
    const dx = point.x - s.last.x, dy = point.y - s.last.y, length = Math.hypot(dx, dy), spacing = Math.max(1, s.radius / 4);
    // Bound extreme pointer jumps while preserving continuous ordinary strokes.
    if (length / spacing > 20000) return;
    let distance = spacing - s.carry;
    for (; distance <= length; distance += spacing) this.dab({ x: s.last.x + dx * distance / length, y: s.last.y + dy * distance / length });
    s.carry = (s.carry + length) % spacing;
    s.last = point; s.tail = point;
  }

  finish() {
    const s = this.stroke; if (!s) return;
    if (s.tail) this.dab(s.tail);
    const tiles = [];
    for (const tile of s.tiles.values()) {
      const after = new Uint8ClampedArray(tile.before.length);
      for (let row = 0; row < tile.height; row++) after.set(this.image.data.subarray(((tile.y + row) * this.image.width + tile.x) * 4, ((tile.y + row) * this.image.width + tile.x + tile.width) * 4), row * tile.width * 4);
      if (after.some((value, index) => value !== tile.before[index])) {
        const { coverage: _coverage, ...patch } = tile;
        tiles.push({ ...patch, after });
      }
    }
    this.stroke = null;
    if (!tiles.length) return;
    this.past.push({ tiles, changedBefore: this.changed }); this.future = []; this.changed = true;
    let bytes = this.past.reduce((sum, entry) => sum + entry.tiles.reduce((n, tile) => n + tile.before.byteLength * 2, 0), 0);
    while (this.past.length > 1 && (this.past.length > 40 || bytes > historyLimit)) {
      bytes -= this.past.shift().tiles.reduce((n, tile) => n + tile.before.byteLength * 2, 0);
    }
  }

  restore(tiles, key) {
    for (const tile of tiles) for (let row = 0; row < tile.height; row++) this.image.data.set(tile[key].subarray(row * tile.width * 4, (row + 1) * tile.width * 4), ((tile.y + row) * this.image.width + tile.x) * 4);
    this.dirty = { left: 0, top: 0, right: this.image.width, bottom: this.image.height };
  }
  cancel() { if (this.stroke) this.restore(this.stroke.tiles.values(), "before"); this.stroke = null; }
  undo(redo = false) {
    if (this.stroke) return;
    const from = redo ? this.future : this.past, to = redo ? this.past : this.future, entry = from.pop();
    if (!entry) return;
    this.restore(entry.tiles, redo ? "after" : "before"); this.changed = redo || entry.changedBefore; to.push(entry);
  }
}
