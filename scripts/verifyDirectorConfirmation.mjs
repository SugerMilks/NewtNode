import assert from "node:assert/strict";
import { nodeDraftStorageKey } from "../src/useNodeEditorDraft.js";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const errors = [], requests = [], removals = [];
const locks = { style: true, motion: true, scene: true, shotList: true };
const director = { id: "director", type: "skillDirector", x: 40, y: 50, data: {
  title: "Director", sceneOverview: "A window.", styleDirection: "Pastel", motionDirection: "Dolly",
  shotList: "CUT 1: A window.", skillVideoModel: "Seedance 2.5", skillApproach: "cinematic",
  skillShotCount: "1", skillDurationSeconds: "5", skillResolution: "720p",
  skillDirectorLocks: locks, skillDirectorCollapsed: locks, skillDirectorBuilt: true, resultText: "A window.",
  skillDirectorRevisionOpen: true, skillDirectorRevisionNotes: "Move closer."
} };

async function fixture(nodes, edges = []) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1100 } });
  page.setDefaultTimeout(6000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", dialog => { errors.push(dialog.message()); return dialog.dismiss(); });
  const draft = { nodes, edges, groups: [], viewport: { x: 0, y: 0, scale: 0.6 }, projectId: "qa", projectName: "QA" };
  await page.addInitScript(({ key, draft }) => localStorage.setItem(key, JSON.stringify(draft)), { key: nodeDraftStorageKey, draft });
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/node/run-skill-director") {
      requests.push(route.request().postDataJSON());
      return route.fulfill({ status: 400, json: { error: "Simulated failure for Retry" } });
    }
    if (path.startsWith("/api/saved-workflows/") && route.request().method() === "DELETE") {
      removals.push(path);
      return route.fulfill({ json: [] });
    }
    const responses = {
      "/api/health": { ok: true, routes: { projectCanvases: true } },
      "/api/settings": { modelPreferences: {}, nodePreferences: {}, generationProvider: "fal" },
      "/api/history": [], "/api/newt-presets": [],
      "/api/saved-workflows": [{ id: "for-jeff", name: "ForJeff", fileName: "ForJeff.json" }]
    };
    return route.fulfill({ json: responses[path] ?? {} });
  });
  await page.route(/\/outputs\//, route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>' }));
  await page.goto(process.env.CANVAS_QA_URL || "http://127.0.0.1:5176/");
  return page;
}

try {
  const page = await fixture([director]);
  const button = name => page.getByRole("button", { name, exact: true });
  const remove = page.getByRole("alertdialog", { name: "Remove workflow?" });
  await page.getByTitle("Show node palette").click();
  async function askToRemove() {
    const item = page.getByRole("menuitem", { name: "Remove ForJeff from recent projects" });
    if (!await item.isVisible()) await button("Recent Projects").click();
    await item.click();
    await remove.waitFor();
    assert.equal(await page.locator(":focus").innerText(), "Cancel");
  }
  await askToRemove();
  assert.match(await remove.innerText(), /ForJeff.*JSON file will stay on disk/);
  if (process.env.WORKFLOW_PREVIEW) await remove.screenshot({ path: process.env.WORKFLOW_PREVIEW });
  await page.keyboard.press("Enter");
  await remove.waitFor({ state: "hidden" });
  await askToRemove();
  await page.keyboard.press("Escape");
  await remove.waitFor({ state: "hidden" });
  await askToRemove();
  await page.mouse.click(8, 8);
  await remove.waitFor({ state: "hidden" });
  assert.deepEqual(removals, []);
  await askToRemove();
  const removed = page.waitForResponse(res => res.url().endsWith("/api/saved-workflows/ForJeff.json"));
  await button("Remove").click();
  await removed;
  assert.deepEqual(removals, ["/api/saved-workflows/ForJeff.json"]);
  await button("Hide node palette").click();
  const dialog = page.getByRole("alertdialog", { name: "Revise locked sections?" });
  await button("Apply Notes").click();
  await dialog.waitFor();
  assert.deepEqual(await dialog.locator("li").allTextContents(), ["Style", "Camera", "Scene Overview", "Shot List"]);
  assert.equal(await page.locator(":focus").innerText(), "Cancel");
  if (process.env.DIALOG_PREVIEW) await dialog.screenshot({ path: process.env.DIALOG_PREVIEW });
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await page.locator(":focus").innerText(), "Apply Notes");
  await button("Apply Notes").click();
  await button("Cancel").click();
  await page.getByLabel("Director revision notes").press("Control+Enter");
  await dialog.waitFor();
  await page.mouse.click(10, 10);
  await dialog.waitFor({ state: "hidden" });
  assert.equal(requests.length, 0);
  await button("Apply Notes").click();
  await button("Allow Once").click();
  await button("Retry").click();
  await dialog.waitFor();
  await page.setViewportSize({ width: 320, height: 540 });
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth));
  await button("Cancel").click();
  assert.deepEqual(requests.map(r => [r.action, r.revisionNotes]), [["revise", "Move closer."]]);

  const board = { id: "board", type: "transfer", x: 900, y: 50, data: {
    title: "Mood Board", activated: true, locked: true, resultUrl: "/outputs/board.png"
  } };
  const older = { ...director, data: { ...director.data, skillDirectorLockedStyleInputSignature: "old-guide" } };
  const boardFixture = () => fixture([older, board], [{ id: "wire", from: { nodeId: "board", port: "transferOut" },
    to: { nodeId: "director", port: "styleIn" }, color: "#ff5588" }]);
  const approachField = tab => tab.locator(".skill-director-grid label").filter({ hasText: "Approach" }).locator("select");
  const legacy = await boardFixture();
  const approach = approachField(legacy);
  await approach.selectOption("animation");
  await legacy.getByRole("alertdialog", { name: "Refresh Style Direction?" }).waitFor();
  await legacy.keyboard.press("Escape");
  assert.equal(await approach.inputValue(), "cinematic");
  await approach.selectOption("animation");
  await legacy.getByRole("button", { name: "Keep Style" }).click();
  assert.equal(await approach.inputValue(), "animation");
  assert.equal(requests.length, 1);

  const refresh = await boardFixture();
  await approachField(refresh).selectOption("animation");
  await refresh.getByRole("button", { name: "Refresh Style", exact: true }).click();
  await refresh.getByText("Style generation failed").waitFor();
  assert.equal(requests[1].approach, "animation");

  const unlocked = await fixture([{ ...director, data: { ...director.data, skillDirectorLocks: {} } }]);
  await unlocked.getByRole("button", { name: "Apply Notes" }).click();
  await unlocked.getByText("Scene revision failed").waitFor();
  assert.deepEqual(requests.map(r => r.action), ["revise", "style", "revise"]);
  assert.deepEqual(errors, []);
  console.log("Workflow and Director confirmations passed.");
} finally {
  await browser.close();
}
