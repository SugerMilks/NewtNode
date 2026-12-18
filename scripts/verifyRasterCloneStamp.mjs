import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { stampPixelToWorld } from "../src/rasterCloneStamp.js";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const background = await sharp(await readFile(path.join(root, "public/storyboard/MOOD_BOARD.png"))).resize(800, 450).png().toBuffer();
const raw = Buffer.alloc(200 * 280 * 4);
for (let y = 0; y < 280; y++) for (let x = 0; x < 200; x++) raw.set([x, y % 256, (x + y) % 256, Math.min(255, Math.max(0, Math.min(x - 8, 192 - x, y - 8, 272 - y) * 32))], (y * 200 + x) * 4);
const subject = await sharp(raw, { raw: { width: 200, height: 280, channels: 4 } }).png().toBuffer();
const layer = { x: 300, y: 80, width: 200, height: 280, rotation: 25 }, dimensions = { width: 200, height: 280 };
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }), errors = [], unexpected = [], uploads = [], saved = [];
  let fail = false, hold = false, release, uploaded = subject;
  page.on("pageerror", error => { errors.push(error.message); console.error(error.stack); });

  await page.route("**/raster-edit-*.png", route => route.fulfill({ contentType: "image/png", body: route.request().url().includes("subject") ? subject : background }));
  await page.route("**/stamp-result.png", route => route.fulfill({ contentType: "image/png", body: uploaded }));
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const url = new URL(route.request().url()), reply = data => route.fulfill({ contentType: "application/json", body: JSON.stringify(data) });
    if (url.pathname === "/api/health") return reply({ routes: { imageLayers: true, imageLayersRotation: true, imageLayerFolders: true } });
    if (url.pathname === "/api/node/upload-asset") {
      const form = await new Response(route.request().postDataBuffer(), { headers: { "content-type": route.request().headers()["content-type"] } }).formData();
      uploads.push(form); uploaded = Buffer.from(await form.get("asset").arrayBuffer());
      if (hold) await new Promise(resolve => { release = resolve; });
      if (fail) return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Test save failure; strokes preserved." }) });
      return reply({ asset: { localUrl: "/uploads/stamp-result.png" } });
    }
    if (url.pathname === "/api/node/image-layers-save") { const body = route.request().postDataJSON(); saved.push(body); return reply({ document: { ...body.document, id: "saved-stamp", items: [{ url: "/outputs/raster-edit-saved.png", type: "image" }] } }); }
    unexpected.push(url.pathname); return route.abort();
  });
  const screenshots = await mkdtemp(path.join(tmpdir(), "newtnode-clone-stamp-"));
  const url = `http://127.0.0.1:${server.httpServer.address().port}/test/browser/raster-layer-edit.html`;
  const button = name => page.getByRole("button", { name, exact: true });
  const canvas = () => page.locator("canvas.raster-stamp-preview");
  const start = async () => { await button("Clone Stamp").click(); await canvas().waitFor(); };
  const pixel = (x, y) => canvas().evaluate((el, p) => [...el.getContext("2d").getImageData(p.x, p.y, 1, 1).data], { x, y });
  const capture = () => canvas().evaluate(el => el.toDataURL());
  const world = async point => { const rect = await page.locator(".layers-artboard").boundingBox(); return { x: rect.x + point.x * rect.width / 800, y: rect.y + point.y * rect.height / 450 }; };
  const position = point => world(stampPixelToWorld(point, layer, dimensions));
  const click = async (point, alt = false, global = false) => { const p = await (global ? world(point) : position(point)); if (alt) await page.keyboard.down("Alt"); await page.mouse.click(p.x, p.y); if (alt) await page.keyboard.up("Alt"); };
  const near = (a, b, tolerance = 3) => a.forEach((value, i) => assert.ok(Math.abs(value - b[i]) <= tolerance, `${a} vs ${b}`));
  await page.goto(url); await start();
  const initial = await capture(), expected = await pixel(40, 90);
  assert.ok(await button("Apply Stamp").isDisabled()); assert.ok(await button("Save Version").isDisabled()); assert.ok(await button("Export PSD").isDisabled());
  assert.equal(await page.getByLabel("Lock Transparency", { exact: true }).isChecked(), false);
  await page.getByLabel("Stamp hardness", { exact: true }).fill("100");
  // Holding Option shows the source target immediately, without clicking its button.
  const samplePosition = await position({ x: 40.5, y: 90.5 });
  await page.mouse.move(samplePosition.x, samplePosition.y); await page.keyboard.down("Alt");
  await page.locator(".raster-stamp-surface.picking").waitFor();
  assert.equal(await button("Choose stamp source").getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator(".raster-stamp-brush").count(), 0);
  let targetBox = await page.locator(".raster-stamp-target").boundingBox();
  assert.ok(Math.abs(targetBox.x + targetBox.width / 2 - samplePosition.x) < 2);
  assert.ok(Math.abs(targetBox.y + targetBox.height / 2 - samplePosition.y) < 2);
  assert.equal(await capture(), initial);
  await page.screenshot({ path: path.join(screenshots, "clone-stamp-option-target.png") });
  await page.mouse.click(samplePosition.x, samplePosition.y); await page.keyboard.up("Alt");
  await page.locator(".raster-stamp-brush").waitFor();
  assert.equal(await button("Choose stamp source").getAttribute("aria-pressed"), "false");
  // The default brush fills alpha-zero pixels and undo restores their transparency.
  await click({ x: 3.5, y: 140.5 }); near(await pixel(3, 140), expected);
  assert.equal((await pixel(3, 140))[3], 255);
  await button("Undo stamp stroke").click(); assert.equal(await capture(), initial);
  await button("Redo stamp stroke").click(); assert.equal((await pixel(3, 140))[3], 255);
  await button("Undo stamp stroke").click();
  // Retain coverage protection as an explicit choice, including native PNG saves.
  await page.getByLabel("Lock Transparency", { exact: true }).check();
  await click({ x: 40.5, y: 90.5 }, true); await click({ x: 140.5, y: 90.5 });
  near(await pixel(140, 90), expected); assert.ok(await button("Apply Stamp").isEnabled());
  const first = await capture(); await button("Undo stamp stroke").click(); assert.equal(await capture(), initial);
  await button("Redo stamp stroke").click(); assert.equal(await capture(), first);
  const alignedExpected = await pixel(45, 140);
  await click({ x: 145.5, y: 140.5 }); near(await pixel(145, 140), alignedExpected);
  await page.getByLabel("Aligned", { exact: true }).uncheck();
  await click({ x: 145.5, y: 180.5 }); near(await pixel(145, 180), expected);
  // A new Option target follows the pointer, not the old aligned sampling offset.
  const retarget = await position({ x: 65.5, y: 130.5 }), beforeRetarget = await capture();
  await page.mouse.move(retarget.x, retarget.y); await page.keyboard.down("Alt");
  targetBox = await page.locator(".raster-stamp-target").boundingBox();
  assert.ok(Math.abs(targetBox.x + targetBox.width / 2 - retarget.x) < 2);
  assert.ok(Math.abs(targetBox.y + targetBox.height / 2 - retarget.y) < 2);
  await page.keyboard.up("Alt"); assert.equal(await capture(), beforeRetarget);
  // Releasing outside the editor and losing focus cannot leave sampling stuck on.
  await page.keyboard.down("Alt"); await page.mouse.move(2, 2); await page.keyboard.up("Alt");
  await page.mouse.move(retarget.x, retarget.y); await page.locator(".raster-stamp-brush").waitFor();
  await page.keyboard.down("Alt"); await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal(await page.locator(".raster-stamp-surface.picking").count(), 0);
  await page.mouse.move(retarget.x + 1, retarget.y); await page.locator(".raster-stamp-target").waitFor();
  await page.keyboard.up("Alt"); await page.locator(".raster-stamp-brush").waitFor();
  await page.screenshot({ path: path.join(screenshots, "clone-stamp-desktop.png") });
  const beforeCancel = await capture(), at = await position({ x: 130.5, y: 220.5 });
  await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.move(at.x + 15, at.y + 10, { steps: 3 });
  await page.keyboard.press("Escape"); await page.mouse.up(); assert.equal(await capture(), beforeCancel);
  await page.keyboard.press("Control+z"); assert.notEqual(await capture(), beforeCancel); await page.keyboard.press("Control+Shift+z"); assert.equal(await capture(), beforeCancel);
  // Zoom and temporary pan do not paint, and sampling stays in document coordinates.
  await button("Zoom in").click(); const board = page.locator(".layers-artboard"), beforePan = await board.boundingBox();
  const center = await position({ x: 100, y: 140 }); await page.getByLabel("Layers image viewport", { exact: true }).focus(); await page.mouse.move(center.x, center.y); await page.keyboard.down("Space");
  await page.waitForFunction(() => document.querySelector('.layers-viewport')?.classList.contains('layers-hand'));
  await page.mouse.down(); await page.mouse.move(center.x + 40, center.y + 20, { steps: 4 }); await page.mouse.up(); await page.keyboard.up("Space");
  assert.notEqual((await board.boundingBox()).x, beforePan.x); assert.equal(await capture(), beforeCancel);
  await click({ x: 40.5, y: 90.5 }, true); await click({ x: 120.5, y: 120.5 }); near(await pixel(120, 120), expected);
  // Failed uploads preserve the draft, then a native PNG is applied without any AI endpoint.
  fail = true; await button("Apply Stamp").click(); await page.getByRole("alert").filter({ hasText: "Test save failure" }).waitFor(); assert.ok(await button("Apply Stamp").isEnabled());
  fail = false; await button("Apply Stamp").click(); await canvas().waitFor({ state: "detached" });
  assert.equal(uploads.length, 2); assert.equal(uploads[1].get("projectId"), "layer-edit-qa");
  const result = await sharp(uploaded).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(result.info.width, 200); assert.equal(result.info.height, 280);
  for (let i = 3; i < raw.length; i += 4) assert.equal(result.data[i], raw[i], `alpha at ${i}`);
  assert.match(await page.locator('.layers-object[data-layer-id="subject"]').getAttribute("style"), /rotate\(25deg\)/);
  await button("Save Version").click(); let doc = JSON.parse(await page.getByLabel("Saved layers", { exact: true }).textContent());
  assert.equal(doc.layers[1].url, "/uploads/stamp-result.png"); assert.equal(doc.layers[1].rotation, 25); assert.equal(doc.layers[1].opacity, .9); assert.equal(doc.layers[0].url, "/outputs/raster-edit-bg.png");
  await button("Export PSD").click(); doc = JSON.parse(await page.getByLabel("Saved layers", { exact: true }).textContent()); assert.equal(doc.layers[1].url, "/uploads/stamp-result.png");
  await button("Undo (Command/Ctrl Z)").click(); assert.equal(await page.locator('.layers-object[data-layer-id="subject"] img').getAttribute("src"), "/outputs/raster-edit-subject.png");
  await button("Redo (Command/Ctrl Shift Z)").click(); assert.equal(await page.locator('.layers-object[data-layer-id="subject"] img').getAttribute("src"), "/uploads/stamp-result.png");
  // All-visible sampling can clone another layer; transparency lock remains optional.
  await page.goto(url); await start(); await page.getByLabel("Stamp sample", { exact: true }).selectOption("visible");
  await page.getByText("Loading layers...", { exact: true }).waitFor({ state: "detached" });
  await click({ x: 100.5, y: 100.5 }, true, true); await click({ x: 100.5, y: 140.5 });
  const bgPixels = await sharp(background).ensureAlpha().raw().toBuffer(); near(await pixel(100, 140), [...bgPixels.subarray((100 * 800 + 100) * 4, (100 * 800 + 100) * 4 + 4)], 8);
  await page.getByLabel("Lock Transparency", { exact: true }).check();
  await click({ x: 100.5, y: 100.5 }, true, true); await click({ x: 3.5, y: 140.5 }); assert.equal((await pixel(3, 140))[3], 0);
  await page.getByLabel("Lock Transparency", { exact: true }).uncheck(); await click({ x: 100.5, y: 100.5 }, true, true); await click({ x: 3.5, y: 140.5 }); assert.equal((await pixel(3, 140))[3], 255);
  await button("Close Clone Stamp").click();
  await page.getByRole("alertdialog", { name: "Discard stamp strokes?" }).getByRole("button", { name: "Discard", exact: true }).click();
  assert.equal(await page.locator('.layers-object[data-layer-id="subject"] img').getAttribute("src"), "/outputs/raster-edit-subject.png");
  await button("Lock Subject").click(); assert.ok(await button("Clone Stamp").isDisabled()); await button("Unlock Subject").click();
  await page.locator('.layers-list-row[data-layer-id="bg"]').click({ modifiers: ["Shift"] }); assert.ok(await button("Clone Stamp").isDisabled());
  // Advanced Edit shares the tool and freezes method changes until Apply/Discard.
  await page.goto(`${url}?embedded=1`); await page.getByLabel("Edit method", { exact: true }).selectOption("layers"); await start();
  assert.ok(await page.getByLabel("Edit method", { exact: true }).isDisabled());
  assert.equal(await page.getByLabel("Lock Transparency", { exact: true }).isChecked(), false);
  await click({ x: 40.5, y: 90.5 }, true); await click({ x: 3.5, y: 140.5 });
  assert.equal((await pixel(3, 140))[3], 255);
  await page.screenshot({ path: path.join(screenshots, "clone-stamp-advanced.png") });
  await button("Apply Stamp").click(); await canvas().waitFor({ state: "detached" }); assert.ok(await page.getByLabel("Edit method", { exact: true }).isEnabled());
  const expandedAlpha = await sharp(uploaded).ensureAlpha().raw().toBuffer();
  assert.equal(expandedAlpha[(140 * 200 + 3) * 4 + 3], 255);
  assert.equal(expandedAlpha[(200 * 200 + 3) * 4 + 3], 0);
  await button("Save Version").click(); await page.waitForFunction(() => !document.querySelector('.layers-save')?.disabled);
  assert.equal(saved.at(-1).document.layers[1].url, "/uploads/stamp-result.png");
  // Small viewport offers an explicit source picker without needing a modifier key.
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(url); await start();
  await button("Choose stamp source").click(); await click({ x: 40.5, y: 90.5 }); await click({ x: 140.5, y: 90.5 }); assert.ok(await button("Apply Stamp").isEnabled());
  await page.screenshot({ path: path.join(screenshots, "clone-stamp-mobile.png") });
  const overflow = await page.locator(".image-layers-dialog").evaluate(el => el.scrollWidth > el.clientWidth + 1); assert.equal(overflow, false);
  // A late local upload cannot land in another project/editor.
  hold = true; await button("Apply Stamp").click(); while (!release) await new Promise(resolve => setTimeout(resolve, 10));
  await page.evaluate(() => window.changeLayerEditScope()); release(); hold = false;
  await page.waitForTimeout(150); assert.equal(await page.locator('.layers-object[data-layer-id="subject"] img').getAttribute("src"), "/outputs/raster-edit-subject.png");
  // Exercise the Image Editor node itself, not just the standalone Layers dialog.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route("**/editor-portrait.png", route => route.fulfill({ contentType: "image/png", body: subject }));
  await page.goto(new URL("image-editor-node.html?portrait=1", url).href);
  await button("Open Editor").click(); await start();
  const surface = page.locator(".raster-stamp-surface");
  const rect = await surface.boundingBox();
  const moveStamp = (x, y) => page.mouse.move(rect.x + rect.width * x / 200, rect.y + rect.height * y / 280);
  await moveStamp(40.5, 80.5); await page.keyboard.down("Alt");
  await page.mouse.down(); await page.mouse.up(); await page.keyboard.up("Alt");
  const originalPixels = await capture();
  await moveStamp(130.5, 150.5); await page.mouse.down(); await moveStamp(130.5, 190.5);
  near(await pixel(130, 150), await pixel(40, 80));
  await page.screenshot({ path: path.join(screenshots, "node-stamp-during.png") });
  await page.mouse.up(); await page.mouse.move(20, 20);
  await page.screenshot({ path: path.join(screenshots, "node-stamp-released.png") });
  near(await pixel(130, 150), await pixel(40, 80));
  near(await pixel(130, 190), await pixel(40, 120));
  assert.ok(await button("Apply Stamp").isEnabled());
  await button("Undo stamp stroke").click(); assert.equal(await capture(), originalPixels);
  // Actual cancellation or losing focus still rolls the in-progress stroke back.
  await surface.evaluate(el => el.addEventListener("gotpointercapture", event => { el.dataset.pointer = event.pointerId; }));
  for (const reason of ["pointercancel", "blur"]) {
    await moveStamp(130.5, 150.5); await page.mouse.down(); await moveStamp(130.5, 190.5);
    near(await pixel(130, 150), await pixel(40, 80));
    await surface.evaluate((el, reason) => {
      if (reason === "blur") window.dispatchEvent(new Event("blur"));
      else el.dispatchEvent(new PointerEvent("pointercancel", { pointerId: Number(el.dataset.pointer), bubbles: true }));
    }, reason);
    await page.mouse.up();
    assert.ok(await capture() === originalPixels, `${reason} must still cancel the stroke`);
    assert.ok(await button("Apply Stamp").isDisabled());
  }
  // Losing capture just before mouse-up is not a request to discard the stroke.
  await moveStamp(130.5, 150.5); await page.mouse.down(); await moveStamp(130.5, 190.5);
  await surface.dispatchEvent("pointercancel", { pointerId: 999 });
  assert.ok(await capture() !== originalPixels, "an unrelated pointer must not cancel painting");
  await surface.evaluate(el => el.releasePointerCapture(Number(el.dataset.pointer)));
  await page.mouse.up();
  assert.ok(await capture() !== originalPixels, "capture loss at mouse-up rolled back to the untouched layer");
  near(await pixel(130, 150), await pixel(40, 80));
  near(await pixel(130, 190), await pixel(40, 120));
  await button("Undo stamp stroke").click(); assert.equal(await capture(), originalPixels);
  await button("Redo stamp stroke").click();
  // The last coordinates can arrive only on pointerup.
  await moveStamp(130.5, 90.5); await page.mouse.down();
  await surface.evaluate(el => el.addEventListener("pointermove", event => event.stopImmediatePropagation(), { once: true, capture: true }));
  await moveStamp(170.5, 90.5); await page.mouse.up();
  near(await pixel(170, 90), await pixel(80, 20));
  await button("Apply Stamp").click(); await canvas().waitFor({ state: "detached" });
  const stamped = await sharp(uploaded).ensureAlpha().raw().toBuffer();
  near([...stamped.subarray((150 * 200 + 130) * 4, (150 * 200 + 131) * 4)], [40, 80, 120, 255]);
  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
  console.log(JSON.stringify({ passed: true, uploads: uploads.length, screenshots }));
} finally { await browser?.close(); await server.close(); }
