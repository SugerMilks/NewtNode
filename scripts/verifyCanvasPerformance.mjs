import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";
import { createServer } from "vite";
import { nodeDraftStorageKey } from "../src/useNodeEditorDraft.js";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const server = await createServer({ server: { host: "127.0.0.1", port: 0, hmr: false, open: false }, logLevel: "error" });
const nodes = [], edges = [];
const layoutUrl = "/uploads/zoom-layout.png";
for (let i = 0; i < 20; i++) {
  const x = 40 + (i % 4) * 1350, y = 40 + Math.floor(i / 4) * 1080;
  const url = "/uploads/plate-" + i + ".png";
  nodes.push(
    { id: "text" + i, type: "plainText", x, y, data: { title: "Brief " + i, text: "Study " + i } },
    { id: "image" + i, type: "image", x, y: y + 400, data: { title: "Plate " + i, resultUrl: url } },
    { id: "model" + i, type: "imageModel", x: x + 500, y, data: { title: "Image Model", model: "Nano Banana 3",
      resolution: "1K", aspectRatio: "16:9", batchCount: "1", settingsOpen: true, status: "complete", resultUrl: url } },
    { id: "preview" + i, type: "preview", x: x + 950, y, data: { title: "Preview", previewTab: "preview",
      ...(i === 0 && { previewTab: "layout", previewScale: 1.5, previewLayoutHiddenUrls: [url],
        previewLayoutItems: [{ id: "zoom-frame", url: layoutUrl, width: 1600, height: 900 }] }),
      ...(i === 1 && { previewTab: "compare", previewLayoutItems: [{ id: "other", url: "/uploads/other.png" }] })
    } }
  );
  for (const [from, output, to, input] of [["text", "promptOut", "model", "promptIn"], ["image", "imageOut", "model", "imagePromptIn"], ["model", "imageOut", "preview", "sourceIn"]]) {
    edges.push({ id: from + i, from: { nodeId: from + i, port: output }, to: { nodeId: to + i, port: input }, color: from === "text" ? "#f0c83b" : "#3d85ff" });
  }
}
const graph = { nodes, edges, groups: [], viewport: { x: 75, y: 80, scale: 0.7 }, projectId: "performance-test", projectName: "Canvas test" };
const errors = [];
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1050 } });
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ key, graph }) => {
    localStorage.setItem(key, JSON.stringify(graph));
    const rect = Element.prototype.getBoundingClientRect;
    window.portReads = 0;
    Element.prototype.getBoundingClientRect = function () {
      if (this.hasAttribute("data-port-key")) window.portReads++;
      return rect.call(this);
    };
  }, { key: nodeDraftStorageKey, graph });
  const asset = route => route.fulfill({ path: path.resolve("public/storyboard/MOOD_BOARD.png"), contentType: "image/png" });
  await page.route(/\/(?:uploads|outputs)\//, asset);
  const original = await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#3270cc" } }).png().toBuffer();
  const thumbnail = await sharp(original).resize(640).png().toBuffer();
  let releaseOriginal;
  const delayed = new Promise(resolve => { releaseOriginal = resolve; });
  await page.route("**" + layoutUrl, async route => {
    await delayed;
    await route.fulfill({ contentType: "image/png", body: original });
  });
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const { pathname: url, searchParams } = new URL(route.request().url());
    if (url === "/api/media-thumbnail" && searchParams.get("url") === layoutUrl) {
      return route.fulfill({ contentType: "image/png", body: thumbnail });
    }
    if (url === "/api/media-thumbnail") return asset(route);
    if (url.startsWith("/api/node/")) errors.push(url);
    const responses = {
      "/api/health": { ok: true, routes: { systemNewtPresets: true, newtPresets: true, projectCanvases: true, nanoBanana3: true, nanoBanana3Krea: true } },
      "/api/settings": { apiKeysFound: false, modelPreferences: {}, nodePreferences: {}, generationProvider: "fal" },
      "/api/pricing": { enabled: false, sources: {}, catalog: null }, "/api/pricing/quote": { amountUsd: null },
      "/api/saved-workflows": [], "/api/newt-presets": [], "/api/history": []
    };
    return route.fulfill({ json: responses[url] ?? {} });
  });
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port + "/");
  const card = id => page.locator('[data-node-card-id="' + id + '"]');
  const canvas = page.locator(".node-canvas");
  await card("text0").waitFor();
  await page.waitForLoadState("networkidle");
  const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await frames();
  const client = await page.context().newCDPSession(page);
  await client.send("Performance.enable");
  const metrics = async () => {
    const { metrics } = await client.send("Performance.getMetrics");
    return Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
  };
  const measure = async (name, action) => {
    await frames();
    await page.evaluate(() => { window.portReads = 0; });
    if (process.env.PROFILE_CANVAS) {
      await client.send("Profiler.enable");
      await client.send("Profiler.start");
    }
    const before = await metrics();
    await action();
    await frames();
    const after = await metrics();
    const ms = key => Math.round((after[key] - before[key]) * 1000);
    console.log(name, { elapsedMs: ms("Timestamp"), scriptMs: ms("ScriptDuration"), styleMs: ms("RecalcStyleDuration"),
      layoutMs: ms("LayoutDuration"), portReads: await page.evaluate(() => window.portReads) });
    if (process.env.PROFILE_CANVAS) {
      const { profile } = await client.send("Profiler.stop");
      const samples = new Map();
      const parent = new Map();
      for (const entry of profile.nodes) for (const child of entry.children || []) parent.set(child, entry);
      for (const { id, callFrame, hitCount } of profile.nodes) {
        let caller = parent.get(id);
        while (caller && !caller.callFrame.url.includes("/src/")) caller = parent.get(caller.id);
        const where = caller?.callFrame;
        const label = where ? where.functionName + ":" + where.lineNumber : callFrame.functionName;
        samples.set(label, (samples.get(label) || 0) + hitCount);
      }
      console.log([...samples].sort((a, b) => b[1] - a[1]).slice(0, 16));
    }
  };
  const start = await card("text0").boundingBox();
  const line = page.locator(".edge-visible").first();
  const verifyWire = async () => {
    await frames();
    const gaps = await line.evaluate(path => {
      const matrix = path.getScreenCTM();
      return ["text0:promptOut", "model0:promptIn"].map((key, i) => {
        const port = document.querySelector('[data-port-key="' + key + '"]').getBoundingClientRect();
        const point = path.getPointAtLength(i * path.getTotalLength()).matrixTransform(matrix);
        return Math.hypot(port.left + port.width / 2 - point.x, port.top + port.height / 2 - point.y);
      });
    });
    assert.ok(gaps.every(gap => gap < 1), "Wire offset in px: " + gaps.join(", "));
  };
  const firstPath = await line.getAttribute("d");
  const drag = async (dx, dy) => {
    const rect = await card("text0").boundingBox();
    const x = rect.x + 10, y = rect.y + 10;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 24 });
    await frames();
    const moved = await card("text0").boundingBox();
    assert.ok(Math.abs(moved.x - rect.x - dx) < 1 && Math.abs(moved.y - rect.y - dy) < 1);
    const live = await line.getAttribute("d");
    await page.mouse.up();
    await frames();
    assert.equal(await line.getAttribute("d"), live);
  };
  await measure("drag", () => drag(84, 56));
  await verifyWire();
  assert.notEqual(await line.getAttribute("d"), firstPath);
  await measure("drag back", () => drag(-84, -56));
  await page.keyboard.press("ControlOrMeta+z");
  await frames();
  assert.ok(Math.abs((await card("text0").boundingBox()).x - start.x - 84) < 1);
  const area = await canvas.boundingBox();
  const verifyGrid = async () => {
    const result = await canvas.evaluate(el => {
      const scene = new DOMMatrix(getComputedStyle(el.querySelector(".node-scene")).transform);
      const grid = el.querySelector(".node-canvas-grid");
      const style = getComputedStyle(grid);
      const offset = new DOMMatrix(style.transform);
      const cell = parseFloat(style.backgroundSize);
      const phase = n => Math.abs(n - Math.round(n));
      return style.pointerEvents === "none" && Math.abs(cell - 28 * scene.a) < .001 &&
        phase((scene.e - offset.e) / cell) < .001 && phase((scene.f - offset.f) / cell) < .001 &&
        offset.e <= 0 && offset.f <= 0 && offset.e >= -cell - .001 && offset.f >= -cell - .001;
    });
    assert.ok(result, "The translated grid follows scene coordinates at the current zoom");
  };
  await verifyGrid();
  await measure("pan", async () => {
    await page.mouse.move(area.x + 45, area.y + 60);
    await page.mouse.down();
    await page.mouse.move(area.x + 120, area.y + 90, { steps: 24 });
    await page.mouse.up();
  });
  assert.ok(Math.abs((await card("text0").boundingBox()).x - start.x - 84 - 75) < 1);
  await verifyWire();
  await verifyGrid();
  await measure("wheel pan", async () => {
    for (const direction of [1, -1]) {
      await canvas.dispatchEvent("wheel", { deltaX: 327 * direction, deltaY: 240 * direction });
      await frames();
      await verifyGrid();
    }
    await page.waitForFunction(() => !document.querySelector(".node-canvas").classList.contains("is-navigating"));
  });
  assert.equal(await page.evaluate(() => window.portReads), 0, "Panning alone never remeasures ports");
  assert.ok(Math.abs((await card("text0").boundingBox()).x - start.x - 84 - 75) < 1);
  await measure("type", async () => {
    const prompt = card("text0").locator("textarea").first();
    await prompt.click();
    await prompt.pressSequentially(" new idea");
  });
  assert.match(await card("model0").locator("textarea").first().inputValue(), /new idea/);
  assert.equal(await card("model1").locator("textarea").first().inputValue(), "Study 1");
  await verifyWire();
  await canvas.dispatchEvent("wheel", { deltaY: -40, ctrlKey: true, clientX: area.x + 45, clientY: area.y + 60 });
  await page.waitForFunction(() => !document.querySelector(".node-canvas").classList.contains("is-navigating"));
  assert.ok((await card("text0").boundingBox()).width > start.width);
  await verifyGrid();
  await verifyWire();
  for (let i = 0; i < 2; i++) {
    await card("model0").locator(".model-settings-drawer > summary").click();
    await verifyWire();
  }
  const image = card("preview0").locator(".preview-layout-item img");
  const frame = await image.elementHandle();
  const bounds = await image.boundingBox();
  const zoom = async deltaY => {
    await canvas.dispatchEvent("wheel", { deltaY, ctrlKey: true, clientX: bounds.x + 25, clientY: bounds.y + 25 });
    await page.waitForFunction(() => !document.querySelector(".node-canvas").classList.contains("is-navigating"));
    assert.ok(Math.abs((await card("preview1").locator(".comparison-handle").boundingBox()).width - 28) < 1);
    assert.equal(await page.locator(".node-scene").evaluate(el => el.style.getPropertyValue("--comparison-scale")), "");
  };
  const checkResolution = async width => {
    await page.waitForFunction(({ frame, width }) => frame.isConnected && frame.naturalWidth === width &&
      getComputedStyle(frame).visibility === "visible", { frame, width });
    assert.equal(await image.getAttribute("data-full-resolution-url"), layoutUrl);
  };
  await checkResolution(640);
  await page.evaluate(() => { window.portReads = 0; });
  const requested = page.waitForRequest("**" + layoutUrl);
  await zoom(-110);
  await requested;
  await checkResolution(640); // No blank while the full-resolution request is blocked.
  await zoom(110);
  const finished = page.waitForEvent("requestfinished", request => request.url().endsWith(layoutUrl));
  releaseOriginal();
  await finished;
  await frames();
  assert.equal(await frame.evaluate(img => img.naturalWidth), 640, "A late original cannot overwrite a newer zoom-out");
  await zoom(-110);
  await checkResolution(1600);
  await zoom(110);
  await checkResolution(640);
  await frames();
  assert.equal(await page.evaluate(() => window.portReads), 0, "Changing preview resolution never remeasures ports");
  await verifyGrid();
  await verifyWire();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
