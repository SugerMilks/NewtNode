import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createObjectSelectionService, decodeObjectMap } from "../server/object-selection.js";
import { objectAt, selectObject, objectSelectionMask, objectSelectInput, objectSelectEndpoint } from "../src/rasterObjectSelection.js";
import { RasterMaskPixels } from "../src/rasterLayerMask.js";
import { objectSelectionApi } from "../src/api/newtApi.js";

const image = () => sharp({ create: { width: 100, height: 80, channels: 4, background: "#000000" } }).composite([
  { input: { create: { width: 20, height: 40, channels: 4, background: "#ee2233" } }, left: 10, top: 10 },
  { input: { create: { width: 25, height: 25, channels: 4, background: "#22cc99" } }, left: 50, top: 20 }
]).png().toBuffer();
const completed = async (service, id) => {
  for (let i = 0; i < 200; i++) { const job = await service.inspect(id); if (["completed", "uncertain", "failed"].includes(job.status)) return job; await new Promise(resolve => setTimeout(resolve, 5)); }
  throw new Error("Test job did not finish");
};
async function fixture(t, options = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), "newtnode-object-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const png = await image(); await writeFile(path.join(directory, "source.png"), png);
  const calls = { submit: 0, history: [], status: 0, upload: 0, charge: 0 }; let key = "fake-key", downloadFails = false, sequence = 0;
  const client = { storage: { upload: async () => { calls.upload++; if (options.uploadFail) throw new Error("upload failed"); return "https://mock/source.png"; } }, queue: {
    submit: async (endpoint, { input }) => { calls.submit++; assert.equal(endpoint, objectSelectEndpoint); assert.equal(input.task, "instance_segmentation"); if (options.submitFail) throw new Error("connection lost"); return { request_id: "provider-id" }; },
    status: async () => { calls.status++; if (options.waitFail) throw new Error("poll failed"); return { status: options.state || "COMPLETED" }; },
    result: async () => ({ data: { image: { url: "https://mock/map.png" }, task: "instance_segmentation" } })
  } };
  const config = { directory, getKey: () => key, clientFor: () => client,
    resolveAsset: async () => ({ filePath: path.join(directory, "source.png") }),
    createTarget: async () => { const fileName = `map-${sequence++}.png`; return { filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; },
    readGenerated: async () => { if (downloadFails) throw new Error("download interrupted"); return png; },
    charge: async () => { calls.charge++; return { amountUsd: .05, currency: "USD" }; },
    recordHistory: async entry => calls.history.push(entry) };
  return { service: createObjectSelectionService(config), config, calls, directory, key: value => { key = value; }, failDownload: value => { downloadFails = value; },
    body: { requestId: randomUUID(), sourceUrl: "/uploads/source.png", nodeId: "editor", projectId: "qa" } };
}

test("provider input uses the native map endpoint, not generative cutouts", () => {
  const input = objectSelectInput("https://mock/image.png");
  assert.equal(input.image_url, "https://mock/image.png"); assert.equal(input.task, "instance_segmentation"); assert.equal(input.resolution, "2K"); assert.equal(input.thinking_level, "high");
  assert.match(input.prompt, /black for background/); assert.match(input.prompt, /No text/);
});
test("flat object maps retain object identity and exclude background", async () => {
  const result = await decodeObjectMap(await image(), { width: 200, height: 160 });
  assert.equal(result.objects.length, 2);
  const ids = await sharp(result.buffer).greyscale().raw().toBuffer();
  assert.equal(ids[0], 0); assert.ok(ids[20 * 100 + 20]); assert.notEqual(ids[20 * 100 + 20], ids[25 * 100 + 55]);
  assert.equal(result.objects.reduce((sum, object) => sum + object.pixels, 0), 1425);
});
test("malformed, mismatched and textured maps fail without applying a mask", async () => {
  await assert.rejects(decodeObjectMap(await image(), { width: 100, height: 200 }), /framing/);
  await assert.rejects(decodeObjectMap(await sharp(await image()).jpeg().toBuffer(), { width: 100, height: 80 }), /lossless PNG/);
  const noise = Buffer.alloc(100 * 80 * 3); let seed = 17;
  for (let i = 0; i < noise.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; noise[i] = seed >>> 24; }
  await assert.rejects(decodeObjectMap(await sharp(noise, { raw: { width: 100, height: 80, channels: 3 } }).png().toBuffer(), { width: 100, height: 80 }), /textured/);
});
test("selection mapping, modifiers, existing masks and Undo remain local", () => {
  const map = { width: 2, height: 2, ids: new Uint8Array([1, 0, 2, 2]) };
  assert.equal(objectAt(map, { x: 1, y: 3 }, 4, 4), 2); assert.equal(objectAt(map, { x: -1, y: 0 }, 4, 4), 0);
  assert.deepEqual(selectObject([1], 2, { shiftKey: true }), [1, 2]); assert.deepEqual(selectObject([1, 2], 1, { altKey: true }), [2]);
  assert.deepEqual(selectObject([1], 0), []);
  const engine = new RasterMaskPixels(4, 4); engine.state.mask[0] = 128; engine.state.exists = true;
  const before = engine.state, mask = objectSelectionMask(map, [1], 4, 4, before);
  assert.equal(mask[0], 128); assert.equal(mask[1], 255); assert.equal(mask[8], 0);
  engine.commit({ ...before, objectIds: [1] }); engine.commit({ ...engine.state, mask, exists: true, changed: true, objectIds: [] });
  engine.undo(); assert.deepEqual(engine.state.objectIds, [1]); assert.equal(engine.state.mask[8], 255);
  engine.undo(); assert.equal(engine.state, before); engine.undo(true); engine.undo(true); assert.equal(engine.state.mask[8], 0);
});
test("analysis is durable, idempotent, scoped and records settled cost", async t => {
  const f = await fixture(t); const results = await Promise.all([f.service.start(f.body), f.service.start(f.body)]);
  assert.equal(results[0].requestId, results[1].requestId);
  const job = await completed(f.service, f.body.requestId); assert.equal(job.status, "completed"); assert.equal(job.result.objects.length, 2);
  assert.equal(f.calls.submit, 1); assert.equal(f.calls.upload, 1); assert.equal(f.calls.charge, 1); assert.equal(f.calls.history.at(-1).cost.amountUsd, .05);
  await f.service.start(f.body); assert.equal(f.calls.submit, 1);
  await assert.rejects(f.service.start({ ...f.body, projectId: "different" }), /different image/);
  const text = await readFile(path.join(f.directory, `${f.body.requestId}.json`), "utf8"); assert.equal(text.includes("fake-key"), false);
  const restarted = createObjectSelectionService(f.config); assert.equal((await restarted.inspect(f.body.requestId)).status, "completed"); assert.equal(f.calls.submit, 1);
  assert.deepEqual(await restarted.selectionFor({ ...f.body, analysisRequestId: f.body.requestId }), job.result);
  for (const mismatch of [{ sourceUrl: "/uploads/other.png" }, { projectId: "other" }, { nodeId: "other" }, { workflowPackagePath: "/other" }])
    await assert.rejects(restarted.selectionFor({ ...f.body, analysisRequestId: f.body.requestId, ...mismatch }), /current project/);
});
test("uncertain submissions are never replayed", async t => {
  const f = await fixture(t, { submitFail: true }); await f.service.start(f.body);
  assert.equal((await completed(f.service, f.body.requestId)).status, "uncertain");
  await f.service.start(f.body); await f.service.inspect(f.body.requestId, { resume: true });
  assert.equal(f.calls.submit, 1); assert.equal(f.calls.status, 0);
});
test("a poll reading an old receipt during completion returns the finished analysis", async t => {
  const f = await fixture(t), historyEntered = Promise.withResolvers(), historyGate = Promise.withResolvers(), readEntered = Promise.withResolvers(), readGate = Promise.withResolvers();
  let holdRead = false;
  t.after(() => { historyGate.resolve(); readGate.resolve(); });
  const service = createObjectSelectionService({ ...f.config,
    recordHistory: async entry => { if (entry.status === "completed") { historyEntered.resolve(); await historyGate.promise; } },
    readReceipt: async (...args) => { const text = await readFile(...args); if (holdRead) { holdRead = false; readEntered.resolve(); await readGate.promise; } return text; }
  });
  await service.start(f.body); await historyEntered.promise; holdRead = true;
  const poll = service.inspect(f.body.requestId); await readEntered.promise; historyGate.resolve();
  assert.equal((await completed(service, f.body.requestId)).status, "completed");
  await new Promise(resolve => setImmediate(resolve)); readGate.resolve();
  assert.equal((await poll).status, "completed"); assert.equal(f.calls.submit, 1);
});
test("saving recovery reuses the returned map with no new paid call", async t => {
  const f = await fixture(t); f.failDownload(true); await f.service.start(f.body);
  const failed = await completed(f.service, f.body.requestId); assert.equal(failed.status, "uncertain"); assert.match(failed.error, /local saving/);
  const polls = f.calls.status; f.failDownload(false); const restarted = createObjectSelectionService(f.config);
  await restarted.inspect(f.body.requestId, { resume: true }); assert.equal((await completed(restarted, f.body.requestId)).status, "completed");
  assert.equal(f.calls.submit, 1); assert.equal(f.calls.status, polls);
});
test("poll recovery requires the original credential and never resubmits", async t => {
  const f = await fixture(t, { waitFail: true }); await f.service.start(f.body); await completed(f.service, f.body.requestId);
  f.key("another-key"); await assert.rejects(f.service.inspect(f.body.requestId, { resume: true }), /original Fal key/); assert.equal(f.calls.submit, 1);
});
test("local preparation failures are explicitly non-billable", async t => {
  const f = await fixture(t, { uploadFail: true }); await f.service.start(f.body);
  const job = await completed(f.service, f.body.requestId); assert.equal(job.status, "failed"); assert.equal(job.noSubmission, true); assert.equal(f.calls.submit, 0);
});
test("invalid requests and disabled provider do not submit", async t => {
  const f = await fixture(t); await assert.rejects(f.service.start({ ...f.body, requestId: "../x" }), /Invalid/);
  f.key(""); await assert.rejects(f.service.start(f.body), /Enable Fal/); assert.equal(f.calls.submit, 0);
});
test("provider-reported failures are recoverable without losing the layer", async t => {
  const f = await fixture(t, { state: "FAILED" }); await f.service.start(f.body);
  assert.equal((await completed(f.service, f.body.requestId)).status, "failed"); assert.equal(f.calls.submit, 1);
});
test("an unusable completed map is terminal, not an endless saving loop", async t => {
  const f = await fixture(t);
  const service = createObjectSelectionService({ ...f.config, readGenerated: async () => Buffer.from("not a PNG") });
  await service.start(f.body); const job = await completed(service, f.body.requestId);
  assert.equal(job.status, "failed"); assert.match(job.error, /map could not be used/); assert.equal(f.calls.submit, 1);
});
test("browser preflight blocks old backends without a paid POST", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json({ routes: {} }));
  await assert.rejects(objectSelectionApi.start({}), e => e.noSubmission && /Restart/.test(e.message));
  assert.equal(mock.mock.calls.filter(call => call.arguments[1]?.method === "POST").length, 0);
});
for (const failure of ["network", "HTML", "body read"]) {
  test(`Object Select never replays a browser POST after ${failure} failure`, async t => {
    const mock = t.mock.method(globalThis, "fetch", async url => {
      if (String(url).endsWith("/api/health")) return Response.json({ routes: { imageObjectSelection: true } });
      if (failure === "network") throw new Error("lost response");
      if (failure === "body read") return { text: async () => { throw new Error("stream lost"); } };
      return new Response("<html>Gateway timeout</html>", { status: 504 });
    });
    await assert.rejects(objectSelectionApi.start({ requestId: randomUUID() }), /did not resubmit or cancel/);
    assert.equal(mock.mock.calls.filter(call => call.arguments[1]?.method === "POST").length, 1);
  });
}
