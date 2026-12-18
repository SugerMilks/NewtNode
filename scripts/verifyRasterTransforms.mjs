import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { undoImageEditor } from "../test/browser/imageEditorControls.mjs";
import { layerLocalToWorld, rotateLayerPoint } from "../src/rasterLayerGeometry.js";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url)), screenshots = await mkdtemp(path.join(tmpdir(), "newtnode-transform-"));
const colors = [[220, 40, 60], [40, 190, 80], [40, 90, 220], [220, 190, 40]], raw = Buffer.alloc(200 * 280 * 4);
for (let y = 0; y < 280; y++) for (let x = 0; x < 200; x++) raw.set([...colors[(x >= 100 ? 1 : 0) + (y >= 140 ? 2 : 0)], 255], (y * 200 + x) * 4);
const subject = await sharp(raw, { raw: { width: 200, height: 280, channels: 4 } }).png().toBuffer();
const background = await sharp({ create: { width: 800, height: 450, channels: 4, background: "#334455" } }).png().toBuffer();
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }), errors = [], requests = [];
  page.setDefaultTimeout(15000); page.on("pageerror", error => errors.push(error.message)); page.on("dialog", dialog => dialog.accept());
  await page.route("**/uploads/editor-*.png", route => route.fulfill({ contentType: "image/png", body: route.request().url().endsWith("editor-bg.png") ? background : subject }));
  await page.route(/^https?:\/\/[^/]+\/api\//, route => { requests.push(route.request().url()); return route.abort(); });
  const button = name => page.getByRole("button", { name, exact: true });
  const tick = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const doc = async () => { await tick(); return JSON.parse(await page.getByLabel("Editor state", { exact: true }).textContent()).imageEditorDocument; };
  const current = async () => (await doc()).layers[1];
  const undo = () => undoImageEditor(page), redo = () => undoImageEditor(page, true);
  const row = name => page.locator(".layers-list-row").filter({ has: page.getByLabel(`Name ${name}`, { exact: true }) });
  const field = name => page.getByLabel(`Layer ${name} value (${name === "rotation" ? "deg" : "px"})`, { exact: true });
  const set = async (name, value) => { await field(name).fill(String(value)); await field(name).press("Enter"); await tick(); };
  const position = async local => { const layer = await current(), rect = await page.locator(".layers-artboard").boundingBox(), p = layerLocalToWorld(local, layer); return { x: rect.x + p.x * rect.width / 800, y: rect.y + p.y * rect.height / 450 }; };
  async function checkPixels() {
    await page.waitForFunction(() => { const images = [...document.querySelectorAll(".layers-artboard img")]; return images.length >= 2 && images.every(image => image.complete && image.naturalWidth); });
    await page.locator(".layers-artboard img").evaluateAll(images => Promise.all(images.map(image => image.decode())));
    const points = [];
    for (const local of [{ x: .25, y: .25 }, { x: .75, y: .25 }, { x: .25, y: .75 }, { x: .75, y: .75 }]) points.push(await position(local));
    await tick(); const shot = await sharp(await page.screenshot()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [index, p] of points.entries()) {
      const offset = (Math.round(p.y) * shot.info.width + Math.round(p.x)) * 4;
      assert.deepEqual([...shot.data.subarray(offset, offset + 3)], colors[index], "visible pixels follow the full transform");
    }
  }
  async function resize(corner, dx, dy, alt = false) {
    const before = await doc(), layer = before.layers[1], handle = page.locator(`.layers-resize-${corner}`), box = await handle.boundingBox();
    const scale = (await page.locator(".layers-artboard").boundingBox()).width / 800, delta = rotateLayerPoint(dx, dy, layer.rotation || 0);
    if (alt) await page.keyboard.down("Alt");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + delta.x * scale, box.y + box.height / 2 + delta.y * scale, { steps: 5 });
    return before;
  }
  const finish = async () => { await page.mouse.up(); await page.keyboard.up("Alt"); await page.keyboard.up("Shift"); };
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-editor-node.html`);
  await button("Open Editor").click(); await row("Subject").waitFor();
  assert.equal(await page.locator(".layers-transform-panel").count(), 0);
  await button("Transform").click(); assert.equal(await button("Transform").getAttribute("aria-expanded"), "true");
  assert.equal(await button("Link transform dimensions").getAttribute("aria-pressed"), "true");
  await checkPixels();
  console.log("Flips, rotation, linked dimensions, and exact Undo/Redo");
  const initial = await doc();
  await button("Flip horizontal").click(); assert.equal((await current()).flipX, true); await checkPixels();
  await undo(); assert.deepEqual((await doc()).layers, initial.layers); await redo(); assert.equal((await current()).flipX, true);
  await button("Flip vertical").focus(); await page.keyboard.press("Space"); assert.equal((await current()).flipY, true); await checkPixels();
  await button("Rotate 90 degrees clockwise").click(); assert.equal((await current()).rotation, 90); await checkPixels();
  await button("Rotate 90 degrees counterclockwise").click(); assert.equal((await current()).rotation || 0, 0);
  await set("rotation", 30); await checkPixels();
  await set("width", 250); assert.equal((await current()).height, 350); await undo();
  await button("Link transform dimensions").click();
  await set("width", 260); assert.equal((await current()).height, 280); await set("height", 200); await checkPixels();
  assert.equal(await page.locator(".layers-resize").count(), 8);
  const fixed = await current();
  await field("width").fill("500"); await field("width").press("Escape"); assert.deepEqual(await current(), fixed);
  await field("width").fill("invalid"); await field("width").press("Enter"); assert.deepEqual(await current(), fixed);
  console.log("Independent handles preserve rotated anchors, Shift ratio, Option center, and cancellation");
  for (const corner of ["n", "s", "e", "w", "nw", "ne", "sw", "se"]) {
    const before = await resize(corner, 24, 12, true); await finish(); const after = await current(), prior = before.layers[1];
    assert.ok(Math.abs(after.x + after.width / 2 - prior.x - prior.width / 2) <= .5);
    assert.ok(Math.abs(after.y + after.height / 2 - prior.y - prior.height / 2) <= .5);
    if (corner === "e" || corner === "w") assert.equal(after.height, prior.height);
    if (corner === "n" || corner === "s") assert.equal(after.width, prior.width);
    await undo(); assert.deepEqual((await doc()).layers, before.layers); await redo(); assert.deepEqual(await current(), after); await undo();
  }
  let before = await resize("se", 70, 12), stretched = await current();
  assert.notEqual(stretched.width / stretched.height, fixed.width / fixed.height);
  await page.keyboard.down("Shift"); let proportional = await current();
  assert.ok(Math.abs(proportional.width / proportional.height - fixed.width / fixed.height) < .01);
  await page.keyboard.up("Shift"); assert.deepEqual(await current(), stretched);
  await page.keyboard.down("Alt"); let centered = await current(); assert.equal(centered.width, fixed.width + 140);
  await finish(); await undo(); assert.deepEqual((await doc()).layers, before.layers);
  for (const cancel of ["Escape", "blur", "pointercancel"]) {
    before = await resize("se", 50, 20);
    if (cancel === "Escape") await page.keyboard.press("Escape");
    else if (cancel === "blur") await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    else await page.locator(".layers-resize-se").dispatchEvent(cancel, { pointerId: 1 });
    await finish(); assert.deepEqual((await doc()).layers, before.layers);
  }
  console.log("Masking and Clone Stamp still paint at the clicked native source coordinates");
  await button("Layer Mask").click(); await page.locator("canvas.raster-stamp-preview").waitFor();
  await page.getByLabel("Mask brush size", { exact: true }).fill("20"); await page.getByLabel("Mask brush hardness", { exact: true }).fill("100");
  let p = await position({ x: .25, y: .25 }); await page.mouse.click(p.x, p.y); await tick();
  const pixels = async () => { await tick(); return page.locator("canvas.raster-stamp-preview").evaluate(el => [...el.getContext("2d").getImageData(50, 70, 1, 1).data]); };
  assert.equal((await pixels())[3], 0); await undo(); assert.equal((await pixels())[3], 255); await redo(); assert.equal((await pixels())[3], 0);
  await button("Close mask tools").click();
  await page.getByRole("alertdialog", { name: "Discard mask changes?" }).getByRole("button", { name: "Discard" }).click();
  assert.deepEqual(await current(), fixed);
  await button("Clone Stamp").click(); await page.locator("canvas.raster-stamp-preview").waitFor();
  await page.getByLabel("Stamp size", { exact: true }).fill("20"); await page.getByLabel("Stamp hardness", { exact: true }).fill("100");
  await page.keyboard.down("Alt"); p = await position({ x: .75, y: .75 }); await page.mouse.click(p.x, p.y); await page.keyboard.up("Alt");
  p = await position({ x: .25, y: .25 }); await page.mouse.click(p.x, p.y); await tick(); assert.deepEqual((await pixels()).slice(0, 3), colors[3]);
  await button("Close Clone Stamp").click();
  await page.getByRole("alertdialog", { name: "Discard stamp strokes?" }).getByRole("button", { name: "Discard" }).click();
  assert.deepEqual(await current(), fixed);
  console.log("Grouped transforms retain locks, persist after reopening, and fit desktop/mobile");
  await row("Background").locator(".layers-grip").click({ modifiers: ["Shift"] });
  assert.equal(await button("Link transform dimensions").isDisabled(), true); assert.equal(await page.locator(".layers-resize").count(), 4);
  before = await doc(); await button("Flip horizontal").click(); const group = await doc(); assert.notDeepEqual(group.layers[0], before.layers[0]);
  await undo(); assert.deepEqual((await doc()).layers, before.layers);
  await button("Lock Background").click(); before = await doc(); await button("Flip vertical").click(); assert.deepEqual((await doc()).layers[0], before.layers[0]); await undo();
  await row("Subject").locator(".layers-grip").click();
  await page.screenshot({ path: path.join(screenshots, "transform-desktop.png") });
  const saved = await doc(); await button("Close Image Editor").click(); await page.reload(); await button("Open Editor").click();
  assert.deepEqual((await doc()).layers, saved.layers); assert.equal(await page.locator(".layers-transform-panel").count(), 0); await checkPixels();
  await button("Transform").click(); await page.setViewportSize({ width: 390, height: 1000 }); await button("Flip horizontal").click(); await undo();
  await page.screenshot({ path: path.join(screenshots, "transform-mobile.png") });
  assert.equal(await page.locator(".image-editor-dialog").evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  for (const name of ["width", "height", "rotation"]) assert.equal(await field(name).evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  await button("Hide Transform").click(); assert.equal(await page.locator(".layers-transform-panel").count(), 0);
  assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  console.log(JSON.stringify({ ok: true, screenshots, paidCalls: 0 }));
} finally { await browser?.close(); await server.close(); }
