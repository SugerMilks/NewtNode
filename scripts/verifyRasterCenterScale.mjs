import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { undoImageEditor, zoomImageEditor } from "../test/browser/imageEditorControls.mjs";
import { rasterSelectionBounds } from "../src/rasterLayerSelection.js";
import { rotateLayerPoint } from "../src/rasterLayerGeometry.js";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url)), screenshots = await mkdtemp(path.join(tmpdir(), "newtnode-center-scale-"));
const image = await readFile(path.join(root, "public/storyboard/MOOD_BOARD.png"));
const background = await sharp(image).resize(800, 450).png().toBuffer(), subject = await sharp(image).resize(200, 280).png().toBuffer();
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }), errors = [], requests = [];
  page.setDefaultTimeout(15000); page.on("pageerror", error => errors.push(error.message));
  await page.route("**/uploads/editor-*.png", route => route.fulfill({ contentType: "image/png", body: route.request().url().endsWith("editor-bg.png") ? background : subject }));
  await page.route(/^https?:\/\/[^/]+\/api\//, route => { requests.push(route.request().url()); return route.abort(); });
  const button = name => page.getByRole("button", { name, exact: true });
  const doc = async () => { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); return JSON.parse(await page.getByLabel("Editor state", { exact: true }).textContent()).imageEditorDocument; };
  const undo = () => undoImageEditor(page), redo = () => undoImageEditor(page, true);
  const row = name => page.locator(".layers-list-row").filter({ has: page.getByLabel(`Name ${name}`, { exact: true }) });
  const selectedIds = () => page.locator(".layers-list-row.selected").evaluateAll(rows => rows.map(row => row.dataset.layerId));
  function checkCenter(before, after, ids) {
    const a = rasterSelectionBounds(before.layers, ids, before.folders), b = rasterSelectionBounds(after.layers, ids, after.folders);
    assert.ok(Math.abs(a.x + a.width / 2 - b.x - b.width / 2) <= 1, "horizontal center stays fixed to pixel precision");
    assert.ok(Math.abs(a.y + a.height / 2 - b.y - b.height / 2) <= 1, "vertical center stays fixed to pixel precision");
  }
  async function resize(corner, factor, centered = true) {
    const handle = page.locator(`.layers-resize-${corner}`); await handle.waitFor();
    const before = await doc(), ids = await selectedIds();
    const only = before.layers.filter(layer => ids.includes(layer.id) && !layer.locked);
    const bounds = only.length === 1 ? only[0] : rasterSelectionBounds(before.layers, ids, before.folders);
    const angle = only.length === 1 ? only[0].rotation || 0 : 0;
    const box = await handle.boundingBox();
    const scale = (await page.locator(".layers-artboard").boundingBox()).width / before.width;
    const delta = rotateLayerPoint((corner.includes("w") ? -1 : 1) * bounds.width * (factor - 1) / (centered ? 2 : 1),
      (corner.includes("n") ? -1 : 1) * bounds.height * (factor - 1) / (centered ? 2 : 1), angle);
    if (centered) await page.keyboard.down("Alt");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + delta.x * scale, box.y + box.height / 2 + delta.y * scale, { steps: 6 });
    return { before, ids, handle };
  }
  const finish = async () => { await page.mouse.up(); await page.keyboard.up("Alt"); await page.keyboard.up("Shift"); };
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-editor-node.html`);
  await button("Open Editor").click();
  console.log("All four corners enlarge and shrink around the center; one-step Undo/Redo");
  for (const corner of ["nw", "ne", "sw", "se"]) for (const factor of [1.2, .8]) {
    const g = await resize(corner, factor); await finish(); const after = await doc();
    checkCenter(g.before, after, g.ids);
    assert.ok(Math.abs(after.layers[1].width - g.before.layers[1].width * factor) <= 1);
    assert.ok(Math.abs(after.layers[1].height - g.before.layers[1].height * factor) <= 1);
    assert.deepEqual(after.layers[0], g.before.layers[0]);
    await undo(); assert.deepEqual((await doc()).layers, g.before.layers);
    await redo(); assert.deepEqual((await doc()).layers, after.layers); await undo();
  }
  console.log("Option press/release changes the anchor immediately, without another pointer move");
  let g = await resize("se", 1.1, false), regular = await doc();
  assert.equal(regular.layers[1].x, g.before.layers[1].x); assert.equal(regular.layers[1].y, g.before.layers[1].y);
  await page.keyboard.down("Alt"); let centered = await doc(); checkCenter(g.before, centered, g.ids);
  assert.ok(centered.layers[1].width > regular.layers[1].width);
  await page.keyboard.down("Shift"); assert.deepEqual((await doc()).layers, centered.layers);
  await page.keyboard.up("Alt"); assert.deepEqual((await doc()).layers, regular.layers);
  await page.keyboard.down("Alt"); await finish(); assert.deepEqual((await doc()).layers, centered.layers);
  await undo(); assert.deepEqual((await doc()).layers, g.before.layers);
  await undo(); assert.deepEqual((await doc()).layers, g.before.layers, "modifier changes do not add extra Undo steps");
  await redo(); await undo();
  console.log("Rotated layers, cancellation and zoom retain their center");
  await button("Rotate selected layers").focus(); await page.keyboard.press("Shift+ArrowRight"); await page.keyboard.press("Shift+ArrowRight");
  for (const corner of ["nw", "ne", "sw", "se"]) {
    g = await resize(corner, 1.2); await finish(); const after = await doc(); checkCenter(g.before, after, g.ids);
    assert.equal(after.layers[1].rotation, 30); await undo();
  }
  g = await resize("se", 1.2);
  const expanded = await doc();
  await g.handle.evaluate(el => el.releasePointerCapture(1));
  await finish(); assert.deepEqual((await doc()).layers, expanded.layers, "capture loss is not a cancellation");
  await undo(); assert.deepEqual((await doc()).layers, g.before.layers);
  for (const cancel of ["Escape", "blur", "pointercancel"]) {
    g = await resize("se", 1.2);
    if (cancel === "Escape") await page.keyboard.press("Escape");
    else if (cancel === "blur") await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    else await g.handle.dispatchEvent(cancel, { pointerId: 1 });
    await finish(); assert.deepEqual((await doc()).layers, g.before.layers);
  }
  await zoomImageEditor(page); g = await resize("nw", 1.1); await finish(); checkCenter(g.before, await doc(), g.ids); await undo(); await zoomImageEditor(page, "0");
  await undo(); await undo();
  console.log("Multiple layers and folders share a center; locked layers stay unchanged");
  await row("Background").click({ modifiers: ["Shift"] });
  g = await resize("se", .8); await finish(); checkCenter(g.before, await doc(), g.ids); await undo();
  await button("Lock Background").click();
  g = await resize("ne", 1.2); await finish(); let after = await doc(); checkCenter(g.before, after, g.ids);
  assert.deepEqual(after.layers[0], g.before.layers[0]); await undo(); await button("Unlock Background").click();
  await button("Group selected layers (Command/Ctrl G)").click();
  g = await resize("sw", .8); await finish(); after = await doc(); checkCenter(g.before, after, g.ids); assert.deepEqual(after.folders, g.before.folders);
  await page.screenshot({ path: path.join(screenshots, "center-scale-desktop.png") });
  const saved = await doc(); await button("Close Image Editor").click(); await page.reload(); await button("Open Editor").click();
  assert.deepEqual((await doc()).layers, saved.layers);
  await page.setViewportSize({ width: 390, height: 1000 }); await row("Subject").locator(".layers-grip").click();
  g = await resize("se", .8); await finish(); checkCenter(g.before, await doc(), g.ids);
  await page.screenshot({ path: path.join(screenshots, "center-scale-mobile.png") });
  assert.equal(await page.locator(".image-editor-dialog").evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  console.log(JSON.stringify({ ok: true, screenshots, paidCalls: 0 }));
} finally { await browser?.close(); await server.close(); }
