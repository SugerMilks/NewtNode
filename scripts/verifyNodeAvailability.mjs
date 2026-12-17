import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "vite";
import { nodeDraftStorageKey } from "../src/useNodeEditorDraft.js";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-availability-"));
const server = await createServer({ server: { host: "127.0.0.1", port: 0, hmr: false, open: false }, logLevel: "error" });
const graph = { nodes: [
  { id: "source", type: "image", x: 30, y: 60, data: { title: "Coast", resultUrl: "/uploads/rocks.png", status: "ready" } },
  { id: "other", type: "image", x: 30, y: 600, data: { title: "Coast2", resultUrl: "/uploads/other.png", status: "ready" } },
  { id: "model", type: "imageModel", x: 500, y: 60, data: { title: "Model", model: "Nano Banana 3", prompt: "Morning", settingsOpen: true } },
  { id: "director", type: "skillDirector", x: 1060, y: 60, data: { title: "Director", sceneName: "Shore", sceneOverview: "At @Coast" } }
], edges: [
  { id: "a", from: { nodeId: "source", port: "imageOut" }, to: { nodeId: "model", port: "imagePromptIn" }, color: "#238bff" },
  { id: "b", from: { nodeId: "source", port: "imageOut" }, to: { nodeId: "director", port: "locationIn" }, color: "#238bff" },
  { id: "c", from: { nodeId: "other", port: "imageOut" }, to: { nodeId: "director", port: "locationIn" }, color: "#238bff" }
], groups: [], viewport: { x: 24, y: 80, scale: 0.77 }, projectId: "test", projectName: "QA" };
let browser, page;
const errors = [], requests = [];
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  page = await browser.newPage({ viewport: { width: 1760, height: 1120 } });
  page.setDefaultTimeout(6000);
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ key, graph }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(graph));
  }, { key: nodeDraftStorageKey, graph });
  const asset = route => route.fulfill({ path: path.resolve("public/storyboard/MOOD_BOARD.png"), contentType: "image/png" });
  await page.route(/\/(?:uploads|outputs)\//, asset);
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const request = route.request(), url = new URL(request.url()).pathname;
    if (url === "/api/media-thumbnail") return asset(route);
    if (url.startsWith("/api/node/")) requests.push(request.postDataJSON());
    const responses = {
      "/api/health": { ok: true, routes: { systemNewtPresets: true, newtPresets: true, projectCanvases: true,
        nanoBanana3: true, nanoBanana3Krea: true, assistantWorkspace: true, assistantConversation: true, imageLayers: true } },
      "/api/settings": { apiKeysFound: false, modelPreferences: {}, nodePreferences: {}, generationProvider: "fal" },
      "/api/pricing": { enabled: false, sources: {}, catalog: null }, "/api/pricing/quote": { amountUsd: null },
      "/api/saved-workflows": [], "/api/newt-presets": [], "/api/history": [],
      "/api/node/generate-image": { image: { localUrl: "/outputs/new.png" } }
    };
    return route.fulfill({ json: responses[url] ?? {} });
  });
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port + "/");
  const card = id => page.locator('[data-node-card-id="' + id + '"]');
  const source = card("source"), director = card("director");
  const other = card("other");
  const overview = director.getByLabel("Director scene overview");
  const invoke = async (node, label) => {
    await node.locator(".node-title").click({ button: "right", position: { x: 8, y: 8 } });
    await page.getByRole("group", { name: "Node actions" }).getByRole("button", { name: label }).click();
  };
  const shot = name => page.screenshot({ path: path.join(directory, name + ".png") });
  await other.getByText("Unused", { exact: true }).waitFor();
  assert.equal(await director.getByText("Scene Inputs").count(), 0);
  assert.equal(await director.locator(".skill-director-reference-row.unused").innerText(), "@Coast2");
  assert.equal(await other.locator(".node-controls").evaluate(el => el.inert), false);
  assert.equal(await page.locator(".edge-path.inactive").count(), 1);
  await director.getByLabel("Add Director scene").click();
  assert.equal(await page.locator(".edge-path.inactive").count(), 0);
  await overview.fill("At @Coast2");
  assert.equal(await page.locator(".edge-path.inactive").count(), 1);
  assert.equal(await page.locator("[data-scene-unused]").count(), 0, "Coast is still used by the Image Model");
  assert.equal(await director.locator(".skill-director-reference-row.unused").innerText(), "@Coast");
  await invoke(source, "Disable Node");
  await source.getByText("Disabled", { exact: true }).waitFor();
  assert.equal(await page.locator(".edge-path.inactive").count(), 2);
  await shot("disabled");
  await page.keyboard.press("ControlOrMeta+z");
  await source.locator(".node-state-disabled").waitFor({ state: "detached" });
  assert.equal(await page.locator(".edge-path.inactive").count(), 1);
  await invoke(source, "Disable Node");
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.reload();
  await source.locator(".node-state-disabled").waitFor();
  assert.equal(await page.locator(".edge-path.inactive").count(), 2);
  await invoke(source, "Enable Node");
  assert.equal(await page.locator(".edge-path.inactive").count(), 1);
  await director.locator(".skill-director-scene-tab").first().click();
  await other.getByText("Unused", { exact: true }).waitFor();
  await shot("scene");
  await overview.fill("@Coast and @Coast2");
  assert.equal(await page.locator(".edge-path.inactive").count(), 0);
  assert.equal(await page.locator(".edge-path").count(), 3);
  assert.deepEqual(requests, []);
  const runImage = async () => {
    const result = page.waitForResponse("**/api/node/generate-image");
    await card("model").getByRole("button", { name: "Run Image" }).click();
    await result;
    return requests.at(-1).imagePromptUrls || [];
  };
  await invoke(source, "Disable Node");
  assert.deepEqual(await runImage(), []);
  await invoke(source, "Enable Node");
  assert.deepEqual(await runImage(), ["/uploads/rocks.png"]);
  assert.deepEqual(errors, []);
  console.log("Automatic scene usage, disabled nodes, undo, persistence and intact connections passed:", directory);
} catch (error) {
  console.error(directory, errors);
  await page?.screenshot({ path: path.join(directory, "failure.png") });
  throw error;
} finally {
  await browser?.close();
  await server.close();
}
