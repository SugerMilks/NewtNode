import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { nanoBananaVectorModel as model, nanoBananaVectorEndpoint as endpoint, nanoBananaVectorProviderInput, nanoBananaVectorRatios, validateNanoBananaVectorRequest } from "../src/nanoBananaVector.js";
import { vectorModels, vectorDefaults, normalizeVectorData, buildVectorRequest, buildVectorBatchRequests, vectorGenerationCost } from "../src/ideogramVector.js";
import { vectorDesignLook } from "../src/vectorDesignLooks.js";
import { ideogramVectorApi } from "../src/api/newtApi.js";
import { createIdeogramVectorService } from "../server/ideogram-vector.js";
import { mixedVectorFixture } from "./fixtures/mixedVector.js";

const data = patch => normalizeVectorData({ ...vectorDefaults(), vectorModel: model, prompt: "A layered studio poster", ...patch });
const request = patch => ({ ...buildVectorRequest(data()), requestId: randomUUID(), ...patch });

test("Nano Banana is additive, retains references/batches/looks, and does not change defaults or conversion", () => {
  assert.deepEqual(vectorModels, ["Ideogram Vector", "OpenAI Image 2.6 Sunburst", "OpenAI Image 2.6 Flare", model]);
  assert.equal(vectorDefaults().vectorModel, "OpenAI Image 2.6 Flare");
  assert.equal(normalizeVectorData({}).vectorModel, "Ideogram Vector");
  assert.equal(data({ vectorMode: "vectorize" }).vectorModel, "Ideogram Vector");
  const image = { url: "/uploads/reference.png", label: "Reference" };
  const settings = data({ seed: "2147483647", batchCount: "6", vectorResolution: "4K", vectorThinkingLevel: "high", fontReference: { ...image, enabled: true }, lettering: "STUDIO", palette: "cyan and yellow" });
  const batch = buildVectorBatchRequests(settings, { images: [image], moodBoards: [image] });
  assert.deepEqual(batch.map(item => item.seed), [2147483647, 0, 1, 2, 3, 4]);
  assert.equal(batch[0].images.length, 3);
  assert.match(batch[0].prompt, /STUDIO/); assert.match(batch[0].prompt, /cyan and yellow/); assert.match(batch[0].prompt, /Mood Board/i);
  const restored = normalizeVectorData(JSON.parse(JSON.stringify(settings)));
  const look = vectorDesignLook(restored);
  assert.equal(look.vectorResolution, "4K"); assert.equal(look.vectorThinkingLevel, "high");
  assert.equal(look.vectorModel, model); assert.equal(look.prompt, undefined);
  assert.equal(vectorGenerationCost({ model, batchCount: "6" }, { medium: 0 }).amountUsd, null);
});

test("Nano Banana uses only the documented SVG-layering fields and rejects unsupported settings", () => {
  for (const aspectRatio of nanoBananaVectorRatios) {
    const input = nanoBananaVectorProviderInput(request({ aspectRatio, seed: 0 }));
    assert.equal(input.aspect_ratio, aspectRatio); assert.equal(input.seed, 0);
    assert.equal(input.resolution, "2K"); assert.equal(input.thinking_level, "medium"); assert.equal(input.sync_mode, false);
    assert.match(input.system_prompt, /base64 PNG or JPEG/);
    for (const key of ["quality", "num_images", "output_format", "svg_model", "background", "reasoning_effort"]) assert.equal(input[key], undefined);
  }
  for (const patch of [{ resolution: "8K" }, { thinkingLevel: "low" }, { mode: "vectorize" }, { aspectRatio: "1:3" }, { images: [{ url: "https://example.com/image.png" }] }, { images: Array(6).fill({ url: "/uploads/a.png" }) }, { prompt: "ab" }, { prompt: "x".repeat(50001) }, { seed: -1 }, { seed: true }])
    assert.throws(() => validateNanoBananaVectorRequest(request(patch)), { status: 400 });
  assert.throws(() => nanoBananaVectorProviderInput(request({ images: [{ url: "/uploads/a.png" }] })), /Every SVG reference/);
});

test("Nano Banana health gating blocks old servers and never retries a paid POST", async t => {
  let enabled = false, posts = 0;
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    if (url.endsWith("/api/health")) return Response.json({ routes: { ideogramVector: true, gptImage26Vector: true, nanoBanana3Vector: enabled } });
    if (options.method === "POST") posts++;
    throw new Error("Lost response");
  });
  await assert.rejects(ideogramVectorApi.generate(request()), error => error.noSubmission === true);
  assert.equal(posts, 0);
  enabled = true;
  await assert.rejects(ideogramVectorApi.generate(request()), /did not resubmit or cancel/);
  assert.equal(posts, 1);
});

async function setup(t, overrides = {}) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "newt-nano-vector-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const svg = await mixedVectorFixture(), calls = [], saved = [], history = [], uploads = [];
  const result = { requestId: "provider-job", data: { svg: { url: "https://v3.fal.media/layers.svg", content_type: "image/svg+xml" }, preview_image: { url: "https://v3.fal.media/preview.png" } } };
  const deps = { directory, getKey: () => "fixture-only-key", clientFor: (_key, selectedEndpoint) => { assert.equal(selectedEndpoint, endpoint); return { queue: { status: async () => ({ status: "COMPLETED" }), result: async () => result } }; },
    readSource: async () => ({ buffer: await sharp({ create: { width: 32, height: 32, channels: 4, background: "cyan" } }).png().toBuffer() }),
    uploadImage: async image => { uploads.push(image); return "https://v3.fal.media/reference.png"; },
    subscribe: async (selectedEndpoint, options) => { calls.push({ endpoint: selectedEndpoint, input: options.input }); options.onEnqueue("provider-job"); return result; },
    readGenerated: async url => { assert.equal(url, result.data.svg.url); return Buffer.from(svg); },
    save: async (_context, artwork) => { saved.push(artwork); return { url: "/outputs/new.png", svgUrl: "/outputs/new.svg", bytes: artwork.png.length }; },
    recordHistory: async entry => history.push(entry), ...overrides };
  return { deps, service: createIdeogramVectorService(deps), directory, calls, saved, history, uploads };
}

test("Nano Banana saves the SVG output (never the preview), references, mixed metadata and unknown cost", async t => {
  const f = await setup(t), body = request({ images: [{ url: "/uploads/ref.png", label: "Reference" }], seed: 17 });
  const result = await f.service.start(body);
  assert.equal(result.status, "completed"); assert.equal(result.item.model, model); assert.equal(result.item.vectorFormat, "mixed-svg");
  assert.equal(result.item.rasterCount, 1); assert.equal(result.item.cost.amountUsd, null); assert.equal(result.item.vectorSettings.seed, 17);
  assert.match(result.warning, /local fonts/); assert.equal(f.uploads.length, 1); assert.equal(f.calls[0].endpoint, endpoint);
  assert.deepEqual(f.calls[0].input.image_urls, ["https://v3.fal.media/reference.png"]);
  assert.match(f.saved[0].svg, /data:image\/png;base64/); assert.doesNotMatch(f.saved[0].svg, /fonts.googleapis/);
  assert.equal(f.saved[0].embeddedImages, undefined);
  assert.equal(f.history[0].modelName, model); assert.equal(f.history[0].cost.amountUsd, null);
  assert.deepEqual(await createIdeogramVectorService(f.deps).inspect(body.requestId), result);
  assert.deepEqual(await f.service.start(body), result);
  assert.equal(f.calls.length, 1); assert.equal(f.saved.length, 1); assert.equal(f.history.length, 1);
  assert.doesNotMatch(await readFile(path.join(f.directory, `${body.requestId}.json`), "utf8"), /fixture-only-key/);
});

test("Nano Banana local-save failures recover without regeneration; settled charges are retained", async t => {
  let failDownload = true;
  const f = await setup(t, { charge: async () => ({ amountUsd: .42, currency: "USD", estimated: false }) });
  const readGenerated = f.deps.readGenerated;
  f.deps.readGenerated = async url => { if (failDownload) throw new Error("offline"); return readGenerated(url); };
  const body = request(), first = createIdeogramVectorService(f.deps);
  await assert.rejects(first.start(body), /local saving failed/);
  failDownload = false;
  const result = await createIdeogramVectorService(f.deps).inspect(body.requestId);
  assert.equal(result.status, "completed"); assert.equal(result.item.cost.amountUsd, .42);
  assert.equal(f.calls.length, 1); assert.equal(f.saved.length, 1);
});

test("Nano Banana rejects raster substitutions and active SVG without paid fallback", async t => {
  for (const response of [{ preview_image: { url: "https://v3.fal.media/a.png" } }, { svg: { url: "https://v3.fal.media/a.png", content_type: "image/png" } }]) {
    let calls = 0;
    const f = await setup(t, { subscribe: async (_endpoint, options) => { calls++; options.onEnqueue("provider-job"); return { data: response }; } });
    await assert.rejects(f.service.start(request()), /could not be confirmed/);
    assert.equal(calls, 1); assert.equal(f.saved.length, 0);
  }
  const f = await setup(t, { readGenerated: async () => '<svg width="10" height="10"><script>alert(1)</script></svg>' });
  const body = request(); await assert.rejects(f.service.start(body), /local saving failed/);
  assert.equal((await f.service.inspect(body.requestId)).status, "uncertain");
  assert.equal(f.calls.length, 1); assert.equal(f.saved.length, 0);
});
