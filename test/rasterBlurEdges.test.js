import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { initializeCanvas, readPsd } from "ag-psd";
import { rasterBlurEdges } from "../src/rasterLayerAdjustments.js";
import { raster, transformedLayerPixels, createLayersService } from "../server/image-layers.js";
import { applyLayerAdjustments } from "../server/image-layer-adjustments.js";
import { renderLayersPsd } from "../server/image-layers-psd.js";
import { fetchJsonApi } from "../src/api/newtApi.js";

const canvas = { width: 128, height: 128 };
const layer = { id: "photo", name: "Photo", url: "/uploads/photo.png", x: 32, y: 32, width: 64, height: 64, opacity: 1, visible: true, locked: false, adjustments: { blur: 5 } };
const solid = async (alpha = 1) => raster(await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 200, g: 80, b: 40, alpha } } }).png().toBuffer());
const alphaAt = (pixels, x, y) => pixels.data[((y - pixels.y) * pixels.width + x - pixels.x) * 4 + 3];

test("Repeat-edge detection uses canvas boundaries, including partial and rotated coverage", () => {
  assert.deepEqual(rasterBlurEdges(layer, canvas), { left: false, right: false, top: false, bottom: false });
  assert.deepEqual(rasterBlurEdges({ ...layer, x: 0, y: 0, width: 128, height: 128 }, canvas), { left: true, right: true, top: true, bottom: true });
  assert.deepEqual(rasterBlurEdges({ ...layer, x: 0 }, canvas), { left: true, right: false, top: false, bottom: false });
  assert.deepEqual(rasterBlurEdges({ ...layer, rotation: 45 }, canvas), { left: false, right: false, top: false, bottom: false });
  assert.ok(Object.values(rasterBlurEdges({ ...layer, x: -64, y: -64, width: 256, height: 256, rotation: 45 }, canvas)).every(Boolean));
});

test("Inset opaque and alpha images have smooth blur both inside and outside their original rectangle", async () => {
  for (const alpha of [1, .5]) {
    const input = await solid(alpha), rendered = await applyLayerAdjustments(input, layer, canvas);
    assert.ok(rendered.width > input.width && rendered.height > input.height);
    const pixels = await transformedLayerPixels(rendered, layer);
    assert.equal(pixels.x + pixels.width / 2, 64); assert.equal(pixels.y + pixels.height / 2, 64);
    const left = [27, 30, 31, 32, 33, 36, 42].map(x => alphaAt(pixels, x, 64));
    assert.ok(left[0] > 0 && left.at(-1) > left[0]);
    assert.ok(left.every((a, i) => !i || a >= left[i - 1]));
    assert.ok(Math.abs(left[3] - left[2]) < 30 * alpha, "the layer's old border must not create an alpha step");
    assert.equal(alphaAt(pixels, 64, 64), Math.round(255 * alpha));
    assert.equal(alphaAt(pixels, pixels.x, pixels.y), 0);
  }
});

test("Only the edge against the canvas repeats; other edges of the same layer fall off", async () => {
  const target = { ...layer, x: 0 }, source = await solid(), pixels = await transformedLayerPixels(await applyLayerAdjustments(source, target, canvas), target);
  assert.equal(alphaAt(pixels, 0, 64), 255);
  assert.ok(alphaAt(pixels, 64, 64) > 0 && alphaAt(pixels, 64, 64) < 180);
  assert.ok(alphaAt(pixels, 32, 28) > 0 && alphaAt(pixels, 32, 28) < 128);
});

test("Rotated/resized blurred layers retain their original center and visible feather", async () => {
  const target = { ...layer, x: 40, y: 45, width: 48, height: 38, rotation: 25 };
  const pixels = await transformedLayerPixels(await applyLayerAdjustments(await solid(), target, canvas), target);
  assert.ok(Math.abs(pixels.x + pixels.width / 2 - 64) <= .5);
  assert.ok(Math.abs(pixels.y + pixels.height / 2 - 64) <= .5);
  assert.ok(pixels.data.some((value, i) => i % 4 === 3 && value > 0 && value < 255));
});

test("PNG and PSD retain inset blur overflow, and masks remain aligned independently", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newt-blur-edges-")); t.after(() => rm(directory, { recursive: true, force: true }));
  const source = await solid(), sourcePath = path.join(directory, "photo.png"), maskPath = path.join(directory, "mask.png");
  await writeFile(sourcePath, source.buffer);
  await writeFile(maskPath, await sharp({ create: { width: 64, height: 64, channels: 4, background: "#808080" } }).png().toBuffer());
  let sequence = 0;
  const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }),
    createTarget: async (_ctx, name, ext) => { const fileName = `${++sequence}-${name}${ext}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; } });
  initializeCanvas(() => { throw new Error("No canvas required"); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));
  for (const mask of [undefined, true, false]) {
    const target = { ...layer, ...(mask === undefined ? {} : { maskUrl: "/uploads/mask.png", maskEnabled: mask }) };
    const document = { ...canvas, id: "blur-test", layers: [target] }, { document: saved } = await service.save({ document });
    const png = await sharp(await readFile(path.join(directory, path.basename(saved.items[0].url)))).ensureAlpha().raw().toBuffer();
    const output = path.join(directory, `${mask}.psd`); await renderLayersPsd(document, [sourcePath], output, mask === undefined ? [] : [maskPath]);
    const psd = readPsd(await readFile(output), { useImageData: true, skipThumbnail: true });
    for (let i = 3; i < png.length; i += 4) assert.ok(Math.abs(png[i] - psd.imageData.data[i]) <= 1);
    assert.ok(psd.children[0].left < layer.x && psd.children[0].imageData.width > layer.width);
    assert.equal(png[(64 * 128 + 28) * 4 + 3] > 0, mask !== true, "an explicit mask clips outside its authored bounds, unlike source alpha");
    if (mask !== undefined) { assert.equal(psd.children[0].mask.left, layer.x); assert.equal(psd.children[0].mask.disabled, !mask); }
  }
  assert.deepEqual(await readFile(sourcePath), source.buffer);
});

test("Blur exports require the corrected backend before any write", async t => {
  let posts = 0;
  t.mock.method(globalThis, "fetch", async (_url, options) => { if (options?.method === "POST") posts++; return Response.json({ routes: { imageLayers: true, imageLayersPsd: true, imageLayerAdjustments: true } }); });
  for (const route of ["image-layers-save", "image-layers-psd"]) await assert.rejects(fetchJsonApi(`/api/node/${route}`, { method: "POST", body: JSON.stringify({ document: { ...canvas, layers: [layer] } }) }), error => error.noSubmission && /updated layer blur/.test(error.message));
  assert.equal(posts, 0);
});
