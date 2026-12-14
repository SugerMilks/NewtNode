import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import * as image25 from "../src/openAiImage26.js";
import * as seedream55 from "../src/seedream55.js";
import * as nanoBanana3 from "../src/nanoBanana3.js";
import * as modelOptions from "../src/modelOptions.js";
import { imageModelNames, imageModelOptions, normalizeModelPreferences, openAiImageAspectRatios } from "../src/modelOptions.js";
import { normalizeOpenAiImage2Quality } from "../src/openAiImage2.js";
import { buildKreaImageInput, kreaEndpointForModel, supportsKreaModel, normalizeKreaImageResolution } from "../src/kreaApi.js";
import { estimateImageRunCost } from "../src/generationPricing.js";
import { reserveMyNewtCost } from "../server/my-newt-budget.js";
import { kreaPricingModels } from "../server/pricing-sources.js";
import { nodeApi } from "../src/api/newtApi.js";
import { runImageModelGeneration } from "../src/nodeRunners/mediaModels.js";
import sharp from "sharp";
import { normalizeOpenAiEditMask, openAiImage26Mask } from "../server/openai-edit-mask.js";

const server = await readFile(new URL("../server/index.js", import.meta.url), "utf8");
function serverFunction(name) {
  const start = server.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return `${server.slice(start - 6, start) === "async " ? "async " : ""}${server.slice(start, server.indexOf("\n}", start) + 2)}`;
}
function serverHelpers(deps, names) {
  deps = { ...seedream55, ...nanoBanana3, ...deps };
  return new Function(...Object.keys(deps), `${names.map(serverFunction).join("\n")}\nreturn {${names.join(",")}};`)(...Object.values(deps));
}
const sizes = serverHelpers({}, ["normalizeOpenAiImageSize", "openAiImageSizeForAspectRatio", "aspectRatioNumber", "roundOpenAiImageDimension"]);
const models = Object.values(image25.openAiImage26Models);
const prompt = "Keep the subject and edit only the background.";

test("legacy names and disabled preferences migrate by variant without touching history", () => {
  for (const variant of ["Sunburst", "Flare"]) {
    const old = `OpenAI Image 2.5 ${variant}`, next = `OpenAI Image 2.6 ${variant}`;
    assert.equal(image25.migrateOpenAiImageModel(old), next);
    assert.equal(image25.migrateOpenAiImageModel(`openai/gpt-image-2.5/${variant.toLowerCase()}/edit`), next);
    const preferences = normalizeModelPreferences({ image: { [old]: false } }).image;
    assert.equal(preferences[next], false);
    assert.equal(old in preferences, false);
    assert.equal(normalizeModelPreferences({ image: { [old]: false, [next]: true } }).image[next], true);
    const history = [{ model: old, cost: { amountUsd: 0.12 } }];
    const settings = image25.migrateOpenAiImageSettings({ model: old, resultItems: history, job: { model: old } });
    assert.equal(settings.model, next);
    assert.equal(settings.resultItems, history);
    assert.equal(settings.job.model, old);
  }
});

test("2.6 masks invert alpha only for Fal and leave restoration masks unchanged", async () => {
  const buffer = await sharp(Buffer.from([255,255,255,0, 255,255,255,255, 255,255,255,128]),
    { raw: { width: 3, height: 1, channels: 4 } }).png().toBuffer();
  const mask = { buffer, fileName: "edit-mask.png", mimeType: "image/png" };
  const converted = await openAiImage26Mask(mask);
  assert.deepEqual([...await sharp(converted.buffer).greyscale().raw().toBuffer()], [255,0,127]);
  assert.equal(mask.buffer, buffer);
  assert.equal((await sharp(buffer).metadata()).hasAlpha, true);
});

test("old backends cannot receive 2.6 generation or masked edit submissions", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async url => { calls.push(url); return Response.json({ routes: {} }); });
  await assert.rejects(nodeApi.generateImage({ model: models[0], prompt }), /Restart NewtNode/);
  const form = new FormData(); form.set("model", models[0]);
  await assert.rejects(nodeApi.editImage(form), /Restart NewtNode/);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(url => url.endsWith("/api/health")));
});

test("a backend with only legacy 2.6 support cannot silently downgrade Maximum quality", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async url => { calls.push(url); return Response.json({ routes: { gptImage26: true } }); });
  await assert.rejects(nodeApi.generateImage({ model: models[0], prompt, quality: "max" }), /Restart NewtNode/);
  const form = new FormData(); form.set("model", models[0]); form.set("quality", "max");
  await assert.rejects(nodeApi.editImage(form), /Restart NewtNode/);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(url => url.endsWith("/api/health")));
});

test("Image 2.6 variants are registered without replacing Image 2 or saved preferences", () => {
  for (const model of models) {
    assert.ok(imageModelOptions.includes(model));
    assert.equal(normalizeModelPreferences().image[model], true);
    assert.equal(normalizeModelPreferences({ image: { [model]: false } }).image[model], false);
    assert.ok(supportsKreaModel("image", model));
  }
  assert.ok(imageModelOptions.includes(imageModelNames.openAiImage2));
  assert.equal(image25.isOpenAiImage26Model(imageModelNames.openAiImage2), false);
  assert.equal(image25.normalizeOpenAiImage26Quality("MAX"), "max");
  assert.equal(image25.normalizeOpenAiImage26Quality("xhigh"), "xhigh");
  assert.equal(image25.normalizeOpenAiImage26Quality("auto"), "auto");
  assert.equal(image25.normalizeOpenAiImage26Quality("auto", "krea"), "high");
});

test("backend resolves both 2.6 variants before the legacy OpenAI match", () => {
  const { resolveImageModel } = serverHelpers({ ...image25, imageModelNames, isRetiredNanoBanana2Model: () => false,
    httpError: (status, message) => Object.assign(new Error(message), { status }) }, ["resolveImageModel"]);
  for (const variant of ["sunburst", "flare"]) {
    for (const name of [image25.openAiImage26Models[variant], `gpt-image-2.6-${variant}`, `gpt-image-2.5-${variant}`]) {
      const selected = resolveImageModel(name);
      assert.equal(selected.provider, "fal-openai-image-26");
      assert.equal(selected.id, `openai/gpt-image-2.6/${variant}/text-to-image`);
    }
  }
  assert.equal(resolveImageModel("OpenAI Image 2").id, "openai/gpt-image-2");
  assert.throws(() => resolveImageModel("gpt-image-2.6"), /Sunburst or Flare/);
});

test("Fal 2.6 request builder preserves edits, mask, quality, alpha and all references", () => {
  for (const model of models) {
    const variant = image25.openAiImage26Variant(model);
    const base = { model, prompt, size: "1280x720", quality: "max", background: "transparent" };
    const generated = image25.buildOpenAiImage26FalRequest(base);
    assert.equal(generated.endpoint, `openai/gpt-image-2.6/${variant}/text-to-image`);
    assert.deepEqual(generated.input, { prompt, image_size: { width: 1280, height: 720 }, quality: "max", reasoning_effort: "high", background: "transparent", num_images: 1, output_format: "png", sync_mode: false });
    for (const quality of ["auto", "low", "medium", "high", "xhigh", "max"]) for (const planningEffort of ["low", "medium", "high"]) {
      const { input } = image25.buildOpenAiImage26FalRequest({ ...base, quality, planningEffort });
      assert.equal(input.quality, quality);
      assert.equal(input.reasoning_effort, planningEffort);
    }
    assert.throws(() => image25.buildOpenAiImage26FalRequest({ ...base, planningEffort: "max" }), /planning effort/);
    const imageUrls = Array.from({ length: 16 }, (_, i) => `https://example.com/${i}.png`);
    const edit = image25.buildOpenAiImage26FalRequest({ ...base, imageUrls, maskUrl: "https://example.com/mask.png" });
    assert.equal(edit.endpoint, `openai/gpt-image-2.6/${variant}/edit`);
    assert.deepEqual(edit.input.image_urls, imageUrls);
    assert.equal(edit.input.mask_url, "https://example.com/mask.png");
    assert.throws(() => image25.buildOpenAiImage26FalRequest({ ...base, imageUrls: [...imageUrls, "extra"] }), /16 reference/);
    assert.throws(() => image25.buildOpenAiImage26FalRequest({ ...base, maskUrl: "mask" }), /reference image/);
  }
});

test("all exposed Fal aspect/resolution combinations meet 2.6 size limits", () => {
  for (const aspectRatio of openAiImageAspectRatios) for (const resolution of ["1K", "2K", "4K"]) {
    const size = sizes.normalizeOpenAiImageSize({ aspectRatio, resolution });
    assert.doesNotThrow(() => image25.buildOpenAiImage26FalRequest({ model: models[0], prompt, size }), `${aspectRatio} ${resolution} ${size}`);
  }
  for (const size of ["1024x1000", "512x512", "4096x4096", "3840x768", "3840x3840"]) {
    assert.throws(() => image25.buildOpenAiImage26FalRequest({ model: models[0], prompt, size }), /dimensions/);
  }
});

test("Fal generation transport routes text and masked edits to the correct variant", async () => {
  const calls = [], uploadedMasks = [];
  const helpers = serverHelpers({ ...image25, ...sizes, imageModelNames, normalizeOpenAiImage2Quality,
    normalizeOpenAiEditMask, openAiImage26Mask,
    subscribeFal: async (endpoint, options) => { calls.push({ endpoint, ...options }); return { data: { images: [{ url: "https://example.com/result.png" }] } }; },
    firstFalImageResult: (data) => data.images[0], uploadImageInputToFal: async (image) => {
      if (image.fileName === "edit-mask.png") uploadedMasks.push(image.buffer);
      return `https://example.com/${image.fileName}`;
    },
    httpError: (status, message) => Object.assign(new Error(message), { status })
  }, ["generateFalOpenAiImage2FromInputs", "openAiSizeToFalImageSize", "promptWithReferenceLabels"]);
  const buffer = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#fff" } }).png().toBuffer();
  for (const model of [...models, imageModelNames.openAiImage2]) {
    for (const edit of [false, true]) {
      const result = await helpers.generateFalOpenAiImage2FromInputs({ model, prompt, aspectRatio: "16:9", resolution: "2K", quality: "xhigh", background: "transparent",
        imageInputs: edit ? [{ fileName: "base.png", label: "@Park", buffer }] : [], editMaskInput: edit ? { fileName: "mask.png", buffer } : null });
      const call = calls.at(-1);
      const variant = image25.openAiImage26Variant(model);
      assert.equal(call.endpoint, variant ? `openai/gpt-image-2.6/${variant}/${edit ? "edit" : "text-to-image"}` : `openai/gpt-image-2${edit ? "/edit" : ""}`);
      assert.equal(result.quality, variant ? "xhigh" : "high");
      assert.equal(call.input.reasoning_effort, variant ? "high" : undefined);
      if (edit) {
        assert.match(call.input.prompt, /@Park/);
        assert.deepEqual(call.input.image_urls, ["https://example.com/base.png"]);
        assert.equal(call.input.mask_url, "https://example.com/edit-mask.png");
        assert.equal(result.maskedEdit.source, buffer);
        assert.equal((await sharp(result.maskedEdit.mask).metadata()).hasAlpha, true);
        if (!variant) assert.equal(result.maskedEdit.mask, uploadedMasks.at(-1));
      } else {
        assert.equal(result.maskedEdit, null);
      }
    }
  }
  assert.equal(uploadedMasks.length, 3);
  for (const [index, mask] of uploadedMasks.entries()) {
    assert.equal((await sharp(mask).metadata()).hasAlpha, index === 2);
    const pixels = await (index === 2 ? sharp(mask).extractChannel(3) : sharp(mask)).raw().toBuffer();
    assert.equal(pixels.every(value => value === (index === 2 ? 0 : 255)), true);
  }
});

test("Fal rejects mismatched wardrobe masks before uploading or submitting either GPT model", async () => {
  const helpers = serverHelpers({ ...image25, ...sizes, imageModelNames, normalizeOpenAiImage2Quality, normalizeOpenAiEditMask,
    subscribeFal: () => assert.fail("No paid request"), uploadImageInputToFal: () => assert.fail("No upload"),
    httpError: (status, message) => Object.assign(new Error(message), { status })
  }, ["generateFalOpenAiImage2FromInputs", "promptWithReferenceLabels"]);
  const base = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#777" } }).png().toBuffer();
  const mask = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).png().toBuffer();
  for (const model of [...models, imageModelNames.openAiImage2]) {
    await assert.rejects(helpers.generateFalOpenAiImage2FromInputs({ model, prompt,
      imageInputs: [{ buffer: base }, { buffer: mask }], editMaskInput: { buffer: mask } }), /first reference image dimensions/);
    await assert.rejects(helpers.generateFalOpenAiImage2FromInputs({ model, prompt, editMaskInput: { buffer: mask } }), /reference image/);
  }
});

test("Krea sends all nine current aspect ratios at 1K/2K/4K with 10 references intact", () => {
  assert.deepEqual(image25.openAiImage26KreaAspectRatios, ["16:9", "2:1", "3:2", "4:3", "1:1", "3:4", "2:3", "1:2", "9:16"]);
  assert.deepEqual(image25.openAiImage26KreaResolutionOptions, ["1K", "2K", "4K"]);
  const referenceUrls = Array.from({ length: 10 }, (_, i) => `https://example.com/${i}.png`);
  for (const modelName of models) {
    const variant = image25.openAiImage26Variant(modelName);
    assert.equal(kreaEndpointForModel("image", modelName), `/generate/image/openai/gpt-image-2.6-${variant}`);
    for (const aspectRatio of image25.openAiImage26KreaAspectRatios) for (const resolution of image25.openAiImage26KreaResolutionOptions) {
      const input = buildKreaImageInput({ modelName, prompt, referenceUrls, aspectRatio, resolution, quality: "max" });
      assert.deepEqual(input, { prompt, image_urls: referenceUrls, aspect_ratio: aspectRatio, resolution, quality: "max", ...(variant === "flare" ? { background: "auto" } : {}) });
      assert.equal(normalizeKreaImageResolution(modelName, resolution), resolution);
    }
    const base = { model: modelName, resolution: "1K", aspectRatio: "1:1" };
    for (const invalid of [{ resolution: "8K" }, { aspectRatio: "21:9" }, { referenceCount: 11 }, { editMaskDataUrl: "mask" }]) {
      assert.throws(() => image25.validateOpenAiImage26KreaRequest({ ...base, ...invalid }), { status: 400 });
    }
  }
  assert.throws(() => buildKreaImageInput({ modelName: models[0], prompt, resolution: "1K", aspectRatio: "1:1", background: "transparent" }), /background/);
  assert.equal(buildKreaImageInput({ modelName: models[1], prompt, resolution: "1K", aspectRatio: "1:1", background: "transparent" }).background, "transparent");
});

test("Krea selection normalizes sizes and unsupported backgrounds without reducing quality", () => {
  assert.deepEqual(image25.openAiImage26KreaSelection({ model: models[0], aspectRatio: "9:16", resolution: "4K", quality: "max", background: "transparent" }),
    { aspectRatio: "9:16", resolution: "4K", quality: "max", background: "auto" });
  assert.equal(image25.openAiImage26KreaSelection({ aspectRatio: "Auto" }).aspectRatio, "Auto");
  assert.equal(image25.openAiImage26KreaSelection({ aspectRatio: "21:9" }).aspectRatio, "2:1");
  for (const aspectRatio of image25.openAiImage26KreaAspectRatios) for (const resolution of image25.openAiImage26KreaResolutionOptions) {
    const selection = image25.openAiImage26KreaSelection({ aspectRatio, resolution, quality: "medium" });
    assert.equal(selection.aspectRatio, aspectRatio); assert.equal(selection.resolution, resolution); assert.equal(selection.quality, "medium");
  }
});

test("Image Model and creative node controls share current Krea formats and preserve them on reload", async () => {
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  const deps = { ...modelOptions, ...image25, ...seedream55, ...nanoBanana3, isRetiredNanoBanana2Model: () => false };
  const functions = (source, names, extra = {}) => {
    const scope = { ...deps, ...extra };
    const code = names.map(name => {
      const start = source.indexOf(`function ${name}(`);
      assert.ok(start >= 0, name);
      return source.slice(start, source.indexOf("\n}", start) + 2);
    }).join("\n");
    return new Function(...Object.keys(scope), `${code}\nreturn {${names.join(",")}};`)(...Object.values(scope));
  };
  const nodes = functions(editor, ["imageModelAspectRatioOptions", "imageModelSupportedAspectRatios", "imageModelResolutionOptions", "isOpenAiImageModel", "normalizeImageModelAspectRatio", "isAutoImageAspectRatio", "extractAspectRatio"]);
  for (const model of models) {
    assert.deepEqual(nodes.imageModelAspectRatioOptions(model, "krea"), ["Auto", ...image25.openAiImage26KreaAspectRatios]);
    assert.deepEqual(nodes.imageModelResolutionOptions(model, "krea"), ["1K", "2K", "4K"]);
    for (const ratio of image25.openAiImage26KreaAspectRatios) {
      assert.equal(nodes.normalizeImageModelAspectRatio(ratio, model), ratio);
    }
  }
  const storyboardOptions = new Function("openAiImage26KreaAspectRatios", `${editor.match(/const storyboardAspectRatioOptions = .*;/)[0]} return storyboardAspectRatioOptions;`)(image25.openAiImage26KreaAspectRatios);
  const serverBoardOptions = new Function(`${server.match(/const storyboardAspectRatioOptions = .*;/)[0]} return storyboardAspectRatioOptions;`)();
  for (const ratio of image25.openAiImage26KreaAspectRatios) {
    assert.ok(storyboardOptions.includes(ratio)); assert.ok(serverBoardOptions.includes(ratio));
  }
  const explore = editor.slice(editor.indexOf('if (node.type === "explore") {'), editor.indexOf('if (node.type === "explore") {') + 1600);
  assert.match(explore, /modelOptions=\{model =>/);
  assert.match(explore, /ratios: imageModelAspectRatioOptions\(model, generationProvider\)/);
  assert.match(explore, /resolutions: imageModelResolutionOptions\(model, generationProvider\)/);
  assert.match(explore, /isOpenAiImage26Model\(model\) \? openAiImage26Qualities\(generationProvider\)/);
});

test("Krea transport records the variant and adapts Auto, rejecting invalid requests before upload", async () => {
  const calls = [], uploads = [], history = [];
  const { runKreaImageModel } = serverHelpers({ ...image25, imageModelNames, normalizeOpenAiImage2Quality,
    process: { env: { KREA_API_KEY: "test-only-not-a-key" } }, kreaEndpointForModel, normalizeKreaImageResolution, buildKreaImageInput,
    uploadLocalOutputToKrea: async (url) => { uploads.push(url); return `https://example.com${url}`; },
    cleanImagePromptLabel: (label) => label, safePathSegment: (name) => name,
    runKreaGeneration: async (request) => { calls.push(request); return { requestId: "job", job: {} }; },
    extractKreaJobResultUrl: () => "https://example.com/result.png",
    downloadImage: async () => ({ publicPath: "/outputs/full.png", thumbnailPublicPath: "/outputs/thumb.jpg" }),
    appendHistory: async (row) => history.push(row), projectFromBody: () => ({}), nodeFromBody: () => ({})
  }, ["runKreaImageModel", "promptWithReferenceLabels"]);
  for (const model of models) {
    const selectedModel = { displayName: model };
    const options = { prompt, selectedModel, imagePromptUrls: ["/uploads/base.png"], imagePromptLabels: ["@Park"], cleanReferenceLabels: ["@Park"], aspectRatio: "16:9", requestedAspectRatio: "Auto" };
    const req = { body: { model, resolution: "4K", aspectRatio: "16:9", requestedAspectRatio: "Auto", quality: "max" } };
    const result = await runKreaImageModel(req, { json: (value) => value }, options);
    assert.equal(result.image.localUrl, "/outputs/full.png");
    assert.equal(result.cost.amountUsd, null);
    assert.equal(history.at(-1).modelName, model);
    assert.equal(history.at(-1).settings.quality, "max");
    assert.equal(calls.at(-1).input.aspect_ratio, "16:9");
    assert.equal(calls.at(-1).input.resolution, "4K");
    assert.equal(history.at(-1).settings.resolution, "4K");
    assert.match(calls.at(-1).input.prompt, /@Park/);
    await runKreaImageModel(req, { json: value => value }, { ...options, requestedAspectRatio: "16:9" });
    assert.equal(calls.at(-1).input.aspect_ratio, "16:9");
    const before = [calls.length, uploads.length];
    await assert.rejects(runKreaImageModel({ body: { ...req.body, resolution: "8K" } }, {}, options), /1K/);
    await assert.rejects(runKreaImageModel(req, {}, { ...options, aspectRatio: "21:9", requestedAspectRatio: "21:9" }), /supported format/);
    await assert.rejects(runKreaImageModel({ body: { ...req.body, editMaskDataUrl: "mask" } }, {}, options), /masks/);
    assert.deepEqual([calls.length, uploads.length], before);
  }
});

test("2.6 pricing is unknown, never legacy Image 2 pricing or a free Newt run", () => {
  for (const model of models) for (const provider of ["fal", "krea"]) {
    const estimate = estimateImageRunCost({ model, provider, batchCount: 4, quality: "max" });
    assert.equal(estimate, null);
    assert.equal(image25.openAiImage26Cost({ model, provider }).amountUsd, null);
    assert.throws(() => reserveMyNewtCost({ spent: 0, settings: { budget: 5 } }, "run", estimate, model), /No reliable price/);
  }
  assert.ok(estimateImageRunCost({ model: "OpenAI Image 2" }) > 0);
  for (const variant of ["sunburst", "flare"]) {
    assert.ok(kreaPricingModels.some(([endpoint]) => endpoint.endsWith(`gpt-image-2.6-${variant}`)));
  }
});

test("batched Image Model runner preserves 2.6 settings, labels and full-resolution results", async (t) => {
  const mock = t.mock.method(nodeApi, "generateImage", async () => ({ response: { ok: true }, data: { image: { localUrl: "/outputs/full.png", thumbnailUrl: "/outputs/thumb.jpg" }, cost: image25.openAiImage26Cost() } }));
  const node = { id: "image", data: { title: "Edit", model: models[0], aspectRatio: "Auto", resolution: "2K", quality: "max", background: "transparent", planningEffort: "low" } };
  for (let index = 0; index < 4; index++) {
    const [result] = await runImageModelGeneration({ node, prompt, aspectRatio: "16:9", imagePromptItems: [{ url: "/uploads/park.png", label: "@Park" }], index });
    assert.equal(result.url, "/outputs/full.png");
    assert.equal(result.cost.amountUsd, null);
    assert.equal(result.label, `Image ${index + 1}`);
  }
  assert.equal(mock.mock.callCount(), 4);
  for (const { arguments: [body] } of mock.mock.calls) {
    assert.equal(body.model, models[0]);
    assert.equal(body.quality, "max");
    assert.equal(body.planningEffort, "low");
    assert.equal(body.background, "transparent");
    assert.equal(body.requestedAspectRatio, "Auto");
    assert.deepEqual(body.imagePromptLabels, ["@Park"]);
  }
});
