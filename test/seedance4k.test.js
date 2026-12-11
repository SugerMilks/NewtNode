import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kreaSeedanceEndpoint } from "../src/kreaSeedance.js";
import { seedance25ModelName, seedance25Krea4kHint } from "../src/seedance25.js";
import { extractKreaJobResultUrl, kreaErrorMessage } from "../src/kreaApi.js";
import { estimateVideoRunCost } from "../src/generationPricing.js";
import { nodeApi } from "../src/api/newtApi.js";

const source = readFileSync(new URL("../server/index.js", import.meta.url), "utf8");
const httpError = (status, message, extra) => Object.assign(new Error(message), { status, ...extra });
const evaluate = (start, end, dependencies) => new Function(...Object.keys(dependencies),
  `${source.slice(source.indexOf(`async function ${start}(`), source.indexOf(`async function ${end}(`))}; return ${start};`)(...Object.values(dependencies));

test("Krea 2.5 removes its retired audio field without changing resolution, references or older models", async () => {
  const calls = [];
  const run = evaluate("runKreaSeedanceGeneration", "runKreaGeneration", {
    kreaSeedanceEndpoint, seedance25ModelName, extractKreaJobResultUrl, httpError,
    runKreaGeneration: async options => {
      calls.push(options);
      return { requestId: "draft-job", job: { result: { urls: ["https://example.test/video.mp4"] } } };
    }
  });
  for (const model of ["Seedance 2.5", "Seedance 2.0"]) {
    const input = { prompt: "A scene", resolution: "4k", generate_audio: false, reference_images: ["https://example.test/ref.png"] };
    const result = await run({ endpoint: kreaSeedanceEndpoint(model), input, apiKey: "captured-key" });
    assert.equal(result.requestId, "draft-job");
    const call = calls.at(-1);
    assert.equal(call.input.resolution, "4k");
    assert.deepEqual(call.input.reference_images, input.reference_images);
    assert.equal(Object.hasOwn(call.input, "generate_audio"), model !== "Seedance 2.5");
    assert.equal(input.generate_audio, false);
    assert.equal(call.apiKey, "captured-key");
    assert.equal(call.waitUntilTerminal, true);
  }
});

test("Krea 4K access rejections explain account access and never resubmit", async () => {
  for (const status of [400, 403, 422]) {
    let calls = 0;
    const submit = evaluate("submitKreaGeneration", "waitForKreaJob", {
      kreaSeedanceEndpoint, seedance25ModelName, seedance25Krea4kHint, kreaErrorMessage, httpError,
      kreaApiBaseUrl: "https://example.test", kreaAuthorizationHeaders: key => ({ Authorization: `Bearer ${key}` }),
      responseJson: response => response.json(),
      fetch: async (_url, options) => {
        calls++;
        assert.deepEqual(JSON.parse(options.body), { draft_job_id: "draft", resolution: "4k" });
        return new Response(JSON.stringify({ message: "Not allowed" }), { status });
      }
    });
    await assert.rejects(submit({ endpoint: kreaSeedanceEndpoint(seedance25ModelName), apiKey: "key",
      input: { draft_job_id: "draft", resolution: "4k" } }), error => error.status === status && /account access/.test(error.message));
    assert.equal(calls, 1);
  }
});

test("native 4K uses verified Fal/Atlas estimates and keeps Krea, drafts and video-reference totals unknown", () => {
  for (const batchCount of [1, 3]) {
    const options = { batchCount, model: "Seedance 2.5", resolution: "4K", duration: "4 seconds" };
    assert.equal(estimateVideoRunCost({ ...options, provider: "fal" }), Math.round(7.36 * batchCount * 1e6) / 1e6);
    assert.equal(estimateVideoRunCost({ ...options, provider: "atlas" }), Math.round(6.126486 * batchCount * 1e6) / 1e6);
    assert.equal(estimateVideoRunCost({ ...options, provider: "krea" }), null);
    for (const provider of ["fal", "atlas", "krea"]) {
      assert.equal(estimateVideoRunCost({ ...options, provider, seedanceDraft: true }), null);
      if (provider !== "krea") assert.equal(estimateVideoRunCost({ ...options, provider, hasVideoReference: true }), null);
    }
  }
});

test("upgraded API passes 4K generation and draft completion requests exactly once", async t => {
  const posts = [];
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    if (url === "/api/health") return new Response(JSON.stringify({ routes: {
      seedanceDrafts: true, seedanceMultiProviderDrafts: true, seedance25FourK: true, seedanceFalDraft4k: true
    } }));
    assert.equal(options.method, "POST");
    posts.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ video: { localUrl: "/outputs/4k.mp4" } }));
  });
  await nodeApi.generateVideo({ model: "Seedance 2.5", resolution: "4K" });
  await nodeApi.completeSeedanceDraft({ receiptId: "receipt", resolution: "4k" });
  assert.deepEqual(posts.map(body => body.resolution), ["4K", "4k"]);
});
