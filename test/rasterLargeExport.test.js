import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { initializeCanvas, readPsd } from "ag-psd";
import { createLayersService, raster } from "../server/image-layers.js";
import { renderLayersPsd } from "../server/image-layers-psd.js";
import { applyLayerAdjustments } from "../server/image-layer-adjustments.js";
import { validateLayerDocument } from "../src/imageLayers.js";

test("Large raster layers export PNG and PSD without hitting the generated XML size limit", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newt-large-export-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const width = 2048, height = 1400, pixels = Buffer.alloc(width * height * 4);
  let seed = 42;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const buffer = await sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer();
  assert.ok(buffer.length * 4 / 3 > 10000000, "exercise an embedded PNG beyond libxml's attribute limit");
  assert.ok(buffer.length < 32 * 1024 * 1024, "source stays within the existing upload limit");
  const sourcePath = path.join(directory, "source.png"); await writeFile(sourcePath, buffer);
  let sequence = 0;
  const service = createLayersService({ directory,
    resolveAsset: async url => { assert.equal(url, "/uploads/source.png"); return { filePath: sourcePath }; },
    createTarget: async (_context, name, ext) => {
      const fileName = `${++sequence}-${name}${ext}`;
      return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` };
    }
  });
  initializeCanvas(() => { throw new Error("No canvas required"); }, (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }));
  const layer = { id: "large", name: "Large image", url: "/uploads/source.png", x: 0, y: 0, width, height, opacity: 1, visible: true, locked: false };
  for (const [name, extra] of [["adjusted", { adjustments: { brightness: 10 } }], ["blended", { blendMode: "multiply" }]]) {
    await t.test(name, async () => {
      const document = validateLayerDocument({ id: name, width, height, layers: [{ ...layer, ...extra }] });
      const saved = (await service.save({ document })).document;
      const png = await sharp(await readFile(path.join(directory, path.basename(saved.items[0].url)))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      assert.equal(png.info.width, width); assert.equal(png.info.height, height); assert.equal(png.info.channels, 4);
      assert.deepEqual(saved.layers, document.layers, "export retains editable settings and the original source");
      // Check nontransparent pixels against independent brightness math; a lone Multiply layer has no backdrop to darken.
      for (let i = 0, count = 0; i < pixels.length && count < 100; i += 4) {
        if (pixels[i + 3] < 128) continue;
        count++;
        assert.equal(png.data[i + 3], pixels[i + 3], "export preserves partial alpha");
        for (let c = 0; c < 3; c++) {
          const expected = Math.min(255, pixels[i + c] + (name === "adjusted" ? 25.5 : 0));
          assert.ok(Math.abs(png.data[i + c] - expected) <= 4, "full-size rendering preserves color and alpha rounding");
        }
      }
      const psdPath = path.join(directory, `${name}.psd`);
      await renderLayersPsd(document, [sourcePath], psdPath);
      const psd = readPsd(await readFile(psdPath), { useImageData: true, skipThumbnail: true });
      assert.equal(psd.width, width); assert.equal(psd.height, height); assert.equal(psd.children.length, 1);
      assert.equal(psd.children[0].blendMode, name === "blended" ? "multiply" : "normal");
      for (let i = 0; i < 400; i += 4) {
        assert.equal(psd.imageData.data[i + 3], png.data[i + 3]);
        for (let c = 0; c < 3; c++) assert.ok(Math.abs(psd.imageData.data[i + c] - png.data[i + c]) * png.data[i + 3] / 255 <= 2);
      }
      assert.deepEqual(await readFile(sourcePath), buffer, "export never overwrites the source image");
    });
  }
});

test("Generated-wrapper size allowance does not remove raster or document limits", async () => {
  await assert.rejects(raster(Buffer.alloc(32 * 1024 * 1024 + 1)), /file size limit/);
  const image = await sharp({ create: { width: 1, height: 1, channels: 4, background: "red" } }).png().toBuffer();
  await assert.rejects(applyLayerAdjustments({ buffer: image, width: 8192, height: 8192 }, { width: 1, height: 1, adjustments: { brightness: 10 } }), /adjustments/);
  assert.throws(() => validateLayerDocument({ width: 8192, height: 8192, layers: [] }));
  await assert.rejects(raster(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1"/></svg>')), /PNG, JPEG or WebP/);
});
