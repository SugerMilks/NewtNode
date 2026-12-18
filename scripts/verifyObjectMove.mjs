import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { createObjectSelectionService } from "../server/object-selection.js";
import { createObjectMoveService } from "../server/object-move.js";
import { stampPixelToWorld } from "../src/rasterCloneStamp.js";
import { undoImageEditor, zoomImageEditor } from "../test/browser/imageEditorControls.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url)), directory = await mkdtemp(path.join(tmpdir(), "newtnode-move-ui-"));
const background = await sharp(await readFile(path.join(root, "public/storyboard/MOOD_BOARD.png"))).resize(800, 450, { fit: "cover" }).png().toBuffer();
const subject = await sharp(background).extract({ left: 300, top: 80, width: 200, height: 280 }).ensureAlpha().png().toBuffer();
const result = await sharp(subject).modulate({ hue: 40, brightness: .65 }).png().toBuffer();
await writeFile(path.join(directory, "editor-bg.png"), background); await writeFile(path.join(directory, "editor-subject.png"), subject);
const map = await sharp({ create: { width: 200, height: 280, channels: 4, background: "#000" } }).composite([
  { input: { create: { width: 70, height: 180, channels: 4, background: "#ff2255" } }, left: 15, top: 25 },
  { input: { create: { width: 65, height: 125, channels: 4, background: "#22cc77" } }, left: 110, top: 80 }
]).png().toBuffer();
let sequence = 0, detects = 0, moves = 0, pending = false, downloadFail = false;
const posts = [], errors = [], unexpected = [], histories = [];
const analysisChecks = [], mapLoads = [];
const shared = { getKey: () => "fake-key", resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }), recordHistory: async entry => histories.push(entry),
  createTarget: async () => { const name = `editor-asset-${++sequence}.png`; return { filePath: path.join(directory, name), publicPath: `/outputs/${name}` }; },
  sleep: ms => new Promise(resolve => setTimeout(resolve, Math.min(ms, 50))) };
const detection = createObjectSelectionService({ ...shared, directory: path.join(directory, "analysis"), readGenerated: async () => map,
  clientFor: () => ({ storage: { upload: async () => "https://mock/source" }, queue: {
    submit: async () => { detects++; return { request_id: `analysis-${detects}` }; }, status: async () => ({ status: "COMPLETED" }),
    result: async () => ({ data: { task: "instance_segmentation", image: { url: "https://mock/map" } } })
  } }) });
const service = createObjectMoveService({ ...shared, directory: path.join(directory, "moves"), selectionFor: body => detection.selectionFor(body),
  readGenerated: async () => { if (downloadFail) throw new Error("Test interrupted download"); return result; },
  clientFor: () => ({ storage: { upload: async () => "https://mock/reference" }, queue: {
    submit: async () => { moves++; return { request_id: `move-${moves}` }; }, status: async () => ({ status: pending ? "IN_PROGRESS" : "COMPLETED" }),
    result: async () => ({ data: { images: [{ url: "https://mock/result" }] } })
  } }) });
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }); page.setDefaultTimeout(12000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/node/object-selection/")) analysisChecks.push(path);
    if (path === "/outputs/editor-asset-1.png") mapLoads.push(path);
  });
  await page.route("**/editor-*.png", async route => route.fulfill({ contentType: "image/png", body: await readFile(path.join(directory, path.basename(new URL(route.request().url()).pathname))) }));
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const url = new URL(route.request().url()), reply = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
    if (url.pathname === "/api/health") return reply({ routes: { imageLayers: true, imageLayersRotation: true, imageLayerMasks: true, imageObjectSelection: true, imageObjectMove: true, imageObjectMoveMultiSelect: true } });
    try {
      if (url.pathname === "/api/node/object-selection") return reply(await detection.start(route.request().postDataJSON()), 202);
      if (url.pathname.startsWith("/api/node/object-selection/")) return reply(await detection.inspect(url.pathname.split("/").at(-1), { resume: url.searchParams.get("resume") === "true" }));
      if (url.pathname === "/api/node/object-move") { const body = route.request().postDataJSON(); posts.push(body); return reply(await service.start(body), 202); }
      if (url.pathname.startsWith("/api/node/object-move/")) return reply(await service.inspect(url.pathname.split("/").at(-1), { resume: url.searchParams.get("resume") === "true" }));
    } catch (error) { return reply({ error: error.message, noSubmission: true }, error.status || 500); }
    unexpected.push(url.pathname); return route.abort();
  });
  const url = `http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-editor-node.html`;
  const button = name => page.getByRole("button", { name, exact: true }), tick = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const state = async () => { await tick(); return JSON.parse(await page.getByLabel("Editor state", { exact: true }).textContent()); };
  const layer = async () => (await state()).imageEditorDocument.layers[1];
  const point = async p => { const l = await layer(), board = await page.locator(".layers-artboard").boundingBox(), world = stampPixelToWorld(p, l, { width: 200, height: 280 }); return { x: board.x + world.x * board.width / 800, y: board.y + world.y * board.height / 450 }; };
  const open = async () => { await button("Move Object").click(); await page.locator("canvas.raster-stamp-preview").waitFor(); };
  const ready = () => page.getByText("2 objects", { exact: true }).waitFor();
  const displacement = () => page.getByLabel("Object displacement", { exact: true }).textContent();
  const drag = async (from, to, modifier = "") => { const a = await point(from), b = await point(to); if (modifier) await page.keyboard.down(modifier); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up(); if (modifier) await page.keyboard.up(modifier); await tick(); };
  const clickObject = async (p, modifier = "") => { const at = await point(p); if (modifier) await page.keyboard.down(modifier); await page.mouse.click(at.x, at.y); if (modifier) await page.keyboard.up(modifier); await tick(); };
  const selected = count => page.getByText(`${count} object${count === 1 ? "" : "s"} selected`, { exact: true }).waitFor();
  const mark = (x, y) => page.locator(".raster-object-move-surface canvas").evaluate((el, p) => [...el.getContext("2d").getImageData(p.x, p.y, 1, 1).data], { x, y });
  const previewPixel = () => page.locator("canvas.raster-stamp-preview").evaluate(el => [...el.getContext("2d").getImageData(40, 60, 1, 1).data]);
  await page.goto(url); await button("Open Editor").click(); await open(); assert.equal(detects, 0); assert.equal(moves, 0);
  assert.equal(await button("Generate Move").isDisabled(), true); await button("Find Objects").click(); await ready();
  const checks = analysisChecks.length, loads = mapLoads.length;
  assert.ok(loads > 0);
  await button("Close Move Object").click();
  await button("Layer Mask").click(); await button("Object Select").click();
  await page.getByText("2 objects / 0 selected", { exact: true }).waitFor();
  await clickObject({ x: 30, y: 50 });
  await page.getByText("2 objects / 1 selected", { exact: true }).waitFor();
  await button("Close mask tools").click();
  await open(); await ready();
  assert.equal(analysisChecks.length, checks, "switching tools should not recheck a completed analysis");
  assert.equal(mapLoads.length, loads, "switching tools should reuse the decoded map");
  assert.equal(await button("Find Objects").count(), 0);
  const original = await layer(); await drag({ x: 30, y: 50 }, { x: 90, y: 80 }); assert.equal(await displacement(), "X 60 px / Y 30 px");
  await button("Find Objects Again").click();
  await page.getByRole("alertdialog", { name: "Find objects again?" }).getByRole("button", { name: "Cancel" }).click();
  assert.equal(detects, 1); assert.equal(await displacement(), "X 60 px / Y 30 px");
  const movedPixel = await previewPixel(); assert.ok(movedPixel[3] < 100, "old location is ghosted in the preview");
  await undoImageEditor(page); assert.equal(await button("Generate Move").isDisabled(), true); await undoImageEditor(page, true); assert.equal(await displacement(), "X 60 px / Y 30 px");
  await button("Reset object position").click(); await drag({ x: 30, y: 50 }, { x: 70, y: 60 }, "Shift"); assert.equal(await displacement(), "X 40 px / Y 0 px");
  const start = await point({ x: 70, y: 50 }), end = await point({ x: 90, y: 80 }); await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(end.x, end.y); await page.keyboard.press("Escape"); await page.mouse.up();
  assert.equal(await displacement(), "X 40 px / Y 0 px"); assert.equal(await button("Close Move Object").isVisible(), true);
  await button("Reset object position").click();
  const second = await point({ x: 140, y: 120 }); await page.mouse.move(second.x, second.y); await tick();
  assert.deepEqual(await mark(30, 50), [57, 213, 231, 85], "selected object remains cyan while hovering another");
  const hoverColor = await mark(140, 120); assert.ok(hoverColor[0] > 230 && hoverColor[2] < 70, "unselected hover remains yellow");
  await clickObject({ x: 140, y: 120 }, "Shift"); await selected(2); assert.equal(await displacement(), "X 0 px / Y 0 px");
  assert.deepEqual(await mark(30, 50), await mark(140, 120), "both selected objects are cyan");
  await undoImageEditor(page); await selected(1); await undoImageEditor(page, true); await selected(2);
  await clickObject({ x: 30, y: 50 }); await selected(1); await undoImageEditor(page); await selected(2);
  await clickObject({ x: 190, y: 250 }, "Shift"); await selected(2);
  await drag({ x: 140, y: 120 }, { x: 160, y: 135 }); await selected(2); assert.equal(await displacement(), "X 20 px / Y 15 px");
  await clickObject({ x: 50, y: 65 }, "Shift"); await selected(2); assert.equal(await displacement(), "X 20 px / Y 15 px", "Shift-click alone does not snap the placement");
  assert.deepEqual(await mark(50, 65), await mark(160, 135), "group overlay retains spacing at destination");
  await drag({ x: 160, y: 135 }, { x: 190, y: 145 }); assert.equal(await displacement(), "X 25 px / Y 25 px", "whole group is clamped to the image");
  await undoImageEditor(page); assert.equal(await displacement(), "X 20 px / Y 15 px");
  await drag({ x: 50, y: 65 }, { x: 55, y: 85 }, "Shift"); assert.equal(await displacement(), "X 0 px / Y 35 px");
  await undoImageEditor(page); assert.equal(await displacement(), "X 20 px / Y 15 px");
  await page.screenshot({ path: path.join(directory, "move-desktop-placement.png") });
  pending = true; await button("Generate Move").click(); await button("Generating Move...").waitFor(); assert.equal(await button("AI Edit Layer").isDisabled(), true);
  assert.equal((await layer()).url, original.url); await button("Close Move Object").click();
  await page.getByRole("alertdialog", { name: "Close Move Object?" }).getByRole("button", { name: "Close", exact: true }).click();
  await open(); await button("Generating Move...").waitFor();
  await selected(2); assert.equal(await displacement(), "X 20 px / Y 15 px", "reopened request restores group placement");
  await button("Close Image Editor").click();
  await page.getByText("Generating object move...", { exact: true }).waitFor();
  pending = false; await page.getByText("Move ready to review", { exact: true }).waitFor();
  assert.equal((await layer()).url, original.url);
  await button("Open Editor").click();
  await button("Apply Move").waitFor(); await page.waitForFunction(() => !document.querySelector('.raster-object-move-panel button.layers-save')?.disabled);
  assert.equal(moves, 1); assert.equal(posts.length, 1); assert.equal(posts[0].dx, 20); assert.equal(posts[0].dy, 15); assert.deepEqual(posts[0].objectIds, [1, 2]); assert.equal(detects, 1);
  await button("Original").click(); await tick(); const beforePixel = await previewPixel(); await button("Result").click(); await tick(); assert.notDeepEqual(await previewPixel(), beforePixel);
  await undoImageEditor(page); await button("Generate Move").waitFor(); await undoImageEditor(page, true); await button("Apply Move").waitFor();
  await button("Close Move Object").click(); await open(); await button("Apply Move").waitFor();
  assert.equal(moves, 1, "reopening a finished move restores the result without submitting");
  await button("Apply Move").click(); await page.locator(".raster-object-move-panel").waitFor({ state: "detached" });
  const moved = await layer(); assert.notEqual(moved.url, original.url); assert.equal(moved.x, original.x); assert.equal(moved.width, original.width);
  await open(); await button("Find Objects").waitFor();
  assert.equal(await button("Find Objects Again").count(), 0, "a changed image must not inherit old object positions");
  await button("Close Move Object").click();
  await undoImageEditor(page); assert.deepEqual(await layer(), original); await undoImageEditor(page, true); assert.deepEqual(await layer(), moved); await undoImageEditor(page);
  console.log("Checking rotation, pan, interrupted saving and mobile");
  await button("Close Image Editor").click();
  await page.evaluate(() => { const data = JSON.parse(localStorage.getItem("qa-image-editor")); data.imageEditorDocument.layers[1].rotation = 25; localStorage.setItem("qa-image-editor", JSON.stringify(data)); });
  await page.reload(); await button("Open Editor").click(); await open(); await ready(); await zoomImageEditor(page);
  assert.equal(analysisChecks.length, checks, "a saved map restores after reload without polling the provider");
  assert.equal(detects, 1);
  const center = await point({ x: 100, y: 140 }); await page.getByLabel("Layers image viewport", { exact: true }).focus(); await page.mouse.move(center.x, center.y); await page.keyboard.down("Space"); await page.mouse.down(); await page.mouse.move(center.x + 20, center.y + 10); await page.mouse.up(); await page.keyboard.up("Space");
  await drag({ x: 30, y: 50 }, { x: 80, y: 70 }); assert.equal(await displacement(), "X 50 px / Y 20 px");
  await clickObject({ x: 140, y: 120 }, "Shift"); await selected(2); assert.equal(await displacement(), "X 0 px / Y 0 px", "new selection starts a fresh group placement");
  await undoImageEditor(page); await selected(1); assert.equal(await displacement(), "X 50 px / Y 20 px");
  await undoImageEditor(page, true); await selected(2);
  await drag({ x: 140, y: 120 }, { x: 150, y: 140 }); assert.equal(await displacement(), "X 10 px / Y 20 px", "group drag respects rotated coordinates and zoom");
  downloadFail = true; await button("Generate Move").click(); await button("Check Move").waitFor(); assert.equal(moves, 2); assert.equal(await button("Generate Move").isDisabled(), true);
  await button("Close Move Object").click(); await open(); await button("Check Move").waitFor(); assert.equal(moves, 2); downloadFail = false;
  await button("Check Move").click(); await button("Apply Move").waitFor(); assert.equal(moves, 2);
  await page.screenshot({ path: path.join(directory, "move-desktop-result.png") });
  await page.setViewportSize({ width: 390, height: 844 }); await tick(); await button("Apply Move").scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(directory, "move-mobile.png") });
  assert.equal(await page.locator(".image-editor-dialog").evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  assert.equal(await page.locator(".raster-object-move-panel").evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  for (const icon of await page.locator(".raster-object-move-panel button svg").all()) { const box = await icon.boundingBox(); assert.ok(box.width >= 15 && box.height >= 15); }
  await button("Discard Move").click(); await button("Close Move Object").click(); assert.equal((await layer()).url, original.url);
  await page.setViewportSize({ width: 1440, height: 1000 }); await button("Close Image Editor").click();
  const maskPixels = Buffer.alloc(200 * 280); for (let y = 0; y < 280; y++) for (let x = 0; x < 100; x++) maskPixels[y * 200 + x] = 255;
  await writeFile(path.join(directory, "editor-existing-mask.png"), await sharp(maskPixels, { raw: { width: 200, height: 280, channels: 1 } }).png().toBuffer());
  await page.evaluate(() => { const data = JSON.parse(localStorage.getItem("qa-image-editor")); Object.assign(data.imageEditorDocument.layers[1], { maskUrl: "/uploads/editor-existing-mask.png", maskEnabled: true, adjustments: { brightness: 15 }, opacity: .8, blendMode: "screen" }); localStorage.setItem("qa-image-editor", JSON.stringify(data)); });
  await page.reload(); await button("Open Editor").click(); const masked = await layer(); await open(); await ready();
  assert.equal(await page.locator("canvas.raster-stamp-preview").evaluate(el => el.getContext("2d").getImageData(150, 100, 1, 1).data[3]), 0);
  await clickObject({ x: 30, y: 50 }); await clickObject({ x: 140, y: 120 }, "Shift"); await selected(1);
  await drag({ x: 30, y: 50 }, { x: 80, y: 70 }); await button("Generate Move").click(); await button("Apply Move").waitFor(); await button("Apply Move").click();
  await page.locator(".raster-object-move-panel").waitFor({ state: "detached" });
  const baked = await layer(); assert.equal(baked.maskUrl, undefined); assert.equal(baked.adjustments, undefined); assert.equal(baked.rotation, 25); assert.equal(baked.opacity, .8); assert.equal(baked.blendMode, "screen");
  assert.equal(posts.at(-1).maskUrl, masked.maskUrl); assert.equal(posts.at(-1).sourceAppearance.adjustments.brightness, 15);
  await undoImageEditor(page); assert.deepEqual(await layer(), masked);
  await open(); await ready(); await drag({ x: 30, y: 50 }, { x: 80, y: 70 });
  assert.equal(detects, 1, "mask edits, three moves and Undo all reuse the same detection on the original");
  assert.ok(posts.every(body => body.analysisRequestId === posts[0].analysisRequestId));
  await button("Find Objects Again").click();
  await page.getByRole("alertdialog", { name: "Find objects again?" }).getByRole("button", { name: "Analyze Again", exact: true }).click();
  await ready(); assert.equal(detects, 2);
  assert.ok(await button("Generate Move").isDisabled(), "refresh clears stale placements");
  await undoImageEditor(page); await ready(); assert.equal(await page.getByLabel("Object displacement").count(), 0);
  await drag({ x: 30, y: 50 }, { x: 80, y: 70 }); pending = true;
  const submission = page.waitForResponse(response => new URL(response.url()).pathname === "/api/node/object-move" && response.request().method() === "POST");
  await button("Generate Move").click(); await submission; await button("Generating Move...").waitFor();
  await page.evaluate(() => window.editorQa.project()); pending = false;
  await page.locator(".raster-object-move-panel").waitFor({ state: "detached" });
  for (let i = 0; i < 100; i++) { if ((await service.inspect(posts.at(-1).requestId)).status === "completed") break; await new Promise(resolve => setTimeout(resolve, 30)); }
  await tick(); assert.equal((await state()).imageEditorDocument, null, "late completion cannot enter a different project");
  assert.notEqual(posts.at(-1).analysisRequestId, posts[0].analysisRequestId);
  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []); assert.equal(detects, 2);
  console.log(JSON.stringify({ ok: true, detections: detects, moveSubmissions: moves, paidCalls: 0, screenshots: directory }));
} catch (error) {
  console.error({ directory, errors, unexpected, requests: posts.length, histories: histories.map(({ status, mode, error }) => ({ status, mode, error })) }); throw error;
} finally { pending = false; await browser?.close(); await server.close(); }
