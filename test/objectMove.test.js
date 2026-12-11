import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createObjectMoveService, validateObjectMove, prepareObjectMove } from "../server/object-move.js";
import { applyObjectMove, objectMoveBounds, objectMoveSource, clampObjectMove, objectMovePrompt, objectMoveEndpoint, objectMoveIds } from "../src/rasterObjectMove.js";
import { objectMoveApi } from "../src/api/newtApi.js";
import { rasterTextDefaults } from "../src/rasterText.js";

const dimensions = { width: 100, height: 80 }, bounds = { left: 10, top: 10, right: 30, bottom: 50 };
const image = color => sharp({ create: { ...dimensions, channels: 4, background: color || "#294767" } }).png().toBuffer();
const terminal = async (service, id) => {
  for (let i = 0; i < 300; i++) { const job = await service.inspect(id); if (["completed", "uncertain", "failed"].includes(job.status)) return job; await new Promise(resolve => setTimeout(resolve, 5)); }
  throw new Error("Move did not finish");
};
async function fixture(t, options = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), "newtnode-move-test-")); t.after(() => rm(directory, { recursive: true, force: true }));
  const png = await image(options.color); await writeFile(path.join(directory, "source.png"), png);
  const ids = Buffer.alloc(8000); for (let y = 10; y < 50; y++) for (let x = 10; x < 30; x++) ids[y * 100 + x] = 1;
  if (options.twoObjects) for (let y = 20; y < 40; y++) for (let x = 50; x < 60; x++) ids[y * 100 + x] = 2;
  const mapBuffer = await sharp(ids, { raw: { ...dimensions, channels: 1 } }).png().toBuffer(); await writeFile(path.join(directory, "map.png"), mapBuffer);
  const map = { ...dimensions, sourceWidth: 100, sourceHeight: 80, url: "/outputs/map.png", objects: options.twoObjects ? [{ id: 1 }, { id: 2 }] : [{ id: 1 }] };
  const calls = { submit: [], upload: [], history: [], charge: 0, status: 0 }; let key = "fake-key", downloadFails = false, sequence = 0;
  const client = { storage: { upload: async file => { calls.upload.push(Buffer.from(await file.arrayBuffer())); if (options.uploadFail) throw new Error("upload failed"); return `https://mock/ref-${calls.upload.length}`; } }, queue: {
    submit: async (endpoint, { input }) => { calls.submit.push(input); assert.equal(endpoint, objectMoveEndpoint); if (options.submitFail) throw new Error("connection lost"); return { request_id: "provider-id" }; },
    status: async () => { calls.status++; if (options.waitFail) throw new Error("poll failed"); return { status: options.state || "COMPLETED" }; },
    result: async () => ({ data: { images: [{ url: "https://mock/result.png" }], usage: { cost: 100 } } })
  } };
  const config = { directory, getKey: () => key, clientFor: () => client,
    resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }), selectionFor: async () => map,
    createTarget: async () => { const fileName = `moved-${sequence++}.png`; return { filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; },
    readGenerated: async () => { if (downloadFails) throw new Error("download interrupted"); return options.output || png; },
    charge: async () => { calls.charge++; return { amountUsd: .08, currency: "USD" }; }, recordHistory: async entry => calls.history.push(entry) };
  return { service: createObjectMoveService(config), config, calls, directory, map, mapBuffer, source: { ...dimensions, buffer: png }, key: value => { key = value; }, failDownload: value => { downloadFails = value; },
    body: { requestId: randomUUID(), analysisRequestId: randomUUID(), sourceUrl: "/uploads/source.png", objectId: 1, dx: 35, dy: 10, nodeId: "editor", projectId: "qa" } };
}

test("move bounds and Shift constraints are native-pixel and stay inside image", () => {
  assert.deepEqual(objectMoveBounds({ width: 3, height: 2, ids: [0, 1, 0, 0, 1, 0] }, 1, 300, 200), { left: 100, top: 0, right: 200, bottom: 200 });
  assert.deepEqual(clampObjectMove(bounds, 100, -30, 100, 80), { dx: 70, dy: -10 });
  assert.deepEqual(clampObjectMove(bounds, 35, 10, 100, 80, true), { dx: 35, dy: 0 });
  assert.deepEqual(clampObjectMove(bounds, 5, 20, 100, 80, true), { dx: 0, dy: 20 });
  const group = objectMoveBounds({ width: 4, height: 2, ids: [0, 1, 0, 2, 0, 1, 0, 0] }, [1, 2], 400, 200);
  assert.deepEqual(group, { left: 100, top: 0, right: 400, bottom: 200 });
  assert.deepEqual(clampObjectMove(group, 50, 20, 400, 200), { dx: 0, dy: 0 });
  assert.deepEqual(clampObjectMove(group, -35, -10, 400, 200, true), { dx: -35, dy: 0 });
});
test("move instructions repair the old position, rebuild shadows and keep guide artwork out", () => {
  const prompt = objectMovePrompt({ ...dimensions, bounds, dx: 35, dy: 10, transparent: true });
  for (const required of [/\[10, 10, 30, 50\]/, /\[45, 20, 65, 60\]/, /old cast shadows/, /NEW position/, /Reconstruct/, /Preserve all unrelated/, /Never print guide/, /previously transparent pixels/]) assert.match(prompt, required);
});
test("reference preparation uses clean base, destination guide and alpha identity cutout", async t => {
  const f = await fixture(t), prepared = await prepareObjectMove(f.source, f.mapBuffer, f.map, f.body);
  assert.deepEqual(prepared.bounds, bounds); assert.equal(prepared.transparent, false);
  const guide = await sharp(prepared.guide).ensureAlpha().raw().toBuffer();
  const at = (x, y) => [...guide.subarray((y * 100 + x) * 4, (y * 100 + x) * 4 + 4)];
  assert.ok(at(15, 15)[1] > at(15, 15)[0], "original is cyan"); assert.ok(at(50, 25)[0] > at(50, 25)[1], "destination is magenta");
  const meta = await sharp(prepared.cutout).metadata(); assert.equal(meta.width, 20); assert.equal(meta.height, 40); assert.equal(meta.hasAlpha, true);
  await assert.rejects(prepareObjectMove(f.source, f.mapBuffer, f.map, { ...f.body, dx: 99 }), /inside/);
});
test("multiple objects share one guide, transparent cutout and rigid translation", async t => {
  const f = await fixture(t, { twoObjects: true }), { objectId, ...body } = f.body;
  const request = { ...body, objectIds: [2, 1], dx: 10 }, prepared = await prepareObjectMove(f.source, f.mapBuffer, f.map, request);
  assert.deepEqual(prepared.bounds, { left: 10, top: 10, right: 60, bottom: 50 });
  const guide = await sharp(prepared.guide).ensureAlpha().raw().toBuffer();
  const at = (x, y) => [...guide.subarray((y * 100 + x) * 4, (y * 100 + x) * 4 + 4)];
  assert.ok(at(15, 15)[1] > at(15, 15)[0]); assert.ok(at(55, 25)[1] > at(55, 25)[0]);
  assert.ok(at(35, 55)[0] > at(35, 55)[1]); assert.ok(at(65, 45)[0] > at(65, 45)[1]);
  const { data, info } = await sharp(prepared.cutout).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 50); assert.equal(info.height, 40);
  for (const [x, y, alpha] of [[5, 5, 255], [45, 15, 255], [30, 15, 0]]) assert.equal(data[(y * 50 + x) * 4 + 3], alpha);
  for (const required of [/exactly 2 selected/, /EVERY selected member/, /relative spacing/, /Do not merge/, /old cast shadows/, /every moved object's cast/, /unselected objects between them/]) assert.match(prepared.prompt, required);
  await assert.rejects(prepareObjectMove(f.source, f.mapBuffer, f.map, { ...request, dx: 50 }), /inside/);
  await Promise.all([f.service.start(request), f.service.start({ ...request, objectIds: [1, 2] })]);
  const job = await terminal(f.service, request.requestId); assert.equal(job.status, "completed", job.error);
  assert.deepEqual(job.request.objectIds, [1, 2]); assert.equal(job.request.objectId, undefined);
  assert.equal(f.calls.submit.length, 1); assert.equal(f.calls.submit[0].num_images, 1); assert.equal(f.calls.upload.length, 3);
  assert.deepEqual(f.calls.history.at(-1).settings.objectIds, [1, 2]);
  const restarted = createObjectMoveService(f.config); await restarted.start(request);
  assert.deepEqual(objectMoveIds((await restarted.inspect(request.requestId)).request), [1, 2]); assert.equal(f.calls.submit.length, 1);
  await assert.rejects(restarted.start({ ...request, objectIds: [1] }), /different settings/);
});
test("group validation rejects ambiguous, missing, duplicate and invisible selections before submission", async t => {
  const f = await fixture(t, { twoObjects: true }), { objectId, ...body } = f.body;
  for (const objectIds of [[], null, "1,2", [1, 1], [0, 1], [1, 33], [1, 2.5], ["1"], Array(33).fill(1)])
    assert.throws(() => validateObjectMove({ ...body, objectIds }));
  assert.throws(() => validateObjectMove({ ...f.body, objectIds: [1, 2] }));
  await assert.rejects(f.service.start({ ...body, objectIds: [1, 3] }), /Choose an object/);
  const mask = Buffer.alloc(8000); for (let y = 10; y < 50; y++) for (let x = 10; x < 30; x++) mask[y * 100 + x] = 255;
  await writeFile(path.join(f.directory, "mask.png"), await sharp(mask, { raw: { ...dimensions, channels: 1 } }).png().toBuffer());
  await assert.rejects(f.service.start({ ...body, objectIds: [1, 2], maskUrl: "/outputs/mask.png" }), /no visible pixels/);
  assert.equal(f.calls.upload.length, 0); assert.equal(f.calls.submit.length, 0);
  const legacy = validateObjectMove(f.body); assert.equal(legacy.objectId, 1); assert.equal(legacy.objectIds, undefined);
  assert.deepEqual(objectMoveIds(legacy), [1]);
});
test("moving bakes appearance and masks only once, preserving placement and other layers", () => {
  const target = { id: "a", url: "/uploads/source.png", name: "Subject", x: 20, y: 30, width: 100, height: 80, rotation: 25, opacity: .8, folderId: "folder", blendMode: "screen", adjustments: { hue: 20 }, maskUrl: "/outputs/mask.png", maskEnabled: true, text: { ...rasterTextDefaults, ...dimensions, content: "hi" } };
  const other = { id: "b" }, result = { url: "/outputs/moved.png", alphaUrl: "/outputs/moved.png", source: objectMoveSource(target) };
  const next = applyObjectMove([target, other], target, result);
  assert.equal(next[1], other); assert.equal(next[0].rotation, 25); assert.equal(next[0].folderId, "folder"); assert.equal(next[0].blendMode, "screen");
  for (const property of ["adjustments", "maskUrl", "maskEnabled", "text"]) assert.equal(next[0][property], undefined);
  assert.equal(target.url, "/uploads/source.png"); assert.ok(target.maskUrl);
  assert.throws(() => applyObjectMove([{ ...target, locked: true }], target, result), /changed/);
  assert.throws(() => applyObjectMove([target], target, { ...result, source: { sourceUrl: "/uploads/other.png" } }), /does not match/);
  assert.throws(() => applyObjectMove([target], target, { ...result, url: "https://foreign/file.png" }), /does not match/);
});
test("requests are idempotent, use documented Fal edit fields and record settled charge", async t => {
  const f = await fixture(t); await Promise.all([f.service.start(f.body), f.service.start(f.body)]);
  const job = await terminal(f.service, f.body.requestId); assert.equal(job.status, "completed", job.error);
  assert.equal(f.calls.submit.length, 1); assert.equal(f.calls.upload.length, 3); assert.deepEqual(f.calls.upload[0], f.source.buffer);
  const input = f.calls.submit[0]; assert.equal(input.num_images, 1); assert.equal(input.resolution, "2K"); assert.equal(input.thinking_level, "high"); assert.equal(input.background, "opaque"); assert.equal(input.output_format, "png"); assert.equal(input.mask_url, undefined);
  assert.equal(input.image_urls.length, 3); assert.equal(f.calls.history.at(-1).cost.amountUsd, .08); assert.equal(f.calls.charge, 1);
  assert.deepEqual(job.result.source, { sourceUrl: f.body.sourceUrl }); assert.equal(job.result.width, 100);
  assert.equal((await sharp(path.join(f.directory, path.basename(job.result.url))).metadata()).hasAlpha, true);
  await f.service.start(f.body); assert.equal(f.calls.submit.length, 1);
  await assert.rejects(f.service.start({ ...f.body, dx: 30 }), /different settings/);
  assert.equal((await readFile(path.join(f.directory, `${f.body.requestId}.json`), "utf8")).includes("fake-key"), false);
});
test("native masks and transparency do not lock moved pixels to the old silhouette", async t => {
  const f = await fixture(t);
  const mask = Buffer.alloc(8000, 0); for (let y = 10; y < 50; y++) for (let x = 10; x < 30; x++) mask[y * 100 + x] = 255;
  await writeFile(path.join(f.directory, "mask.png"), await sharp(mask, { raw: { ...dimensions, channels: 1 } }).png().toBuffer());
  const body = { ...f.body, maskUrl: "/outputs/mask.png", sourceAppearance: { ...dimensions, adjustments: { hue: 30 } } };
  await f.service.start(body); const job = await terminal(f.service, body.requestId); assert.equal(job.status, "completed", job.error);
  assert.equal(f.calls.submit[0].background, "transparent");
  const submitted = await sharp(f.calls.upload[0]).ensureAlpha().raw().toBuffer(); assert.equal(submitted[3], 0); assert.equal(submitted[(15 * 100 + 15) * 4 + 3], 255);
  const saved = await sharp(path.join(f.directory, path.basename(job.result.url))).ensureAlpha().raw().toBuffer();
  assert.equal(saved[(25 * 100 + 50) * 4 + 3], 255, "result alpha is not clipped at the old location");
  assert.deepEqual(job.result.source, objectMoveSource({ url: body.sourceUrl, ...body.sourceAppearance, maskUrl: body.maskUrl }));
});
test("invalid and mismatched requests cannot trigger paid generation", async t => {
  const f = await fixture(t);
  for (const change of [{ sourceUrl: "https://elsewhere/x.png" }, { objectId: 0 }, { dx: 0, dy: 0 }, { dx: Infinity }, { analysisRequestId: "../x" }, { maskUrl: "https://elsewhere/mask.png" }]) assert.throws(() => validateObjectMove({ ...f.body, ...change }));
  await assert.rejects(f.service.start({ ...f.body, objectId: 2 }), /Choose an object/);
  const service = createObjectMoveService({ ...f.config, selectionFor: async () => { throw new Error("wrong project"); } });
  await assert.rejects(service.start(f.body), /wrong project/); f.key(""); await assert.rejects(f.service.start(f.body), /Enable Fal/); assert.equal(f.calls.submit.length, 0);
});
test("uncertain submit never repeats the paid request", async t => {
  const f = await fixture(t, { submitFail: true }); await f.service.start(f.body); assert.equal((await terminal(f.service, f.body.requestId)).status, "uncertain");
  const restarted = createObjectMoveService(f.config); await restarted.inspect(f.body.requestId, { resume: true }); await restarted.start(f.body);
  assert.equal(f.calls.submit.length, 1); assert.equal(f.calls.status, 0);
});
test("a poll reading an old receipt during completion returns the finished move", async t => {
  const f = await fixture(t), historyEntered = Promise.withResolvers(), historyGate = Promise.withResolvers(), readEntered = Promise.withResolvers(), readGate = Promise.withResolvers();
  let holdRead = false;
  t.after(() => { historyGate.resolve(); readGate.resolve(); });
  const service = createObjectMoveService({ ...f.config,
    recordHistory: async entry => { if (entry.status === "completed") { historyEntered.resolve(); await historyGate.promise; } },
    readReceipt: async (...args) => { const text = await readFile(...args); if (holdRead) { holdRead = false; readEntered.resolve(); await readGate.promise; } return text; }
  });
  await service.start(f.body); await historyEntered.promise; holdRead = true;
  const poll = service.inspect(f.body.requestId); await readEntered.promise; historyGate.resolve();
  assert.equal((await terminal(service, f.body.requestId)).status, "completed");
  await new Promise(resolve => setImmediate(resolve)); readGate.resolve();
  assert.equal((await poll).status, "completed"); assert.equal(f.calls.submit.length, 1);
});
test("interrupted saving is passive until Check, then resumes without regeneration", async t => {
  const f = await fixture(t); f.failDownload(true); await f.service.start(f.body); assert.equal((await terminal(f.service, f.body.requestId)).status, "uncertain");
  f.failDownload(false); f.key("different-key"); const restarted = createObjectMoveService(f.config);
  assert.equal((await restarted.inspect(f.body.requestId)).status, "uncertain");
  await restarted.inspect(f.body.requestId, { resume: true }); assert.equal((await terminal(restarted, f.body.requestId)).status, "completed");
  assert.equal(f.calls.submit.length, 1); assert.equal(f.calls.status, 1); assert.equal(f.calls.charge, 0);
});
test("group recovery retains all selected objects and never resubmits", async t => {
  const f = await fixture(t, { twoObjects: true }), { objectId, ...body } = f.body, request = { ...body, objectIds: [1, 2] };
  f.failDownload(true); await f.service.start(request); assert.equal((await terminal(f.service, request.requestId)).status, "uncertain");
  f.failDownload(false); const restarted = createObjectMoveService(f.config);
  assert.deepEqual((await restarted.inspect(request.requestId)).request.objectIds, [1, 2]);
  await restarted.inspect(request.requestId, { resume: true }); assert.equal((await terminal(restarted, request.requestId)).status, "completed");
  assert.equal(f.calls.submit.length, 1);
});
test("poll recovery checks original credentials; upload failures are explicitly unsubmitted", async t => {
  const f = await fixture(t, { waitFail: true }); await f.service.start(f.body); await terminal(f.service, f.body.requestId); f.key("different-key");
  await assert.rejects(f.service.inspect(f.body.requestId, { resume: true }), /original Fal key/);
  const g = await fixture(t, { uploadFail: true }); await g.service.start(g.body); const job = await terminal(g.service, g.body.requestId);
  assert.equal(job.status, "failed"); assert.equal(job.noSubmission, true); assert.equal(g.calls.submit.length, 0);
});
test("unusable generated framing is terminal without changing the original", async t => {
  const f = await fixture(t, { output: await sharp({ create: { width: 50, height: 50, channels: 4, background: "red" } }).png().toBuffer() });
  await f.service.start(f.body); const job = await terminal(f.service, f.body.requestId); assert.equal(job.status, "failed"); assert.match(job.error, /framing/);
  await f.service.inspect(f.body.requestId, { resume: true }); assert.equal(f.calls.submit.length, 1); assert.equal(job.result, undefined);
});
test("Move Object blocks old backends before submission", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json({ routes: { imageObjectSelection: true } }));
  await assert.rejects(objectMoveApi.start({}), e => e.noSubmission && /Restart/.test(e.message)); assert.equal(mock.mock.calls.length, 1);
});
test("multiple-object moves require backend support before any paid POST", async t => {
  let supported = false;
  const mock = t.mock.method(globalThis, "fetch", async url => String(url).endsWith("/api/health") ? Response.json({ routes: { imageObjectSelection: true, imageObjectMove: true, imageObjectMoveMultiSelect: supported } }) : Response.json({ status: "preparing" }));
  await assert.rejects(objectMoveApi.start({ objectIds: [1, 2] }), e => e.noSubmission && /multiple objects/.test(e.message));
  assert.equal(mock.mock.calls.length, 1); supported = true;
  assert.equal((await objectMoveApi.start({ objectIds: [1, 2] })).status, "preparing");
  assert.equal(mock.mock.calls.filter(call => call.arguments[1]?.method === "POST").length, 1);
});
for (const failure of ["network", "HTML", "body read"]) test(`Move Object never replays POST after ${failure}`, async t => {
  const mock = t.mock.method(globalThis, "fetch", async url => {
    if (String(url).endsWith("/api/health")) return Response.json({ routes: { imageObjectSelection: true, imageObjectMove: true } });
    if (failure === "network") throw new Error("lost response");
    if (failure === "body read") return { text: async () => { throw new Error("stream lost"); } };
    return new Response("<html>Gateway timeout</html>", { status: 504 });
  });
  await assert.rejects(objectMoveApi.start({}), /did not resubmit or cancel/); assert.equal(mock.mock.calls.filter(call => call.arguments[1]?.method === "POST").length, 1);
});
