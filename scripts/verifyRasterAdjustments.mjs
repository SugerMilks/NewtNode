import assert from "node:assert/strict";
import { undoImageEditor, zoomImageEditor } from "../test/browser/imageEditorControls.mjs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { createLayersService, raster } from "../server/image-layers.js";
import { applyLayerAdjustments } from "../server/image-layer-adjustments.js";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url)), directory = await mkdtemp(path.join(tmpdir(), "newtnode-adjustments-"));
const background = await sharp({ create: { width: 800, height: 450, channels: 4, background: "#243442" } }).png().toBuffer();
const rgba = Buffer.alloc(200 * 280 * 4);
for (let y = 0; y < 280; y++) for (let x = 0; x < 200; x++) { const i = (y * 200 + x) * 4; rgba[i] = 50 + x; rgba[i + 1] = 40 + y / 2; rgba[i + 2] = x < 100 ? 30 : 210; rgba[i + 3] = 255; }
const subject = await sharp(rgba, { raw: { width: 200, height: 280, channels: 4 } }).png().toBuffer();
await writeFile(path.join(directory, "editor-bg.png"), background); await writeFile(path.join(directory, "editor-subject.png"), subject);
let sequence = 0;
const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }),
  createTarget: async (_context, name, extension) => { const fileName = `editor-${++sequence}-${name}${extension}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; } });
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }), errors = [], unexpected = [], saves = [], edits = [];
  page.setDefaultTimeout(15000); page.on("pageerror", error => errors.push(error.message)); page.on("dialog", dialog => dialog.accept());
  await page.route("**/editor-*.png", async route => route.fulfill({ contentType: "image/png", body: await readFile(path.join(directory, path.basename(new URL(route.request().url()).pathname))) }));
  let support = true, invertSupport = true, detailSupport = true;
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const pathname = new URL(route.request().url()).pathname, reply = data => route.fulfill({ contentType: "application/json", body: JSON.stringify(data) });
    if (pathname === "/api/health") return reply({ routes: { imageLayers: true, imageLayerCurves: true, imageLayerAdjustments: support, imageLayerBlurEdges: true, imageLayerInvert: invertSupport, imageLayerDetailAdjustments: detailSupport, imageEditingLayers: true, nanoBanana3: true, nanoBanana3Krea: true } });
    if (pathname === "/api/node/image-layers-save") { const body = route.request().postDataJSON(); saves.push(body); return reply(await service.save(body)); }
    if (pathname === "/api/node/edit-image") {
      const form = await new Response(route.request().postDataBuffer(), { headers: { "content-type": route.request().headers()["content-type"] } }).formData(); edits.push(form);
      return reply({ item: { url: "/uploads/editor-subject.png", alphaUrl: "/uploads/editor-subject.png", preserveAlpha: true, width: 200, height: 280, sourceAppearance: JSON.parse(form.get("sourceAppearance")) } });
    }
    unexpected.push(pathname); return route.abort();
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-editor-node.html`);
  const button = name => page.getByRole("button", { name, exact: true }), slider = key => page.getByLabel(`Layer ${key === "warmth" ? "warm/cool" : key}`, { exact: true });
  const state = async () => { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); return page.getByLabel("Editor state", { exact: true }).textContent().then(JSON.parse); };
  const layer = async () => (await state()).imageEditorDocument.layers.at(-1);
  const undo = () => undoImageEditor(page), redo = () => undoImageEditor(page, true);
  const invert = async (key = "Meta+i") => { await page.getByLabel("Edit Layers", { exact: true }).focus(); await page.keyboard.press(key); await state(); };
  await button("Open Editor").click();
  const initial = await layer(), initialBackground = (await state()).imageEditorDocument.layers[0];
  console.log("Full-frame blur keeps borders filled in the live preview and at different zoom levels");
  await page.locator('.layers-list-row').filter({ has: page.getByLabel("Name Background", { exact: true }) }).click();
  await button("Layer adjustments").click(); await slider("blur").fill("30"); await button("Hand tool (H)").click(); await state();
  const fullFrameEdges = async () => {
    await page.locator('.layers-object[aria-label="Background"] img[data-blur-ready="true"]').waitFor();
    await state(); const image = await page.locator('.layers-object[aria-label="Background"] img').boundingBox();
    const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [dx, dy] of [[2, 2], [image.width - 3, 2], [2, image.height - 3], [image.width - 3, image.height - 3]]) {
      const x = Math.floor(image.x + dx), y = Math.floor(image.y + dy);
      if (x < 0 || x >= info.width || y < 0 || y >= info.height) continue;
      const actual = Array.from(data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3));
      assert.ok(actual.every((v, c) => Math.abs(v - [36, 52, 66][c]) <= 2), `full-frame border ${x},${y} should stay filled: ${actual}`);
    }
  };
  await fullFrameEdges(); await page.screenshot({ path: path.join(directory, "blur-filled-borders.png") });
  await zoomImageEditor(page); await zoomImageEditor(page, "0"); await fullFrameEdges();
  await undo(); assert.deepEqual((await state()).imageEditorDocument.layers[0], initialBackground);
  await redo(); await fullFrameEdges(); await undo();
  await button("Layer adjustments").click();
  await page.locator('.layers-list-row').filter({ has: page.getByLabel("Name Subject", { exact: true }) }).click();
  await button("Move tool (V)").click();
  const preview = page.locator('.layers-object[aria-label="Subject"] img');
  const centerPixel = async () => {
    const image = await preview.boundingBox(), png = await page.screenshot();
    return [...await sharp(png).extract({ left: Math.floor(image.x + image.width / 2), top: Math.floor(image.y + image.height / 2), width: 1, height: 1 }).removeAlpha().raw().toBuffer()];
  };
  console.log("Per-layer curves: channel isolation, linked handles, Undo, cancellation and reset");
  const curvesPanel = page.locator(".layers-curves-panel");
  const plot = curvesPanel.locator(".curves-plot");
  const addCurvePoint = async (channel, x, y) => {
    await button(channel).click();
    const rect = await plot.boundingBox();
    await page.mouse.click(rect.x + rect.width * x, rect.y + rect.height * y);
    await state();
  };
  const dragHandle = async cancel => {
    const h = await plot.getByLabel("right curve handle").boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + 22, h.y + 27, { steps: 6 });
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
  };
  const originalPixel = await centerPixel();
  await button("Curves").click();
  await addCurvePoint("Red", .5, .25);
  const red = (await layer()).adjustments.curves.red;
  const redPixel = await centerPixel();
  assert.ok(redPixel[0] > originalPixel[0] + 25);
  assert.deepEqual(redPixel.slice(1), originalPixel.slice(1));
  await dragHandle(false);
  const linked = (await layer()).adjustments.curves.red;
  assert.ok(linked[1].outHandle && linked[1].inHandle);
  await page.screenshot({ path: path.join(directory, "curves.png") });
  await undo(); assert.deepEqual((await layer()).adjustments.curves.red, red);
  await redo(); assert.deepEqual((await layer()).adjustments.curves.red, linked);
  await dragHandle(true);
  assert.deepEqual((await layer()).adjustments.curves.red, linked);
  await addCurvePoint("Green", .33, .71);
  await addCurvePoint("Blue", .67, .25);
  await addCurvePoint("RGB", .42, .52);
  const allCurves = (await layer()).adjustments.curves;
  assert.deepEqual(Object.keys(allCurves), ["rgb", "red", "green", "blue"]);
  assert.deepEqual(allCurves.red, linked);
  assert.deepEqual((await state()).imageEditorDocument.layers[0], initialBackground);
  await curvesPanel.getByText("Reset", { exact: true }).click();
  assert.deepEqual(Object.keys((await layer()).adjustments.curves), ["red", "green", "blue"]);
  await button("Reset All").click(); assert.deepEqual(await layer(), initial);
  await undo(); assert.deepEqual((await layer()).adjustments.curves.red, linked);
  await button("Reset All").click();
  await button("Hide Curves").click();
  await invert(); assert.equal((await layer()).adjustments.invert, true);
  const invertedPixel = await centerPixel(); assert.ok(invertedPixel.every((value, i) => Math.abs(value - (255 - originalPixel[i])) <= 3), `live image ${originalPixel} inverts to ${invertedPixel}`);
  assert.deepEqual((await state()).imageEditorDocument.layers[0], initialBackground);
  await page.keyboard.down("Meta"); await page.keyboard.down("i"); await page.keyboard.down("i"); await page.keyboard.up("i"); await page.keyboard.up("Meta");
  assert.deepEqual(await layer(), initial, "held-key repeats do not invert repeatedly");
  await invert(); await undo(); assert.deepEqual(await layer(), initial); await redo(); assert.equal((await layer()).adjustments.invert, true); await invert("Control+i"); assert.deepEqual(await layer(), initial);
  await page.getByLabel("Name Subject", { exact: true }).focus(); await page.keyboard.press("Meta+i"); assert.deepEqual(await layer(), initial, "typing shortcuts do not change the image");
  await page.getByLabel("Edit Layers", { exact: true }).dispatchEvent("keydown", { key: "i", metaKey: true, shiftKey: true }); assert.deepEqual(await layer(), initial);
  assert.equal(await button("Layer adjustments").getAttribute("aria-expanded"), "false");
  for (const removed of ["x", "y", "width", "height"]) assert.equal(await slider(removed).count(), 0);
  await button("Layer adjustments").click();
  const opacityBox = await slider("opacity").boundingBox(), blurBox = await slider("blur").boundingBox();
  assert.equal(opacityBox.x, blurBox.x); assert.equal(opacityBox.width, blurBox.width);
  assert.equal(await slider("opacity").getAttribute("aria-valuetext"), "100 %");
  await slider("opacity").fill("0.55"); assert.equal((await layer()).opacity, .55);
  assert.equal(await slider("opacity").getAttribute("aria-valuetext"), "55 %");
  const resetMenu = page.getByRole("group", { name: "Adjustment actions" });
  await slider("opacity").click({ button: "right" });
  await button("Reset Opacity").click();
  assert.equal((await layer()).opacity, 1);
  await undo(); assert.equal((await layer()).opacity, .55);
  await undo(); assert.equal((await layer()).opacity, 1); await redo(); assert.equal((await layer()).opacity, .55); await undo();
  const values = { sharpen: 40, noise: 35, warmth: -30, blur: 3, hue: 60, saturation: -25, contrast: 20, levels: 35, brightness: 10 };
  for (const [key, value] of Object.entries(values)) { await slider(key).fill(String(value)); assert.equal((await layer()).adjustments[key], value); }
  assert.equal((await layer()).url, "/uploads/editor-subject.png"); assert.equal(saves.length, 0); assert.equal(edits.length, 0);
  await undo(); assert.equal((await layer()).adjustments.brightness || 0, 0); await redo(); assert.equal((await layer()).adjustments.brightness, 10);
  console.log("Right-click resets only the requested adjustment as one undoable change");
  await page.getByText("Warm/Cool", { exact: true }).click({ button: "right" });
  await button("Reset Warm/Cool").waitFor(); await page.keyboard.press("Escape");
  assert.equal(await resetMenu.count(), 0);
  assert.deepEqual((await layer()).adjustments, values);
  await page.getByLabel("Layer hue value (deg)", { exact: true }).click({ button: "right" });
  await button("Reset Hue").click();
  assert.equal(await slider("hue").inputValue(), "0");
  const { hue, ...otherSettings } = values;
  const { hue: resetHue = 0, ...remaining } = (await layer()).adjustments;
  assert.equal(resetHue, 0); assert.deepEqual(remaining, otherSettings);
  await undo(); assert.deepEqual((await layer()).adjustments, values);
  await slider("contrast").focus(); await page.keyboard.down("ArrowRight"); await page.keyboard.press("ArrowRight"); await page.keyboard.up("ArrowRight");
  assert.equal((await layer()).adjustments.contrast, 22); await page.keyboard.press("Meta+z"); assert.equal((await layer()).adjustments.contrast, 20);
  await page.locator('.layers-list-row').filter({ has: page.getByLabel("Name Background", { exact: true }) }).click({ modifiers: ["Shift"] });
  const multiBefore = (await state()).imageEditorDocument.layers; await invert(); assert.deepEqual((await state()).imageEditorDocument.layers, multiBefore, "inversion requires one layer");
  await slider("contrast").click({ button: "right" });
  await button("Reset Contrast").click();
  assert.equal(await slider("contrast").getAttribute("aria-valuetext"), "0 %");
  await undo(); assert.deepEqual((await state()).imageEditorDocument.layers, multiBefore);
  assert.ok(await button("Curves").isDisabled());
  await slider("hue").fill("15");
  const selectedLayers = (await state()).imageEditorDocument.layers;
  assert.deepEqual(selectedLayers[0].adjustments, { hue: 15 });
  assert.deepEqual(selectedLayers[1].adjustments, { ...values, hue: 15 }, "multiselection preserves each layer's other settings");
  await undo(); assert.deepEqual((await layer()).adjustments, values);
  await page.locator('.layers-list-row').filter({ has: page.getByLabel("Name Subject", { exact: true }) }).click();
  await button("Lock Subject").click(); assert.ok(await button("Curves").isDisabled()); assert.ok(await slider("hue").isDisabled()); await invert(); assert.deepEqual((await layer()).adjustments, values); await button("Unlock Subject").click();
  await invert(); values.invert = true; assert.deepEqual((await layer()).adjustments, values);
  await slider("opacity").scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(directory, "desktop.png") });
  await button("Curves").click();
  await addCurvePoint("Blue", .5, .44);
  await dragHandle(false);
  values.curves = (await layer()).adjustments.curves;
  await button("Hide Curves").click();
  console.log("Comparing browser and saved adjustment pixels");
  const target = await layer();
  const browserPixels = await page.evaluate(async target => {
    const { adjustedRasterImage } = await import("/src/rasterAdjustmentCanvas.js"), { loadRasterImage } = await import("/src/rasterMaskCanvas.js");
    const image = await adjustedRasterImage(await loadRasterImage(target.url), target);
    const canvas = document.createElement("canvas"); canvas.width = 200; canvas.height = 280;
    const ctx = canvas.getContext("2d"); ctx.drawImage(image, 0, 0); return Array.from(ctx.getImageData(0, 0, 200, 280).data);
  }, target);
  const serverPixels = await sharp((await applyLayerAdjustments(await raster(subject), target)).buffer).ensureAlpha().raw().toBuffer();
  for (let i = 3; i < serverPixels.length; i += 4) {
    assert.equal(browserPixels[i], 255, "browser operations preserve full-frame alpha, including corners");
    assert.equal(serverPixels[i], 255, "saved adjustments preserve full-frame alpha, including corners");
  }
  let totalError = 0;
  for (let i = 0; i < serverPixels.length; i += 4) for (let c = 0; c < 3; c++) totalError += Math.abs(browserPixels[i + c] * browserPixels[i + 3] / 255 - serverPixels[i + c] * serverPixels[i + 3] / 255);
  const meanError = totalError / (200 * 280 * 3); console.log({ meanError });
  console.log("Transparent cutouts keep clear corners and soft object boundaries");
  const transparentSource = await sharp({ create: { width: 200, height: 280, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: 80, height: 120, channels: 4, background: "#c85028" } }, left: 60, top: 80 }]).png().toBuffer();
  const transparentPixels = await page.evaluate(async url => {
    const { adjustedRasterImage } = await import("/src/rasterAdjustmentCanvas.js"), { loadRasterImage } = await import("/src/rasterMaskCanvas.js");
    const image = await adjustedRasterImage(await loadRasterImage(url), { width: 200, height: 280, adjustments: { blur: 8 } });
    const canvas = document.createElement("canvas"); canvas.width = 200; canvas.height = 280; const ctx = canvas.getContext("2d"); ctx.drawImage(image, 0, 0);
    return Array.from(ctx.getImageData(0, 0, 200, 280).data);
  }, `data:image/png;base64,${transparentSource.toString("base64")}`);
  assert.equal(transparentPixels[3], 0); assert.equal(transparentPixels.at(-1), 0);
  assert.ok(transparentPixels[(140 * 200 + 59) * 4 + 3] > 0 && transparentPixels[(140 * 200 + 60) * 4 + 3] < 255);
  console.log("Individual detail filters match between browser and exports, retaining alpha");
  for (const adjustments of [{ sharpen: 100 }, { noise: 100 }, { warmth: -100 }, { warmth: 100 }, { sharpen: 50, noise: 60, warmth: 30 }]) {
    const settings = { width: 200, height: 280, adjustments };
    const browser = await page.evaluate(async ({ url, settings }) => {
      const { adjustedRasterImage } = await import("/src/rasterAdjustmentCanvas.js"), { loadRasterImage } = await import("/src/rasterMaskCanvas.js");
      const result = await adjustedRasterImage(await loadRasterImage(url), settings);
      const canvas = document.createElement("canvas"); canvas.width = 200; canvas.height = 280;
      const ctx = canvas.getContext("2d"); ctx.drawImage(result, 0, 0); return Array.from(ctx.getImageData(0, 0, 200, 280).data);
    }, { url: `data:image/png;base64,${transparentSource.toString("base64")}`, settings });
    const exported = await sharp((await applyLayerAdjustments(await raster(transparentSource), settings)).buffer).ensureAlpha().raw().toBuffer();
    let difference = 0;
    for (let i = 0; i < exported.length; i += 4) {
      assert.equal(browser[i + 3], exported[i + 3]);
      const x = i / 4 % 200, y = Math.floor(i / 4 / 200);
      assert.equal(browser[i + 3], x >= 60 && x < 140 && y >= 80 && y < 200 ? 255 : 0, "the filter retains the original cutout alpha");
      for (let c = 0; c < 3; c++) difference += Math.abs(browser[i + c] - exported[i + c]) * exported[i + 3] / 255;
    }
    console.log({ adjustments, meanError: difference / (200 * 280 * 3) });
    assert.ok(difference / (200 * 280 * 3) < 3);
  }
  assert.ok(meanError < 3, "browser and local exports agree within rendering precision");
  await page.locator('.layers-object[aria-label="Subject"] img[data-blur-ready="true"]').waitFor();
  assert.ok(await page.locator('.layers-object[aria-label="Subject"] img').evaluate(el => el.src.startsWith("blob:") && getComputedStyle(el).filter === "none"), "blur is rendered once before live layout transforms");
  console.log("Inset layers soften beyond their source bounds, matching exported pixels");
  const liveBlur = await page.locator('.layers-object[aria-label="Subject"] img').evaluate(async element => {
    const image = new Image(); image.src = element.src; await image.decode();
    const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d"); ctx.drawImage(image, 0, 0);
    return { width: canvas.width, height: canvas.height, rgba: Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data), cssWidth: element.style.width };
  });
  const expanded = await applyLayerAdjustments(await raster(subject), target, { width: 800, height: 450 });
  assert.deepEqual([liveBlur.width, liveBlur.height], [expanded.width, expanded.height]);
  assert.ok(liveBlur.width > 200 && parseFloat(liveBlur.cssWidth) > 100);
  const pad = expanded.contentBounds, feather = liveBlur.rgba[((pad.top + 140) * liveBlur.width + pad.left - 3) * 4 + 3];
  assert.ok(feather > 0 && feather < 128, "the live image has feathered alpha outside the original layer, not a hard cutoff");
  const expandedPixels = await sharp(expanded.buffer).ensureAlpha().raw().toBuffer();
  let expandedError = 0;
  for (let i = 0; i < expandedPixels.length; i += 4) {
    expandedError += Math.abs(liveBlur.rgba[i + 3] - expandedPixels[i + 3]);
    for (let c = 0; c < 3; c++) expandedError += Math.abs(liveBlur.rgba[i + c] * liveBlur.rgba[i + 3] / 255 - expandedPixels[i + c] * expandedPixels[i + 3] / 255);
  }
  assert.ok(expandedError / expandedPixels.length < 3, "live falloff matches the local export renderer");
  await page.screenshot({ path: path.join(directory, "blur-natural-edges.png") });
  // Save must fail before reaching an older backend, never silently dropping the adjustments.
  support = false; await button("Update Output").click(); await page.getByRole("alert").filter({ hasText: "Restart NewtNode" }).waitFor(); assert.equal(saves.length, 0);
  support = true; invertSupport = false; await button("Update Output").click(); await page.getByRole("alert").filter({ hasText: "inverted layers" }).waitFor(); assert.equal(saves.length, 0); invertSupport = true;
  detailSupport = false; await button("Update Output").click(); await page.getByRole("alert").filter({ hasText: "Sharpen, Noise and Warm/Cool" }).waitFor(); assert.equal(saves.length, 0); detailSupport = true;
  support = true; await button("Update Output").click(); await page.waitForFunction(() => JSON.parse(localStorage.getItem("qa-image-editor")).imageEditorVersions.length === 1);
  assert.deepEqual(saves[0].document.layers.at(-1).adjustments, values);
  await button("Close Image Editor").click(); await page.reload(); await button("Open Editor").click(); await button("Layer adjustments").click();
  for (const [key, value] of Object.entries(values).filter(([key]) => key !== "invert" && key !== "curves")) assert.equal(await slider(key).inputValue(), String(value));
  assert.equal((await layer()).adjustments.invert, true);
  assert.deepEqual((await layer()).adjustments.curves, values.curves);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250);
  await slider("warmth").scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(directory, "mobile.png") });
  await page.getByLabel("Layer warm/cool value", { exact: true }).click({ button: "right" });
  await button("Reset Warm/Cool").waitFor();
  const popup = await resetMenu.boundingBox();
  assert.ok(popup.x >= 0 && popup.x + popup.width <= 390 && popup.y + popup.height <= 844);
  await page.screenshot({ path: path.join(directory, "reset-mobile.png") });
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".image-editor-dialog").evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  const toggle = await button("Layer adjustments").boundingBox(), output = await button("Update Output").boundingBox(); assert.ok(toggle.y + toggle.height <= output.y && output.y + output.height < 844, "drawer keeps output controls in view");
  await button("Curves").click();
  await button("Blue").click();
  assert.equal(await plot.locator(".curve-anchor").count(), 3);
  assert.ok(await curvesPanel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  const panelBounds = await curvesPanel.boundingBox();
  assert.ok(panelBounds.y + panelBounds.height <= 844, "the mobile curve panel fits without scrolling");
  await page.screenshot({ path: path.join(directory, "mobile-curves.png") });
  await button("Hide Curves").click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  console.log("Adjusted Clone Stamp, mask preview, AI request and undo");
  await button("Clone Stamp").click(); await page.locator(".raster-stamp-preview").waitFor(); await invert(); assert.deepEqual((await layer()).adjustments, values); await button("Close Clone Stamp").click();
  await button("Layer Mask").click(); await page.locator(".raster-mask-panel").waitFor(); await button("Close mask tools").click();
  await button("AI Edit Layer").click(); await page.getByLabel("Layer edit prompt", { exact: true }).fill("Make the lighting softer");
  await button("Generate Edit").click(); await button("Apply Layer Edit").click();
  assert.deepEqual(JSON.parse(edits[0].get("sourceAppearance")), { width: target.width, height: target.height, adjustments: values });
  assert.equal((await layer()).adjustments, undefined); await undo(); assert.deepEqual((await layer()).adjustments, values);
  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
  console.log(JSON.stringify({ ok: true, paidCalls: 0, screenshots: directory }));
} finally { await browser?.close(); await server.close(); }
