import test from "node:test";
import assert from "node:assert/strict";
import { RasterMaskPen, maskPenPointLimit, traceMaskPen } from "../src/rasterMaskPen.js";
import { traceMaskShape } from "../src/rasterMaskCanvas.js";

const anchor = (pen, x, y, handle) => { pen.begin({ x, y }); if (handle) pen.curve(handle); pen.finish(); };
const recorder = () => {
  const calls = [], context = Object.fromEntries(["beginPath", "moveTo", "lineTo", "bezierCurveTo", "closePath"].map(key => [key, (...args) => calls.push([key, ...args])]));
  return { calls, context };
};

test("Pen traces straight segments and native Bezier handles, including the closing curve", () => {
  const { calls, context } = recorder();
  const points = [{ x: 0, y: 0, in: { x: -5, y: 3 } }, { x: 10, y: 0 }, { x: 10, y: 10, in: { x: 15, y: 10 }, out: { x: 5, y: 10 } }];
  assert.equal(traceMaskPen(context, points), true);
  assert.deepEqual(calls, [["beginPath"], ["moveTo", 0, 0], ["lineTo", 10, 0], ["bezierCurveTo", 10, 0, 15, 10, 10, 10]]);
  calls.length = 0;
  assert.equal(traceMaskShape(context, "pen", points), true);
  assert.deepEqual(calls.slice(-2), [["bezierCurveTo", 5, 10, -5, 3, 0, 0], ["closePath"]]);
  calls.length = 0;
  assert.equal(traceMaskPen(context, points.slice(0, 2), true), false);
  assert.equal(traceMaskPen(context, points.slice(0, 1)), false);
  assert.deepEqual(calls, []);
  assert.equal(traceMaskShape(context, "pen", [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }]), true);
  assert.deepEqual(calls.slice(-2), [["lineTo", 0, 0], ["closePath"]]);
});

test("Pen anchors and dragged handles have immutable, per-point undo and redo", () => {
  const pen = new RasterMaskPen();
  anchor(pen, 10, 20);
  const first = pen.points;
  pen.begin({ x: 30, y: 40 }); pen.curve({ x: 50, y: 45 });
  const initialCurve = pen.points;
  pen.curve({ x: 60, y: 50 }); pen.finish();
  const curve = pen.points;
  assert.deepEqual(first, [{ x: 10, y: 20 }]);
  assert.deepEqual(initialCurve[1], { x: 30, y: 40, in: { x: 10, y: 35 }, out: { x: 50, y: 45 } });
  assert.deepEqual(curve[1], { x: 30, y: 40, in: { x: 0, y: 30 }, out: { x: 60, y: 50 } });
  assert.equal(pen.past.length, 2);
  pen.undo(); assert.equal(pen.points, first);
  pen.undo(true); assert.equal(pen.points, curve);
  pen.undo(); pen.undo(); pen.undo(); assert.deepEqual(pen.points, []);
  assert.equal(pen.active, true, "an empty draft still owns Undo until explicitly canceled");
  pen.undo(true); assert.equal(pen.points, first);
  anchor(pen, 70, 80); assert.equal(pen.future.length, 0);
  pen.cancel(); assert.deepEqual([pen.points, pen.past, pen.future], [[], [], []]); assert.equal(pen.active, false);
});

test("Unfinished gestures do not enter history, and duplicate anchors are no-ops", () => {
  const pen = new RasterMaskPen();
  pen.begin({ x: 10, y: 20 }); pen.curve({ x: 15, y: 25 });
  assert.equal(pen.begin({ x: 30, y: 40 }), false);
  pen.undo(); assert.equal(pen.points.length, 1); assert.equal(pen.past.length, 0);
  pen.finish(); pen.finish(); assert.equal(pen.past.length, 1);
  assert.equal(pen.begin({ x: 10.001, y: 20.001 }), false); pen.finish(); assert.equal(pen.past.length, 1);
  pen.curve({ x: 40, y: 60 }); assert.equal(pen.points[0].out.x, 15);
  pen.begin({ x: 30, y: 40 }); pen.cancel(); pen.finish();
  assert.deepEqual(pen.points, []); assert.equal(pen.past.length, 0); assert.equal(pen.stroke, null);
});

test("Pen paths reject non-finite geometry and keep point counts bounded", () => {
  const { context } = recorder(), pen = new RasterMaskPen();
  for (const point of [null, { x: NaN, y: 0 }, { x: 0, y: Infinity }, { x: 1e6 + 1, y: 0 }]) {
    assert.throws(() => pen.begin(point), /pen mask point/);
    assert.throws(() => traceMaskPen(context, [point]), /pen mask path/);
  }
  assert.throws(() => traceMaskPen(context, [{ x: 0, y: 0, in: { x: NaN, y: 0 } }]), /pen mask path/);
  assert.throws(() => traceMaskPen(context, [{ x: 0, y: 0, out: { x: 0, y: Infinity } }]), /pen mask path/);
  assert.throws(() => traceMaskPen(context, null), /pen mask path/);
  pen.begin({ x: 1e6, y: 0 }); assert.throws(() => pen.curve({ x: -1e6, y: 0 }), /pen mask handle/); pen.cancel();
  for (let i = 0; i < maskPenPointLimit; i++) anchor(pen, i, i);
  assert.equal(pen.past.length, maskPenPointLimit);
  assert.throws(() => pen.begin({ x: 300, y: 300 }), /path is full/);
  assert.throws(() => traceMaskPen(context, [...pen.points, { x: 300, y: 300 }]), /pen mask path/);
  assert.equal(traceMaskPen(context, pen.points, true), true);
  pen.undo(); anchor(pen, 300, 300); assert.equal(pen.points.length, maskPenPointLimit);
});
