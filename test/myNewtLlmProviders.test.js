import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { MyNewtService } from "../server/my-newt.js";
import { atlasLlmRates, llmResponseEndpoints, requestLlmResponse } from "../server/llm-responses.js";
import { myNewtConversation } from "../src/myNewt/context.js";

const owner = { projectId: "gateway-project", nodeId: "newt" };
const snapshot = { ...owner, projectName: "Test", nodes: [{ id: "newt", type: "myNewt", data: {} }], edges: [], catalog: [] };
const response = (operation = "ask", usage = { input_tokens: 100, output_tokens: 100, cost: 0.006 }) => ({
  status: "completed", usage, output: [{ type: "function_call", call_id: "call-1", name: "project_action", arguments: JSON.stringify({ operation, payload: JSON.stringify({ message: "Ready" }), reason: "Test" }) }]
});

async function settle(service) {
  for (let i = 0; i < 300; i++) {
    if (!service.loops.size) { await Promise.all([...service.queues.values()]); return; }
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error("Agent did not settle");
}
async function fixture(t, options) {
  const directory = await mkdtemp(path.join(tmpdir(), "newt-gateway-"));
  const service = new MyNewtService({ directory, getKey: () => "", ...options });
  await service.ready;
  t.after(async () => { await settle(service); await rm(directory, { recursive: true, force: true }); });
  return { service, directory, start: async (settings = {}, brief = "Plan a cinematic scene", project = snapshot) => {
    const initial = await service.start({ ...owner, snapshot: project, brief, settings });
    await settle(service); return service.jobs.get(initial.id);
  } };
}

for (const provider of ["fal", "atlas"]) test(`Newt can plan with ${provider} alone and retains provider billing without persisting keys`, async (t) => {
  const receipts = [];
  let calls = 0;
  const { service, directory, start } = await fixture(t, {
    getLlmConnection: () => ({ provider, key: "private-gateway-key", endpoint: llmResponseEndpoints[provider], ...(provider === "atlas" ? { rates: atlasLlmRates } : {}) }),
    invoke: async (body, key, connection) => requestLlmResponse(body, connection, { request: async (url, options) => {
      calls++;
      assert.equal(key, "private-gateway-key"); assert.equal(url, llmResponseEndpoints[provider]);
      const input = JSON.parse(options.body);
      assert.equal(input.model, "openai/gpt-6.2-sol");
      assert.equal(input.reasoning.effort, "high");
      assert.equal(input.tools[0].name, "project_action");
      assert.equal(input.include, undefined);
      return { ok: true, json: async () => response() };
    } }),
    recordUsage: async value => receipts.push(value)
  });
  const job = await start();
  assert.equal(calls, 1); assert.equal(job.status, "waiting"); assert.equal(job.spent, 0.006);
  assert.equal(Object.keys(job.reservations).length, 0);
  assert.equal(receipts[0].provider, provider); assert.equal(receipts[0].endpoint, llmResponseEndpoints[provider]);
  assert.doesNotMatch(JSON.stringify(service.public(job)), /private-gateway-key/);
  assert.doesNotMatch(await readFile(path.join(directory, `${job.id}.json`), "utf8"), /private-gateway-key/);
});

test("gateway failure pauses Newt with an uncertain reservation and never changes provider or replays", async (t) => {
  let calls = 0;
  const { start } = await fixture(t, {
    getLlmConnection: () => ({ provider: "atlas", key: "atlas-only", rates: atlasLlmRates }),
    invoke: async () => { calls++; throw new Error("Atlas timed out. Check provider history."); }
  });
  const job = await start();
  assert.equal(job.status, "paused"); assert.equal(calls, 1);
  assert.equal(Object.values(job.reservations)[0].state, "uncertain");
});

test("missing provider credentials and insufficient budget stop before a paid request", async (t) => {
  let calls = 0;
  const unavailable = await fixture(t, { getLlmConnection: () => ({ provider: "atlas", key: "" }), invoke: () => { calls++; } });
  await assert.rejects(unavailable.start(), /API key/);
  const limited = await fixture(t, { getLlmConnection: () => ({ provider: "atlas", key: "key", rates: atlasLlmRates }), invoke: () => { calls++; } });
  const job = await limited.start({ budget: 0.25, reasoningMode: "best" });
  assert.equal(job.status, "paused"); assert.match(job.message, /budget/); assert.equal(calls, 0);
  assert.equal(Object.keys(job.reservations).length, 0);
});

test("Economy keeps Luna and unknown Fal charges remain reserved, not free", async (t) => {
  const { start } = await fixture(t, {
    getLlmConnection: () => ({ provider: "fal", key: "fal-only" }),
    invoke: async body => { assert.equal(body.model, "gpt-5.6-luna"); return response("ask", { input_tokens: 100, output_tokens: 100 }); }
  });
  const job = await start({ reasoningMode: "economy" });
  assert.equal(job.status, "waiting"); assert.equal(job.spent, 0);
  assert.equal(Object.values(job.reservations)[0].state, "uncertain");
});

test("changing the selected provider clears incompatible reasoning and item IDs but preserves tool results", () => {
  const messages = [{ type: "reasoning", encrypted_content: "provider-owned" },
    { type: "function_call", id: "old-item", call_id: "pair", name: "project_action", arguments: "{}" },
    { type: "function_call_output", call_id: "pair", output: "done" }];
  const portable = myNewtConversation(messages, { modelChanged: true });
  assert.equal(portable.length, 2); assert.equal(portable[0].id, undefined);
  assert.equal(portable[0].call_id, portable[1].call_id);
});

test("Fal and Atlas drop opaque reasoning before context limits and budget reservation on every turn", async t => {
  for (const provider of ["fal", "atlas"]) {
    let calls = 0;
    const { start } = await fixture(t, {
      getLlmConnection: () => ({ provider, key: "mock", ...(provider === "atlas" ? { rates: atlasLlmRates } : {}) }),
      invoke: async body => {
        calls++;
        assert.equal(body.input.some(item => item.type === "reasoning"), false);
        if (calls === 1) return { ...response(), output: [
          { type: "reasoning", encrypted_content: "opaque".repeat(12000) },
          { type: "function_call", id: "provider-item", call_id: "read", name: "project_action",
            arguments: JSON.stringify({ operation: "read", payload: "{}", reason: "Read task context" }) }
        ] };
        assert.ok(body.input.some(item => item.type === "function_call_output" && item.call_id === "read"));
        assert.equal(body.input.find(item => item.call_id === "read").id, undefined);
        return response();
      }
    });
    const job = await start({ budget: 0.25 });
    assert.equal(calls, 2); assert.equal(job.status, "waiting");
    assert.equal(job.spent, 0.012); assert.deepEqual(job.reservations, {});
  }
});

function actionResponse(operation, payload) {
  const result = response(operation);
  result.output[0].call_id = operation;
  result.output[0].arguments = JSON.stringify({ operation, payload: JSON.stringify(payload), reason: "Test" });
  return result;
}

test("Auto escalation upgrades just one turn, retaining tool calls but not model-specific reasoning", async t => {
  const requests = [];
  const { start } = await fixture(t, {
    getLlmConnection: () => ({ provider: "openai", key: "mock" }),
    invoke: async body => {
      requests.push(body);
      if (requests.length > 2) return response();
      const result = requests.length === 1 ? actionResponse("escalate", { message: "Complex constraints" }) : actionResponse("read", {});
      result.output.unshift({ type: "reasoning", encrypted_content: "private" });
      return result;
    }
  });
  const job = await start();
  assert.equal(job.status, "waiting");
  assert.deepEqual(requests.map(r => r.model), ["gpt-6.2-sol", "gpt-6.3-astra", "gpt-6.2-sol"]);
  const results = requests[2].input.filter(item => item.type === "function_call_output");
  assert.deepEqual(results.map(r => r.call_id), ["escalate", "read"]);
  assert.equal(JSON.parse(results[0].output).model, "gpt-6.3-astra");
  assert.ok(requests.every(r => r.input.every(item => item.type !== "reasoning")));
});

for (const provider of ["openai", "fal", "atlas"]) test(`Best sends the compatible Astra model and bills the same profile on ${provider}`, async t => {
  const model = provider === "atlas" ? "gpt-6-astra" : "gpt-6.3-astra";
  const receipts = [], requests = [];
  const { start } = await fixture(t, {
    getLlmConnection: () => ({ provider, key: "mock", ...(provider === "atlas" ? { rates: atlasLlmRates } : {}) }),
    invoke: (body, key, connection) => requestLlmResponse(body, connection, { request: async (url, options) => {
      requests.push(JSON.parse(options.body));
      return { ok: true, json: async () => response() };
    } }),
    recordUsage: async value => receipts.push(value)
  });
  const job = await start({ reasoningMode: "best", intelligence: "xhigh" });
  assert.equal(job.status, "waiting");
  assert.deepEqual(requests.map(r => r.model), [provider === "openai" ? model : `openai/${model}`]);
  assert.equal(requests[0].reasoning.effort, "xhigh");
  assert.equal(requests[0].max_output_tokens, 12000);
  assert.equal(receipts[0].model, model);
  assert.deepEqual(receipts[0].profile, job.profile);
  assert.equal(job.spent, provider === "openai" ? 0.0048 : 0.006);
  assert.deepEqual(job.reservations, {});
});

test("Auto uses Sol before submitting when Astra exceeds either budget, but Best pauses", async t => {
  for (const [limits, mode, expected] of [
    [{ taskBudgets: { llm: 0.25 } }, "auto", ["gpt-6.2-sol"]],
    [{ budget: 0.25 }, "auto", ["gpt-6.2-sol"]],
    [{ budget: 0.25 }, "best", []],
    [{ taskBudgets: { llm: 0.01 } }, "auto", []]
  ]) {
    const models = [];
    const { start } = await fixture(t, {
      getLlmConnection: () => ({ provider: "fal", key: "mock" }),
      invoke: async body => { models.push(body.model); return response(); }
    });
    const job = await start({ ...limits, reasoningMode: mode }, "Develop a campaign");
    assert.deepEqual(models, expected);
    assert.equal(job.status, expected.length ? "waiting" : "paused");
    if (expected.length) assert.match(job.profile.reason, /budget/);
    else assert.match(job.message, /budget/);
    assert.deepEqual(job.reservations, {});
  }
});

test("Auto scopes multi-asset planning to connected sources and steps down after the plan", async t => {
  const nodes = [...snapshot.nodes, { id: "other", type: "preview", data: {} }, ...["a", "b"].map(id => ({ id, type: "image", data: {} }))];
  for (const connected of [false, true]) {
    const edges = ["a", "b"].map(id => ({ from: { nodeId: id, port: "image" }, to: { nodeId: connected ? "newt" : "other", port: "image" } }));
    const models = [];
    const { start } = await fixture(t, {
      getLlmConnection: () => ({ provider: "fal", key: "mock" }),
      invoke: async body => {
        models.push(body.model);
        return models.length === 1 ? actionResponse("plan", { summary: "Compare", steps: [{ title: "Compare" }], deliverables: [{ kind: "answer", label: "Comparison" }] }) : response();
      }
    });
    const job = await start({ approvePlan: false }, "Compare what is attached", { ...snapshot, nodes, edges });
    assert.equal(job.status, "waiting");
    assert.deepEqual(models, [connected ? "gpt-6.3-astra" : "gpt-6.2-sol", "gpt-6.2-sol"]);
  }
});

test("Auto uses Astra on the actual image inspection turn without repeating the inspection", async t => {
  const url = "/outputs/example.png", models = [];
  let inspections = 0;
  const { start } = await fixture(t, {
    getLlmConnection: () => ({ provider: "fal", key: "mock" }),
    inspectAsset: async () => { inspections++; return { version: "1", content: [{ type: "input_image", image_url: "data:image/png;base64,mock" }] }; },
    invoke: async body => {
      models.push(body.model);
      if (models.length === 1) return actionResponse("inspect", { url });
      if (models.length === 2) return actionResponse("read", {});
      return response();
    }
  });
  const job = await start({ allowMediaInspection: true }, "Make an image", {
    ...snapshot, nodes: [...snapshot.nodes, { id: "img", type: "image", data: { sourceUrl: url } }]
  });
  assert.equal(job.status, "waiting");
  assert.equal(inspections, 1);
  assert.deepEqual(models, ["gpt-6.2-sol", "gpt-6.3-astra", "gpt-6.2-sol"]);
});

test("Atlas-only audio inspection never sends an Atlas key to OpenAI transcription", async (t) => {
  const audioSnapshot = { ...snapshot, nodes: [...snapshot.nodes, { id: "audio", type: "audio", data: { sourceUrl: "/uploads/voice.mp3" } }] };
  let calls = 0, inspected = false;
  const { service } = await fixture(t, {
    getLlmConnection: () => ({ provider: "atlas", key: "atlas-only", rates: atlasLlmRates }),
    inspectAsset: async () => { inspected = true; },
    invoke: async () => {
      calls++;
      return { ...response(), output: [{ type: "function_call", call_id: "inspect", name: "project_action", arguments: JSON.stringify({ operation: "inspect", payload: JSON.stringify({ url: "/uploads/voice.mp3" }), reason: "Inspect audio" }) }] };
    }
  });
  const initial = await service.start({ ...owner, snapshot: audioSnapshot, brief: "Analyze the audio performance", settings: { allowMediaInspection: true } });
  await settle(service);
  const job = service.jobs.get(initial.id);
  assert.equal(calls, 1); assert.equal(inspected, false); assert.equal(job.status, "paused");
  assert.match(job.message, /OpenAI transcription key/);
  assert.equal(Object.keys(job.reservations).length, 0);
});
