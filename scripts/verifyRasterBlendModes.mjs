import assert from "node:assert/strict";
import { undoImageEditor } from "../test/browser/imageEditorControls.mjs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { createLayersService } from "../server/image-layers.js";
import { rasterBlendModes } from "../src/rasterLayerBlend.js";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url)), directory = await mkdtemp(path.join(tmpdir(), "newtnode-blends-"));
await writeFile(path.join(directory, "editor-bg.png"), await sharp({ create: { width: 800, height: 450, channels: 4, background: { r: 51, g: 153, b: 204, alpha: .4 } } }).png().toBuffer());
await writeFile(path.join(directory, "editor-subject.png"), await sharp({ create: { width: 200, height: 280, channels: 4, background: { r: 204, g: 77, b: 26, alpha: .7 } } }).png().toBuffer());
let sequence = 0;
const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }),
  createTarget: async (_context, name, extension) => { const fileName = `editor-${++sequence}-${name}${extension}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; } });
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }), errors = [], unexpected = [], saves = [];
  page.setDefaultTimeout(15000); page.on("pageerror", error => errors.push(error.message)); page.on("dialog", dialog => dialog.accept());
  await page.route("**/editor-*.png", async route => route.fulfill({ contentType: "image/png", body: await readFile(path.join(directory, path.basename(new URL(route.request().url()).pathname))) }));
  let support = true;
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const pathname = new URL(route.request().url()).pathname, reply = data => route.fulfill({ contentType: "application/json", body: JSON.stringify(data) });
    if (pathname === "/api/health") return reply({ routes: { imageLayers: true, imageLayerBlendModes: support, imageLayerFolders: true, imageLayerAdjustments: true, imageLayerMasks: true } });
    if (pathname === "/api/node/image-layers-save") { const body = route.request().postDataJSON(); saves.push(body); return reply(await service.save(body)); }
    unexpected.push(pathname); return route.abort();
  });
  const url = `http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-editor-node.html`;
  await page.goto(url);
  const button = name => page.getByRole("button", { name, exact: true }), menu = page.getByLabel("Layer blend mode", { exact: true });
  const state = async () => { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); return page.getByLabel("Editor state", { exact: true }).textContent().then(JSON.parse); };
  const layer = async () => (await state()).imageEditorDocument.layers.at(-1);
  const undo = () => undoImageEditor(page), redo = () => undoImageEditor(page, true);
  const row = name => page.locator(".layers-list-row").filter({ has: page.getByLabel(`Name ${name}`, { exact: true }) });
  const center = async png => {
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const i = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4;
    return [...data.slice(i, i + 4)];
  };
  const matches = (actual, expected, label) => actual.slice(0, 3).forEach((v, i) => assert.ok(Math.abs(v - expected[i]) <= 3, `${label}: ${actual} vs ${expected}`));
  await button("Open Editor").click(); assert.equal(await menu.inputValue(), "normal");
  assert.equal(await button("Layer adjustments").getAttribute("aria-expanded"), "false");
  assert.deepEqual(await menu.locator("option").allTextContents(), rasterBlendModes.map(mode => mode.label));
  await button("Hand tool (H)").click();
  console.log("Comparing actual artboard, thumbnail and merged-sampling pixels with transparent PNG exports");
  for (const mode of rasterBlendModes) {
    await menu.selectOption(mode.value);
    const doc = (await state()).imageEditorDocument;
    assert.equal((await layer()).blendMode || "normal", mode.value);
    const saved = (await service.save({ document: doc })).document;
    const png = await readFile(path.join(directory, path.basename(saved.items[0].url)));
    for (const gray of [32, 180]) {
      await page.locator(".layers-artboard").evaluate((el, gray) => { el.style.backgroundImage = "none"; el.style.backgroundColor = `rgb(${gray},${gray},${gray})`; }, gray);
      const expected = await center(await sharp(png).flatten({ background: { r: gray, g: gray, b: gray } }).png().toBuffer());
      matches(await center(await page.locator(".layers-artboard").screenshot()), expected, `${mode.value} artboard against ${gray}`);
    }
    const sampled = await page.evaluate(async doc => {
      const { canvasLayerBlend } = await import("/src/rasterLayerBlend.js");
      const canvas = document.createElement("canvas"); canvas.width = doc.width; canvas.height = doc.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      for (const layer of doc.layers) {
        const image = new Image(); image.src = layer.url; await image.decode();
        ctx.globalCompositeOperation = canvasLayerBlend(layer); ctx.globalAlpha = layer.opacity; ctx.drawImage(image, layer.x, layer.y, layer.width, layer.height);
      }
      return Array.from(ctx.getImageData(400, 225, 1, 1).data);
    }, doc);
    matches(sampled, await center(png), `${mode.value} stamp composite`);
    await button("Close Image Editor").click();
    const thumbnailExpected = await center(await sharp(png).flatten({ background: "#141414" }).png().toBuffer());
    matches(await center(await page.locator(".image-editor-preview").screenshot()), thumbnailExpected, `${mode.value} node thumbnail`);
    await button("Open Editor").click(); await button("Hand tool (H)").click();
  }
  assert.equal(saves.length, 0, "changing modes never saves or generates automatically");
  await menu.selectOption("multiply"); await undo(); assert.equal(await menu.inputValue(), "lighten"); await redo(); assert.equal(await menu.inputValue(), "multiply");
  await menu.focus(); await page.keyboard.press("Meta+z"); assert.equal(await menu.inputValue(), "lighten"); await page.keyboard.press("Meta+Shift+z"); assert.equal(await menu.inputValue(), "multiply");
  assert.equal(await button("Separate Layer").isDisabled(), true); assert.match(await button("Separate Layer").getAttribute("title"), /Normal/);
  await row("Background").click({ modifiers: ["Shift"] }); assert.equal(await menu.inputValue(), "mixed");
  await menu.selectOption("screen"); assert.ok((await state()).imageEditorDocument.layers.every(layer => layer.blendMode === "screen"));
  await undo(); assert.equal(await menu.inputValue(), "mixed"); assert.equal((await state()).imageEditorDocument.layers[0].blendMode, undefined);
  await row("Subject").click(); await button("Lock Subject").click(); assert.equal(await menu.isDisabled(), true); await button("Unlock Subject").click();
  await button("Duplicate layer (Command/Ctrl D)").click(); assert.equal((await layer()).blendMode, "multiply"); await undo();
  await button("Layer adjustments").click(); await page.getByLabel("Layer opacity", { exact: true }).fill("0.6");
  support = false; await button("Update Output").click(); await page.getByRole("alert").filter({ hasText: "Restart NewtNode" }).waitFor(); assert.equal(saves.length, 0);
  support = true; await button("Update Output").click(); await page.waitForFunction(() => JSON.parse(localStorage.getItem("qa-image-editor")).imageEditorVersions.length === 1);
  assert.equal(saves[0].document.layers.at(-1).blendMode, "multiply");
  await button("Close Image Editor").click(); await page.reload(); await button("Open Editor").click(); assert.equal(await menu.inputValue(), "multiply");
  await row("Background").click({ modifiers: ["Shift"] });
  await button("Merge Selected Layers").click(); await page.waitForFunction(() => JSON.parse(localStorage.getItem("qa-image-editor")).imageEditorDocument.layers.length === 3);
  assert.equal((await layer()).blendMode, undefined); assert.ok((await state()).imageEditorDocument.layers.slice(0, 2).every(layer => !layer.visible));
  await undo(); assert.equal(await menu.inputValue(), "mixed"); await row("Subject").click(); assert.equal(await menu.inputValue(), "multiply"); assert.equal((await layer()).opacity, .6);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 }); await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(directory, `blends-${width}.png`) });
    assert.equal(await menu.isVisible(), true);
    assert.equal(await page.locator(".image-editor-dialog").evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
    const bounds = await menu.boundingBox(); assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
  }
  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
  console.log(JSON.stringify({ ok: true, paidCalls: 0, screenshots: directory }));
} finally { await browser?.close(); await server.close(); }
