import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { initializeCanvas, readPsd } from "ag-psd";
import { RasterMaskPixels, layerMaskStyle } from "../src/rasterLayerMask.js";
import { traceMaskShape, maskShapePointLimit } from "../src/rasterMaskCanvas.js";
import { validateLayerDocument } from "../src/imageLayers.js";
import { sameRasterLayers } from "../src/rasterLayerSelection.js";
import { insertLayerSeparation } from "../src/rasterLayerSeparation.js";
import { readLayerMask, applyLayerMask } from "../server/image-layer-mask.js";
import { createLayersService, transformedLayerPixels } from "../server/image-layers.js";
import { renderLayersPsd } from "../server/image-layers-psd.js";
import { imageLayersApi } from "../src/api/newtApi.js";

initializeCanvas(() => { throw new Error("No canvas required"); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));
const plane = (...values) => new Uint8ClampedArray(values);
test("Shape fills blend antialiased coverage once, preserve originals and use one undo step", () => {
  const original = plane(255, 128, 0, 255), coverage = plane(255, 128, 255, 0), e = new RasterMaskPixels(4, 1, original);
  e.fill(coverage, { opacity: .5, reveal: false });
  assert.deepEqual(e.state.mask, plane(127, 96, 0, 255)); assert.deepEqual(original, plane(255, 128, 0, 255));
  assert.equal(e.past.length, 1); assert.equal(e.state.enabled, true);
  e.undo(); assert.deepEqual(e.state.mask, original); assert.equal(e.state.changed, false);
  e.fill(plane(0, 0, 0, 0), { opacity: 1, reveal: false }); assert.equal(e.future.length, 1);
  e.undo(true); assert.deepEqual(e.state.mask, plane(127, 96, 0, 255)); e.undo();
  e.fill(coverage, { opacity: .5, reveal: true }); assert.deepEqual(e.state.mask, plane(255, 160, 128, 255));
  e.action("toggle"); e.fill(coverage, { opacity: 1, reveal: false }); assert.equal(e.state.enabled, true);
  e.undo(); assert.equal(e.state.enabled, false);
  for (const pixels of [plane(1), [255, 255, 255, 255]]) assert.throws(() => e.fill(pixels, { opacity: 1, reveal: false }), /coverage/);
  for (const opacity of [-1, 2, NaN]) assert.throws(() => e.fill(coverage, { opacity }), /coverage/);
  const blank = new RasterMaskPixels(1, 1); blank.fill(plane(255), { opacity: 0, reveal: false }); assert.equal(blank.state.exists, false); assert.equal(blank.past.length, 0);
});

test("Mask shapes use native paths with reverse drags, Shift constraints and closed lasso bounds", () => {
  const calls = [], context = Object.fromEntries(["beginPath", "moveTo", "lineTo", "rect", "ellipse", "closePath"].map(key => [key, (...args) => calls.push([key, ...args])]));
  const points = [{ x: 50, y: 50 }, { x: 20, y: 40 }];
  assert.equal(traceMaskShape(context, "rectangle", points, true), true);
  assert.deepEqual(calls, [["beginPath"], ["rect", 50, 50, -30, -30], ["closePath"]]);
  calls.length = 0; traceMaskShape(context, "circle", points);
  assert.deepEqual(calls[1], ["ellipse", 35, 45, 15, 5, 0, 0, Math.PI * 2]);
  calls.length = 0; traceMaskShape(context, "lasso", [...points, { x: 25, y: 10 }]);
  assert.deepEqual(calls, [["beginPath"], ["moveTo", 50, 50], ["lineTo", 20, 40], ["lineTo", 25, 10], ["closePath"]]);
  assert.equal(traceMaskShape(context, "lasso", points), false);
  assert.equal(traceMaskShape(context, "rectangle", [points[0], points[0]]), false);
  assert.throws(() => traceMaskShape(context, "invalid", points), /shape/);
  assert.throws(() => traceMaskShape(context, "lasso", Array(maskShapePointLimit + 1).fill(points[0])), /shape/);
  assert.throws(() => traceMaskShape(context, "circle", [{ x: NaN, y: 0 }]), /shape/);
});

test("Mask painting and settings undo without changing original mask pixels", () => {
  const original = plane(255, 128, 0, 255), e = new RasterMaskPixels(4, 1, original);
  e.begin({ size: 1, hardness: 1, opacity: 1, reveal: false }); e.paint({ x: 1.5, y: .5 }); e.finish();
  assert.deepEqual(e.state.mask, plane(255, 0, 0, 255));
  assert.deepEqual(original, plane(255, 128, 0, 255));
  e.undo(); assert.deepEqual(e.state.mask, original); assert.equal(e.state.changed, false);
  e.undo(true); assert.equal(e.state.changed, true);
  e.begin({ size: 1, hardness: 1, opacity: .5, reveal: true }); e.paint({ x: 2.5, y: .5 }); e.finish();
  assert.deepEqual(e.state.mask, plane(255, 0, 128, 255));
  e.action("remove"); assert.equal(e.state.exists, false); e.undo(); assert.equal(e.state.exists, true);
  e.action("toggle"); assert.equal(e.state.enabled, false); e.action("reset"); assert.deepEqual(e.state.mask, plane(255, 255, 255, 255));
  e.action("invert"); assert.deepEqual(e.state.mask, plane(0, 0, 0, 0));
  e.undo(); assert.deepEqual(e.state.mask, plane(255, 255, 255, 255));
  e.undo(true); assert.deepEqual(e.state.mask, plane(0, 0, 0, 0));
});

test("Mask brush paints directly with per-stroke opacity, soft edges and cancellation", () => {
  const e = new RasterMaskPixels(10, 10);
  e.begin({ size: 8, hardness: 1, opacity: .5, reveal: false });
  e.paint({ x: 5.5, y: 5.5 }); e.paint({ x: 5.5, y: 5.5 });
  assert.equal(e.state.mask[55], 127); assert.equal(e.state.mask[54], 127); assert.equal(e.state.mask[0], 255);
  e.finish(); e.undo(); assert.equal(e.state.exists, false); e.undo(true); assert.equal(e.state.mask[55], 127);
  e.begin({ size: 8, hardness: 0, opacity: 1, reveal: false }); e.paint({ x: 5.5, y: 5.5 });
  assert.equal(e.state.mask[55], 0); assert.ok(e.state.mask[54] > 0 && e.state.mask[54] < 127);
  e.cancel(); assert.equal(e.state.mask[55], 127); assert.equal(e.state.mask[54], 127);
  e.begin({ size: 8, hardness: 1, opacity: 1, reveal: true }); e.paint({ x: 5.5, y: 5.5 }); e.finish();
  assert.equal(e.state.mask[55], 255); e.undo(); assert.equal(e.state.mask[55], 127);
  for (let i = 0; i < 60; i++) e.action("invert"); assert.ok(e.past.length <= 40);
  assert.throws(() => new RasterMaskPixels(5000, 5000), /24 megapixels/);
});

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newt-masks-")); t.after(() => rm(directory, { recursive: true, force: true }));
  const width = 12, height = 8;
  const source = await sharp({ create: { width, height, channels: 4, background: { r: 200, g: 80, b: 40, alpha: .5 } } }).png().toBuffer();
  const values = new Uint8Array(width * height); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) values[y * width + x] = x < 4 ? 0 : x < 8 ? 128 : 255;
  const mask = await sharp(values, { raw: { width, height, channels: 1 } }).png().toBuffer();
  await writeFile(path.join(directory, "source.png"), source); await writeFile(path.join(directory, "mask.png"), mask);
  const document = validateLayerDocument({ width: 30, height: 20, sourceUrl: "/uploads/source.png", layers: [{ id: "subject", name: "Subject", url: "/uploads/source.png", maskUrl: "/uploads/mask.png", width, height, x: 3, y: 4, visible: true, opacity: 1 }] });
  let sequence = 0;
  const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }),
    createTarget: async (_context, name, extension) => { const fileName = `${++sequence}-${name}${extension}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; } });
  return { directory, source, mask, values, width, height, document, service };
}

test("Layer mask validation, independent alpha, and disabled-mask preview are consistent", async t => {
  const f = await fixture(t), source = { buffer: f.source, width: f.width, height: f.height };
  const mask = await readLayerMask(f.mask, source); assert.equal(mask.data.length, f.width * f.height * 4);
  const applied = await applyLayerMask(source, mask), pixels = await sharp(applied.buffer).raw().toBuffer();
  assert.deepEqual([pixels[3], pixels[4 * 4 + 3], pixels[8 * 4 + 3]], [0, 64, 128]);
  assert.deepEqual(await readFile(path.join(f.directory, "source.png")), f.source);
  await assert.rejects(readLayerMask(f.mask, { width: 2, height: 2 }), /dimensions/);
  await assert.rejects(readLayerMask(f.source, source), /grayscale/);
  const transparentGray = await sharp({ create: { width: 12, height: 8, channels: 4, background: { r: 128, g: 128, b: 128, alpha: .5 } } }).png().toBuffer();
  await assert.rejects(readLayerMask(transparentGray, source), /opaque/);
  const layer = f.document.layers[0]; assert.equal(layer.maskEnabled, true); assert.equal(layerMaskStyle(layer).maskMode, "luminance");
  assert.deepEqual(layerMaskStyle({ ...layer, maskEnabled: false }), {});
  assert.equal(sameRasterLayers([layer], [{ ...layer, maskEnabled: false }]), false);
  assert.equal(sameRasterLayers([layer], [{ ...layer, maskUrl: "/uploads/other.png" }]), false);
  for (const patch of [{ maskUrl: "https://example.test/mask.png" }, { maskEnabled: "false" }, { maskUrl: undefined, maskEnabled: true }])
    assert.throws(() => validateLayerDocument({ ...f.document, layers: [{ ...layer, ...patch }] }), /mask/);
});

test("PNG saves preserve raw assets and masks while composites and per-layer outputs apply alpha once", async t => {
  const f = await fixture(t), { document: saved } = await f.service.save({ document: f.document });
  assert.equal(saved.layers[0].url, "/uploads/source.png"); assert.equal(saved.layers[0].maskUrl, "/uploads/mask.png");
  const pixels = await sharp(await readFile(path.join(f.directory, path.basename(saved.items[0].url)))).raw().toBuffer();
  const alpha = x => pixels[(4 * 30 + x + 3) * 4 + 3]; assert.deepEqual([alpha(0), alpha(4), alpha(8)], [0, 64, 128]);
  assert.deepEqual(await readFile(path.join(f.directory, path.basename(saved.items[0].url))), await readFile(path.join(f.directory, path.basename(saved.items[1].url))));
  const { document: disabled } = await f.service.save({ document: { ...f.document, layers: [{ ...f.document.layers[0], maskEnabled: false }] } });
  const raw = await sharp(await readFile(path.join(f.directory, path.basename(disabled.items[0].url)))).raw().toBuffer();
  assert.equal(raw[(4 * 30 + 3) * 4 + 3], 128); assert.equal(disabled.layers[0].maskEnabled, false);
});

test("PSD round trip keeps editable masks separate from original alpha, including disabled and rotated layers", async t => {
  const f = await fixture(t);
  for (const [index, rotation, enabled] of [[0, 0, true], [1, 0, false], [2, 37, true]]) {
    const layer = { ...f.document.layers[0], rotation, maskEnabled: enabled, folderId: "group" };
    const doc = validateLayerDocument({ ...f.document, layers: [layer], folders: [{ id: "group", name: "Masked layers" }] });
    const output = path.join(f.directory, `test-${index}.psd`);
    await renderLayersPsd(doc, [path.join(f.directory, "source.png")], output, [path.join(f.directory, "mask.png")]);
    const psd = readPsd(await readFile(output), { useImageData: true, skipThumbnail: true }), item = psd.children[0].children[0];
    const expected = await transformedLayerPixels({ buffer: f.source }, layer);
    assert.deepEqual(Buffer.from(item.imageData.data), expected.data, "PSD pixel data remains unmasked");
    assert.deepEqual([item.mask.left, item.mask.top, item.mask.imageData.width, item.mask.imageData.height], [expected.x, expected.y, expected.width, expected.height]);
    assert.equal(Boolean(item.mask.disabled), !enabled);
    if (!rotation) assert.deepEqual([item.mask.imageData.data[0], item.mask.imageData.data[16], item.mask.imageData.data[32]], [0, 128, 255]);
    const { document: saved } = await f.service.save({ document: doc });
    const png = await sharp(await readFile(path.join(f.directory, path.basename(saved.items[0].url)))).raw().toBuffer();
    for (let i = 3; i < png.length; i += 4) assert.equal(psd.imageData.data[i], png[i], `PSD preview alpha ${i}`);
  }
});

test("Separation guards active masks; disabled masks stay on the retained original without thickening child alpha", async t => {
  const f = await fixture(t), target = f.document.layers[0];
  const result = { width: 12, height: 8, sourceUrl: target.url, layerSeparation: { alphaProtected: true, sourceUrl: target.url, sourceOpacity: 1 },
    layers: [0, 1].map(i => ({ id: `part-${i}`, name: `Part ${i}`, url: "/outputs/part.png", x: 0, y: 0, width: 12, height: 8, opacity: 1 })) };
  assert.throws(() => insertLayerSeparation(f.document, target, result, "parts"), /Disable.*mask/);
  target.maskEnabled = false;
  const next = insertLayerSeparation(f.document, target, result, "parts");
  assert.equal(next.layers[0].visible, false); assert.equal(next.layers[0].locked, true);
  assert.equal(next.layers[0].maskUrl, target.maskUrl); assert.equal(next.layers[0].maskEnabled, false);
  assert.ok(next.layers.slice(1).every(layer => !layer.maskUrl));
  assert.equal(next.layers.length, 3);
});

test("Masked saves and PSD exports require a capable backend before making any write", async t => {
  const previous = globalThis.fetch; t.after(() => { globalThis.fetch = previous; });
  let enabled = false, writes = 0;
  globalThis.fetch = async url => {
    if (String(url).endsWith("/api/health")) return new Response(JSON.stringify({ routes: { imageLayers: true, imageLayersPsd: true, imageLayerMasks: enabled } }));
    writes++; throw new Error("connection lost");
  };
  const body = { document: { layers: [{ maskUrl: "/uploads/mask.png" }] } };
  await assert.rejects(imageLayersApi.save(body), /Restart/); await assert.rejects(imageLayersApi.exportPsd(body), /Restart/); assert.equal(writes, 0);
  enabled = true; await assert.rejects(imageLayersApi.save(body), /connection lost/); assert.equal(writes, 1);
});
