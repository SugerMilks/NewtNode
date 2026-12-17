import test from "node:test";
import { isCoverageNode } from "../src/coveragePresets.js";
import { isReframeNode } from "../src/cameraCoverage.js";
import { isLayersNode } from "../src/imageLayers.js";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { exploreDefaults, exploreRequest, exploreDirectionRequest, explorePlanningPrompt, normalizeExploreData, normalizeExplorePlan, explorePlanSchema, exploreSelectionPatch, validateExplorePlan, exploreImagePrompt, explorePlanningInstructions, exploreGrades, exploreStyleFamilies, exploreReferenceDescription } from "../src/explore.js";
import { gradePresetPrompts } from "../src/colorLook.js";
import { stylePresetPrompts } from "../src/modelOptions.js";
import { exploreMediumGuidance } from "../src/exploreArtDirection.js";
import { normalizedResultItems } from "../src/mediaResults.js";
import { runExploreGeneration } from "../src/nodeRunners/explore.js";
import { clearStaleRunningState } from "../src/workflowState.js";
import { registerExploreRoutes } from "../server/routes/explore.js";
import { validateCreativeResponse, openAiLlmBody, falLlmInput } from "../server/creative-llm.js";
import { nodeTypeDefinitions } from "../src/nodeRegistry.js";
import { shouldNotifyNodeGenerationComplete } from "../src/generationChime.js";
import { nodeApi } from "../src/api/newtApi.js";

const direction = (name = "Sculptural light") => ({ name, concept: `${name}: a purposeful still life`, composition: "Off-center, generous negative space",
  lighting: "Hard directional key", palette: "Black, white, yellow", treatment: "Precise editorial photography", styleBrief: "Graphic lighting and restrained materials.", prompt: `A single image with ${name}.` });
const input = (patch = {}) => ({ data: exploreDefaults(), prompt: "A perfume bottle", references: [], ...patch });
const item = (name = "Sculptural light") => ({ url: `/outputs/${name}.png`, type: "image", label: name, direction: direction(name) });

test("Explore defaults, normalization, selection and port-independent style survive persistence", () => {
  const data = normalizeExploreData({ ...exploreDefaults(), resultItems: [item(), item("Reflections")], selectedResultIndex: 1, custom: "keep" });
  assert.equal(data.resultText, direction().styleBrief);
  assert.equal(data.resultUrl, item("Reflections").url);
  assert.equal(data.custom, "keep");
  assert.deepEqual(normalizeExploreData(JSON.parse(JSON.stringify(data))), data);
  assert.equal(exploreSelectionPatch(data, 0).resultUrl, item().url);
  assert.equal(exploreDefaults().model, "OpenAI Image 2.6 Flare");
  assert.equal(exploreDefaults().quality, "medium");
  assert.equal(exploreDefaults().directionCount, 9);
  assert.ok(nodeTypeDefinitions.some(node => node.type === "explore"));
});

test("new Explore defaults survive normalization without changing saved model, quality or direction choices", () => {
  const data = normalizeExploreData();
  assert.equal(data.model, "OpenAI Image 2.6 Flare");
  assert.equal(data.quality, "medium");
  assert.equal(data.directionCount, 9);
  assert.equal(exploreRequest(input()).count, 9);
  assert.equal(normalizeExploreData({ directionCount: 100 }).directionCount, 25);
  assert.equal(normalizeExploreData({ directionCount: 25 }).directionCount, 25);
  const saved = normalizeExploreData({ model: "Nano Banana Pro", quality: "high", directionCount: 4 });
  assert.equal(saved.model, "Nano Banana Pro");
  assert.equal(saved.quality, "high");
  assert.equal(saved.directionCount, 4);
});

test("planning is bounded and rejects missing briefs, parents and refinement notes", () => {
  assert.throws(() => exploreRequest(input({ prompt: " " })), /brief/);
  assert.equal(exploreRequest(input({ data: { directionCount: 8, variations: 3 } })).count, 8);
  assert.throws(() => exploreRequest(input({ action: "refine", parents: [item()] })), /Describe/);
  assert.throws(() => exploreRequest(input({ action: "combine", parents: [item()], note: "Mix" })), /two/);
  assert.throws(() => exploreRequest(input({ references: Array(9).fill({ url: "/outputs/a.png" }) })), /eight/);
  assert.throws(() => exploreRequest(input({ action: "invent" })), /supported/);
});

test("removed Advanced Outputs state is discarded without altering saved images or direction details", () => {
  assert.equal(Object.hasOwn(exploreDefaults(), "advancedOutputsOpen"), false);
  const legacy = normalizeExploreData({ resultItems: [item()], selectedResultIndex: 0 });
  const open = normalizeExploreData(JSON.parse(JSON.stringify({ ...legacy, advancedOutputsOpen: true })));
  assert.equal(Object.hasOwn(open, "advancedOutputsOpen"), false);
  assert.equal(open.resultText, legacy.resultText);
  assert.equal(open.resultUrl, legacy.resultUrl);
  assert.deepEqual(open.resultItems, legacy.resultItems);
  assert.deepEqual(normalizeExploreData({ ...open, advancedOutputsOpen: false }), legacy);
});

test("References expansion is not restored from legacy project data", () => {
  assert.equal(Object.hasOwn(exploreDefaults(), "referencesOpen"), false);
  const saved = { ...exploreDefaults(), resultItems: [item()], styleFamily: "Claymation", gradePreset: "None" };
  for (const referencesOpen of [true, false]) {
    assert.deepEqual(normalizeExploreData({ ...saved, referencesOpen }), normalizeExploreData(saved));
  }
});

test("medium, reference authority and cinematic craft are explicit rather than a universal film filter", () => {
  assert.match(explorePlanningInstructions, /Graphic\/logo tasks require clean marks/);
  assert.match(explorePlanningInstructions, /scene content, viewpoint, framing, subject proportions and positions stay fixed/);
  assert.match(explorePlanningInstructions, /None of these settings weakens subject\/identity fidelity/);
  const request = exploreRequest(input({ references: [{ url: "/outputs/product.png", role: "product", label: "Bottle" }, { url: "/outputs/mood.png", role: "mood", label: "Lighting" }], camera: "35mm", style: "Muted color" }));
  const prompt = exploreImagePrompt(request, direction(), 1);
  assert.match(prompt, /1: product - Bottle; 2: mood - Lighting/);
  assert.match(prompt, /Variation 2/);
  assert.match(prompt, /35mm/);
  assert.match(prompt, /Muted color/);
});

test("Astra structured output and Fal local validation reject malformed, duplicate and incomplete plans", () => {
  const request = { route: "explore-plan", model: "gpt-6.3-astra", prompt: "test", responseMimeType: "application/json", reasoningEffort: "medium" };
  assert.equal(openAiLlmBody(request).text.format.type, "json_schema");
  assert.equal(falLlmInput({ ...request, model: "openai/gpt-6.3-astra" }).reasoning, true);
  const plan = { directions: [direction(), direction("Reflections")] };
  assert.deepEqual(validateExplorePlan(plan, 2), plan);
  assert.throws(() => validateExplorePlan(plan, 3), /expected/);
  assert.throws(() => validateExplorePlan({ directions: [direction(), direction()] }, 2), /duplicate/);
  assert.throws(() => validateCreativeResponse({}, { route: request.route, provider: "mock", text: '{"directions":[{"name":"Test"}]}' }), /planning data/);
  assert.throws(() => validateCreativeResponse({ status: "incomplete" }, { route: request.route, provider: "mock", text: JSON.stringify(plan) }), /incomplete/);
});

test("Explore gives Fal the exact output contract, including string palettes and no echoed look fields", () => {
  const body = falLlmInput({ model: "openai/gpt-6.3-astra", route: "explore-plan", prompt: "Brief", systemPrompt: explorePlanningInstructions });
  assert.ok(body.system_prompt.includes(JSON.stringify(explorePlanSchema)));
  assert.match(body.system_prompt, /Palette is one descriptive string, never an array or object/);
  assert.match(body.system_prompt, /request metadata are inputs only/);
  assert.equal(body.prompt, "Brief");
  assert.equal(body.reasoning, true);
  assert.equal(body.response_format, undefined, "the Fal adapter must not invent an unsupported schema parameter");
});

test("Explore canonicalizes harmless metadata and string palettes without changing required content", () => {
  const raw = { commentary: "Unused", directions: [{ ...direction(), palette: [" Warm ivory ", "Deep charcoal"], styleFamily: "Echoed family", gradePreset: "Echoed grade" }] };
  const original = structuredClone(raw);
  const expected = { directions: [{ ...direction(), palette: "Warm ivory, Deep charcoal" }] };
  assert.deepEqual(normalizeExplorePlan(raw), expected);
  assert.deepEqual(raw, original);
  for (const provider of ["fal", "atlas", "OpenAI"]) {
    assert.deepEqual(validateCreativeResponse({}, { route: "explore-plan", provider, text: JSON.stringify(raw) }), expected);
  }
  const invalid = [
    null, [], {}, { directions: [] }, { directions: [null] }, { directions: [[direction()]] },
    ...[[], [" "], ["warm", 2], [{ color: "blue" }], { primary: "blue" }, null, " ", "x".repeat(5001)].map(palette => ({ directions: [{ ...direction(), palette }] })),
    { directions: [{ ...direction(), prompt: undefined }] },
    { directions: [{ ...direction(), name: "x".repeat(101) }] },
    { directions: Array.from({ length: 26 }, (_, index) => direction(`Look ${index}`)) }
  ];
  for (const value of invalid) {
    assert.throws(() => validateCreativeResponse({}, { route: "explore-plan", provider: "fal", text: JSON.stringify(value) }), /planning data/);
  }
  for (const data of [{ partial: true }, { status: "incomplete" }, { choices: [{ finish_reason: "content_filter" }] }, { output: [{ content: [{ type: "refusal" }] }] }]) {
    assert.throws(() => validateCreativeResponse(data, { route: "explore-plan", provider: "fal", text: JSON.stringify(raw) }), /incomplete or refused/);
  }
  assert.throws(() => validateCreativeResponse({}, { route: "film-director-style", provider: "fal", text: JSON.stringify({ styleDirection: "Good light", extra: true }) }), /planning data/);
});

function runnerFixture(patch = {}, options = {}) {
  let data = { ...exploreDefaults(), directionCount: 2, prompt: "Bottle", ...patch }, plans = 0, generations = [], planningRequests = [];
  const run = (confirmNewBatch = false) => runExploreGeneration({ node: { id: "explore-test", data, type: "explore" }, prompt: data.prompt, references: options.references || [], workflowContext: { projectId: "test" }, confirmNewBatch,
    update: update => { data = { ...data, ...structuredClone(update) }; options.onUpdate?.(data); }, shouldStop: options.shouldStop,
    plan: async request => {
      plans++;
      planningRequests.push(request);
      if (options.plan) return options.plan(request);
      if (request.action === "more") return {
        edits: Array.from({ length: request.count }, (_, i) => `Edit visible feature ${request.previousVariations.length + i + 1}.`)
      };
      return { directions: Array.from({ length: request.count }, (_, index) => direction(`Direction ${index + 1}`)) };
    },
    generate: async args => { generations.push(args); if (options.generate) return options.generate(args, generations.length); return [item(`Image ${generations.length}`)]; }
  });
  return { run, data: () => data, plans: () => plans, generations, planningRequests, patch: patch => { data = { ...data, ...patch }; } };
}

test("Direction plans a montage once, renders only approved shots and keeps the character across Resume", async () => {
  const batchDirection = "Take this character and place them in different scenes doing different actions. A montage using the exact character.";
  const references = [{ role: "character", label: "Lead", url: "/outputs/lead.png" }];
  const beats = ["Catching a train", "Painting a mural", "Crossing a bridge", "Cooking dinner", "Reading on a roof",
    "Buying flowers", "Fixing a bike", "Hiking a trail", "Dancing at a party"];
  let stop = false;
  const fixture = runnerFixture({ prompt: "", batchDirection, directionCount: 9, reviewPrompts: true,
    exploreExtraModels: ["Nano Banana 3"] }, { references, shouldStop: () => stop,
    plan: request => ({ directions: request.action === "refine" ? [direction("Night crossing")] : beats.map(name => direction(name)) }),
    generate: (_, i) => { stop = i === 1; return [item("Frame " + i)]; } });
  await fixture.run();
  assert.equal(fixture.generations.length, 0);
  const request = fixture.planningRequests[0];
  assert.equal(request.batchDirection, batchDirection);
  assert.equal(request.casting, false);
  assert.deepEqual(request.directionBriefs, []);
  const saved = normalizeExploreData(JSON.parse(JSON.stringify(fixture.data())));
  assert.equal(saved.exploreQueue.length, 9);
  saved.exploreQueue[0].excluded = true;
  saved.exploreQueue[1].editedPrompt = "Lead restoring a fresco.";
  fixture.patch({ ...saved, exploreAction: "render", batchDirection: "Another unrelated instruction." });
  await fixture.run();
  assert.equal(fixture.generations.length, 1);
  assert.match(fixture.generations[0].prompt, /restoring a fresco/);
  assert.equal(fixture.generations[0].node.data.model, "Nano Banana 3");
  stop = false;
  fixture.patch({ exploreAction: "retry" });
  await fixture.run();
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.generations.length, 8);
  fixture.generations.forEach(({ prompt, imagePromptItems }, index) => {
    assert.equal(imagePromptItems[0].url, references[0].url);
    assert.match(prompt, /exact character reference/);
    assert.doesNotMatch(prompt, /Take this character|Another unrelated|Catching a train|Painting a mural|User brief/);
    if (index) assert.ok(prompt.includes(beats[index + 1]));
    assert.equal(fixture.data().resultItems[index].exploreBatchDirection, batchDirection);
  });
  fixture.patch({ exploreAction: "refine", exploreParentIndexes: [1], exploreNote: "Later at night." });
  await fixture.run();
  assert.equal(fixture.planningRequests[1].batchDirection, undefined);
  assert.equal(fixture.planningRequests[1].prompt, direction(beats[2]).prompt);
  assert.equal(fixture.planningRequests[1].count, 1);
});

test("blank Direction keeps casting, while a directed portrait series takes precedence over recasting", () => {
  const prompt = "A portrait of a young person with natural hair";
  const baseline = exploreRequest(input({ prompt }));
  const blank = exploreRequest(input({ prompt, data: { batchDirection: "  " } }));
  assert.equal(blank.casting, true);
  assert.equal(blank.batchDirection, undefined);
  assert.equal(blank.directionBriefs.length, baseline.directionBriefs.length);
  const directed = exploreRequest(input({ prompt, data: { creativeTask: "Realistic Character", batchDirection: " Same person in nine places. " } }));
  assert.equal(directed.casting, false);
  assert.equal(directed.batchDirection, "Same person in nine places.");
  assert.doesNotMatch(exploreImagePrompt(exploreDirectionRequest(directed, 0), direction()), /casting portrait|nine places|User brief/);
  for (const styleFamily of ["Auto", "Cinematic Standard", "Photography Color"]) {
    const film = exploreRequest(input({ prompt, data: { batchDirection: directed.batchDirection, styleFamily } }));
    const shot = exploreImagePrompt(exploreDirectionRequest(film, 0), direction());
    assert.doesNotMatch(explorePlanningPrompt(film) + shot, /distinct art-directed worlds|different visual grammar|Deliberately vary photographic language/);
    if (styleFamily !== "Auto") assert.ok(shot.includes(stylePresetPrompts[styleFamily]));
  }
  assert.throws(() => exploreRequest(input({ data: { batchDirection: "x".repeat(4001) } })), /4,000/);
});

test("More Like This uses the chosen shot, not the batch's instructions or list of other scenes", async () => {
  const parent = { ...item("Train station"), exploreBrief: "First the train, then a sailing trip.", exploreBatchDirection: "One film montage." };
  const fixture = runnerFixture({ resultItems: [parent], batchDirection: "A new batch", exploreAction: "more", exploreParentIndexes: [0] });
  await fixture.run();
  assert.equal(fixture.planningRequests[0].batchDirection, undefined);
  assert.equal(fixture.planningRequests[0].variationBrief, "");
  assert.equal(fixture.planningRequests[0].parents[0].url, parent.url);
  assert.doesNotMatch(fixture.generations[0].prompt, /sailing trip|film montage|A new batch/);
});

test("Explore Mode defaults on and explicit off plus Random controls survive reopening", () => {
  assert.equal(exploreDefaults().exploreMode, true);
  assert.equal(normalizeExploreData({}).exploreMode, true);
  assert.deepEqual(exploreStyleFamilies.slice(0, 2), ["Auto", "Random"]);
  assert.deepEqual(exploreGrades.slice(0, 2), ["None", "Random"]);
  const data = normalizeExploreData({ exploreMode: false, styleFamily: "Random", gradePreset: "Random", resultItems: [item()] });
  assert.deepEqual(normalizeExploreData(JSON.parse(JSON.stringify(data))), data);
  assert.equal(data.exploreMode, false); assert.equal(data.styleFamily, "Random"); assert.equal(data.gradePreset, "Random");
});

test("random choices balance each preset pool and resolved guidance remains consistent", () => {
  const request = exploreRequest(input({ data: { directionCount: 25, styleFamily: "Random", gradePreset: "Random" }, random: () => 0.3 }));
  assert.equal(request.directionLooks.length, 25);
  const styles = request.directionLooks.map(look => look.styleFamily), grades = request.directionLooks.map(look => look.gradePreset);
  assert.equal(new Set(styles.slice(0, 14)).size, 14);
  assert.equal(new Set(grades.slice(0, 10)).size, 10);
  assert.equal(new Set(request.directionLooks.map(look => JSON.stringify(look))).size, 25);
  assert.ok(styles.every(name => !["None", "Auto", "Random", "UGC Device", "Sexy as Fuk", "Strange as Fuk"].includes(name)));
  const planning = JSON.parse(explorePlanningPrompt(request));
  request.directionLooks.forEach((look, index) => {
    const resolved = exploreDirectionRequest(request, index);
    assert.equal(resolved.style, exploreMediumGuidance[look.styleFamily]);
    assert.equal(resolved.grade, gradePresetPrompts[look.gradePreset]);
    assert.equal(planning.lookGuidance.styles[look.styleFamily], resolved.style);
    assert.equal(planning.lookGuidance.grades[look.gradePreset], resolved.grade);
    assert.ok(exploreImagePrompt(resolved, direction()).includes(resolved.grade));
    assert.ok(exploreImagePrompt(resolved, direction()).includes(`Selected style family (${look.styleFamily}) takes precedence`));
    assert.match(exploreImagePrompt(resolved, direction()), /black-and-white work use tonal contrast only/);
  });
  const different = exploreRequest(input({ data: { directionCount: 25, styleFamily: "Random", gradePreset: "Random" }, random: () => 0.8 }));
  assert.notDeepEqual(different.directionLooks, request.directionLooks);
});

test("random style and random grade are independent and graphic tasks stay graphic", () => {
  for (const data of [{ styleFamily: "Random", gradePreset: "Warm" }, { styleFamily: "Cinematic Standard", gradePreset: "Random" }, { styleFamily: "Auto", gradePreset: "None" }]) {
    const request = exploreRequest(input({ data }));
    for (const look of request.directionLooks) {
      if (data.styleFamily !== "Random") assert.equal(look.styleFamily, data.styleFamily);
      if (data.gradePreset !== "Random") assert.equal(look.gradePreset, data.gradePreset);
    }
  }
  const graphic = exploreRequest(input({ data: { creativeTask: "Brand / Logo", styleFamily: "Random", directionCount: 25 } }));
  assert.ok(graphic.directionLooks.every(look => !/Cinematic|Photography|Vintage/.test(look.styleFamily)));
});

test("attached content is locked for both modes while mood-only references are not scene templates", () => {
  for (const exploreMode of [true, false]) {
    const request = exploreRequest(input({ data: { exploreMode, creativeRange: 100 }, references: [{ role: "product", url: "/outputs/scene.png", label: "Scene" }] }));
    assert.equal(request.preserveImageContent, true);
    const planned = JSON.parse(explorePlanningPrompt(request));
    assert.match(planned.contentPreservation, /poses, expressions, wardrobe, accessories/);
    assert.match(planned.contentPreservation, /camera viewpoint, framing and spatial relationships/);
    const image = exploreImagePrompt(exploreDirectionRequest(request, 0), direction());
    assert.ok(image.endsWith(planned.contentPreservation));
    assert.match(image, /Only an explicit change/);
    if (!exploreMode) assert.match(image, /restrained, faithful/);
  }
  const mood = exploreRequest(input({ references: [{ role: "mood", url: "/outputs/look.png" }] }));
  assert.equal(mood.preserveImageContent, false);
  assert.equal(JSON.parse(explorePlanningPrompt(mood)).contentPreservation, undefined);
  assert.match(explorePlanningInstructions, /even when Explore Mode is on/);
});

test("planning reconstruction validates and preserves assigned looks without rerolling", async () => {
  let handler, calls = 0, planned;
  registerExploreRoutes({ post: (_, fn) => { handler = fn; } }, {
    runTextLlm: async options => { calls++; planned = JSON.parse(options.prompt); return { text: JSON.stringify({ directions: [direction(), direction("Second")] }) }; },
    recordHistory: async () => {}, estimateCost: () => ({ amountUsd: 0 })
  });
  const request = exploreRequest(input({ data: { directionCount: 2, exploreMode: false, styleFamily: "Random", gradePreset: "Random" }, style: "Soft light" }));
  const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(value) { this.value = value; } });
  const res = response(); await handler({ body: request }, res);
  assert.equal(res.code, 200); assert.equal(planned.exploreMode, false);
  assert.deepEqual(planned.directionLooks, request.directionLooks);
  assert.equal(planned.connectedStyle, "Soft light");
  for (const directionLooks of [[], [{ styleFamily: "Random", gradePreset: "Warm" }, request.directionLooks[1]], [{ styleFamily: "invented", gradePreset: "Warm" }, request.directionLooks[1]]]) {
    const failed = response(); await handler({ body: { ...request, directionLooks } }, failed);
    assert.equal(failed.code, 400);
  }
  assert.equal(calls, 1);
});

test("random batches save actual looks per result, resume the same choices and reuse them for More Like This", async () => {
  let stop = false, pauseAfterFirst = true;
  const fixture = runnerFixture({ directionCount: 3, styleFamily: "Random", gradePreset: "Random" }, {
    references: [{ role: "product", label: "Scene", url: "/outputs/scene.png" }], shouldStop: () => stop,
    onUpdate: data => { if (pauseAfterFirst && data.resultItems.length === 1) { stop = true; pauseAfterFirst = false; } }
  });
  await fixture.run();
  const request = fixture.planningRequests[0];
  assert.equal(fixture.data().status, "paused");
  assert.equal(fixture.generations.length, 1);
  const savedQueue = structuredClone(fixture.data().exploreQueue);
  stop = false;
  fixture.patch({ exploreAction: "retry", styleFamily: "Auto", gradePreset: "None", exploreMode: false });
  await fixture.run();
  assert.equal(fixture.plans(), 1); assert.equal(fixture.generations.length, 3);
  for (let index = 0; index < 3; index++) {
    const result = fixture.data().resultItems[index], look = request.directionLooks[index];
    assert.equal(result.exploreSettings.styleFamily, look.styleFamily);
    assert.equal(result.exploreSettings.gradePreset, look.gradePreset);
    assert.match(result.prompt, /CONTENT LOCK/);
    assert.ok(result.prompt.includes(gradePresetPrompts[look.gradePreset]));
    assert.equal(result.prompt, exploreImagePrompt(savedQueue[index].request, savedQueue[index].direction));
  }
  const chosen = fixture.data().resultItems[1];
  fixture.patch({ exploreAction: "more", exploreParentIndexes: [1], styleFamily: "Random", gradePreset: "Random" });
  await fixture.run();
  assert.equal(fixture.plans(), 2);
  assert.deepEqual(fixture.planningRequests[1].directionLooks, [request.directionLooks[1]]);
  assert.equal(fixture.data().resultItems.at(-1).exploreSettings.styleFamily, chosen.exploreSettings.styleFamily);
  assert.equal(fixture.data().resultItems.at(-1).exploreSettings.gradePreset, chosen.exploreSettings.gradePreset);
  const refined = exploreRequest(input({ data: { styleFamily: "Random", gradePreset: "Random" }, action: "refine", parents: [chosen], note: "Softer highlights" }));
  assert.deepEqual(refined.directionLooks[0], { styleFamily: chosen.exploreSettings.styleFamily, gradePreset: chosen.exploreSettings.gradePreset });
});

test("new look requests require updated backend support before paid planning", async t => {
  let supported = false, artDirection = false, characterDesign = false, castingReady = false, posts = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).endsWith("/api/health")) return Response.json({ routes: { exploreLookVariation: supported, exploreArtDirection: artDirection, exploreCharacterDesign: characterDesign, exploreCasting: castingReady } });
    assert.equal(options.method, "POST"); posts++;
    return Response.json({ directions: [direction()] });
  });
  const request = exploreRequest(input({ data: { directionCount: 1 } }));
  await assert.rejects(nodeApi.planExplore(request), /Restart.*No planning or generation was submitted/);
  assert.equal(posts, 0);
  supported = true;
  await assert.rejects(nodeApi.planExplore(request), /broader art directions/);
  assert.equal(posts, 0, "a version 2 backend cannot silently drop the new contrast assignments");
  artDirection = true;
  await nodeApi.planExplore(request); assert.equal(posts, 1);
  const casting = exploreRequest(input({ data: { creativeTask: "Character Design" } }));
  await assert.rejects(nodeApi.planExplore(casting), /Character Design/);
  assert.equal(posts, 1);
  characterDesign = true;
  await nodeApi.planExplore(casting);
  await assert.rejects(nodeApi.planExplore({ ...request, action: "more" }), /image-aware variations/);
  assert.equal(posts, 2);
  const portrait = exploreRequest(input({ prompt: "A portrait of a person" }));
  await assert.rejects(nodeApi.planExplore(portrait), /Realistic Character/);
  await assert.rejects(nodeApi.planExplore(exploreRequest(input({ data: { creativeTask: "Realistic Character" } }))), /Realistic Character/);
  assert.equal(posts, 2);
  castingReady = true;
  await nodeApi.planExplore(portrait);
  await assert.rejects(nodeApi.planExplore({ ...request, batchDirection: "A different season per image" }), /activate Explore Direction/);
  assert.equal(posts, 3);
});

test("copied facial descriptions hold the batch for editable review without paying for images or replanning", async () => {
  const face = "A long triangular face with high cheekbones, dark green eyes, thin brows, a dimple in the chin and a narrow nose.";
  const studio = "Keep all hair visible and a plain gray background evenly lit by a large diffused source above the camera with soft fill.";
  const plan = () => ({ directions: ["Side", "Front"].map(name => ({ ...direction(name), prompt: name + " portrait. " + face + " " + studio })) });
  const fixture = runnerFixture({ prompt: "An editorial portrait of a person." }, { plan });
  await fixture.run();
  assert.equal(fixture.generations.length, 0);
  assert.match(fixture.data().error, /Directions 1 and 2 repeat/);
  assert.ok(fixture.data().exploreQueue.every(item => item.status === "draft"));
  const queue = structuredClone(fixture.data().exploreQueue);
  queue[1].editedPrompt = "A different candidate with a round face and long wavy hair.";
  fixture.patch({ exploreQueue: queue, exploreAction: "render" });
  await fixture.run();
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.generations.length, 2);
  assert.ok(fixture.generations[1].prompt.includes(queue[1].editedPrompt));
  assert.ok(!fixture.generations[1].prompt.includes(face));
  const specified = runnerFixture({ prompt: "A person with these features: " + face }, { plan });
  await specified.run();
  assert.equal(specified.generations.length, 2);
  const different = runnerFixture({ prompt: "A portrait of a person" }, { plan: () => ({
    directions: [plan().directions[0], { ...direction("Second"), prompt: "A woman with red hair. " + studio }]
  }) });
  await different.run();
  assert.equal(different.generations.length, 2);
});

test("full exploration preserves old outputs and appends each image with its reusable direction", async () => {
  const fixture = runnerFixture({ resultItems: [item("Existing")] });
  assert.equal((await fixture.run()).status, "complete");
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.generations.length, 2);
  assert.equal(fixture.data().resultItems.length, 3);
  assert.equal(fixture.data().resultItems[0].label, "Existing");
  assert.equal(fixture.data().selectedResultIndex, 1);
  assert.equal(fixture.data().exploreQueue.every(item => item.status === "complete"), true);
  assert.equal(fixture.generations[0].workflowContext.projectId, "test");
});

test("review holds a saved mixed plan, drops skipped images and renders approved prompts without replanning", async () => {
  const fixture = runnerFixture({ reviewPrompts: true, directionCount: 4, exploreExtraModels: ["Nano Banana 3", "Seedream 5.5"],
    resultItems: [item("Earlier")], styleFamily: "Random", gradePreset: "Random" },
    { references: [{ role: "product", label: "Base", url: "/outputs/base.png" }] });
  const result = await fixture.run();
  assert.equal(result.status, "error", "downstream jobs wait for image approval");
  assert.equal(fixture.data().status, "paused");
  assert.equal(fixture.generations.length, 0);
  assert.equal(fixture.data().exploreDirections.length, 0);
  const saved = JSON.parse(JSON.stringify(fixture.data()));
  assert.ok(saved.exploreQueue.every(entry => entry.status === "draft"));
  saved.exploreQueue[0].editedPrompt = "Pearl finish on a pale linen surface.";
  saved.exploreQueue[1].excluded = true;
  saved.exploreQueue[1].editedPrompt = "";
  const restored = clearStaleRunningState({ type: "explore", data: saved }).data;
  fixture.patch(normalizeExploreData(restored));
  await assert.rejects(fixture.run(), /Review or discard/);
  fixture.patch({ exploreAction: "retry" });
  await assert.rejects(fixture.run(), /Review or discard/);
  fixture.patch({ exploreAction: "render", prompt: "Different subject", model: "OpenAI Image 2", resolution: "1K" });
  assert.equal((await fixture.run()).status, "complete");
  assert.equal(fixture.plans(), 1);
  assert.deepEqual(fixture.generations.map(entry => entry.node.data.model), [saved.model, "Seedream 5.5", saved.model]);
  assert.equal(fixture.data().exploreDirections.length, 3);
  assert.equal(fixture.data().selectedResultIndex, 1);
  assert.equal(fixture.data().resultItems[0].label, "Earlier");
  const first = fixture.generations[0];
  assert.equal(first.node.data.resolution, "2K");
  assert.equal(first.imagePromptItems[0].url, "/outputs/base.png");
  assert.match(first.prompt, /Pearl finish/);
  assert.match(first.prompt, /CONTENT LOCK/);
  assert.doesNotMatch(first.prompt, /Different subject|Asymmetric framing|Hard directional key|Exploration strategy|undefined/);
  assert.match(fixture.generations[1].prompt, /Hard directional key/);
  assert.equal(fixture.data().resultItems[1].prompt, first.prompt);
  assert.equal(fixture.data().resultItems[1].exploreSettings.gradePreset, saved.exploreQueue[0].settings.gradePreset);
  fixture.patch({ exploreAction: "render" });
  await assert.rejects(fixture.run(), /waiting for review/);
});

test("invalid draft prompts stop the entire review, and failed approved images resume exactly once", async () => {
  const fixture = runnerFixture({ reviewPrompts: true }, { generate: async (_, index) => {
    if (index === 2) throw new Error("Rejected");
    return [item("Result " + index)];
  } });
  await fixture.run();
  const queue = fixture.data().exploreQueue;
  const render = exploreQueue => { fixture.patch({ exploreAction: "render", exploreQueue }); return fixture.run(); };
  await assert.rejects(render(queue.map(entry => ({ ...entry, excluded: true }))), /Include at least one/);
  for (const editedPrompt of [" ", "x".repeat(5001)]) {
    await assert.rejects(render([queue[0], { ...queue[1], editedPrompt }]), /5,000/);
  }
  assert.equal(fixture.generations.length, 0);
  await render([queue[0], { ...queue[1], editedPrompt: "Final approved changes" }]);
  assert.equal(fixture.data().status, "error");
  fixture.patch({ exploreAction: "retry" });
  await fixture.run();
  assert.equal(fixture.generations.length, 3);
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.generations[2].prompt, fixture.generations[1].prompt);
  assert.match(fixture.generations[2].prompt, /Final approved changes/);
});

test("revisions default to the selected prompt, preserve lineage and allow an explicit current brief", async () => {
  for (const useCurrent of [false, true]) {
    const fixture = runnerFixture({ prompt: "New brief", exploreDirections: [direction("Unrelated")], resultItems: [item("Original")],
      exploreAction: "refine", exploreNote: "Keep everything but change the lettering", exploreParentIndexes: [0], exploreUseCurrentBrief: useCurrent });
    await fixture.run();
    assert.equal(fixture.planningRequests[0].prompt, useCurrent ? "New brief" : direction("Original").prompt);
    assert.deepEqual(fixture.planningRequests[0].previousDirections, []);
    assert.match(fixture.generations[0].prompt, /change the lettering/);
    assert.match(fixture.generations[0].prompt, /Edit the selected direction image in place/);
    const revised = fixture.data().resultItems[1];
    assert.deepEqual(revised.direction.parentUrls, [item("Original").url]);
    assert.equal(revised.exploreRevision.note, "Keep everything but change the lettering");
    fixture.patch({ exploreAction: "combine", exploreParentIndexes: [1, 0], exploreNote: "Light from B" });
    await fixture.run();
    assert.deepEqual(fixture.planningRequests[1].parents.map(p => p.label), ["Direction A: Direction 1", "Direction B: Original"]);
    assert.match(fixture.generations[1].prompt, /direction A as the base image/);
  }
});

test("Edit Prompt makes one direct image request with no extra plan, even with review enabled", async () => {
  const parent = { ...item(), exploreSettings: { model: "Nano Banana 3" } };
  const fixture = runnerFixture({ prompt: "New subject", exploreExtraModels: ["Nano Banana 3"], exploreAction: "edit",
    exploreParentIndexes: [0], exploreEditedPrompt: "Change the lighting to diffuse skylight.", resultItems: [parent], reviewPrompts: true });
  await fixture.run();
  assert.equal(fixture.plans(), 0);
  assert.equal(fixture.generations.length, 1);
  const output = fixture.generations[0];
  assert.equal(output.imagePromptItems[0].url, parent.url);
  assert.equal(output.node.data.model, "Nano Banana 3");
  assert.match(output.prompt, /diffuse skylight/);
  assert.doesNotMatch(output.prompt, /New subject|Hard directional key|undefined/);
  assert.equal(fixture.data().resultItems[0].direction.prompt, parent.direction.prompt);
  fixture.patch({ exploreAction: "refine", exploreParentIndexes: [1], exploreNote: "Soften the contrast" });
  await fixture.run();
  assert.equal(fixture.planningRequests[0].prompt, "Change the lighting to diffuse skylight.");
  assert.equal(fixture.generations.length, 1);
});

test("mixed Explore splits one plan across models without multiplying the requested total", async () => {
  const models = [exploreDefaults().model, "Nano Banana 3", "Seedream 5.5"];
  for (const count of [9, 10, 25]) {
    const fixture = runnerFixture({ directionCount: count, exploreExtraModels: models.slice(1) });
    assert.equal((await fixture.run()).status, "complete");
    assert.equal(fixture.plans(), 1);
    assert.equal(fixture.planningRequests[0].count, count);
    const expected = Array.from({ length: count }, (_, i) => models[i % models.length]);
    assert.deepEqual(fixture.generations.map(args => args.node.data.model), expected);
    const saved = normalizeExploreData(JSON.parse(JSON.stringify(fixture.data())));
    assert.deepEqual(saved.exploreExtraModels, models.slice(1));
    assert.deepEqual(saved.resultItems.map(item => item.exploreSettings.model), expected);
    assert.deepEqual(saved.exploreQueue.map(item => item.settings.model), expected);
  }
  const short = runnerFixture({ directionCount: 2, exploreExtraModels: models.slice(1) });
  await assert.rejects(short.run(), /at least 3 directions/);
  assert.equal(short.plans(), 0);
  assert.equal(short.generations.length, 0);
});

test("mixed Explore resumes only missing images with their original model and format", async () => {
  const fixture = runnerFixture({ directionCount: 5, exploreExtraModels: ["Nano Banana 3", "Seedream 5.5"] }, {
    generate: async (_, i) => {
      if (i === 2 || i === 3) throw new Error("Rejected");
      return [item(`Image ${i}`)];
    }
  });
  assert.equal((await fixture.run()).status, "error");
  fixture.patch({ exploreAction: "retry", model: "OpenAI Image 2", exploreExtraModels: [], resolution: "1K" });
  assert.equal((await fixture.run()).status, "complete");
  assert.equal(fixture.plans(), 1);
  assert.deepEqual(fixture.generations.slice(5).map(({ node }) => [node.data.model, node.data.resolution]),
    [["Nano Banana 3", "2K"], ["Seedream 5.5", "2K"]]);
});

test("mixed model choices migrate once, deduplicate and keep branches to one image", async () => {
  const saved = normalizeExploreData({ exploreExtraModels: ["OpenAI Image 2.5 Flare", "Nano Banana 2.1", "Nano Banana 3", "Seedream 5.0", "unknown"] });
  assert.deepEqual(saved.exploreExtraModels, ["Nano Banana 3", "Seedream 5.5"]);
  const parent = { ...item(), exploreSettings: { model: "Nano Banana 3" } };
  for (const action of ["more", "refine", "push", "combine"]) {
    const fixture = runnerFixture({ ...saved, prompt: "Bottle", exploreAction: action, resultItems: [parent, item("Second")],
      exploreNote: "Focus on texture", exploreParentIndexes: action === "combine" ? [0, 1] : [0] });
    await fixture.run();
    assert.equal(fixture.plans(), 1);
    assert.deepEqual(fixture.generations.map(args => args.node.data.model), ["Nano Banana 3"]);
  }
  const changed = runnerFixture({ exploreAction: "more", resultItems: [parent], exploreParentIndexes: [0], exploreExtraModels: ["Seedream 5.5"] });
  await changed.run();
  assert.equal(changed.generations[0].node.data.model, saved.model);
});

test("the default run plans and generates all nine images with Flare medium quality", async () => {
  const fixture = runnerFixture({ ...exploreDefaults(), prompt: "A perfume bottle" });
  assert.equal((await fixture.run()).status, "complete");
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.generations.length, 9);
  assert.equal(fixture.data().resultItems.length, 9);
  for (const generation of fixture.generations) {
    assert.equal(generation.node.data.model, "OpenAI Image 2.6 Flare");
    assert.equal(generation.node.data.quality, "medium");
  }
});

test("More Like This defaults to Moderate 50 with the selected image and one visual plan", async () => {
  const fixture = runnerFixture({ resultItems: [item()], exploreAction: "more", exploreParentIndexes: [0], variations: 2 });
  await fixture.run();
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.planningRequests[0].variationStrength, 50);
  assert.equal(fixture.planningRequests[0].parents[0].url, item().url);
  assert.equal(fixture.generations.length, 1);
  assert.equal(fixture.generations[0].imagePromptItems[0].url, item().url);
  assert.match(fixture.generations[0].imagePromptItems[0].label, /direction/);
  assert.match(fixture.generations[0].prompt, /Moderate variation:/);
  assert.match(fixture.generations[0].prompt, /Variation strength: 50\/100/);
});

test("More Like This respects an explicit Off instead of applying Moderate", async () => {
  const fixture = runnerFixture({ resultItems: [item()], exploreAction: "more", exploreParentIndexes: [0], exploreVariationStrength: 0 });
  await fixture.run();
  assert.equal(fixture.plans(), 0);
  assert.match(fixture.generations[0].prompt, /Create a close variation/);
  assert.doesNotMatch(fixture.generations[0].prompt, /Variation strength:/);
});

test("legacy Variation Strength queues retain their original cues and zero stays standard", async () => {
  const fixture = runnerFixture({ resultItems: [item()], exploreAction: "more", exploreParentIndexes: [0], exploreVariationStrength: 25 });
  await fixture.run();
  const { request, direction } = fixture.data().exploreQueue[0];
  const { variationBrief, smartVariation, ...legacy } = request;
  const promptAt = variationStrength => exploreImagePrompt({ ...legacy, variationStrength }, direction);
  assert.match(promptAt(0), /Create a close variation/);
  assert.doesNotMatch(promptAt(0), /Variation strength:/);
  assert.equal(promptAt(undefined), promptAt(25));
  assert.equal(promptAt(125), promptAt(100));
  for (const [strength, instruction] of [[5, /barely noticeable/], [25, /one small but perceptible change/],
    [50, /clearly visible change/], [75, /one closely related detail/], [100, /up to two closely related details/]]) {
    const prompt = promptAt(strength);
    assert.ok(prompt.includes(`Variation strength: ${strength}/100`));
    assert.ok(prompt.includes(request.slightVariation));
    assert.match(prompt, instruction);
  }
});

test("More Like This moves from detail to design edits without telling the model to recreate the source", async () => {
  const parent = { ...item("The Attendant"), exploreBrief: "A full-body low-poly 3D character on gray." };
  parent.direction.prompt = "A tall column with a curious forward lean and a straight fitted coat.";
  const fixture = runnerFixture({ prompt: "Unrelated new brief", model: "Seedream 5.5", creativeTask: "Character Design",
    resultItems: [parent], exploreParentIndexes: [0], exploreAction: "more" });
  for (const [strength, scope] of [[10, /barely noticeable/], [50, /one prominent feature/], [75, /both changes pronounced/], [100, /thumbnail/]]) {
    fixture.patch({ exploreAction: "more", exploreVariationStrength: strength });
    await fixture.run();
    const { prompt, imagePromptItems } = fixture.generations.at(-1);
    const result = fixture.data().resultItems.at(-1);
    assert.deepEqual(imagePromptItems.map(ref => ref.url), [parent.url]);
    assert.equal(result.direction.prompt, parent.direction.prompt);
    assert.ok(prompt.includes(parent.exploreBrief));
    assert.ok(prompt.includes(result.exploreRevision.note));
    assert.ok(prompt.indexOf(result.exploreRevision.note) < prompt.indexOf(parent.exploreBrief));
    assert.match(prompt, scope);
    assert.doesNotMatch(prompt, /Unrelated new brief|curious forward lean|Hard directional key|Execute this complete art direction|leave everything else unchanged/);
    if (strength > 30) assert.match(prompt, /alternate design of the same character/);
    assert.equal(fixture.planningRequests.at(-1).variationBrief, parent.exploreBrief);
    assert.equal(fixture.planningRequests.at(-1).variationStrength, strength);
  }
  const selected = fixture.data().resultItems.at(-1);
  fixture.patch({ exploreAction: "more", exploreParentIndexes: [4] });
  await fixture.run();
  assert.ok(fixture.generations.at(-1).prompt.includes(parent.exploreBrief));
  assert.equal(fixture.generations.at(-1).imagePromptItems[0].url, selected.url);
  assert.equal(fixture.plans(), 5);
  assert.deepEqual(fixture.planningRequests.at(-1).previousVariations, []);
});

test("Bold rotates designs across single runs, queues distinct siblings and resumes the saved changes", async () => {
  const parent = item();
  let stop = false;
  const fixture = runnerFixture({ resultItems: [parent], exploreParentIndexes: [0], creativeTask: "Character Design",
    exploreVariationStrength: 100 }, { shouldStop: () => stop });
  for (let i = 0; i < 5; i++) {
    fixture.patch({ exploreAction: "more" });
    await fixture.run();
  }
  assert.equal(new Set(fixture.data().resultItems.slice(1).map(result => result.exploreRevision.note.split(". ")[0])).size, 5);
  stop = true;
  fixture.patch({ exploreAction: "more", exploreMoreCount: 25 });
  await fixture.run();
  const saved = JSON.parse(JSON.stringify(fixture.data()));
  const changes = saved.exploreQueue.map(entry => entry.request.slightVariation);
  assert.equal(new Set(changes).size, 25);
  stop = false;
  fixture.patch({ ...saved, exploreAction: "retry", exploreVariationStrength: 5, creativeTask: "Product" });
  await fixture.run();
  assert.equal(fixture.generations.length, 30);
  fixture.generations.slice(5).forEach(({ prompt }, index) => {
    assert.match(prompt, /Variation strength: 100\/100/);
    assert.ok(prompt.includes(changes[index]));
  });
  assert.equal(fixture.plans(), 6);
  assert.deepEqual(fixture.planningRequests[5].previousVariations, saved.resultItems.slice(1).map(result => result.exploreRevision.note));
  assert.equal(fixture.planningRequests[5].count, 25);
});

test("Bold with a Character reference changes pose and expression, never the character design", async () => {
  const fixture = runnerFixture({ resultItems: [item()], exploreParentIndexes: [0], creativeTask: "Character Design",
    exploreAction: "more", exploreVariationStrength: 100, exploreMoreCount: 5 },
  { references: [{ role: "character", url: "/outputs/lead.png" }] });
  await fixture.run();
  for (const { prompt } of fixture.generations) {
    assert.match(prompt, /reference 2/);
    assert.match(prompt, /Keep the same subject, identity and wardrobe/);
    assert.doesNotMatch(prompt, /alternate design|costume construction/);
  }
});

test("Variation Strength preserves the chosen character and the same per-image changes across Resume", async () => {
  let stop = false;
  const parent = item();
  const fixture = runnerFixture({ creativeTask: "Character Design", resultItems: [parent], exploreParentIndexes: [0],
    exploreAction: "more", exploreMoreCount: 5, exploreVariationStrength: 25, reviewPrompts: true, styleFamily: "Claymation", gradePreset: "Warm" }, {
    references: [{ role: "character", url: "/outputs/lead.png" }], shouldStop: () => stop,
    generate: async (_, n) => { if (n === 1) stop = true; return [item(`Variation ${n}`)]; }
  });
  await fixture.run();
  const saved = JSON.parse(JSON.stringify(fixture.data()));
  const tweaks = saved.exploreQueue.map(entry => entry.request.slightVariation);
  assert.equal(new Set(tweaks).size, 5);
  assert.equal(fixture.planningRequests[0].references[0].role, "character");
  stop = false;
  fixture.patch({ ...saved, exploreAction: "retry", exploreVariationStrength: 90, creativeTask: "Product" });
  assert.equal((await fixture.run()).status, "complete");
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.generations.length, 5);
  fixture.data().resultItems.slice(1).forEach((result, index) => {
    assert.equal(result.direction.prompt, parent.direction.prompt);
    assert.deepEqual(result.direction.parentUrls, [parent.url]);
    assert.equal(result.exploreRevision.note, tweaks[index]);
    assert.ok(result.prompt.includes(tweaks[index]));
    assert.match(result.prompt, /Slight variation: edit the selected image in place \(reference 2\)/);
    assert.match(result.prompt, /Variation strength: 25\/100/);
    assert.match(result.prompt, /Selected style family \(Claymation\)/);
    assert.match(result.prompt, /Selected grade \(Warm\)/);
    assert.doesNotMatch(result.prompt, /exploring bold camera perspectives|fresh execution|Create a close variation|Exploration strategy/);
  });
});

test("maximum Variation Strength respects image locks, user-edited prompts and the full 25-image limit", async () => {
  const parent = { ...item(), direction: { name: "Original", prompt: "Keep the logo intact.", userEdited: true } };
  const fixture = runnerFixture({ creativeTask: "Character Design", resultItems: [parent], exploreParentIndexes: [0],
    exploreAction: "more", exploreMoreCount: 25, exploreVariationStrength: 100 }, {
    references: [{ role: "product", url: "/outputs/locked.png" }]
  });
  await fixture.run();
  assert.equal(fixture.plans(), 1);
  const tweaks = fixture.data().exploreQueue.map(entry => entry.request.slightVariation);
  assert.equal(new Set(tweaks).size, 25);
  for (const [index, { prompt }] of fixture.generations.entries()) {
    assert.match(prompt, /Keep the logo intact/);
    assert.match(prompt, /CONTENT LOCK/);
    assert.match(prompt, /Variation strength: 100\/100/);
    assert.ok(prompt.includes(tweaks[index]));
    assert.doesNotMatch(prompt, /alternate design|head tilt|Shift the weight|Relax the posture|Adjust one fold|more curiosity/);
  }
});

test("Variation Strength works on one image and does not carry into a different action", async () => {
  const fixture = runnerFixture({ resultItems: [item()], exploreParentIndexes: [0], exploreAction: "more",
    creativeTask: "Brand / Logo", exploreVariationStrength: 75 });
  await fixture.run();
  assert.equal(fixture.generations.length, 1);
  assert.match(fixture.generations[0].prompt, /Strong variation:/);
  fixture.patch({ exploreAction: "refine", exploreNote: "Increase contrast" });
  await fixture.run();
  assert.equal(fixture.plans(), 2);
  assert.doesNotMatch(fixture.generations[1].prompt, /Variation strength:/);
  assert.equal(fixture.data().resultItems.at(-1).exploreRevision.note, "Increase contrast");
});

test("More Like This renders siblings of one source and resumes only the remaining variations", async () => {
  const parent = { ...item(), exploreSettings: { model: "Nano Banana 3", styleFamily: "Claymation", gradePreset: "Warm" } };
  let stop = false;
  const fixture = runnerFixture({ resultItems: [parent], exploreAction: "more", exploreParentIndexes: [0], exploreMoreCount: 4,
    reviewPrompts: true, exploreExtraModels: ["Nano Banana 3"], styleFamily: "Random", gradePreset: "Random" }, {
    shouldStop: () => stop,
    generate: async (_, index) => { if (index === 2) stop = true; return [item(`Image ${index}`)]; }
  });
  await fixture.run();
  assert.equal(fixture.data().status, "paused");
  assert.deepEqual(fixture.data().exploreQueue.map(entry => entry.status), ["complete", "complete", "pending", "pending"]);
  stop = false;
  fixture.patch({ ...JSON.parse(JSON.stringify(fixture.data())), exploreAction: "retry", exploreMoreCount: 1, exploreExtraModels: [] });
  assert.equal((await fixture.run()).status, "complete");
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.generations.length, 4);
  assert.equal(new Set(fixture.generations.map(entry => entry.prompt)).size, 4);
  assert.equal(fixture.data().exploreDirections.length, 1);
  const [source, ...results] = fixture.data().resultItems;
  assert.equal(source.url, parent.url);
  assert.equal(new Set(results.map(result => result.exploreQueueId)).size, 4);
  assert.deepEqual(results.map(result => result.label), [1, 2, 3, 4].map(n => `${parent.label} ${n}`));
  for (const result of results) {
    assert.deepEqual(result.direction.parentUrls, [parent.url]);
    assert.equal(result.exploreSettings.model, parent.exploreSettings.model);
    assert.equal(result.exploreSettings.styleFamily, parent.exploreSettings.styleFamily);
    assert.equal(result.exploreSettings.gradePreset, parent.exploreSettings.gradePreset);
  }
  for (const generation of fixture.generations) assert.deepEqual(generation.imagePromptItems.map(ref => ref.url), [parent.url]);
});

test("More Like This validates the generation count before submitting and never multiplies other actions", async () => {
  const settings = { resultItems: [item()], exploreParentIndexes: [0], exploreAction: "more" };
  for (const exploreMoreCount of [0, 26, 2.5, "5"]) {
    const invalid = runnerFixture({ ...settings, exploreMoreCount });
    await assert.rejects(invalid.run, /between 1 and 25/);
    assert.equal(invalid.generations.length, 0);
    assert.equal(invalid.plans(), 0);
  }
  const max = runnerFixture({ ...settings, exploreMoreCount: 25 });
  await max.run();
  assert.equal(max.generations.length, 25);
  const edit = runnerFixture({ ...settings, exploreAction: "edit", exploreEditedPrompt: "Keep the lighting", exploreMoreCount: 4 });
  await edit.run();
  assert.equal(edit.generations.length, 1);
  const fresh = runnerFixture({ directionCount: 2, exploreMoreCount: 4 });
  await fresh.run();
  assert.equal(fresh.generations.length, 2);
});

test("Grade survives persistence and reaches planning and image prompts without replacing reference guidance", async () => {
  assert.equal(exploreDefaults().gradePreset, "None");
  assert.equal(exploreGrades.includes("Custom"), false, "custom palettes remain in the connected Style node");
  for (const gradePreset of exploreGrades) {
    const request = exploreRequest(input({ data: { gradePreset }, style: "Painterly 3D", camera: "Wide lens" }));
    assert.equal(request.grade, gradePresetPrompts[gradePreset] || "");
    assert.equal(normalizeExploreData(JSON.parse(JSON.stringify({ gradePreset }))).gradePreset, gradePreset);
    const prompt = exploreImagePrompt(request, direction());
    assert.ok(!request.grade || prompt.includes(request.grade));
    assert.match(prompt, /Painterly 3D/);
    assert.match(prompt, /Wide lens/);
  }
  let handler, planned;
  registerExploreRoutes({ post: (_, fn) => { handler = fn; } }, {
    runTextLlm: async options => { planned = JSON.parse(options.prompt); return { text: JSON.stringify({ directions: [direction()] }) }; },
    recordHistory: async () => {}, estimateCost: () => ({ amountUsd: 0 })
  });
  const request = exploreRequest(input({ data: { directionCount: 1, gradePreset: "Jaws of Life" }, style: "Keep typography flat" }));
  const res = { status(code) { this.code = code; return this; }, json(value) { this.value = value; } };
  await handler({ body: request }, res);
  assert.equal(res.value.directions.length, 1);
  assert.equal(planned.grade, request.grade, "server reconstructs the same grade exactly once");
  assert.equal(planned.style, request.style);
  const fixture = runnerFixture({ gradePreset: "Jaws of Life" });
  await fixture.run();
  assert.ok(fixture.generations.every(call => call.prompt.includes(request.grade)));
  assert.equal(fixture.data().resultItems[0].exploreSettings.gradePreset, "Jaws of Life");
  assert.ok(fixture.data().resultText.includes(request.grade), "direction details retain the generated image's grade");
  assert.ok(normalizeExploreData({ ...fixture.data(), gradePreset: "Cool" }).resultText.includes(request.grade), "changing future settings does not relabel an existing image");
});

test("new runs ignore old variation multipliers but unfinished legacy queues preserve their images and grade", async () => {
  const fixture = runnerFixture({ variations: 3, gradePreset: "Warm" });
  await fixture.run();
  assert.equal(fixture.generations.length, 2);
  const queue = fixture.data().exploreQueue;
  const legacy = [{ ...queue[0], status: "complete" }, { ...queue[0], id: "legacy:1", variation: 1, status: "pending" },
    { ...queue[0], id: "legacy:2", variation: 2, status: "failed" }];
  fixture.patch({ exploreQueue: legacy, exploreAction: "retry", gradePreset: "Cool" });
  await fixture.run();
  assert.equal(fixture.generations.length, 4);
  assert.equal(fixture.plans(), 1);
  assert.match(fixture.generations.at(-1).prompt, /Variation 3/);
  assert.ok(fixture.generations.at(-1).prompt.includes(gradePresetPrompts.Warm));
  assert.equal(fixture.data().resultItems.at(-1).label, "Direction 1 3");
});

test("reference descriptions show source names and connected settings without losing multiple assets", () => {
  const source = data => ({ source: { data } });
  assert.equal(exploreReferenceDescription("imageIn"), "");
  assert.equal(exploreReferenceDescription("imageIn", [source({ title: "Bottle", fileName: "product.jpg" }), source({ title: "Packaging" })]), "Bottle: product.jpg\nPackaging");
  assert.equal(exploreReferenceDescription("cameraIn", [source({ title: "Camera", shotPreset: "Wide", lensPreset: "35mm", typePreset: "None" })]), "Camera: Wide / 35mm");
});

test("Preview's actual source helper receives all full-resolution Explore images, with direction labels and selection", async () => {
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  const start = editor.indexOf("function connectedPreviewSources(");
  const helpers = editor.slice(start, editor.indexOf("function normalizedPreviewLayoutItems(", start));
  const preview = new Function("normalizedResultItems", "sourceLabel", "previewMediaType", "isCoverageNode", "isReframeNode", "isLayersNode", `${helpers}; return connectedPreviewSources;`)(normalizedResultItems, source => source.data.title, () => "image", isCoverageNode, isReframeNode, isLayersNode);
  const source = { id: "e", type: "explore", data: { title: "Explore", resultItems: [item(), item("Reflections")], selectedResultIndex: 1, resultUrl: item("Reflections").url } };
  const result = preview([{ source, edge: { from: { port: "imageOut" } } }]);
  assert.deepEqual(result[0].items.map(item => item.url), source.data.resultItems.map(item => item.url));
  assert.deepEqual(result[0].items.map(item => item.label), ["Sculptural light", "Reflections"]);
  assert.equal(result[0].items[1].sourceSelectedResult, true);
  assert.equal(result[0].items[1].sourceResultIndex, 1);
  assert.deepEqual(preview([{ source, edge: { from: { port: "styleOut" } } }]), []);
  assert.deepEqual(preview([{ source, edge: { from: { port: "promptOut" } } }]), []);
});

test("a failed candidate preserves successful siblings; resume never replans or repeats successes", async () => {
  const fixture = runnerFixture({}, { generate: async (_, index) => { if (index === 1) throw new Error("Provider rejected the dimensions"); return [item(`Image ${index}`)]; } });
  assert.equal((await fixture.run()).status, "error");
  assert.equal(fixture.data().resultItems.length, 1);
  fixture.patch({ exploreAction: "retry", model: "OpenAI Image 2" });
  assert.equal((await fixture.run()).status, "complete");
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.generations.length, 3);
  assert.equal(fixture.generations.at(-1).node.data.model, "OpenAI Image 2.6 Flare", "resume uses original settings");
});

test("stop waits for the current request and leaves the rest unsubmitted", async () => {
  let stop = false;
  const fixture = runnerFixture({}, { shouldStop: () => stop, generate: async () => { stop = true; return [item()]; } });
  assert.equal((await fixture.run()).status, "error", "downstream scheduling is blocked for a paused batch");
  assert.equal(fixture.generations.length, 1);
  assert.equal(fixture.data().status, "paused");
  assert.equal(fixture.data().exploreQueue[1].status, "pending");
});

test("uncertain and recovered requests cannot be resumed automatically", async () => {
  const fixture = runnerFixture({}, { generate: async () => { throw new Error("Connection interrupted; image may still be generating"); } });
  await fixture.run();
  assert.equal(fixture.generations.length, 1);
  fixture.patch({ exploreAction: "retry" });
  await assert.rejects(fixture.run(), /interrupted/);
  const restored = clearStaleRunningState({ type: "explore", data: { status: "running", exploreQueue: [{ status: "running" }, { status: "pending" }] } });
  assert.equal(restored.data.exploreQueue[0].status, "uncertain");
  assert.equal(restored.data.exploreQueue[1].status, "pending");
});

test("an interrupted More Like This batch can explicitly generate only unsent images, never the uncertain one", async () => {
  const fixture = runnerFixture({ model: "Nano Banana 3", resultItems: [item()], exploreAction: "more", exploreParentIndexes: [0], exploreMoreCount: 2 }, {
    generate: async (_, attempt) => {
      if (attempt === 1) throw new Error("Run 1: Nano Banana 3 submission could not be confirmed. Check Fal history before rerunning. fetch failed");
      return [item("Saved second")];
    }
  });
  await fixture.run();
  const saved = JSON.parse(JSON.stringify(fixture.data()));
  assert.deepEqual(saved.exploreQueue.map(entry => entry.status), ["uncertain", "pending"]);
  assert.match(saved.error, /1 image remains unsubmitted/);
  fixture.patch({ ...saved, exploreAction: "retry" });
  await assert.rejects(fixture.run(), /interrupted/);
  fixture.patch({ exploreAction: "explore" });
  await assert.rejects(fixture.run(), /interrupted/);
  fixture.patch({ exploreAction: "unsent", model: "Seedream 5.5", exploreMoreCount: 20 });
  assert.equal((await fixture.run()).status, "error", "the original request is still unresolved");
  assert.deepEqual(fixture.data().exploreQueue.map(entry => entry.status), ["uncertain", "complete"]);
  assert.deepEqual(fixture.data().exploreQueue[0], saved.exploreQueue[0]);
  assert.deepEqual(fixture.generations.map(entry => entry.index), [0, 1]);
  assert.equal(fixture.generations[1].node.data.model, "Nano Banana 3");
  assert.equal(fixture.generations[1].imagePromptItems[0].url, item().url);
  assert.equal(fixture.data().resultItems.at(-1).exploreQueueId, saved.exploreQueue[1].id);
  fixture.patch({ exploreAction: "unsent" });
  await assert.rejects(fixture.run(), /No unfinished/);
  assert.equal(fixture.generations.length, 2);
  assert.equal(fixture.plans(), 1);
  fixture.patch({ exploreAction: "explore", directionCount: 1 });
  assert.equal((await fixture.run(true)).status, "complete");
  assert.equal(fixture.plans(), 2);
});

test("unsent-only skips failed and completed entries and never runs an active request", async () => {
  const fixture = runnerFixture({ directionCount: 4 }, { generate: async (_, index) => {
    if (index === 2) throw new Error("Provider rejected image");
    if (index === 3) throw new Error("fetch failed");
    return [item(`Image ${index}`)];
  } });
  await fixture.run();
  const queue = fixture.data().exploreQueue;
  assert.deepEqual(queue.map(entry => entry.status), ["complete", "failed", "uncertain", "pending"]);
  fixture.patch({ exploreAction: "unsent", exploreQueue: [...queue, { status: "running" }] });
  await assert.rejects(fixture.run(), /interrupted/);
  fixture.patch({ exploreQueue: queue });
  await fixture.run();
  assert.deepEqual(fixture.data().exploreQueue.map(entry => entry.status), ["complete", "failed", "uncertain", "complete"]);
  assert.deepEqual(fixture.generations.map(entry => entry.index), [0, 1, 2, 3]);
});

test("Explore chimes once after the full batch, not incremental results or a paused run", () => {
  const previous = { id: "a", type: "explore", data: { status: "running" } };
  assert.equal(shouldNotifyNodeGenerationComplete(previous, { ...previous, data: { status: "running", resultItems: [item()] } }), false);
  assert.equal(shouldNotifyNodeGenerationComplete(previous, { ...previous, data: { status: "complete" } }), true);
  assert.equal(shouldNotifyNodeGenerationComplete(previous, { ...previous, data: { status: "paused" } }), false);
});

test("batch Direction reaches both planner adapters and History but not individual image prompts", async () => {
  const calls = [], records = [];
  let handler;
  const llm = async options => {
    calls.push(options);
    return { text: JSON.stringify({ directions: [direction("Train"), direction("Boat")] }), provider: "mock", model: "mock" };
  };
  registerExploreRoutes({ post: (_, fn) => { handler = fn; } }, { runMediaDescriptionLlm: llm, runTextLlm: llm,
    recordHistory: async entry => records.push(entry), estimateCost: () => null });
  const batchDirection = "Make a train scene and a boat scene with the same person.";
  for (const references of [[], [{ role: "product", url: "/outputs/portrait.png" }]]) {
    const request = exploreRequest(input({ data: { batchDirection, directionCount: 2, exploreMode: false },
      references, prompt: references.length ? "" : "A young person with red hair" }));
    await handler({ body: request }, { json: value => assert.equal(value.directions.length, 2), status: code => assert.fail(code) });
    const { prompt, systemPrompt } = calls.at(-1);
    assert.equal(JSON.parse(prompt).batchDirection, batchDirection);
    assert.equal(JSON.parse(prompt).prompt, request.prompt);
    assert.match(systemPrompt, /distinct location and a specific visible action/);
    assert.match(systemPrompt, /do not recast/i);
    assert.doesNotMatch(systemPrompt + prompt, /CONTENT LOCK|not sequential shots|open casting session/);
    assert.equal(records.at(-1).settings.batchDirection, batchDirection);
    const shot = exploreImagePrompt(exploreDirectionRequest(request, 0), direction("Train"));
    assert.match(shot, /Train/);
    assert.doesNotMatch(shot, /boat scene|CONTENT LOCK|keep the supplied image content and composition fixed/);
    if (references.length) assert.match(shot, /requested action, pose, environment/);
  }
  assert.equal(calls.length, 2);
  assert.equal(calls[1].inputs[0].url, "/outputs/portrait.png");
});

test("planning route records successful and rejected paid usage, sends labeled images in one request", async () => {
  let handler, calls = [], history = [], output = { directions: [direction(), direction("Reflections")] };
  registerExploreRoutes({ post: (_, fn) => { handler = fn; } }, { runTextLlm: async () => { throw Error("Unexpected text-only call"); },
    runMediaDescriptionLlm: async args => { calls.push(args); return { text: JSON.stringify(output), provider: "mock", model: "gpt-6.3-astra", usages: [{ cost: .01 }] }; },
    recordHistory: async entry => { history.push(entry); }, estimateCost: () => ({ amountUsd: .01 }) });
  const body = { ...exploreRequest(input({ data: { directionCount: 2 }, references: [{ role: "product", label: "Bottle", url: "/outputs/bottle.png" }] })), nodeId: "test" };
  const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(value) { this.value = value; return this; } });
  const res = response(); await handler({ body }, res);
  assert.equal(res.code, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].falModel, "openai/gpt-6.3-astra");
  assert.equal(calls[0].inputs[0].label, "product: Bottle");
  assert.equal(history[0].cost.amountUsd, .01);
  output = { directions: [direction()] };
  const failed = response(); await handler({ body }, failed);
  assert.equal(failed.code, 400);
  assert.equal(history.length, 2);
  assert.match(history[1].error, /expected/);
  const invalid = response(); await handler({ body: { ...body, references: [{ role: "product", url: "https://untrusted.example/file" }] } }, invalid);
  assert.equal(invalid.code, 400);
  assert.equal(calls.length, 2);
});

test("one Astra vision call plans the entire More Like This batch around the actual selected result", async () => {
  let handler, edits = ["Broaden the key light on the glass rim.", "Soften the shadow under the bottle."];
  const calls = [], history = [];
  registerExploreRoutes({ post: (_, fn) => { handler = fn; } }, {
    runTextLlm: async () => assert.fail("A variation requires the selected image"),
    runMediaDescriptionLlm: async options => {
      calls.push(options);
      return { text: JSON.stringify({ edits }), model: options.falModel, provider: "fal", usages: [{ cost: .01 }] };
    },
    estimateCost: () => ({ amountUsd: .01 }), recordHistory: async entry => history.push(entry)
  });
  const invoke = async body => {
    const res = { status(code) { this.code = code; return this; }, json(value) { this.value = value; } };
    await handler({ body }, res);
    if (res.code) throw new Error(res.value.error);
    return res.value;
  };
  const source = { ...item("Glass"), exploreBrief: "An amber bottle on a black plinth." };
  const fixture = runnerFixture({ resultItems: [item("Other"), source], exploreAction: "more", exploreParentIndexes: [1],
    exploreMoreCount: 2, exploreVariationStrength: 70, gradePreset: "Warm", styleFamily: "Claymation" }, {
    references: [{ url: "/outputs/locked.png", role: "product" }, { url: "/outputs/mood.png", role: "mood" }], plan: invoke
  });
  await fixture.run();
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.equal(call.route, "explore-variations");
  assert.equal(call.falModel, "openai/gpt-6.3-astra");
  assert.equal(call.openAiModel, "gpt-6.3-astra");
  assert.equal(call.atlasModel, "gpt-6-astra");
  assert.deepEqual(call.inputs.map(ref => ref.url), ["/outputs/locked.png", "/outputs/mood.png", source.url]);
  const context = JSON.parse(call.prompt);
  assert.equal(context.count, 2);
  assert.equal(context.brief, source.exploreBrief);
  assert.equal(context.grade, "Warm");
  assert.equal(context.styleFamily, "Claymation");
  assert.equal(context.variationStrength, 70);
  assert.deepEqual(context.imageRoles, ["product", "mood", "selected image"]);
  assert.ok(!call.prompt.includes(source.direction.prompt));
  assert.match(call.systemPrompt, /reference 3/);
  assert.match(call.systemPrompt, /CONTENT LOCK/);
  assert.match(call.systemPrompt, /one prominent feature/);
  const schema = openAiLlmBody({ ...call, model: call.openAiModel }).text.format.schema;
  assert.deepEqual(schema.required, ["edits"]);
  assert.ok(falLlmInput({ ...call, model: call.falModel }).system_prompt.includes(JSON.stringify(schema)));
  assert.equal(history.length, 1);
  assert.equal(history[0].modelName, call.falModel);
  assert.equal(history[0].settings.variationStrength, 70);
  assert.deepEqual(fixture.data().resultItems.slice(2).map(result => result.exploreRevision.note), edits);
  for (const [index, generation] of fixture.generations.entries()) {
    assert.ok(generation.prompt.includes(edits[index]));
    assert.ok(!generation.prompt.includes(edits[1 - index]));
  }

  const previous = structuredClone(fixture.data());
  for (const invalid of [["Same edit", "Same EDIT."], ["Only one"], [null, ""], ["x".repeat(501), "Valid"]]) {
    edits = invalid;
    fixture.patch({ exploreAction: "more" });
    await assert.rejects(fixture.run(), /duplicate|expected|incomplete planning/);
    assert.ok(history.at(-1).error);
    assert.equal(history.at(-1).cost.amountUsd, .01);
    assert.deepEqual(fixture.data().exploreQueue, previous.exploreQueue);
    assert.deepEqual(fixture.data().resultItems, previous.resultItems);
  }
  assert.equal(calls.length, 5);
  assert.equal(history.length, 5);
  assert.equal(fixture.generations.length, 2);
  for (const invalid of [{ variationStrength: 0 }, { variationStrength: 101 }, { parents: [] }, { count: 26 }]) {
    await assert.rejects(invoke({ ...fixture.planningRequests[0], ...invalid }), /Explore|Select one/);
  }
  assert.equal(calls.length, 5);
});

test("planning cleanup reaches the image runner once, preserves old work and records malformed usage without replay", async () => {
  let handler, calls = 0, history = [], invalid = false;
  const output = { directions: [direction(), direction("Reflections")].map(value => ({ ...value, palette: ["Ivory", "Charcoal"], styleFamily: "Extra", gradePreset: "Extra" })) };
  registerExploreRoutes({ post: (_, fn) => { handler = fn; } }, {
    runTextLlm: async () => { calls++; return { provider: "fal", model: "openai/gpt-6.3-astra", usage: { cost: .02 }, text: JSON.stringify(invalid ? { directions: [{ ...direction(), palette: { color: "blue" } }] } : output) }; },
    recordHistory: async entry => history.push(entry), estimateCost: () => ({ amountUsd: .02 })
  });
  const fixture = runnerFixture({ resultItems: [item("Existing")], styleFamily: "Random", gradePreset: "Random" }, {
    plan: async body => {
      const res = { code: 200, status(code) { this.code = code; return this; }, json(value) { this.value = value; } };
      await handler({ body }, res);
      if (res.code !== 200) throw new Error(res.value.error);
      return res.value;
    }
  });
  await fixture.run();
  assert.equal(calls, 1); assert.equal(fixture.generations.length, 2); assert.equal(history.length, 1);
  assert.equal(fixture.data().resultItems[0].label, "Existing");
  for (let index = 0; index < 2; index++) {
    const result = fixture.data().resultItems[index + 1];
    assert.equal(result.direction.palette, "Ivory, Charcoal");
    assert.equal(result.direction.gradePreset, undefined);
    assert.equal(result.exploreSettings.gradePreset, fixture.planningRequests[0].directionLooks[index].gradePreset);
  }
  assert.deepEqual(JSON.parse(history[0].text), normalizeExplorePlan(output));
  const saved = structuredClone(fixture.data());
  invalid = true;
  await assert.rejects(fixture.run(), error => {
    assert.match(error.message, /^Explore: incomplete planning data/);
    assert.doesNotMatch(error.message, /Explore: Explore:/);
    return true;
  });
  assert.equal(calls, 2); assert.equal(fixture.generations.length, 2);
  assert.equal(history.length, 2); assert.equal(history[1].cost.amountUsd, .02);
  assert.match(history[1].error, /planning data/);
  assert.deepEqual(fixture.data().resultItems, saved.resultItems);
  assert.deepEqual(fixture.data().exploreQueue, saved.exploreQueue);
});

test("the planning route and structured schema accept 25 directions and reject oversized batches", async () => {
  let handler, calls = 0;
  const plan = { directions: Array.from({ length: 25 }, (_, index) => direction(`Look ${index + 1}`)) };
  const llmRequest = { route: "explore-plan", model: "gpt-6.3-astra", prompt: "test", responseMimeType: "application/json" };
  assert.equal(openAiLlmBody(llmRequest).text.format.schema.properties.directions.maxItems, 25);
  assert.equal(openAiLlmBody(llmRequest).max_output_tokens, 24000);
  assert.equal(falLlmInput({ ...llmRequest, model: "openai/gpt-6.3-astra" }).max_tokens, 24000);
  assert.doesNotThrow(() => validateCreativeResponse({}, { route: "explore-plan", provider: "mock", text: JSON.stringify(plan) }));
  registerExploreRoutes({ post: (_, fn) => { handler = fn; } }, {
    runTextLlm: async args => {
      calls++;
      assert.equal(JSON.parse(args.prompt).count, 25);
      assert.equal(args.falModel, "openai/gpt-6.3-astra");
      assert.equal(args.openAiModel, "gpt-6.3-astra");
      assert.equal(args.atlasModel, "gpt-6-astra");
      return { text: JSON.stringify(plan), provider: "mock", model: args.falModel };
    },
    recordHistory: async () => {}, estimateCost: () => ({ amountUsd: 0 })
  });
  const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(value) { this.value = value; } });
  const body = exploreRequest(input({ data: { directionCount: 25 } })), ok = response();
  await handler({ body }, ok);
  assert.equal(ok.code, 200); assert.equal(ok.value.directions.length, 25);
  for (const count of [0, 26, 9.5]) {
    const rejected = response(); await handler({ body: { ...body, count } }, rejected);
    assert.equal(rejected.code, 400);
  }
  assert.equal(calls, 1);
  assert.throws(() => validateCreativeResponse({}, { route: "explore-plan", provider: "mock", text: JSON.stringify({ directions: [...plan.directions, direction("Look 26")] }) }), /planning data/);
});

test("a 25-image batch can pause and resume without replanning or repeating completed images", async () => {
  let stop = false;
  const fixture = runnerFixture({ directionCount: 25 }, {
    shouldStop: () => stop,
    generate: async (_, index) => { if (index === 1) stop = true; return [item(`Image ${index}`)]; }
  });
  await fixture.run();
  assert.equal(fixture.data().exploreQueue.length, 25);
  assert.equal(fixture.generations.length, 1);
  assert.equal(fixture.data().status, "paused");
  stop = false;
  fixture.patch({ exploreAction: "retry" });
  assert.equal((await fixture.run()).status, "complete");
  assert.equal(fixture.plans(), 1);
  assert.equal(fixture.generations.length, 25);
  assert.equal(fixture.data().resultItems.length, 25);
  assert.equal(new Set(fixture.generations.map(item => item.prompt)).size, 25);
  assert.ok(fixture.data().exploreQueue.every(item => item.status === "complete"));
});

test("resuming over-limit queues is rejected before any planning or generation calls", async () => {
  const fixture = runnerFixture({ exploreAction: "retry", exploreQueue: Array.from({ length: 26 }, () => ({ status: "pending" })) });
  await assert.rejects(fixture.run(), /up to 25/);
  assert.equal(fixture.plans(), 0);
  assert.equal(fixture.generations.length, 0);
});

test("Explore integration retains typed ports, output rail and manual-only agent guards", async () => {
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  assert.match(editor, /manualOnly: \[.*"explore"/);
  assert.match(editor, /if \(type === "explore"\) return \{ title, \.\.\.exploreDefaults\(\) \}/);
  assert.match(editor, /source\?\.type === "explore" && edge\?\.from\?\.port !== "imageOut"/);
  assert.match(editor, /exploreRunsRef\.current\.has/);
});

test("new batches carry bounded prior directions without copying their full prompts", () => {
  const request = exploreRequest(input({ data: { exploreDirections: Array.from({ length: 25 }, (_, i) => direction(`Look ${i}`)) } }));
  assert.equal(request.previousDirections.length, 16);
  assert.equal(request.previousDirections[0].name, "Look 9");
  assert.equal(request.previousDirections[0].prompt, undefined);
  assert.throws(() => exploreRequest(input({ references: [null] })), /valid URLs/);
});

test("an uncertain planning POST is never replayed", async t => {
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => { requests++; throw new Error("Socket closed"); });
  await assert.rejects(nodeApi.planExplore({ prompt: "Bottle" }), /did not resubmit/);
  assert.equal(requests, 1);
});

test("actual canvas output helper rejects removed style ports while keeping image output", async () => {
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  const start = editor.indexOf("function connectedOutputItem(");
  const helper = new Function("previewMediaType", "sourceLabel", "isReframeNode", "isLayersNode", `${editor.slice(start, editor.indexOf("function connectedOutputUrl(", start))}; return connectedOutputItem;`)(() => "image", source => source.data.title, isReframeNode, isLayersNode);
  const source = { type: "explore", data: { title: "Look", resultUrl: "/outputs/selected.png", resultText: "Graphic light" } };
  assert.equal(helper(source, { from: { port: "imageOut" } }).url, source.data.resultUrl);
  assert.equal(helper(source, { from: { port: "styleOut" } }), null);
  assert.equal(helper(source, { from: { port: "promptOut" } }), null);
});

test("actual canvas validator respects reference locks and rejects removed Explore outputs", async () => {
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  const start = editor.indexOf("  function getConnectionError(");
  const config = exploreCanvasConfig(editor);
  const deps = { isReframeNode, outputPortIdsForNode: node => node.type === "explore" ? config.output.map(port => port.id) : ["styleOut", "characterOut", "transferOut"], inputPortIdsForNode: node => node.type === "explore" ? config.input.map(port => port.id) : ["styleIn", "characterIn", "transferIn", "promptIn"],
    isImageModelUnsupportedInput: () => false, isImageModelUnsupportedSource: () => false, isVideoModelUnsupportedInput: () => false, getPortCompatibilityError: () => "" };
  const validatorSource = editor.slice(start, editor.indexOf("  function getPortPoint(", start));
  const validate = new Function(...Object.keys(deps), validatorSource + ";return getConnectionError;")(...Object.values(deps));
  const target = { id: "e", type: "explore", data: {} };
  assert.match(validate({ nodeId: "style", port: "styleOut" }, { nodeId: "e", port: "styleIn" }, [{ id: "style", type: "style", data: {} }, target]), /valid input/);
  assert.match(validate({ nodeId: "c", port: "characterOut" }, { nodeId: "e", port: "characterIn" }, [{ id: "c", type: "character", data: {} }, target]), /Lock/);
  assert.match(validate({ nodeId: "m", port: "transferOut" }, { nodeId: "e", port: "transferIn" }, [{ id: "m", type: "transfer", data: {} }, target]), /Lock/);
  const board = { id: "s", type: "storyboard", data: {} };
  assert.match(validate({ nodeId: "e", port: "styleOut" }, { nodeId: "s", port: "styleIn" }, [target, board]), /valid output/);
  assert.match(validate({ nodeId: "e", port: "promptOut" }, { nodeId: "s", port: "promptIn" }, [target, board]), /valid output/);
});

function exploreCanvasConfig(editor) {
  const block = editor.match(/    explore: (\{[\s\S]*?\n    \}),\n    storyboard:/);
  assert.ok(block, "Explore's actual canvas config is present");
  return new Function("Compass", "portColors", `return (${block[1]});`)(null, { image: "blue", style: "purple", prompt: "yellow", character: "cyan", transfer: "pink", camera: "red" });
}

test("restoring graphs drops removed Explore ports while keeping images and remaining references", async () => {
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  const config = exploreCanvasConfig(editor);
  assert.deepEqual(config.output.map(port => port.id), ["imageOut"]);
  assert.deepEqual(config.input.map(port => port.id), ["promptIn", "imageIn", "characterIn", "transferIn", "cameraIn"]);
  const start = editor.indexOf("function normalizeEdgeForCurrentGraph(");
  const deps = { cloneEdge: structuredClone, isModel3DNode: () => false, hasCameraPreset: () => true,
    portColors: { style: "purple", camera: "red", transfer: "pink", character: "cyan" },
    inputPortIdsForNode: node => node.type === "explore" ? config.input.map(port => port.id) : ["sourceIn", "styleIn", "promptIn", "imagePromptIn"],
    outputPortIdsForNode: node => node.type === "explore" ? config.output.map(port => port.id) : ["styleOut", "imageOut", "characterOut", "transferOut", "cameraOut", "promptOut"],
    isImageModelUnsupportedInput: () => false, isImageModelUnsupportedSource: () => false, isVideoModelUnsupportedInput: () => false, portsAreCompatible: () => true };
  const normalize = new Function(...Object.keys(deps), `${editor.slice(start, editor.indexOf("function transferTitleFromLegacy(", start))}; return normalizeEdgeForCurrentGraph;`)(...Object.values(deps));
  const nodes = new Map(["explore", "preview", "imageModel", "text", "style", "image", "character", "transfer", "camera"].map(type => [type, { id: type, type, data: {} }]));
  const edge = (fromPort, target, toPort, source = "explore", color = "blue") => ({ id: `${source}:${fromPort}:${target}`, from: { nodeId: source, port: fromPort }, to: { nodeId: target, port: toPort }, color });
  const removed = [edge("styleOut", "imageModel", "styleIn"), edge("promptOut", "text", "promptIn"), edge("styleOut", "explore", "styleIn", "style", "purple")];
  const kept = [edge("imageOut", "preview", "sourceIn"), edge("imageOut", "imageModel", "imagePromptIn"),
    edge("styleOut", "imageModel", "styleIn", "style", "purple"), edge("imageOut", "explore", "imageIn", "image"),
    edge("characterOut", "explore", "characterIn", "character", "cyan"), edge("transferOut", "explore", "transferIn", "transfer", "pink"),
    edge("cameraOut", "explore", "cameraIn", "camera", "red"), edge("promptOut", "explore", "promptIn", "text", "yellow")];
  assert.deepEqual([...removed, ...kept].map(item => normalize(item, nodes)).filter(Boolean), kept);
  const runStart = editor.indexOf("const outcome = await runExploreGeneration(");
  const run = editor.slice(runStart, editor.indexOf("loadOutputHistory();", runStart));
  assert.doesNotMatch(run, /incoming\.styleIn/);
  assert.match(run, /incoming\.cameraIn/);
});

test("legacy Explore style text cannot leak through text or image-reference prompt helpers", async () => {
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  const textStart = editor.indexOf("function connectedText(");
  const text = new Function(`${editor.slice(textStart, editor.indexOf("function directorPackageConnections(", textStart))};return connectedText;`)();
  const promptStart = editor.indexOf("function promptPiecesForSource(");
  const promptEnd = editor.indexOf("\nfunction ", promptStart + 1);
  const prompt = new Function("isReframeNode", `${editor.slice(promptStart, promptEnd)};return promptPiecesForSource;`)(isReframeNode);
  const source = { type: "explore", data: { resultText: "Legacy style description", title: "Explore" } };
  assert.equal(text([{ source }]), "");
  for (const outputPort of ["imageOut", "styleOut", "promptOut"]) assert.deepEqual(prompt(source, { outputPort }), []);
});
