import test from "node:test";
import assert from "node:assert/strict";
import { registerAssistantRoutes } from "../server/routes/assistant.js";
import { readFile } from "node:fs/promises";
import { openAiLlmBody, falLlmInput, validateCreativeResponse } from "../server/creative-llm.js";
import { assistantResponseSchema } from "../src/assistantConversation.js";

for (const model of ["gpt-6.3-astra", "gpt-6-sol"]) test(`Assistant adapters enforce a bounded response contract and single submission for ${model}`, async () => {
  const options = { route: "assistant-chat", model, responseMimeType: "application/json" };
  const direct = openAiLlmBody(options), fal = falLlmInput({ ...options, model: `openai/${model}` });
  assert.deepEqual(direct.text.format.schema, assistantResponseSchema);
  assert.equal(direct.text.format.strict, true);
  assert.equal(direct.store, false);
  assert.equal(direct.max_output_tokens, 8000);
  assert.equal(fal.max_tokens, 8000);
  assert.throws(() => validateCreativeResponse({}, { route: options.route, provider: "mock", text: '{"reply":"missing fields"}' }), /Assistant: incomplete/);
  const server = await readFile(new URL("../server/index.js", import.meta.url), "utf8");
  assert.match(server, /\["smart-text", "assistant-chat"\]\.includes\(route\) \? createSingleSubmissionFalClient/);
  assert.match(server, /\["smart-text", "assistant-chat", "look-style-analysis", "look-create-analysis"\]\.includes\(route\) \? createSingleSubmissionFalClient/);
});

function harness(overrides = {}) {
  let handler, calls = 0;
  const history = [], pricing = [];
  const response = { reply: "Let's keep the composition.", prompt: "A revised composition", brief: "Keep the framing." };
  const deps = {
    normalizedMediaInputs: (items, type) => (Array.isArray(items) ? items : []).filter(item => item?.url?.startsWith("/outputs/")).slice(0, 6).map(item => ({ ...item, type })),
    runTextLlm: async () => { calls++; return { text: JSON.stringify(response), usage: { cost: 0.02 }, provider: "mock", model: "test-model" }; },
    runMediaDescriptionLlm: async () => { calls++; return { text: JSON.stringify(response), usages: [{ cost: 0.08 }], provider: "mock-vision", model: "test-model" }; },
    estimateTextProcessingCost: options => { pricing.push(options); return { total: options.usage?.cost || 0 }; },
    appendHistory: async entry => { history.push(entry); },
    projectFromBody: body => body.projectId,
    nodeFromBody: body => body.nodeId,
    ...overrides
  };
  registerAssistantRoutes({ post: (path, callback) => { assert.equal(path, "/api/node/assistant-chat"); handler = callback; } }, deps);
  return {
    history, pricing, calls: () => calls,
    invoke: async body => {
      const res = { statusCode: 200, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
      await handler({ body: { message: "Refine the composition", projectId: "test-project", nodeId: "test-assistant", ...body } }, res);
      return res;
    }
  };
}

test("Chat settings round-trip as proposals; a settings command cannot launch a render or replace the prompt", async () => {
  const settings = { targets: { image: { current: { model: "Nano Banana 3" }, privateUrl: "/uploads/private.png" } },
    models: { "Nano Banana 3": { thinkingLevel: ["minimal", "medium", "high"], resolution: ["1K", "2K", "4K"], background: ["auto", "transparent"] } } };
  const settingChanges = [
    { target: "image", field: "resolution", value: "4K", quote: "4K" },
    { target: "image", field: "thinkingLevel", value: "high", quote: "high thinking" },
    { target: "image", field: "background", value: "transparent", quote: "transparent" }
  ];
  const reply = { reply: "New configuration.", prompt: "Unwanted prompt", brief: "Unwanted brief", imageAction: "generate", freshImage: true, imageJobs: [], settingChanges };
  const h = harness({ runTextLlm: async ({ systemPrompt }) => {
    assert.match(systemPrompt, /settingChanges/);
    return { text: JSON.stringify(reply), provider: "mock", model: "test-model" };
  } });
  const body = { message: "Set 4K, high thinking and transparent background. No render.",
    workspace: { imageTarget: "selected", destinations: [] }, generationContext: { settings }, abilities: { generate: true, propose: true } };
  const result = await h.invoke(body);
  assert.equal(result.statusCode, 200, result.body.error);
  assert.deepEqual(result.body.settingChanges, settingChanges);
  assert.deepEqual(h.history[0].settings.proposedSettings, settingChanges);
  assert.doesNotMatch(h.history[0].submittedPrompt, /private\.png/);
  assert.equal(result.body.prompt, "");
  assert.equal(result.body.brief, "");
  assert.equal(result.body.imageAction, "none");
  assert.equal(result.body.freshImage, false);
  const render = await h.invoke({ ...body, message: "Set 4K and high thinking with transparent background and generate a new image" });
  assert.equal(render.body.imageAction, "generate");
  const stale = await h.invoke({ ...body, message: "How do I set 4K?" });
  assert.equal(stale.statusCode, 502);
});

test("Chat describes empty Camera and Style inputs as creatable presets, not existing connections", async () => {
  const settings = { models: { "Nano Banana Pro": {} }, targets: {
    image: { current: { model: "Nano Banana Pro" } },
    camera1: { create: true, current: {}, options: { typePreset: ["Low Angle"] } },
    style1: { create: true, current: {}, options: { stylePreset: ["Anime"] } }
  } };
  const settingChanges = [
    { target: "camera1", field: "typePreset", value: "Low Angle", quote: "low angle" },
    { target: "style1", field: "stylePreset", value: "Anime", quote: "Anime" }
  ];
  const h = harness({ runTextLlm: async ({ prompt, systemPrompt }) => {
    assert.match(systemPrompt, /create and connect one node/);
    assert.equal(prompt.match(/"create":true/g)?.length, 2);
    return { text: JSON.stringify({ reply: "OK", prompt: "", brief: "", imageAction: "none", imageJobs: [], freshImage: false, settingChanges }),
      provider: "mock", model: "test-model" };
  } });
  const body = { workspace: { imageTarget: "selected", destinations: [] }, generationContext: { settings },
    message: "Change the camera angle to a low angle and set the style to Anime. Don't generate." };
  const result = await h.invoke(body);
  assert.equal(result.statusCode, 200, result.body.error);
  assert.deepEqual(result.body.settingChanges, settingChanges);
  assert.equal(result.body.imageAction, "none");
  const refused = await h.invoke({ ...body, message: "Use a low angle and Anime without adding any nodes." });
  assert.equal(refused.statusCode, 502);
});

test("Assistant route returns structured conversation and logs text and vision billing", async () => {
  for (const inputs of [{}, { imageInputs: [{ url: "/outputs/reference.png", label: "Reference" }] }]) {
    const h = harness(), res = await h.invoke(inputs);
    assert.equal(res.statusCode, 200);
    assert.equal(h.calls(), 1);
    assert.equal(res.body.reply, "Let's keep the composition.");
    assert.equal(res.body.prompt, "A revised composition");
    assert.equal(h.history.length, 1);
    assert.equal(h.history[0].project, "test-project");
    assert.equal(h.history[0].node, "test-assistant");
    assert.equal(h.history[0].settings.action, "conversation");
    assert.equal(h.history[0].settings.imageInputCount, inputs.imageInputs?.length || 0);
    assert.equal(h.history[0].cost.total, inputs.imageInputs ? 0.08 : 0.02);
    assert.match(h.history[0].submittedPrompt, /Refine the composition/);
  }
});

test("Assistant route roundtrips a bounded image set and records its plan without rendering", async () => {
  const imageJobs = [{ label: "Left character", prompt: "Solo close-up of the left character" }, { label: "Right character", prompt: "Solo close-up of the right character" }];
  let calls = 0;
  const h = harness({ runMediaDescriptionLlm: async () => { calls++; return {
    text: JSON.stringify({ reply: "I will create two separate portraits.", prompt: "", brief: "Preserve wardrobe", imageAction: "create_set", imageJobs }),
    usage: { cost: 0.02 }, provider: "mock", model: "test-model"
  }; } });
  const res = await h.invoke({ message: "Create one separate portrait of each person", abilities: { imageSets: true }, imageInputs: [{ url: "/outputs/group.png" }] });
  assert.equal(res.statusCode, 200); assert.equal(calls, 1);
  assert.deepEqual(res.body.imageJobs, imageJobs); assert.equal(res.body.imageAction, "create_set");
  assert.equal(res.body.prompt, "");
  assert.deepEqual(h.history[0].settings.imageJobs, imageJobs);
  assert.equal(h.history[0].cost.total, 0.02);
});

test("an unrelated subject can start fresh in one vision turn, including in History", async () => {
  const h = harness({ runMediaDescriptionLlm: async ({ systemPrompt }) => {
    assert.match(systemPrompt, /standalone visual prompt about an unrelated subject/);
    return { text: JSON.stringify({ reply: "A new cityscape.", prompt: "City skyline at sunset.", brief: "Cityscape",
      imageAction: "generate", freshImage: true, imageJobs: [] }) };
  } });
  const result = await h.invoke({ message: "Now a city skyline", abilities: { autoRevise: true, generate: true },
    imageInputs: [{ url: "/outputs/portrait.png" }], currentPrompt: "A portrait" });
  assert.equal(result.body.imageAction, "generate");
  assert.equal(result.body.freshImage, true);
  assert.equal(h.history[0].settings.freshImage, true);
});

test("Assistant route rejects dropped references and invalid payloads before billing", async () => {
  for (const input of [
    { imageInputs: [{ url: "https://example.test/private.png" }] }, { videoInputs: "invalid" },
    { imageInputs: Array.from({ length: 7 }, (_, i) => ({ url: `/outputs/${i}.png` })) },
    { message: "" }, { imageInputs: [{ url: "/outputs/../private.png" }] }
  ]) {
    const h = harness(), res = await h.invoke(input);
    assert.equal(res.statusCode, 400);
    assert.ok(res.body.error);
    assert.equal(h.calls(), 0);
    assert.equal(h.history.length, 0);
  }
});

test("Assistant route records malformed paid output without retrying or claiming a proposal", async () => {
  let calls = 0;
  const h = harness({ runMediaDescriptionLlm: async () => { calls++; return { text: "broken JSON", provider: "mock", model: "test-model", usages: [{ cost: 0.08 }] }; } });
  const res = await h.invoke({ imageInputs: [{ url: "/outputs/reference.png" }] });
  assert.equal(res.statusCode, 502);
  assert.equal(calls, 1);
  assert.equal(h.history.length, 1);
  assert.equal(h.history[0].mode, "Assistant response error");
  assert.equal(h.history[0].cost.total, 0.08);
  assert.equal(h.history[0].settings.proposedPrompt, undefined);
  assert.equal(res.body.prompt, undefined);
});

test("Assistant route preserves provider failure status and records known usage only", async () => {
  let calls = 0;
  const h = harness({ runTextLlm: async () => {
    calls++;
    throw Object.assign(new Error("Provider response incomplete"), { status: 502, llmResult: { provider: "mock", usage: { cost: 0.04 } } });
  } });
  const res = await h.invoke();
  assert.equal(res.statusCode, 502);
  assert.equal(calls, 1);
  assert.equal(h.history[0].cost.total, 0.04);
  assert.match(res.body.error, /incomplete/);
  const transport = harness({ runTextLlm: async () => { throw new Error("Uncertain network request"); } });
  assert.equal((await transport.invoke()).statusCode, 500);
  assert.equal(transport.history.length, 0);
});
