import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { nodeDraftStorageKey } from "../src/useNodeEditorDraft.js";
import { createServer } from "vite";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-batch-"));
const server = await createServer({ server: { host: "127.0.0.1", port: 0, hmr: false, open: false }, logLevel: "error" });
const graph = { nodes: [
  { id: "coast", type: "plainText", x: 30, y: 60, data: { title: "Beach", text: "A foggy coast" } },
  { id: "forest", type: "plainText", x: 30, y: 420, data: { title: "Forest", text: "A pine forest" } },
  { id: "dawn", type: "image", x: 440, y: 60, data: { title: "Dawn", resultUrl: "/uploads/dawn.png", status: "ready" } },
  { id: "dusk", type: "image", x: 440, y: 510, data: { title: "Dusk", resultUrl: "/uploads/dusk.png", status: "ready" } },
  { id: "model", type: "imageModel", x: 1280, y: 60, data: { title: "Image Model", model: "Nano Banana 3", aspectRatio: "16:9",
    resolution: "1K", batchCount: "4", status: "complete", settingsOpen: true,
    resultUrl: "/outputs/previous.png", resultItems: [{ type: "image", url: "/outputs/previous.png", label: "Approved" }] } },
  { id: "film", type: "videoModel", x: 1760, y: 60, data: { title: "Video Model", model: "Seedance 2.5", aspectRatio: "16:9",
    resolution: "720p", duration: "5 seconds", prompt: "Slow pan", batchCount: "3", status: "ready", settingsOpen: true } },
  { id: "sound", type: "audioModel", x: 840, y: 630, data: { title: "Audio Model", audioMode: "sfx", batchCount: "3", settingsOpen: true } }
], edges: [], groups: [], viewport: { x: 60, y: 100, scale: 0.78 }, projectId: "test", projectName: "QA" };

let browser, page;
const errors = [], requests = [];
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  page = await browser.newPage({ viewport: { width: 1840, height: 1200 } });
  page.setDefaultTimeout(6500);
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ key, graph }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(graph));
  }, { key: nodeDraftStorageKey, graph });
  const asset = route => route.fulfill({ path: path.resolve("public/storyboard/MOOD_BOARD.png"), contentType: "image/png" });
  await page.route(/\/(?:uploads|outputs)\//, asset);
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const request = route.request(), url = new URL(request.url()).pathname;
    if (url === "/api/system/client-diagnostic") console.error(request.postData().slice(0, 1000));
    if (url === "/api/media-thumbnail") return asset(route);
    if (request.method() === "POST" && url.startsWith("/api/node/")) requests.push({ url, data: request.postDataJSON() });
    if (url === "/api/node/generate-image" && requests.length === 10) {
      return route.fulfill({ status: 503, json: { error: "Unconfirmed request" } });
    }
    const responses = {
      "/api/elevenlabs/voices": { voices: [], pricing: {} },
      "/api/health": { ok: true, routes: { systemNewtPresets: true, newtPresets: true, projectCanvases: true, nanoBanana3: true, nanoBanana3Krea: true,
        assistantWorkspace: true, assistantConversation: true } },
      "/api/settings": { apiKeysFound: false, modelPreferences: {}, nodePreferences: {}, generationProvider: "fal" },
      "/api/pricing": { enabled: false, sources: {}, catalog: null }, "/api/pricing/quote": { amountUsd: null },
      "/api/saved-workflows": [], "/api/newt-presets": [], "/api/history": [],
      "/api/node/generate-image": { image: { localUrl: "/outputs/image-" + requests.length + ".png" }, cost: { amountUsd: 0.12 } },
      "/api/node/generate-video": { video: { localUrl: "/outputs/clip-" + requests.length + ".mp4" } },
      "/api/node/generate-audio": { audio: "/outputs/audio-" + requests.length + ".mp3" },
      "/api/node/assistant-chat": { reply: "Use a Camera node.", prompt: "", brief: "", imageAction: "none", imageJobs: [] }
    };
    if (!(url in responses) && request.method() === "POST") errors.push(url);
    return route.fulfill({ json: responses[url] ?? {} });
  });
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port + "/");
  const card = id => page.locator('[data-node-card-id="' + id + '"]');
  const draft = async () => {
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    return page.evaluate(key => JSON.parse(localStorage.getItem(key)), nodeDraftStorageKey);
  };
  for (const id of ["coast", "dawn", "forest", "dusk"]) {
    await card(id).locator(".node-title").click({ modifiers: id === "coast" ? [] : ["Shift"], position: { x: 8, y: 8 } });
  }
  await page.getByTitle("Batch selected nodes").click();
  const batch = page.locator(".batch-body");
  await batch.waitFor();
  const names = () => batch.locator(".batch-name").allTextContents();
  assert.deepEqual(await names(), ["Beach", "Forest", "Dawn", "Dusk"]);
  assert.equal(await batch.locator("details").count(), 0);
  assert.equal(await batch.locator('[data-port-role="output"]').count(), 2);
  const wire = async (out, id, port) => {
    const center = async el => {
      await el.waitFor();
      const rect = await el.boundingBox();
      return [rect.x + rect.width / 2, rect.y + rect.height / 2];
    };
    const start = await center(batch.locator('[data-port-id="' + out + '"]'));
    const end = await center(card(id).locator('[data-port-id="' + port + '"]'));
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(...end, { steps: 14 });
    await page.mouse.up();
  };
  await wire("promptOut", "model", "promptIn");
  await wire("imageOut", "model", "imagePromptIn");
  await wire("imageOut", "film", "startFrameIn");
  await wire("promptOut", "sound", "promptIn");
  assert.equal((await draft()).edges.length, 8);
  await batch.getByTitle("Reorder Forest").dragTo(batch.getByTitle("Beach", { exact: true }));
  assert.deepEqual(await names(), ["Forest", "Beach", "Dawn", "Dusk"]);
  await batch.screenshot({ path: path.join(directory, "batch.png") });
  await draft();
  await page.reload();
  await batch.waitFor();
  assert.deepEqual(await names(), ["Forest", "Beach", "Dawn", "Dusk"]);
  const run = async (id, count) => {
    const button = card(id).locator(".run-node-button").filter({ hasText: /^Run / }).first();
    await button.waitFor();
    assert.ok((await button.innerText()).includes("(" + count + ")"));
    await button.click();
    await button.waitFor();
    const data = (await draft()).nodes.find(n => n.id === id).data;
    assert.equal(data.status, "complete", data.error);
    return data;
  };
  const image = await run("model", 2);
  assert.equal(image.batchCount, "4");
  assert.equal(image.resultItems.length, 3);
  assert.deepEqual(requests.map(r => r.data.imagePromptUrls), [["/uploads/dawn.png"], ["/uploads/dusk.png"]]);
  assert.match(requests[0].data.prompt, /A pine forest/);
  assert.doesNotMatch(requests[0].data.prompt, /A foggy coast/);
  assert.match(requests[1].data.prompt, /A foggy coast/);
  await run("film", 2);
  assert.deepEqual(requests.slice(2).map(r => r.data.startFrameUrls), [["/uploads/dawn.png"], ["/uploads/dusk.png"]]);
  await run("sound", 2);
  assert.deepEqual(requests.slice(4).map(r => r.data.prompt), ["A pine forest", "A foggy coast"]);
  await batch.getByTitle("Remove Forest from Batch").click();
  assert.deepEqual(await names(), ["Beach", "Dawn", "Dusk"]);
  assert.equal(await card("forest").count(), 1);
  await run("model", 2);
  assert.equal(requests.length, 8);
  for (const request of requests.slice(6)) assert.match(request.data.prompt, /A foggy coast/);
  await batch.locator('[data-port-role="input"]').last().click();
  await card("model").getByText(/Reconnect or remove/).waitFor();
  assert.equal(await card("model").locator(".run-node-button").first().isDisabled(), true);
  await page.keyboard.press("ControlOrMeta+z");
  await batch.getByTitle("Dusk", { exact: true }).waitFor();
  await page.keyboard.press("ControlOrMeta+z");
  await batch.getByTitle("Forest", { exact: true }).waitFor();
  assert.deepEqual(await names(), ["Forest", "Beach", "Dawn", "Dusk"]);
  assert.equal((await draft()).edges.length, 8);
  const imageModel = card("model");
  const previous = (await draft()).nodes.find(n => n.id === "model").data.resultItems;
  await imageModel.locator(".run-node-button").first().click();
  await imageModel.getByText(/Batch stopped at row 2/).first().waitFor();
  const interrupted = (await draft()).nodes.find(n => n.id === "model").data;
  assert.equal(interrupted.status, "error");
  assert.deepEqual(interrupted.resultItems.map(item => item.url), [...previous.map(item => item.url), "/outputs/image-9.png"]);
  assert.equal(requests.length, 10);

  // A two-row selection beside compact groups with wide, overlapping expanded footprints.
  const textCard = (id, x, y) => ({ id, type: "plainText", x, y,
    data: { title: id, text: "Example", textNodeWidth: 451, textNodeHeight: 380 } });
  const inputs = Array.from({ length: 5 }, (_, i) => textCard("input" + i, (i % 3) * 476, Math.floor(i / 3) * 420));
  const groups = [112, 280, 448].map((y, i) => ({
    id: "compact" + i, name: "Group " + i, x: 1596, y, width: 6400, height: 1400, collapsed: true, nodeIds: ["hidden" + i]
  }));
  const crowded = { ...graph, edges: [], groups, viewport: { x: 300, y: 250, scale: 0.16 },
    nodes: [...inputs, ...groups.map((g, i) => textCard(g.nodeIds[0], 1610, 610 + 400 * i))] };
  await page.addInitScript(({ key, graph }) => localStorage.setItem(key, JSON.stringify(graph)), { key: nodeDraftStorageKey, graph: crowded });
  await page.reload();
  await card(inputs[0].id).waitFor();
  const before = await draft();
  for (const input of inputs) {
    await card(input.id).locator(".node-title").click({ modifiers: input === inputs[0] ? [] : ["Shift"], position: { x: 1, y: 2 } });
  }
  await page.getByTitle("Batch selected nodes").click();
  await batch.waitFor();
  const created = await draft();
  const placed = created.nodes.find(n => n.type === "batch");
  const last = await page.locator(".compact-group").last().boundingBox();
  const result = await page.locator(".node-card.batch").boundingBox();
  const topRight = await card("input2").boundingBox();
  const gap = (result.x - topRight.x - topRight.width) / before.viewport.scale;
  assert.ok(Math.abs(gap - 100) < 1, "Batch stays next to the selected Text cards, gap: " + gap);
  assert.ok(result.y >= last.y + last.height && placed.y < 700, "Batch fits just below the visible compact cards");
  assert.deepEqual(created.viewport, before.viewport);
  assert.equal(created.edges.filter(edge => edge.to.nodeId === placed.id).length, 5);
  assert.deepEqual(created.nodes.filter(n => n !== placed), before.nodes);
  assert.deepEqual(created.groups, before.groups);
  await page.keyboard.press("ControlOrMeta+z");
  await batch.waitFor({ state: "detached" });
  assert.deepEqual((await draft()).nodes, before.nodes);
  assert.equal(requests.length, 10);
  console.log("Batch placement", { gap, x: placed.x, y: placed.y });
  assert.deepEqual(errors, []);
  console.log({ ok: true, directory, requests: requests.length });
} catch (error) {
  console.error({ directory, errors, requests: requests.map(r => r.url), body: (await page?.locator("body").innerText())?.slice(-900) });
  await page?.screenshot({ path: path.join(directory, "failed.png") });
  throw error;
} finally {
  await browser?.close();
  await server.close();
}
