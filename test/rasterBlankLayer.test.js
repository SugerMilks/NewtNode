import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { initializeCanvas, readPsd } from "ag-psd";
import { insertBlankRasterLayer } from "../src/rasterLayerSelection.js";
import { validateLayerDocument } from "../src/imageLayers.js";
import { createLayersService } from "../server/image-layers.js";
import { renderLayersPsd } from "../server/image-layers-psd.js";

const layer = id => ({ id, name: id, url: `/uploads/${id}.png`, x: 0, y: 0, width: 40, height: 30, opacity: 1, visible: true, locked: false });
const document = { width: 80, height: 60, layers: [layer("a"), layer("b"), layer("c")] };
const options = { id: "blank", url: "/uploads/blank.png", selectedIds: ["b"] };

test("Blank layers use full document bounds above the active layer without copying its settings", () => {
  const before = structuredClone(document), result = insertBlankRasterLayer(document, options);
  assert.deepEqual(document, before); assert.deepEqual(result.layers.map(item => item.id), ["a", "b", "blank", "c"]);
  assert.deepEqual(result.layers[2], { id: "blank", name: "Blank Layer", url: options.url, x: 0, y: 0, width: 80, height: 60, opacity: 1, visible: true, locked: false });
  assert.equal(insertBlankRasterLayer(document, { ...options, selectedIds: [] }).layers.at(-1).id, "blank");
  assert.equal(insertBlankRasterLayer(document, { ...options, selectedIds: ["a", "b"] }).layers[2].id, "blank");
});

test("Blank layers respect nested folder placement and open the containing folders", () => {
  const doc = { ...document, layers: [layer("a"), { ...layer("b"), folderId: "inner" }, { ...layer("c"), folderId: "outer" }],
    folders: [{ id: "outer", name: "Outer", collapsed: true }, { id: "inner", name: "Inner", parentId: "outer", collapsed: true }] };
  const inside = insertBlankRasterLayer(doc, options);
  assert.equal(inside.layers[2].folderId, "inner"); assert.ok(inside.folders.every(folder => !folder.collapsed));
  const selectedFolder = insertBlankRasterLayer(doc, { ...options, folderId: "outer" });
  assert.equal(selectedFolder.layers.at(-1).folderId, "outer");
  for (const flag of [{ locked: true }, { visible: false }]) {
    const result = insertBlankRasterLayer({ ...doc, folders: doc.folders.map(folder => folder.id === "outer" ? { ...folder, ...flag } : folder) }, options);
    assert.equal(result.layers.at(-1).id, "blank"); assert.equal(result.layers.at(-1).folderId, undefined);
  }
});

test("Blank-layer insertion enforces managed URLs, identities, layer counts and pixel budgets", () => {
  assert.throws(() => insertBlankRasterLayer(document, { ...options, url: "data:image/png;base64,unsafe" }));
  assert.throws(() => insertBlankRasterLayer(document, { ...options, id: "a" }));
  assert.throws(() => insertBlankRasterLayer({ ...document, layers: Array.from({ length: 24 }, (_, i) => layer(`layer${i}`)) }, options), /1-24/);
  const huge = { width: 8000, height: 4000, layers: Array.from({ length: 4 }, (_, i) => ({ ...layer(`big${i}`), width: 8000, height: 4000 })) };
  assert.throws(() => insertBlankRasterLayer(huge, options), /too large/);
});

test("Transparent layers survive local saves and editable PSD export without changing the composite", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newt-blank-layer-")); t.after(() => rm(directory, { recursive: true, force: true }));
  const background = await sharp({ create: { width: 80, height: 60, channels: 4, background: "#217aa0" } }).png().toBuffer();
  const blank = await sharp({ create: { width: 80, height: 60, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  await writeFile(path.join(directory, "a.png"), background); await writeFile(path.join(directory, "blank.png"), blank);
  const doc = insertBlankRasterLayer({ width: 80, height: 60, layers: [{ ...layer("a"), width: 80, height: 60 }] }, options);
  let sequence = 0;
  const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }),
    createTarget: async (_context, name, extension) => { const fileName = `${++sequence}-${name}${extension}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; } });
  const { document: saved } = await service.save({ document: doc });
  const restored = validateLayerDocument(JSON.parse(JSON.stringify(saved))); assert.equal(restored.layers.length, 2);
  const composite = await sharp(await readFile(path.join(directory, path.basename(saved.items[0].url)))).raw().toBuffer();
  assert.deepEqual(composite, await sharp(background).raw().toBuffer());
  initializeCanvas(() => { throw new Error("No canvas required"); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));
  const psdPath = path.join(directory, "blank.psd");
  await renderLayersPsd(doc, [path.join(directory, "a.png"), path.join(directory, "blank.png")], psdPath);
  const psd = readPsd(await readFile(psdPath), { useImageData: true, skipThumbnail: true });
  assert.equal(psd.children.length, 2); assert.equal(psd.children[1].name, "Blank Layer");
  assert.ok(psd.children[1].imageData.data.every((value, i) => i % 4 !== 3 || value === 0));
});
