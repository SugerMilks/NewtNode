import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { initializeCanvas, readPsd } from "ag-psd";
import { validateLayerDocument } from "../src/imageLayers.js";
import { flipRasterSelection, sizeRasterSelection } from "../src/rasterLayerTransforms.js";
import { sameRasterLayers, resizeRasterSelection, rotateRasterSelection, rasterSelectionBounds } from "../src/rasterLayerSelection.js";
import { layerLocalToWorld, layerWorldToLocal } from "../src/rasterLayerGeometry.js";
import { stampPixelToWorld, stampWorldToPixel } from "../src/rasterCloneStamp.js";
import { rasterLayerEditPoint } from "../src/rasterLayerEdit.js";
import { rasterBlurEdges } from "../src/rasterLayerAdjustments.js";
import { insertLayerSeparation } from "../src/rasterLayerSeparation.js";
import { createLayersService, raster, transformedLayerPixels } from "../server/image-layers.js";
import { renderLayersPsd } from "../server/image-layers-psd.js";
import { imageLayersApi } from "../src/api/newtApi.js";

const layer = { id: "a", name: "Photo", url: "/uploads/photo.png", x: 100, y: 80, width: 200, height: 120, rotation: 30, opacity: 1, visible: true, locked: false };
const document = { id: "doc", width: 800, height: 600, layers: [layer] };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);

test("Flip metadata is bounded, optional for legacy projects, and participates in history", () => {
  assert.equal(validateLayerDocument(document).layers[0].flipX, undefined);
  for (const value of ["true", 1, null, [], {}]) assert.throws(() => validateLayerDocument({ ...document, layers: [{ ...layer, flipX: value }] }), /flip/);
  const next = flipRasterSelection(document, [layer.id], "x");
  assert.equal(next[0].flipX, true); assert.equal(next[0].url, layer.url); assert.equal(next[0].rotation, 30);
  assert.equal(sameRasterLayers(document.layers, next), false);
  assert.ok(sameRasterLayers(document.layers, flipRasterSelection({ ...document, layers: next }, [layer.id], "x")));
  assert.throws(() => flipRasterSelection(document, [layer.id], "z"));
});

test("Single-layer flips use local axes; grouped flips reflect positions and rotation while respecting inherited locks", () => {
  const doc = { ...document, folders: [{ id: "locked", name: "Locked", locked: true }], layers: [layer, { ...layer, id: "b", x: 420, rotation: -20 }, { ...layer, id: "c", folderId: "locked", x: 650 }] };
  const ids = ["a", "b", "c"], bounds = rasterSelectionBounds(doc.layers, ids, doc.folders);
  for (const axis of ["x", "y"]) {
    const next = flipRasterSelection(doc, ids, axis), size = axis === "x" ? "width" : "height";
    for (let i = 0; i < 2; i++) {
      const before = layerLocalToWorld({ x: .2, y: .3 }, doc.layers[i]), after = layerLocalToWorld({ x: .2, y: .3 }, next[i]);
      assert.ok(Math.abs(after[axis] - (2 * bounds[axis] + bounds[size] - before[axis])) <= .5);
      near(after[axis === "x" ? "y" : "x"], before[axis === "x" ? "y" : "x"]);
    }
    assert.deepEqual(next[2], doc.layers[2]);
  }
});

test("Stretching preserves opposite corners or the Option center and respects size limits", () => {
  for (const flipX of [false, true]) for (const corner of ["nw", "ne", "se", "sw", "n", "s", "e", "w"]) for (const center of [false, true]) {
    const original = { ...layer, flipX }, doc = { ...document, layers: [original] };
    const [next] = resizeRasterSelection(doc, [layer.id], corner, 40, 20, center, false);
    assert.equal(next.flipX || false, flipX); assert.equal(next.rotation, 30); assert.equal(next.url, original.url);
    if (center) { assert.ok(Math.abs(next.x + next.width / 2 - 200) <= .5); assert.ok(Math.abs(next.y + next.height / 2 - 140) <= .5); }
    else {
      const point = { x: corner.includes("w") ? 1 : corner.includes("e") ? 0 : .5, y: corner.includes("n") ? 1 : corner.includes("s") ? 0 : .5 };
      const before = layerLocalToWorld(point, { ...original, flipX: false }), after = layerLocalToWorld(point, { ...next, flipX: false });
      assert.ok(Math.hypot(after.x - before.x, after.y - before.y) <= .71);
    }
  }
  const plain = { ...document, layers: [{ ...layer, rotation: 0 }] };
  const [wide] = resizeRasterSelection(plain, [layer.id], "e", 60, 0, false, false);
  assert.equal(wide.width, 260); assert.equal(wide.height, 120); assert.equal(wide.x, 100);
  const [bounded] = resizeRasterSelection(plain, [layer.id], "se", 1e6, 1e6, true, false);
  assert.ok(bounded.width <= 8192 && bounded.height <= 8192 && bounded.width * bounded.height <= 36000000);
});

test("Numeric dimensions preserve the center and optional ratio; quarter turns preserve source settings", () => {
  let [next] = sizeRasterSelection(document, [layer.id], "width", 300, false);
  assert.equal(next.width, 300); assert.equal(next.height, 120); assert.equal(next.x, 50); assert.equal(next.y, 80);
  [next] = sizeRasterSelection(document, [layer.id], "width", 300, true);
  assert.equal(next.height, 180); assert.equal(next.y, 50);
  assert.equal(rotateRasterSelection(document, [layer.id], 90)[0].rotation, 120);
  for (const value of [0, 8193, NaN, 1.5]) assert.throws(() => sizeRasterSelection(document, [layer.id], "width", value));
  assert.throws(() => sizeRasterSelection(document, [layer.id], "height", 8192, true));
});

test("Brushes, masks, AI guides, and clone sampling invert the complete flipped, rotated, stretched transform", () => {
  for (const flipX of [false, true]) for (const flipY of [false, true]) for (const rotation of [0, 30, 90, -123]) {
    const target = { ...layer, width: 260, height: 75, flipX, flipY, rotation }, local = { x: .2, y: .7 };
    const world = layerLocalToWorld(local, target), back = layerWorldToLocal(world, target);
    near(back.x, local.x); near(back.y, local.y);
    const mark = rasterLayerEditPoint(23 + world.x * 1.7, 45 + world.y * 1.7, target, { left: 23, top: 45 }, 1.7);
    near(mark.x, local.x); near(mark.y, local.y);
    const size = { width: 400, height: 240 }, pixels = stampWorldToPixel(world, target, size), roundtrip = stampPixelToWorld(pixels, target, size);
    near(pixels.x, 80); near(pixels.y, 168); near(roundtrip.x, world.x); near(roundtrip.y, world.y);
  }
});

test("Flip swaps the correct blur edge, and separated children inherit transforms without altering sources", () => {
  const target = { ...layer, x: 0, y: 0, rotation: 0, flipX: true, flipY: true };
  const edges = rasterBlurEdges(target, document);
  assert.equal(edges.left, false); assert.equal(edges.right, true); assert.equal(edges.top, false); assert.equal(edges.bottom, true);
  const result = { id: "parts", width: 200, height: 120, layers: ["one", "two"].map(id => ({ ...layer, id, x: 0, y: 0, rotation: 0 })),
    layerSeparation: { sourceUrl: target.url, sourceOpacity: 1, alphaProtected: true } };
  const separated = insertLayerSeparation({ ...document, layers: [target] }, target, result, "folder");
  for (const child of separated.layers) { assert.equal(child.flipX, true); assert.equal(child.flipY, true); }
});

test("PNG and PSD match flips, anisotropic scaling, rotation, masks and off-canvas pixels without changing originals", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newt-transform-")); t.after(() => rm(directory, { recursive: true, force: true }));
  const width = 12, height = 8, raw = Buffer.alloc(width * height * 4), gray = Buffer.alloc(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4; raw[i] = x * 20; raw[i + 1] = y * 30; raw[i + 2] = 60; raw[i + 3] = y < 4 ? 255 : 128; gray[y * width + x] = x < 4 ? 0 : 255;
  }
  const source = await sharp(raw, { raw: { width, height, channels: 4 } }).png().toBuffer(), mask = await sharp(gray, { raw: { width, height, channels: 1 } }).png().toBuffer();
  const file = path.join(directory, "photo.png"), maskPath = path.join(directory, "mask.png"); await writeFile(file, source); await writeFile(maskPath, mask);
  for (const flipX of [false, true]) for (const flipY of [false, true]) {
    const pixels = await transformedLayerPixels(await raster(source), { ...layer, x: 0, y: 0, width, height, rotation: 0, flipX, flipY });
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, j = ((flipY ? height - y - 1 : y) * width + (flipX ? width - x - 1 : x)) * 4;
      assert.deepEqual(pixels.data.subarray(i, i + 4), raw.subarray(j, j + 4));
    }
  }
  let seq = 0;
  const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }), createTarget: async (_ctx, name, ext) => {
    const fileName = `${++seq}-${name}${ext}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` };
  } });
  initializeCanvas(() => { throw new Error("No canvas required"); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));
  for (const rotation of [0, 90, 31]) {
    const target = { ...layer, x: -2, y: 3, width: 24, height: 10, rotation, flipX: true, flipY: true, maskUrl: "/uploads/mask.png", maskEnabled: true };
    const doc = { ...document, width: 40, height: 30, layers: [target] }, { document: saved } = await service.save({ document: doc });
    assert.deepEqual(saved.layers, validateLayerDocument(doc).layers);
    const png = await sharp(await readFile(path.join(directory, path.basename(saved.items[0].url)))).ensureAlpha().raw().toBuffer();
    const output = path.join(directory, `transform-${rotation}.psd`); await renderLayersPsd(doc, [file], output, [maskPath]);
    const psd = readPsd(await readFile(output), { useImageData: true, skipThumbnail: true });
    // PSD's 8-bit white-matted composite rounds translucent RGB; compare visible contribution.
    for (let i = 0; i < png.length; i += 4) {
      assert.equal(psd.imageData.data[i + 3], png[i + 3]);
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(psd.imageData.data[i + c] - png[i + c]) * png[i + 3] / 255 <= 2);
    }
    const expected = await transformedLayerPixels(await raster(source), target), native = psd.children[0];
    assert.deepEqual(Buffer.from(native.imageData.data), expected.data);
    assert.equal(native.left, expected.x); assert.equal(native.top, expected.y);
    assert.ok(native.mask); assert.equal(native.mask.left, native.left); assert.equal(native.mask.top, native.top);
  }
  assert.deepEqual(await readFile(file), source); assert.deepEqual(await readFile(maskPath), mask);
});

test("Older servers reject flipped saves and PSD exports before any write", async t => {
  let posts = 0;
  t.mock.method(globalThis, "fetch", async (_url, options) => { if (options?.method === "POST") posts++; return Response.json({ routes: { imageLayers: true, imageLayersPsd: true, imageLayersRotation: true } }); });
  const doc = { ...document, layers: [{ ...layer, flipX: true }] };
  for (const run of [() => imageLayersApi.save({ document: doc }), () => imageLayersApi.exportPsd({ document: doc })]) await assert.rejects(run(), error => error.noSubmission && /flipped layers/.test(error.message));
  assert.equal(posts, 0);
});
