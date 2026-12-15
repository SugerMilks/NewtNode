import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  creativeOpenAiModel, creativeFalModel, creativeSchemas, openAiLlmBody, falLlmInput, creativeFinalOutputText, validateCreativeResponse,
  directorLlmModels, storyboardLlmModels, exploreLlmModels, assistantLlmModels, directorReasoningSkill, storyboardReasoningSkill
} from "../server/creative-llm.js";
import { myNewtTokenCost } from "../src/myNewt/intelligence.js";
import { storyboardDirectorExpansionInstruction } from "../src/storyboardShotExpansion.js";
import { storyboardPlanIssues } from "../src/storyboardPlanValidation.js";
import { assertStoryboardCharacterTags, storyboardCastPlanningRules, storyboardCastPlanIssues } from "../src/storyboardCast.js";
import { storyboardPromptPolicy } from "../src/storyboardPromptPolicy.js";
import { myNewtRequestEstimate } from "../server/my-newt.js";
import { processSmartText } from "../server/smart-text.js";
import { llmResponseEndpoints, llmResponseModel, llmUsageCost, requestLlmResponse } from "../server/llm-responses.js";
import { currentAtlasLlmRates } from "../src/atlasLlmPricing.js";
import { explorePlanningInstructions, explorePlanSchema } from "../src/explore.js";

const route = "film-director-style";
const directorModels = directorLlmModels({});
const output = JSON.stringify({ styleDirection: "Muted color, motivated light, restrained performances." });
const request = { route, prompt: "A quiet scene", systemPrompt: "Return JSON only", reasoningEffort: "high", responseMimeType: "application/json" };

test("Director, Storyboard, Explore and chat select Astra 6.3 for text and vision on Fal and OpenAI", () => {
  assert.equal(creativeOpenAiModel, "gpt-6-astra");
  assert.equal(creativeFalModel, "openai/gpt-6-astra");
  assert.deepEqual(directorModels.text, { falModel: "openai/gpt-6.3-astra", openAiModel: "gpt-6.3-astra", atlasModel: "gpt-6-astra" });
  assert.deepEqual(directorModels.vision, directorModels.text);
  assert.deepEqual(exploreLlmModels({}), directorModels.text);
  assert.deepEqual(storyboardLlmModels({}), directorModels);
  const assistant = assistantLlmModels({});
  assert.deepEqual(assistant.chat, directorModels.text);
  assert.deepEqual(assistant.quick, { falModel: "openai/gpt-6-sol", openAiModel: "gpt-6-sol" });
  const body = openAiLlmBody({ ...request, model: directorModels.text.openAiModel });
  assert.equal(body.reasoning.effort, "high");
  assert.equal(body.text.format.type, "json_schema");
  assert.equal(body.text.format.strict, true);
  assert.equal(body.store, false);
  assert.ok(body.max_output_tokens >= 8000);
  for (const key of ["temperature", "top_p", "logprobs"]) assert.equal(Object.hasOwn(body, key), false);
});

test("Storyboard and Chat Model keep their independent overrides and legacy shortcut settings", () => {
  const env = {
    STORYBOARD_FAL_MODEL: "plan", STORYBOARD_QC_FAL_MODEL: "qc", STORYBOARD_OPENAI_MODEL: "shared",
    STORYBOARD_VISION_OPENAI_MODEL: "vision", STORYBOARD_ATLAS_MODEL: "atlas",
    ASSISTANT_FAL_MODEL: "conversation", SMART_TEXT_FAL_MODEL: "shortcut"
  };
  const { text, vision } = storyboardLlmModels(env);
  assert.deepEqual(text, { falModel: "plan", openAiModel: "shared", atlasModel: "atlas" });
  assert.deepEqual(vision, { falModel: "qc", openAiModel: "vision", atlasModel: "atlas" });
  assert.equal(storyboardLlmModels({ ...env, STORYBOARD_VISION_FAL_MODEL: "visual" }).vision.falModel, "visual");
  assert.equal(assistantLlmModels(env).chat.falModel, "conversation");
  assert.equal(assistantLlmModels(env).quick.falModel, "shortcut");
  assert.deepEqual(directorLlmModels(env), directorModels);
});

test("Director keeps legacy overrides and allows independent Fal vision and Atlas models", () => {
  const legacy = directorLlmModels({ SKILL_DIRECTOR_OPENAI_MODEL: "shared", SKILL_DIRECTOR_FAL_MODEL: "fal-text" });
  assert.equal(legacy.vision.falModel, "fal-text");
  assert.equal(legacy.vision.atlasModel, "shared");
  const custom = directorLlmModels({ FILM_DIRECTOR_OPENAI_MODEL: "direct", FILM_DIRECTOR_ATLAS_MODEL: "atlas",
    FILM_DIRECTOR_FAL_MODEL: "text", FILM_DIRECTOR_VISION_FAL_MODEL: "vision", SKILL_DIRECTOR_VISION_FAL_MODEL: "legacy" });
  assert.deepEqual(custom.text, { falModel: "text", openAiModel: "direct", atlasModel: "atlas" });
  assert.deepEqual(custom.vision, { ...custom.text, falModel: "vision" });
});

test("every creative route has an enforceable contract and bounded output", () => {
  for (const route of Object.keys(creativeSchemas)) {
    const body = openAiLlmBody({ ...request, route, model: creativeOpenAiModel });
    assert.equal(body.text.format.schema, creativeSchemas[route]);
    assert.ok(body.max_output_tokens <= 24000);
    assert.throws(() => validateCreativeResponse({}, { route, provider: "test", text: "{}" }), /planning data/);
  }
  const body = openAiLlmBody({ ...request, route: "smart-text", model: "gpt-5.6-luna", responseMimeType: "text/plain" });
  assert.equal(body.text, undefined);
  assert.equal(body.max_output_tokens, undefined);
});

test("Fal uses only documented router controls, not unsupported effort or schema fields", () => {
  const body = falLlmInput({ ...request, model: creativeFalModel });
  assert.deepEqual(Object.keys(body).sort(), ["max_tokens", "model", "prompt", "reasoning", "system_prompt"]);
  assert.equal(body.reasoning, true);
  assert.equal(body.model, creativeFalModel);
  for (const route of Object.keys(creativeSchemas)) {
    assert.equal(falLlmInput({ ...request, route, model: creativeFalModel }).reasoning, true);
  }
});

test("partial, refused, malformed and missing-field responses cannot masquerade as a completed plan", () => {
  for (const data of [
    { partial: true }, { status: "incomplete" }, { status: "failed" },
    { output: [{ content: [{ type: "refusal", refusal: "Cannot comply" }] }] }
  ]) assert.throws(() => validateCreativeResponse(data, { route, text: output, provider: "test" }));
  for (const text of ["[object Object]", "{", "{}", '{"styleDirection":42}', '{"styleDirection":""}', '{"styleDirection":"   "}', '[]']) {
    assert.throws(() => validateCreativeResponse({}, { route, text, provider: "test" }));
  }
  assert.deepEqual(validateCreativeResponse({}, { route, text: `\`\`\`json\n${output}\n\`\`\``, provider: "fal" }), JSON.parse(output));
});

test("Director count and CUT numbering cannot disagree", () => {
  const plan = { recommendedShotCount: 1, continuityLedger: "Same room.", mustHaveActions: "A reaction.", cuts: [{ number: 1, shotFrame: "CU", cameraMovement: "Static", shotType: "Reaction", description: "A reacts." }] };
  const check = (value) => validateCreativeResponse({}, { route: "film-director-shotlist", provider: "test", text: JSON.stringify(value) });
  assert.equal(check(plan).cuts.length, 1);
  assert.throws(() => check({ ...plan, recommendedShotCount: 2 }), /count/);
  assert.throws(() => check({ ...plan, cuts: [{ ...plan.cuts[0], number: 2 }] }), /numbers/);
});

test("Director revision contracts preserve HappyWan's full duration range across providers", () => {
  const plan = { changeSummary: "Adjusted camera", sceneName: "Scene", videoModel: "HappyWan", durationSeconds: "45",
    resolution: "1080p", aspectRatio: "16:9", audioMode: "production", approach: "cinematic", activeReferenceTags: [],
    styleDirection: "Natural light", cameraDirection: "Static", sceneOverview: "A long continuous shot",
    recommendedShotCount: 1, continuityLedger: "Same room", mustHaveActions: "An arrival",
    cuts: [{ number: 1, shotFrame: "WS", cameraMovement: "Static", shotType: "Establishing", description: "A continuous arrival." }] };
  const route = "film-director-revision";
  for (const provider of ["fal", "openai", "atlas"]) for (const videoModel of ["HappyWan", "HappyWan Prime"]) {
    for (const durationSeconds of ["2", "3", "30", "31", "45"]) {
      const value = { ...plan, videoModel, durationSeconds };
      assert.deepEqual(validateCreativeResponse({}, { route, provider, text: JSON.stringify(value) }), value);
    }
    for (const durationSeconds of ["1", "46", "2.5"]) {
      assert.throws(() => validateCreativeResponse({}, { route, provider, text: JSON.stringify({ ...plan, videoModel, durationSeconds }) }), /Existing work has been preserved/);
    }
  }
});

test("background skills protect revisions, single-take pacing and same-CUT continuity", () => {
  assert.match(directorReasoningSkill, /newest user instructions/);
  assert.match(directorReasoningSkill, /preserve everything else/);
  assert.match(directorReasoningSkill, /single continuous shot/);
  assert.match(directorReasoningSkill, /heard sound when only sampled video frames/);
  assert.match(storyboardReasoningSkill, /between cuts, not between adjacent moments/);
  assert.match(storyboardReasoningSkill, /Matching CUs of different speakers are valid/);
});

// Exercise the actual server adapters without importing/starting the application's live server.
const server = await readFile(new URL("../server/index.js", import.meta.url), "utf8");
const adapters = server.slice(server.indexOf("async function runTextLlm("), server.indexOf("async function processTextWithLlm("));
function adapterFixture({ provider = "openai", data, onRequest = () => {}, onUpload = () => {} } = {}) {
  const deps = {
    requireActiveLlmProvider: () => provider, preferredTextLlmProvider: provider,
    falTextModel: creativeFalModel, falVisionTextModel: creativeFalModel, openAiTextModel: creativeOpenAiModel,
    skillDirectorLlmEndpoint: "openrouter/router", openAiTextApiKey: "mock-key",
    openAiLlmBody, falLlmInput, creativeFinalOutputText, validateCreativeResponse, myNewtTokenCost,
    llmResponseEndpoints, llmResponseModel, llmUsageCost, currentAtlasLlmRates,
    activeLlmCredential: () => "mock-key", createFalClient: (options) => ({ ...options, storage: { upload: async file => { onUpload(file); return `https://mock.invalid/${file.name}`; } } }),
    createStoryboardFalClient: (options) => ({ ...options, storyboardRecovery: true }),
    createSingleSubmissionFalClient: (options) => ({ ...options, singleSubmission: true }),
    requestLlmResponse: (body, connection) => requestLlmResponse(body, connection, {
      request: async (url, options) => { onRequest(url, JSON.parse(options.body), options); return { ok: true, json: async () => data }; }
    }),
    creativeUsageContext: new AsyncLocalStorage(),
    estimateTextProcessingCost: ({ usage }) => ({ amountUsd: usage?.cost ?? 0 }),
    fetch: async (url, options) => { onRequest(url, JSON.parse(options.body)); return { ok: true, json: async () => data }; },
    subscribeFal: async (url, options, context, client) => { onRequest(url, options.input, context, client); return data; },
    extractFalText: (value) => value.output || "",
    extractOpenAiResponseText: (value) => value.output_text || "",
    falResultUsage: (value) => value.usage,
    readLocalAsset: async () => ({ buffer: Buffer.from("full-resolution-reference"), mimeType: "image/png" }),
    localAssetToFalUrl: async (url) => url,
    httpError: (status, message) => Object.assign(new Error(message), { status }), AbortSignal
  };
  return new Function(...Object.keys(deps), `${adapters}\nreturn {runTextLlm,runMediaDescriptionLlm};`)(...Object.values(deps));
}

test("direct OpenAI transport sends Astra High and schema, recording actual model token costs", async () => {
  const api = adapterFixture({ data: { status: "completed", output_text: output, usage: { input_tokens: 1000, output_tokens: 100 } }, onRequest: (url, body) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(body.model, "gpt-6.3-astra");
    assert.equal(body.reasoning.effort, "high");
    assert.equal(body.text.format.strict, true);
  } });
  const result = await api.runTextLlm({ ...request, ...directorModels.text });
  assert.equal(result.text, output);
  assert.equal(result.usage.cost, 0.012);
});

test("Fal transport sends Astra and retains provider-reported usage", async () => {
  const api = adapterFixture({ provider: "fal", data: { output, usage: { cost: 0.023 } }, onRequest: (url, body) => {
    assert.equal(url, "openrouter/router"); assert.equal(body.model, "openai/gpt-6.3-astra");
    assert.equal(body.reasoning, true, "Mandatory reasoning must not be disabled");
  } });
  const result = await api.runTextLlm({ ...request, ...directorModels.text });
  assert.equal(result.usage.cost, 0.023);
});

test("Fal mood-board analysis explicitly enables mandatory reasoning and still validates JSON", async () => {
  const visualOutput = JSON.stringify({ assets: [{ tag: "@MoodBoard", description: "Low contrast, muted color." }] });
  const api = adapterFixture({ provider: "fal", data: { output: visualOutput, usage: { cost: 0.02 } }, onRequest: (url, body) => {
    assert.equal(url, "openrouter/router/vision");
    if (!(body.reasoning ?? false)) throw new Error("Reasoning is mandatory for this endpoint and cannot be disabled.");
    assert.equal(body.model, "openai/gpt-6.3-astra");
    assert.deepEqual(body.image_urls, ["/outputs/mood-board.png"]);
  } });
  const result = await api.runMediaDescriptionLlm({ ...request, ...directorModels.vision, route: "film-director-visual-analysis", inputs: [{ url: "/outputs/mood-board.png" }] });
  assert.equal(result.text, visualOutput);
  assert.equal(result.usages[0].cost, 0.02);
});

test("Looks adapters retain four images and normalize fenced analysis without another submission", async () => {
  const look = { referenceCount: 4, anchorReference: 3,
    signatureFeature: "Place a compact silhouette below a broad area of negative space, with a firm horizontal division between depth planes.",
    stylePrompt: "Use dimensional painted surfaces, tactile brush marks, sculpted light and soft shadows to support the defining silhouette and depth structure without importing reference subjects." };
  for (const provider of ["fal", "atlas", "openai"]) {
    let calls = 0;
    const text = `\`\`\`json\n${JSON.stringify(look)}\n\`\`\``;
    const api = adapterFixture({ provider, data: provider === "fal"
      ? { output: `<think>Compare references.</think>\n${text}`, usage: { cost: .02 } }
      : { status: "completed", output_text: text, usage: { input_tokens: 1000, output_tokens: 100 } },
    onRequest: (_url, body, _context, client) => {
      calls++;
      if (provider === "fal") { assert.equal(body.image_urls.length, 4); assert.equal(client.singleSubmission, true); }
      else assert.equal(body.input[0].content.filter(item => item.type === "input_image").length, 4);
    } });
    const result = await api.runMediaDescriptionLlm({ ...request, route: "look-style-analysis", inputs: Array.from({ length: 4 }, (_, index) => ({ url: `/outputs/reference-${index}.png` })) });
    assert.deepEqual(JSON.parse(result.text), look);
    assert.equal(calls, 1); assert.ok(result.usages[0].cost > 0);
  }
});

test("Fal Storyboard text and vision adapters use same-request recovery without changing other routes", async () => {
  for (const vision of [false, true]) {
    for (const route of ["storyboard-reference-analysis", "film-director-visual-analysis"]) {
      let calls = 0;
      const api = adapterFixture({ provider: "fal", data: { output: JSON.stringify({ assets: [{ tag: "@Room", description: "A doorway" }] }), usage: { cost: .02 } },
        onRequest: (endpoint, _body, context, client) => {
          calls++;
          assert.equal(context.route, route);
          assert.equal(Boolean(client.storyboardRecovery), route.startsWith("storyboard-"));
          assert.equal(client.credentials, "mock-key");
          if (client.storyboardRecovery) assert.equal(client.endpoint, endpoint);
        } });
      const options = { ...request, route, inputs: [{ url: "/outputs/room.png" }] };
      const result = await (vision ? api.runMediaDescriptionLlm(options) : api.runTextLlm(options));
      assert.equal((result.usage || result.usages[0]).cost, .02);
      assert.equal(calls, 1);
    }
  }
});

test("Explore text and vision adapters forward the locally normalized plan without another paid request", async () => {
  const direction = { name: "Soft contrast", concept: "An editorial still life", composition: "Original framing", lighting: "Soft key",
    palette: ["Ivory", "Charcoal"], treatment: "Fine grain", styleBrief: "Soft warm highlights", prompt: "A softly lit still life", styleFamily: "Echo", gradePreset: "Echo" };
  for (const provider of ["fal", "atlas", "openai"]) {
    for (const vision of [false, true]) {
      let calls = 0;
      const text = JSON.stringify({ directions: [direction] });
      const api = adapterFixture({ provider, data: provider === "fal"
        ? { output: text, usage: { cost: .023 } }
        : { status: "completed", output_text: text, usage: { input_tokens: 1000, output_tokens: 100 } },
      onRequest: (_url, body, _context, client) => {
        calls++;
        assert.equal(body.model, provider === "atlas" ? "openai/gpt-6-astra" : provider === "fal" ? "openai/gpt-6.3-astra" : "gpt-6.3-astra");
        if (provider === "fal") {
          assert.equal(client.singleSubmission, true);
          assert.ok(body.system_prompt.includes(JSON.stringify(explorePlanSchema)));
        } else assert.deepEqual(body.text.format.schema, explorePlanSchema);
      } });
      const options = { ...request, ...exploreLlmModels({}), route: "explore-plan", systemPrompt: explorePlanningInstructions, inputs: [{ url: "/outputs/reference.png" }] };
      const result = await (vision ? api.runMediaDescriptionLlm(options) : api.runTextLlm(options));
      const normalized = JSON.parse(result.text).directions[0];
      assert.equal(normalized.palette, "Ivory, Charcoal");
      assert.equal(normalized.styleFamily, undefined); assert.equal(normalized.gradePreset, undefined);
      assert.equal(normalized.prompt, direction.prompt); assert.equal(calls, 1);
      assert.ok((result.usage || result.usages[0]).cost > 0);
    }
  }
});

test("Explore variations send one visual request with the edit schema on each provider", async () => {
  const text = JSON.stringify({ edits: ["Round the visible corner of the collar."] });
  for (const provider of ["fal", "openai", "atlas"]) {
    let calls = 0;
    const api = adapterFixture({ provider, data: provider === "fal" ? { output: text } : { status: "completed", output_text: text },
      onRequest: (url, body, _context, client) => {
        calls++;
        if (provider === "fal") {
          assert.equal(client.singleSubmission, true);
          assert.equal(url, "openrouter/router/vision");
          assert.equal(body.model, "openai/gpt-6.3-astra");
          assert.deepEqual(body.image_urls, ["/outputs/selected.png"]);
          assert.ok(body.system_prompt.includes(JSON.stringify(creativeSchemas["explore-variations"])));
        } else {
          assert.equal(body.model, provider === "atlas" ? "openai/gpt-6-astra" : "gpt-6.3-astra");
          assert.deepEqual(body.text.format.schema, creativeSchemas["explore-variations"]);
        }
      }
    });
    const result = await api.runMediaDescriptionLlm({ ...request, ...exploreLlmModels({}), route: "explore-variations",
      inputs: [{ url: "/outputs/selected.png" }] });
    assert.equal(result.text, text);
    assert.equal(calls, 1);
  }
});

test("Explore rejects genuinely incomplete provider responses with paid usage and no retries", async () => {
  let calls = 0;
  const api = adapterFixture({ provider: "fal", data: { output: JSON.stringify({ directions: [{ name: "Missing direction", palette: ["White"] }] }), usage: { cost: .023 } }, onRequest: () => { calls++; } });
  await assert.rejects(api.runTextLlm({ ...request, route: "explore-plan", systemPrompt: explorePlanningInstructions }), error => {
    assert.match(error.message, /planning data/);
    assert.equal(error.cost.amountUsd, .023);
    assert.equal(error.llmResult.usage.cost, .023);
    return true;
  });
  assert.equal(calls, 1);
});

test("Fal reasoning is not used as scene output and reasoning-only results retain billed usage", async () => {
  const api = adapterFixture({ provider: "fal", data: { output: `<think>Internal scratchpad with {\"styleDirection\":\"not the answer\"}.</think>\n${output}`, usage: { cost: 0.023 } } });
  assert.equal((await api.runTextLlm(request)).text, output);
  for (const text of ["<think>unfinished", "<think>reasoning only</think>"]) {
    const incomplete = adapterFixture({ provider: "fal", data: { output: text, usage: { cost: 0.023 } } });
    await assert.rejects(incomplete.runTextLlm(request), error => {
      assert.match(error.message, /invalid JSON/);
      assert.equal(error.cost.amountUsd, 0.023);
      return true;
    });
  }
  assert.equal(creativeFinalOutputText(output), output);
});

test("an incomplete paid response retains billing metadata while rejecting the draft", async () => {
  const api = adapterFixture({ data: { status: "incomplete", output_text: output, usage: { input_tokens: 1000, output_tokens: 100 } } });
  await assert.rejects(api.runTextLlm({ ...request, ...directorModels.text }), (error) => {
    assert.match(error.message, /incomplete/);
    assert.equal(error.cost.amountUsd, 0.012);
    assert.equal(error.llmResult.model, "gpt-6.3-astra");
    return true;
  });
});

test("visual analysis uses full image content, image labels and the Astra schema", async () => {
  const api = adapterFixture({ data: { output_text: JSON.stringify({ assets: [{ tag: "@Hero", description: "Neutral reference garment." }] }) }, onRequest: (_url, body) => {
    assert.equal(body.model, "gpt-6.3-astra");
    assert.equal(body.reasoning.effort, "low");
    const content = body.input[0].content;
    assert.equal(content[1].text, "@Hero");
    assert.equal(Buffer.from(content[2].image_url.split(",")[1], "base64").toString(), "full-resolution-reference");
    assert.equal(body.text.format.name, "film_director_visual_analysis");
  } });
  const result = await api.runMediaDescriptionLlm({ ...request, ...directorModels.vision, reasoningEffort: "low", route: "film-director-visual-analysis", inputs: [{ url: "/outputs/full.png", label: "@Hero" }] });
  assert.match(result.text, /@Hero/);
});

test("Smart Text sends images and the user's brief together through Fal, Atlas and direct OpenAI", async () => {
  for (const provider of ["openai", "fal", "atlas"]) {
    const calls = [];
    const api = adapterFixture({ provider,
      data: provider === "fal" ? { output: "@Park in soft light", usage: { cost: 0.02 } } : { output_text: "@Park in soft light", usage: { input_tokens: 1000, output_tokens: 100 } },
      onRequest: (url, body, _context, client) => calls.push({ url, body, client }) });
    const result = await processSmartText({ text: "Keep @Park but warm the light", imageInputs: [{ url: "/outputs/full.png", label: "@Park" }], generationContext: { target: "image" } }, {
      ...api, falTextModel: "openai/gpt-6-sol", openAiTextModel: "gpt-6-sol"
    });
    assert.equal(calls.length, 1);
    const { url, body } = calls[0];
    if (provider === "fal") {
      assert.equal(url, "openrouter/router/vision"); assert.equal(body.model, "openai/gpt-6-sol");
      assert.equal(calls[0].client.singleSubmission, true);
      assert.deepEqual(body.image_urls, ["/outputs/full.png"]);
      assert.match(body.prompt, /Keep @Park but warm the light/);
      assert.match(body.system_prompt, /one still composition/);
    } else {
      assert.equal(body.model, provider === "atlas" ? "openai/gpt-6-sol" : "gpt-6-sol");
      assert.match(body.instructions, /one still composition/);
      assert.match(body.input[0].content[0].text, /Keep @Park but warm the light/);
      assert.equal(Buffer.from(body.input[0].content[2].image_url.split(",")[1], "base64").toString(), "full-resolution-reference");
    }
    assert.equal(result.text, "@Park in soft light"); assert.deepEqual(result.helperUsages, []);
    assert.ok(result.usage.cost > 0);
  }
});

test("Smart Text video samples use real image attachments through Fal, Atlas and OpenAI", async () => {
  const sample = { type: "image", label: "Video 1 (@Clip), sample 1/1, 0.000s of 5.000s", asset: { buffer: Buffer.from("sampled-jpeg"), fileName: "sample.jpg", mimeType: "image/jpeg" } };
  for (const provider of ["openai", "fal", "atlas"]) {
    let calls = 0; const uploads = [];
    const api = adapterFixture({ provider, onUpload: file => uploads.push(file),
      data: provider === "fal" ? { output: "Still frame prompt", usage: { cost: 0.02 } } : { output_text: "Still frame prompt", usage: { input_tokens: 1000, output_tokens: 100 } },
      onRequest: (url, body, _context, client) => {
        calls++;
        if (provider === "fal") {
          assert.equal(url, "openrouter/router/vision"); assert.equal(client.singleSubmission, true);
          assert.deepEqual(body.image_urls, ["https://mock.invalid/sample.jpg"]);
          assert.equal(body.video_urls, undefined); assert.match(body.prompt, /Video 1 \(@Clip\)/);
        } else {
          const content = body.input[0].content;
          assert.equal(content[1].text, sample.label);
          assert.match(content[2].image_url, /^data:image\/jpeg;base64,/);
          assert.equal(Buffer.from(content[2].image_url.split(",")[1], "base64").toString(), "sampled-jpeg");
        }
      } });
    await processSmartText({ videoInputs: [{ url: "/uploads/clip.mp4" }] }, { ...api,
      falTextModel: "openai/gpt-6-sol", openAiTextModel: "gpt-6-sol",
      sampleVideos: async () => ({ frames: [sample], videos: [{ frameCount: 1 }] })
    });
    assert.equal(calls, 1);
    assert.equal(uploads.length, provider === "fal" ? 1 : 0);
    if (uploads.length) { assert.equal(uploads[0].type, "image/jpeg"); assert.equal(await uploads[0].text(), "sampled-jpeg"); }
  }
});

test("Storyboard planning passes its verified Astra contract and rejects collapsed Director moves", async () => {
  const source = server.slice(server.indexOf("async function generateStoryboardPlanWithOpenAi("), server.indexOf("async function recordStoryboardLlmUsage("));
  const shotList = "CUT 1 - A child plays soccer, then the camera rises to a bird's eye view of the entire field, then ascends above the clouds.";
  const plan = { sceneTitle: "Soccer", analysis: "A continuous ascent.", frames: [1, 2, 3].map((number) => ({ number, notes: "CUT 1 - keyframe", prompt: `Visual state ${number}`, cast: [] })) };
  const deps = { storyboardDirectorExpansionInstruction, storyboardPlanIssues, storyboardReasoningSkill, assertStoryboardCharacterTags, storyboardCastPlanningRules, storyboardCastPlanIssues, storyboardPromptPolicy,
    storyboardModels: storyboardLlmModels({}),
    runTextLlm: async (body) => {
      assert.equal(body.openAiModel, "gpt-6.3-astra");
      assert.equal(body.falModel, "openai/gpt-6.3-astra");
      assert.equal(body.reasoningEffort, "high");
      assert.match(body.prompt, /child plays soccer/);
      assert.match(body.prompt, /Within one continuous CUT/);
      return { text: JSON.stringify(plan), usage: { cost: 0.03 }, provider: "fal", model: body.falModel };
    },
    estimateTextProcessingCost: ({ usage }) => ({ amountUsd: usage.cost }), parseStoryboardPlanJson: JSON.parse
  };
  const generate = new Function(...Object.keys(deps), `${source}; return generateStoryboardPlanWithOpenAi;`)(...Object.values(deps));
  assert.equal((await generate({ sceneDescription: "Soccer", frameCount: 3, directorShotList: shotList })).plan.frames.length, 3);
  plan.frames.length = 1;
  await assert.rejects(generate({ sceneDescription: "Soccer", frameCount: 3, directorShotList: shotList }), (error) => {
    assert.match(error.message, /at least 3 keyframes/);
    assert.equal(error.cost.amountUsd, 0.03);
    assert.equal(error.llmResult.model, "openai/gpt-6.3-astra");
    return true;
  });
});

test("Director permits at most one repair and does not accept a still-invalid plan", async () => {
  const source = server.slice(server.indexOf("async function validateAndRepairSkillDirectorShotPlan("), server.indexOf("function buildSkillDirectorPrompt("));
  let repairs = 0, issues = ["Include a continuity ledger."];
  const deps = { skillDirectorShotPlanFromOutput: () => ({ shotList: "@Hero", shotListNotes: "" }),
    skillDirectorShotPlanIssues: () => issues,
    repairSkillDirectorShotPlan: async () => { repairs++; return { text: "repaired", usage: { cost: 0.02 } }; }
  };
  const validate = new Function(...Object.keys(deps), `${source}; return validateAndRepairSkillDirectorShotPlan;`)(...Object.values(deps));
  await assert.rejects(validate({ outputText: "draft", activeReferenceTags: ["@Hero"] }), /after one repair/);
  assert.equal(repairs, 1);
  issues = []; repairs = 0;
  await assert.rejects(validate({ outputText: "draft", activeReferenceTags: [] }), /inactive or unknown/);
  assert.equal(repairs, 1);
  repairs = 0;
  const result = await validate({ outputText: "draft", activeReferenceTags: ["@Hero"] });
  assert.equal(result.text, "draft"); assert.equal(repairs, 0);
  issues = ["CUT 1 and CUT 2 are too close in framing; consider wider contrast."];
  await validate({ outputText: "draft", activeReferenceTags: ["@Hero"] });
  assert.equal(repairs, 0, "Soft editorial preferences must not force paid repair loops");
});

test("local Director assembly is free and standalone Fal visual QC adds no fictitious main request", () => {
  const source = server.slice(server.indexOf("function estimateTextProcessingCost("), server.indexOf("function usageCost("));
  const estimate = new Function("usageCost", "roundCurrency", "falTextRequestCost", "falVisionTextUnitCost", "falVideoTextUnitCost", `${source}; return estimateTextProcessingCost;`)
    ((usage) => usage?.cost ?? null, (value) => value, 0.01, 0.02, 0.03);
  assert.equal(estimate({ provider: "local" }).amountUsd, 0);
  assert.equal(estimate({ provider: "fal", helperUsages: [{ cost: 0.03 }], hasMainRequest: false }).amountUsd, 0.03);
  assert.equal(estimate({ provider: "fal", usage: { cost: 0.02 }, helperUsages: [{ cost: 0.03 }] }).amountUsd, 0.05);
  assert.equal(estimate({ provider: "atlas", usage: { cost: 0.02 }, helperUsages: [{ cost: 0.03 }] }).amountUsd, 0.05);
  assert.equal(estimate({ provider: "atlas", usage: { cost: null }, helperUsages: [{ cost: 0.03 }] }).amountUsd, null);
  assert.equal(estimate({ provider: "atlas", usage: { cost: 0.02 }, helperUsages: [{ cost: null }] }).amountUsd, null);
  assert.equal(myNewtRequestEstimate("/api/node/run-skill-director", { action: "build" }), 0);
});

test("Atlas Director revision preserves Astra High, all scene fields and strict JSON", async () => {
  const revised = { changeSummary: "Tighter coverage", sceneName: "Scene 2", videoModel: "Seedance 2.5", durationSeconds: "10", resolution: "1080p", aspectRatio: "21:9", audioMode: "production", approach: "cinematic", activeReferenceTags: ["@Hero"], styleDirection: "Muted daylight", cameraDirection: "Locked camera", sceneOverview: "@Hero reacts", recommendedShotCount: 1, continuityLedger: "Same room", mustHaveActions: "Reaction", cuts: [{ number: 1, shotFrame: "CU", cameraMovement: "Static", shotType: "Reaction", description: "@Hero reacts." }] };
  const api = adapterFixture({ provider: "atlas", data: { output_text: JSON.stringify(revised), usage: { input_tokens: 1000, output_tokens: 100 } }, onRequest: (url, body, options) => {
    assert.equal(url, llmResponseEndpoints.atlas);
    assert.equal(options.headers.Authorization, "Bearer mock-key");
    assert.equal(body.model, "openai/gpt-6-astra");
    assert.equal(body.reasoning.effort, "high");
    assert.equal(body.text.format.name, "film_director_revision");
    assert.equal(body.text.format.strict, true);
  } });
  const result = await api.runTextLlm({ ...request, ...directorModels.text, route: "film-director-revision" });
  assert.deepEqual(JSON.parse(result.text), revised);
  assert.equal(result.provider, "atlas");
  assert.equal(result.usage.cost, 0.015);
});

test("Atlas image analysis retains labels and full-resolution content without Fal uploads", async () => {
  const api = adapterFixture({ provider: "atlas", data: { output_text: JSON.stringify({ assets: [{ tag: "@Hero", description: "Same hero." }] }), usage: { cost: 0.018 } }, onRequest: (url, body) => {
    assert.equal(url, llmResponseEndpoints.atlas);
    assert.equal(body.model, "openai/gpt-6-astra");
    assert.equal(body.input[0].content[1].text, "@Hero");
    assert.match(body.input[0].content[2].image_url, /^data:image\/png;base64,/);
  } });
  const result = await api.runMediaDescriptionLlm({ ...request, ...directorModels.vision, route: "film-director-visual-analysis", inputs: [{ url: "/outputs/hero.png", label: "@Hero" }] });
  assert.equal(result.usages[0].cost, 0.018);
});

test("Atlas incomplete and malformed creative responses preserve usage and never replace drafts", async () => {
  for (const data of [ { status: "incomplete", output_text: output }, { output_text: "{}" }, { output_text: "" } ]) {
    const api = adapterFixture({ provider: "atlas", data: { ...data, usage: { cost: 0.015 } } });
    await assert.rejects(api.runTextLlm(request), (error) => {
      assert.equal(error.llmResult.provider, "atlas");
      assert.equal(error.cost.amountUsd, 0.015);
      return true;
    });
  }
});
