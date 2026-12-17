import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as nano3 from "../src/nanoBanana3.js";
import { historyImageRecipe } from "../src/generationRecipes.js";
import { createNanoBanana3Generator } from "../server/nano-banana-3.js";
import { isRetiredNanoBanana2Model } from "../src/retiredImageModels.js";
import { imageModelNames, imageModelOptions, coverageModelOptions, storyboardImageModelOptions, normalizeModelPreferences } from "../src/modelOptions.js";
import { characterSheetModelOptions, characterSheetGenerationSettings } from "../src/characterSheetModels.js";
import { storyboardImageSettings, storyboardCharacterImageSettings } from "../src/storyboardImageModels.js";
import { exploreModels } from "../src/explore.js";
import { normalizeMyNewtFavoriteModels } from "../src/myNewt/favoriteModels.js";
import * as krea from "../src/kreaApi.js";
import { supportsAtlasImageModel } from "../src/atlasImages.js";
import { estimateImageRunCost } from "../src/generationPricing.js";
import { createSeedream55Generator } from "../server/seedream5-5.js";
import { createSingleSubmissionFalClient } from "../server/fal-single-submission.js";
import { normalizeCharacterWardrobeRequest } from "../server/character-wardrobe.js";
import * as seedream from "../src/seedream55.js";
import * as image25 from "../src/openAiImage26.js";
import { nodeApi, generationApi } from "../src/api/newtApi.js";

const model = nano3.nanoBanana3ModelName, prompt = "A cinematic location with the referenced actor.";
const references = ["/uploads/identity.png", "/uploads/location.png"];
const source = readFileSync(new URL("../server/index.js", import.meta.url), "utf8");
const serverFunction = name => {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return `${source.slice(start - 6, start) === "async " ? "async " : ""}${source.slice(start, source.indexOf("\n}", start) + 2)}`;
};

test("retired selections migrate to 3 across tools without changing media or explicit preferences", () => {
  for (const name of ["Nano Banana 2", "Nano Banana 2.1", "google/nano-banana-2.1", "google/nano-banana-2.1/edit", "/generate/image/google/nano-banana-2.1", "gemini-nano-banana-2.1"]) {
    assert.equal(nano3.migrateNanoBananaModel(name), model);
    assert.equal(characterSheetGenerationSettings(name).model, model);
    assert.equal(storyboardImageSettings({ model: name }).model, model);
    assert.equal(normalizeMyNewtFavoriteModels({ favoriteImageModel: name }).favoriteImageModel, model);
  }
  for (const value of ["Nano Banana Pro", "Nano Banana 2.10", "Nano Banana 2.1 Pro", undefined]) assert.equal(nano3.migrateNanoBananaModel(value), value);
  const original = { model: "Nano Banana 2.1", characterSheetModel: "Nano Banana 2.1", autoAspectModel: "Nano Banana 2.1",
    frameItImageModel: "Nano Banana 2.1", favoriteImageModel: "Nano Banana 2.1", prompt: "Nano Banana 2.1",
    results: [{ model: "Nano Banana 2.1", url: "/outputs/old.png", cost: { amountUsd: 0.0755 } }] };
  const migrated = nano3.migrateNanoBananaSettings(original);
  for (const field of ["model", "characterSheetModel", "autoAspectModel", "frameItImageModel", "favoriteImageModel"]) assert.equal(migrated[field], model);
  assert.equal(migrated.results, original.results);
  assert.equal(migrated.prompt, original.prompt);
  assert.equal(original.model, "Nano Banana 2.1");
  assert.equal(nano3.migrateNanoBananaSettings(migrated), migrated);
  assert.equal(normalizeModelPreferences({ image: { "Nano Banana 2.1": false } }).image[model], false);
  assert.equal(normalizeModelPreferences({ image: { "Nano Banana 2.1": false, [model]: true } }).image[model], true);
  for (const options of [imageModelOptions, coverageModelOptions, storyboardImageModelOptions, characterSheetModelOptions, exploreModels]) {
    assert.ok(options.includes(model)); assert.equal(options.includes("Nano Banana 2.1"), false);
    assert.equal(new Set(options).size, options.length);
  }
  assert.equal(characterSheetGenerationSettings().model, "Nano Banana Pro");
  assert.equal(storyboardImageSettings().model, "OpenAI Image 2.6 Flare");
  for (const provider of ["fal", "krea", "atlas"]) assert.equal(estimateImageRunCost({ model, provider }), null);
});

function generatorHarness(overrides = {}) {
  const uploads = [], calls = [], client = {};
  const generate = createNanoBanana3Generator({
    readLocalAsset: async url => ({ buffer: url, mimeType: "image/png" }),
    uploadImageInputToFal: async (asset, _index, actualClient) => { assert.equal(actualClient, client); uploads.push(asset); return `https://example.com${asset.buffer}`; },
    promptWithReferenceLabels: (text, inputs) => `${text}\n${inputs.map(item => item.label).join(",")}`,
    subscribeFal: async (endpoint, request, _context, actualClient, key) => { assert.equal(actualClient, client); assert.equal(key, "fixture-key"); calls.push({ endpoint, ...request }); return { requestId: "fixture-job", data: { images: [{ url: "https://example.com/out.png" }] } }; },
    firstFalImageResult: data => data?.images?.[0], createClient: ({ credentials }) => { assert.equal(credentials, "fixture-key"); return client; }, ...overrides
  });
  return { uploads, calls, generate: request => generate(request, "fixture-key") };
}

test("Fal uses Nano Banana 3 text/edit endpoints with captured credentials and ordered labeled references", async () => {
  const h = generatorHarness();
  for (const imagePromptUrls of [[], references]) {
    const output = await h.generate({ prompt, imagePromptUrls, imagePromptLabels: ["Actor", "Park"], resolution: "4K", aspectRatio: "16:9" });
    assert.equal(output.endpoint, imagePromptUrls.length ? nano3.nanoBanana3FalEditEndpoint : nano3.nanoBanana3FalTextEndpoint);
    assert.equal(output.thinkingLevel, "medium"); assert.equal(output.requestId, "fixture-job");
  }
  assert.equal(h.calls.length, 2); assert.match(h.calls[1].input.prompt, /Actor,Park/);
  assert.deepEqual(h.calls[1].input.image_urls, references.map(url => `https://example.com${url}`));
});

test("invalid sources and expanded prompts stop before uploads; failed generations are not replayed", async () => {
  for (const [overrides, request, match] of [
    [{}, { resolution: "0.5K" }, /supports 1K/],
    [{ readLocalAsset: async () => ({ mimeType: "video/mp4" }) }, {}, /must be images/],
    [{ promptWithReferenceLabels: () => "x".repeat(50001) }, {}, /50,000/]
  ]) {
    const h = generatorHarness(overrides);
    await assert.rejects(h.generate({ prompt, imagePromptUrls: references, ...request }), match);
    assert.equal(h.uploads.length, 0); assert.equal(h.calls.length, 0);
  }
  let submissions = 0;
  const h = generatorHarness({ subscribeFal: async () => { submissions++; throw new Error("Provider failed"); } });
  await assert.rejects(h.generate({ prompt }), /Provider failed/); assert.equal(submissions, 1);
});

test("SDK retryable failures cannot repeat a Nano Banana 3 paid POST", async () => {
  for (const endpoint of [nano3.nanoBanana3FalTextEndpoint, nano3.nanoBanana3FalEditEndpoint]) {
    let posts = 0;
    const client = createSingleSubmissionFalClient({ credentials: "fixture-key", endpoint, model }, async () => { posts++; throw new TypeError("Network error"); });
    await assert.rejects(client.queue.submit(endpoint, { input: { prompt } }), /Check Fal history/);
    assert.equal(posts, 1);
    await assert.rejects(client.queue.submit(endpoint, { input: { prompt } }), /did not resubmit/);
    assert.equal(posts, 1);
  }
});

function routeHarness(provider, fail = false) {
  let handler, json, status = 200;
  const requests = [], history = [], uploads = [];
  const env = provider === "fal" ? { FAL_KEY: "fixture-key" } : provider === "krea" ? { KREA_API_KEY: "fixture-key" } : { ATLAS_API_KEY: "fixture-key" };
  const deps = { ...nano3, createNanoBanana3Generator, ...krea, ...seedream, ...image25, isRetiredNanoBanana2Model, imageModelNames, normalizeCharacterWardrobeRequest, historyImageRecipe,
    createSeedream55Generator, process: { env }, app: { post: (_path, _limiter, callback) => { handler = callback; } }, imageGenerationRequestLimiter: null,
    atlasMediaEnabled: () => provider === "atlas", supportsAtlasImageModel,
    httpError: (status, message) => Object.assign(new Error(message), { status }), sendApiError: (_res, error) => { status = error.status || 500; json = { error: error.message }; },
    isLocalAssetUrl: url => typeof url === "string" && url.startsWith("/uploads/"), cleanImagePromptLabel: label => label || "",
    readLocalAsset: async url => ({ buffer: url, mimeType: url.endsWith(".png") ? "image/png" : "video/mp4" }),
    uploadImageInputToFal: async asset => { uploads.push(asset.buffer); return `https://example.com${asset.buffer}`; },
    uploadLocalOutputToKrea: async url => { uploads.push(url); return `https://example.com${url}`; },
    subscribeFal: async (endpoint, request) => { requests.push({ endpoint, ...request }); if (fail) throw new Error("Provider failed"); return { requestId: "fixture-job", data: { images: [{ url: "https://example.com/out.png" }] } }; },
    firstFalImageResult: data => data.images[0],
    runKreaGeneration: async request => { requests.push(request); if (fail) throw new Error("Provider failed"); return { requestId: "fixture-job", job: { result: { urls: ["https://example.com/out.png"] } } }; },
    promptWithReferenceLabels: (text, inputs) => `${text}\n${inputs.map(item => item.label).join(",")}`,
    downloadImage: async () => ({ publicPath: "/workflow-assets/fixture/outputs/image.png", thumbnailPublicPath: "/outputs/thumb.png", fileName: "image.png", mimeType: "image/png", bytes: 42 }),
    appendHistory: async entry => history.push(entry), projectFromBody: body => ({ id: body.projectId }), nodeFromBody: body => ({ id: body.nodeId }),
    randomUUID: () => "fixture-uuid", safePathSegment: text => text, normalizeChoice: (value, options, fallback) => options.includes(value) ? value : fallback,
    firstImageDimensions: async () => ({ width: 800, height: 100 }), closestAspectRatio: (_ratio, options) => options.includes("8:1") ? "8:1" : "4:1"
  };
  const route = source.slice(source.indexOf('app.post("/api/node/generate-image",'), source.indexOf("\nasync function runKreaImageModel("));
  const functions = ["resolveImageModel", "runKreaImageModel", "resolveImageGenerationAspectRatio", "normalizeImageAspectRatioForProvider", "imageAspectRatiosForProvider", "isAutoImageAspectRatio"].map(serverFunction).join("\n");
  new Function(...Object.keys(deps), `${functions}\n${route}`)(...Object.values(deps));
  return { requests, history, uploads, async run(patch = {}) {
    status = 200; json = undefined;
    await handler({ body: { prompt, model, resolution: "4K", aspectRatio: "16:9", imagePromptUrls: references, imagePromptLabels: ["Actor", "Park"], projectId: "fixture", nodeId: "image", ...patch } }, {
      status(value) { status = value; return this; }, json(value) { json = value; return value; }
    });
    return { status, data: json };
  } };
}

test("Seedream 5.5 route saves reference outputs under the new model and rejects Krea without substitution", async () => {
  for (const name of ["Seedream 5.5", "Seedream 5.0 Pro"]) {
    const h = routeHarness("fal");
    const result = await h.run({ model: name, resolution: "2K", background: "transparent" });
    assert.equal(result.status, 200, result.data?.error);
    assert.equal(h.requests.length, 1);
    assert.equal(h.requests[0].endpoint, "bytedance/seedream/v5.5/edit");
    assert.equal(h.requests[0].input.background, "transparent");
    assert.equal(h.history[0].modelName, "Seedream 5.5");
    assert.equal(h.history[0].cost.amountUsd, null);
    assert.equal(h.history[0].project.id, "fixture");
    assert.equal(result.data.image.localUrl, "/workflow-assets/fixture/outputs/image.png");
    const kreaOnly = routeHarness("krea");
    const blocked = await kreaOnly.run({ model: name, resolution: "2K" });
    assert.equal(blocked.status, 400);
    assert.match(blocked.data.error, /requires Fal or Atlas/);
    assert.equal(kreaOnly.uploads.length, 0);
    assert.equal(kreaOnly.requests.length, 0);
  }
});

test("image recipe metadata is retained locally but not sent to image providers", async () => {
  const generationRecipe = { version: 2, type: "imageModel", title: "Private workflow title", compiled: false,
    prompt: "The editable prompt", submitted: prompt, settings: { model: nano3.nanoBanana3ModelName },
    inputs: references.map(url => ({ port: "imagePromptIn", url })) };
  for (const provider of ["fal", "krea"]) {
    const h = routeHarness(provider);
    const result = await h.run({ model: nano3.nanoBanana3ModelName, generationRecipe });
    assert.equal(result.status, 200, result.data?.error);
    assert.equal(h.history[0].generationRecipe.title, generationRecipe.title);
    assert.equal(h.history[0].generationRecipe.prompt, generationRecipe.prompt);
    assert.doesNotMatch(JSON.stringify(h.requests), /Private workflow title|The editable prompt|generationRecipe/);
  }
});

test("Nano Banana 3 route keeps exact endpoints, PNG background, thinking and unknown costs", async () => {
  const h = routeHarness("fal");
  for (const imagePromptUrls of [[], references]) {
    const result = await h.run({ model: nano3.nanoBanana3ModelName, resolution: "8K", imagePromptUrls, background: "transparent", thinkingLevel: "high" });
    assert.equal(result.status, 200, result.data?.error);
    const call = h.requests.at(-1), row = h.history.at(-1);
    assert.equal(call.endpoint, imagePromptUrls.length ? nano3.nanoBanana3FalEditEndpoint : nano3.nanoBanana3FalTextEndpoint);
    assert.equal(call.input.background, "transparent"); assert.equal(call.input.thinking_level, "high"); assert.equal(call.input.resolution, "8K");
    assert.equal(row.modelName, nano3.nanoBanana3ModelName); assert.equal(row.cost.amountUsd, null); assert.equal(row.settings.thinkingLevel, "high");
  }
  for (const provider of ["atlas"]) {
    const blocked = routeHarness(provider), result = await blocked.run({ model: nano3.nanoBanana3ModelName });
    assert.equal(result.status, 400); assert.match(result.data.error, /Fal/); assert.equal(blocked.uploads.length, 0); assert.equal(blocked.requests.length, 0);
  }
  for (const patch of [{ thinkingLevel: "max" }, { resolution: "16K" }, { imagePromptUrls: Array(15).fill(references[0]) }, { aspectRatio: "2:1" }, { editMaskDataUrl: "mask" }]) {
    const blocked = routeHarness("fal"), result = await blocked.run({ model: nano3.nanoBanana3ModelName, ...patch });
    assert.equal(result.status, 400, result.data?.error); assert.equal(blocked.uploads.length, 0); assert.equal(blocked.requests.length, 0);
  }
});

test("Krea Nano Banana 3 preserves 8K, transparency, reasoning, references and History without fallback", async () => {
  const h = routeHarness("krea");
  for (const imagePromptUrls of [[], references]) {
    const result = await h.run({ model: nano3.nanoBanana3ModelName, resolution: "8K", imagePromptUrls, background: "transparent", thinkingLevel: "minimal" });
    assert.equal(result.status, 200, result.data?.error);
    const call = h.requests.at(-1), row = h.history.at(-1);
    assert.equal(call.endpoint, nano3.nanoBanana3KreaEndpoint); assert.equal(call.apiKey, "fixture-key");
    assert.equal(call.input.resolution, "8K"); assert.equal(call.input.background, "transparent"); assert.equal(call.input.thinking_level, "minimal");
    assert.equal(call.input.num_images, undefined); assert.equal(call.input.output_format, undefined);
    assert.equal(row.settings.background, "transparent"); assert.equal(row.settings.thinkingLevel, "minimal"); assert.equal(row.provider, "Krea");
    assert.equal(row.cost.amountUsd, null); assert.equal(row.cost.endpoint, nano3.nanoBanana3KreaEndpoint);
    assert.equal(row.settings.imagePromptCount, imagePromptUrls.length);
  }
  const auto = await h.run({ model: nano3.nanoBanana3ModelName, aspectRatio: "Auto" });
  assert.equal(auto.status, 200, auto.data?.error); assert.equal(h.requests.at(-1).input.aspect_ratio, "4:1");
  for (const patch of [{ aspectRatio: "8:1" }, { imagePromptUrls: ["/uploads/video.mp4"] }, { prompt: "x".repeat(49999) }, { thinkingLevel: "max" }, { imagePromptUrls: Array(15).fill(references[0]) }]) {
    const bad = routeHarness("krea"), result = await bad.run({ model: nano3.nanoBanana3ModelName, ...patch });
    assert.equal(result.status, 400, result.data?.error); assert.equal(bad.uploads.length, 0); assert.equal(bad.requests.length, 0);
  }
  const failed = routeHarness("krea", true), result = await failed.run({ model: nano3.nanoBanana3ModelName });
  assert.equal(result.status, 500); assert.equal(failed.requests.length, 1); assert.equal(failed.history.length, 0);
});

for (const provider of ["fal", "krea"]) {
  test(`${provider} route saves output, history, project, endpoint and references for text and reference runs`, async () => {
    const h = routeHarness(provider);
    for (const imagePromptUrls of [[], references]) {
      const result = await h.run({ imagePromptUrls });
      assert.equal(result.status, 200, result.data?.error);
      assert.equal(result.data.image.localUrl, "/workflow-assets/fixture/outputs/image.png");
      const row = h.history.at(-1);
      assert.equal(row.modelName, model); assert.equal(row.project.id, "fixture"); assert.equal(row.node.id, "image");
      assert.equal(row.settings.thinkingLevel, "medium"); assert.equal(row.settings.imagePromptCount, imagePromptUrls.length);
      assert.match(row.endpoint, /nano-banana-3/);
      assert.equal(row.cost.amountUsd, null);
    }
    assert.equal(h.requests.length, 2);
  });
  test(`${provider} route rejects bad inputs before upload and failure never saves fake success`, async () => {
    for (const patch of [{ resolution: "0.5K" }, { aspectRatio: "2:1" }, { imagePromptUrls: Array(15).fill(references[0]) }, { imagePromptUrls: ["https://invalid.example/remote.png"] }, { imagePromptUrls: ["/uploads/video.mp4"] }, { editMaskDataUrl: "mask" }, { model: "Ideogram 4.5" }]) {
      const h = routeHarness(provider), result = await h.run(patch);
      assert.equal(result.status, 400, result.data?.error); assert.equal(h.requests.length, 0); assert.equal(h.uploads.length, 0); assert.equal(h.history.length, 0);
    }
    const h = routeHarness(provider, true), result = await h.run();
    assert.equal(result.status, 500); assert.equal(h.requests.length, 1); assert.equal(h.history.length, 0);
  });
}

test("Atlas-only requests stop before upload and Krea Auto chooses a supported ratio", async () => {
  const atlas = routeHarness("atlas"), result = await atlas.run();
  assert.equal(result.status, 400); assert.match(result.data.error, /Fal or Krea/); assert.equal(atlas.uploads.length, 0);
  const h = routeHarness("krea"), auto = await h.run({ aspectRatio: "Auto", requestedAspectRatio: "Auto" });
  assert.equal(auto.status, 200, auto.data?.error); assert.equal(h.requests[0].input.aspect_ratio, "4:1");
});

test("workspace and node clients require updated backend support before an upgraded paid request", async t => {
  let supported = false;
  const posts = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).endsWith("/api/health")) return new Response(JSON.stringify({ routes: { nanoBanana3: supported, nanoBanana3Krea: supported } }));
    posts.push(JSON.parse(options.body)); return new Response(JSON.stringify({ image: { localUrl: "/outputs/fixture.png" } }));
  });
  for (const api of [nodeApi, generationApi]) {
    await assert.rejects(api.generateImage({ model: "Nano Banana 2.1", prompt }), /Restart/); assert.equal(posts.length, 0);
  }
  supported = true;
  await nodeApi.generateImage({ model, prompt }); await generationApi.generateImage({ model, prompt });
  assert.equal(posts.length, 2); assert.ok(posts.every(body => body.model === model));
});

test("legacy API selections use only Nano Banana 3 endpoints and record the actual model", async () => {
  for (const provider of ["fal", "krea"]) for (const model of ["Nano Banana 2.1", "google/nano-banana-2.1/edit"]) {
    const h = routeHarness(provider), result = await h.run({ model });
    assert.equal(result.status, 200, result.data?.error);
    assert.equal(h.requests.length, 1);
    assert.match(h.requests[0].endpoint, /nano-banana-3/);
    assert.equal(h.history[0].modelName, nano3.nanoBanana3ModelName);
    assert.equal(h.history[0].settings.model, nano3.nanoBanana3ModelName);
    assert.equal(h.history[0].cost.amountUsd, null);
  }
});
