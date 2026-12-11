import test from "node:test";
import assert from "node:assert/strict";
import { bucketPixels, RasterPaintHistory, constrainGradient } from "../src/rasterPaint.js";
import { rasterTextDefaults, validateRasterText, appleMobileFontNames } from "../src/rasterText.js";
import { validateLayerDocument } from "../src/imageLayers.js";
import { sameRasterLayers, duplicateRasterSelection } from "../src/rasterLayerSelection.js";
import { rememberEditorLayerImages, resetEditorLayerImage } from "../src/imageEditor.js";
import { applyCloneStamp } from "../src/rasterCloneStamp.js";
import { textLayerPlacement } from "../src/rasterTextLayer.js";
const pixels = rows => ({ width: rows[0].length, height: rows.length, data: new Uint8ClampedArray(rows.flat(2)) });
const red = [255, 0, 0, 255], white = [255, 255, 255, 255], clear = [0, 0, 0, 0];
const text = { ...rasterTextDefaults, content: "Hello", width: 180, height: 90 };
const layer = { id: "text", name: "Hello", url: "/uploads/text.png", text, x: 100, y: 120, width: 180, height: 90, visible: true, locked: false, opacity: 1 };
const doc = { id: "paint", width: 800, height: 450, sourceUrl: "", layers: [layer] };

test("bucket uses connected regions or all matching pixels without changing the source", () => {
  const image = pixels([[white, red, white], [white, red, white]]), before = image.data.slice();
  const result = bucketPixels(image, { x: 0, y: 0 }, { color: "#0000ff", tolerance: 0 });
  assert.deepEqual([...result.data.slice(0, 4)], [0, 0, 255, 255]);
  assert.deepEqual([...result.data.slice(8, 12)], white); assert.deepEqual(image.data, before);
  const all = bucketPixels(image, { x: 0, y: 0 }, { color: "#0000ff", contiguous: false });
  assert.deepEqual([...all.data.slice(8, 12)], [0, 0, 255, 255]);
});
test("bucket alpha, masks, tolerance, bounds and opacity", () => {
  const image = pixels([[clear, clear, clear], [clear, clear, clear]]);
  const filled = bucketPixels(image, { x: 0, y: 0 }, { color: "#ff0000", opacity: .5 });
  for (let i = 0; i < filled.data.length; i += 4) assert.deepEqual([...filled.data.slice(i, i + 4)], [255, 0, 0, 128]);
  assert.equal(bucketPixels(image, { x: 0, y: 0 }, { color: "#ffffff", lockAlpha: true }), image);
  const masked = bucketPixels(image, { x: 0, y: 0 }, { color: "#ffffff", mask: new Uint8Array([255, 0, 255, 255, 0, 255]) });
  assert.deepEqual([...masked.data.slice(8, 12)], clear, "a hidden mask pixel blocks flood traversal");
  assert.deepEqual([...masked.data.slice(4, 8)], clear);
  assert.equal(bucketPixels(image, { x: -1, y: 0 }, { color: "#ffffff" }), image);
  const varied = pixels([[[20, 20, 20, 128], [24, 24, 24, 128], [255, 255, 255, 255]]]);
  const locked = bucketPixels(varied, { x: 0, y: 0 }, { color: "#ff0000", tolerance: 8, opacity: .5, lockAlpha: true });
  assert.equal(locked.data[7], 128); assert.equal(locked.data[4], 140); assert.deepEqual([...locked.data.slice(8)], white);
});
test("paint history restores alpha and redo, ignores no-ops and snaps gradients", () => {
  const image = pixels([[clear]]), h = new RasterPaintHistory(image);
  assert.equal(h.replace(image), false);
  const fill = bucketPixels(image, { x: 0, y: 0 }, { color: "#ff0000" }); h.replace(fill);
  h.undo(); assert.equal(h.image, image); assert.equal(h.changed, false);
  h.undo(true); assert.equal(h.image, fill); assert.equal(h.changed, true);
  h.undo(); h.replace(bucketPixels(image, { x: 0, y: 0 }, { color: "#ffffff" })); assert.equal(h.future.length, 0);
  const snap = constrainGradient({ x: 0, y: 0 }, { x: 100, y: 4 }, true); assert.equal(snap.y, 0);
});
test("text retains legacy fonts and accepts bounded installed font names without trusting arbitrary metadata", () => {
  assert.ok(appleMobileFontNames.includes("Helvetica Neue")); assert.ok(appleMobileFontNames.length > 100);
  assert.deepEqual(validateRasterText({ ...text, extra: "not persisted" }), text);
  assert.equal(validateRasterText({ ...text, font: "Custom Foundry Display-Bold" }).font, "Custom Foundry Display-Bold");
  for (const change of [{ font: "" }, { font: "x".repeat(201) }, { font: "Bad\nFont" }, { font: 42 }, { font: " padded " }, { size: Infinity }, { content: " " }, { color: "red" }, { bold: "yes" }, { width: 10000 }, { content: "A\n".repeat(31) }, { spacing: -1 }]) assert.throws(() => validateRasterText({ ...text, ...change }));
});
test("editable text survives validation, duplication, serialization and reset; pixel edits rasterize it", () => {
  const normalized = validateLayerDocument(doc); assert.deepEqual(normalized.layers[0].text, text);
  const duplicate = duplicateRasterSelection(doc, [layer.id], () => "copy"); assert.deepEqual(duplicate.layers[1].text, text);
  assert.equal(sameRasterLayers([layer], [{ ...layer, text: { ...text, content: "Different" } }]), false);
  const originals = JSON.parse(JSON.stringify(rememberEditorLayerImages(doc.layers)));
  const painted = applyCloneStamp([layer], layer, "/uploads/painted.png")[0]; assert.equal(painted.text, undefined);
  assert.deepEqual(resetEditorLayerImage(painted, originals), layer);
  const raster = { ...layer }; delete raster.text;
  assert.equal(resetEditorLayerImage({ ...raster, url: "/uploads/later.png", text }, rememberEditorLayerImages([raster])).text, undefined);
});
test("fractional tracking retains the existing saved text contract", () => {
  for (const spacing of [0, .1, 3.7, 100]) {
    const tracked = { ...text, spacing };
    assert.deepEqual(validateRasterText(tracked), tracked);
    const trackedDoc = { ...doc, layers: [{ ...layer, text: tracked }] };
    assert.equal(validateLayerDocument(JSON.parse(JSON.stringify(trackedDoc))).layers[0].text.spacing, spacing);
    assert.equal(duplicateRasterSelection(trackedDoc, [layer.id], () => "copy").layers[1].text.spacing, spacing);
  }
  for (const spacing of [-.1, 100.1, NaN, "3.7"]) assert.throws(() => validateRasterText({ ...text, spacing }));
});
test("tracking expands text bounds without resizing glyphs on new or transformed layers", () => {
  assert.deepEqual(textLayerPlacement({ ...text, width: 360 }, { ...layer, width: 90 }, doc), { x: 100, y: 120, width: 180, height: 90 });
  const placement = textLayerPlacement({ ...text, width: 2000 }, null, doc); assert.equal(placement.width, 2000); assert.equal(placement.height, text.height); assert.equal(placement.x, 0);
  const initial = textLayerPlacement(text, null, doc);
  assert.equal(initial.width, text.width); assert.equal(initial.height, placement.height);
  const scaled = textLayerPlacement({ ...text, width: 2000 }, { ...layer, width: 90, height: 45, rotation: 30 }, doc);
  assert.deepEqual(scaled, { x: 100, y: 120, width: 1000, height: 45 });
});
