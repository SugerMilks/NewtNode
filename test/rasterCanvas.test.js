import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { initializeCanvas, readPsd } from "ag-psd";
import { canvasSizeRect, reframeRasterCanvas, fitRasterCrop, dragRasterCrop } from "../src/rasterCanvas.js";
import { validateLayerDocument, rasterLayerPositionLimit } from "../src/imageLayers.js";
import { translateRasterLayers } from "../src/rasterLayerSelection.js";
import { RasterEditorHistory, editorHistorySnapshot } from "../src/rasterEditorHistory.js";
import { createLayersService } from "../server/image-layers.js";
import { renderLayersPsd } from "../server/image-layers-psd.js";
import { fetchJsonApi } from "../src/api/newtApi.js";

const layer = { id: "photo", name: "Photo", url: "/uploads/photo.png", x: 0, y: 0, width: 800, height: 450, opacity: 1, visible: true, locked: false };
const document = { id: "canvas", name: "Composition", width: 800, height: 450, sourceUrl: layer.url, layers: [layer] };

test("Crop retains source pixels, masks, transforms, folder membership and hidden/locked layers", () => {
  const original = { ...document, folders: [{ id: "folder", name: "Original", locked: true, visible: false }], layers: [
    { ...layer, folderId: "folder", locked: true, visible: false },
    { ...layer, id: "subject", x: 200, y: 50, width: 150, height: 200, rotation: 15, maskUrl: "/uploads/mask.png", maskEnabled: true, blendMode: "multiply", adjustments: { hue: 5 } }
  ] };
  const copy = structuredClone(original), cropped = reframeRasterCanvas(original, { x: 100, y: 50, width: 400, height: 300 }, true);
  assert.deepEqual(original, copy); assert.equal(cropped.width, 400); assert.equal(cropped.height, 300);
  assert.deepEqual(cropped.folders, original.folders);
  for (const [i, item] of cropped.layers.entries()) assert.deepEqual(item, { ...original.layers[i], x: original.layers[i].x - 100, y: original.layers[i].y - 50 });
  assert.deepEqual(reframeRasterCanvas(cropped, { x: -100, y: -50, width: 800, height: 450 }), original);
});

test("All nine canvas anchors shift every layer, without resizing pixels", () => {
  for (let anchor = 0; anchor < 9; anchor++) for (const [width, height] of [[1000, 650], [600, 250]]) {
    const rect = canvasSizeRect(document, width, height, anchor), result = reframeRasterCanvas(document, rect);
    assert.equal(result.layers[0].x, (width - 800) * (anchor % 3) / 2 || 0);
    assert.equal(result.layers[0].y, (height - 450) * Math.floor(anchor / 3) / 2 || 0);
    assert.equal(result.layers[0].width, 800); assert.equal(result.layers[0].height, 450);
  }
});

test("Tiny crops keep distant layers editable, with bounded positions and unchanged render budgets", () => {
  const cropped = reframeRasterCanvas(document, { x: 799, y: 449, width: 1, height: 1 }, true);
  assert.equal(validateLayerDocument(cropped).layers[0].x, -799);
  assert.equal(translateRasterLayers(cropped, [layer.id], 10, 10)[0].x, -789);
  assert.throws(() => reframeRasterCanvas(document, { x: -1, y: 0, width: 50, height: 50 }, true));
  assert.throws(() => reframeRasterCanvas(document, { x: 0, y: 0, width: .5, height: 50 }));
  for (const size of [0, -1, Infinity, NaN, 8193]) assert.throws(() => reframeRasterCanvas(document, { x: 0, y: 0, width: size, height: 50 }));
  assert.throws(() => reframeRasterCanvas(document, { x: 0, y: 0, width: 8192, height: 8192 }));
  assert.throws(() => reframeRasterCanvas(document, { x: -rasterLayerPositionLimit - 1, y: 0, width: 10, height: 10 }));
  assert.throws(() => canvasSizeRect(document, 100, 100, 9));
});

test("Crop handles constrain movement and aspect ratios inside the image", () => {
  const rect = { x: 100, y: 50, width: 400, height: 300 };
  assert.deepEqual(dragRasterCrop(rect, "move", -200, 1000, document), { ...rect, x: 0, y: 150 });
  assert.deepEqual(dragRasterCrop(rect, "nw", 30, 25, document), { x: 130, y: 75, width: 370, height: 275 });
  assert.deepEqual(dragRasterCrop(rect, "se", 1000, 1000, document), { x: 100, y: 50, width: 700, height: 400 });
  for (const ratio of [1, 16 / 9, 9 / 16]) {
    const fitted = fitRasterCrop({ x: 0, y: 0, width: 800, height: 450 }, document, ratio);
    assert.ok(Math.abs(fitted.width - fitted.height * ratio) <= 1);
    for (const corner of ["nw", "ne", "sw", "se"]) for (const dx of [-10000, -20, 20, 10000]) {
      const result = dragRasterCrop(fitted, corner, dx, dx, document, ratio);
      assert.ok(result.x >= 0 && result.y >= 0 && result.x + result.width <= 800 && result.y + result.height <= 450);
      assert.ok(Math.abs(result.width - result.height * ratio) <= 1);
    }
  }
});

test("One history entry restores dimensions, layers and selection together", () => {
  const history = new RasterEditorHistory(), next = reframeRasterCanvas(document, { x: 100, y: 50, width: 400, height: 300 }, true);
  const before = editorHistorySnapshot(document, document.layers, [], [layer.id]);
  const after = editorHistorySnapshot(next, next.layers, [], [layer.id]);
  history.resume(before); history.record(before, after);
  assert.deepEqual(history.undo(), before); assert.deepEqual(history.undo(true), after);
});

test("PNG clips to the canvas while PSD retains full off-canvas layer pixels and masks", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newt-canvas-")); t.after(() => rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, "photo.png"), mask = path.join(directory, "mask.png");
  const pixels = await sharp({ create: { width: 80, height: 40, channels: 4, background: "#c03050" } }).png().toBuffer();
  await writeFile(file, pixels); await writeFile(mask, await sharp({ create: { width: 80, height: 40, channels: 4, background: "white" } }).png().toBuffer());
  let sequence = 0;
  const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }), createTarget: async (_ctx, name, ext) => {
    const fileName = `${++sequence}-${name}${ext}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` };
  } });
  const small = { ...document, width: 80, height: 40, layers: [{ ...layer, width: 80, height: 40, maskUrl: "/uploads/mask.png", maskEnabled: true }] };
  initializeCanvas(() => { throw new Error("No canvas required"); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));
  for (const rect of [{ x: 70, y: 30, width: 5, height: 5 }, canvasSizeRect(small, 100, 60)]) {
    const changed = reframeRasterCanvas(small, rect), { document: saved } = await service.save({ document: changed });
    const png = await sharp(await readFile(path.join(directory, path.basename(saved.items[0].url)))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(png.info.width, rect.width); assert.equal(png.info.height, rect.height);
    assert.equal(saved.layers[0].url, layer.url); assert.equal(saved.layers[0].width, 80);
    const output = path.join(directory, `result-${rect.width}.psd`); await renderLayersPsd(changed, [file], output, [mask]);
    const psd = readPsd(await readFile(output), { useImageData: true, skipThumbnail: true });
    assert.equal(psd.width, rect.width); assert.equal(psd.height, rect.height);
    assert.equal(psd.children[0].left, -rect.x); assert.equal(psd.children[0].top, -rect.y);
    assert.equal(psd.children[0].imageData.width, 80); assert.equal(psd.children[0].imageData.height, 40);
    assert.equal(psd.children[0].mask.left, -rect.x);
    assert.deepEqual(Buffer.from(psd.imageData.data), png.data);
    if (rect.width === 100) { assert.equal(png.data[3], 0); assert.equal(png.data[(30 * 100 + 50) * 4 + 3], 255); }
  }
  assert.deepEqual(await readFile(file), pixels);
});

test("Old backend cannot save crops with out-of-range retained layers", async t => {
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (_url, options) => { if (options?.method === "POST") writes++; return Response.json({ routes: { imageLayers: true, imageLayersPsd: true } }); });
  const cropped = reframeRasterCanvas(document, { x: 799, y: 449, width: 1, height: 1 }, true);
  for (const path of ["image-layers-save", "image-layers-psd"]) await assert.rejects(fetchJsonApi(`/api/node/${path}`, { method: "POST", body: JSON.stringify({ document: cropped }) }), error => error.noSubmission && /retained layers/.test(error.message));
  assert.equal(writes, 0);
});
