import test from "node:test";
import assert from "node:assert/strict";
import { CloneStampPixels, applyCloneStamp, stampPixelToWorld, stampWorldToPixel } from "../src/rasterCloneStamp.js";

function pixels(width = 40, height = 30, color = [0, 0, 255, 255]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(color, i);
  return { width, height, data };
}
const color = (image, x, y) => [...image.data.slice((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];
const options = (source, extra = {}) => ({ source, map: point => point, size: 10, hardness: 1, ...extra });

test("stamp maps native pixels through rotated, nonuniform transforms without clamping", () => {
  const layer = { x: -40, y: 100, width: 200, height: 480, rotation: 37 }, size = { width: 100, height: 120 };
  for (const point of [{ x: 10, y: 30 }, { x: -80, y: 270 }]) {
    const recovered = stampWorldToPixel(stampPixelToWorld(point, layer, size), layer, size);
    assert.ok(Math.abs(recovered.x - point.x) < 1e-9); assert.ok(Math.abs(recovered.y - point.y) < 1e-9);
  }
});
test("stamp copies pixels, interpolates drags, and undoes/redoes a complete stroke", () => {
  const image = pixels(), source = pixels(40, 30, [255, 0, 0, 255]), tool = new CloneStampPixels(image), before = image.data.slice();
  tool.begin(options(source)); tool.paint({ x: 5.5, y: 15.5 }); tool.paint({ x: 35.5, y: 15.5 }); tool.finish();
  for (let x = 5; x <= 35; x++) assert.deepEqual(color(image, x, 15), [255, 0, 0, 255]);
  const after = image.data.slice(); assert.equal(tool.changed, true);
  tool.undo(); assert.deepEqual(image.data, before); assert.equal(tool.changed, false);
  tool.undo(true); assert.deepEqual(image.data, after); assert.equal(tool.changed, true);
  tool.undo(); tool.begin(options(source)); tool.paint({ x: 20, y: 20 }); tool.finish(); assert.equal(tool.future.length, 0);
});
test("locked alpha preserves every edge alpha and all transparent pixels", () => {
  const image = pixels(), source = pixels(40, 30, [230, 90, 10, 128]);
  for (let i = 0; i < image.data.length; i += 4) image.data[i + 3] = i % 256;
  const before = image.data.slice(), tool = new CloneStampPixels(image);
  tool.begin(options(source, { size: 100, lockAlpha: true })); tool.paint({ x: 20, y: 15 }); tool.finish();
  let edited = 0;
  for (let i = 0; i < before.length; i += 4) {
    assert.equal(image.data[i + 3], before[i + 3]);
    if (!before[i + 3]) assert.deepEqual(image.data.slice(i, i + 4), before.slice(i, i + 4));
    else if (image.data[i] !== before[i]) edited++;
  }
  assert.ok(edited > 500);
});
test("alpha is unlocked by default and paints into transparency using source-over", () => {
  const image = pixels(40, 30, [0, 0, 0, 0]), tool = new CloneStampPixels(image);
  tool.begin(options(pixels(40, 30, [255, 60, 10, 128]))); tool.paint({ x: 10.5, y: 10.5 }); tool.finish();
  assert.deepEqual(color(image, 10, 10), [255, 60, 10, 128]);
  tool.undo(); assert.deepEqual(color(image, 10, 10), [0, 0, 0, 0]);
  tool.undo(true); assert.deepEqual(color(image, 10, 10), [255, 60, 10, 128]);
});
test("overlapping dabs do not accumulate opacity within a stroke", () => {
  const image = pixels(), tool = new CloneStampPixels(image), source = pixels(40, 30, [255, 0, 0, 255]);
  tool.begin(options(source, { opacity: .5 }));
  for (let i = 0; i < 10; i++) { tool.paint({ x: 10.5, y: 10.5 }); tool.paint({ x: 11.5, y: 10.5 }); }
  tool.finish(); assert.deepEqual(color(image, 10, 10), [128, 0, 128, 255]);
  tool.begin(options(source, { opacity: .5 })); tool.paint({ x: 10.5, y: 10.5 }); tool.finish();
  assert.deepEqual(color(image, 10, 10), [192, 0, 64, 255]);
});
test("soft brush fades at its edges and cancel restores all touched tiles", () => {
  const image = pixels(), tool = new CloneStampPixels(image), before = image.data.slice();
  tool.begin(options(pixels(40, 30, [255, 0, 0, 255]), { hardness: 0, size: 20 })); tool.paint({ x: 15.5, y: 15.5 });
  assert.equal(color(image, 15, 15)[0], 255); assert.equal(color(image, 20, 15)[0], 128); assert.equal(color(image, 24, 15)[0], 25);
  tool.cancel(); assert.deepEqual(image.data, before); assert.equal(tool.past.length, 0);
});
test("out-of-bounds source never smears or wraps; empty strokes do not create history", () => {
  const image = pixels(), tool = new CloneStampPixels(image), before = image.data.slice();
  tool.begin(options(pixels(), { map: p => ({ x: p.x + 100, y: p.y }) })); tool.paint({ x: 20, y: 15 }); tool.finish();
  assert.deepEqual(image.data, before); assert.equal(tool.past.length, 0); assert.equal(tool.changed, false);
});
test("fractional sampling uses premultiplied alpha without dark fringes", () => {
  const image = pixels(3, 1, [0, 0, 0, 0]), source = pixels(3, 1, [0, 0, 0, 0]); source.data.set([255, 0, 0, 255]);
  const tool = new CloneStampPixels(image);
  tool.begin(options(source, { map: () => ({ x: 1, y: .5 }), lockAlpha: false })); tool.paint({ x: .5, y: .5 }); tool.finish();
  assert.deepEqual(color(image, 0, 0), [255, 0, 0, 128]);
});
test("sampling a stroke snapshot does not feed edited pixels back into its source", () => {
  const image = pixels(40, 1); image.data.set([255, 0, 0, 255], 0);
  const tool = new CloneStampPixels(image), source = { ...image, data: image.data.slice() };
  tool.begin(options(source, { map: p => ({ x: p.x - 1, y: p.y }), size: 1 }));
  tool.paint({ x: 1.5, y: .5 }); tool.paint({ x: 30.5, y: .5 }); tool.finish();
  assert.deepEqual(color(image, 1, 0), [255, 0, 0, 255]); assert.deepEqual(color(image, 2, 0), [0, 0, 255, 255]);
});
test("native layer URL replacement preserves geometry, membership, siblings, and guards stale targets", () => {
  const target = { id: "top", url: "/outputs/before.png", name: "Subject", folderId: "folder", x: 10, y: 20, width: 30, height: 40, rotation: 25, opacity: .8, visible: true, locked: false };
  const layers = [{ ...target, id: "bottom" }, target], result = applyCloneStamp(layers, target, "/uploads/stamped.png");
  assert.equal(result[0], layers[0]); assert.deepEqual(result[1], { ...target, url: "/uploads/stamped.png" });
  assert.throws(() => applyCloneStamp(layers, target, "blob:preview"));
  assert.throws(() => applyCloneStamp(layers.map(layer => ({ ...layer, x: 50 })), target, "/outputs/stamped.png"));
  assert.throws(() => applyCloneStamp([{ ...target, locked: true }], target, "/outputs/stamped.png"));
});
test("history and native pixel sizes are bounded", () => {
  assert.throws(() => new CloneStampPixels({ width: 8000, height: 8000, data: [] }), /36 megapixels/);
  const image = pixels(), tool = new CloneStampPixels(image);
  for (let i = 0; i < 50; i++) { tool.begin(options(pixels(40, 30, [i, 0, 0, 255]))); tool.paint({ x: 10, y: 10 }); tool.finish(); }
  assert.equal(tool.past.length, 40);
});
