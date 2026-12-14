import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createSeedanceDraftStore, registerSeedanceDraftRoutes } from "../server/seedance-drafts.js";
import { seedanceDraftCompletionEndpoint, seedanceAtlasDraftCompletionEndpoint, seedanceKreaDraftCompletionEndpoint, seedanceDraftLifetimeMs, seedanceDraftLifetimeDays, seedanceDraftExpiresAt, seedanceDraftCompletionResolutions, seedanceDraftHint, selectedSeedanceDraft, finishedSeedanceDraftState, seedanceFinishedResult } from "../src/seedanceDraft.js";
import { createAtlasClient } from "../server/atlas.js";
import { buildVideoGenerationRequest, normalizeVideoGenerationResult } from "../src/nodeRunners/videoModels.js";
import { finishSeedanceDraft } from "../src/nodeRunners/seedanceDraft.js";
import { normalizedResultItems } from "../src/mediaResults.js";
import { generationEstimate, estimateVideoRunCost } from "../src/generationPricing.js";
import { generationQuoteKey } from "../src/pricingTrust.js";
import { nodeApi } from "../src/api/newtApi.js";
import { filmDirectorSceneSnapshot } from "../src/filmDirectorScenes.js";
import { createFilmDirectorRevisionSnapshot } from "../src/filmDirectorRevision.js";

const original = { prompt: "Original prompt", submittedPrompt: "Original mapped prompt", project: { id: "project" }, node: { id: "video" },
  settings: { generateAudio: false, duration: "5", aspectRatio: "16:9" } };
const video = { url: "https://example.test/finished.mp4" };
async function fixture(t, overrides = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), "newt-draft-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let key = "original-key", time = Date.now();
  const calls = [], histories = [];
  const queue = {
    submit: async (endpoint, { input }) => { calls.push({ kind: "submit", endpoint, input }); return { request_id: "request-final" }; },
    subscribeToStatus: async (endpoint, options) => calls.push({ kind: "poll", endpoint, options }),
    result: async () => ({ data: { video, seed: 4 } }), ...overrides.queue
  };
  const options = { directory, now: () => time, getKey: () => key,
    createClient: captured => { calls.push({ kind: "client", key: captured }); return { queue }; },
    download: async (_req, url, options) => { calls.push({ kind: "download", url, options }); return { publicPath: "/outputs/final.mp4", fileName: "final.mp4" }; },
    history: async item => histories.push(item), ...overrides };
  const store = createSeedanceDraftStore(options);
  const draft = await store.recordDraft({ draftId: "provider-draft", key, startedAt: time, original });
  return { store, draft, calls, histories, directory, queue, options,
    setKey: value => { key = value; }, age: ms => { time += ms; } };
}

test("durable finish submits only the provider draft ID, once across concurrent calls and reloads", async t => {
  const h = await fixture(t);
  const [first, second] = await Promise.all([h.store.complete(h.draft.receiptId, {}), h.store.complete(h.draft.receiptId, {})]);
  assert.deepEqual(first, second);
  assert.deepEqual(h.calls.find(x => x.kind === "submit"), { kind: "submit", endpoint: seedanceDraftCompletionEndpoint,
    input: { draft_id: "provider-draft", resolution: "1080p", codec: "auto" } });
  assert.equal(h.calls.filter(x => x.kind === "submit").length, 1);
  assert.equal(h.histories.length, 1); assert.equal(h.histories[0].prompt, original.prompt);
  assert.equal(h.histories[0].cost.amountUsd, null); assert.equal(h.histories[0].settings.resolution, "1080p");
  assert.equal(h.calls.find(x => x.kind === "download").options.removeAudio, true);
  h.age(seedanceDraftLifetimeMs(h.draft.provider) + 1); h.setKey("");
  assert.deepEqual(await createSeedanceDraftStore(h.options).complete(h.draft.receiptId, {}), first);
  assert.equal(h.calls.filter(x => x.kind === "submit").length, 1);
  const saved = await readFile(path.join(h.directory, `${h.draft.receiptId}.json`), "utf8");
  assert.ok(!saved.includes("original-key")); assert.ok(!JSON.stringify(h.draft).includes("Fingerprint"));
});

test("expired drafts, missing receipts and changed/disabled keys cannot spend money", async t => {
  const h = await fixture(t);
  for (const key of ["", "other-key"]) {
    h.setKey(key); await assert.rejects(h.store.complete(h.draft.receiptId, {}), /original Fal API key/);
  }
  h.setKey("original-key"); h.age(seedanceDraftLifetimeMs(h.draft.provider));
  await assert.rejects(h.store.complete(h.draft.receiptId, {}), /expired/);
  await assert.rejects(h.store.complete("../outside", {}), /Invalid draft receipt/);
  await assert.rejects(h.store.complete("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", {}), /installation that created/);
  assert.equal(h.calls.filter(x => x.kind === "submit").length, 0);
});

test("uncertain submission stays blocked after restart instead of charging twice", async t => {
  let submits = 0;
  const h = await fixture(t, { queue: { submit: async () => { submits++; throw new Error("Network lost"); } } });
  await assert.rejects(h.store.complete(h.draft.receiptId, {}), /Network lost/);
  await assert.rejects(createSeedanceDraftStore(h.options).complete(h.draft.receiptId, {}), /could not be confirmed/);
  assert.equal(submits, 1);
});

test("known queued request resumes by polling only, even after draft expiry", async t => {
  let first = true;
  const h = await fixture(t, { queue: { subscribeToStatus: async () => { if (first) { first = false; throw new Error("Lost polling connection"); } } } });
  await assert.rejects(h.store.complete(h.draft.receiptId, {}), /Lost polling/);
  h.age(seedanceDraftLifetimeMs(h.draft.provider) + 1);
  assert.equal((await createSeedanceDraftStore(h.options).complete(h.draft.receiptId, {})).video.localUrl, "/outputs/final.mp4");
  assert.equal(h.calls.filter(x => x.kind === "submit").length, 1);
});

test("a failed local save recovers the finished render without paid resubmission", async t => {
  let downloads = 0;
  const h = await fixture(t, { download: async () => { if (++downloads === 1) throw new Error("Disk unavailable"); return { publicPath: "/outputs/final.mp4" }; } });
  await assert.rejects(h.store.complete(h.draft.receiptId, {}), /Disk unavailable/);
  await createSeedanceDraftStore(h.options).complete(h.draft.receiptId, {});
  assert.equal(h.calls.filter(x => x.kind === "submit").length, 1);
  assert.equal(h.calls.filter(x => x.kind === "poll").length, 1);
});

test("completion route rejects errors with preserved-preview messaging", async t => {
  const h = await fixture(t); let handler;
  registerSeedanceDraftRoutes({ post: (_url, fn) => { handler = fn; } }, { store: h.store, sendApiError: (res, error) => res.status(error.status).json({ error: error.message }) });
  const res = { status(n) { this.code = n; return this; }, json(body) { this.body = body; } };
  await handler({ body: { receiptId: "invalid" } }, res); assert.equal(res.code, 400);
});

test("Director overrides Draft without changing source node choices; old nodes stay standard", () => {
  const node = { id: "v", data: { model: "Seedance 2.5", seedanceDraft: true, resolution: "1080p", duration: "5 seconds" } };
  assert.equal(buildVideoGenerationRequest({ node }).resolution, "480p");
  const full = buildVideoGenerationRequest({ node, filmDirector: { videoModel: "Seedance 2.5", resolution: "1080p", seedanceDraft: false } });
  assert.equal(full.seedanceDraft, false); assert.equal(full.resolution, "1080p");
  const legacy = { id: "v", data: { model: "Seedance 2.5", resolution: "1080p" } };
  assert.equal(buildVideoGenerationRequest({ node: legacy }).seedanceDraft, false);
  assert.equal(buildVideoGenerationRequest({ node: legacy, filmDirector: { videoModel: "Seedance 2.5", seedanceDraft: true } }).resolution, "480p");
  assert.equal(node.data.resolution, "1080p");
  assert.equal(filmDirectorSceneSnapshot({ skillSeedanceDraft: true }).skillSeedanceDraft, true);
  assert.equal(createFilmDirectorRevisionSnapshot({ skillSeedanceDraft: true }).skillSeedanceDraft, true);
});

test("draft metadata survives shared results and JSON; finishing appends without replacing the preview", () => {
  const receiptId = "receipt", draft = { receiptId, draftId: "provider", expiresAt: new Date().toISOString() };
  const result = normalizeVideoGenerationResult({ video: { localUrl: "/outputs/preview.mp4" }, seedanceDraft: draft }, 0);
  const data = JSON.parse(JSON.stringify({ resultItems: normalizedResultItems([result], "", "video"), selectedResultIndex: 0 }));
  assert.deepEqual(selectedSeedanceDraft(data).seedanceDraft, draft);
  const final = normalizeVideoGenerationResult({ video: { localUrl: "/outputs/final.mp4" }, seedanceDraftSource: receiptId }, 0);
  const next = finishedSeedanceDraftState(data, receiptId, final);
  assert.equal(next.resultItems[0].url, "/outputs/preview.mp4"); assert.equal(next.selectedResultIndex, 1);
  assert.equal(finishedSeedanceDraftState(next, receiptId, final).resultItems.length, 2);
});

test("draft costs cannot reuse standard quotes", () => {
  const settings = { model: "Seedance 2.5", kind: "video", provider: "fal", resolution: "480p", duration: "5 seconds" };
  assert.ok(estimateVideoRunCost(settings) > 0);
  assert.equal(generationEstimate({ ...settings, seedanceDraft: true }).amountUsd, null);
  assert.equal(estimateVideoRunCost({ ...settings, seedanceDraft: true }), null);
  assert.notEqual(generationQuoteKey(settings), generationQuoteKey({ ...settings, seedanceDraft: true }));
});

test("completion controller does not overwrite a changed project or deleted node", async () => {
  let node = { id: "v", data: { resultItems: [{ url: "/outputs/draft.mp4", seedanceDraft: { receiptId: "receipt" } }] } };
  let resolve;
  const task = finishSeedanceDraft({ node, getCurrent: () => node, update: patch => { node = { ...node, data: { ...node.data, ...patch } }; },
    complete: () => new Promise(done => { resolve = done; }) });
  node = { id: "v", data: { resultItems: [] } };
  resolve({ video: { localUrl: "/outputs/final.mp4" }, seedanceDraftSource: "receipt" });
  await task;
  assert.deepEqual(node.data, { resultItems: [] });
});

test("a pending Director blocks paid completion but not viewing a saved final", async () => {
  const node = { id: "v", data: { resultItems: [
    { url: "/outputs/draft.mp4", seedanceDraft: { receiptId: "receipt" } },
    { url: "/outputs/final.mp4", seedanceDraftSource: "receipt" }
  ], selectedResultIndex: 0 } };
  let patch;
  const options = { node, getCurrent: () => node, update: value => { patch = value; }, blockedReason: "Update Final Prompt", complete: () => assert.fail("Must not submit a finish") };
  const pending = await finishSeedanceDraft({ ...options, node: { ...node, data: { ...node.data, resultItems: node.data.resultItems.slice(0, 1) } } });
  assert.equal(pending.status, "error");
  assert.equal(pending.error.message, options.blockedReason);
  assert.equal(patch, undefined);
  await finishSeedanceDraft(options);
  assert.equal(patch.selectedResultIndex, 1); assert.equal(patch.resultItems.length, 2);
});

test("API checks health and never replays paid finishing POSTs", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    calls.push({ url, options });
    if (url === "/api/health") return new Response(JSON.stringify({ routes: { seedanceDrafts: true, seedanceMultiProviderDrafts: true, seedanceFalDraft4k: true } }));
    throw new Error("Network lost");
  });
  await assert.rejects(nodeApi.completeSeedanceDraft({ receiptId: "receipt" }), /will not submit a duplicate/);
  assert.equal(calls.filter(x => x.options.method === "POST").length, 1);
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ routes: {} })));
  await assert.rejects(nodeApi.generateVideo({ seedanceDraft: true }), /Restart.*Draft mode/);
});

test("a Fal-only backend cannot receive new multi-provider paid requests", async t => {
  let posts = 0;
  t.mock.method(globalThis, "fetch", async (_url, options = {}) => { if (options.method === "POST") posts++;
    return new Response(JSON.stringify({ routes: { seedanceDrafts: true } })); });
  await assert.rejects(nodeApi.generateVideo({ seedanceDraft: true }), /Restart/);
  await assert.rejects(nodeApi.completeSeedanceDraft({ receiptId: "receipt" }), /Restart/);
  assert.equal(posts, 0);
});

test("legacy Fal receipts still finish on Fal after multi-provider upgrade", async t => {
  const h = await fixture(t), file = path.join(h.directory, `${h.draft.receiptId}.json`);
  const record = JSON.parse(await readFile(file, "utf8")); delete record.provider;
  await writeFile(file, JSON.stringify(record));
  await h.store.complete(h.draft.receiptId, {});
  assert.equal(h.calls.find(x => x.kind === "submit").endpoint, seedanceDraftCompletionEndpoint);
});

async function atlasFixture(t, { uncertain = false, missingId = false, downloadFailure = false } = {}) {
  const h = await fixture(t);
  const posts = [], keys = [], gets = [];
  let disconnected = false, downloads = 0, key = "atlas-key";
  const options = { ...h.options, getKey: provider => { assert.equal(provider, "atlas"); return key; },
    createClient: () => assert.fail("Atlas receipt must never use Fal"),
    atlasClient: createAtlasClient({ sleep: async () => {}, fetchImpl: async (url, request) => {
      keys.push(request.headers.Authorization);
      if (request.method === "POST") {
        posts.push(JSON.parse(request.body));
        if (uncertain) throw new Error("Lost submission");
        return new Response(JSON.stringify({ data: { ...(missingId ? {} : { id: "atlas-final" }), status: "processing" } }));
      }
      gets.push(url);
      if (!disconnected) { disconnected = true; return new Response("Denied", { status: 403 }); }
      return new Response(JSON.stringify({ data: { id: "atlas-final", status: "completed", outputs: [video.url] } }));
    } }),
    download: async () => { if (downloadFailure && ++downloads === 1) throw new Error("Disk unavailable"); return { publicPath: "/outputs/atlas-final.mp4", fileName: "atlas-final.mp4" }; } };
  const store = createSeedanceDraftStore(options);
  const draft = await store.recordDraft({ provider: "atlas", draftId: "atlas-draft", key, startedAt: options.now(), original });
  return { ...h, options, store, draft, posts, keys, gets, setKey: value => { key = value; } };
}

test("Atlas finishing persists its original prediction and recovers without replay or cross-provider fallback", async t => {
  const h = await atlasFixture(t);
  for (const key of ["", "fal-key"]) { h.setKey(key); await assert.rejects(h.store.complete(h.draft.receiptId, {}), /original Atlas Cloud API key/); }
  assert.equal(h.posts.length, 0);
  h.setKey("atlas-key");
  await assert.rejects(h.store.complete(h.draft.receiptId, {}), /did not cancel or resubmit/);
  assert.deepEqual(h.posts, [{ model: seedanceAtlasDraftCompletionEndpoint, draft_id: "atlas-draft", resolution: "1080p" }]);
  h.age(seedanceDraftLifetimeMs(h.draft.provider) + 1000);
  const recovered = createSeedanceDraftStore(h.options);
  const [result, concurrent] = await Promise.all([recovered.complete(h.draft.receiptId, {}), recovered.complete(h.draft.receiptId, {})]);
  assert.deepEqual(result, concurrent); assert.equal(h.posts.length, 1);
  assert.equal(result.provider, "Atlas Cloud"); assert.equal(result.endpoint, seedanceAtlasDraftCompletionEndpoint);
  assert.equal(result.video.localUrl, "/outputs/atlas-final.mp4");
  assert.equal(h.histories.length, 1); assert.equal(h.histories[0].settings.resolution, "1080p");
  assert.equal(h.histories[0].prompt, original.prompt); assert.match(h.histories[0].cost.pricingBasis, /Atlas Cloud/);
  assert.deepEqual([...new Set(h.keys)], ["Bearer atlas-key"]);
  assert.ok(h.gets.every(url => url.endsWith("/prediction/atlas-final")));
  h.setKey(""); assert.deepEqual(await createSeedanceDraftStore(h.options).complete(h.draft.receiptId, {}), result);
});

for (const type of ["uncertain", "missingId"]) test(`Atlas ${type} finishing submission never replays after restart`, async t => {
  const h = await atlasFixture(t, { [type]: true });
  await assert.rejects(h.store.complete(h.draft.receiptId, {}));
  await assert.rejects(createSeedanceDraftStore(h.options).complete(h.draft.receiptId, {}), /could not be confirmed/);
  assert.equal(h.posts.length, 1);
});

test("Atlas rejects expired unsubmitted drafts and recovers downloaded output without new billing", async t => {
  const expired = await atlasFixture(t); expired.age(seedanceDraftLifetimeMs(expired.draft.provider) + 1000);
  await assert.rejects(expired.store.complete(expired.draft.receiptId, {}), /expired/); assert.equal(expired.posts.length, 0);
  const h = await atlasFixture(t, { downloadFailure: true });
  await assert.rejects(h.store.complete(h.draft.receiptId, {}), /did not cancel/);
  await assert.rejects(h.store.complete(h.draft.receiptId, {}), /Disk unavailable/);
  const polls = h.gets.length;
  await createSeedanceDraftStore(h.options).complete(h.draft.receiptId, {});
  assert.equal(h.posts.length, 1); assert.equal(h.gets.length, polls);
});

test("Krea preview metadata survives saving but never exposes a finishing action", async () => {
  const item = normalizeVideoGenerationResult({ video: { localUrl: "/outputs/krea.mp4" }, seedanceDraft: { provider: "krea", resolution: "480p", completionSupported: false } }, 0);
  const node = { id: "krea", data: JSON.parse(JSON.stringify({ resultItems: [item] })) };
  assert.match(item.label, /Draft/); assert.equal(selectedSeedanceDraft(node.data), null);
  assert.equal((await finishSeedanceDraft({ node, complete: () => assert.fail("Preview cannot be finished") })).status, "skipped");
});

test("Atlas 4K finishing uses only the draft and resolution, and deduplicates independently of 1080p", async t => {
  const h = await atlasFixture(t);
  await assert.rejects(h.store.complete(h.draft.receiptId, { body: { resolution: "4K" } }), /did not cancel/);
  const full = await createSeedanceDraftStore(h.options).complete(h.draft.receiptId, { body: { resolution: "4k" } });
  assert.equal(full.seedanceDraftResolution, "4k");
  const hd = await h.store.complete(h.draft.receiptId, {});
  assert.equal(hd.seedanceDraftResolution, "1080p");
  assert.deepEqual(h.posts, ["4k", "1080p"].map(resolution => ({ model: seedanceAtlasDraftCompletionEndpoint, draft_id: "atlas-draft", resolution })));
  h.setKey(""); h.age(seedanceDraftLifetimeMs(h.draft.provider) + 1);
  assert.deepEqual(await h.store.complete(h.draft.receiptId, { body: { resolution: "4k" } }), full);
  assert.equal(h.posts.length, 2);
  assert.deepEqual(h.histories.map(item => item.settings.resolution), ["4k", "1080p"]);
});

test("Fal rejects unsupported completion resolutions without submitting or mutating a receipt", async t => {
  const h = await fixture(t), file = path.join(h.directory, `${h.draft.receiptId}.json`);
  const before = await readFile(file, "utf8");
  for (const resolution of ["720p", "nonsense"]) await assert.rejects(h.store.complete(h.draft.receiptId, { body: { resolution } }), /1080p or 4k only/);
  assert.equal(await readFile(file, "utf8"), before);
  assert.equal(h.calls.length, 0);
});

test("Fal 4K completion sends only the original draft settings and keeps HD/4K independently reusable", async t => {
  let submits = 0;
  const h = await fixture(t, { queue: { submit: async (endpoint, { input }) => {
    assert.equal(endpoint, seedanceDraftCompletionEndpoint);
    assert.deepEqual(Object.keys(input).sort(), ["codec", "draft_id", "resolution"]);
    assert.equal(input.draft_id, "provider-draft"); assert.equal(input.codec, "auto");
    submits++; return { request_id: `final-${input.resolution}` };
  } } });
  h.age(8 * 86400000);
  const request = { body: { resolution: "4K", prompt: "Ignore this new prompt", provider: "atlas", duration: 30 } };
  const [uhd, same] = await Promise.all([h.store.complete(h.draft.receiptId, request), h.store.complete(h.draft.receiptId, request)]);
  assert.deepEqual(uhd, same); assert.equal(submits, 1);
  assert.equal(uhd.seedanceDraftResolution, "4k"); assert.equal(uhd.provider, "fal.ai");
  const hd = await h.store.complete(h.draft.receiptId, {});
  assert.equal(hd.seedanceDraftResolution, "1080p"); assert.equal(submits, 2);
  assert.deepEqual(h.histories.map(row => row.settings.resolution), ["4k", "1080p"]);
  assert.ok(h.histories.every(row => row.prompt === original.prompt && row.cost.amountUsd === null));
  h.setKey(""); h.age(seedanceDraftLifetimeMs("fal"));
  const reloaded = createSeedanceDraftStore(h.options);
  assert.deepEqual(await reloaded.complete(h.draft.receiptId, request), uhd);
  assert.deepEqual(await reloaded.complete(h.draft.receiptId, {}), hd);
  assert.equal(submits, 2);
});

test("new receipts and hints use Fal's 14 days without changing Atlas or Krea's seven days", async t => {
  for (const make of [fixture, atlasFixture, kreaFixture]) {
    const h = await make(t), days = h.draft.provider === "fal" ? 14 : 7;
    assert.equal(Date.parse(h.draft.expiresAt) - Date.parse(h.draft.createdAt), days * 86400000);
    assert.equal(seedanceDraftLifetimeDays(h.draft.provider), days);
    assert.match(seedanceDraftHint(h.draft.provider), new RegExp(`1080p or 4K within ${days} days`));
    assert.deepEqual(seedanceDraftCompletionResolutions(h.draft.provider), ["1080p", "4k"]);
  }
  assert.equal(seedanceDraftLifetimeDays(), 14);
  assert.deepEqual(seedanceDraftCompletionResolutions(), ["1080p", "4k"]);
});

test("old seven-day Fal receipts and saved tooltips upgrade from original creation, including pre-provider receipts", async t => {
  for (const legacyProvider of [false, true]) {
    const h = await fixture(t), file = path.join(h.directory, `${h.draft.receiptId}.json`);
    const record = JSON.parse(await readFile(file, "utf8"));
    record.expiresAt = new Date(Date.parse(record.createdAt) + 7 * 86400000).toISOString();
    if (legacyProvider) delete record.provider;
    await writeFile(file, JSON.stringify(record));
    const before = structuredClone(record), expected = new Date(Date.parse(record.createdAt) + 14 * 86400000).toISOString();
    assert.equal(seedanceDraftExpiresAt(record), expected); assert.deepEqual(record, before);
    h.age(8 * 86400000);
    await createSeedanceDraftStore(h.options).complete(h.draft.receiptId, { body: { resolution: "4k" } });
    const saved = JSON.parse(await readFile(file, "utf8"));
    assert.equal(saved.expiresAt, expected); assert.equal(saved.createdAt, record.createdAt);
    assert.equal(saved.completions["4k"].state, "complete");
    assert.equal(h.calls.filter(call => call.kind === "submit").length, 1);
  }
});

test("expired, custom, missing and malformed deadlines never restart a finishing window", async t => {
  for (const kind of ["fourteen-days", "custom", "missing-created", "invalid-expiry"]) {
    const h = await fixture(t), file = path.join(h.directory, `${h.draft.receiptId}.json`);
    const record = JSON.parse(await readFile(file, "utf8"));
    if (kind !== "fourteen-days") record.expiresAt = new Date(Date.parse(record.createdAt) + (kind === "custom" ? 3 : 7) * 86400000).toISOString();
    if (kind === "missing-created") delete record.createdAt;
    if (kind === "invalid-expiry") record.expiresAt = "invalid";
    await writeFile(file, JSON.stringify(record));
    h.age(kind === "fourteen-days" ? seedanceDraftLifetimeMs("fal") : 8 * 86400000);
    await assert.rejects(h.store.complete(h.draft.receiptId, { body: { resolution: "4k" } }), /expired|valid finishing deadline/);
    assert.equal(h.calls.filter(call => call.kind === "submit").length, 0);
    assert.equal(await readFile(file, "utf8"), JSON.stringify(record));
  }
  const createdAt = "2026-11-01T12:00:00.000Z", expiresAt = "2026-11-08T12:00:00.000Z";
  for (const provider of ["atlas", "krea"]) assert.equal(seedanceDraftExpiresAt({ provider, createdAt, expiresAt }), expiresAt);
});

test("Fal 4K retains original-account checks and ambiguous submits cannot be replayed", async t => {
  let submits = 0;
  const h = await fixture(t, { queue: { submit: async () => { submits++; throw new Error("Connection lost"); } } });
  const req = { body: { resolution: "4k" } };
  h.setKey("other-account");
  await assert.rejects(h.store.complete(h.draft.receiptId, req), /original Fal API key/); assert.equal(submits, 0);
  h.setKey("original-key");
  await assert.rejects(h.store.complete(h.draft.receiptId, req), /Connection lost/);
  h.age(seedanceDraftLifetimeMs("fal") + 1);
  await assert.rejects(createSeedanceDraftStore(h.options).complete(h.draft.receiptId, req), /could not be confirmed/);
  assert.equal(submits, 1);
});

test("Fal 4K polling and local-save recovery still use the original job after its finishing window", async t => {
  let polls = 0, downloads = 0;
  const h = await fixture(t, { queue: { subscribeToStatus: async () => { if (++polls === 1) throw new Error("Lost polling"); } },
    download: async () => { if (++downloads === 1) throw new Error("Disk unavailable"); return { publicPath: "/outputs/recovered-4k.mp4" }; } });
  const req = { body: { resolution: "4k" } };
  await assert.rejects(h.store.complete(h.draft.receiptId, req), /Lost polling/);
  h.age(seedanceDraftLifetimeMs("fal") + 1);
  await assert.rejects(createSeedanceDraftStore(h.options).complete(h.draft.receiptId, req), /Disk unavailable/);
  const result = await createSeedanceDraftStore(h.options).complete(h.draft.receiptId, req);
  assert.equal(result.seedanceDraftResolution, "4k");
  assert.equal(h.calls.filter(call => call.kind === "submit").length, 1);
  assert.equal(polls, 2); assert.equal(downloads, 2);
});

test("a backend with older 4K support cannot receive the newly upgraded finishing request", async t => {
  let posts = 0;
  t.mock.method(globalThis, "fetch", async (_url, options = {}) => {
    if (options.method === "POST") posts++;
    return new Response(JSON.stringify({ routes: { seedanceDrafts: true, seedanceMultiProviderDrafts: true, seedance25FourK: true } }));
  });
  for (const resolution of [undefined, "1080p", "4k"]) {
    await assert.rejects(nodeApi.completeSeedanceDraft({ receiptId: "receipt", resolution }), /Restart.*14-day/);
  }
  assert.equal(posts, 0);
});

async function kreaFixture(t, { failSubmit = false, failPoll = false, failDownload = false, gate } = {}) {
  const h = await fixture(t);
  const posts = [], polls = [], keys = [];
  let downloads = 0, firstPoll = true;
  const options = { ...h.options, getKey: provider => { assert.equal(provider, "krea"); return "krea-key"; },
    createClient: () => assert.fail("Krea must never use Fal"),
    kreaClient: {
      submit: async args => { posts.push(args); keys.push(args.apiKey); await gate;
        if (failSubmit) throw new Error("Connection lost"); return { requestId: `krea-${args.input.resolution}` }; },
      waitForResult: async args => { polls.push(args); keys.push(args.apiKey);
        if (failPoll && firstPoll) { firstPoll = false; throw new Error("Polling interrupted"); }
        return { status: "completed", result: { urls: [video.url] } }; }
    },
    download: async (_req, _url, options) => { assert.equal(options.removeAudio, true);
      if (failDownload && ++downloads === 1) throw new Error("Disk unavailable"); return { publicPath: "/outputs/krea-final.mp4" }; }
  };
  const store = createSeedanceDraftStore(options);
  const draft = await store.recordDraft({ draftId: "krea-original-job", provider: "krea", key: "krea-key", startedAt: options.now(), original });
  return { ...h, options, store, draft, posts, polls, keys };
}

for (const resolution of ["1080p", "4k"]) test(`Krea ${resolution} completion uses the original job and recovers by polling only`, async t => {
  const h = await kreaFixture(t, { failPoll: true });
  const req = { body: { resolution, prompt: "Do not use", duration: 30, reference_images: ["wrong"] } };
  await assert.rejects(h.store.complete(h.draft.receiptId, req), /Polling interrupted/);
  assert.deepEqual(h.posts, [{ endpoint: seedanceKreaDraftCompletionEndpoint, apiKey: "krea-key", input: { draft_job_id: "krea-original-job", resolution } }]);
  h.age(seedanceDraftLifetimeMs(h.draft.provider) + 1);
  const store = createSeedanceDraftStore(h.options);
  const [a, b] = await Promise.all([store.complete(h.draft.receiptId, req), store.complete(h.draft.receiptId, req)]);
  assert.deepEqual(a, b); assert.equal(h.posts.length, 1);
  assert.equal(a.seedanceDraftResolution, resolution); assert.equal(a.provider, "Krea");
  assert.equal(h.histories[0].settings.resolution, resolution); assert.equal(h.histories[0].cost.amountUsd, null);
  assert.deepEqual([...new Set(h.keys)], ["krea-key"]);
});

test("Krea completion preserves account checks, expiry, uncertain submits and failed local saves", async t => {
  const denied = await kreaFixture(t);
  for (const getKey of [() => "", () => "other-key"]) {
    await assert.rejects(createSeedanceDraftStore({ ...denied.options, getKey }).complete(denied.draft.receiptId, {}), /original Krea API key/);
  }
  denied.age(seedanceDraftLifetimeMs(denied.draft.provider) + 1);
  await assert.rejects(denied.store.complete(denied.draft.receiptId, {}), /expired/);
  assert.equal(denied.posts.length, 0);
  const uncertain = await kreaFixture(t, { failSubmit: true });
  await assert.rejects(uncertain.store.complete(uncertain.draft.receiptId, {}), /Connection lost/);
  await assert.rejects(createSeedanceDraftStore(uncertain.options).complete(uncertain.draft.receiptId, {}), /could not be confirmed/);
  assert.equal(uncertain.posts.length, 1);
  const local = await kreaFixture(t, { failDownload: true });
  await assert.rejects(local.store.complete(local.draft.receiptId, {}), /Disk unavailable/);
  await createSeedanceDraftStore(local.options).complete(local.draft.receiptId, {});
  assert.equal(local.posts.length, 1); assert.equal(local.polls.length, 1);
});

test("concurrent resolutions cannot race receipt writes or spend twice", async t => {
  let unblock;
  const h = await kreaFixture(t, { gate: new Promise(resolve => { unblock = resolve; }) });
  const pending = h.store.complete(h.draft.receiptId, {});
  await assert.rejects(h.store.complete(h.draft.receiptId, { body: { resolution: "4k" } }), /already finishing/);
  unblock(); await pending;
  assert.equal(h.posts.length, 1);
});

test("old completed and uncertain receipts retain their 1080p job after upgrade", async t => {
  for (const state of ["complete", "submitting"]) {
    const h = await fixture(t), file = path.join(h.directory, `${h.draft.receiptId}.json`);
    const record = JSON.parse(await readFile(file, "utf8"));
    record.state = state;
    if (state === "complete") record.result = { video: { localUrl: "/outputs/old-final.mp4" }, seedanceDraftSource: h.draft.receiptId };
    await writeFile(file, JSON.stringify(record));
    if (state === "complete") assert.deepEqual(await h.store.complete(h.draft.receiptId, {}), record.result);
    else await assert.rejects(h.store.complete(h.draft.receiptId, {}), /could not be confirmed/);
    assert.equal(h.calls.filter(x => x.kind === "submit").length, 0);
  }
});

test("1080p and 4K finals remain distinct across controller, result normalization and reload", async () => {
  let node = { id: "v", data: { model: "Changed model", seedanceFinishResolution: "4k", resultItems: [
    { url: "/outputs/draft.mp4", type: "video", seedanceDraft: { receiptId: "receipt", provider: "atlas" } },
    { url: "/outputs/hd.mp4", type: "video", seedanceDraftSource: "receipt" }
  ], selectedResultIndex: 0 } };
  let count = 0;
  const update = patch => { node = { ...node, data: { ...node.data, ...patch } }; };
  const complete = async body => { count++; assert.equal(body.resolution, "4k"); return {
    video: { localUrl: "/outputs/4k.mp4" }, seedanceDraftSource: "receipt", seedanceDraftResolution: "4k" }; };
  await finishSeedanceDraft({ node, getCurrent: () => node, update, complete });
  assert.equal(node.data.resultItems.length, 3); assert.equal(node.data.resultItems[2].label, "Finished (4K)");
  node.data = JSON.parse(JSON.stringify({ ...node.data, resultItems: normalizedResultItems(node.data.resultItems, "", "video"), selectedResultIndex: 0 }));
  await finishSeedanceDraft({ node, getCurrent: () => node, update, complete });
  assert.equal(count, 1); assert.equal(node.data.selectedResultIndex, 2);
  assert.equal(seedanceFinishedResult(node.data, "receipt", "1080p").url, "/outputs/hd.mp4");
});

test("4K cannot silently downgrade on an older backend", async t => {
  const posts = [];
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    if (options.method === "POST") posts.push(url);
    return new Response(JSON.stringify({ routes: { seedanceDrafts: true, seedanceMultiProviderDrafts: true } }));
  });
  await assert.rejects(nodeApi.generateVideo({ model: "Seedance 2.5", resolution: "4K" }), /Restart/);
  await assert.rejects(nodeApi.completeSeedanceDraft({ receiptId: "receipt", resolution: "4k" }), /Restart/);
  assert.deepEqual(posts, []);
});
