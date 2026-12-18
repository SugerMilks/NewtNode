import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { nodeDraftStorageKey } from "../src/useNodeEditorDraft.js";
import { historyImageRecipe } from "../src/generationRecipes.js";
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

let browser, page, holdImages;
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
        assistantWorkspace: true, assistantConversation: true, seedream55: true } },
      "/api/settings": { apiKeysFound: false, modelPreferences: {}, nodePreferences: {}, generationProvider: "fal" },
      "/api/pricing": { enabled: false, sources: {}, catalog: null }, "/api/pricing/quote": { amountUsd: null },
      "/api/saved-workflows": [], "/api/newt-presets": [], "/api/history": [],
      "/api/node/generate-image": { image: { localUrl: "/outputs/image-" + requests.length + ".png" }, cost: { amountUsd: 0.12 } },
      "/api/node/generate-video": { video: { localUrl: "/outputs/clip-" + requests.length + ".mp4" } },
      "/api/node/generate-audio": { audio: "/outputs/audio-" + requests.length + ".mp3" },
      "/api/node/assistant-chat": { reply: "Use a Camera node.", prompt: "", brief: "", imageAction: "none", imageJobs: [] }
    };
    if (!(url in responses) && request.method() === "POST") errors.push(url);
    if (url === "/api/node/generate-image" && holdImages) await holdImages;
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
  const runAll = batch.getByRole("button", { name: "Run All", exact: true });
  assert.ok(await runAll.isDisabled(), "Static inputs cannot trigger a run");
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
  for (const [i, text] of ["A pine forest", "A foggy coast"].entries()) {
    const saved = historyImageRecipe(requests[i].data);
    assert.ok(saved, "resolved Batch request should store an editable History recipe");
    assert.equal(saved.prompt, text);
    assert.deepEqual(saved.inputs.map(input => input.port), ["promptIn", "imagePromptIn"]);
    assert.deepEqual(image.resultItems[i + 1].generationRecipe.inputs, saved.inputs);
  }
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

  // Three models, each with two versions, feed a single Preview strip.
  const models = ["Nano Banana Pro", "Seedream 5.5", "Nano Banana 3"].map((model, i) => {
    const resultItems = [1, 2].map(version => ({ type: "image", url: `/outputs/m${i}-v${version}.png`, model }));
    return { id: "m" + i, type: "imageModel", x: 30 + 470 * i, y: 60, data: {
      title: "Model " + i, model, prompt: "Coastal view " + i, batchCount: i === 1 ? "2" : "1", status: "complete",
      resultItems, selectedResultIndex: 1, resultUrl: resultItems[1].url
    } };
  });
  const previewGraph = { ...graph, viewport: { x: 40, y: 90, scale: 0.73 }, nodes: [
    ...models,
    { id: "brief", type: "plainText", x: -500, y: 20, data: { title: "Location", text: "Coastal view 1" } },
    { id: "framing", type: "camera", x: -500, y: 420, data: { title: "Framing", shotPreset: "CU", lensPreset: "35mm", typePreset: "None" } },
    { id: "look", type: "style", x: -500, y: 820, data: { title: "Look", stylePreset: "Photography Film", gradePreset: "None" } },
    { id: "board", type: "transfer", x: -500, y: 1220, data: { title: "Style Reference", resultUrl: "/outputs/board.png",
      locked: true, activated: true, transferImages: [{ id: "a", localUrl: "/uploads/a.png" }] } },
    { id: "sequence", type: "batch", x: 1440, y: 180, data: { title: "Batch",
      batchSlots: models.map((_, i) => ({ id: "batchIn" + i, kind: "image" })) } },
    { id: "monitor", type: "preview", x: 1880, y: 60, data: { title: "Preview" } }
  ], edges: models.map((model, i) => ({ id: "wire" + i, from: { nodeId: model.id, port: "imageOut" },
    to: { nodeId: "sequence", port: "batchIn" + i }, color: "#238bff" })) };
  for (const [id, kind] of [["brief", "prompt"], ["framing", "camera"], ["look", "style"], ["board", "transfer"]]) {
    previewGraph.edges.push({ id: "link-" + id, from: { nodeId: id, port: kind + "Out" }, to: { nodeId: "m1", port: kind + "In" }, color: "#238bff" });
  }
  await page.addInitScript(({ key, graph }) => {
    if (sessionStorage.getItem("previewFixture")) return;
    sessionStorage.setItem("previewFixture", "loaded");
    localStorage.setItem(key, JSON.stringify(graph));
  }, { key: nodeDraftStorageKey, graph: previewGraph });
  await page.reload();
  const monitor = card("monitor");
  await wire("imageOut", "monitor", "sourceIn");
  const strip = monitor.locator(".preview-thumb-strip button");
  const urls = () => strip.evaluateAll(buttons => buttons.map(b => b.dataset.resultUrl));
  const expected = models.flatMap(m => m.data.resultItems.map(i => i.url));
  await strip.nth(5).waitFor();
  assert.deepEqual(await urls(), expected);
  await strip.nth(4).click();
  const stage = monitor.locator(".preview-stage");
  assert.equal(await stage.getAttribute("data-result-source"), "m2");
  assert.equal(await stage.locator("img").getAttribute("src"), expected[4]);
  const afterPick = await draft();
  assert.equal(afterPick.nodes.find(n => n.id === "m2").data.resultUrl, expected[5]);
  assert.ok(!afterPick.nodes.find(n => n.id === "sequence").data.resultUrl);
  await page.reload();
  await strip.nth(5).waitFor();
  assert.equal(await stage.getAttribute("data-result-url"), expected[4]);
  await batch.getByTitle("Reorder Model 2").dragTo(batch.getByTitle("Model 0", { exact: true }));
  const reordered = [...expected.slice(4), ...expected.slice(0, 4)];
  assert.deepEqual(await urls(), reordered);
  assert.equal(await stage.getAttribute("data-result-url"), expected[4]);
  await monitor.getByRole("tab", { name: "Compare" }).click();
  assert.equal(await monitor.getByLabel("Left image", { exact: true }).locator("option").count(), 6);
  await monitor.getByRole("tab", { name: "Layout" }).click();
  assert.deepEqual((await draft()).nodes.find(n => n.id === "monitor").data.previewLayoutItems.map(i => i.url), reordered);
  await monitor.getByRole("tab", { name: "Preview", exact: true }).click();
  assert.equal(requests.length, 10, "Preview must not generate");
  await card("m2").getByRole("button", { name: "Run Image", exact: true }).click();
  await strip.nth(6).waitFor();
  assert.equal(await stage.getAttribute("data-result-url"), "/outputs/image-11.png");
  await stage.locator("img").evaluate(image => image.decode());
  await card("m2").locator(".result-item img").first().evaluate(image => image.decode());
  await page.screenshot({ path: path.join(directory, "batch-preview.png") });

  await batch.screenshot({ path: path.join(directory, "batch-ready.png") });
  let release;
  holdImages = new Promise(resolve => { release = resolve; });
  await runAll.dblclick();
  const running = batch.getByRole("button", { name: "Running...", exact: true });
  await running.waitFor();
  assert.ok(await running.isDisabled());
  release();
  await strip.nth(10).waitFor();
  await runAll.waitFor();
  assert.ok(await runAll.isEnabled());
  assert.equal(requests.length, 15);
  assert.deepEqual(requests.slice(11).map(r => r.data.prompt.match(/Coastal view \d/)[0]).sort(),
    ["Coastal view 0", "Coastal view 1", "Coastal view 1", "Coastal view 2"]);
  assert.equal((await urls()).length, 11);
  const recipeRequest = requests.slice(11).find(r => r.data.nodeId === "m1").data;
  const inline = historyImageRecipe(requests.slice(11).find(r => r.data.nodeId === "m2").data);
  assert.equal(inline.inputs[0].kind, "plainText");
  assert.equal(inline.inputs[0].text, "Coastal view 2");
  const stored = historyImageRecipe(recipeRequest);
  assert.ok(stored, "Run All should retain an editable History recipe");
  assert.deepEqual(stored.inputs.map(i => i.port), ["promptIn", "cameraIn", "styleIn", "transferIn"]);
  const beforeRecreate = await draft();
  await page.reload();
  await strip.nth(10).waitFor();
  await strip.nth(10).click();
  await stage.click({ button: "right" });
  await page.getByRole("group", { name: "Node actions" }).getByRole("button", { name: "View Recipe" }).click();
  const dialog = page.getByRole("dialog", { name: "Generation Recipe" });
  await dialog.getByRole("button", { name: "Recreate Setup" }).click();
  await dialog.waitFor({ state: "detached" });
  const graphAfter = await draft();
  const added = graphAfter.nodes.filter(node => !beforeRecreate.nodes.some(n => n.id === node.id));
  assert.deepEqual(added.map(n => n.type).sort(), ["camera", "imageModel", "plainText", "style", "transfer"]);
  const generated = added.find(n => n.type === "imageModel");
  assert.equal(generated.data.prompt, "");
  assert.equal(generated.data.batchCount, "1");
  assert.equal(added.find(n => n.type === "plainText").data.text, "Coastal view 1");
  assert.equal(added.find(n => n.type === "camera").data.lensPreset, "35mm");
  assert.equal(added.find(n => n.type === "transfer").data.resultUrl, "/outputs/board.png");
  assert.equal(graphAfter.edges.filter(edge => edge.to.nodeId === generated.id).length, 4);
  assert.equal(requests.length, 15, "Recreate Setup must not run the batch");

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
  assert.equal(requests.length, 15);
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
