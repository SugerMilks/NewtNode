import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { imageEditorDefaults, rememberEditorLayerImages } from "../src/imageEditor.js";
import { undoImageEditor, zoomImageEditor } from "../test/browser/imageEditorControls.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-layer-compare-"));
const solid = color => sharp({ create: { width: 300, height: 200, channels: 4, background: color } }).png().toBuffer();
const originalPixels = Buffer.alloc(300 * 200 * 4), maskPixels = Buffer.alloc(300 * 200 * 4);
for (let y = 0; y < 200; y++) for (let x = 0; x < 300; x++) {
  const i = (y * 300 + x) * 4, mask = x >= 250 ? 0 : x >= 100 && x < 150 ? 128 : 255;
  if (x < 150) originalPixels.set([200, 40, 20, 128], i);
  maskPixels.set([mask, mask, mask, 255], i);
}
const encode = pixels => sharp(pixels, { raw: { width: 300, height: 200, channels: 4 } }).png().toBuffer();
const assets = new Map([
  ["/uploads/editor-bg.png", await solid("#203040")],
  ["/uploads/editor-original-bg.png", await solid("#a05020")],
  ["/uploads/editor-subject.png", await solid("#20c030")],
  ["/uploads/editor-original-subject.png", await encode(originalPixels)],
  ["/uploads/editor-mask.png", await encode(maskPixels)],
  ["/uploads/editor-cover.png", await solid("#3030d0")],
  ["/uploads/editor-whole.png", await solid("#ff00ff")]
]);
const layer = (id, url, x, y, width, height, extra = {}) => ({ id, name: id, url, x, y, width, height, opacity: 1, visible: true, locked: false, ...extra });
const document = { id: "comparison", width: 800, height: 450, sourceUrl: "/uploads/editor-whole.png", layers: [
  layer("Background", "/uploads/editor-bg.png", 0, 0, 800, 450, { adjustments: { brightness: 10 } }),
  layer("Subject", "/uploads/editor-subject.png", 260, 100, 300, 200, { opacity: .7, maskUrl: "/uploads/editor-mask.png", adjustments: { brightness: 15 } }),
  layer("Cover", "/uploads/editor-cover.png", 340, 150, 100, 80, { locked: true })
] };
const originals = rememberEditorLayerImages(document.layers.map(item => ({ ...item, adjustments: undefined,
  url: item.id === "Subject" ? "/uploads/editor-original-subject.png" : item.id === "Background" ? "/uploads/editor-original-bg.png" : item.url })));
const initial = { ...imageEditorDefaults(), imageEditorDocument: document, imageEditorLayerImages: originals };
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }), errors = [], requests = [];
  page.setDefaultTimeout(15000); page.on("pageerror", error => errors.push(error.message));
  await page.route("**/editor-*.png", route => {
    const asset = assets.get(new URL(route.request().url()).pathname);
    assert.ok(asset, route.request().url()); return route.fulfill({ contentType: "image/png", body: asset });
  });
  await page.route(/^https?:\/\/[^/]+\/api\//, route => { requests.push(route.request().url()); return route.abort(); });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-editor-node.html?empty`);
  const button = name => page.getByRole("button", { name, exact: true });
  const compare = button("Compare selected layer"), board = page.locator(".layers-artboard");
  const divider = page.getByRole("slider", { name: "Layers comparison divider", exact: true });
  const row = id => page.locator(`.layers-list-row[data-layer-id="${id}"]`);
  const state = async () => { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); return page.getByLabel("Editor state", { exact: true }).textContent().then(JSON.parse); };
  const load = async data => { await page.evaluate(data => localStorage.setItem("qa-image-editor", JSON.stringify(data)), data); await page.reload(); await button("Open Editor").click(); };
  const settleImages = () => board.locator("img").evaluateAll(images => Promise.all(images.map(image => image.decode())));
  async function samples(key) {
    await divider.focus(); await page.keyboard.press(key); await settleImages();
    const { data, info } = await sharp(await board.screenshot()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return Object.fromEntries(Object.entries({ background: [60, 320], subject: [290, 125], hole: [450, 125], mask: [535, 125], cover: [375, 180] }).map(([name, [x, y]]) => {
      const offset = (Math.floor(y / 450 * info.height) * info.width + Math.floor(x / 800 * info.width)) * 4;
      return [name, [...data.subarray(offset, offset + 4)]];
    }));
  }
  const difference = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0);
  await load(initial); await row("Subject").click(); const before = await state();
  await compare.click(); assert.equal(await compare.getAttribute("aria-pressed"), "true");
  const edited = await samples("Home"), original = await samples("End");
  for (const unchanged of ["background", "cover", "mask"]) assert.deepEqual(original[unchanged], edited[unchanged], `${unchanged} must stay unchanged`);
  assert.ok(difference(original.subject, edited.subject) > 60, "selected original pixels replace the edited pixels");
  assert.deepEqual(original.hole, original.background, "transparent original pixels reveal the background, not the edited subject");
  assert.ok(difference(edited.hole, edited.background) > 60);
  assert.equal(await board.locator("img.layers-original").count(), 0, "do not use the unrelated document source image");
  assert.deepEqual(await state(), before, "comparison never mutates or publishes the document");

  console.log("Following selection, foreground occlusion, transparency, masks and current composition");
  await row("Background").click(); assert.equal(await compare.getAttribute("aria-pressed"), "true");
  const backgroundBefore = await samples("End"), backgroundAfter = await samples("Home");
  assert.ok(difference(backgroundBefore.background, backgroundAfter.background) > 60);
  assert.deepEqual(backgroundBefore.cover, backgroundAfter.cover);
  assert.ok((await board.locator(".layers-wipe-original img").evaluateAll(images => images.map(image => image.getAttribute("src")))).includes("/uploads/editor-subject.png"));
  await row("Cover").locator(".layers-grip").click(); assert.equal(await compare.isDisabled(), false, "visible locked layers are read-only comparable");
  await row("Subject").click(); await row("Background").click({ modifiers: ["Shift"] });
  assert.equal(await compare.isDisabled(), true); assert.equal(await divider.count(), 0);
  await row("Subject").click(); await compare.click(); await button("Hide Subject").click();
  assert.equal(await compare.isDisabled(), true); assert.equal(await divider.count(), 0);
  await button("Show Subject").click(); await compare.click();
  await row("Subject").click({ modifiers: ["Shift"] }); assert.equal(await compare.isDisabled(), true); assert.equal(await divider.count(), 0);
  await row("Subject").click(); await compare.click();

  console.log("Divider navigation stays local; compare cannot consume an Undo step");
  await divider.focus(); await page.keyboard.press("Home"); await page.keyboard.press("Shift+ArrowRight");
  assert.equal(await divider.getAttribute("aria-valuenow"), "10");
  await zoomImageEditor(page);
  let box = await board.boundingBox(), grab = await divider.boundingBox();
  await page.mouse.move(grab.x + 16, grab.y + grab.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width * .65, grab.y + grab.height / 2, { steps: 4 }); await page.mouse.up();
  assert.ok(Math.abs(Number(await divider.getAttribute("aria-valuenow")) - 65) <= 1);
  grab = await divider.boundingBox(); await page.mouse.move(grab.x + 16, grab.y + grab.height / 2); await page.mouse.down();
  await page.mouse.move(grab.x + 90, grab.y + grab.height / 2); await page.keyboard.press("Escape"); await page.mouse.up();
  assert.ok(Math.abs(Number(await divider.getAttribute("aria-valuenow")) - 65) <= 1);
  await zoomImageEditor(page, "0"); await compare.click();
  await button("Layer adjustments").click(); await page.getByLabel("Layer brightness", { exact: true }).fill("25");
  await compare.click(); await divider.focus(); await page.keyboard.press("Home"); await page.keyboard.press("End"); await compare.click();
  await undoImageEditor(page); assert.equal((await state()).imageEditorDocument.layers[1].adjustments.brightness, 15);
  await undoImageEditor(page, true); assert.equal((await state()).imageEditorDocument.layers[1].adjustments.brightness, 25);
  await compare.click(); await divider.focus(); await page.keyboard.press("Home");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowRight");
  await page.screenshot({ path: path.join(directory, "selected-layer-desktop.png") });
  const saved = await state(); await button("Close Image Editor").click(); await page.reload(); await button("Open Editor").click(); await row("Subject").click(); await compare.click();
  assert.deepEqual((await samples("End")).subject, original.subject, "reopening retains the per-layer original");
  assert.deepEqual(await state(), saved);

  console.log("Transforms, blending, inherited state and documents without a source image");
  const transformed = { ...initial, imageEditorDocument: { ...document, sourceUrl: "", folders: [{ id: "folder", name: "Group", visible: true, locked: true }],
    layers: document.layers.map(item => item.id === "Subject" ? { ...item, folderId: "folder", rotation: 25, blendMode: "multiply" } : item) } };
  await load(transformed); await row("Subject").locator(".layers-grip").click(); await compare.click(); await settleImages();
  const styles = await board.evaluate(board => {
    const edited = board.querySelector('[data-layer-id="Subject"]'), original = [...board.querySelectorAll(".layers-wipe-original .layers-object")][1];
    const values = el => ({ box: el.getAttribute("style"), mask: el.querySelector("img").style.maskImage, opacity: el.querySelector("img").style.opacity });
    return { edited: values(edited), original: values(original) };
  });
  assert.deepEqual(styles.original, styles.edited);
  await page.locator('[data-folder-id="folder"] .layers-folder-symbol').click(); assert.equal(await compare.isDisabled(), true); assert.equal(await divider.count(), 0);
  await row("Subject").locator(".layers-grip").click(); await compare.click(); await button("Unlock folder Group").click(); await button("Hide folder Group").click();
  assert.equal(await compare.isDisabled(), true); assert.equal(await divider.count(), 0);
  await button("Show folder Group").click(); await compare.click();
  await page.setViewportSize({ width: 390, height: 844 }); await page.screenshot({ path: path.join(directory, "selected-layer-mobile.png") });
  assert.equal(await page.locator(".image-editor-dialog").evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  assert.deepEqual(requests, []); assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, paidCalls: 0, writes: 0, screenshots: directory }));
} finally { await browser?.close(); await server.close(); }
