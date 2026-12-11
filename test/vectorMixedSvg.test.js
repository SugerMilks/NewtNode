import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { mixedVectorFixture } from "./fixtures/mixedVector.js";
import { sanitizeVectorSvg } from "../server/vector-svg.js";
import { renderVectorPreview } from "../server/ideogram-vector.js";
import { editVectorDocument } from "../server/vector-layers.js";
import { createVectorLayerService } from "../server/vector-layer-service.js";
import { exportOutputItem } from "../server/output-export.js";
import { secureVectorAssetResponse } from "../server/routes/ideogramVector.js";

const wrap = content => `<svg width="240" height="160">${content}</svg>`;
const safe = value => sanitizeVectorSvg(value, { allowMixed: true });
const pixels = async value => sharp(Buffer.from(value)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const pixel = (image, x, y) => [...image.data.subarray((y * image.info.width + x) * 4, (y * image.info.width + x) * 4 + 4)];

test("mixed SVG opt-in preserves PNG/JPEG, local linked text and blur while strict models still reject it", async () => {
  for (const format of ["png", "jpeg"]) {
    const svg = await mixedVectorFixture(format);
    assert.throws(() => sanitizeVectorSvg(svg), /unsupported element/);
    const output = await renderVectorPreview(svg, { allowMixed: true });
    assert.equal(output.vectorFormat, "mixed-svg"); assert.equal(output.rasterCount, 1);
    assert.match(output.svg, /<image/); assert.match(output.svg, /<text/); assert.match(output.svg, /<use/); assert.match(output.svg, /<filter/);
    assert.doesNotMatch(output.svg, /<style|fonts.googleapis/); assert.match(output.warning, /local fonts/);
    const color = pixel(await pixels(output.png), 40, 40);
    assert.ok(Math.abs(color[0] - 20) <= 2 && Math.abs(color[1] - 184) <= 2 && Math.abs(color[2] - 200) <= 2 && color[3] === 255);
    assert.equal(pixel(await pixels(output.png), 0, 0)[3], 0);
  }
});

test("mixed SVG still rejects active content, external resources, arbitrary CSS, cycles and expensive filters", async () => {
  const attacks = [
    '<script>alert(1)</script>', '<foreignObject><div>Hi</div></foreignObject>', '<animate attributeName="x"/>',
    '<image href="https://example.com/a.png"/>', '<image href="file:///etc/passwd"/>', '<image href="data:image/svg+xml;base64,PHN2Zy8+"/>',
    '<image href="data:text/html;base64,PHN2Zy8+"/>', '<image href="data:image/png;base64,AAAA"/>',
    '<style>@import url("https://example.com/font.css");</style>', '<style>rect {fill:red}</style>',
    '<style>@font-face {font-family:x;src:url(https://example.com/font)}</style>',
    '<filter id="f"><feImage href="https://example.com/a.png"/></filter>',
    '<filter id="f" width="999999"><feGaussianBlur stdDeviation="1"/></filter>',
    '<filter id="f"><feGaussianBlur stdDeviation="33"/></filter>',
    '<filter id="f"><feGaussianBlur stdDeviation="-1"/></filter>',
    '<filter id="f" width="3"><feGaussianBlur stdDeviation="1"/></filter>',
    '<filter id="f"><feGaussianBlur width="999999" stdDeviation="1"/></filter>',
    '<filter id="f" filterUnits="userSpaceOnUse" width="16000" height="16000"><feGaussianBlur stdDeviation="1"/></filter>',
    '<rect width="20" height="20" filter="url(https://example.com/#f)"/>',
    '<use href="#missing"/>', '<g id="a"><use href="#a"/></g>', '<use id="a" href="#b"/><use id="b" href="#a"/>',
    '<image onload="alert(1)"/>', '<image/>', '<filter><rect width="1" height="1"/></filter>'
  ];
  for (const attack of attacks) assert.throws(() => safe(wrap(`${attack}<rect width="1" height="1"/>`)), undefined, attack);
  assert.throws(() => safe(wrap('<defs><g id="a"><text>TEXT</text></g></defs>' + '<use href="#a"/>'.repeat(65))), /too many linked/);
  const huge = Buffer.from((await mixedVectorFixture()).match(/base64,([^"]+)/)[1], "base64");
  const animated = Buffer.concat([huge.subarray(0, 33), Buffer.from([0, 0, 0, 0, 97, 99, 84, 76, 0, 0, 0, 0]), huge.subarray(33)]);
  assert.throws(() => safe(wrap(`<image href="data:image/png;base64,${animated.toString("base64")}"/>`)), /animated/);
  huge.writeUInt32BE(16000, 16); huge.writeUInt32BE(16000, 20);
  assert.throws(() => safe(wrap(`<image href="data:image/png;base64,${huge.toString("base64")}"/>`)), /safety limit/);
});

test("embedded raster layers can move, hide, group, recolor neighboring shapes and save/export losslessly", async t => {
  const svg = safe(await mixedVectorFixture()).svg;
  const original = await pixels(svg);
  const moved = editVectorDocument(svg, { operations: [{ type: "transform", keys: ["photo"], matrix: { a: 1, b: 0, c: 0, d: 1, e: 20, f: 0 } }] });
  assert.equal(moved.layers.find(layer => layer.key === "photo").kind, "image");
  assert.equal(moved.layers.find(layer => layer.key === "headline").kind, "use");
  assert.deepEqual(pixel(await pixels(moved.svg), 60, 40), pixel(original, 40, 40));
  assert.equal(pixel(await pixels(moved.svg), 25, 40)[3], 0);
  const hidden = editVectorDocument(svg, { operations: [{ type: "visibility", keys: ["photo"], visible: false }] });
  assert.equal(pixel(await pixels(hidden.svg), 40, 40)[3], 0);
  const recolored = editVectorDocument(svg, { operations: [{ type: "paint", all: true, from: "#efc835ff", to: "#ff0000" }] });
  assert.deepEqual(pixel(await pixels(recolored.svg), 40, 40), pixel(original, 40, 40));
  assert.match(recolored.svg, /<use[^>]*fill="#ff0000ff"/);
  const grouped = editVectorDocument(svg, { operations: [{ type: "group", keys: ["photo", "accent"], id: `newt-group-${randomUUID()}`, name: "Artwork" }] });
  assert.deepEqual((await pixels(grouped.svg)).data, original.data);
  const isolated = editVectorDocument(svg, { isolate: ["photo"] });
  assert.equal(pixel(await pixels(isolated.svg), 150, 90)[3], 0);
  assert.deepEqual(pixel(await pixels(isolated.svg), 40, 40), pixel(original, 40, 40));
  const directory = await mkdtemp(path.join(os.tmpdir(), "mixed-vector-export-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let saved;
  const service = createVectorLayerService({ readSource: async () => Buffer.from(svg), saveAssets: async (_body, artwork) => { saved = artwork; return { url: "/outputs/edit.png", svgUrl: "/outputs/edit.svg", alphaUrl: "/outputs/edit-alpha.png" }; }, recordHistory: async () => {} });
  const inspection = await service.inspect({ svgUrl: "/outputs/mixed.svg" });
  assert.equal(inspection.embeddedImages, undefined);
  const result = await service.save({ svgUrl: "/outputs/mixed.svg", requestId: randomUUID(), sourceHash: inspection.sourceHash, operations: [] });
  assert.equal(result.item.vectorFormat, "mixed-svg"); assert.equal(result.item.rasterCount, 1); assert.equal(result.item.cost.amountUsd, 0);
  assert.deepEqual((await pixels(saved.png)).data, original.data);
  const source = path.join(directory, "source.svg"); await writeFile(source, saved.svg);
  const exported = await exportOutputItem({ type: "image", url: "/outputs/edit.svg", name: "mixed" }, { path: directory, subfolder: "", format: "svg", quality: 95 }, { resolveAsset: async () => ({ filePath: source }) });
  const exportedSvg = await readFile(exported.filePath, "utf8");
  assert.match(exportedSvg, /data:image\/png;base64/); assert.match(exportedSvg, /<text/);
  assert.deepEqual((await pixels(exportedSvg)).data, original.data);
  assert.equal(await readFile(source, "utf8"), saved.svg);
});

test("SVG response policy permits only embedded raster resources, never scripts or external images", () => {
  const headers = {};
  secureVectorAssetResponse({ path: "/outputs/mixed.svg" }, { setHeader: (key, value) => { headers[key] = value; } }, () => {});
  assert.equal(headers["Content-Security-Policy"], "default-src 'none'; img-src data:; style-src 'none'; sandbox");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
});
