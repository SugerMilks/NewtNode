import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { initializeCanvas, readPsd } from "ag-psd";
import { normalizeRasterAdjustments, rasterSourceAppearance, sameRasterAdjustments, toggleRasterInvert, adjustedRasterSvg, applyRasterNoise } from "../src/rasterLayerAdjustments.js";
import { curveLookup, defaultCurvePoints } from "../src/imageAdjustments.js";
import { fetchJsonApi, nodeApi } from "../src/api/newtApi.js";
import { validateLayerDocument, validateLayersRequest } from "../src/imageLayers.js";
import { sameRasterLayers, duplicateRasterSelection } from "../src/rasterLayerSelection.js";
import { RasterEditorHistory, editorHistorySnapshot } from "../src/rasterEditorHistory.js";
import { applyRasterLayerEdit } from "../src/rasterLayerEdit.js";
import { applyCloneStamp } from "../src/rasterCloneStamp.js";
import { insertLayerSeparation } from "../src/rasterLayerSeparation.js";
import { raster, createLayersService, transformedLayerPixels } from "../server/image-layers.js";
import { applyLayerAdjustments } from "../server/image-layer-adjustments.js";
import { renderLayersPsd } from "../server/image-layers-psd.js";

const layer = { id: "subject", name: "Subject", url: "/uploads/source.png", x: 0, y: 0, width: 64, height: 64, opacity: 1, visible: true, locked: false };
const document = { id: "test", width: 64, height: 64, layers: [layer] };
const curves = {
  rgb: [{ x: 0, y: 100 }, { x: 40, y: 32, inHandle: { x: -15, y: 13 }, outHandle: { x: 23, y: -10 } }, { x: 100, y: 0 }],
  red: [{ x: 0, y: 100 }, { x: 65, y: 65 }, { x: 100, y: 0 }],
  green: [{ x: 0, y: 85 }, { x: 100, y: 0 }],
  blue: [{ x: 0, y: 100 }, { x: 100, y: 25 }]
};
const settings = { blur: 2, sharpen: 35, noise: 25, warmth: 20, hue: 70, saturation: -30, contrast: 20, levels: 15, brightness: 10, invert: true, curves };
const pixels = buffer => sharp(buffer).ensureAlpha().raw().toBuffer();

test("Layer adjustments validate bounded numeric values and normalize neutral legacy documents", () => {
  assert.deepEqual(normalizeRasterAdjustments(), {});
  assert.deepEqual(normalizeRasterAdjustments({ hue: 0, brightness: 0 }), {});
  assert.deepEqual(normalizeRasterAdjustments(settings), settings);
  for (const adjustments of [null, [], "red", { hue: "70" }, { blur: -1 }, { blur: 31 }, { sharpen: -1 }, { sharpen: 101 }, { noise: NaN }, { noise: 101 }, { warmth: -101 }, { warmth: "20" }, { levels: Infinity }, { brightness: null }, { mystery: 2 }, { invert: 1 }, { invert: "true" }, { invert: null }])
    assert.throws(() => validateLayerDocument({ ...document, layers: [{ ...layer, adjustments }] }), /adjustments/);
  assert.equal(validateLayerDocument(document).layers[0].adjustments, undefined);
  assert.equal(sameRasterAdjustments(undefined, { hue: 0 }), true);
  assert.equal(sameRasterAdjustments(undefined, { invert: false }), true);
  assert.throws(() => rasterSourceAppearance({ width: 1e8, height: 1, adjustments: settings }));
  assert.throws(() => validateLayersRequest({ sourceUrl: layer.url, sourceAppearance: rasterSourceAppearance({ ...layer, adjustments: settings }) }), /selected layer/);
});

test("Curves validate channel data and preserve neutral, handle-only and legacy adjustments", () => {
  assert.deepEqual(normalizeRasterAdjustments({ curves: { rgb: defaultCurvePoints } }), {});
  const endpoints = [{ x: 0, y: 100, outHandle: { x: 40, y: -5 } }, { x: 100, y: 0 }];
  assert.deepEqual(normalizeRasterAdjustments({ curves: { green: endpoints } }), { curves: { green: endpoints } });
  const bad = [null, [], { alpha: endpoints }, { red: {} }, { red: endpoints.slice(1) },
    { red: [endpoints[0], ...Array(6).fill({ x: 25, y: 25 }), endpoints[1]] },
    { rgb: [endpoints[0], { x: 30, y: NaN }, endpoints[1]] },
    { blue: [endpoints[0], { x: 50, y: 10, inHandle: { x: -101, y: 0 } }, endpoints[1]] }];
  for (const curves of bad) assert.throws(() => normalizeRasterAdjustments({ curves }), /adjustments/);
});

test("master RGB maps first, each channel remaps only its own values, and alpha is untouched", async () => {
  const input = Buffer.from([100, 125, 168, 255, 134, 115, 53, 128, 83, 89, 14, 0]);
  const source = await raster(await sharp(input, { raw: { width: 3, height: 1, channels: 4 } }).png().toBuffer());
  for (const set of [curves, { red: curves.red }, { green: curves.green }, { blue: curves.blue }, { rgb: curves.rgb }]) {
    const out = await pixels((await applyLayerAdjustments(source, { ...layer, adjustments: { curves: set } })).buffer);
    const master = curveLookup(set.rgb);
    for (const [i, channel] of ["red", "green", "blue"].entries()) {
      const expected = curveLookup(set[channel])[master[input[i]]];
      assert.ok(Math.abs(out[i] - expected) <= 1, channel + ": " + out[i] + " vs " + expected);
    }
    assert.deepEqual([out[3], out[7], out[11]], [255, 128, 0]);
  }
});

test("Invert toggles without changing source, placement, mask, text or other adjustments", () => {
  const target = { ...layer, rotation: 12, opacity: .5, blendMode: "screen", maskUrl: "/uploads/mask.png", text: { content: "Example" }, adjustments: { brightness: 10 } };
  const inverted = toggleRasterInvert(target);
  assert.deepEqual(inverted, { ...target, adjustments: { brightness: 10, invert: true } });
  assert.equal(inverted.text, target.text); assert.deepEqual(toggleRasterInvert(inverted), target);
  assert.deepEqual(toggleRasterInvert(toggleRasterInvert(layer)), layer);
});

test("Invert produces 255 minus RGB after color adjustments, leaving alpha unchanged", async () => {
  const rgba = Buffer.alloc(64 * 64 * 4);
  for (let i = 0; i < rgba.length; i += 4) { rgba[i] = 36; rgba[i + 1] = 90; rgba[i + 2] = 180; rgba[i + 3] = [0, 128, 255][i / 4 % 3]; }
  const source = await raster(await sharp(rgba, { raw: { width: 64, height: 64, channels: 4 } }).png().toBuffer());
  for (const adjustments of [{}, { hue: 25, brightness: 20, saturation: -30 }, { noise: 100 }, { sharpen: 50, noise: 50, warmth: 30 }]) {
    const before = await pixels((await applyLayerAdjustments(source, { ...layer, adjustments })).buffer);
    const after = await pixels((await applyLayerAdjustments(source, { ...layer, adjustments: { ...adjustments, invert: true } })).buffer);
    for (let i = 0; i < before.length; i += 4) {
      assert.equal(after[i + 3], before[i + 3]);
      if (before[i + 3]) for (let c = 0; c < 3; c++) assert.ok(Math.abs(after[i + c] - (255 - before[i + c])) <= 2, "invert only RGB, allowing premultiplied rounding");
    }
  }
});

test("inverted layers require backend support before save, PSD, separation, move or AI edit", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json({ routes: { imageLayers: true, imageLayersPsd: true, imageLayerAdjustments: true, imageObjectSelection: true, imageObjectMove: true, imageEditingLayers: true } }));
  const appearance = rasterSourceAppearance({ ...layer, adjustments: { invert: true } });
  for (const [route, body] of [["image-layers-save", { document: { ...document, layers: [{ ...layer, adjustments: { invert: true } }] } }], ["image-layers-psd", { document: { ...document, layers: [{ ...layer, adjustments: { invert: true } }] } }], ["image-layers", { sourceAppearance: appearance }], ["object-move", { sourceAppearance: appearance }]])
    await assert.rejects(fetchJsonApi(`/api/node/${route}`, { method: "POST", body: JSON.stringify(body) }), error => error.noSubmission && /inverted layers/.test(error.message));
  const form = new FormData(); form.set("preserveAlpha", "true"); form.set("model", "ideogram"); form.set("sourceAppearance", JSON.stringify(appearance));
  await assert.rejects(nodeApi.editImage(form), error => error.noSubmission && /inverted layers/.test(error.message));
  assert.equal(mock.mock.calls.filter(call => call.arguments[1]?.method === "POST").length, 0);
});

test("Adjustment metadata survives validation, duplication and document Undo/Redo", () => {
  const edited = { ...layer, adjustments: settings }, doc = { ...document, layers: [edited] };
  assert.deepEqual(validateLayerDocument(JSON.parse(JSON.stringify(doc))).layers[0].adjustments, settings);
  const copy = duplicateRasterSelection(doc, [edited.id], () => "copy");
  assert.deepEqual(copy.layers[1].adjustments, settings);
  assert.equal(sameRasterLayers([layer], [edited]), false);
  assert.equal(sameRasterLayers([layer], [{ ...layer, adjustments: { hue: 0 } }]), true);
  const history = new RasterEditorHistory(), before = editorHistorySnapshot(document, [layer], []), after = editorHistorySnapshot(doc, [edited], []);
  history.record(before, after);
  assert.deepEqual(history.undo().layers, [layer]); assert.deepEqual(history.undo(true).layers, [edited]);
});

test("Curve and detail filters require backend support before save, PSD, separation, analysis, move or AI edit", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json({ routes: { imageLayers: true, imageLayersPsd: true, imageLayerAdjustments: true, imageObjectSelection: true, imageObjectMove: true, imageEditingLayers: true } }));
  for (const adjustments of [{ sharpen: 20 }, { noise: 30 }, { warmth: -40 }, { curves }]) {
    const missing = adjustments.curves ? /Curves/ : /Sharpen, Noise and Warm\/Cool/;
    const appearance = rasterSourceAppearance({ ...layer, adjustments });
    for (const [route, body] of [["image-layers-save", { document: { ...document, layers: [{ ...layer, adjustments }] } }], ["image-layers-psd", { document: { ...document, layers: [{ ...layer, adjustments }] } }], ["image-layers", { sourceAppearance: appearance }], ["object-selection", { sourceAppearance: appearance }], ["object-move", { sourceAppearance: appearance }]])
      await assert.rejects(fetchJsonApi(`/api/node/${route}`, { method: "POST", body: JSON.stringify(body) }), error => error.noSubmission && missing.test(error.message));
    const form = new FormData(); form.set("preserveAlpha", "true"); form.set("model", "ideogram"); form.set("sourceAppearance", JSON.stringify(appearance));
    await assert.rejects(nodeApi.editImage(form), error => error.noSubmission && missing.test(error.message));
  }
  assert.equal(mock.mock.calls.filter(call => call.arguments[1]?.method === "POST").length, 0);
});

test("Sharpen increases detail, Noise is fixed monochrome grain, and Warm/Cool works in both directions", async () => {
  const rgba = Buffer.alloc(64 * 64 * 4);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const i = (y * 64 + x) * 4;
    rgba[i] = rgba[i + 1] = rgba[i + 2] = x < 32 ? 100 : 140;
    rgba[i + 3] = y < 10 ? 0 : y < 20 ? 128 : 255;
  }
  const source = await raster(await sharp(rgba, { raw: { width: 64, height: 64, channels: 4 } }).png().toBuffer());
  const render = async adjustments => pixels((await applyLayerAdjustments(source, { ...layer, adjustments })).buffer);
  const sharpened = await render({ sharpen: 70 }), grain = await render({ noise: 100 });
  const warm = await render({ warmth: 100 }), cool = await render({ warmth: -100 });
  assert.ok(sharpened[(40 * 64 + 31) * 4] < 100 && sharpened[(40 * 64 + 32) * 4] > 140);
  assert.equal(sharpened[(40 * 64 + 10) * 4], 100, "flat colors remain unchanged");
  assert.deepEqual(await render({ noise: 100 }), grain, "grain does not randomize on rerender");
  const grainValues = new Set();
  for (let y = 20; y < 64; y++) for (let x = 0; x < 30; x++) {
    const i = (y * 64 + x) * 4; grainValues.add(grain[i]);
    assert.equal(grain[i], grain[i + 1]); assert.equal(grain[i], grain[i + 2]);
  }
  assert.ok(grainValues.size > 10, "noise is visible instead of a uniform tint");
  const center = (40 * 64 + 10) * 4;
  assert.ok(warm[center] > warm[center + 2]); assert.ok(cool[center] < cool[center + 2]);
  for (const result of [sharpened, grain, warm, cool, await render({ sharpen: 100, noise: 100, warmth: -100 })])
    for (let i = 3; i < rgba.length; i += 4) assert.equal(result[i], rgba[i], "new filters preserve all source alpha");
  assert.deepEqual(await pixels(source.buffer), await pixels(await sharp(rgba, { raw: { width: 64, height: 64, channels: 4 } }).png().toBuffer()));
});

test("Grain stays registered to source pixels across blur padding, leaving alpha and neutral buffers intact", () => {
  const source = new Uint8ClampedArray(12 * 12 * 4).fill(128), padded = new Uint8ClampedArray(16 * 16 * 4).fill(128);
  assert.equal(applyRasterNoise(source, 12, 12, 0), source); assert.ok(source.every(value => value === 128));
  applyRasterNoise(source, 12, 12, 100); applyRasterNoise(padded, 16, 16, 100, { offsetX: 2, offsetY: 2 });
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const i = (y * 12 + x) * 4, j = ((y + 2) * 16 + x + 2) * 4;
    assert.deepEqual(source.slice(i, i + 4), padded.slice(j, j + 4)); assert.equal(source[i + 3], 128);
  }
  for (const args of [[source, 12, 12, -1], [source, 12, 12, 101], [source, 12, 12, Infinity], [source, 12, 13, 10]]) assert.throws(() => applyRasterNoise(...args), /adjustments/);
});

test("Color filters preserve alpha, Levels preserves endpoints and blur repeats boundary alpha", async () => {
  const source = await raster(await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 200, g: 80, b: 40, alpha: .5 } } }).png().toBuffer());
  const original = await pixels(source.buffer), center = (32 * 64 + 32) * 4;
  for (const adjustments of [{ hue: 90 }, { saturation: -100 }, { contrast: 40 }, { levels: 60 }, { brightness: 30 }]) {
    const result = await pixels((await applyLayerAdjustments(source, { ...layer, adjustments })).buffer);
    assert.ok(result.some((n, i) => i % 4 !== 3 && n !== original[i]));
    assert.ok(result.every((n, i) => i % 4 !== 3 || n === original[i]), "color adjustments preserve alpha");
    if (adjustments.saturation) assert.ok(Math.abs(result[center] - result[center + 1]) <= 1);
  }
  const blurred = await pixels((await applyLayerAdjustments(source, { ...layer, adjustments: { blur: 8 } })).buffer);
  for (let i = 3; i < blurred.length; i += 4) assert.ok(Math.abs(blurred[i] - original[i]) <= 1, "a uniform translucent image must not fade at its rectangular border");
  for (const color of [0, 255]) {
    const solid = await raster(await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: color, g: color, b: color, alpha: 1 } } }).png().toBuffer());
    const adjusted = await pixels((await applyLayerAdjustments(solid, { ...layer, adjustments: { levels: 100 } })).buffer);
    assert.equal(adjusted[0], color);
  }
  assert.equal((await applyLayerAdjustments(source, layer)).buffer, source.buffer, "neutral layers bypass filtering");
});

test("Blur repeats actual edge colors on all sides without fading full-frame alpha", async () => {
  const rgba = Buffer.alloc(64 * 64 * 4);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const i = (y * 64 + x) * 4; rgba[i] = x === 0 || x === 63 ? 255 : 0; rgba[i + 1] = y === 0 || y === 63 ? 255 : 0; rgba[i + 2] = 40; rgba[i + 3] = 255;
  }
  const source = await raster(await sharp(rgba, { raw: { width: 64, height: 64, channels: 4 } }).png().toBuffer());
  for (const blur of [1, 8, 30]) {
    const result = await applyLayerAdjustments(source, { ...layer, adjustments: { blur } }), data = await pixels(result.buffer);
    assert.deepEqual([result.width, result.height], [64, 64]);
    for (let i = 3; i < data.length; i += 4) assert.equal(data[i], 255, "full-frame edges and corners stay opaque");
    for (const [x, y] of [[0, 0], [63, 0], [0, 63], [63, 63]]) {
      const i = (y * 64 + x) * 4;
      assert.ok(data[i] >= 120 && data[i + 1] >= 120, "border color must repeat, not mirror, wrap or normalize a clipped blur");
      assert.ok(Math.abs(data[i + 2] - 40) <= 1);
    }
    if (blur === 8) assert.ok(data[(32 * 64 + 32) * 4] < 5, "border repetition does not fill the interior with the edge color");
  }
  assert.deepEqual(await pixels(source.buffer), rgba, "source pixels remain untouched");
});

test("Blur keeps transparent margins and softens internal cutout edges without opaque backing", async () => {
  const input = await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: 24, height: 24, channels: 4, background: "#c85028" } }, left: 20, top: 20 }]).png().toBuffer();
  const source = await raster(input), data = await pixels((await applyLayerAdjustments(source, { ...layer, adjustments: { blur: 3 } })).buffer);
  for (const [x, y] of [[0, 0], [63, 0], [0, 63], [63, 63]]) assert.equal(data[(y * 64 + x) * 4 + 3], 0);
  assert.ok(data[(32 * 64 + 19) * 4 + 3] > 0, "blur spreads into nearby transparent pixels");
  assert.ok(data[(32 * 64 + 20) * 4 + 3] < 255, "the cutout boundary still softens");
  assert.equal(data[(32 * 64 + 32) * 4 + 3], 255);
});

test("Blur handles narrow and resized images and rejects excessive intermediate buffers", async () => {
  for (const [width, height, displayWidth, displayHeight] of [[1, 32, 1, 32], [32, 1, 32, 1], [128, 64, 32, 32], [200, 280, 200, 280], [311, 173, 199, 131]]) {
    const source = await raster(await sharp({ create: { width, height, channels: 4, background: "#c85028" } }).png().toBuffer());
    const result = await applyLayerAdjustments(source, { ...layer, width: displayWidth, height: displayHeight, adjustments: { blur: 8 } });
    const { data, info } = await sharp(result.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [width, height]);
    for (let i = 0; i < data.length; i += 4) assert.ok([200, 80, 40, 255].every((v, c) => Math.abs(data[i + c] - v) <= 1));
  }
  for (const padded of [false, true]) assert.throws(() => adjustedRasterSvg("data:image/png;base64,AAAA", { ...layer, width: 1, height: 1, adjustments: { blur: 30 } }, 8000, 4000, { padded }), /rendering limit/);
});

test("PNG and layered PSD render adjustments before the retained mask without changing source assets", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newt-adjustments-")); t.after(() => rm(directory, { recursive: true, force: true }));
  const source = await raster(await sharp({ create: { width: 64, height: 64, channels: 4, background: "#c85028" } }).png().toBuffer());
  const mask = await sharp({ create: { width: 64, height: 64, channels: 4, background: "#808080" } }).png().toBuffer();
  const sourcePath = path.join(directory, "source.png"), maskPath = path.join(directory, "mask.png");
  await writeFile(sourcePath, source.buffer); await writeFile(maskPath, mask);
  const doc = { ...document, layers: [{ ...layer, maskUrl: "/uploads/mask.png", adjustments: settings }] };
  let seq = 0;
  const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }),
    createTarget: async (_context, name, ext) => { const fileName = `${++seq}-${name}${ext}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; } });
  const { document: saved } = await service.save({ document: doc });
  assert.deepEqual(saved.layers[0].adjustments, settings); assert.equal(saved.layers[0].url, layer.url);
  assert.deepEqual(await readFile(sourcePath), source.buffer);
  const png = await pixels(await readFile(path.join(directory, path.basename(saved.items[0].url))));
  initializeCanvas(() => { throw new Error("No canvas required"); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));
  const output = path.join(directory, "adjusted.psd"); await renderLayersPsd(doc, [sourcePath], output, [maskPath]);
  const psd = readPsd(await readFile(output), { useImageData: true, skipThumbnail: true });
  for (let i = 0; i < png.length; i += 4) {
    assert.equal(psd.imageData.data[i + 3], png[i + 3]);
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(psd.imageData.data[i + c] - png[i + c]) * png[i + 3] / 255 <= 1.5, "PSD composite white-matte rounding stays below two visible levels");
  }
  assert.ok(psd.children[0].mask); assert.equal(psd.children[0].name, layer.name);
  const expected = await transformedLayerPixels(await applyLayerAdjustments(source, doc.layers[0]), doc.layers[0]);
  assert.ok(Buffer.from(psd.children[0].imageData.data).equals(expected.data), "PSD retains adjusted layer pixels and a separate mask");
  for (const [x, y] of [[0, 0], [63, 0], [0, 63], [63, 63]]) {
    const alpha = (y * 64 + x) * 4 + 3;
    assert.equal(png[alpha], 128, "PNG borders keep the authored mask opacity without an extra blur fade");
    assert.equal(psd.children[0].imageData.data[alpha], 255, "PSD's raw adjusted image keeps filled borders beneath the separate mask");
  }
});

test("AI and stamp edits bake appearance once, while separation retains the original settings underneath", () => {
  const target = { ...layer, adjustments: settings }, appearance = rasterSourceAppearance(target);
  const result = { url: "/outputs/edited.png", alphaUrl: "/outputs/edited.png", preserveAlpha: true, sourceAppearance: appearance };
  assert.throws(() => applyRasterLayerEdit([target], target, { ...result, sourceAppearance: undefined }), /adjustments/);
  assert.equal(applyRasterLayerEdit([target], target, result)[0].adjustments, undefined);
  assert.equal(applyCloneStamp([target], target, result.url)[0].adjustments, undefined);
  const separated = { ...document, layers: [{ ...layer, id: "one" }, { ...layer, id: "two" }],
    layerSeparation: { alphaProtected: true, sourceUrl: target.url, sourceOpacity: 1, sourceAppearance: appearance } };
  const inserted = insertLayerSeparation({ ...document, layers: [target] }, target, separated, "folder");
  assert.deepEqual(inserted.layers[0].adjustments, settings); assert.equal(inserted.layers[0].visible, false);
  assert.ok(inserted.layers.slice(1).every(child => !child.adjustments));
});
