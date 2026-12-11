export const maskPixelLimit = 24000000;
const historyBytes = 64 * 1024 * 1024;

export const layerMaskStyle = layer => layer.maskUrl && layer.maskEnabled !== false ? {
  maskImage: `url("${layer.maskUrl}")`, maskMode: "luminance", maskSize: "100% 100%", maskRepeat: "no-repeat"
} : {};

// Copy-on-write grayscale planes keep mask history independent of image pixels.
export class RasterMaskPixels {
  constructor(width, height, mask, enabled = true) {
    if (![width, height].every(n => Number.isInteger(n) && n > 0) || width * height > maskPixelLimit || mask && mask.length !== width * height)
      throw new Error("Mask editing supports layers up to 24 megapixels.");
    this.width = width; this.height = height;
    this.state = { mask: mask?.slice() || new Uint8ClampedArray(width * height).fill(255), exists: Boolean(mask), enabled, changed: false };
    this.past = []; this.future = []; this.stroke = null;
  }
  commit(next, before = this.state) {
    if (next === before) return;
    this.state = next; this.past.push({ before, after: next }); this.future = [];
    const bytes = entry => entry.before.mask !== entry.after.mask ? this.width * this.height * 2 : 0;
    let used = this.past.reduce((sum, item) => sum + bytes(item), 0);
    while (this.past.length > 1 && (used > historyBytes || this.past.length > 40)) used -= bytes(this.past.shift());
  }
  undo(redo = false) {
    if (this.stroke) return;
    const from = redo ? this.future : this.past, to = redo ? this.past : this.future, entry = from.pop();
    if (entry) { this.state = redo ? entry.after : entry.before; to.push(entry); }
  }
  action(action) {
    const state = this.state;
    if (action === "toggle") this.commit({ ...state, enabled: !state.enabled, changed: true });
    else if (action === "remove") this.commit({ ...state, mask: new Uint8ClampedArray(this.width * this.height).fill(255), exists: false, enabled: true, changed: true });
    else this.commit({ ...state, mask: action === "invert" ? Uint8ClampedArray.from(state.mask, value => 255 - value) : new Uint8ClampedArray(this.width * this.height).fill(255), exists: true, enabled: true, changed: true });
  }
  fill(coverage, { opacity, reveal }) {
    if (this.stroke) return;
    if (!(coverage instanceof Uint8ClampedArray) || coverage.length !== this.width * this.height || !Number.isFinite(opacity) || opacity < 0 || opacity > 1)
      throw new Error("Invalid mask shape coverage.");
    const before = this.state, mask = before.mask.slice();
    let changed = false;
    for (let i = 0; i < mask.length; i++) {
      const amount = Math.round(coverage[i] * opacity) / 255;
      mask[i] = before.mask[i] * (1 - amount) + (reveal ? 255 * amount : 0);
      if (mask[i] !== before.mask[i]) changed = true;
    }
    if (changed) this.commit({ ...before, mask, exists: true, enabled: true, changed: true });
  }
  begin({ size, hardness, opacity, reveal }) {
    this.cancel();
    const before = this.state;
    this.stroke = { before, radius: Math.max(.5, Math.min(500, size / 2)), hardness: Math.max(0, Math.min(1, hardness)), opacity: Math.max(0, Math.min(1, opacity)), reveal,
      coverage: new Uint8ClampedArray(this.width * this.height), last: null };
    this.state = { ...before, mask: before.mask.slice(), exists: true, enabled: true, changed: true };
  }
  dab(point) {
    const s = this.stroke, r = s.radius;
    for (let y = Math.max(0, Math.floor(point.y - r)); y < Math.min(this.height, Math.ceil(point.y + r)); y++) for (let x = Math.max(0, Math.floor(point.x - r)); x < Math.min(this.width, Math.ceil(point.x + r)); x++) {
      const d = Math.hypot(x + .5 - point.x, y + .5 - point.y) / r;
      if (d >= 1) continue;
      const i = y * this.width + x, coverage = Math.round(255 * s.opacity * (d <= s.hardness ? 1 : (1 - d) / (1 - s.hardness)));
      if (coverage <= s.coverage[i]) continue;
      s.coverage[i] = coverage;
      this.state.mask[i] = s.before.mask[i] * (1 - coverage / 255) + (s.reveal ? coverage : 0);
    }
  }
  paint(point) {
    const s = this.stroke;
    if (!s || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    const last = s.last || point, distance = Math.hypot(point.x - last.x, point.y - last.y), steps = Math.max(1, Math.ceil(distance / Math.max(1, s.radius / 4)));
    if (steps > 20000) return;
    for (let n = 1; n <= steps; n++) this.dab({ x: last.x + (point.x - last.x) * n / steps, y: last.y + (point.y - last.y) * n / steps });
    s.last = point;
  }
  finish() {
    const s = this.stroke; if (!s) return;
    this.stroke = null;
    if (this.state.mask.some((value, i) => value !== s.before.mask[i])) this.commit(this.state, s.before);
    else this.state = s.before;
  }
  cancel() { if (this.stroke) this.state = this.stroke.before; this.stroke = null; }
}
