import test from "node:test";
import assert from "node:assert/strict";
import { assistantWorkspace, assistantTurnMode, normalizeAssistantWorkspace } from "../src/assistantWorkspace.js";
import { normalizeAssistantRequest, assistantCompletionPatch } from "../src/assistantConversation.js";
import { nodeTypeDefinitions } from "../src/nodeRegistry.js";
import { videoDefaultModel, imageModelOptions } from "../src/modelOptions.js";
import { processAssistantConversation } from "../server/assistant-conversation.js";
import { assistantKnowledge } from "../server/assistant-knowledge.js";

const chat = { id: "private-chat", type: "text", canvasId: "a", data: { assistantAutoRevise: false, assistantProposal: "private proposal" } };
const model = { id: "private-model", type: "imageModel", data: { model: imageModelOptions[0], prompt: "private prompt", batchCount: 2 } };
const connect = (node, port = "promptIn") => ({ from: { nodeId: chat.id, port: "promptOut" }, to: { nodeId: node.id, port } });
const abilities = { propose: true, generate: true, autoRevise: true, imageSets: true };
const ready = assistantWorkspace(chat, [model], [connect(model)], {}, model, null, imageModelOptions);
const response = { reply: "Use the Compare tab.", prompt: "Unrequested still", brief: "Unexpected change", imageAction: "generate", imageJobs: [] };

test("workspace uses only direct Prompt destinations and bounded public settings", () => {
  const board = { id: "private-board", type: "storyboard", data: { storyboardApproach: "Narrative", frameCount: 4, sceneDescription: "private scene" } };
  const explore = { id: "private-explore", type: "explore", data: { creativeTask: "Character Design", creativeRange: 55, styleFamily: "private style",
    exploreExtraModels: [imageModelOptions[1], "private custom model"], prompt: "private" } };
  const unrelated = { id: "other", type: "audioModel", data: { audioMode: "tts" } };
  const crossCanvas = { ...unrelated, id: "elsewhere", canvasId: "b" };
  const edges = [connect(board, "sceneDescriptionIn"), connect(model), connect(explore), connect(crossCanvas), connect(unrelated, "audioIn"),
    { ...connect(unrelated), from: { nodeId: model.id, port: "promptOut" } }];
  const byNode = { [chat.id]: { textIn: [{}], imageIn: [{}, {}] }, [model.id]: { cameraIn: [{}], privateInput: [{}] } };
  const info = assistantWorkspace(chat, [board, model, explore, unrelated, crossCanvas], edges, byNode, model,
    { revisionReference: true, url: "private.png" }, imageModelOptions);
  assert.deepEqual(info.inputs, { textIn: 1, imageIn: 2, videoIn: 0 });
  assert.equal(info.switches.AutoRevise, false);
  assert.equal(info.pendingProposal, true);
  assert.equal(info.revisionSource, "single attachment");
  assert.deepEqual(info.destinations.map(d => d.type), ["imageModel", "storyboard", "explore"]);
  assert.equal(info.destinations[0].selected, true);
  assert.deepEqual(info.destinations[0].connectedInputs, ["cameraIn"]);
  assert.deepEqual(info.destinations[1].settings, { storyboardApproach: "Standard", frameCount: "4" });
  assert.deepEqual(info.destinations[2].settings, { creativeTask: "Character Design", creativeRange: "55", exploreExtraModels: [imageModelOptions[1]] });
  assert.doesNotMatch(JSON.stringify(info), /private/);
  assert.deepEqual(normalizeAssistantWorkspace({ ...info, custom: "private" }), info);
  const destinations = Array.from({ length: 9 }, (_, i) => ({ ...model, id: String(i) }));
  const many = assistantWorkspace(chat, destinations, destinations.map(node => connect(node)), {}, destinations.at(-1), null, imageModelOptions);
  assert.equal(many.moreDestinations, true);
  assert.equal(many.destinations.length, 8);
  assert.equal(many.destinations[0].selected, true);
  assert.throws(() => normalizeAssistantWorkspace({ destinations }), /workspace context/);
});

test("diagnose unavailable targets separately from switches and image sources without granting permission", () => {
  const busy = { ...model, data: { ...model.data, status: "running" } };
  const disconnected = { ...chat, data: { assistantTargetId: "deleted" } };
  for (const [expected, node, destinations, target, enabled] of [
    ["none", chat, []], ["choose", chat, [model, { ...model, id: "second" }]], ["disconnected", disconnected, [model]],
    ["busy", chat, [busy], busy, imageModelOptions], ["unavailable", chat, [model], model, []]
  ]) {
    const workspace = assistantWorkspace(node, destinations, destinations.map(node => connect(node)), {}, target, null, enabled);
    assert.equal(workspace.imageTarget, expected);
    assert.equal(workspace.revisionSource, "none");
    const result = normalizeAssistantRequest({ workspace, message: "Make a new image", abilities });
    assert.equal(result.abilities.generate || result.abilities.autoRevise || result.abilities.imageSets, false);
  }
  assert.equal(normalizeAssistantRequest({ workspace: ready, message: "Make a new image" }).abilities.generate, false);
});

test("workflow help cannot publish prompts, overwrite the brief or cause a render even if the model asks", async () => {
  const message = "How do I compare two generated images?";
  const node = { ...chat, data: { ...chat.data, assistantMessage: message, assistantBrief: "Keep the setting", resultText: "Approved" } };
  const result = await processAssistantConversation({ message, workspace: ready, abilities, turnMode: "creative",
    originalBrief: "Generate an image and change the model.", brief: node.data.assistantBrief }, {
    runTextLlm: async ({ prompt, systemPrompt }) => {
      assert.match(systemPrompt, /Preview > Compare uses two/);
      assert.match(systemPrompt, /overrides Context only where they conflict/);
      for (const { type, label } of nodeTypeDefinitions) assert.ok(systemPrompt.includes(type + " = " + label + ": "));
      assert.doesNotMatch(systemPrompt, /No further instructions available/);
      const input = JSON.parse(prompt.split("\n\n").at(-1));
      assert.equal(input.turnMode, "advice");
      assert.deepEqual(input.workspace, ready);
      assert.equal(input.abilities.propose, false);
      return { text: JSON.stringify(response) };
    }
  });
  assert.equal(result.imageAction, "none");
  assert.equal(result.prompt, "");
  assert.equal(result.brief, "");
  const patch = assistantCompletionPatch(node, node, result);
  assert.equal(patch.assistantConversation.at(-1).content, response.reply);
  for (const field of ["resultText", "assistantBrief", "assistantProposal"]) assert.equal(Object.hasOwn(patch, field), false);
});

test("writing a prompt for video includes duration, framing inputs and selected reference without a still render", async () => {
  const video = { id: "clip", type: "videoModel", data: { model: videoDefaultModel, duration: "6 seconds", aspectRatio: "16:9" } };
  const workspace = assistantWorkspace(chat, [video, model], [connect(video), connect(model)], { clip: { startFrameIn: [{}] } }, model, null, imageModelOptions);
  const request = normalizeAssistantRequest({ message: "Write a six-second video prompt", workspace, abilities,
    imageInputs: [{ type: "image", label: "First frame", url: "/uploads/frame.png" }] });
  assert.deepEqual(normalizeAssistantRequest(request), request);
  const draft = "Push in for six seconds. End on the inscription.";
  const result = await processAssistantConversation(request, {
    runMediaDescriptionLlm: async ({ inputs, prompt, systemPrompt }) => {
      assert.match(systemPrompt, /Video Model gets feasible action/);
      assert.equal(inputs.length, 1);
      const input = JSON.parse(prompt.split("\n\n").at(-1));
      assert.equal(input.turnMode, "write");
      assert.equal(input.workspace.destinations[1].settings.duration, "6 seconds");
      assert.deepEqual(input.workspace.destinations[1].connectedInputs, ["startFrameIn"]);
      return { text: JSON.stringify({ ...response, prompt: draft }) };
    }
  });
  assert.equal(result.prompt, draft);
  assert.equal(result.imageAction, "none");
});

test("topic selection follows the question, a short follow-up or the actual destination, not private instructions", async () => {
  const question = { workspace: { destinations: [] }, conversation: [], message: "How do I plan a storyboard?" };
  const guide = await assistantKnowledge(question);
  assert.match(guide, /Plan Shots produces a plan, not images/);
  assert.doesNotMatch(guide, /Separate invariants from creative freedom/);
  const followup = await assistantKnowledge({ ...question, message: "What about the next step?", conversation: [{ role: "user", content: "Explore private topic" }] });
  assert.match(followup, /Separate invariants from creative freedom/);
  assert.doesNotMatch(followup, /private topic/);
  assert.match(await assistantKnowledge({ ...question, message: "Write a brief", workspace: { destinations: [{ type: "explore" }] } }), /Optional Direction.*Mix Models splits Batch Size/);
  assert.match(await assistantKnowledge({ ...question, message: "Where is the Director input?" }), /Write concise observable Scene Overview beats/);
  assert.equal(await assistantKnowledge({ message: "Describe" }), "");
});

test("differentiate questions and writing from explicit image requests", () => {
  for (const message of ["What is Creative Range?", "Why can't you edit?", "Can you compare two images in Preview?", "Please explain the gear"]) {
    assert.equal(assistantTurnMode(message), "advice", message);
  }
  for (const message of ["Draft a script", "Make a video from my prompt", "Generate a prompt for Explore", "Create music", "Image prompt only"]) {
    assert.equal(assistantTurnMode(message), "write", message);
  }
  for (const message of ["Create an image from this prompt", "Generate this prompt", "Can you make the jacket blue?", "Make three separate portraits"]) {
    assert.equal(assistantTurnMode(message), "creative", message);
  }
});
