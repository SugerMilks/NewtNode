import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { initializeCanvas, readPsd } from "ag-psd";
import { rasterBlendModes, normalizeRasterBlendMode, rasterBlendMode, psdLayerBlend } from "../src/rasterLayerBlend.js";
import { validateLayerDocument } from "../src/imageLayers.js";
import { sameRasterLayers, duplicateRasterSelection } from "../src/rasterLayerSelection.js";
import { RasterEditorHistory, editorHistorySnapshot } from "../src/rasterEditorHistory.js";
import { applyRasterLayerEdit } from "../src/rasterLayerEdit.js";
import { applyCloneStamp } from "../src/rasterCloneStamp.js";
import { insertLayerSeparation } from "../src/rasterLayerSeparation.js";
import { createLayersService } from "../server/image-layers.js";
import { renderLayersPsd } from "../server/image-layers-psd.js";

const layer = { id: "subject", name: "Subject", url: "/uploads/subject.png", x: 0, y: 0, width: 32, height: 32, opacity: 1, visible: true, locked: false };
const document = { id: "blend", width: 32, height: 32, layers: [layer] };
const rgba = buffer => sharp(buffer).ensureAlpha().raw().toBuffer();
const solid = (color, alpha = 1) => sharp({ create: { width: 32, height: 32, channels: 4, background: { r: color[0], g: color[1], b: color[2], alpha } } }).png().toBuffer();
const close = (actual, expected, tolerance = 2) => actual.forEach((n, i) => assert.ok(Math.abs(n - expected[i]) <= tolerance, `${actual} should match ${expected}`));

test("Blend modes validate, preserve legacy Normal and survive edits, copies and Undo/Redo", () => {
  assert.equal(normalizeRasterBlendMode(), "normal");
  assert.equal(validateLayerDocument(document).layers[0].blendMode, undefined);
  assert.equal(validateLayerDocument({ ...document, layers: [{ ...layer, blendMode: "normal" }] }).layers[0].blendMode, undefined);
  for (const blendMode of [null, "unsupported", "Multiply", {}, 1, "source-in"]) assert.throws(() => validateLayerDocument({ ...document, layers: [{ ...layer, blendMode }] }), /blend mode/);
  for (const { value: blendMode } of rasterBlendModes) {
    const target = { ...layer, blendMode }, doc = { ...document, layers: [target] };
    assert.equal(rasterBlendMode(validateLayerDocument(JSON.parse(JSON.stringify(doc))).layers[0]), blendMode);
    assert.equal(sameRasterLayers([layer], [target]), blendMode === "normal");
    assert.equal(rasterBlendMode(duplicateRasterSelection(doc, [layer.id], () => "copy").layers[1]), blendMode);
    const result = { url: "/outputs/edit.png", alphaUrl: "/outputs/edit.png", preserveAlpha: true };
    assert.equal(applyRasterLayerEdit([target], target, result)[0].blendMode, blendMode);
    assert.equal(applyCloneStamp([target], target, result.url)[0].blendMode, blendMode);
    if (blendMode !== "normal") assert.throws(() => insertLayerSeparation(doc, target, {}, "folder"), /Normal/);
  }
  const target = { ...layer, blendMode: "multiply" }, history = new RasterEditorHistory();
  history.record(editorHistorySnapshot(document, [layer], []), editorHistorySnapshot(document, [target], []));
  assert.deepEqual(history.undo().layers, [layer]); assert.deepEqual(history.undo(true).layers, [target]);
});

// Independent W3C sRGB reference, including transparent backdrops and source-over alpha.
function expectedBlend(back, front, ab, as, mode) {
  const alpha = as + ab * (1 - as);
  const rgb = back.map((v, i) => {
    const b = v / 255, s = front[i] / 255;
    const blended = mode === "multiply" ? b * s : mode === "screen" ? b + s - b * s : mode === "overlay" ? (b <= .5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s))
      : mode === "soft-light" ? (s <= .5 ? b - (1 - 2 * s) * b * (1 - b) : b + (2 * s - 1) * ((b <= .25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b)) - b))
        : mode === "darken" ? Math.min(b, s) : mode === "lighten" ? Math.max(b, s) : s;
    return Math.round(((1 - as) * ab * b + as * ((1 - ab) * s + ab * blended)) / (alpha || 1) * 255);
  });
  return [...rgb, Math.round(alpha * 255)];
}

test("PNG and PSD blend pixels agree with sRGB math while retaining editable masks, opacity and pass-through folders", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newt-blend-")); t.after(() => rm(directory, { recursive: true, force: true }));
  const back = [51, 153, 204], front = [204, 77, 26];
  let seq = 0;
  const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }),
    createTarget: async (_context, name, ext) => { const fileName = `${++seq}-${name}${ext}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; } });
  initializeCanvas(() => { throw new Error("No canvas required"); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));
  await writeFile(path.join(directory, "mask.png"), await solid([128, 128, 128]));
  for (const { value: blendMode } of rasterBlendModes) {
    for (const variant of ["opaque", "transparent", "masked"]) {
      const ab = variant === "transparent" ? 0 : variant === "masked" ? 102 / 255 : 1;
      const sourceAlpha = variant === "masked" ? 178 / 255 : 1, opacity = variant === "masked" ? .6 : 1;
      const bg = await solid(back, ab), fg = await solid(front, sourceAlpha);
      const bgPath = path.join(directory, "background.png"), fgPath = path.join(directory, "subject.png");
      await writeFile(bgPath, bg); await writeFile(fgPath, fg);
      const top = { ...layer, blendMode, folderId: "group", opacity, ...(variant === "masked" ? { maskUrl: "/uploads/mask.png" } : {}) };
      const doc = { ...document, layers: [{ ...layer, id: "background", url: "/uploads/background.png" }, top], folders: [{ id: "group", name: "Foreground", visible: true, locked: false, collapsed: false }] };
      const { document: saved } = await service.save({ document: doc });
      const png = await rgba(await readFile(path.join(directory, path.basename(saved.items[0].url))));
      const actualAlpha = variant === "masked" ? Math.round(Math.round(sourceAlpha * 128) * opacity) / 255 : 1;
      try { close([...png.slice(0, 4)], expectedBlend(back, front, ab, actualAlpha, blendMode), variant === "masked" ? 3 : 2); }
      catch (error) { throw new Error(`${blendMode}/${variant}: ${error.message}`); }
      const individual = await rgba(await readFile(path.join(directory, path.basename(saved.items[2].url))));
      close([...individual.slice(0, 4)], [...front, Math.round(actualAlpha * 255)]);
      const output = path.join(directory, `${blendMode}-${variant}.psd`);
      await renderLayersPsd(doc, [bgPath, fgPath], output, [null, top.maskUrl ? path.join(directory, "mask.png") : null]);
      const psd = readPsd(await readFile(output), { useImageData: true, skipThumbnail: true });
      const group = psd.children.find(child => child.children), child = group.children[0];
      assert.equal(group.blendMode, "pass through"); assert.equal(child.blendMode, psdLayerBlend(top));
      assert.ok(Math.abs(child.opacity - opacity) <= 1 / 255);
      assert.equal(Boolean(child.mask), Boolean(top.maskUrl));
      close([...child.imageData.data.slice(0, 4)], [...front, Math.round(sourceAlpha * 255)]);
      close([...psd.imageData.data.slice(0, 4)], [...png.slice(0, 4)], 3);
      assert.deepEqual(await readFile(fgPath), fg, "source pixels are never baked or overwritten");
      if (variant === "masked") {
        const hidden = await service.save({ document: { ...doc, folders: [{ ...doc.folders[0], visible: false }] } });
        const pixels = await rgba(await readFile(path.join(directory, path.basename(hidden.document.items[0].url))));
        close([...pixels.slice(0, 4)], [...back, 102]);
      }
    }
  }
});
