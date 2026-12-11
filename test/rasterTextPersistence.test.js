import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { initializeCanvas, readPsd } from "ag-psd";
import { rasterTextDefaults } from "../src/rasterText.js";
import { createLayersService } from "../server/image-layers.js";
import { renderLayersPsd } from "../server/image-layers-psd.js";
import { imageLayersApi } from "../src/api/newtApi.js";
initializeCanvas(() => { throw new Error("No canvas needed"); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));

test("local saves retain editable text metadata and PSD exports match its rendered alpha without fonts", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newtnode-text-persist-")); t.after(() => rm(directory, { recursive: true, force: true }));
  const native = Buffer.alloc(16 * 10 * 4);
  for (let y = 2; y < 8; y++) for (let x = 3; x < 13; x++) { const i = (y * 16 + x) * 4; native[i] = 250; native[i + 1] = 40; native[i + 2] = 90; native[i + 3] = x === 3 ? 128 : 255; }
  const file = path.join(directory, "text.png"); await writeFile(file, await sharp(native, { raw: { width: 16, height: 10, channels: 4 } }).png().toBuffer());
  const text = { ...rasterTextDefaults, font: "My Custom Font-Regular", content: "Portable", spacing: 3.7, width: 16, height: 10 };
  const doc = { id: "text-doc", width: 32, height: 24, sourceUrl: "/uploads/text.png", folders: [{ id: "type", name: "Titles" }], layers: [{ id: "text", name: "Portable", folderId: "type", url: "/uploads/text.png", text, x: 5, y: 6, width: 16, height: 10, visible: true, opacity: 1, locked: false }] };
  let count = 0;
  const service = createLayersService({ directory, resolveAsset: async () => ({ filePath: file }), createTarget: async (_context, name, extension) => { const fileName = `${++count}-${name}${extension}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; } });
  const result = await service.save({ document: doc }); assert.deepEqual(result.document.layers[0].text, text);
  const png = await sharp(await readFile(path.join(directory, path.basename(result.document.items[0].url)))).ensureAlpha().raw().toBuffer();
  const psdPath = path.join(directory, "text.psd"); await renderLayersPsd(doc, [file], psdPath);
  const psd = readPsd(await readFile(psdPath), { useImageData: true, skipThumbnail: true }), child = psd.children[0].children[0];
  assert.equal(child.name, "Portable"); assert.deepEqual(Buffer.from(child.imageData.data), native); assert.equal(child.text, undefined, "PSD exports raster-backed text, not native Photoshop type");
  for (let i = 0; i < png.length; i++) assert.ok(Math.abs(psd.imageData.data[i] - png[i]) <= (i % 4 === 3 ? 0 : 1), `PNG/PSD channel ${i}`);
});

test("text saves and PSD exports are blocked on an old backend, with no writes", async t => {
  const original = globalThis.fetch; t.after(() => { globalThis.fetch = original; });
  let writes = 0, enabled = false;
  globalThis.fetch = async url => {
    if (String(url).endsWith("/api/health")) return new Response(JSON.stringify({ routes: { imageLayers: true, imageLayersPsd: true, imageLayerText: enabled } }));
    writes++; throw new Error("Test save failure");
  };
  const body = { document: { layers: [{ text: { ...rasterTextDefaults, content: "Hello", width: 1, height: 1 } }] } };
  await assert.rejects(imageLayersApi.save(body), /Restart/); await assert.rejects(imageLayersApi.exportPsd(body), /Restart/); assert.equal(writes, 0);
  enabled = true; await assert.rejects(imageLayersApi.save(body), /Test save failure/); assert.equal(writes, 1);
});
