// Explicit browser verifier, kept outside Node's automatic test discovery.
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { assistantLimits } from "../src/assistantConversation.js";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-assistant-ui-"));
const editorPath = fileURLToPath(new URL("../src/NodeEditor.jsx", import.meta.url));
const virtualPath = editorPath.replace("NodeEditor.jsx", "AssistantNodeQa.jsx");
const vite = await createServer({ configFile: false, plugins: [{
  name: "assistant-node-qa", enforce: "pre",
  resolveId(id) { if (id === "virtual:assistant-node-qa") return virtualPath; },
  async load(id) {
    if (id !== virtualPath) return;
    const source = await readFile(editorPath, "utf8");
    const previewSync = source.slice(source.indexOf("  function syncConnectedPreviewNodes("), source.indexOf("  function captureEditorStill("));
    const requests = source.slice(source.indexOf("  function updateAssistantNode("), source.indexOf("  async function runNode("));
    const connections = source.slice(source.indexOf("  function getConnectionError("), source.indexOf("  function getPortPoint("));
    const contextMenu = source.slice(source.indexOf("  function openCanvasContextMenu("), source.indexOf("  function openNodeContextMenuAtPoint("));
    return `${source}\nexport { NodeCard, OutputPreviewLightbox };
      export function createAssistantContextMenuQa(openNodeContextMenuAtPoint) {
        ${contextMenu}
        return openCanvasContextMenu;
      }
      export function createAssistantRunQa({ nodesRef, edgesRef, assistantScopeRef, assistantRunsRef, setNodes,
        workflowRequestContext, loadOutputHistory, runAssistantConversation, runImageModelGeneration }) {
        const enabledImageModels = ["Nano Banana Pro", "Seedream 5.5"], generationProvider = "fal", imageRunStaggerMs = 0;
        const groupView = { lockedIds: new Set() };
        const setEdges = next => { edgesRef.current = next; };
        const assistantSettingsRef = { current: { lockedIds: groupView.lockedIds, models: enabledImageModels, provider: generationProvider, pushUndoSnapshot() {},
          placementRect: estimatedNodeRect, occupiedPlacementRects: () => nodesRef.current.map(node => estimatedNodeRect(node)), settleNewNodePlacement: async () => {}, getConnectionError } };
        ${connections}\n${previewSync}\n${requests}
        return { run: runAssistantNode, update: updateAssistantNode };
      }`;
  }
}, react({ exclude: [/node_modules/, /vite-cache/] })], cacheDir: path.join(directory, "vite-cache"),
  optimizeDeps: { noDiscovery: true, include: ["react", "react-dom/client", "react/jsx-runtime", "lucide-react"] },
  server: { host: "127.0.0.1", port: 0, open: false } });
await vite.listen();
let browser, page;
const errors = [], requests = [];
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  page = await browser.newPage({ viewport: { width: 1280, height: 1080 } });
  page.on("pageerror", error => errors.push(error.message));
  await page.route(/^https?:\/\/[^/]+\/api\//, route => { requests.push(route.request().url()); return route.abort(); });
  await page.route("**/uploads/assistant-edited-qa.png", route => route.fulfill({ path: fileURLToPath(new URL("../public/storyboard/MOOD_BOARD.png", import.meta.url)), contentType: "image/png" }));
  await page.goto("http://127.0.0.1:" + vite.httpServer.address().port + "/test/browser/assistant-ui.html?integrated=1");
  const node = page.locator(".assistant-node-body"), card = page.locator(".node-card");
  const open = node.getByRole("button", { name: "Open Chat", exact: true });
  const dialog = page.getByRole("dialog", { name: "Chat Model conversation", exact: true });
  const button = name => dialog.getByRole("button", { name, exact: true });
  const nodeButton = name => node.getByRole("button", { name, exact: true });
  const panelToggle = dialog.getByRole("button", { name: /^(Show|Hide) results$/ });
  const settingsToggle = dialog.getByRole("button", { name: /^(Show|Hide) settings$/ });
  const settings = dialog.locator(".assistant-settings-panel");
  const setSettings = async open => {
    const toggle = settingsToggle;
    if ((await toggle.getAttribute("aria-expanded")) !== String(open)) await toggle.click();
    await page.waitForFunction(() => [...document.querySelectorAll(".assistant-settings-panel")]
      .every(element => element.getAnimations().every(animation => animation.playState !== "running")));
  };
  const drawer = dialog.locator(".assistant-dialog-drawer");
  const setPanel = async open => {
    if ((await panelToggle.getAttribute("aria-expanded")) !== String(open)) await panelToggle.click();
    await page.waitForFunction(() => [...document.querySelectorAll(".assistant-dialog-columns, .assistant-dialog-drawer")]
      .every(element => element.getAnimations().every(animation => animation.playState !== "running")));
  };
  const qa = () => page.evaluate(() => ({ node: window.assistantUiQa.node, runs: window.assistantUiQa.runs, patches: window.assistantUiQa.patches }));
  const patch = async data => {
    await page.evaluate(value => window.assistantUiQa.patch(value), data);
    await page.waitForFunction(value => Object.entries(value).every(([key, entry]) => JSON.stringify(window.assistantUiQa.node.data[key]) === JSON.stringify(entry)), data);
  };
  const complete = async result => {
    await page.evaluate(value => window.assistantUiQa.complete(value), result);
    await page.waitForFunction(reply => window.assistantUiQa.node.data.assistantConversation.at(-1)?.content === reply, result.reply);
  };
  const setIncoming = async incoming => {
    await page.evaluate(value => window.assistantUiQa.setIncoming(value), incoming);
    await page.waitForFunction(value => JSON.stringify(window.assistantUiQa.incoming) === JSON.stringify(value), incoming);
  };
  const checkNativeMenu = async (locator, position, modifiers = []) => {
    const before = await page.evaluate(() => window.assistantUiQa.contextEvents.length);
    await locator.click({ button: "right", modifiers, ...(position ? { position } : {}) });
    await page.waitForFunction(count => window.assistantUiQa.contextEvents.length > count, before);
    const state = await page.evaluate(() => ({ native: window.assistantUiQa.contextEvents.at(-1), canvas: window.assistantUiQa.canvasContextEvents }));
    assert.equal(state.native.prevented, false, "Native context-menu actions remain enabled");
    assert.deepEqual(state.canvas, [], "Portal context-menu events must not reach the canvas");
    return state.native;
  };
  const selectTextByDrag = async locator => {
    // Keep the selection away from scroll edges, where dragging auto-scrolls the log.
    await locator.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const points = await locator.evaluate(element => {
      const text = element.firstChild, range = document.createRange();
      range.setStart(text, 0); range.setEnd(text, 1);
      const first = range.getBoundingClientRect();
      range.setStart(text, text.length - 1); range.setEnd(text, text.length);
      const last = range.getBoundingClientRect();
      return { x1: first.left + 0.5, y1: first.top + first.height / 2, x2: last.right, y2: last.top + last.height / 2 };
    });
    await page.mouse.move(points.x1, points.y1);
    await page.mouse.down();
    await page.mouse.move(points.x2, points.y2, { steps: 12 });
    await page.mouse.up();
    const selected = await page.evaluate(() => window.getSelection()?.toString());
    assert.equal(selected, await locator.textContent(), "Conversation text supports normal drag selection");
    return selected;
  };
  const checkPorts = async () => {
    const bounds = await card.boundingBox(), points = [];
    for (const id of ["textIn", "imageIn", "videoIn"]) {
      const port = node.locator('[data-port-id="' + id + '"]'), box = await port.boundingBox();
      assert.ok(await port.isVisible());
      assert.ok(box.width >= 18 && Math.abs(box.width - box.height) < 1);
      assert.ok(box.x < bounds.x + bounds.width / 4, "Input stays on left");
      points.push(box);
    }
    assert.ok(points.every(box => Math.abs(box.x - points[0].x) < 1));
    assert.ok(points[0].y < points[1].y && points[1].y < points[2].y);
    assert.ok((await node.locator('[data-port-id="promptOut"]').boundingBox()).x > bounds.x + bounds.width * 0.8);
  };
  await open.waitFor();
  assert.equal(await node.locator(".lucide-settings, .assistant-settings-panel").count(), 0);
  await checkPorts();
  assert.equal(await card.locator(".lucide-message-square-text").count(), 2);
  assert.equal(await node.locator("textarea:visible, select:visible").count(), 1);
  const output = node.getByRole("textbox", { name: "Prompt", exact: true });
  assert.equal(await node.locator(".assistant-node-summary").innerText(), "Open Chat\nDescribe\nImprove Prompt");
  assert.equal(await output.inputValue(), "");
  assert.equal(await output.getAttribute("maxlength"), String(assistantLimits.prompt));
  assert.equal(await node.getByRole("button", { name: "Generate Image" }).count(), 0);
  assert.equal((await qa()).patches.length, 0);
  for (const id of ["textIn", "imageIn", "videoIn", "promptOut"]) await node.locator('[data-port-id="' + id + '"]').click();
  assert.equal(await page.evaluate(() => window.assistantUiQa.portEvents.length), 4);
  await card.screenshot({ path: path.join(directory, "node-empty-desktop.png") });
  const contextButton = node.getByRole("button", { name: "Context", exact: true });
  assert.equal(await contextButton.getAttribute("aria-expanded"), "false");
  await contextButton.click();
  await node.getByLabel("Original brief", { exact: true }).fill("Keep the original composition");
  assert.equal(await node.getByLabel("Original brief", { exact: true }).getAttribute("maxlength"), String(assistantLimits.originalBrief));
  for (const label of ["Text: 1", "Images: 1", "Videos: 1"]) assert.equal(await node.getByText(label, { exact: true }).isVisible(), true);
  await checkPorts();
  await card.screenshot({ path: path.join(directory, "node-context-desktop.png") });
  await contextButton.click();
  assert.equal((await qa()).runs.length, 0);
  assert.equal(await node.getByRole("switch").count(), 0);
  assert.equal(await node.getByRole("textbox", { name: "Prompt", exact: true }).count(), 1);
  await patch({ assistantUseReferences: false });
  await open.click();
  assert.equal(await dialog.getByRole("heading", { name: "Chat Model", exact: true }).count(), 1);
  assert.equal(await settingsToggle.locator(".lucide-settings").count(), 1);
  assert.deepEqual(await dialog.locator(".assistant-dialog-header > button").evaluateAll(buttons => buttons.map(button => button.getAttribute("aria-label"))),
    ["Show results", "Show settings", "Close conversation"], "Results precedes the gear, with Close last");
  const checkBareHeader = async () => {
    for (const style of await dialog.locator(".assistant-dialog-header > button").evaluateAll(buttons => buttons.map(button => {
      const css = getComputedStyle(button), box = button.getBoundingClientRect();
      return { border: css.borderTopWidth, background: css.backgroundColor, width: box.width, height: box.height };
    }))) {
      assert.equal(style.border, "0px");
      assert.equal(style.background, "rgba(0, 0, 0, 0)");
      assert.ok(style.width >= 34 && style.height >= 34, "Bare icons retain their hit areas");
    }
  };
  await checkBareHeader();
  const composer = dialog.getByLabel("Message Chat Model", { exact: true });
  assert.equal(await dialog.evaluate(element => element.matches(":modal")), true);
  assert.equal(await composer.evaluate(element => element === document.activeElement), true);
  assert.equal(await composer.getAttribute("maxlength"), String(assistantLimits.message));
  for (const label of ["Describe", "Improve Prompt"]) assert.equal(await button(label).count(), 0);
  assert.equal(await button("Generate Image").count(), 0);
  assert.equal(await panelToggle.getAttribute("aria-expanded"), "false");
  assert.equal(await drawer.evaluate(element => element.inert), true);
  assert.equal(await button("Advanced").count(), 0, "Hidden controls are absent from the accessibility tree");
  assert.equal(await settingsToggle.getAttribute("aria-expanded"), "false");
  const fullChatWidth = (await dialog.locator(".assistant-dialog-chat").boundingBox()).width;
  assert.ok(Math.abs(fullChatWidth - (await dialog.locator(".assistant-dialog-columns").boundingBox()).width) < 1);
  await dialog.screenshot({ path: path.join(directory, "dialog-chat-only-desktop.png") });
  const beforeDrawer = (await qa()).patches.length;
  await setPanel(true);
  assert.ok((await dialog.locator(".assistant-dialog-chat").boundingBox()).width < fullChatWidth - 300);
  assert.equal(await drawer.evaluate(element => element.inert), false);
  assert.equal((await qa()).patches.length, beforeDrawer, "Opening the drawer does not change saved data");
  for (const name of ["Context", "Options", "Prompt output", "Image controls"]) assert.equal(await button(name).count(), 0);
  assert.equal(await dialog.getByLabel("Original brief", { exact: true }).count(), 0);
  assert.equal(await dialog.getByRole("switch").count(), 0);
  assert.equal(await dialog.getByLabel("Prompt output", { exact: true }).count(), 0);
  assert.equal(await drawer.locator("select, textarea, [role=switch]").count(), 0, "Results drawer only contains results");
  const beforeSettings = (await qa()).patches.length;
  await setSettings(true);
  assert.equal((await qa()).patches.length, beforeSettings, "Opening settings is local UI only");
  assert.equal(await dialog.getByRole("switch", { name: "Use connected references", exact: true }).getAttribute("aria-checked"), "false", "Chat settings preserve saved preferences");
  await dialog.getByRole("switch", { name: "Use connected references", exact: true }).click();
  for (const label of ["Generate images", "Revise images", "Create image sets", "Use connected references", "Review selected image", "Create prompt text", "Automatically update Prompt"]) {
    const toggle = dialog.getByRole("switch", { name: label, exact: true });
    assert.equal(await toggle.getAttribute("aria-checked"), "true");
    await toggle.click(); assert.equal(await toggle.getAttribute("aria-checked"), "false"); await toggle.click();
  }
  const imagePicker = dialog.getByRole("combobox", { name: "Image model", exact: true });
  assert.equal(await imagePicker.inputValue(), "Nano Banana Pro");
  await imagePicker.selectOption("Seedream 5.5");
  assert.equal((await qa()).patches.at(-1).id, "image-qa");
  assert.equal(await imagePicker.inputValue(), "Seedream 5.5");
  assert.equal((await qa()).runs.length, 0);
  await imagePicker.selectOption("Nano Banana Pro");
  await dialog.screenshot({ path: path.join(directory, "dialog-settings-desktop.png") });
  await checkBareHeader();
  assert.equal(await settingsToggle.evaluate(element => getComputedStyle(element).color), "rgb(221, 198, 49)");
  await composer.fill("Keep my drawer draft");
  await setPanel(false);
  assert.equal(await composer.inputValue(), "Keep my drawer draft");
  assert.equal(await button("Advanced").count(), 0);
  await setPanel(true);
  assert.equal(await settingsToggle.getAttribute("aria-expanded"), "true", "Results drawer does not control settings");
  await setSettings(false);
  await composer.fill("Describe the connected image"); await composer.press("Shift+Enter");
  assert.match(await composer.inputValue(), /\n$/);
  assert.equal((await qa()).runs.length, 0);
  await composer.press("Enter");
  assert.equal((await qa()).runs[0].action, "assistant-chat");
  const description = "A calm studio portrait, soft directional light, natural texture.";
  await complete({ reply: "The reference shows a calm, softly lit studio portrait.", prompt: description, brief: "Keep the composition." });
  assert.equal((await qa()).node.data.resultText, description);
  assert.equal((await qa()).node.data.assistantProposal, "");
  assert.equal((await qa()).runs.length, 1, "Automatic output never generates an image");
  await composer.fill("Why does that lighting work?"); await composer.press("Control+Enter");
  await complete({ reply: "It gives the subject shape without overwhelming the quieter composition.", prompt: "", brief: "Keep the composition." });
  assert.equal((await qa()).node.data.resultText, description);
  await setSettings(true); await dialog.getByRole("switch", { name: "Automatically update Prompt" }).click(); await setSettings(false);
  await setPanel(false);
  await composer.fill("Make the light harder"); await composer.press("Enter");
  await complete({ reply: "Here is a version with harder light.", prompt: "A studio portrait with hard directional light.", brief: "Hard light under consideration." });
  assert.equal(await button("Apply Prompt").isVisible(), true);
  await button("Apply Prompt").click();
  assert.equal((await qa()).node.data.resultText, "A studio portrait with hard directional light.");
  assert.equal((await qa()).runs.length, 3);
  assert.equal(await button("Generate Image").count(), 0);
  const fixture = "/storyboard/MOOD_BOARD.png";
  await patch({ assistantImages: [1, 2].map(index => ({ id: "i" + index, url: fixture, label: "Version " + index })), assistantSelectedImageId: "i2" });
  await setPanel(true); await button("Select Version 1").click();
  assert.equal((await qa()).node.data.assistantSelectedImageId, "i1");
  assert.equal(await dialog.getByRole("switch", { name: "Use selected image as reference" }).count(), 0);
  await composer.fill("Saved draft");
  const keys = await page.evaluate(() => window.assistantUiQa.canvasKeys.length);
  await composer.press("Backspace"); await composer.press("Control+z"); await composer.press("Space");
  assert.equal(await page.evaluate(() => window.assistantUiQa.canvasKeys.length), keys);
  await patch({ assistantBusy: true });
  assert.equal(await open.locator(".lucide-loader-circle").count(), 1);
  assert.equal(await open.isDisabled(), false, "Chat stays accessible while working");
  assert.equal(await node.locator(".assistant-node-status, .assistant-node-excerpt, .assistant-run-status").count(), 0);
  assert.equal(await button("Send message").isDisabled(), true);
  await setPanel(false); await setPanel(true);
  await setSettings(true);
  for (const toggle of await dialog.getByRole("switch").all()) assert.equal(await toggle.isDisabled(), true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await dialog.locator(".assistant-busy svg").evaluate(element => getComputedStyle(element).animationName), "none");
  assert.equal(await drawer.evaluate(element => getComputedStyle(element).transitionDuration), "0s");
  assert.equal(await settings.evaluate(element => getComputedStyle(element).transitionDuration), "0s");
  await setSettings(false);
  await patch({ assistantBusy: false }); await page.emulateMedia({ reducedMotion: "no-preference" });
  await dialog.screenshot({ path: path.join(directory, "dialog-desktop.png") });
  await setSettings(true);
  const savedDraft = await composer.inputValue();
  await button("Preview selected image").click(); await page.locator(".output-lightbox").waitFor();
  assert.equal(await page.locator("dialog:modal").count(), 0);
  assert.equal(await page.locator(".assistant-dialog").count(), 1, "Preview suspends, rather than unmounting, conversation");
  assert.equal(await page.evaluate(() => window.assistantUiQa.preview.editContext.imageId), "i1");
  await page.getByRole("button", { name: "Prompt Edit", exact: true }).click();
  await page.getByRole("dialog", { name: "Prompt Edit", exact: true }).waitFor();
  await page.screenshot({ path: path.join(directory, "advanced-edit.png") });
  await page.keyboard.press("Escape");
  await page.locator(".quick-image-edit").waitFor({ state: "detached" });
  await page.locator(".output-lightbox").waitFor();
  await page.keyboard.press("Escape"); await page.locator(".output-lightbox").waitFor({ state: "detached" });
  await dialog.waitFor();
  assert.equal(await dialog.evaluate(element => element.matches(":modal")), true);
  assert.equal(await panelToggle.getAttribute("aria-expanded"), "true", "Preview retains the open drawer");
  assert.equal(await composer.inputValue(), savedDraft);
  assert.equal(await settingsToggle.getAttribute("aria-expanded"), "true");
  await setSettings(false);
  await dialog.locator(".assistant-result-preview").dblclick();
  await page.getByRole("button", { name: "Prompt Edit", exact: true }).click();
  const studio = page.getByRole("dialog", { name: "Prompt Edit", exact: true });
  await studio.getByLabel("Edit prompt", { exact: true }).fill("Make the jacket blue");
  await studio.getByRole("button", { name: "Generate Edit", exact: true }).click();
  await studio.getByRole("button", { name: "Apply to Source", exact: true }).click();
  await page.locator('.output-lightbox img[src="/uploads/assistant-edited-qa.png"]').waitFor();
  await page.getByRole("button", { name: "Close preview", exact: true }).click();
  await dialog.waitFor();
  assert.equal((await qa()).node.data.assistantImages.length, 3);
  assert.match((await qa()).node.data.assistantConversation.at(-1).content, /Image Edit.*jacket blue/);
  assert.equal(await composer.inputValue(), savedDraft);
  assert.equal(await page.evaluate(() => window.assistantUiQa.simulatedEdits.length), 1);
  await setPanel(false);
  await dialog.screenshot({ path: path.join(directory, "dialog-chat-results-desktop.png") });
  await dialog.getByRole("log").getByRole("button", { name: "Preview Version 3", exact: true }).dblclick();
  await page.locator('.output-lightbox img[src="/uploads/assistant-edited-qa.png"]').waitFor();
  await page.getByRole("button", { name: "Close preview", exact: true }).click();
  await dialog.waitFor();
  assert.equal(await panelToggle.getAttribute("aria-expanded"), "false", "Preview retains the closed drawer");
  await button("Close conversation").click();
  await card.screenshot({ path: path.join(directory, "node-desktop.png") });
  await contextButton.click();
  assert.equal(await node.getByLabel("Original brief", { exact: true }).inputValue(), "Keep the original composition");
  await node.getByLabel("Working brief", { exact: true }).fill("Keep the hard light and updated outfit");
  assert.equal(await node.getByLabel("Working brief", { exact: true }).getAttribute("maxlength"), String(assistantLimits.brief));
  await card.screenshot({ path: path.join(directory, "node-context-briefs-desktop.png") });
  await contextButton.click();
  await page.evaluate(() => window.assistantUiQa.remount()); await open.click();
  assert.equal(await panelToggle.getAttribute("aria-expanded"), "false", "New conversations start chat-only");
  await setPanel(true);
  assert.equal((await qa()).node.data.assistantBrief, "Keep the hard light and updated outfit");
  assert.equal(await settingsToggle.getAttribute("aria-expanded"), "false");
  assert.equal((await qa()).node.data.assistantConversation.length, 7);
  assert.equal((await qa()).node.data.assistantImages.length, 3);
  assert.ok((await composer.inputValue()).includes("Saved"));
  await page.evaluate(() => window.assistantUiQa.setTargets([]));
  await page.waitForFunction(() => window.assistantUiQa.targets.length === 0);
  await setSettings(true);
  assert.equal(await settings.locator(".assistant-model-name").innerText(), "No connected Image Model");
  assert.equal(await dialog.getByRole("combobox").count(), 0);
  await page.evaluate(() => window.assistantUiQa.setTargets([{ id: "image-qa", type: "imageModel", data: { title: "Portrait", model: "Nano Banana Pro" } }]));
  await patch({ assistantTargetId: "disconnected-model" });
  assert.equal(await settings.locator(".assistant-model-name").innerText(), "Disconnected Image Model");
  assert.equal((await qa()).node.data.assistantTargetId, "disconnected-model", "Missing targets are not silently changed");
  await button("Use connected model").click();
  assert.equal((await qa()).node.data.assistantTargetId, "image-qa");
  const oneTarget = await page.evaluate(() => window.assistantUiQa.targets);
  await page.evaluate(() => window.assistantUiQa.setTargets([...window.assistantUiQa.targets, { id: "second-model", type: "imageModel", data: { title: "Alternate", model: "Seedream 5.5" } }]));
  const modelSelect = dialog.getByRole("combobox", { name: "Connected model", exact: true });
  await modelSelect.selectOption("second-model");
  assert.equal((await qa()).node.data.assistantTargetId, "second-model");
  await imagePicker.selectOption("Nano Banana Pro");
  assert.equal((await qa()).patches.at(-1).id, "second-model");
  await patch({ assistantBusy: true }); assert.equal(await modelSelect.isDisabled(), true);
  assert.equal(await imagePicker.isDisabled(), true);
  await patch({ assistantBusy: false }); await modelSelect.selectOption("image-qa");
  await page.evaluate(value => window.assistantUiQa.setTargets(value), oneTarget);
  await page.keyboard.press("Escape");
  assert.equal(await settingsToggle.evaluate(element => element === document.activeElement), true);
  assert.equal(await settings.evaluate(element => element.inert), true);
  await button("Close conversation").click(); await page.setViewportSize({ width: 390, height: 844 });
  await checkPorts(); assert.ok(await node.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  await card.screenshot({ path: path.join(directory, "node-mobile.png") });
  assert.equal(await node.locator(".lucide-settings, .assistant-settings-panel").count(), 0);
  await output.fill("Manually edited output");
  assert.equal((await qa()).node.data.resultText, "Manually edited output");
  await contextButton.click();
  assert.ok(await node.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  await card.screenshot({ path: path.join(directory, "node-context-mobile.png") });
  await contextButton.click(); await open.click();
  assert.equal(await panelToggle.getAttribute("aria-expanded"), "false");
  assert.ok(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  assert.ok(await dialog.getByRole("log").evaluate(element => element.scrollHeight - element.clientHeight - element.scrollTop < 2), "Opening chat reveals the latest message");
  await dialog.screenshot({ path: path.join(directory, "dialog-mobile.png") });
  await checkBareHeader();
  const mobileDraft = await composer.inputValue();
  await setPanel(true);
  assert.equal(await dialog.locator(".assistant-dialog-chat").evaluate(element => element.inert), true);
  assert.ok(await drawer.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  assert.equal(await button("Generate Image").count(), 0);
  await dialog.screenshot({ path: path.join(directory, "dialog-mobile-results.png") });
  await page.keyboard.press("Escape");
  await setPanel(false);
  assert.equal(await dialog.isVisible(), true, "Escape closes the drawer before the conversation");
  assert.equal(await panelToggle.evaluate(element => element === document.activeElement), true);
  assert.equal(await composer.inputValue(), mobileDraft);
  assert.equal(await dialog.locator(".assistant-dialog-chat").evaluate(element => element.inert), false);
  await setSettings(true);
  assert.ok(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  assert.ok(await composer.isVisible());
  await dialog.getByRole("switch", { name: "Automatically update Prompt", exact: true }).scrollIntoViewIfNeeded();
  await dialog.screenshot({ path: path.join(directory, "dialog-settings-mobile.png") });
  await page.keyboard.press("Escape");
  assert.equal(await settingsToggle.evaluate(element => element === document.activeElement), true);
  await page.evaluate(() => window.assistantUiQa.setWorkflowContext({ projectId: "different", workflowPackagePath: "/different" }));
  await dialog.waitFor({ state: "detached" });
  await open.click(); await page.evaluate(() => window.assistantUiQa.setHidden(true)); await dialog.waitFor({ state: "detached" });
  await page.evaluate(() => window.assistantUiQa.setHidden(false)); assert.equal(await dialog.count(), 0);
  await page.evaluate(() => window.assistantUiQa.reset());
  await setIncoming({});
  await patch({ text: "Existing brief", resultText: "", assistantMessage: "Keep this unsent note", assistantAutoPublish: false, assistantProposePrompt: false,
    assistantImages: [{ id: "selected-qa", url: fixture, label: "Version 1" }], assistantSelectedImageId: "selected-qa" });
  for (const label of ["Describe", "Improve Prompt"]) {
    assert.equal(await nodeButton(label).isVisible(), true);
    assert.equal(await nodeButton(label).isDisabled(), true, "Briefs, drafts and saved images do not unlock shortcuts");
  }
  assert.equal((await qa()).runs.length, 0);
  await setIncoming({ textIn: [{ source: { type: "plainText", data: { text: "" } } }] });
  assert.equal(await nodeButton("Improve Prompt").isDisabled(), true);
  await setIncoming({ textIn: [{ source: { type: "plainText", data: { text: "A tree by a lake" } } }] });
  assert.equal(await nodeButton("Improve Prompt").isDisabled(), false);
  assert.equal(await nodeButton("Describe").isDisabled(), true);
  await nodeButton("Improve Prompt").click();
  assert.equal((await qa()).runs.at(-1).action, "assistant-improve-prompt");
  assert.equal(await dialog.count(), 0, "Node shortcuts do not open the conversation");
  await complete({ reply: "Here is a clearer prompt for your scene.", prompt: "A tree beside a still lake, reflected in its surface.", brief: "Tree and lake" });
  assert.equal((await qa()).node.data.resultText, "A tree beside a still lake, reflected in its surface.");
  assert.equal((await qa()).node.data.assistantMessage, "Keep this unsent note");
  assert.equal((await qa()).node.data.assistantAutoPublish, false);
  assert.equal((await qa()).node.data.assistantProposePrompt, false);
  await setIncoming({ imageIn: [{}] });
  assert.equal(await nodeButton("Improve Prompt").isDisabled(), false, "The published output can be improved again");
  assert.equal(await nodeButton("Describe").isDisabled(), false);
  await nodeButton("Describe").click();
  await complete({ reply: "The reference shows a quiet scene.", prompt: "Original reference (attachment 1): A detailed description of the connected visual.", brief: "Observed visual" });
  assert.equal((await qa()).node.data.resultText, "A detailed description of the connected visual.");
  assert.equal((await qa()).node.data.assistantMessage, "Keep this unsent note");
  assert.deepEqual((await qa()).runs.map(run => run.action), ["assistant-improve-prompt", "assistant-describe"]);
  assert.equal((await qa()).node.data.assistantConversation.at(-2).content, "Describe the connected visuals.");
  await setIncoming({ videoIn: [{}], textIn: [{ source: { type: "plainText", data: { text: "A tree by a lake" } } }] });
  assert.equal(await nodeButton("Describe").isDisabled(), false);
  await patch({ assistantBusy: true });
  for (const label of ["Describe", "Improve Prompt"]) assert.equal(await nodeButton(label).isDisabled(), true);
  await patch({ assistantBusy: false });
  assert.ok(await node.locator(".assistant-node-actions").evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  await card.screenshot({ path: path.join(directory, "shortcuts-mobile.png") });
  await page.setViewportSize({ width: 1280, height: 1080 });
  const actionBounds = [];
  for (const action of [open, nodeButton("Describe"), nodeButton("Improve Prompt")]) actionBounds.push(await action.boundingBox());
  assert.ok(actionBounds.every(bounds => Math.abs(bounds.y - actionBounds[0].y) < 1), "Actions share a row on desktop");
  assert.ok(actionBounds[0].x < actionBounds[1].x && actionBounds[1].x < actionBounds[2].x);
  await checkPorts();
  await card.screenshot({ path: path.join(directory, "shortcuts-desktop.png") });
  await open.click();
  for (const label of ["Describe", "Improve Prompt"]) assert.equal(await button(label).count(), 0);
  assert.equal(await composer.inputValue(), "Keep this unsent note");
  assert.equal(await dialog.getByRole("log").getByText("Improve the connected text into an image prompt.", { exact: true }).isVisible(), true);
  await dialog.screenshot({ path: path.join(directory, "conversation-no-shortcuts.png") });
  await button("Close conversation").click();
  await setIncoming({});
  assert.equal(await nodeButton("Improve Prompt").isDisabled(), false, "Prompt output remains usable after disconnecting");
  await output.fill("");
  for (const label of ["Describe", "Improve Prompt"]) assert.equal(await nodeButton(label).isDisabled(), true);
  assert.equal((await qa()).runs.length, 2, "Connecting or disconnecting never runs an action");
  await card.screenshot({ path: path.join(directory, "shortcuts-disabled.png") });
  const fullPrompt = Array.from({ length: 7 }, (_, index) => `Detail ${index + 1}: A softly lit portrait beside tall windows, natural texture and a quiet composition.`).join("\n\n");
  await patch({ resultText: fullPrompt });
  assert.equal(await output.inputValue(), fullPrompt, "Output contains the full prompt, not an excerpt");
  const beforeResize = await output.boundingBox(), cardBeforeResize = await card.boundingBox();
  const requiredHeight = await output.evaluate(element => {
    const style = getComputedStyle(element);
    if (style.resize !== "vertical" || style.maxHeight !== "none") throw new Error("Output must resize vertically without a height cap");
    return element.scrollHeight + 4;
  });
  assert.ok(requiredHeight > beforeResize.height);
  await page.mouse.move(beforeResize.x + beforeResize.width - 4, beforeResize.y + beforeResize.height - 4);
  await page.mouse.down();
  await page.mouse.move(beforeResize.x + beforeResize.width - 4, beforeResize.y + requiredHeight + 8, { steps: 15 });
  await page.mouse.up();
  assert.ok((await output.boundingBox()).height > beforeResize.height + 100, "Drag extends prompt field");
  assert.ok((await card.boundingBox()).height > cardBeforeResize.height + 100, "Node grows with prompt field");
  assert.ok(await output.evaluate(element => element.clientHeight >= element.scrollHeight), "Entire prompt is visible when extended");
  await checkPorts();
  await card.screenshot({ path: path.join(directory, "output-expanded-desktop.png") });
  const keysBeforeEdit = await page.evaluate(() => window.assistantUiQa.canvasKeys.length);
  await output.fill("A revised prompt without attachment labels.");
  await output.press("End"); await output.press("Enter"); await output.press("Backspace");
  assert.equal((await qa()).node.data.resultText, "A revised prompt without attachment labels.");
  assert.equal(await page.evaluate(() => window.assistantUiQa.canvasKeys.length), keysBeforeEdit, "Text editing keys stay inside the node");
  await output.fill("");
  assert.equal(await output.isVisible(), true, "Clearing output keeps the field available");
  assert.equal(await nodeButton("Improve Prompt").isDisabled(), true);
  await output.fill(fullPrompt);
  assert.equal(await nodeButton("Improve Prompt").isDisabled(), false, "Typing directly enables Improve Prompt");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await output.inputValue(), fullPrompt);
  assert.ok(await node.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  await checkPorts();
  await card.screenshot({ path: path.join(directory, "output-expanded-mobile.png") });
  assert.equal((await qa()).runs.length, 2, "Resizing and editing never generate");
  await page.setViewportSize({ width: 1280, height: 1080 });
  await nodeButton("Improve Prompt").click();
  assert.equal((await qa()).runs.at(-1).prepared.node.data.resultText, fullPrompt);
  assert.equal((await qa()).runs.at(-1).prepared.incoming.textIn, undefined);
  assert.equal(await dialog.count(), 0);
  await patch({ status: "running" });
  assert.equal(await nodeButton("Improve Prompt").isDisabled(), true);
  await complete({ reply: "Here is the improved output.", prompt: "A softly lit portrait framed by tall windows, natural skin texture and a quiet composition.", brief: "Portrait by windows" });
  await patch({ status: "ready" });
  assert.equal(await output.inputValue(), "A softly lit portrait framed by tall windows, natural skin texture and a quiet composition.");
  assert.equal((await qa()).node.data.assistantMessage, "Keep this unsent note");
  assert.equal((await qa()).node.data.assistantConversation.at(-2).content, "Improve the text in Prompt output.");
  await card.screenshot({ path: path.join(directory, "output-improved-desktop.png") });
  await setIncoming({ textIn: [{ source: { type: "plainText", data: { text: "Competing attached prompt" } } }] });
  await nodeButton("Improve Prompt").click();
  assert.equal((await qa()).runs.at(-1).prepared.incoming.textIn, undefined, "Local output wins over connected text");
  await output.fill("My newer manual edit while improving.");
  await complete({ reply: "An alternative prompt is ready.", prompt: "Earlier output rewritten.", brief: "Portrait by windows" });
  assert.equal(await output.inputValue(), "My newer manual edit while improving.", "Late results never replace newer edits");
  assert.equal((await qa()).runs.length, 4);
  const imageFixtures = await page.evaluate(() => [[1600, 900], [900, 1600], [2400, 400], [64, 64]].map(([width, height]) => {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d");
    context.fillStyle = "#648c94"; context.fillRect(0, 0, width, height);
    context.fillStyle = "#dbbf6c"; context.fillRect(width / 2, 0, width / 2, height / 2);
    context.fillStyle = "#af767f"; context.fillRect(0, height / 2, width / 2, height / 2);
    return canvas.toDataURL("image/png");
  }));
  await patch({ assistantConversation: [
    { id: "bubble-assistant", role: "assistant", content: "Generated Version 1.", prompt: "A portrait beside a bright window.", imageUrl: imageFixtures[0], imageLabel: "Bubble preview" },
    { id: "bubble-user", role: "user", content: "Place the woman from this image together with the other character on a beach.", imageUrl: imageFixtures[0], imageLabel: "User reference" },
    { id: "bubble-text", role: "assistant", content: "Text-only replies stay unchanged." },
    { id: "bubble-user-text", role: "user", content: "Text-only user messages stay unchanged." }
  ] });
  await open.click();
  const imageReply = dialog.locator(".assistant-message.assistant").first();
  const userReply = dialog.locator(".assistant-message.user").first();
  await page.setViewportSize({ width: 1280, height: 1080 });
  for (const message of [imageReply, userReply]) {
    const paragraph = message.locator(":scope > p");
    const selected = await selectTextByDrag(paragraph);
    assert.equal((await checkNativeMenu(paragraph, { x: 12, y: 8 })).selection, selected);
  }
  await imageReply.locator("summary").click();
  const expandedPrompt = imageReply.locator(".assistant-message-prompt p");
  await selectTextByDrag(expandedPrompt);
  await checkNativeMenu(expandedPrompt, { x: 12, y: 8 });
  await imageReply.locator("summary").click();
  await checkNativeMenu(composer);
  await checkNativeMenu(userReply.locator("img"), null, ["Shift"]);
  await userReply.locator("img").click({ button: "right" });
  const imageActions = dialog.getByRole("group", { name: "Image actions" });
  await imageActions.getByRole("button", { name: "Download" }).waitFor();
  await imageActions.getByRole("button", { name: "Save As..." }).waitFor();
  await imageActions.screenshot({ path: path.join(directory, "chat-image-menu.png") });
  await page.keyboard.press("Escape");
  await imageActions.waitFor({ state: "detached" });
  assert.ok(await dialog.isVisible(), "Escape closes the menu without leaving the conversation");
  const copyKeysBefore = await page.evaluate(() => window.assistantUiQa.canvasKeys.length);
  await selectTextByDrag(imageReply.locator(":scope > p"));
  await page.evaluate(() => {
    window.assistantCopiedText = "";
    document.addEventListener("copy", event => {
      window.assistantCopiedText = window.getSelection()?.toString();
      event.preventDefault(); // Test the native copy request without replacing the user's clipboard.
    }, { once: true, capture: true });
  });
  await page.keyboard.press("Meta+c");
  assert.equal(await page.evaluate(() => window.assistantCopiedText), "Generated Version 1.");
  assert.equal(await page.evaluate(() => window.assistantUiQa.canvasKeys.length), copyKeysBefore);
  await dialog.screenshot({ path: path.join(directory, "conversation-text-selection.png") });
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await button("Close conversation").click();
  await checkNativeMenu(output);
  await open.click();
  const checkUserBubble = async () => {
    await userReply.locator("img").evaluate(image => image.decode());
    const metrics = await userReply.evaluate(element => {
      const image = element.querySelector("img"), asset = image.parentElement, text = element.querySelector("p");
      const box = element.getBoundingClientRect(), imageBox = image.getBoundingClientRect(), assetBox = asset.getBoundingClientRect();
      const style = getComputedStyle(asset), textBox = text.getBoundingClientRect();
      return { background: style.backgroundColor, padding: style.padding, radius: style.borderRadius,
        outerBackground: getComputedStyle(element).backgroundColor, width: assetBox.width, height: assetBox.height,
        imageWidth: imageBox.width, imageHeight: imageBox.height, ratio: image.naturalWidth / image.naturalHeight,
        inset: imageBox.x - assetBox.x, right: assetBox.right - box.right, belowText: assetBox.top >= textBox.bottom,
        textHeight: textBox.height, lineHeight: parseFloat(getComputedStyle(text).lineHeight),
        overflow: element.scrollWidth > element.clientWidth + 1 };
    });
    assert.equal(metrics.background, "rgb(48, 48, 48)");
    assert.equal(metrics.outerBackground, "rgba(0, 0, 0, 0)", "Text is separate from the image bubble");
    assert.equal(metrics.padding, "12px 16px");
    assert.equal(metrics.radius, "8px");
    assert.ok(Math.abs(metrics.width - metrics.imageWidth - 32) < 1, "Light-gray bubble hugs the image without side bars");
    assert.ok(Math.abs(metrics.height - metrics.imageHeight - 24) < 1);
    assert.ok(Math.abs(metrics.inset - 16) < 1);
    assert.ok(Math.abs(metrics.right) < 1, "User image stays right aligned");
    assert.equal(metrics.belowText, true);
    assert.equal(metrics.overflow, false);
    assert.ok(Math.abs(metrics.imageWidth / metrics.imageHeight - metrics.ratio) < 0.01);
    assert.ok(metrics.imageHeight <= 176.1);
    return metrics;
  };
  const checkBubble = async () => {
    await imageReply.locator("img").evaluate(image => image.decode());
    const metrics = await imageReply.evaluate(element => {
      const image = element.querySelector("img"), asset = image.parentElement;
      const box = element.getBoundingClientRect(), imageBox = image.getBoundingClientRect(), assetBox = asset.getBoundingClientRect();
      const style = getComputedStyle(element);
      return { width: box.width, imageWidth: imageBox.width, imageHeight: imageBox.height, assetWidth: assetBox.width,
        assetHeight: assetBox.height, ratio: image.naturalWidth / image.naturalHeight,
        imageOffset: imageBox.x - box.x, padding: style.padding, radius: style.borderRadius, background: style.backgroundColor,
        overflow: element.scrollWidth > element.clientWidth + 1 };
    });
    assert.equal(metrics.background, "rgb(20, 20, 20)");
    assert.equal(metrics.padding, "12px 16px");
    assert.equal(metrics.radius, "8px");
    assert.equal(metrics.overflow, false);
    assert.ok(Math.abs(metrics.imageOffset - 16) < 1, "Image aligns with bubble padding, without a side bar");
    assert.ok(Math.abs(metrics.assetWidth - metrics.imageWidth) < 1 && Math.abs(metrics.assetHeight - metrics.imageHeight) < 1);
    assert.ok(Math.abs(metrics.imageWidth / metrics.imageHeight - metrics.ratio) < 0.01, "Full image aspect ratio is preserved");
    assert.ok(metrics.imageHeight <= 176.1);
    assert.ok(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
    return metrics;
  };
  for (const [label, viewport] of [["desktop", { width: 1280, height: 1080 }], ["mobile", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    for (const [index, url] of imageFixtures.entries()) {
      await patch({ assistantConversation: (await qa()).node.data.assistantConversation.map((message, i) => i > 1 ? message : { ...message, imageUrl: url }) });
      const metrics = await checkBubble();
      const userMetrics = await checkUserBubble();
      if (index === 0) {
        assert.ok(metrics.width <= metrics.imageWidth + 33, "Landscape image reply hugs its content");
        if (label === "desktop") assert.ok(userMetrics.textHeight <= userMetrics.lineHeight + 1, "Text can use one row independently of the narrower image");
        assert.ok((await userReply.boundingBox()).x > (await imageReply.boundingBox()).x, "User remains on the right, Assistant on the left");
        assert.equal(await dialog.locator(".assistant-message.user").last().evaluate(element => getComputedStyle(element).backgroundColor), "rgb(48, 48, 48)");
        await dialog.screenshot({ path: path.join(directory, `image-bubbles-${label}.png`) });
      }
    }
    const messages = (await qa()).node.data.assistantConversation;
    await patch({ assistantConversation: messages.map((message, i) => i ? message : { ...message, imageUrl: imageFixtures[0], content: "Long image caption ".repeat(40) }) });
    await checkBubble();
    await patch({ assistantConversation: (await qa()).node.data.assistantConversation.map((message, i) => i !== 1 ? message : {
      ...message, imageUrl: imageFixtures[0], content: "Long user image request ".repeat(40)
    }) });
    await checkUserBubble();
    assert.equal(await dialog.locator(".assistant-message.assistant").last().evaluate(element => getComputedStyle(element).backgroundColor), "rgba(0, 0, 0, 0)");
    await patch({ assistantConversation: messages.map((message, i) => i ? message : { ...message, imageUrl: imageFixtures[0], content: "Generated Version 1." }) });
  }
  await imageReply.getByRole("button", { name: "Preview Bubble preview", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.locator(".output-lightbox").waitFor();
  await page.getByRole("button", { name: "Close preview", exact: true }).click();
  await dialog.waitFor();
  assert.equal(await panelToggle.getAttribute("aria-expanded"), "false");
  await userReply.getByRole("button", { name: "Preview User reference", exact: true }).dblclick();
  await page.locator(".output-lightbox").waitFor();
  await page.getByRole("button", { name: "Close preview", exact: true }).click();
  await dialog.waitFor();
  await userReply.getByRole("button", { name: "Preview User reference", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.locator(".output-lightbox").waitFor();
  await page.getByRole("button", { name: "Close preview", exact: true }).click();
  await dialog.waitFor();
  assert.equal((await qa()).runs.length, 4, "Styling and previews never generate");
  await patch({ assistantBusy: true, assistantSetProgress: { completed: 1, total: 3, label: "Second character close-up with a long descriptive label" } });
  assert.equal(await button("Stop after current image").isVisible(), true);
  await button("Stop after current image").click();
  assert.equal((await qa()).node.data.assistantSetStop, true);
  assert.equal(await button("Stop after current image").isDisabled(), true);
  await dialog.screenshot({ path: path.join(directory, "image-set-progress-mobile.png") });
  assert.ok(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  await page.setViewportSize({ width: 1280, height: 1080 });
  await patch({ assistantSetStop: false });
  assert.equal(await dialog.getByRole("status").innerText(), "Rendering 2 of 3: Second character close-up with a long descriptive label");
  await dialog.screenshot({ path: path.join(directory, "image-set-progress-desktop.png") });
  await patch({ assistantBusy: false, assistantSetProgress: null, assistantSetStop: false });
  await patch({ assistantMessage: "", assistantImages: [], assistantSelectedImageId: "", assistantProposal: "",
    assistantConversation: [], resultText: "A futuristic pavilion at sunrise." });
  const beforeDirect = (await qa()).runs.length;
  await page.evaluate(() => window.assistantUiQa.setTargets([{ id: "image-qa", type: "imageModel", data: {
    title: "Portrait", model: "Nano Banana Pro", resultUrl: "/storyboard/MOOD_BOARD.png",
    resultItems: [{ type: "image", url: "/storyboard/MOOD_BOARD.png", label: "First external image" },
      { type: "image", url: "/newt-mark.png", label: "Second external image" }]
  } }]));
  await button("Generate from Prompt output").click();
  assert.equal((await qa()).runs.at(-1).action, "assistant-generate-prompt");
  assert.equal((await qa()).runs.length, beforeDirect + 1);
  await setPanel(true);
  assert.equal((await qa()).node.data.assistantImages.length, 0, "Merely showing connected results never copies the gallery");
  await button("Select Portrait: Second external image").click();
  assert.equal((await qa()).node.data.assistantImages.length, 1);
  assert.equal((await qa()).node.data.assistantImages[0].url, "/newt-mark.png");
  await button("Preview selected image").click();
  await page.locator(".output-lightbox").waitFor();
  assert.equal(await page.evaluate(() => window.assistantUiQa.preview.url), "/newt-mark.png");
  assert.equal(await page.evaluate(() => window.assistantUiQa.preview.editContext.imageId), (await qa()).node.data.assistantSelectedImageId);
  await page.getByRole("button", { name: "Close preview", exact: true }).click();
  await dialog.waitFor();
  await setPanel(false);
  await patch({ assistantProposal: "Not approved" });
  assert.equal(await button("Send message").isDisabled(), true);
  await patch({ assistantProposal: "" });
  await page.evaluate(() => window.assistantUiQa.setTargets([]));
  assert.equal(await button("Send message").isDisabled(), true);
  await composer.fill("Why does this composition work?");
  assert.equal(await button("Send message").isDisabled(), false, "Discussion does not need a connected model");
  assert.equal((await qa()).runs.length, beforeDirect + 1, "Selection and preview never submit requests");
  await button("Close conversation").click();
  await page.evaluate(() => window.assistantUiQa.reset());
  await patch({ resultText: "", assistantMessage: "Unsent chat draft" });
  const revisions = nodeButton("Revisions");
  const note = node.getByRole("textbox", { name: "Revision note" });
  const revise = nodeButton("Revise Prompt");
  assert.equal(await revisions.count(), 0);
  await output.fill("A coastal scene at sunset.");
  assert.equal(await revisions.getAttribute("aria-expanded"), "false");
  await revisions.click();
  assert.equal(await revise.isDisabled(), true);
  await note.fill("Make it sunrise.");
  await note.press("Shift+Enter");
  await note.pressSequentially("Keep the framing.");
  await revisions.click();
  await revisions.click();
  assert.equal(await note.inputValue(), "Make it sunrise.\nKeep the framing.");
  assert.equal((await qa()).runs.length, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await node.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  await card.screenshot({ path: path.join(directory, "revision-mobile.png") });
  await note.press("Enter");
  assert.equal((await qa()).runs.at(-1).action, "assistant-revise-prompt");
  assert.equal(await dialog.count(), 0);
  await patch({ status: "running" });
  assert.equal(await revise.isDisabled(), true);
  await complete({ reply: "Updated the time of day.", prompt: "A coastal scene at sunrise.", brief: "" });
  assert.equal(await note.inputValue(), "");
  assert.equal(await output.inputValue(), "A coastal scene at sunrise.");
  await page.setViewportSize({ width: 1280, height: 1080 });
  await note.fill("Add fog.");
  await card.screenshot({ path: path.join(directory, "revision-desktop.png") });
  await revise.click();
  assert.equal((await qa()).runs.length, 2);
  assert.equal((await qa()).runs.at(-1).prepared.node.data.resultText, "A coastal scene at sunrise.");
  await note.fill("Keep the same lens.");
  await complete({ reply: "Added fog.", prompt: "A foggy coastal scene at sunrise.", brief: "" });
  assert.equal(await output.inputValue(), "A foggy coastal scene at sunrise.");
  assert.equal(await note.inputValue(), "Keep the same lens.");
  await open.click();
  assert.equal(await composer.inputValue(), "Unsent chat draft");
  await dialog.getByText("Revise prompt: Add fog.", { exact: true }).waitFor();
  await button("Close conversation").click();
  await page.goto("http://127.0.0.1:" + vite.httpServer.address().port + "/test/browser/assistant-ui.html?integrated=1&requests=1");
  await page.getByRole("button", { name: "Accept simulated Advanced Edit", exact: true }).click();
  for (let run = 1; run <= 2; run++) {
    if (run === 2) {
      await page.getByRole("button", { name: "Change connected inputs", exact: true }).click();
      const unchanged = await page.evaluate(() => window.assistantRequestQa);
      assert.equal(unchanged.imageCalls.length, 1, "Changing the look does not generate");
      assert.equal(unchanged.chats.length, 1, "Changing the look does not send a chat");
    }
    await page.getByRole("button", { name: "Send image revision", exact: true }).click();
    await page.waitForFunction(count => window.assistantRequestQa.imageCalls.length === count
      && window.assistantRequestQa.nodes.every(node => node.data.status !== "running"), run);
    const state = await page.evaluate(() => window.assistantRequestQa);
    assert.equal(state.outcome.status, "complete");
    assert.equal(state.nodes[0].data.assistantImages.length, run + 2);
    assert.equal(state.nodes[1].data.assistantRequestId, "");
    assert.equal(state.nodes[0].data.assistantBusy, false);
    assert.equal(state.imageCalls.at(-1).sourceUrl, run === 1 ? "/uploads/assistant-edited-qa.png" : "/outputs/mock-revision-1.png");
    assert.equal(state.nodes[2].data.previewItemIndex, run - 1, "Connected Preview follows each completed image");
    const look = state.chats.at(-1).look, prompt = state.imageCalls.at(-1).prompt;
    assert.ok(look.style.includes(run === 1 ? "Hand-painted gouache" : "Sculpted clay surfaces"));
    assert.ok(look.grade.length > 100);
    assert.ok(prompt.includes(look.style) && prompt.includes(look.grade));
    assert.match(prompt, /CURRENT CONNECTED LOOK OVERRIDE/);
    const controls = state.chats.at(-1).controls;
    assert.match(controls.camera, run === 1 ? /close up.*85mm/is : /wide shot.*18mm/is);
    assert.deepEqual(controls.references.map(item => item.url), run === 1
      ? ["/uploads/alex-first.png", "/uploads/board-first.png"] : ["/uploads/alex-second.png", "/uploads/board-second.png"]);
    assert.deepEqual(state.imageCalls.at(-1).references.slice(-2).map(item => item.url), controls.references.map(item => item.url));
    for (const role of ["CAMERA", "CHARACTER", "MOOD BOARD"]) assert.ok(prompt.includes(`CURRENT ${role} OVERRIDE`));
    if (run === 2) {
      assert.notEqual(look.grade, state.chats[0].look.grade);
      assert.doesNotMatch(prompt, /Hand-painted gouache/);
    }
  }
  await page.getByRole("checkbox", { name: "Simulate image failure", exact: true }).check();
  await page.getByRole("button", { name: "Send image revision", exact: true }).click();
  await page.waitForFunction(() => window.assistantRequestQa.outcome?.status === "error"
    && window.assistantRequestQa.nodes.every(node => node.data.status !== "running"));
  const failed = await page.evaluate(() => window.assistantRequestQa);
  assert.equal(failed.imageCalls.length, 3);
  assert.equal(failed.nodes[0].data.assistantImages.length, 4);
  assert.match(failed.nodes[0].data.error, /Simulated image failure/);
  for (const label of ["Run Describe", "Run Improve Prompt"]) {
    const previousChats = await page.evaluate(() => window.assistantRequestQa.chats.length);
    await page.getByRole("button", { name: label, exact: true }).click();
    await page.waitForFunction(count => window.assistantRequestQa.chats.length === count + 1
      && window.assistantRequestQa.outcome?.status === "complete", previousChats);
    const state = await page.evaluate(() => window.assistantRequestQa);
    assert.equal(state.imageCalls.length, 3, "Shortcuts cannot render, even if the mocked model requests a revision");
    assert.equal(state.chats.at(-1).canRevise, false);
    assert.equal(state.chats.at(-1).look, undefined);
    assert.equal(state.chats.at(-1).controls, undefined);
    assert.equal(state.nodes[0].data.resultText, "Have the two people face each other.");
    assert.equal(state.nodes[0].data.assistantAutoPublish, false);
    assert.equal(state.nodes[0].data.assistantProposePrompt, false);
    assert.equal(state.nodes[0].data.assistantMessage, "A tree by a lake");
    assert.equal(state.nodes[0].data.assistantRequestId, "");
    assert.equal(state.nodes[0].data.assistantBusy, false);
  }
  await page.getByLabel("Simulate image failure").uncheck();
  const beforeSet = await page.evaluate(() => window.assistantRequestQa);
  const sourceUrl = beforeSet.nodes[0].data.assistantImages.find(item => item.id === beforeSet.nodes[0].data.assistantSelectedImageId).url;
  await page.getByRole("button", { name: "Send image set", exact: true }).click();
  await page.waitForFunction(() => window.assistantRequestQa.outcome?.status === "complete");
  const afterSet = await page.evaluate(() => window.assistantRequestQa);
  assert.equal(afterSet.imageCalls.length, beforeSet.imageCalls.length + 3);
  assert.equal(afterSet.nodes[0].data.assistantImages.length, beforeSet.nodes[0].data.assistantImages.length + 3);
  for (const call of afterSet.imageCalls.slice(-3)) { assert.equal(call.sourceUrl, sourceUrl); assert.match(call.prompt, /ONE standalone image/); }
  assert.equal(new Set(afterSet.imageCalls.slice(-3).map(call => call.prompt)).size, 3);
  assert.deepEqual(afterSet.nodes[0].data.assistantImages.slice(-3).map(item => item.label), ["Alex portrait", "Sam portrait", "Chris portrait"]);
  assert.equal(afterSet.nodes[0].data.assistantSetProgress, null);
  assert.equal(afterSet.nodes[0].data.assistantBusy, false);
  assert.equal(afterSet.nodes[1].data.assistantRequestId, "");
  await page.getByRole("button", { name: "Send new image", exact: true }).click();
  await page.waitForFunction(() => window.assistantRequestQa.outcome?.status === "complete");
  const fresh = await page.evaluate(() => window.assistantRequestQa);
  assert.equal(fresh.imageCalls.length, afterSet.imageCalls.length + 1);
  assert.equal(fresh.chats.at(-1).canGenerate, true);
  assert.match(fresh.imageCalls.at(-1).prompt, /futuristic glass pavilion/);
  assert.doesNotMatch(fresh.imageCalls.at(-1).prompt, /Edit the selected/);
  assert.equal(fresh.imageCalls.at(-1).sourceUrl, "/storyboard/MOOD_BOARD.png", "Only original references, not the previous output");
  await page.getByRole("button", { name: "Generate Prompt output", exact: true }).click();
  await page.waitForFunction(() => window.assistantRequestQa.outcome?.status === "complete");
  const direct = await page.evaluate(() => window.assistantRequestQa);
  assert.equal(direct.chats.length, fresh.chats.length, "Direct prompt bypasses the LLM");
  assert.equal(direct.imageCalls.length, fresh.imageCalls.length + 4, "Direct generation respects explicit model count");
  await page.getByRole("button", { name: "Add external model result", exact: true }).click();
  const priorCalls = direct.imageCalls.length;
  await page.getByRole("button", { name: "Send image revision", exact: true }).click();
  await page.waitForFunction(() => window.assistantRequestQa.outcome?.status === "complete");
  const external = await page.evaluate(() => window.assistantRequestQa);
  assert.equal(external.imageCalls.length, priorCalls + 1);
  assert.equal(external.imageCalls.at(-1).sourceUrl, "/outputs/external-model-result.png");
  const sendCommand = async (name, status = "complete") => {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForFunction(value => window.assistantRequestQa.outcome?.status === value, status);
    return page.evaluate(() => window.assistantRequestQa);
  };
  const unavailable = await sendCommand("Switch to Nano Banana 3", "error");
  assert.equal(unavailable.nodes[1].data.model, "Nano Banana Pro");
  const switched = await sendCommand("Switch to Seedream 5.5");
  assert.equal(switched.nodes[1].data.model, "Seedream 5.5");
  assert.equal(switched.chats.length, external.chats.length);
  assert.equal(switched.imageCalls.length, external.imageCalls.length);
  const configured = await sendCommand("Set 2K and a 50mm lens");
  assert.equal(configured.nodes[1].data.resolution, "2K");
  assert.equal(configured.nodes.find(n => n.id === "camera").data.lensPreset, "50mm");
  assert.equal(configured.imageCalls.length, switched.imageCalls.length);
  assert.match(configured.nodes[0].data.assistantConversation.at(-1).content, /2K.*50mm/);
  const independent = await sendCommand("Use Seedream 5.5 to create a desert at night");
  const render = independent.imageCalls.at(-1);
  assert.equal(render.model, "Seedream 5.5");
  assert.match(render.prompt, /desert at night/);
  assert.doesNotMatch(render.prompt, /Alex|Edit the selected/);
  assert.deepEqual(render.references.map(item => item.url), ["/uploads/board-second.png"]);
  assert.equal(render.recipeCharacterCount, 0);
  assert.equal(independent.nodes[0].data.assistantConversation.at(-3).imageUrl, undefined);
  const desert = independent.nodes[0].data.assistantImages.at(-1);
  assert.equal(desert.parentImageId, undefined);
  assert.equal(desert.model, "Seedream 5.5");
  const nextEdit = await sendCommand("Send image revision");
  assert.deepEqual(nextEdit.chats.at(-1).controls.references.map(item => item.role), ["moodboard"]);
  assert.deepEqual(nextEdit.imageCalls.at(-1).references.map(item => item.url), [desert.url, "/uploads/board-second.png"]);
  assert.equal(nextEdit.nodes[0].data.assistantImages.at(-1).parentImageId, desert.id);
  await page.screenshot({ path: path.join(directory, "request-lifecycle.png") });
  await page.goto("http://127.0.0.1:" + vite.httpServer.address().port + "/test/browser/assistant-ui.html?integrated=1&onRequest=1");
  await open.waitFor();
  await page.evaluate(() => window.assistantUiQa.setTargets([]));
  await patch({ resultText: "A pavilion", assistantMessage: "", assistantProposal: "" });
  await open.click();
  await setSettings(true);
  assert.equal(await settings.locator(".assistant-model-name").innerText(), "Seedream 5.5");
  assert.equal((await qa()).runs.length, 0);
  await setSettings(false);
  assert.match(await button("Generate from Prompt output").getAttribute("title"), /Seedream 5.5/);
  await button("Generate from Prompt output").click();
  assert.equal((await qa()).runs.at(-1).action, "assistant-generate-prompt");
  await page.goto("http://127.0.0.1:" + vite.httpServer.address().port + "/test/browser/assistant-ui.html?integrated=1&requests=1&noModel=1");
  const firstImage = await sendCommand("create a desert at night");
  const createdModel = firstImage.nodes.find(node => node.type === "imageModel");
  assert.equal(firstImage.imageCalls.length, 1);
  assert.equal(firstImage.imageCalls[0].model, "Seedream 5.5");
  assert.equal(createdModel.data.resultUrl, firstImage.nodes[0].data.assistantImages.at(-1).url);
  assert.deepEqual(firstImage.edges[0].from, { nodeId: "assistant", port: "promptOut" });
  assert.deepEqual(firstImage.edges[0].to, { nodeId: createdModel.id, port: "promptIn" });
  const secondImage = await sendCommand("Send image revision");
  assert.equal(secondImage.edges.length, 1);
  assert.equal(secondImage.nodes.filter(node => node.type === "imageModel").length, 1);
  assert.equal(secondImage.imageCalls[1].sourceUrl, createdModel.data.resultUrl);
  await page.goto("http://127.0.0.1:" + vite.httpServer.address().port + "/test/browser/assistant-ui.html?integrated=1&requests=1&emptyControls=1");
  const lens = await sendCommand("Set 2K and a 50mm lens");
  assert.equal(lens.edges.filter(edge => edge.to.port === "cameraIn").length, 1);
  assert.equal(lens.edges.filter(edge => edge.to.port === "styleIn").length, 0);
  assert.equal(lens.nodes.find(node => node.id === "camera").data.lensPreset, "85mm");
  assert.equal(lens.nodes.at(-1).data.lensPreset, "50mm");
  const grade = await sendCommand("Use a warm grade");
  assert.equal(grade.edges.filter(edge => edge.to.port === "styleIn").length, 1);
  assert.equal(grade.nodes.at(-1).data.gradePreset, "Warm Grade");
  assert.equal(grade.nodes.at(-1).data.stylePreset, "None");
  assert.equal(grade.imageCalls.length, 0);
  const reuse = await sendCommand("Use a warm grade");
  assert.deepEqual(reuse.edges, grade.edges);
  assert.equal(reuse.nodes.length, grade.nodes.length);
  await page.goto("http://127.0.0.1:" + vite.httpServer.address().port + "/test/browser/assistant-ui.html?integrated=1&requests=1&attached=1");
  for (let run = 1; run <= 2; run++) {
    await page.getByRole("button", { name: "Send image revision", exact: true }).click();
    await page.waitForFunction(count => window.assistantRequestQa.imageCalls.length === count
      && window.assistantRequestQa.outcome?.status === "complete", run);
    const state = await page.evaluate(() => window.assistantRequestQa);
    const sourceUrl = run === 1 ? "/storyboard/MOOD_BOARD.png" : "/outputs/mock-revision-1.png";
    assert.equal(state.chats.at(-1).canRevise, true);
    assert.equal(state.imageCalls.at(-1).sourceUrl, sourceUrl);
    assert.equal(state.nodes[0].data.assistantImages.length, run, "An attached original is not a generated version");
    assert.equal(state.nodes[0].data.assistantBusy, false);
    if (run === 1) {
      assert.equal(state.imageCalls[0].references.filter(item => item.url === sourceUrl).length, 1);
      assert.match(state.imageCalls[0].prompt, /Edit the original attached image/);
      assert.equal(state.nodes[0].data.assistantImages[0].sourceImageUrl, sourceUrl);
      assert.equal(state.nodes[0].data.assistantConversation[0].imageUrl, sourceUrl);
    }
  }
  assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  console.log(JSON.stringify({ ok: true, directory, apiCalls: 0, simulatedEdits: 1, checks: ["assistant icon", "left-aligned ports", "compact node", "node Context with persisted briefs", "chat-only settings gear and grouped controls", "model selection and missing-target recovery", "results-only sidebar", "chat-first dialog", "Enter/Shift-Enter", "automatic description output", "discussion preserves output", "manual mode", "preview returns to conversation", "Advanced Edit version and activity", "versions", "keyboard isolation", "scope cleanup", "mobile and desktop", "connection-gated node shortcuts outside conversation", "shortcuts publish without changing drafts, switches or rendering", "real React batched request lifecycle", "Favorite Image Model creation and reuse", "Camera and Style creation and reuse", "Advanced Edit followed by two auto revisions", "connected Preview updates", "failure unlocks without retry"] }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ directory, errors, requests, body: await page?.locator("body").innerText().catch(() => "") }));
  await page?.screenshot({ path: path.join(directory, "failure.png") }).catch(() => {});
  throw error;
} finally { await browser?.close(); await vite.close(); }
