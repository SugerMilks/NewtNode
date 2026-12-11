import assert from "node:assert/strict";
import { undoImageEditor } from "../test/browser/imageEditorControls.mjs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { createLayersService } from "../server/image-layers.js";
import { imageEditorDefaults, importEditorSources, editorSavedPatch } from "../src/imageEditor.js";
import { nodeDraftStorageKey } from "../src/useNodeEditorDraft.js";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-editor-exports-"));
const image = await sharp(await readFile(path.join(root, "public/storyboard/MOOD_BOARD.png"))).resize(800, 450, { fit: "cover" }).png().toBuffer();
const subject = await sharp(image).extract({ left: 300, top: 80, width: 200, height: 280 }).png().toBuffer();
await writeFile(path.join(directory, "export-bg.png"), image);
await writeFile(path.join(directory, "export-subject.png"), subject);
const { document: original } = importEditorSources(null, [], [
  { key: "bg", url: "/uploads/export-bg.png", width: 800, height: 450, label: "Background" },
  { key: "subject", url: "/uploads/export-subject.png", width: 200, height: 280, label: "Subject" }
]);
const published = { ...original, items: [{ url: "/uploads/export-bg.png", type: "image" }] };
const working = structuredClone(original); working.layers[0].visible = false;
const initialData = { ...imageEditorDefaults(), ...editorSavedPatch({}, published, true), imageEditorDocument: working, imageEditorOriginal: original, title: "Image Editor" };
const viewport = { x: 0, y: 0, scale: 0.7 };
const initial = { projectId: "export-qa", projectName: "Export QA", activeCanvasId: "canvas-qa", viewport,
  canvases: [{ id: "canvas-qa", name: "Editing", viewport }], groups: [], edges: [],
  nodes: [{ id: "editor-qa", type: "imageEditor", canvasId: "canvas-qa", x: 100, y: 100, data: initialData }] };
let outputId = 0;
const service = createLayersService({ directory, resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }),
  createTarget: async (_context, name, extension) => { const fileName = `export-${++outputId}-${name}${extension}`; return { fileName, filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; } });
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"),
  plugins: [{ name: "editor-export-assets", configureServer(server) {
    // Native downloads bypass Playwright request interception; serve isolated assets directly.
    server.middlewares.use(async (request, response, next) => {
      const pathname = new URL(request.url, "http://localhost").pathname;
      if (!/^\/(uploads|outputs)\/export-[^/]+\.png$/.test(pathname)) return next();
      try { response.setHeader("Content-Type", "image/png"); response.end(await readFile(path.join(directory, path.basename(pathname)))); }
      catch { response.statusCode = 404; response.end(); }
    });
  } }], server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(15000);
  const errors = [], unexpected = [], saves = [], psds = [], downloads = [];
  page.on("pageerror", error => { errors.push(error.message); console.error(error.stack); });
  page.on("download", download => downloads.push(download));
  page.on("dialog", dialog => dialog.accept());
  await page.addInitScript(({ key, initial }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial)); }, { key: nodeDraftStorageKey, initial });
  await page.route("**/export-*.png", async route => route.fulfill({ contentType: "image/png", body: await readFile(path.join(directory, path.basename(new URL(route.request().url()).pathname))) }));
  let cancelPsd = true, failSave = false, holdSave = false, heldSave, polls = 0;
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname, reply = json => route.fulfill({ json });
    if (pathname === "/api/media-thumbnail") {
      const source = new URL(request.url()).searchParams.get("url");
      const thumbnail = await sharp(await readFile(path.join(directory, path.basename(source)))).resize({ width: 320, withoutEnlargement: true }).png().toBuffer();
      return route.fulfill({ contentType: "image/png", body: thumbnail });
    }
    if (pathname === "/api/node/image-layers-save") {
      const body = request.postDataJSON(); saves.push(body);
      if (failSave) return route.fulfill({ status: 500, json: { error: "Test export failure" } });
      const result = await service.save(body);
      if (holdSave) { heldSave = () => reply(result); return; }
      return reply(result);
    }
    if (pathname === "/api/system/select-save-path") return reply(cancelPsd ? { canceled: true } : { path: path.join(directory, "Composition.psd") });
    if (pathname === "/api/node/image-layers-psd") { psds.push(request.postDataJSON()); return reply({ status: "running" }); }
    if (pathname.startsWith("/api/node/image-layers-psd/")) { polls++; return reply({ status: "completed", result: { url: "/outputs/Composition.psd", fileName: "Composition.psd" } }); }
    const responses = {
      "/api/health": { ok: true, routes: { systemNewtPresets: true, newtPresets: true, projectCanvases: true, imageLayers: true, imageLayersPsd: true, imageLayersRotation: true, imageLayerFolders: true, imageLayerMasks: true, imageLayerBlendModes: true, imageLayerAdjustments: true } },
      "/api/settings": { apiKeysFound: false, modelPreferences: {}, nodePreferences: {}, generationProvider: "fal" },
      "/api/pricing": { enabled: false, sources: {}, catalog: null }, "/api/pricing/quote": { amountUsd: null },
      "/api/saved-workflows": [], "/api/newt-presets": [], "/api/history": []
    };
    if (!(pathname in responses)) unexpected.push(`${request.method()} ${pathname}`);
    return reply(responses[pathname] ?? {});
  });
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  await page.goto(`${base}/test/browser/image-editor-drag.html`);
  const button = name => page.getByRole("button", { name, exact: true });
  const draft = async () => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    return page.evaluate(key => JSON.parse(localStorage.getItem(key)), nodeDraftStorageKey);
  };
  const editor = async () => (await draft()).nodes.find(node => node.id === "editor-qa").data;
  if (await button("Hide node palette").isVisible()) await button("Hide node palette").click();
  await button("Open Editor").click();
  const menu = page.getByRole("combobox", { name: "Export", exact: true });
  await menu.waitFor();
  const toolbarButtons = page.locator(".image-editor-dialog > .ies-layer-workspace > header > .layers-actions > button");
  assert.deepEqual(await toolbarButtons.evaluateAll(buttons => buttons.slice(0, 3).map(button => button.getAttribute("aria-label") || button.textContent)), ["AI Edit Layer", "Separate Layer", "Move tool (V)"]);
  assert.deepEqual(await menu.locator("option").allTextContents(), ["Export", "PNG Image", "PSD file", "Image Node"]);
  assert.equal(await button("Export PSD").count(), 0); assert.equal(await button("Save Version").count(), 0);
  for (const name of ["Undo (Command/Ctrl Z)", "Redo (Command/Ctrl Shift Z)", "Zoom in", "Zoom out"]) assert.equal(await button(name).count(), 0);
  const versions = page.getByLabel("Saved editor versions", { exact: true });
  assert.equal(await versions.evaluate(el => el.parentElement.nextElementSibling.querySelector("select").getAttribute("aria-label")), "Export");
  assert.equal(await page.locator(".image-editor-header-select svg.lucide-history").count(), 1);
  assert.equal(await page.locator(".image-editor-header-select svg.lucide-download").count(), 1);
  assert.equal(await page.locator(".image-editor-header-select svg.lucide-chevron-down").count(), 2);
  await versions.focus(); await page.keyboard.press("Tab"); assert.ok(await menu.evaluate(el => el === document.activeElement));
  await page.keyboard.press("Tab"); assert.ok(await button("Close Image Editor").evaluate(el => el === document.activeElement));
  await page.getByLabel("Edit Layers", { exact: true }).focus(); await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector('.layers-selection-box')?.style.left !== "");
  const before = await editor(); assert.equal(before.imageEditorDocument.layers[1].x, 301);
  await undoImageEditor(page); assert.equal((await editor()).imageEditorDocument.layers[1].x, 300);
  await undoImageEditor(page, true); assert.equal((await editor()).imageEditorDocument.layers[1].x, 301);
  console.log("Toolbar cleanup retains wheel zoom, fit floor and popup keyboard history");
  const board = page.locator(".layers-artboard"), fit = await board.boundingBox(), toolbar = await toolbarButtons.first().boundingBox();
  const viewport = await page.getByLabel("Layers image viewport", { exact: true }).boundingBox();
  await page.mouse.move(viewport.x + viewport.width / 2, viewport.y + viewport.height / 2); await page.mouse.wheel(0, -240);
  await page.waitForFunction(width => document.querySelector(".layers-artboard").getBoundingClientRect().width > width, fit.width + 1);
  assert.deepEqual(await toolbarButtons.first().boundingBox(), toolbar, "zoom moves the image, not the toolbar");
  await page.mouse.wheel(0, 2400);
  await page.waitForFunction(width => Math.abs(document.querySelector(".layers-artboard").getBoundingClientRect().width - width) < 1, fit.width);
  assert.deepEqual((await editor()).imageEditorDocument, before.imageEditorDocument, "navigation does not edit the document");
  console.log("PNG exports current full-resolution pixels with transparency without publishing");
  const downloadReady = page.waitForEvent("download"); await menu.selectOption("png"); const download = await downloadReady;
  const png = await sharp(await readFile(await download.path())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([png.info.width, png.info.height], [800, 450]); assert.equal(png.data[3], 0);
  assert.equal(png.data[(100 * 800 + 350) * 4 + 3], 255);
  assert.equal(saves[0].document.layers[1].x, 301); assert.equal(saves[0].document.layers[0].visible, false);
  assert.deepEqual((await editor()).imageEditorVersions, before.imageEditorVersions);
  assert.equal((await editor()).resultUrl, before.resultUrl);
  assert.deepEqual((await editor()).imageEditorDocument, before.imageEditorDocument);
  console.log("PSD cancellation, current draft, one submission and polling");
  await menu.selectOption("psd");
  await page.waitForFunction(() => !document.querySelector('select[aria-label="Export"]').disabled);
  assert.equal(psds.length, 0);
  cancelPsd = false; await menu.selectOption("psd");
  await page.getByRole("link", { name: "Download: Composition.psd" }).waitFor();
  assert.equal(psds.length, 1); assert.equal(polls, 1); assert.equal(saves.length, 1);
  assert.deepEqual(psds[0].document.layers, before.imageEditorDocument.layers);
  assert.equal((await editor()).resultUrl, before.resultUrl);
  console.log("Export failure preserves state; Image Node uses one local render and one canvas Undo step");
  failSave = true; await menu.selectOption("imageNode"); await page.getByRole("alert").filter({ hasText: "Test export failure" }).waitFor();
  assert.equal((await draft()).nodes.length, 1); assert.deepEqual((await editor()).imageEditorDocument, before.imageEditorDocument);
  failSave = false; holdSave = true;
  const idleExportBounds = await menu.boundingBox(), idleVersionBounds = await versions.boundingBox();
  await menu.evaluate(el => { for (let i = 0; i < 2; i++) { el.value = "imageNode"; el.dispatchEvent(new Event("change", { bubbles: true })); } });
  for (let attempt = 0; !heldSave && attempt < 150; attempt++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.ok(heldSave); assert.equal(saves.length, 3); assert.ok(await menu.isDisabled());
  assert.ok(await button("Update Output").isDisabled()); assert.ok(await button("Close Image Editor").isDisabled());
  assert.equal(await page.getByRole("status", { name: "Saving or exporting" }).count(), 1);
  assert.deepEqual(await menu.boundingBox(), idleExportBounds, "busy icon does not shift Export");
  assert.deepEqual(await versions.boundingBox(), idleVersionBounds, "busy icon does not shift Versions");
  holdSave = false; await heldSave(); heldSave = null;
  await page.waitForFunction(() => document.querySelectorAll('.node-card.image').length === 1);
  const exported = (await draft()).nodes.find(node => node.type === "image");
  assert.equal(exported.canvasId, "canvas-qa"); assert.equal(exported.data.title, "Image");
  assert.notEqual(exported.data.resultUrl, before.resultUrl);
  assert.deepEqual(exported.data.resultItems[0].imageLayersDocument.layers, saves.at(-1).document.layers);
  assert.deepEqual((await editor()).imageEditorVersions, before.imageEditorVersions); assert.equal((await editor()).resultUrl, before.resultUrl);
  assert.equal(await page.getByRole("dialog").count(), 1, "export keeps the editor open without a preview");
  console.log("Header and export controls fit desktop and mobile");
  for (const width of [1440, 640, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(150);
    assert.equal(await page.getByRole("dialog").count(), 1);
    const edit = await button("AI Edit Layer").boundingBox(), separate = await button("Separate Layer").boundingBox();
    assert.ok(edit.x >= 0 && separate.x + separate.width <= width && edit.x + edit.width <= separate.x && Math.abs(edit.y - separate.y) < 1, "layer actions lead the toolbar together");
    const move = await button("Move tool (V)").boundingBox();
    if (Math.abs(move.y - separate.y) < 1) assert.ok(move.x - separate.x - separate.width >= 18, "extra space separates the icon tools from layer actions");
    else assert.ok(move.y >= separate.y + separate.height && Math.abs(move.x - edit.x) < 1, "wrapped icons align to the toolbar edge");
    const boxes = await page.locator(".image-editor-header-actions select").evaluateAll(elements => elements.map(el => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; }));
    assert.equal(boxes.length, 2);
    assert.ok(boxes.every(box => box.x >= 0 && box.right <= width), JSON.stringify(boxes));
    assert.ok(boxes.every(box => box.height === 34)); assert.equal(boxes[0].width, boxes[1].width);
    for (let i = 1; i < boxes.length; i++) assert.ok(boxes[i - 1].right <= boxes[i].x && Math.abs(boxes[i].y - boxes[0].y) < 5);
    const heading = page.locator(".image-editor-heading strong"), titleBox = await heading.boundingBox(), close = await button("Close Image Editor").boundingBox();
    assert.ok(await heading.evaluate(el => el.scrollWidth <= el.clientWidth), "the editor title remains readable");
    assert.ok(titleBox.x + titleBox.width <= close.x && close.x + close.width <= width);
    if (width <= 600) assert.ok(boxes[0].y >= close.y + close.height, "compact dropdowns sit below the title and Close");
    else assert.ok(boxes[1].right < close.x && boxes[0].y === close.y, "desktop dropdowns align beside Close");
    await page.screenshot({ path: path.join(directory, `exports-${width}.png`) });
  }
  await page.setViewportSize({ width: 1440, height: 1000 }); await button("Close Image Editor").click();
  const editorBox = await page.locator(".node-card.imageEditor").boundingBox(), imageBox = await page.locator(".node-card.image").boundingBox();
  assert.ok(imageBox.x >= editorBox.x + editorBox.width || imageBox.y >= editorBox.y + editorBox.height);
  await page.locator(".node-canvas").focus(); await page.keyboard.press("Control+z");
  assert.equal((await draft()).nodes.filter(node => node.type === "image").length, 0);
  await page.keyboard.press("Control+Shift+z"); assert.equal((await draft()).nodes.find(node => node.type === "image").data.resultUrl, exported.data.resultUrl);
  assert.equal(saves.length, 3); await draft(); await page.reload(); await page.locator(".node-card.image").waitFor();
  assert.equal((await draft()).nodes.find(node => node.type === "image").data.resultItems[0].imageLayersDocument.items[0].url, exported.data.resultUrl);
  console.log("Thumbnail dragging snapshots the working comp and creates one Image at the zoom-adjusted drop point");
  const thumbnail = page.locator(".node-card.imageEditor .image-editor-preview"), canvas = page.locator(".node-canvas");
  const dragBaseline = await draft(), beforeDragSaves = saves.length, beforeDragData = await editor();
  assert.equal(await thumbnail.getAttribute("draggable"), "true");
  const canceled = await page.evaluateHandle(() => new DataTransfer());
  await thumbnail.dispatchEvent("dragstart", { dataTransfer: canceled });
  await thumbnail.dispatchEvent("dragend", { dataTransfer: canceled });
  await canvas.dispatchEvent("drop", { dataTransfer: canceled, clientX: 1000, clientY: 500 }); await canceled.dispose();
  const self = await page.evaluateHandle(() => new DataTransfer());
  await thumbnail.dispatchEvent("dragstart", { dataTransfer: self });
  await thumbnail.dispatchEvent("drop", { dataTransfer: self });
  await thumbnail.dispatchEvent("dragend", { dataTransfer: self }); await self.dispose();
  assert.equal(saves.length, beforeDragSaves); assert.equal(await page.getByRole("alert").count(), 0);
  const targetPosition = { x: 1000, y: 400 };
  holdSave = true; await thumbnail.dragTo(canvas, { targetPosition });
  for (let attempt = 0; !heldSave && attempt < 150; attempt++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.ok(heldSave, "native thumbnail drag reaches the canvas");
  assert.equal(saves.length, beforeDragSaves + 1); assert.equal(await thumbnail.getAttribute("aria-busy"), "true");
  assert.equal(await thumbnail.getAttribute("draggable"), "false"); assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await thumbnail.getByRole("status", { name: "Preparing Image node" }).count(), 1);
  const pending = await page.evaluateHandle(() => new DataTransfer()); await thumbnail.dispatchEvent("dragstart", { dataTransfer: pending });
  await canvas.dispatchEvent("drop", { dataTransfer: pending, clientX: 1000, clientY: 500 }); await pending.dispose();
  assert.equal(saves.length, beforeDragSaves + 1);
  await page.screenshot({ path: path.join(directory, "thumbnail-rendering.png") });
  holdSave = false; await heldSave(); heldSave = null;
  await page.waitForFunction(() => document.querySelectorAll('.node-card.image').length === 2);
  const afterDrag = await draft(), draggedImage = afterDrag.nodes.find(node => !dragBaseline.nodes.some(previous => previous.id === node.id));
  assert.equal(draggedImage.type, "image"); assert.equal(draggedImage.canvasId, "canvas-qa");
  assert.ok(Math.abs(draggedImage.x - (targetPosition.x - dragBaseline.viewport.x) / dragBaseline.viewport.scale) < 2);
  assert.ok(Math.abs(draggedImage.y - (targetPosition.y - dragBaseline.viewport.y) / dragBaseline.viewport.scale) < 2);
  assert.deepEqual(draggedImage.data.resultItems[0].imageLayersDocument.layers, saves.at(-1).document.layers);
  assert.deepEqual((await editor()).imageEditorDocument, beforeDragData.imageEditorDocument);
  assert.deepEqual((await editor()).imageEditorVersions, beforeDragData.imageEditorVersions); assert.equal((await editor()).resultUrl, beforeDragData.resultUrl);
  assert.deepEqual(afterDrag.nodes.find(node => node.id === "editor-qa"), dragBaseline.nodes.find(node => node.id === "editor-qa"), "dragging cannot move or publish the source editor");
  await canvas.focus(); await page.keyboard.press("Control+z"); assert.equal((await draft()).nodes.length, dragBaseline.nodes.length);
  await page.keyboard.press("Control+Shift+z"); assert.equal((await draft()).nodes.find(node => node.id === draggedImage.id).data.resultUrl, draggedImage.data.resultUrl);
  assert.equal(saves.length, beforeDragSaves + 1);
  await page.screenshot({ path: path.join(directory, "thumbnail-image-node.png") });
  await thumbnail.click(); await button("Close Image Editor").click();
  failSave = true; await thumbnail.dragTo(canvas, { targetPosition: { x: 1000, y: 100 } });
  await page.waitForFunction(() => document.querySelector('.image-editor-preview')?.getAttribute('aria-busy') === 'false');
  assert.equal(saves.length, beforeDragSaves + 2); assert.equal((await draft()).nodes.length, afterDrag.nodes.length); failSave = false;
  console.log("Deleting a drag source or changing projects ignores a late composition without recreating nodes");
  holdSave = true; await thumbnail.dragTo(canvas, { targetPosition: { x: 1000, y: 100 } });
  for (let attempt = 0; !heldSave && attempt < 150; attempt++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.ok(heldSave); await page.locator(".node-card.imageEditor").getByRole("button", { name: "Remove node", exact: true }).click();
  holdSave = false; await heldSave(); heldSave = null; await page.waitForTimeout(100);
  assert.equal((await draft()).nodes.length, afterDrag.nodes.length - 1);
  await canvas.focus(); await page.keyboard.press("Control+z"); await thumbnail.waitFor();
  holdSave = true; await thumbnail.dragTo(canvas, { targetPosition: { x: 1000, y: 100 } });
  for (let attempt = 0; !heldSave && attempt < 150; attempt++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.ok(heldSave); if (await button("Show node palette").isVisible()) await button("Show node palette").click();
  await button("File").click(); await page.getByRole("menuitem", { name: "New Project", exact: true }).click();
  if (await button("Don't Save").isVisible()) await button("Don't Save").click();
  await thumbnail.waitFor({ state: "detached" }); const nextProject = await draft();
  holdSave = false; await heldSave(); heldSave = null; await page.waitForTimeout(100);
  assert.deepEqual((await draft()).nodes, nextProject.nodes);
  console.log("Export works before Update Output; late results cannot deliver into another project");
  await page.evaluate(data => localStorage.setItem("qa-image-editor", JSON.stringify(data)), { ...imageEditorDefaults(), imageEditorDocument: working });
  await page.goto(`${base}/test/browser/image-editor-node.html?empty=1`); await button("Open Editor").click();
  assert.equal(await page.getByLabel("Saved editor versions", { exact: true }).count(), 0);
  const firstExport = page.waitForEvent("download"); await menu.selectOption("png"); await firstExport;
  const unpublished = JSON.parse(await page.getByLabel("Editor state", { exact: true }).textContent());
  assert.equal(unpublished.imageEditorPublished, null); assert.equal(unpublished.resultUrl, ""); assert.deepEqual(unpublished.imageEditorVersions, []);
  const count = downloads.length; holdSave = true; await menu.selectOption("png");
  for (let attempt = 0; !heldSave && attempt < 150; attempt++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.ok(heldSave); await page.evaluate(() => window.editorQa.project());
  await page.getByRole("dialog", { name: "Image Editor", exact: true }).waitFor({ state: "detached" });
  holdSave = false; await heldSave(); heldSave = null; await page.waitForTimeout(100);
  assert.equal(downloads.length, count); assert.equal(JSON.parse(await page.getByLabel("Editor state", { exact: true }).textContent()).imageEditorDocument, null);
  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
  console.log(JSON.stringify({ ok: true, saves: saves.length, psds: psds.length, paidCalls: 0, screenshots: directory }));
} finally { await browser?.close(); await server.close(); }
