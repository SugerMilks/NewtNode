import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildHappyWanInput, validateHappyWanRequest, rewriteHappyWanMentions, estimateHappyWanCost, happyWanModels, happyWanEndpoint, isHappyWanModel } from "../src/happyWan.js";
import { filmDirectorReferenceVideoCacheKey, normalizeFilmDirectorReferenceVideoBlueprint } from "../src/filmDirectorScenes.js";
import { videoModelOptions, videoDefaultModel } from "../src/modelOptions.js";
import { buildVideoGenerationRequest, filmDirectorVideoDuration, filmDirectorVideoResolution } from "../src/nodeRunners/videoModels.js";
import { filmDirectorVideoModelOptions } from "../src/filmDirectorVideoModels.js";
import { normalizeFilmDirectorVideoModel, videoModelSupportsFilmDirector, validateFilmDirectorModelSettings } from "../src/filmDirectorVideoModels.js";
import { filmDirectorRevisionStatePatch } from "../src/filmDirectorRevision.js";
import { runSkillDirectorNode } from "../src/nodeRunners/skillDirector.js";
import { filmDirectorVideoModelSupportsMusic } from "../src/filmDirectorApproaches.js";
import { supportsKreaModel } from "../src/kreaApi.js";
import { supportsAtlasVideoModel, buildAtlasVideoRequest } from "../src/atlasVideos.js";
import { estimateVideoRunCost, generationEstimate } from "../src/generationPricing.js";
import { parseKreaPricing } from "../server/pricing-sources.js";
import { directorLlmModels } from "../server/creative-llm.js";
import { setPricingCatalog } from "../src/pricingCatalog.js";
import { createHappyWanGenerator } from "../server/happy-wan.js";

const image = "https://assets.example/image.png", video = "https://assets.example/video.mp4", audio = "https://assets.example/voice.wav";
const base = { model: "HappyWan", prompt: "A dancer moves through a sunlit studio.", duration: "45 seconds", resolution: "1080p", aspectRatio: "16:9" };

for (const model of happyWanModels) for (const provider of ["fal", "krea", "atlas"]) {
  test(`${model} ${provider} maps generation, keyframes and multimodal references to verified contracts`, () => {
    const text = buildHappyWanInput({ ...base, model, provider, generateAudio: false });
    assert.equal(text.endpoint, happyWanEndpoint(model, provider, "text"));
    assert.equal(text.input.duration, 45);
    assert.equal(text.input[provider === "fal" ? "audio" : "generate_audio"], false);
    const framed = buildHappyWanInput({ ...base, model, provider, startFrames: [image], endFrames: [image], aspectRatio: "Adaptive" });
    assert.equal(framed.input[provider === "fal" ? "start_image_url" : provider === "atlas" ? "image" : "start_image"], image);
    assert.equal(framed.input[provider === "fal" ? "end_image_url" : provider === "atlas" ? "last_image" : "end_image"], image);
    assert.equal(framed.input.aspect_ratio, provider === "atlas" ? "auto" : "adaptive");
    assert.equal(validateHappyWanRequest({ ...base, model, provider, endFrames: [image] }).routeKind, "image");
    const ref = buildHappyWanInput({ ...base, model, provider, images: [image], videos: [video], audio: [audio] });
    assert.equal(ref.endpoint, happyWanEndpoint(model, provider, "reference"));
    assert.deepEqual(ref.input[provider === "fal" ? "reference_image_urls" : "reference_images"], [image]);
    assert.deepEqual(ref.input[provider === "fal" ? "reference_video_urls" : "reference_videos"], [video]);
    assert.deepEqual(ref.input[provider === "fal" ? "reference_audio_urls" : "reference_audios"], [audio]);
    for (const key of ["multi_prompt", "negative_prompt", "cfg_scale", "seed"]) assert.equal(key in ref.input, false);
    assert.ok(videoModelOptions.includes(model) && filmDirectorVideoModelOptions.includes(model));
    assert.ok(supportsKreaModel("video", model) && supportsAtlasVideoModel(model) && filmDirectorVideoModelSupportsMusic(model));
  });
}

test("HappyWan rejects invalid settings, overflow and mixed keyframes/references without truncation", () => {
  for (const duration of [1, 46, "Auto", 5.5, "-5", "5.5 seconds"]) assert.throws(() => validateHappyWanRequest({ ...base, duration }), /2 to 45/);
  for (const resolution of ["4K", "1080p-esr", "auto"]) assert.throws(() => validateHappyWanRequest({ ...base, resolution }), /1080p/);
  for (const patch of [{ startFrames: [image, image] }, { images: Array(51).fill(image) }, { videos: Array(11).fill(video) }, { audio: Array(11).fill(audio) }, { images: [image], startFrames: [image] }, { audio: [audio], endFrames: [image] }]) assert.throws(() => validateHappyWanRequest({ ...base, ...patch }), error => error.status === 400);
  assert.throws(() => validateHappyWanRequest({ ...base, prompt: "x".repeat(25001) }), /25,000/);
  assert.throws(() => validateHappyWanRequest({ ...base, provider: "atlas", prompt: "x".repeat(20001) }), /20,000/);
  assert.equal(buildAtlasVideoRequest({ ...base }).model, "alibaba/happywan/text-to-video");
  assert.throws(() => buildHappyWanInput({ ...base, provider: "krea", images: [image + "x".repeat(1024)] }), /1,024/);
});

test("named references bind once, including voices, aliases, spaces and provider-native ordering", () => {
  const refs = { images: [{ label: "Hero Name", aliases: ["Double"] }], videos: [{ label: "Motion" }], audio: [{ label: "Voice" }] };
  assert.equal(rewriteHappyWanMentions("@Hero Name / @Double follows @Motion, speaking like @Voice and @Audio1", refs), "Image 1 / Image 1 follows Video 1, speaking like Audio 1 and Audio 1");
  assert.equal(rewriteHappyWanMentions("@Hero Name @Motion @Voice", { ...refs, provider: "atlas" }), "\u56fe1 \u89c6\u98911 \u97f3\u98911");
  assert.equal(rewriteHappyWanMentions("crew@example.com", refs), "crew@example.com");
  assert.throws(() => rewriteHappyWanMentions("@Missing", refs), /no matching/);
  assert.throws(() => rewriteHappyWanMentions("@Hero", { images: [{ label: "Hero" }, { label: "Hero" }] }), /ambiguous/);
});

test("Director forwards a 45-second compiled scene and audio without changing the default model", () => {
  assert.equal(videoDefaultModel, "Seedance 2.5");
  assert.equal(filmDirectorVideoDuration("HappyWan", 45), "45 seconds");
  assert.equal(filmDirectorVideoResolution("HappyWan", "720p"), "720p");
  const filmDirector = { videoModel: "HappyWan Prime", finalPrompt: base.prompt, durationSeconds: "45", resolution: "720p", aspectRatio: "21:9", audioMode: "silent" };
  const request = buildVideoGenerationRequest({ node: { id: "video", data: { model: "HappyWan" } }, prompt: base.prompt, filmDirector });
  assert.equal(request.model, "HappyWan Prime"); assert.equal(request.duration, "45 seconds");
  assert.equal(request.prompt, base.prompt); assert.equal(request.generateAudio, false);
  assert.equal(request.seedanceDraft, undefined);
});

test("Director rejects incompatible model-switch revisions without changing the saved plan", async t => {
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => { requests++; throw new Error("No paid requests allowed"); });
  const current = { skillVideoModel: "HappyWan", skillDurationSeconds: "45", skillResolution: "1080p", resultText: "Original plan" };
  const before = structuredClone(current);
  for (const result of [
    { videoModel: "Seedance 2.5", durationSeconds: "45" },
    { videoModel: "HappyWan Prime", durationSeconds: "15", resolution: "4K" }
  ]) assert.throws(() => filmDirectorRevisionStatePatch(current, result), /Existing work has been preserved/);
  assert.deepEqual(current, before);
  for (const model of happyWanModels) for (const durationSeconds of ["2", "45"]) {
    assert.doesNotThrow(() => validateFilmDirectorModelSettings({ videoModel: model, durationSeconds, resolution: "1080p" }));
  }
  const invalid = { skillVideoModel: "HappyWan", skillDurationSeconds: "15", skillResolution: "4K" };
  await assert.rejects(runSkillDirectorNode({ node: { data: invalid }, incoming: {}, sourceLabel: () => "" }), /supports 480p, 720p or 1080p/);
  assert.throws(() => buildVideoGenerationRequest({ node: { data: { model: "HappyWan" } }, prompt: "A scene",
    filmDirector: { videoModel: "HappyWan", durationSeconds: "15", resolution: "4K" } }), /supports 480p, 720p or 1080p/);
  assert.equal(requests, 0);
});

test("canvas preserves every HappyWan audio/video alias while uploading each file only once", async () => {
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  const extract = (name, next) => editor.slice(editor.indexOf(name), editor.indexOf(next, editor.indexOf(name)));
  const uniqueAssetItems = new Function(extract("function uniqueAssetItems(", "function connectedAssetLabels(") + ";return uniqueAssetItems;")();
  for (const provider of ["fal", "krea", "atlas"]) {
    const h = harness();
    let submitted;
    const dependencies = {
      videoModelSupportsFilmDirector, normalizeFilmDirectorVideoModel, isHappyWanModel, buildVideoGenerationRequest, uniqueAssetItems,
      videoDirectorRunIssue: () => "", connectedDirectorPackageSource: () => null, directorPackageForVideo: () => null,
      videoModelSupportsCharacterInput: () => true, connectedCharacterReferences: () => [], connectedCharacterVoiceUrls: () => [],
      characterVoiceReferenceInputs: () => [], connectedAssetItems: (items = []) => items, connectedAssetUrls: () => [],
      normalizeVideoGenerationResult: data => data,
      nodeApi: { generateVideo: async request => { submitted = request; return { response: { ok: true }, data: await h.generate(request, { [`${provider}Key`]: "test" }) }; } }
    };
    const code = extract("async function runVideoModelGeneration(", "async function runUtilityVideoGeneration(");
    const run = new Function(...Object.keys(dependencies), code + ";return runVideoModelGeneration;")(...Object.values(dependencies));
    const result = await run({ node: { id: "video", data: base }, prompt: "Follow @Motion12 while speaking like @Voice12.",
      incoming: { referenceAudioIn: Array.from({ length: 12 }, (_, i) => ({ url: "/uploads/voice.wav", label: `Voice${i + 1}` })),
        referenceVideoIn: Array.from({ length: 12 }, (_, i) => ({ url: "/uploads/motion.mp4", label: `Motion${i + 1}` })) }, index: 0 });
    assert.equal(submitted.referenceAudioLabels.length, 12);
    assert.equal(result.submittedPrompt, provider === "atlas" ? "Follow \u89c6\u98911 while speaking like \u97f3\u98911." : "Follow Video 1 while speaking like Audio 1.");
    assert.equal(h.calls.filter(call => call.action === "upload").length, 2);
    assert.equal(h.calls.filter(call => call.action === "submit").length, 1);
  }
});

test("Director analyzes HappyWan references up to 45 seconds without reusing another model's shorter cache", async () => {
  const url = "/uploads/reference.mp4";
  for (const mode of ["camera", "reference"]) {
    assert.notEqual(filmDirectorReferenceVideoCacheKey(mode, url, 45), filmDirectorReferenceVideoCacheKey(mode, url, 30));
  }
  assert.equal(filmDirectorReferenceVideoCacheKey("extend", url, 45), filmDirectorReferenceVideoCacheKey("extend", url));
  const source = await readFile(new URL("../server/index.js", import.meta.url), "utf8");
  const start = source.indexOf("async function describeFilmDirectorReferenceVideo(");
  const code = source.slice(start, source.indexOf("async function detectFilmDirectorSceneCuts(", start));
  let sourceDuration = 45, analyzedDuration, audioDuration;
  const dependencies = {
    normalizeFilmDirectorReferenceVideoBlueprint, isHappyWanModel, path,
    resolveLocalAssetPathFromUrl: async () => ({ filePath: "/fixture.mp4" }),
    probeVideoFile: async () => ({ duration: sourceDuration }), positiveNumber: Number,
    randomUUID: () => "fixture", outputsDir: "/fixture", mkdir: async () => {}, rm: async () => {},
    filmDirectorCutLimit: () => 25,
    detectFilmDirectorSceneCuts: async (_file, duration) => { analyzedDuration = duration; return []; },
    selectFilmDirectorCameraCuts: () => [],
    filmDirectorCameraShotRanges: duration => [{ number: 1, startSeconds: 0, endSeconds: duration, durationSeconds: duration }],
    describeFilmDirectorReferenceAudio: async (_file, _directory, duration) => { audioDuration = duration; return { detected: false, usages: [] }; },
    createFilmDirectorPerformanceStrip: async () => {}, createFilmDirectorCameraStrip: async () => {},
    filmDirectorVideoSampleTimes: () => [0, 1], runFfmpeg: async () => {}, formatFfmpegSeconds: String,
    runMediaDescriptionLlm: async ({ falModel, openAiModel, atlasModel, mediaType }) => {
      assert.equal(mediaType, "image");
      assert.equal(falModel, "openai/gpt-6.3-astra");
      assert.equal(openAiModel, "gpt-6.3-astra");
      assert.equal(atlasModel, "gpt-6-astra");
      return { text: '{"endingState":"Still frame"}', usages: [] };
    },
    directorModels: directorLlmModels({}), skillDirectorStructuredObject: JSON.parse
  };
  const analyze = new Function(...Object.keys(dependencies), code + ";return describeFilmDirectorReferenceVideo;")(...Object.values(dependencies));
  assert.match((await analyze({ url }, "extend", "Seedance 2.5")).description, /Still frame/);
  for (const model of [...happyWanModels, "Seedance 2.5"]) for (const duration of [2, 45, 80]) {
    sourceDuration = duration;
    const limit = isHappyWanModel(model) ? 45 : 30;
    for (const mode of ["camera", "reference"]) {
      const result = await analyze({ url }, mode, model);
      assert.equal(analyzedDuration, Math.min(duration, limit));
      if (mode === "reference") assert.equal(audioDuration, analyzedDuration);
      assert.equal(Number(result.blueprint.durationSeconds), Math.max(isHappyWanModel(model) ? 2 : 4, analyzedDuration));
      assert.equal(result.blueprint.shots[0].endSeconds, analyzedDuration);
    }
  }
});

test("estimates include reference-video billing; unknown quotes never mean free", () => {
  assert.equal(estimateHappyWanCost({ duration: 5, resolution: "720p" }).amountUsd, 0.5);
  assert.equal(estimateHappyWanCost({ model: "HappyWan Prime", duration: 5, resolution: "720p", hasVideoReference: true, referenceVideoDurationSeconds: 5 }).amountUsd, 1.12);
  assert.equal(estimateVideoRunCost({ model: "HappyWan", duration: 10, resolution: "1080p", batchCount: 2 }), 4);
  assert.equal(generationEstimate({ kind: "video", model: "HappyWan", hasVideoReference: true }).amountUsd, null);
  assert.equal(estimateHappyWanCost({ provider: "atlas" }).amountUsd, null);
  const endpoint = happyWanEndpoint("HappyWan", "krea");
  const parsed = parseKreaPricing({ openapi: "3.1.0", paths: { [endpoint]: { post: { "x-krea-pricing": { type: "fixed", currency: "USD", unit: "request",
    price_points: [{ amount: 9, dimensions: { duration: 45, resolution: "1080p" } }] } } } } }).find(item => item.id === `krea:${endpoint}`);
  assert.equal(parsed.entry.points[0].amount, 9);
  try {
    setPricingCatalog({ version: 1, revision: "happywan-invalid", entries: { [`krea:${endpoint}`]: { ...parsed.entry, invalidatedAt: new Date().toISOString() } } });
    assert.equal(estimateHappyWanCost({ provider: "krea", duration: 45 }).amountUsd, null);
  } finally { setPricingCatalog({ version: 1, revision: "happywan-reset", entries: {} }); }
});

function harness(overrides = {}) {
  const calls = [];
  const assets = { image: { mimeType: "image/png", width: 1920, height: 1080, bytes: 1000 },
    video: { mimeType: "video/mp4", width: 1920, height: 1080, bytes: 1000, duration: 5, fps: 24 },
    audio: { mimeType: "audio/wav", bytes: 1000, duration: 5 } };
  const upload = provider => async (url, key) => { calls.push({ action: "upload", provider, url, key }); return `https://assets.example${url}`; };
  const generate = createHappyWanGenerator({
    isLocalAssetUrl: url => url.startsWith("/uploads/"),
    inspectAsset: async (url, kind) => { calls.push({ action: "inspect", url }); return assets[kind]; },
    createClient: options => ({ ...options }),
    uploadToFal: upload("fal"), uploadToKrea: upload("krea"), uploadToAtlas: upload("atlas"),
    subscribeFal: async (endpoint, { input }, _context, _client, key) => { calls.push({ action: "submit", provider: "fal", endpoint, input, key }); return { requestId: "job", data: { video: { url: video } } }; },
    runKreaGeneration: async options => { calls.push({ action: "submit", provider: "krea", ...options }); return { requestId: "job", job: { result: { urls: [video] } } }; },
    runAtlasGeneration: async options => { calls.push({ action: "submit", provider: "atlas", ...options }); return { requestId: "job", url: video }; },
    ...overrides
  });
  return { calls, generate, assets };
}

for (const provider of ["fal", "krea", "atlas"]) test(`${provider} performs full preflight, preserves Director identity/voice and submits once`, async () => {
  const h = harness();
  const result = await h.generate({ ...base, prompt: "@Hero follows @Motion while speaking like @Voice.",
    referenceImageUrls: ["/uploads/hero.png", "/uploads/hero.png"], referenceImageLabels: ["Hero", "Double"],
    referenceVideoUrls: ["/uploads/motion.mp4"], referenceVideoLabels: ["Motion"],
    referenceAudioUrls: ["/uploads/voice.wav"], referenceAudioLabels: ["Voice"],
    directorReferences: [{ type: "character", url: "/uploads/hero.png", tag: "Hero" }], filmDirector: { finalPrompt: base.prompt }
  }, { [`${provider}Key`]: "captured-key" });
  assert.equal(h.calls.filter(c => c.action === "submit").length, 1);
  assert.equal(h.calls.filter(c => c.action === "upload").length, 3);
  assert.equal(result.settings.referenceImageCount, 1);
  assert.equal(result.settings.referenceAudioCount, 1);
  assert.equal(result.settings.directorPromptMode, "compiled narrative");
  assert.equal(result.settings.referenceVideoDurationSeconds, 5);
  const firstUpload = h.calls.findIndex(c => c.action === "upload");
  assert.ok(h.calls.slice(firstUpload).every(c => c.action !== "inspect"));
  assert.equal(result.cost.amountUsd, provider === "atlas" ? null : 10);
  const submission = h.calls.find(c => c.action === "submit");
  if (provider === "krea") assert.equal(submission.waitUntilTerminal, true);
});

test("invalid or incompatible references stop before uploading or spending", async () => {
  for (const patch of [{ duration: "46 seconds" }, { resolution: "4K" }, { prompt: "@Missing" },
    { referenceImageUrls: ["https://external.example/a.png"] }, { referenceAudioUrls: ["/uploads/voice.wav"], startFrameUrls: ["/uploads/a.png"] },
    { referenceImageUrls: Array.from({ length: 51 }, (_, i) => `/uploads/${i}.png`) }]) {
    const h = harness(); await assert.rejects(h.generate({ ...base, ...patch }, { falKey: "test" }));
    assert.equal(h.calls.length, 0);
  }
  for (const invalid of [{ duration: 46 }, { fps: 12 }, { bytes: 101 * 1024 * 1024 }]) {
    const h = harness(); Object.assign(h.assets.video, invalid);
    await assert.rejects(h.generate({ ...base, referenceVideoUrls: ["/uploads/clip.mp4"] }, { falKey: "test" }));
    assert.ok(h.calls.every(c => c.action === "inspect"));
  }
  const h = harness(); h.assets.audio.duration = 25;
  await assert.rejects(h.generate({ ...base, referenceAudioUrls: ["/uploads/one.wav", "/uploads/two.wav"] }, { falKey: "test" }), /total no more than 45/);
  assert.ok(h.calls.every(c => c.action === "inspect"));
});

test("captured provider/key never changes or falls back after an uncertain submission", async () => {
  const credentials = { kreaKey: "original", atlasKey: "fallback" };
  const h = harness({ runKreaGeneration: async options => { assert.equal(options.apiKey, "original"); throw new Error("uncertain"); } });
  await assert.rejects(h.generate(base, credentials), /uncertain/);
  assert.equal(h.calls.some(c => c.provider === "atlas"), false);
  let submissions = 0;
  const f = harness({ subscribeFal: async () => { submissions++; throw new Error("lost response"); } });
  await assert.rejects(f.generate(base, { falKey: "test", kreaKey: "fallback" }), /lost response/);
  assert.equal(submissions, 1);
  assert.equal(f.calls.some(c => c.provider === "krea"), false);
});

test("the original key survives changes during inspection and uploads", async () => {
  const credentials = { kreaKey: "original", atlasKey: "fallback" };
  const h = harness({ inspectAsset: async () => {
    credentials.kreaKey = "changed";
    return { mimeType: "image/png", width: 640, height: 480, bytes: 1000 };
  } });
  await h.generate({ ...base, referenceImageUrls: ["/uploads/hero.png"] }, credentials);
  assert.equal(h.calls.find(call => call.action === "upload").key, "original");
  assert.equal(h.calls.find(call => call.action === "submit").apiKey, "original");
});

test("settled Fal charges replace estimates without another generation", async () => {
  const h = harness({ readFalCharge: async (requestId, endpoint, key) => {
    assert.equal(requestId, "job"); assert.equal(key, "original");
    assert.equal(endpoint, "alibaba/happy-wan/text-to-video");
    return { amountUsd: 4.5, estimated: false, pricingStatus: "actual" };
  } });
  const result = await h.generate(base, { falKey: "original" });
  assert.equal(result.cost.amountUsd, 4.5); assert.equal(result.cost.estimated, false);
  assert.equal(h.calls.filter(call => call.action === "submit").length, 1);
});
