export const maskPenPointLimit = 256;
const validPoint = point => point && Number.isFinite(point.x) && Number.isFinite(point.y) && Math.abs(point.x) <= 1e6 && Math.abs(point.y) <= 1e6;

export function traceMaskPen(context, points, closed = false) {
  if (!Array.isArray(points) || points.length > maskPenPointLimit || points.some(point => !validPoint(point) || point.in && !validPoint(point.in) || point.out && !validPoint(point.out)))
    throw new Error("Invalid pen mask path.");
  if (points.length < (closed ? 3 : 2)) return false;
  context.beginPath(); context.moveTo(points[0].x, points[0].y);
  const segment = (a, b) => {
    if (a.out || b.in) { const from = a.out || a, to = b.in || b; context.bezierCurveTo(from.x, from.y, to.x, to.y, b.x, b.y); }
    else context.lineTo(b.x, b.y);
  };
  for (let i = 1; i < points.length; i++) segment(points[i - 1], points[i]);
  if (closed) { segment(points.at(-1), points[0]); context.closePath(); }
  return true;
}

// Unfinished paths keep lightweight point history separate from committed mask pixels.
export class RasterMaskPen {
  constructor() { this.cancel(); }
  cancel() { this.points = []; this.past = []; this.future = []; this.stroke = null; this.active = false; }
  begin(point) {
    if (!validPoint(point)) throw new Error("Invalid pen mask point.");
    if (this.stroke) return false;
    if (this.points.length >= maskPenPointLimit) throw new Error("This pen path is full. Close it before starting another path.");
    const last = this.points.at(-1);
    if (last && Math.hypot(last.x - point.x, last.y - point.y) < .01) return false;
    this.stroke = { before: this.points }; this.active = true;
    this.points = [...this.points, { x: point.x, y: point.y }]; return true;
  }
  curve(point) {
    if (!this.stroke) return;
    const anchor = this.points.at(-1), incoming = { x: 2 * anchor.x - point.x, y: 2 * anchor.y - point.y };
    if (!validPoint(point) || !validPoint(incoming)) throw new Error("Invalid pen mask handle.");
    this.points = [...this.points.slice(0, -1), { x: anchor.x, y: anchor.y, in: incoming, out: { x: point.x, y: point.y } }];
  }
  finish() {
    if (!this.stroke) return;
    this.past = [...this.past.slice(-(maskPenPointLimit - 1)), { before: this.stroke.before, after: this.points }];
    this.future = []; this.stroke = null;
  }
  undo(redo = false) {
    if (this.stroke) return;
    const from = redo ? this.future : this.past, to = redo ? this.past : this.future, entry = from.pop();
    if (entry) { this.points = redo ? entry.after : entry.before; to.push(entry); }
  }
}
