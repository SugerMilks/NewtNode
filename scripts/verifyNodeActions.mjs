import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { nodeDraftStorageKey } from "../src/useNodeEditorDraft.js";
import { importEditorSources } from "../src/imageEditor.js";
import { createServer } from "vite";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-node-actions-"));
const server = await createServer({ server: { host: "127.0.0.1", port: 0, hmr: false, open: false }, logLevel: "error" });
const graph = { nodes: [
  { id: "brief", type: "plainText", x: 30, y: 60, data: { title: "Brief", text: "A foggy coast" } },
  { id: "source", type: "image", x: 30, y: 420, data: { title: "Reference", resultUrl: "/uploads/rocks.png", status: "ready" } },
  { id: "model", type: "imageModel", x: 470, y: 60, data: { title: "Coast", model: "Nano Banana 3", aspectRatio: "16:9",
    resolution: "1K", batchCount: "1", status: "complete", settingsOpen: true,
    resultUrl: "/outputs/previous.png", resultItems: [{ type: "image", url: "/outputs/previous.png", label: "Approved" }] } },
  { id: "preview", type: "preview", x: 1020, y: 60, data: { title: "Preview", previewTab: "preview" } }
], edges: [
  { id: "a", from: { nodeId: "brief", port: "promptOut" }, to: { nodeId: "model", port: "promptIn" }, color: "#ffbb11" },
  { id: "b", from: { nodeId: "model", port: "imageOut" }, to: { nodeId: "preview", port: "sourceIn" }, color: "#238bff" }
], groups: [], viewport: { x: 72, y: 124, scale: 0.76 }, projectId: "test", projectName: "QA" };

let browser, page;
const errors = [], requests = [];
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  page = await browser.newPage({ viewport: { width: 1600, height: 1050 } });
  page.setDefaultTimeout(6500);
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ key, graph }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(graph));
  }, { key: nodeDraftStorageKey, graph });
  const asset = route => route.fulfill({ path: path.resolve("public/storyboard/MOOD_BOARD.png"), contentType: "image/png" });
  await page.route(/\/(?:uploads|outputs)\//, asset);
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const request = route.request(), url = new URL(request.url()).pathname;
    if (url === "/api/media-thumbnail") return asset(route);
    if (request.method() === "POST" && url.startsWith("/api/node/")) requests.push({ url, data: request.postDataJSON() });
    const responses = {
      "/api/health": { ok: true, routes: { systemNewtPresets: true, newtPresets: true, projectCanvases: true, nanoBanana3: true, nanoBanana3Krea: true,
        assistantWorkspace: true, assistantConversation: true, imageLayers: true } },
      "/api/settings": { apiKeysFound: false, modelPreferences: {}, nodePreferences: {}, generationProvider: "fal" },
      "/api/pricing": { enabled: false, sources: {}, catalog: null }, "/api/pricing/quote": { amountUsd: null },
      "/api/saved-workflows": [], "/api/newt-presets": [], "/api/history": [],
      "/api/node/generate-image": { image: { localUrl: "/outputs/new.png" }, cost: { amountUsd: 0.12 } },
      "/api/node/assistant-chat": { reply: "Use a Camera node.", prompt: "", brief: "", imageAction: "none", imageJobs: [] }
    };
    if (!(url in responses) && request.method() === "POST") errors.push(url);
    return route.fulfill({ json: responses[url] ?? {} });
  });
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port + "/");
  const card = id => page.locator('[data-node-card-id="' + id + '"]');
  const model = card("model"), preview = card("preview");
  const menu = page.getByRole("group", { name: "Node actions" });
  const invoke = async (element, label) => {
    await element.click({ button: "right" });
    await menu.getByRole("button", { name: label, exact: true }).click();
  };
  const draft = async () => {
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    return page.evaluate(key => JSON.parse(localStorage.getItem(key)), nodeDraftStorageKey);
  };
  await model.waitFor();
  const original = await readFile("public/storyboard/MOOD_BOARD.png");
  const downloads = [], imageReads = [];
  page.on("download", download => downloads.push(download.suggestedFilename()));
  page.on("request", request => {
    if (request.resourceType() === "fetch" && /\/(?:outputs|uploads)\//.test(request.url())) imageReads.push(new URL(request.url()).pathname);
  });
  await page.evaluate(() => {
    window.showSaveFilePicker = async ({ suggestedName }) => {
      window.savedImage = { suggestedName, bytes: 0, closed: false };
      return { createWritable: async () => new WritableStream({
        write(chunk) { window.savedImage.bytes += chunk.length; },
        close() { window.savedImage.closed = true; }
      }) };
    };
  });
  const saveAs = "Save As...";
  const thumbnail = model.locator(".result-item img");
  await invoke(thumbnail, saveAs);
  await menu.waitFor({ state: "detached" });
  assert.deepEqual(await page.evaluate(() => window.savedImage), { suggestedName: "previous.png", bytes: original.length, closed: true });
  assert.equal(imageReads.at(-1), "/outputs/previous.png");
  assert.match(await thumbnail.getAttribute("src"), /media-thumbnail/);
  const downloaded = page.waitForEvent("download");
  await invoke(card("source").locator("img").first(), "Download");
  const file = await downloaded;
  assert.equal(file.suggestedFilename(), "rocks.png");
  assert.deepEqual(await readFile(await file.path()), original);
  assert.equal(imageReads.at(-1), "/uploads/rocks.png");
  const reads = imageReads.length;
  await page.evaluate(() => { window.showSaveFilePicker = async () => { throw new DOMException("Canceled", "AbortError"); }; });
  await invoke(preview.locator(".preview-stage img"), saveAs);
  await menu.waitFor({ state: "detached" });
  assert.equal(imageReads.length, reads);
  assert.deepEqual(downloads, ["rocks.png"]);
  await thumbnail.click({ button: "right", modifiers: ["Shift"] });
  assert.equal(await menu.count(), 0);
  assert.equal(await thumbnail.getAttribute("src"), "/outputs/previous.png");
  await page.keyboard.press("Escape");
  assert.match(await thumbnail.getAttribute("src"), /media-thumbnail/);
  const getPoint = async locator => {
    const b = await locator.boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  // Group two nodes, leaving an unselected image inside their bounding rectangle.
  await card("brief").locator(".node-title").click({ position: { x: 8, y: 8 } });
  await model.locator(".node-title").click({ modifiers: ["Shift"], position: { x: 8, y: 8 } });
  await page.getByTitle("Group selected nodes").click();
  const expanded = page.locator(".node-group-backdrop"), compact = page.locator(".compact-group");
  await expanded.getByLabel("Group name").fill("Coast study");
  const input = model.locator('[data-port-id="imagePromptIn"]');
  await invoke(model.locator('[data-port-id="promptIn"]'), "Expose on Group");
  await invoke(input, "Expose on Group");
  assert.equal(await input.getAttribute("data-exposed"), "true");
  await expanded.locator(".group-header").screenshot({ path: path.join(directory, "header.png") });
  const initial = await draft();
  assert.equal(initial.edges.length, 2);
  assert.equal(initial.groups[0].exposedPorts.length, 2);
  assert.equal(initial.groups[0].nodeIds.length, 2);
  await expanded.getByTitle("Lock group").click();
  await expanded.getByTitle("Unlock group").waitFor();
  assert.equal(await compact.count(), 0);
  assert.equal(await model.isVisible(), true);
  assert.equal(await model.evaluate(el => el.inert), true);
  assert.equal(await card("source").evaluate(el => el.inert), false);
  assert.equal(await expanded.getByLabel("Group name").isDisabled(), true);
  assert.equal(await expanded.getByTitle("Remove group").isDisabled(), true);
  assert.equal(await expanded.locator(".group-resize-handle").count(), 0);
  await page.keyboard.press("ControlOrMeta+z");
  await expanded.getByTitle("Lock group").waitFor();
  assert.equal(await model.evaluate(el => el.inert), false);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expanded.getByTitle("Unlock group").waitFor();
  await page.locator(".edge-hitbox").first().dispatchEvent("pointerdown", { button: 0 });
  await page.locator(".edge-path.selected").waitFor();
  await page.keyboard.press("Backspace");
  assert.deepEqual((await draft()).edges, initial.edges);
  await page.reload();
  await expanded.getByTitle("Unlock group").waitFor();
  const text = card("brief").locator("textarea").first();
  await page.mouse.click(...await getPoint(text));
  await page.keyboard.type("Locked");
  assert.equal(await text.inputValue(), "A foggy coast");
  const dragRight = async locator => {
    const [left, top] = await getPoint(locator);
    await page.mouse.move(left, top);
    await page.mouse.down();
    await page.mouse.move(left + 75, top, { steps: 5 });
    await page.mouse.up();
  };
  await dragRight(model.locator(".node-title"));
  const positions = graph => graph.nodes.map(node => [node.id, node.x, node.y]);
  assert.deepEqual(positions(await draft()), positions(initial));
  await dragRight(expanded.getByLabel("Group name"));
  const dragged = await draft();
  const shift = dragged.groups[0].x - initial.groups[0].x;
  assert.ok(shift > 0);
  for (const node of initial.nodes) {
    const movedNode = dragged.nodes.find(n => n.id === node.id);
    const expectedShift = initial.groups[0].nodeIds.includes(node.id) ? shift : 0;
    assert.ok(Math.abs(movedNode.x - node.x - expectedShift) < 0.01);
  }
  await page.keyboard.press("ControlOrMeta+z");
  assert.deepEqual(positions(await draft()), positions(initial));
  await expanded.getByTitle("Collapse group").click();
  await compact.getByTitle("Unlock group").waitFor();
  const beforeOpen = await draft();
  await compact.getByTitle("Expand group").click();
  await expanded.getByTitle("Unlock group").waitFor();
  assert.equal(await model.evaluate(el => el.inert), true);
  const opened = await draft();
  const assertOutside = async id => {
    const box = await expanded.boundingBox(), neighbor = await card(id).boundingBox();
    const gap = Math.max(box.x - neighbor.x - neighbor.width, neighbor.x - box.x - box.width,
      box.y - neighbor.y - neighbor.height, neighbor.y - box.y - box.height);
    assert.ok(gap >= 20, id + " must clear the expanded group at 76% zoom");
  };
  await assertOutside("source");
  assert.deepEqual(opened.groups[0].nodeIds, beforeOpen.groups[0].nodeIds);
  assert.deepEqual(opened.edges, beforeOpen.edges);
  assert.deepEqual(positions(opened).filter(([id]) => id !== "source"), positions(initial).filter(([id]) => id !== "source"));
  await page.keyboard.press("ControlOrMeta+z");
  await compact.getByTitle("Unlock group").waitFor();
  assert.deepEqual(positions(await draft()), positions(beforeOpen));
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expanded.getByTitle("Unlock group").waitFor();
  assert.deepEqual(positions(await draft()), positions(opened));
  await page.reload();
  await expanded.getByTitle("Unlock group").waitFor();
  assert.deepEqual(positions(await draft()), positions(opened));
  await expanded.getByTitle("Unlock group").click();
  await text.fill("Editable");
  assert.equal(await text.inputValue(), "Editable");
  await text.fill("A foggy coast");
  await expanded.getByTitle("Collapse group").click();
  await compact.waitFor();
  assert.deepEqual(positions(await draft()), positions(beforeOpen), "collapse after reload returns parked neighbors");
  await page.keyboard.press("ControlOrMeta+z");
  await expanded.waitFor();
  assert.deepEqual(positions(await draft()), positions(opened));
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await compact.waitFor();
  assert.deepEqual(positions(await draft()), positions(beforeOpen));
  const selectionBar = page.locator(".selection-action-bar");
  await compact.locator("header strong").click();
  await page.locator(".compact-group.selected").waitFor();
  assert.equal(await selectionBar.count(), 0);
  assert.equal(await page.locator(".edge-hitbox").count(), 1);
  assert.equal(await model.isVisible(), false);
  assert.equal(await card("source").isVisible(), true);
  assert.equal(await compact.locator('[data-port-id="imageOut"]').count(), 1);
  await compact.locator('[data-port-id="promptIn"]').click();
  assert.equal((await draft()).edges.length, 2);
  await invoke(compact.locator('[data-port-id="promptIn"]'), "Remove Exposure");
  await page.keyboard.press("ControlOrMeta+z");
  await compact.locator('[data-port-id="promptIn"]').waitFor();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await compact.locator('[data-port-id="promptIn"]').waitFor({ state: "detached" });
  await compact.getByTitle("Lock group").click();
  const [x, y] = await getPoint(compact.locator("header strong"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 120, y + 80, { steps: 5 });
  await page.mouse.up();
  assert.equal(await selectionBar.count(), 0);
  await page.keyboard.press("Backspace");
  const moved = await draft();
  assert.equal(moved.nodes.length, 4);
  assert.ok(moved.groups[0].locked && moved.groups[0].collapsed);
  const dx = moved.groups[0].x - initial.groups[0].x;
  assert.ok(dx > 100);
  for (const n of beforeOpen.nodes) {
    const changed = moved.nodes.find(item => item.id === n.id);
    assert.ok(Math.abs(changed.x - n.x - (["model", "brief"].includes(n.id) ? dx : 0)) < 0.01);
  }
  await page.reload();
  await compact.getByTitle("Unlock group").waitFor();
  await page.setViewportSize({ width: 1600, height: 1550 });
  assert.equal(await compact.locator("strong").textContent(), "Coast study");
  const target = compact.locator('[data-port-id="imagePromptIn"]');
  await page.mouse.move(...await getPoint(card("source").locator('[data-port-role="output"]').first()));
  await page.mouse.down();
  await compact.locator('[data-match="yes"]').waitFor();
  await page.mouse.move(...await getPoint(target), { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelectorAll(".edge-hitbox").length === 2);
  const wired = await draft();
  assert.ok(wired.edges.some(edge => edge.from.nodeId === "source" && edge.to.nodeId === "model" && edge.to.port === "imagePromptIn"));
  await compact.screenshot({ path: path.join(directory, "group.png") });
  const output = compact.locator('[data-port-id="imageOut"]');
  const previewInput = preview.locator('[data-port-id="sourceIn"]');
  const anchor = await page.locator(".edge-hitbox").first().evaluate(edge =>
    new DOMPoint(edge.getPointAtLength(0).x, edge.getPointAtLength(0).y).matrixTransform(edge.getScreenCTM()).toJSON());
  const [px, py] = await getPoint(output);
  assert.ok(Math.hypot(anchor.x - px, anchor.y - py) < 2);
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.move(...await getPoint(previewInput), { steps: 6 });
  await page.mouse.up();
  const rewired = await draft();
  assert.ok(rewired.edges.some(edge => edge.id !== "b" && edge.from.nodeId === "model" && edge.to.nodeId === "preview"));
  await page.keyboard.press("ControlOrMeta+z");
  assert.deepEqual((await draft()).edges, wired.edges);
  const eye = compact.getByTitle("Preview group"), map = page.getByRole("dialog", { name: "Coast study preview" });
  await eye.click();
  await map.waitFor();
  assert.equal(await map.locator(".group-map-node").count(), 2);
  assert.equal(await map.locator(".group-map > svg > path").count(), 1);
  await map.locator("img").evaluate(img => img.decode());
  await map.locator("img").click({ button: "right" });
  const imageMenu = page.getByRole("group", { name: "Image actions" });
  await imageMenu.getByRole("button", { name: saveAs }).waitFor();
  await imageMenu.getByRole("button", { name: "Download" }).waitFor();
  await page.keyboard.press("Escape");
  await imageMenu.waitFor({ state: "detached" });
  assert.ok(await map.isVisible(), "Closing image actions keeps the group preview open");
  await map.screenshot({ path: path.join(directory, "group-preview.png") });
  await page.keyboard.press("Escape");
  await map.waitFor({ state: "detached" });
  await eye.click();
  await map.getByRole("button", { name: "Preview Coast" }).click();
  await page.getByRole("button", { name: "Close preview" }).click();
  assert.equal(await model.isVisible(), false);
  assert.deepEqual(positions(await draft()), positions(wired));
  assert.equal(requests.length, 0);
  await target.click();
  assert.equal((await draft()).edges.length, 2);
  await compact.getByTitle("Unlock group").click();
  await compact.locator("header strong").dblclick();
  await model.waitFor();
  await assertOutside("source");
  await assertOutside("preview");
  await page.screenshot({ path: path.join(directory, "expanded.png") });
  assert.equal(await page.locator(".edge-hitbox").count(), 2);
  await expanded.getByTitle("Remove group").click();
  const ungrouped = await draft();
  assert.equal(ungrouped.groups.length, 0);
  assert.equal(ungrouped.nodes.length, 4);
  assert.deepEqual(ungrouped.edges, initial.edges);
  assert.equal(requests.length, 0);
  await invoke(model.locator(".result-item"), "Pin Output");
  await model.locator(".node-output-pin").waitFor();
  await page.mouse.move(...await getPoint(card("source").locator('[data-port-role="output"]').first()));
  await page.mouse.down();
  const port = model.locator('[data-port-id="imagePromptIn"]');
  await model.locator('[data-match="yes"]').first().waitFor();
  assert.equal(await port.getAttribute("data-match"), "yes");
  assert.equal(await model.locator('[data-port-id="promptIn"]').getAttribute("data-match"), "no");
  await page.mouse.move(...await getPoint(port), { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelectorAll(".edge-hitbox").length === 3);
  await page.locator(".edge-hitbox").nth(1).dispatchEvent("pointerover", { pointerType: "mouse" });
  await page.waitForFunction(() => document.querySelectorAll(".edge-path.traced").length === 3);
  await model.getByRole("button", { name: /Run Image|Run Generation/ }).click();
  await model.locator('[data-result-url="/outputs/new.png"]').waitFor();
  assert.equal(await preview.locator(".preview-stage").getAttribute("data-result-url"), "/outputs/previous.png");
  assert.equal(requests.length, 1);
  const saved = await draft();
  assert.equal(saved.nodes.find(n => n.id === "model").data.pinnedOutput.url, "/outputs/previous.png");
  await page.reload();
  await model.locator(".node-output-pin").waitFor();
  await preview.getByRole("button", { name: "Select preview 1" }).click();
  assert.equal(await model.locator(".result-item").getAttribute("data-result-url"), "/outputs/new.png");
  await invoke(model.locator(".result-item"), "View Recipe");
  const recipe = page.getByRole("dialog", { name: "Generation Recipe" });
  await recipe.getByText("A foggy coast", { exact: true }).waitFor();
  assert.match(await recipe.innerText(), /rocks.png/);
  await recipe.screenshot({ path: path.join(directory, "recipe.png") });
  await recipe.getByRole("button", { name: "Close" }).click();
  await invoke(model.locator(".node-title"), "Ask Chat Model");
  assert.equal(requests.length, 1);
  const composer = page.getByLabel("Message Chat Model");
  await composer.fill("How do I change my framing?");
  await composer.press("Enter");
  await page.getByText("Use a Camera node.").waitFor();
  assert.match(requests[1].data.textInputs[0].text, /Nano Banana 3/);
  assert.equal(requests[1].data.imageInputs[0].url, "/outputs/new.png");
  assert.equal(requests[1].data.abilities.generate, false);
  assert.match(requests[1].data.message, /About the Image Model node/);
  await page.keyboard.press("Escape");
  await invoke(model.locator(".result-item"), "Unpin Output");
  await preview.locator('.preview-stage[data-result-url="/outputs/new.png"]').waitFor();
  await invoke(model.locator(".node-title"), "Explore Alternative");
  await page.waitForFunction(() => document.querySelectorAll("[data-node-card-id]").length === 5);
  const branch = await draft();
  const copy = branch.nodes.find(n => n.type === "imageModel" && n.id !== "model");
  assert.equal(branch.edges.filter(e => e.to.nodeId === copy.id).length, 2);
  assert.equal(branch.edges.filter(e => e.from.nodeId === copy.id).length, 0);
  await page.keyboard.press("ControlOrMeta+z");
  await page.waitForFunction(() => document.querySelectorAll("[data-node-card-id]").length === 4);
  await invoke(model.locator(".result-item"), "View Recipe");
  await recipe.getByRole("button", { name: "Recreate Setup" }).click();
  await page.waitForFunction(() => document.querySelectorAll("[data-node-card-id]").length === 7);
  const restored = await draft();
  const recreated = restored.nodes.find(n => n.type === "imageModel" && n.id !== "model");
  assert.equal(recreated.data.prompt, "");
  const brief = restored.nodes.find(n => n.type === "plainText" && n.id !== "brief");
  assert.equal(brief.data.text, "A foggy coast");
  assert.equal(brief.data.title, "Brief");
  assert.ok(restored.edges.some(e => e.from.nodeId === brief.id && e.to.nodeId === recreated.id && e.to.port === "promptIn"));
  assert.equal(restored.edges.filter(e => e.to.nodeId === recreated.id && e.to.port === "imagePromptIn").length, 1);
  assert.equal(requests.length, 2);
  // The freshly recreated setup is selected. Explicitly run it while locked and
  // hold the mocked response so the pending and failed badges are both observable.
  await page.getByTitle("Group selected nodes").click();
  await expanded.getByTitle("Lock group").click();
  await expanded.getByTitle("Collapse group").click();
  await compact.locator("header strong").click();
  await page.locator(".compact-group.selected").waitFor();
  assert.equal(await selectionBar.count(), 0);
  // Recreate Setup pans away from the original nodes. Add a visible, non-running neighbor.
  await page.mouse.click(650, 380, { button: "right" });
  await page.locator(".node-context-menu").getByRole("button", { name: "Text", exact: true }).click();
  await compact.locator("header strong").click({ modifiers: ["Shift"] });
  await selectionBar.waitFor();
  let finishMock;
  const responseGate = new Promise(resolve => { finishMock = resolve; });
  await page.route("**/api/node/generate-image", async route => {
    await responseGate;
    await route.fulfill({ status: 400, json: { error: "Simulated failure" } });
  });
  try {
    await page.getByRole("button", { name: "Run All" }).click();
    await compact.locator(".group-running").waitFor();
    assert.match(await compact.locator(".group-running").getAttribute("title"), /Coast/);
  } finally { finishMock(); }
  await compact.locator(".group-error").waitFor();
  assert.match(await compact.locator(".group-error").getAttribute("title"), /Coast/);
  // A small, zoomed-out text-only group still has a legible visual preview.
  const textOnly = {
    ...graph, viewport: { x: 32, y: 75, scale: 0.45 }, edges: [],
    nodes: [graph.nodes[0], { ...graph.nodes[0], id: "next", x: 460, data: { title: "Notes", text: "Cool light" } }],
    groups: [{ id: "notes", name: "Notes for a foggy coast scene with a very long title", x: 0, y: 0, width: 850,
      height: 320, collapsed: true, nodeIds: ["brief", "next"] }]
  };
  await page.setViewportSize({ width: 390, height: 730 });
  await page.addInitScript(({ key, graph }) => localStorage.setItem(key, sessionStorage.getItem("qa-editor") || JSON.stringify(graph)), { key: nodeDraftStorageKey, graph: textOnly });
  await page.reload();
  await eye.click();
  const small = page.locator(".group-preview");
  await small.waitFor();
  const bounds = await small.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390 && bounds.y >= 0 && bounds.y + bounds.height <= 730);
  assert.equal(await small.locator(".group-map-node").count(), 2);
  assert.equal(await small.locator(".group-map button").count(), 0);
  await small.screenshot({ path: path.join(directory, "group-preview-small.png") });
  await small.getByTitle("Close group preview").click();
  await small.waitFor({ state: "detached" });
  // A working Image Editor thumbnail is a stack, not the top image or an old published result.
  const { document: stack } = importEditorSources(null, [], ["background", "foreground"].map(key =>
    ({ key, url: "/uploads/" + key + ".png", width: 800, height: 450 })));
  const editorGraph = { ...graph, edges: [], nodes: [
    { id: "editor", type: "imageEditor", x: 20, y: 40, data: { title: "Image Editor", imageEditorDocument: stack } }
  ] };
  let renders = 0;
  await page.route("**/api/node/image-layers-save", route => {
    const { document } = route.request().postDataJSON();
    assert.equal(document.layers.length, 2);
    renders++;
    return route.fulfill({ json: { document: { ...document, items: [{ url: "/outputs/composite.png" }] } } });
  });
  await page.setViewportSize({ width: 1400, height: 960 });
  await page.evaluate(graph => sessionStorage.setItem("qa-editor", JSON.stringify(graph)), editorGraph);
  await page.reload();
  const working = card("editor").locator(".image-editor-preview");
  await working.waitFor();
  await page.evaluate(() => { window.showSaveFilePicker = async () => { throw new DOMException("Canceled", "AbortError"); }; });
  await invoke(working, saveAs);
  await menu.waitFor({ state: "detached" });
  assert.equal(renders, 0);
  const composite = page.waitForEvent("download");
  await invoke(working, "Download");
  assert.equal((await composite).suggestedFilename(), "Image Editor.png");
  assert.equal(renders, 1);
  assert.equal(imageReads.at(-1), "/outputs/composite.png");
  assert.ok(!(await draft()).nodes[0].data.resultUrl);
  // A thumbnail alone, with all of its original wiring gone. Only History
  // knows the difference between the submitted prompt and the editable one.
  const recorded = {
    version: 2, type: "imageModel", title: "Portrait", compiled: false, prompt: "@Ada jumps",
    settings: { model: "Nano Banana 3", aspectRatio: "16:9", resolution: "1K" },
    inputs: [
      { port: "promptIn", kind: "text", text: "@Ada jumps", title: "Action" },
      { port: "cameraIn", title: "Lens", values: { shotPreset: "CU", lensPreset: "35mm", typePreset: "None" } },
      { port: "styleIn", title: "Look", values: { stylePreset: "Painterly 3D", gradePreset: "Warm Grade" } },
      { port: "characterIn", title: "Ada", url: "/outputs/ada.png", character: { characterName: "Ada" } },
      { port: "transferIn", title: "Board", url: "/outputs/board.png", images: [{ localUrl: "/uploads/a.png", id: "a" }] }
    ]
  };
  await page.route(/\/api\/history\/image-recipe\?/, route => {
    const query = new URL(route.request().url()).searchParams;
    assert.equal(query.get("url"), "/outputs/previous.png");
    assert.equal(query.get("projectId"), "test");
    return route.fulfill({ json: { generationRecipe: recorded, prompt: "Expanded instructions" } });
  });
  await page.evaluate(graph => sessionStorage.setItem("qa-editor", JSON.stringify(graph)),
    { ...graph, nodes: [{ ...graph.nodes[2], x: 50 }], edges: [] });
  await page.reload();
  await invoke(model.locator(".result-item"), "View Recipe");
  await recipe.getByRole("button", { name: "Recreate Setup" }).click();
  await page.waitForFunction(() => document.querySelectorAll("[data-node-card-id]").length === 7);
  const historyGraph = await draft();
  const dataFor = type => historyGraph.nodes.find(n => n.type === type && n.id !== "model").data;
  assert.equal(dataFor("imageModel").prompt, "");
  assert.equal(dataFor("text").resultText, recorded.prompt);
  assert.equal(dataFor("camera").lensPreset, "35mm");
  assert.equal(dataFor("style").stylePreset, "Painterly 3D");
  assert.equal(dataFor("character").resultUrl, "/outputs/ada.png");
  assert.equal(dataFor("transfer").transferImages[0].localUrl, "/uploads/a.png");
  assert.deepEqual(historyGraph.edges.map(e => e.to.port).sort(), recorded.inputs.map(i => i.port).sort());
  await page.screenshot({ path: path.join(directory, "restored-workflow.png") });
  await page.keyboard.press("ControlOrMeta+z");
  await page.waitForFunction(() => document.querySelectorAll("[data-node-card-id]").length === 1);

  const transferImages = [
    { id: "first", fileName: "First.png", localUrl: "/uploads/first.png" },
    { id: "second", fileName: "Second.png", localUrl: "/outputs/second.png", thumbnailUrl: "/outputs/thumbnails/second.webp" }
  ];
  await page.evaluate(graph => sessionStorage.setItem("qa-editor", JSON.stringify(graph)), { ...graph, edges: [], nodes: [
    { id: "board", type: "transfer", x: 30, y: 60, data: { title: "Mood Board", locked: false, transferImages } },
    { id: "target", type: "transfer", x: 620, y: 60, data: { title: "Other Board", locked: false, transferImages: [] } }
  ] });
  await page.reload();
  const thumbnails = card("board").locator(".style-collage-cell img");
  await thumbnails.nth(1).waitFor();
  const beforeDrag = await draft();
  await thumbnails.nth(1).dragTo(page.locator(".node-canvas"), { targetPosition: { x: 930, y: 470 } });
  await page.locator(".node-type-image").waitFor();
  const copied = await draft();
  assert.equal(copied.nodes.length, 3);
  const imageCopy = copied.nodes.find(n => n.type === "image").data;
  assert.equal(imageCopy.resultUrl, transferImages[1].localUrl);
  assert.equal(imageCopy.fileName, transferImages[1].fileName);
  assert.deepEqual(copied.nodes.find(n => n.id === "board"), beforeDrag.nodes.find(n => n.id === "board"));
  await page.locator(".node-canvas").focus();
  await page.keyboard.press("ControlOrMeta+z");
  await page.locator(".node-type-image").waitFor({ state: "detached" });
  await thumbnails.first().dragTo(thumbnails.nth(1));
  assert.equal(await thumbnails.count(), 2, "Dropping back on the same board must not duplicate a reference");
  await thumbnails.first().dragTo(card("target").locator(".style-collage"));
  await card("target").locator(".style-collage-cell img").waitFor();
  assert.equal((await draft()).nodes.find(n => n.id === "target").data.transferImages[0].localUrl, transferImages[0].localUrl);
  assert.equal(await thumbnails.count(), 2);
  assert.deepEqual(errors, []);
  console.log({ ok: true, directory, mockRequests: requests.length });
} catch (error) {
  console.error({ directory, errors, requests: requests.map(r => r.url), visible: (await page?.locator("body").innerText())?.slice(-380) });
  await page?.screenshot({ path: path.join(directory, "failure.png") });
  throw error;
} finally {
  await browser?.close();
  await server.close();
}
