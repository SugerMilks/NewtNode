import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "vite";
import { nodeDraftStorageKey } from "../src/useNodeEditorDraft.js";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const server = await createServer({ server: { host: "127.0.0.1", port: 0, open: false, hmr: false }, logLevel: "error" });
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-voice-"));
const messages = [], uploads = [], errors = [];
let browser, transcript = "Try softer lighting.";
try {
  await server.listen();
  const base = "http://127.0.0.1:" + server.httpServer.address().port;
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ nodes: [{ id: "chat", type: "text", x: 30, y: 50, data: { title: "Chat Model" } }],
      edges: [], groups: [], viewport: { x: 64, y: 110, scale: 0.8 }, projectId: "qa", projectName: "Voice QA" }));
    // Exercise real MediaRecorder/AudioContext without accessing a physical microphone.
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const tone = ctx.createOscillator(), output = ctx.createMediaStreamDestination();
      tone.connect(output);
      tone.start();
      const track = output.stream.getAudioTracks()[0];
      const stop = track.stop.bind(track);
      track.stop = () => { stop(); if (ctx.state !== "closed") void ctx.close(); };
      window.qaTrack = track;
      return output.stream;
    };
  }, nodeDraftStorageKey);
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const request = route.request(), url = new URL(request.url()).pathname;
    if (url === "/api/my-newt/transcribe") {
      const form = request.postDataBuffer().toString("latin1");
      uploads.push(form.includes('name="source"\r\n\r\nchat') ? "chat" : "newt");
      return route.fulfill({ json: { text: transcript } });
    }
    if (url === "/api/node/assistant-chat") {
      messages.push(request.postDataJSON().message);
      return route.fulfill({ json: { reply: "Received.", imageAction: "none", imageJobs: [], prompt: "", brief: "" } });
    }
    const responses = {
      "/api/health": { ok: true, routes: { assistantConversation: true, assistantWorkspace: true,
        assistantLiveControls: true, assistantLiveLook: true, myNewtVoice: true, projectCanvases: true } },
      "/api/settings": { modelPreferences: {}, nodePreferences: {}, generationProvider: "fal" },
      "/api/pricing": { enabled: false, sources: {}, catalog: null }, "/api/pricing/quote": { amountUsd: null },
      "/api/saved-workflows": [], "/api/newt-presets": [], "/api/history": []
    };
    if (request.method() === "POST" && !(url in responses)) errors.push(url);
    return route.fulfill({ json: responses[url] ?? {} });
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const record = async name => {
    await button(name).click();
    await button("Stop and review transcript").waitFor();
    await page.waitForFunction(() => {
      const c = document.querySelector(".voice-waveform");
      if (!c || c.width < 32) return false;
      const ctx = c.getContext("2d");
      return ctx.getImageData(0, Math.floor(c.height / 3), c.width, 1).data.filter((v, i) => i % 4 === 3 && v > 0).length >= 16;
    });
    assert.ok(await page.locator(".voice-bar").evaluate(el => el.scrollWidth <= el.clientWidth));
  };
  const stopped = async () => {
    await page.locator(".voice-bar").waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => window.qaTrack.readyState), "ended");
  };
  await page.goto(base);
  await button("Open Chat").click();
  const message = page.getByLabel("Message Chat Model", { exact: true });
  await message.fill("Keep the subject.");
  await record("Speak to Chat Model");
  await page.locator(".assistant-composer").screenshot({ path: path.join(directory, "chat.png") });
  await button("Stop and review transcript").click();
  await stopped();
  assert.equal(await message.inputValue(), "Keep the subject. Try softer lighting.");
  assert.equal(messages.length, 0);
  transcript = "What would you suggest?";
  await record("Speak to Chat Model");
  await button("Send voice message").click();
  await stopped();
  await page.getByText("Received.", { exact: true }).waitFor();
  assert.deepEqual(messages, ["Keep the subject. Try softer lighting. What would you suggest?"]);
  await page.setViewportSize({ width: 390, height: 800 });
  await record("Speak to Chat Model");
  await page.keyboard.press("Escape");
  await stopped();
  assert.equal(await message.isVisible(), true);
  assert.equal(uploads.length, 2);
  await record("Speak to Chat Model");
  await button("Close conversation").click();
  await stopped();
  assert.equal(uploads.length, 2);
  await page.goto(base + "/test/browser/my-newt.html");
  await page.getByLabel("Narrow layout").check();
  const brief = page.getByLabel("Newt brief");
  await brief.fill("Draft:");
  transcript = "Test one. Start task.";
  await record("Speak to Newt");
  await page.locator(".node-card").screenshot({ path: path.join(directory, "newt.png") });
  await button("Stop and review transcript").click();
  await stopped();
  assert.equal(await brief.inputValue(), "Draft: Test one. Start task.");
  assert.equal(await page.getByLabel("Mock action").innerText(), "None");
  await brief.fill("Create");
  transcript = "a storyboard.";
  await record("Speak to Newt");
  await button("Start task with voice").click();
  await stopped();
  assert.equal(await brief.inputValue(), "Create a storyboard.");
  assert.equal(await page.getByLabel("Mock action").innerText(), "start");
  assert.deepEqual(uploads, ["chat", "chat", "newt", "newt"]);
  assert.deepEqual(errors, []);
  console.log({ ok: true, directory, paidRequests: 0 });
} finally {
  await browser?.close();
  await server.close();
}
