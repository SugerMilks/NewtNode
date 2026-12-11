import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import * as nano from "../src/nanoBanana3.js";
import { imageModelOptions, coverageModelOptions, storyboardImageModelOptions, normalizeModelPreferences } from "../src/modelOptions.js";
import { characterSheetModelOptions, characterSheetGenerationSettings } from "../src/characterSheetModels.js";
import { storyboardImageSettings } from "../src/storyboardImageModels.js";
import { exploreModels } from "../src/explore.js";
import { imageEditModels, imageEditDefaultModel } from "../src/imageEdit.js";
import { estimateImageRunCost } from "../src/generationPricing.js";
import { createNanoBanana3Generator } from "../server/nano-banana-3.js";
import { generateKreaNanoBanana3Edit } from "../server/nano-banana-3-krea.js";
import { buildKreaImageInput, estimateKreaImageCost, normalizeKreaImageResolution } from "../src/kreaApi.js";
import { createNanoBanana3LayersClient } from "../server/nano-banana-3-layers.js";
import { createSingleSubmissionFalClient } from "../server/fal-single-submission.js";
import { prepareImageEdit, finishImageEdit, generateFalImageEdit } from "../server/image-edit.js";
import { layersModel, validateLayersRequest, layersProviderInput, normalizeLayersData, layersCost } from "../src/imageLayers.js";
import { nodeApi, generationApi, imageLayersApi } from "../src/api/newtApi.js";

const model = nano.nanoBanana3ModelName, prompt = "A glass sculpture beside a window";

test("Nano Banana 3 is available across image tools with scoped defaults and legacy fallbacks", () => {
  for (const options of [imageModelOptions, coverageModelOptions, storyboardImageModelOptions, characterSheetModelOptions, exploreModels, imageEditModels]) assert.ok(options.includes(model));
  for (const value of [model, nano.nanoBanana3FalTextEndpoint, nano.nanoBanana3FalEditEndpoint]) assert.ok(nano.isNanoBanana3Model(value));
  for (const value of ["Nano Banana 2.1", "Nano Banana Pro", "Nano Banana 30", "Nano Banana 3 Pro"]) assert.equal(nano.isNanoBanana3Model(value), false);
  assert.equal(normalizeModelPreferences().image[model], true);
  assert.equal(normalizeModelPreferences({ image: { [model]: false } }).image[model], false);
  assert.equal(characterSheetGenerationSettings().model, "Nano Banana Pro");
  assert.equal(characterSheetGenerationSettings(model).resolution, "4K");
  assert.equal(storyboardImageSettings().model, "OpenAI Image 2.6 Flare");
  assert.equal(imageEditDefaultModel, model);
  assert.equal(normalizeLayersData().layersModel, model);
  assert.equal(normalizeLayersData({}, true).layersModel, layersModel);
});

test("Nano Banana 3 sends documented formats, real PNG transparency and explicit thinking", () => {
  for (const resolution of nano.nanoBanana3ResolutionOptions) for (const aspectRatio of [...nano.nanoBanana3AspectRatios, "auto"]) for (const thinkingLevel of nano.nanoBanana3ThinkingLevels) {
    const request = nano.buildNanoBanana3Input({ prompt, resolution, aspectRatio, thinkingLevel, background: "transparent" });
    assert.equal(request.resolution, resolution); assert.equal(request.aspect_ratio, aspectRatio); assert.equal(request.thinking_level, thinkingLevel);
    assert.equal(request.background, "transparent"); assert.equal(request.output_format, "png"); assert.equal(request.num_images, 1); assert.equal(request.limit_generations, true);
  }
  assert.equal(nano.nanoBanana3Cost().amountUsd, null);
  assert.equal(estimateImageRunCost({ model, provider: "fal", resolution: "8K" }), null);
  for (const patch of [{ provider: "atlas" }, { resolution: "0.5K" }, { aspectRatio: "2:1" }, { thinkingLevel: "max" }, { background: "solid" }, { images: Array(15).fill("image") }, { images: [null] }, { maskUrl: "mask" }, { prompt: "hi" }])
    assert.throws(() => nano.buildNanoBanana3Input({ prompt, ...patch }), { status: 400 });
});

test("Krea uses only documented Nano Banana 3 fields, ratios and unknown provider pricing", () => {
  for (const resolution of nano.nanoBanana3ResolutionOptions) for (const aspectRatio of nano.nanoBanana3Ratios("krea")) {
    const input = buildKreaImageInput({ modelName: model, prompt, resolution, aspectRatio, thinkingLevel: "high", background: "transparent", referenceUrls: ["https://example.com/image.png"] });
    assert.deepEqual(Object.keys(input).sort(), ["prompt", "resolution", "aspect_ratio", "thinking_level", "background", "image_urls"].sort());
    assert.equal(input.resolution, resolution); assert.equal(input.aspect_ratio, aspectRatio); assert.equal(input.thinking_level, "high");
    assert.equal(input.background, "transparent"); assert.equal(normalizeKreaImageResolution(model, resolution), resolution);
  }
  assert.throws(() => buildKreaImageInput({ modelName: model, prompt, aspectRatio: "8:1" }), /aspect ratio/);
  assert.equal(characterSheetGenerationSettings(model, "krea").model, model);
  const cost = estimateKreaImageCost({ modelName: model, resolution: "8K", thinkingLevel: "high" });
  assert.equal(cost.amountUsd, null); assert.equal(cost.endpoint, nano.nanoBanana3KreaEndpoint); assert.equal(cost.thinkingLevel, "high");
  assert.doesNotMatch(cost.pricingBasis, /Fal/);
});

test("Krea masked editing uploads ordered PNG buffers, uses native mask, and never retries a failed run", async () => {
  const uploads = [], calls = [];
  const deps = { uploadImage: async image => { uploads.push(image); return `https://example.com/${image.fileName}`; },
    run: async request => { calls.push(request); return { requestId: "fixture", job: {} }; }, resultUrl: () => "https://example.com/result.png" };
  const images = [Buffer.from("source"), Buffer.from("guide")], mask = Buffer.from("mask");
  const result = await generateKreaNanoBanana3Edit({ prompt, images, mask, thinkingLevel: "high", resolution: "4K" }, deps);
  assert.deepEqual(uploads.map(image => image.buffer), [...images, mask]);
  assert.ok(uploads.every(image => image.mimeType === "image/png")); assert.equal(calls.length, 1);
  assert.equal(calls[0].endpoint, nano.nanoBanana3KreaEndpoint); assert.equal(calls[0].input.mask_url, "https://example.com/edit-mask.png");
  assert.deepEqual(calls[0].input.image_urls, ["https://example.com/edit-reference-1.png", "https://example.com/edit-reference-2.png"]);
  assert.equal(calls[0].input.aspect_ratio, undefined); assert.equal(calls[0].input.num_images, undefined);
  assert.equal(result.provider, "Krea"); assert.equal(result.cost.amountUsd, null);
  await assert.rejects(generateKreaNanoBanana3Edit({ prompt, images, resolution: "16K" }, deps), /supports/);
  assert.equal(uploads.length, 3);
  await assert.rejects(generateKreaNanoBanana3Edit({ prompt, images }, { ...deps, run: async request => { calls.push(request); throw new Error("interrupted"); } }), /interrupted/);
  assert.equal(calls.length, 2);
});

test("Nano Banana 3 validates before uploads and never silently replays a failed generation", async () => {
  let uploads = 0, submissions = 0;
  const generate = createNanoBanana3Generator({ readLocalAsset: async () => ({ buffer: Buffer.from("image"), mimeType: "image/png" }),
    promptWithReferenceLabels: text => text, uploadImageInputToFal: async () => { uploads++; return "https://example.com/reference.png"; },
    subscribeFal: async () => { submissions++; throw new Error("Interrupted"); }, createClient: () => ({}), firstFalImageResult: data => data.images[0] });
  await assert.rejects(generate({ prompt, resolution: "16K", imagePromptUrls: ["/uploads/a.png"] }, "test-key"), /supports/);
  assert.equal(uploads, 0); assert.equal(submissions, 0);
  await assert.rejects(generate({ prompt, imagePromptUrls: ["/uploads/a.png"] }, "test-key"), /Interrupted/);
  assert.equal(uploads, 1); assert.equal(submissions, 1);
});

test("Nano Banana 3 paid endpoints cannot be replayed by SDK retries", async () => {
  for (const endpoint of [nano.nanoBanana3FalTextEndpoint, nano.nanoBanana3FalEditEndpoint, nano.nanoBanana3LayersEndpoint]) {
    let posts = 0;
    const client = createSingleSubmissionFalClient({ credentials: "fixture-key", endpoint, model }, async () => { posts++; throw new TypeError("Network error"); });
    await assert.rejects(client.queue.submit(endpoint, { input: { prompt } }), /Check Fal history/);
    await assert.rejects(client.queue.submit(endpoint, { input: { prompt } }), /did not resubmit/);
    assert.equal(posts, 1);
  }
});

test("Native Nano Banana 3 masks are binary and aligned; protected pixels and soft selection survive locally", async () => {
  const width = 64, height = 64;
  const source = await sharp({ create: { width, height, channels: 4, background: "red" } }).png().toBuffer();
  const pixels = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) pixels[i * 4 + 3] = i % 3 === 0 ? 0 : i % 3 === 1 ? 128 : 255;
  const selection = await sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer();
  const prepared = await prepareImageEdit({ source, selection, model, mode: "edit", prompt });
  const mask = await sharp(prepared.mask).greyscale().raw().toBuffer();
  assert.deepEqual([...mask.subarray(0, 3)], [0, 255, 255]); assert.equal(prepared.images.length, 1);
  const blue = await sharp({ create: { width, height, channels: 4, background: "blue" } }).png().toBuffer();
  const result = await sharp(await finishImageEdit(prepared, blue)).raw().toBuffer();
  assert.deepEqual([...result.subarray(0, 4)], [255, 0, 0, 255]);
  assert.deepEqual([...result.subarray(4, 8)], [127, 0, 128, 255]);
  assert.deepEqual([...result.subarray(8, 12)], [0, 0, 255, 255]);
  const uploads = [];
  await generateFalImageEdit({ ...prepared, prompt: prepared.submittedPrompt, model, resolution: "4K", thinkingLevel: "high" }, {
    uploadImage: async image => { uploads.push(image); return `https://example.com/${image.fileName}`; },
    subscribe: async (endpoint, { input }) => { assert.equal(endpoint, nano.nanoBanana3FalEditEndpoint); assert.equal(input.thinking_level, "high"); assert.equal(input.mask_url, "https://example.com/edit-mask.png"); assert.deepEqual(input.image_urls, ["https://example.com/edit-reference-1.png"]); return { data: { images: [{ url: "result" }] } }; },
    firstImage: data => data.images[0]
  });
  assert.equal(uploads.length, 2);
});

test("Nano Banana 3 layers enforce safe settings while retaining legacy Atlas request fingerprints", () => {
  const sourceUrl = "/uploads/source.png";
  assert.deepEqual(validateLayersRequest({ sourceUrl }), { sourceUrl, prompt: "", limit: 8, resolution: "auto" });
  const request = validateLayersRequest({ sourceUrl, model });
  const input = layersProviderInput(request, "https://example.com/source.png");
  assert.equal(input.num_layers, 4); assert.equal(input.thinking_level, "high"); assert.equal(input.resolution, "2K");
  assert.equal(input.image_url, "https://example.com/source.png"); assert.equal(input.model, undefined);
  for (const patch of [{ limit: 2 }, { limit: 7 }, { resolution: "4k" }, { resolution: "auto" }, { model: "unknown" }]) assert.throws(() => validateLayersRequest({ ...request, ...patch }));
  const restored = normalizeLayersData({ layersModel: model, layersLimit: 24, layersResolution: "auto" });
  assert.equal(restored.layersLimit, 4); assert.equal(restored.layersResolution, "2k");
  assert.equal(layersCost(model).amountUsd, null);
  for (const resolution of ["1k", "2k"]) {
    const cost = layersCost(model, { resolution });
    assert.equal(cost.resolution, resolution.toUpperCase()); assert.equal(cost.thinkingLevel, "high");
    assert.equal(cost.endpoint, nano.nanoBanana3LayersEndpoint); assert.equal(cost.amountUsd, null);
  }
});

test("Fal layer adapter uploads, submits once, then only polls and reads the existing result", async () => {
  const calls = []; let polls = 0;
  const client = createNanoBanana3LayersClient({ createClient: ({ credentials, endpoint }) => {
    assert.equal(credentials, "fixture-key"); assert.equal(endpoint, nano.nanoBanana3LayersEndpoint);
    return { storage: { upload: async file => { calls.push("upload"); assert.equal(file.type, "image/png"); return "https://example.com/source.png"; } }, queue: {
      submit: async () => { calls.push("submit"); return { request_id: "job-1" }; },
      status: async (_endpoint, options) => { assert.equal(options.requestId, "job-1"); calls.push("status"); return { status: ++polls > 1 ? "COMPLETED" : "IN_PROGRESS" }; },
      result: async () => { calls.push("result"); return { data: { layers: ["a", "b", "c"].map(url => ({ url })) } }; }
    } };
  }, pause: async () => {} });
  await client.upload({ buffer: Buffer.from("image"), mimeType: "image/png", fileName: "source.png" }, "fixture-key");
  assert.equal((await client.submit({ key: "fixture-key", input: {} })).requestId, "job-1");
  const result = await client.waitForResult({ key: "fixture-key", requestId: "job-1" });
  assert.deepEqual(result.job, { outputs: ["a", "b", "c"], layers: [{ z_index: 0 }, { z_index: 1 }, { z_index: 2 }] });
  await client.waitForResult({ key: "fixture-key", requestId: "job-1" });
  assert.equal(calls.filter(call => call === "submit").length, 1);
});

test("Nano Banana 3 clients block generation against an outdated backend", async t => {
  let supported = false, kreaSupported = false; const posts = [];
  const form = new FormData(); form.set("model", model);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).endsWith("/api/health")) return Response.json({ routes: { imageLayers: true, nanoBanana3: supported, nanoBanana3Krea: kreaSupported, nanoBanana3Layers: supported } });
    posts.push(options.body); return Response.json({});
  });
  for (const api of [nodeApi, generationApi]) await assert.rejects(api.generateImage({ model, prompt }), /Restart/);
  await assert.rejects(nodeApi.editImage(form), /Restart/);
  await assert.rejects(imageLayersApi.start({ model, sourceUrl: "/uploads/a.png" }), error => error.noSubmission && /Restart/.test(error.message));
  assert.equal(posts.length, 0); supported = true;
  for (const api of [nodeApi, generationApi]) await assert.rejects(api.generateImage({ model, prompt }), /Restart/);
  await assert.rejects(nodeApi.editImage(form), /Restart/);
  assert.equal(posts.length, 0); kreaSupported = true;
  for (const api of [nodeApi, generationApi]) await api.generateImage({ model, prompt });
  await nodeApi.editImage(form); await imageLayersApi.start({ model, sourceUrl: "/uploads/a.png" }); assert.equal(posts.length, 4);
});

test("interrupted Nano Banana 3 edits give provider-neutral recovery advice without replay", async t => {
  let posts = 0;
  t.mock.method(globalThis, "fetch", async url => {
    if (String(url).endsWith("/api/health")) return Response.json({ routes: { nanoBanana3: true, nanoBanana3Krea: true } });
    posts++; throw new TypeError("Connection lost");
  });
  const form = new FormData(); form.set("model", model);
  await assert.rejects(nodeApi.editImage(form), error => {
    assert.match(error.message, /Check History and your generation provider/);
    assert.match(error.message, /not retried/); assert.doesNotMatch(error.message, /Fal/); return true;
  });
  assert.equal(posts, 1);
});
