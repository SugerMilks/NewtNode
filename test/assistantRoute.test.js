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
