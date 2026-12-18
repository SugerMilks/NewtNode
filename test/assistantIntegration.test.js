import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runAssistantConversation } from "../src/nodeRunners/assistant.js";
import { assistantImageTargets, assistantTarget, assistantTextInputs, assistantReferenceItems, assistantEditedImagePatch, assistantRevisionSource } from "../src/assistantGraph.js";
import { assistantLimits, normalizeAssistantRequest, buildAssistantPrompt, parseAssistantResponse, assistantCompletionPatch } from "../src/assistantConversation.js";
import { processAssistantConversation } from "../server/assistant-conversation.js";
import { registerAssistantRoutes } from "../server/routes/assistant.js";
import { prepareAssistantQuickAction } from "../src/assistantQuickActions.js";
import { assistantModelCommand, assistantRenderInputs } from "../src/assistantGraph.js";

const image = { type: "image", url: "/uploads/reference.png", label: "Product" };
const video = { type: "video", url: "/uploads/clip.mov", label: "Blocking" };
const selected = { id: "version-1", type: "image", url: "/outputs/version.png", label: "Version 1", prompt: "Approved generation prompt", model: "Nano Banana Pro" };
const response = { reply: "We can explore a quieter composition.", prompt: "A proposed still image", brief: "Keep the red coat" };
const assistant = (data = {}) => ({ id: "assistant", type: "text", data: {
  title: "Campaign assistant", text: "Original brief", resultText: "Approved prompt", assistantMessage: "What could we change?",
  assistantBrief: "Keep the subject", assistantConversation: [{ role: "user", content: "Initial request" }], ...data
} });
const connection = source => ({ source });
const wire = (from, to, input = "promptIn", output = "promptOut") => ({ from: { nodeId: from, port: output }, to: { nodeId: to, port: input } });
const llmResult = (patch = {}) => ({ text: JSON.stringify(response), model: "openai/gpt-6.3-astra", provider: "fal", usage: { cost: 0.02 }, ...patch });

test("only explicit, named model commands affect a connected Image Model", () => {
  assert.deepEqual(assistantModelCommand("Can you switch the image model to Seedream 5.5?"), { model: "Seedream 5.5", request: "" });
  assert.deepEqual(assistantModelCommand("Use Nano Banana 3 to make it blue."), { model: "Nano Banana 3", request: "make it blue" });
  assert.deepEqual(assistantModelCommand("Create a skyline using Sunburst"), { model: "OpenAI Image 2.6 Sunburst", request: "Create a skyline" });
  for (const text of ["Don't use Seedream", "Should I use Nano Banana Pro?", "Compare Flare and Sunburst",
    "Draw a sunset with flare", "Switch to an unknown model", "Write a prompt using Seedream", "Try Seedream or Nano Banana 3", "How do I switch to Sunburst?"]) {
    assert.equal(assistantModelCommand(text), null);
  }
});

test("model directives tolerate dictated names, decimals and separate sentences without guessing video versions", () => {
  const model = "Seedream 5.5";
  for (const text of ["Switch to CDream 5.5.", "Can we switch the image model to Sea Dream 5.5?",
    "Let's use C Dream 5 point 5.", "Please switch it over to Seedream 5.5 instead."]) {
    assert.deepEqual(assistantModelCommand(text), { model, request: "" }, text);
  }
  const request = "Create an image with a skyline";
  for (const text of ["Use Seedream 5.5 and " + request, "Switch to Seedream 5.5. " + request,
    request + " using Seedream 5.5", request + ". And then let's use SeaDance 5.5 for this generation.",
    request + ", and let\u2019s switch to CDream 5.5.", request + " and use Seedream 5.5 this time."]) {
    assert.deepEqual(assistantModelCommand(text), { model, request }, text);
  }
  for (const text of ["How do I switch to CDream 5.5?", "Switch to Seedance 2.5", "Use SeaDance",
    "Create a video. And then let's use SeaDance 5.5.", "Make a skyline but don't use Seedream 5.5.",
    "Create a skyline. Should we switch to Seedream?", "yes"]) assert.equal(assistantModelCommand(text), null, text);
});

test("Chat requires settings support and rechecks the model-specific choices returned by the backend", async t => {
  const settings = { targets: { image: { current: { model: "Nano Banana Pro" } } },
    models: { "Nano Banana Pro": { resolution: ["2K", "4K"] },
      "OpenAI Image 2.6 Sunburst": { quality: ["high", "max"], planningEffort: ["low", "high"] } } };
  const settingChanges = [
    { target: "image", field: "quality", value: "max", quote: "max quality" },
    { target: "image", field: "planningEffort", value: "low", quote: "low planning" },
    { target: "image", field: "model", value: "OpenAI Image 2.6 Sunburst", quote: "Sunburst" }
  ];
  const node = assistant({ assistantMessage: "Use Sunburst with max quality and low planning." });
  const routes = { assistantConversation: true, assistantWorkspace: true };
  const calls = mockChat(t, { ...response, imageAction: "none", settingChanges }, routes);
  const run = () => runAssistantConversation({ node, workspace: { imageTarget: "selected", destinations: [] }, generationContext: { settings } });
  await assert.rejects(run(), /Restart NewtNode to activate connected settings/);
  assert.equal(calls.length, 1);
  routes.assistantSettings = true;
  const processed = await run();
  assert.deepEqual(processed.settingChanges, settingChanges);
  assert.equal(processed.prompt, "");
  assert.equal(processed.brief, "");
  delete settings.models["OpenAI Image 2.6 Sunburst"].planningEffort;
  await assert.rejects(run(), /Unsupported planningEffort/);
  settingChanges.splice(1, 1);
  node.data.assistantMessage = "Should we use Sunburst with max quality?";
  await assert.rejects(run(), /No editable settings/);
  node.data.assistantMessage = "Make a new image";
  await assert.rejects(run(), /Could not verify/);
});

test("on-request models require backend support and an explicit image request", async t => {
  const workspace = { imageTarget: "onRequest", destinations: [] };
  const routes = { assistantConversation: true, assistantWorkspace: true, assistantImageGeneration: true, assistantFreshImages: true };
  const calls = mockChat(t, { ...response, imageAction: "generate" }, routes);
  const run = message => runAssistantConversation({ node: assistant({ assistantMessage: message }), canGenerate: true, workspace });
  await assert.rejects(run("Generate an image of a lighthouse"), /Restart NewtNode to activate automatic Image Model/);
  assert.equal(calls.length, 1);
  routes.assistantImageModelCreation = true;
  assert.equal((await run("Generate an image of a lighthouse")).imageAction, "generate");
  for (const text of ["How do I generate an image?", "Write a prompt to generate an image", "Set the camera to 50mm",
    "A lighthouse", "Do not generate an image", "Generate a video", "Generate a prompt for an image"]) {
    assert.equal((await run(text)).imageAction, "none", text);
  }
});

test("independent generations clear stale context without removing earlier versions or overriding disabled abilities", async t => {
  const node = assistant({ assistantMessage: "Now a glass pavilion at sunrise", assistantImages: [selected] });
  const reply = { ...response, prompt: "Glass pavilion at sunrise", brief: "", imageAction: "generate", freshImage: true, imageJobs: [] };
  for (const invalid of [{ freshImage: "true" }, { imageAction: "revise" }, { imageAction: "none" }])
    assert.throws(() => parseAssistantResponse({ ...reply, ...invalid }, { generate: true, autoRevise: true }), /invalid fresh/);
  assert.equal(parseAssistantResponse(reply, { generate: false }).freshImage, false);
  const routes = { assistantConversation: true, assistantWorkspace: true, assistantImageGeneration: true };
  const calls = mockChat(t, reply, routes);
  const run = () => runAssistantConversation({ node, canGenerate: true, workspace: { imageTarget: "selected", destinations: [] } });
  await assert.rejects(run(), /Restart NewtNode to activate fresh images/);
  assert.equal(calls.length, 1);
  routes.assistantFreshImages = true;
  const result = await run();
  assert.equal(result.freshImage, true);
  const next = { ...node.data, ...assistantCompletionPatch(node, node, result) };
  assert.equal(next.assistantBrief, "");
  assert.equal(next.resultText, reply.prompt);
  assert.deepEqual(next.assistantImages, [selected]);
  assert.equal(next.assistantConversation.at(-2).imageUrl, undefined);
});

test("fresh subjects omit prior originals on follow-ups but keep look controls and new connections", () => {
  const input = url => ({ source: { url } });
  const read = source => source.url;
  const chat = { imageIn: [input("chat")] };
  const model = { imagePromptIn: [input("original")], characterIn: [input("sheet")],
    cameraIn: [input("camera")], transferIn: [input("board")], styleIn: [input("grade")] };
  const fresh = assistantRenderInputs(chat, model, true, null, read);
  assert.deepEqual(fresh.chatInputs.imageIn, []);
  assert.deepEqual(fresh.modelInputs, { ...model, imagePromptIn: [], characterIn: [] });
  const changed = { ...model, characterIn: [input("replacement")] };
  const edit = assistantRenderInputs(chat, changed, false, fresh, read);
  assert.deepEqual(edit.modelInputs, { ...changed, imagePromptIn: [] });
  assert.deepEqual(assistantRenderInputs(chat, model, false, null, read), { chatInputs: chat, modelInputs: model });
});

test("revision source prefers selected results and otherwise requires one unique enabled original", () => {
  const node = assistant();
  const before = JSON.stringify(node);
  assert.equal(assistantRevisionSource(node, [image]).url, image.url);
  assert.equal(assistantRevisionSource(node, [image], [image]).url, image.url);
  assert.equal(assistantRevisionSource(node, [image, { ...image, url: "/uploads/other.png" }]), null);
  assert.equal(assistantRevisionSource(node, [video]), null);
  assert.equal(assistantRevisionSource(assistant({ assistantUseReferences: false }), [image]), null);
  assert.equal(assistantRevisionSource(assistant({ assistantUseReferences: false }), [image], [image]).url, image.url);
  assert.equal(assistantRevisionSource(assistant({ assistantImages: [selected] }), [image]), selected);
  assert.equal(JSON.stringify(node), before);
});

for (const source of ["assistant", "model", "disabled", "ambiguous", "no-target", "references-off"]) {
  test(`attached-image revision capability and actual pixels: ${source}`, async t => {
    const calls = mockChat(t, { ...response, imageAction: "revise" });
    const node = assistant({ assistantAutoRevise: source !== "disabled", assistantUseReferences: source !== "references-off" });
    const images = source === "model" ? [] : source === "ambiguous" ? [image, { ...image, url: "/uploads/other.png" }] : [image];
    const result = await runAssistantConversation({ node, canRevise: source !== "no-target",
      incoming: { imageIn: images.map(() => ({})) }, imageInputs: images, modelImageInputs: source === "model" ? [image] : [] });
    const request = JSON.parse(calls.at(-1).options.body);
    const enabled = ["assistant", "model"].includes(source);
    assert.equal(request.abilities.autoRevise, enabled);
    assert.equal(result.imageAction, enabled ? "revise" : "none");
    if (enabled) {
      assert.equal(request.imageInputs.length, 1);
      assert.equal(request.imageInputs[0].url, image.url);
      assert.match(request.imageInputs[0].label, /^Attached image to revise:/);
    }
    assert.equal(node.data.assistantImages, undefined);
  });
}

test("structured revision intent is bounded by explicit capabilities and supports old no-action replies", async () => {
  const reply = { ...response, imageAction: "revise" };
  assert.equal(parseAssistantResponse(reply).imageAction, "none");
  assert.equal(parseAssistantResponse(reply, { autoRevise: true }).imageAction, "revise");
  assert.equal(parseAssistantResponse(reply, { autoRevise: true, propose: false }).imageAction, "none");
  assert.equal(parseAssistantResponse({ ...reply, prompt: "" }, { autoRevise: true }).imageAction, "none");
  assert.throws(() => parseAssistantResponse({ ...reply, imageAction: "generate-anything" }), /invalid image action/);
  assert.equal(parseAssistantResponse(response).imageAction, undefined);
  const backend = await processAssistantConversation({ message: "Change the jacket to blue", abilities: { autoRevise: true } }, {
    runTextLlm: async () => llmResult({ text: JSON.stringify(reply) })
  });
  assert.equal(backend.imageAction, "revise");
});

for (const supported of [false, true]) test(`image sets health gate and structured job roundtrip: ${supported}`, async t => {
  const imageJobs = [{ label: "First", prompt: "Solo portrait of the left character" }, { label: "Second", prompt: "Solo portrait of the right character" }];
  const calls = mockChat(t, { ...response, prompt: "", imageAction: "create_set", imageJobs }, { assistantConversation: true, assistantImageSets: supported });
  const run = () => runAssistantConversation({ node: assistant(), canCreateSet: true });
  if (!supported) { await assert.rejects(run(), /Restart NewtNode.*image sets/); assert.equal(calls.length, 1); }
  else {
    const result = await run();
    assert.deepEqual(result.imageJobs, imageJobs); assert.equal(result.imageAction, "create_set");
    assert.equal(JSON.parse(calls.at(-1).options.body).abilities.imageSets, true);
  }
});

test("Image Model source pixels are visible to set planning independently of Assistant attachments", async t => {
  const calls = mockChat(t, response, { assistantConversation: true, assistantImageSets: true });
  await runAssistantConversation({ node: assistant({ assistantUseReferences: false }), canCreateSet: true,
    imageInputs: [image], modelImageInputs: [{ url: "/uploads/group.png", label: "Group photo" }] });
  const request = JSON.parse(calls.at(-1).options.body);
  assert.deepEqual(request.imageInputs, [{ type: "image", url: "/uploads/group.png", label: "Image Model reference: Group photo" }]);
});

test("accepted Advanced Edit is sent as selected pixels plus edit activity on the next chat", async t => {
  const calls = mockChat(t);
  const original = assistant({ assistantImages: [selected], assistantSelectedImageId: selected.id });
  const patch = assistantEditedImagePatch(original.data, { ...selected, editContext: { imageId: selected.id } },
    { type: "image", url: "/outputs/edited.png", editDescription: "Change the dress to blue", editMethod: "edit" }, { runId: "edit" });
  const node = { ...original, data: { ...original.data, ...patch, assistantMessage: "Does this edit work?" } };
  await runAssistantConversation({ node, canRevise: true });
  const sent = JSON.parse(calls.at(-1).options.body);
  assert.equal(sent.imageInputs.at(-1).url, "/outputs/edited.png");
  assert.match(sent.conversation.at(-1).content, /Advanced Edit.*dress to blue/);
  assert.equal(sent.abilities.autoRevise, true);
  const context = JSON.parse(buildAssistantPrompt(sent).split("\n\n").at(-1));
  assert.equal(context.conversation.at(-1).historicalImage.pixelsSupplied, true);
  assert.equal(node.data.assistantImages[0].url, selected.url);
  assert.equal(original.data.assistantImages.length, 1);
});

test("single generation intent needs an enabled ability and a complete prompt", async () => {
  const reply = { ...response, imageAction: "generate", imageJobs: [] };
  assert.equal(parseAssistantResponse(reply).imageAction, "none");
  assert.equal(parseAssistantResponse(reply, { generate: true }).imageAction, "generate");
  assert.equal(parseAssistantResponse(reply, { generate: true, propose: false }).imageAction, "none");
  assert.equal(parseAssistantResponse({ ...reply, prompt: "" }, { generate: true }).imageAction, "none");
  assert.throws(() => parseAssistantResponse({ ...reply, imageJobs: [{ label: "No", prompt: "Not a set" }] }, { generate: true }), /inconsistent/);
  const result = await processAssistantConversation({ message: "A portrait in soft window light", abilities: { generate: true } }, {
    runTextLlm: async () => llmResult({ text: JSON.stringify(reply) })
  });
  assert.equal(result.imageAction, "generate");
});

for (const supported of [undefined, false, "true", true]) test(`single generation capability gate: ${typeof supported} ${supported}`, async t => {
  const calls = mockChat(t, { ...response, imageAction: "generate", imageJobs: [] },
    { assistantConversation: true, assistantImageGeneration: supported });
  const run = () => runAssistantConversation({ node: assistant(), canGenerate: true });
  if (supported !== true) {
    await assert.rejects(run(), /Restart NewtNode/);
    assert.equal(calls.length, 1);
  } else {
    const result = await run();
    assert.equal(result.imageAction, "generate");
    assert.equal(JSON.parse(calls.at(-1).options.body).abilities.generate, true);
  }
});

test("long connected-result metadata never blocks reviewing its pixels or truncates saved history", async t => {
  const calls = mockChat(t);
  const item = { ...selected, label: "x".repeat(240), prompt: "p".repeat(16000) };
  const node = assistant({ assistantImages: [item], assistantSelectedImageId: item.id });
  const before = JSON.stringify(node);
  await runAssistantConversation({ node });
  const sent = JSON.parse(calls.at(-1).options.body);
  assert.equal(sent.imageInputs[0].url, item.url);
  assert.equal(sent.imageInputs[0].label.length, 240);
  const metadata = JSON.parse(sent.textInputs[0].text);
  assert.equal(metadata.generationPrompt, undefined);
  assert.match(metadata.generationPromptOmitted, /exceeds/);
  assert.equal(JSON.stringify(node), before);
});

test("Generate from chat can be disabled without disabling conversation", async t => {
  const calls = mockChat(t, { ...response, imageAction: "generate", imageJobs: [] });
  const result = await runAssistantConversation({ node: assistant({ assistantGenerateImages: false }), canGenerate: true });
  assert.equal(JSON.parse(calls.at(-1).options.body).abilities.generate, false);
  assert.equal(result.imageAction, "none");
});

test("chat workspace support is verified before submission and the client enforces advice-only replies", async t => {
  const routes = { assistantConversation: true };
  const calls = mockChat(t, { ...response, imageAction: "generate", imageJobs: [] }, routes);
  const run = () => runAssistantConversation({ node: assistant({ assistantMessage: "How do I use Explore?" }), canGenerate: true,
    workspace: { imageTarget: "selected", destinations: [], privateData: "not sent" } });
  await assert.rejects(run(), /Restart NewtNode to activate Chat Model workspace guidance/);
  assert.equal(calls.length, 1);
  routes.assistantWorkspace = true;
  const result = await run();
  const sent = JSON.parse(calls.at(-1).options.body);
  assert.equal(sent.workspace.privateData, undefined);
  assert.equal(sent.turnMode, "advice");
  assert.equal(sent.abilities.generate, false);
  assert.equal(result.prompt, "");
  assert.equal(result.imageAction, "none");
});

function mockChat(t, reply = response, routes = { assistantConversation: true }) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith("/api/health")) return Response.json({ routes });
    assert.ok(url.endsWith("/api/node/assistant-chat"), `Unexpected request: ${url}`);
    assert.equal(options.method, "POST");
    return typeof reply === "function" ? reply() : Response.json(reply);
  });
  return calls;
}

for (const supported of [undefined, false, "true", true]) test(`live look capability guard requires explicit support: ${typeof supported} ${supported}`, async t => {
  const calls = mockChat(t, response, { assistantConversation: true, assistantLiveLook: supported });
  const look = { style: "Painterly 3D", grade: "Cool shadows", gradeReferenceUrls: ["/uploads/clean-grade.png"] };
  const run = () => runAssistantConversation({ node: assistant({ assistantUseReferences: false }), imageInputs: [image], generationContext: { look } });
  if (supported === true) {
    await run();
    const sent = JSON.parse(calls.at(-1).options.body);
    assert.deepEqual(sent.generationContext.look, look);
    assert.deepEqual(sent.imageInputs, [], "The runner filters disabled references before sending context");
    assert.equal(calls.filter(call => call.options.method === "POST").length, 1);
  } else {
    await assert.rejects(run(), /Restart NewtNode.*live Assistant Style and Grade/);
    assert.equal(calls.filter(call => call.options.method === "POST").length, 0);
  }
});

const modelControls = {
  camera: "A wide shot on an 18mm lens",
  references: [
    { role: "moodboard", label: "Mood Board", url: "/uploads/current-board.png", instructions: "Texture and light only", tag: "" },
    { role: "character", label: "Alex Character Sheet", url: "/uploads/current-alex.png", instructions: "Current identity and wardrobe", tag: "@Alex" }
  ]
};
for (const supported of [undefined, false, "true"]) test(`controls require an upgraded backend: ${typeof supported} ${supported}`, async t => {
  const calls = mockChat(t, response, { assistantConversation: true, assistantLiveControls: supported });
  await assert.rejects(runAssistantConversation({ node: assistant(), generationContext: { controls: modelControls } }), /Restart NewtNode.*Camera, Mood Board and Character/);
  assert.equal(calls.filter(call => call.options.method === "POST").length, 0);
});

for (const review of [false, true]) test(`connected model references supply real pixels independently of own attachments, selected review=${review}`, async t => {
  const calls = mockChat(t, response, { assistantConversation: true, assistantLiveControls: true });
  await runAssistantConversation({ node: assistant({ assistantUseReferences: false, assistantReviewResult: review,
    assistantImages: [selected], assistantSelectedImageId: selected.id }), imageInputs: [image], videoInputs: [video],
    generationContext: { controls: modelControls } });
  const sent = JSON.parse(calls.at(-1).options.body);
  assert.deepEqual(sent.imageInputs.map(item => item.url), [...(review ? [selected.url] : []), ...modelControls.references.map(item => item.url)]);
  assert.deepEqual(sent.videoInputs, []);
  assert.deepEqual(sent.generationContext.controls, modelControls);
  const h = routeHarness();
  assert.equal((await h.post(sent)).status, 200);
  assert.equal(h.paid.length, 1);
  assert.deepEqual(h.paid[0].inputs, sent.imageInputs);
  assert.equal(h.history[0].settings.imageInputCount, sent.imageInputs.length);
});

test("model reference pixels share the six-image chat budget without truncation or a paid fallback", async t => {
  const calls = mockChat(t, response, { assistantConversation: true, assistantLiveControls: true });
  const node = assistant({ assistantImages: [selected], assistantSelectedImageId: selected.id });
  const run = count => runAssistantConversation({ node, incoming: { imageIn: Array(count).fill({ source: { type: "image" } }) },
    imageInputs: Array.from({ length: count }, (_, index) => ({ ...image, url: `/uploads/ref-${index}.png` })), generationContext: { controls: modelControls } });
  await assert.rejects(run(4), /six|up to 6/);
  assert.equal(calls.length, 0, "Over-limit requests stop locally, including before health lookup");
  await run(3);
  assert.equal(JSON.parse(calls.at(-1).options.body).imageInputs.length, 6);
  assert.equal(calls.filter(call => call.options.method === "POST").length, 1);
});

for (const action of ["assistant-describe", "assistant-improve-prompt"]) test(`${action} uses one existing chat request with image actions disabled`, async t => {
  const calls = mockChat(t);
  const node = assistant({ resultText: "", assistantMessage: "Make the coat blue", assistantImages: [selected], assistantReviewResult: false, assistantProposePrompt: false });
  const incoming = { imageIn: [{}], textIn: [connection({ type: "plainText", data: { text: "A tree by a lake" } })] };
  const prepared = prepareAssistantQuickAction(node, action, incoming);
  await runAssistantConversation({ node: prepared.node, quickAction: prepared.action, incoming: prepared.incoming, imageInputs: [image], canRevise: true });
  const sent = JSON.parse(calls.at(-1).options.body);
  assert.equal(sent.quickAction, action);
  assert.equal(sent.abilities.autoRevise, false);
  assert.equal(sent.abilities.propose, true);
  assert.equal(calls.filter(call => call.options.method === "POST").length, 1);
  assert.equal(sent.message, prepared.node.data.assistantMessage);
  assert.deepEqual(sent.imageInputs.map(item => item.url), [image.url]);
  if (action === "assistant-describe") assert.deepEqual(sent.textInputs, []);
  else assert.equal(sent.textInputs[0].text, "A tree by a lake");
  assert.ok(!sent.message.includes("Make the coat blue"));
  assert.equal(node.data.assistantProposePrompt, false);
});

for (const local of [true, false]) test(`Improve Prompt sends Context with the ${local ? "local Prompt" : "connected Text"} source`, async t => {
  const calls = mockChat(t);
  const source = "A cafe full of people, with a sign reading OPEN.";
  const node = assistant({ resultText: local ? source : "", text: "Leave out all the people.",
    assistantBrief: "Preserve the lettering and warm light." });
  const incoming = { textIn: [connection({ type: "plainText", data: { text: local ? "Other idea" : source } })] };
  const prepared = prepareAssistantQuickAction(node, "assistant-improve-prompt", incoming);
  await runAssistantConversation({ node: prepared.node, quickAction: prepared.action, incoming: prepared.incoming });
  const sent = JSON.parse(calls.at(-1).options.body);
  assert.equal(sent.originalBrief, node.data.text);
  assert.equal(sent.brief, node.data.assistantBrief);
  assert.equal(sent.currentPrompt, local ? source : "");
  assert.deepEqual(sent.textInputs.map(item => item.text), local ? [] : [source]);
  assert.match(sent.message, /Context take priority/);
  assert.ok(!sent.message.includes(sent.originalBrief));
  assert.equal(sent.abilities.generate || sent.abilities.autoRevise || sent.abilities.imageSets, false);
});

test("Revisions send both Context briefs separately from the overriding note and current prompt", async t => {
  const calls = mockChat(t);
  const node = assistant({ resultText: "A quiet cafe with a sign reading OPEN.", text: "Exclude people and cars. Keep warm lighting.",
    assistantBrief: "Keep the sign lettering exact.", assistantRevisionNote: "Bring back one person by the window." });
  const prepared = prepareAssistantQuickAction(node, "assistant-revise-prompt");
  await runAssistantConversation({ node: prepared.node, quickAction: prepared.action, incoming: prepared.incoming });
  const sent = JSON.parse(calls.at(-1).options.body);
  assert.equal(sent.quickAction, "assistant-improve-prompt");
  assert.equal(sent.originalBrief, node.data.text);
  assert.equal(sent.brief, node.data.assistantBrief);
  assert.equal(sent.currentPrompt, node.data.resultText);
  assert.ok(sent.message.endsWith("Revision note:\n" + node.data.assistantRevisionNote));
  assert.ok(!sent.message.includes(sent.originalBrief) && !sent.message.includes(sent.brief));
  assert.equal(sent.abilities.generate || sent.abilities.autoRevise || sent.abilities.imageSets, false);
});

for (const useReferences of [false, true]) test(`Improve Prompt sends full output as the source with references=${useReferences}`, async t => {
  const calls = mockChat(t);
  const node = assistant({ resultText: "x".repeat(assistantLimits.prompt), assistantUseReferences: useReferences,
    assistantImages: [selected], assistantMessage: "Unsent draft", assistantAutoRevise: true });
  const incoming = { textIn: [connection({ type: "plainText", data: { text: "" } })], imageIn: [{}], videoIn: [{}] };
  const before = structuredClone(node);
  const prepared = prepareAssistantQuickAction(node, "assistant-improve-prompt", incoming);
  await runAssistantConversation({ node: prepared.node, quickAction: prepared.action, incoming: prepared.incoming,
    imageInputs: useReferences ? [image] : [], videoInputs: useReferences ? [video] : [], canRevise: true });
  const sent = JSON.parse(calls.at(-1).options.body);
  assert.equal(sent.currentPrompt, node.data.resultText);
  assert.deepEqual(sent.textInputs, [], "Empty connected Text cannot block the local output source");
  assert.deepEqual(sent.imageInputs.map(item => item.url), useReferences ? [image.url] : []);
  assert.deepEqual(sent.videoInputs, useReferences ? [video] : []);
  assert.equal(sent.abilities.autoRevise, false);
  assert.match(sent.message, /Prompt output \(currentPrompt\) as the authoritative source/);
  assert.equal(calls.filter(call => call.options.method === "POST").length, 1);
  assert.deepEqual(node, before);
});

test("Assistant selects only directly connected image models and requires an explicit choice for multiple targets", () => {
  const models = ["one", "two"].map(id => ({ id, type: "imageModel", data: {} }));
  const nodes = [...models, { id: "video", type: "videoModel" }, { id: "indirect", type: "imageModel" }];
  const targets = assistantImageTargets("assistant", nodes, [wire("assistant", "one"), wire("assistant", "two"), wire("assistant", "video"), wire("one", "indirect"), wire("assistant", "indirect", "imagePromptIn")]);
  assert.deepEqual(targets, models);
  assert.equal(assistantTarget(assistant(), targets), null);
  assert.equal(assistantTarget(assistant(), targets.slice(0, 1)), models[0]);
  assert.equal(assistantTarget(assistant({ assistantTargetId: "two" }), targets), models[1]);
  assert.equal(assistantTarget(assistant({ assistantTargetId: "removed" }), targets.slice(0, 1)), null);
  assert.equal(assistantTarget(assistant(), []), null);
});

test("Text context uses authored plain Text and only approved Assistant output", () => {
  const inputs = assistantTextInputs([
    connection({ type: "plainText", data: { title: "Brief", text: "Authored brief", resultText: "Stale value" } }),
    connection(assistant({ title: "Direction", assistantProposal: "Unapproved proposal" })),
    connection(assistant({ resultText: "", assistantProposal: "Not approved" }))
  ]);
  assert.deepEqual(inputs, [{ label: "Brief", text: "Authored brief" }, { label: "Direction", text: "Approved prompt" }, { label: "Campaign assistant", text: "" }]);
});

test("runner health-checks assistantConversation, forwards context/ownership and never mutates saved work", async t => {
  const calls = mockChat(t);
  const node = assistant({ assistantImages: [selected], assistantSelectedImageId: selected.id });
  const before = structuredClone(node);
  const result = await runAssistantConversation({ node, incoming: { imageIn: [{}], videoIn: [{}], textIn: [connection({ type: "plainText", data: { title: "Brief", text: "Connected text" } })] },
    imageInputs: [image], videoInputs: [video], generationContext: { target: "image", models: ["Nano Banana Pro"] },
    workflowContext: { projectId: "project", projectName: "Campaign", workflowPackagePath: "/package" } });
  assert.deepEqual(result, response);
  assert.equal(calls.length, 2);
  assert.ok(calls[0].url.endsWith("/api/health"));
  const sent = JSON.parse(calls[1].options.body);
  assert.equal(sent.nodeId, node.id);
  assert.equal(sent.nodeTitle, node.data.title);
  assert.equal(sent.projectId, "project");
  assert.equal(sent.workflowPackagePath, "/package");
  assert.equal(sent.originalBrief, node.data.text);
  assert.equal(sent.currentPrompt, node.data.resultText);
  assert.deepEqual(sent.conversation, node.data.assistantConversation);
  assert.equal(sent.brief, node.data.assistantBrief);
  assert.deepEqual(sent.imageInputs.map(item => item.url), [image.url, selected.url]);
  assert.match(sent.imageInputs[0].label, /Original reference/);
  assert.match(sent.imageInputs[1].label, /Generated result for review/);
  assert.deepEqual(sent.videoInputs, [video]);
  assert.deepEqual(sent.textInputs[0], { label: "Brief", text: "Connected text" });
  assert.equal(JSON.parse(sent.textInputs[1].text).generationPrompt, selected.prompt);
  assert.deepEqual(node, before);
});

for (const capability of [undefined, false, "true"]) test(`missing/non-boolean Assistant capability (${capability}) blocks POST`, async t => {
  const calls = mockChat(t, response, { assistantConversation: capability, smartTextImageRevisions: true });
  await assert.rejects(runAssistantConversation({ node: assistant() }), /Restart NewtNode.*No message or generation/);
  assert.equal(calls.length, 1);
});

for (const failure of ["connection", "html", "http", "empty"]) test(`Assistant ${failure} response never replays paid POST or replaces saved state`, async t => {
  const calls = mockChat(t, () => {
    if (failure === "connection") throw new Error("Connection reset");
    if (failure === "html") return new Response("<html>Proxy interrupted</html>", { headers: { "content-type": "text/html" } });
    if (failure === "http") return Response.json({ error: "Provider timeout" }, { status: 524 });
    return Response.json({ ...response, reply: " " });
  });
  const node = assistant(), before = structuredClone(node);
  await assert.rejects(runAssistantConversation({ node }), failure === "http" ? /Provider timeout/ : failure === "empty" ? /empty response/ : /did not resubmit/);
  assert.equal(calls.filter(call => call.options.method === "POST").length, 1);
  assert.deepEqual(node, before);
});

for (const references of [false, true]) for (const review of [false, true]) test(`reference switches are independent: references=${references}, selected review=${review}`, async t => {
  const calls = mockChat(t);
  const node = assistant({ assistantUseReferences: references, assistantReviewResult: review, assistantProposePrompt: false, assistantImages: [selected] });
  await runAssistantConversation({ node, incoming: { imageIn: [{}], videoIn: [{}], textIn: [connection({ type: "plainText", data: { text: "Connected context" } })] }, imageInputs: [image], videoInputs: [video] });
  const sent = JSON.parse(calls.at(-1).options.body);
  assert.deepEqual(sent.imageInputs.map(item => item.url), [...(references ? [image.url] : []), ...(review ? [selected.url] : [])]);
  assert.deepEqual(sent.videoInputs, references ? [video] : []);
  assert.equal(sent.textInputs.length, Number(references) + Number(review));
  assert.equal(sent.abilities.review, review);
  assert.equal(sent.abilities.propose, false);
  assert.deepEqual(assistantReferenceItems(node, [image]).map(item => item.url), sent.imageInputs.map(item => item.url));
});

test("runner rejects missing/empty and oversized context locally, but disabled references need not be ready", async t => {
  const calls = mockChat(t);
  for (const args of [
    { incoming: { imageIn: [{}] } }, { incoming: { videoIn: [{}] } },
    { incoming: { textIn: [connection(assistant({ resultText: "", assistantProposal: "Unapproved" }))] } },
    { incoming: { videoIn: Array(4).fill({}) }, videoInputs: Array(4).fill(video) },
    { incoming: { imageIn: Array(assistantLimits.images + 1).fill({}) }, imageInputs: Array(assistantLimits.images + 1).fill(image) }
  ]) await assert.rejects(runAssistantConversation({ node: assistant(), ...args }), /not ready|empty|up to/);
  assert.equal(calls.length, 0);
  await runAssistantConversation({ node: assistant({ assistantUseReferences: false }), incoming: { imageIn: [{}], videoIn: [{}], textIn: [connection({ type: "plainText", data: {} })] } });
  assert.equal(calls.length, 2);
});

test("runner enforces the API six-image budget including the selected generated result before POST", async t => {
  const calls = mockChat(t);
  const node = assistant({ assistantImages: [selected] });
  await runAssistantConversation({ node, incoming: { imageIn: Array(5).fill({}) }, imageInputs: Array(5).fill(image) });
  assert.equal(JSON.parse(calls.at(-1).options.body).imageInputs.length, 6);
  calls.length = 0;
  await assert.rejects(runAssistantConversation({ node, incoming: { imageIn: Array(6).fill({}) }, imageInputs: Array(6).fill(image) }), /six|6|too many|limit/i);
  assert.equal(calls.length, 0, "An API-invalid reference set must fail before any request");
});

test("conversation request windows history without editing saved turns and distinguishes historical images from current pixels", () => {
  const conversation = Array.from({ length: 30 }, (_, index) => ({ role: index % 2 ? "assistant" : "user", content: `Turn ${index}` }));
  conversation.push({ role: "assistant", content: "Previously generated", imageUrl: selected.url, imageLabel: selected.label });
  const original = structuredClone(conversation);
  const request = { message: "Discuss options", conversation, imageInputs: [image] };
  const normalized = normalizeAssistantRequest(request);
  assert.equal(normalized.conversation.length, assistantLimits.conversationTurns);
  assert.deepEqual(conversation, original);
  const context = JSON.parse(buildAssistantPrompt(request).split("\n\n").at(-1));
  assert.equal(context.conversation.at(-1).historicalImage.pixelsSupplied, false);
  assert.equal(context.conversation.at(-1).historicalImage.attachment, 0);
  const withPixels = JSON.parse(buildAssistantPrompt({ ...request, imageInputs: [selected] }).split("\n\n").at(-1));
  assert.equal(withPixels.conversation.at(-1).historicalImage.pixelsSupplied, true);
  assert.equal(withPixels.conversation.at(-1).historicalImage.attachment, 1);
});

test("strict structured replies and completion preserve approved output and newer drafts", () => {
  for (const bad of ["not JSON", {}, { ...response, actions: [] }, { ...response, reply: " " }, { ...response, prompt: {} }]) assert.throws(() => parseAssistantResponse(bad), /Existing conversation and prompt/);
  assert.equal(parseAssistantResponse(response, { propose: false }).prompt, "");
  const submitted = assistant(), live = assistant({ assistantMessage: "New message", assistantBrief: "New decisions", assistantProposal: "Existing proposal", assistantProposePrompt: false });
  const before = structuredClone(live);
  const patch = assistantCompletionPatch(submitted, live, response);
  assert.equal(patch.resultText, undefined);
  assert.equal(patch.text, undefined);
  assert.equal(patch.assistantMessage, undefined);
  assert.equal(patch.assistantBrief, undefined);
  assert.equal(patch.assistantProposal, undefined);
  assert.deepEqual(patch.assistantConversation.slice(0, -2), live.data.assistantConversation);
  assert.equal(patch.assistantConversation.at(-2).content, submitted.data.assistantMessage);
  assert.equal(patch.assistantConversation.at(-1).prompt, undefined);
  assert.deepEqual(live, before);
});

test("backend uses one Astra 6.3 request, not an extra description/rewrite or image generation", async () => {
  for (const media of [false, true]) {
    const calls = [];
    const run = async request => { calls.push(request); return llmResult(); };
    const result = await processAssistantConversation({ message: "Discuss options", imageInputs: media ? [image] : [] }, {
      runTextLlm: media ? () => assert.fail("No extra text request") : run,
      runMediaDescriptionLlm: media ? run : () => assert.fail("No vision request")
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].falModel, "openai/gpt-6.3-astra");
    assert.equal(calls[0].openAiModel, "gpt-6.3-astra");
    assert.equal(calls[0].route, "assistant-chat", "Use the structured single-submission provider adapter");
    assert.equal(calls[0].responseMimeType, "application/json");
    if (media) assert.deepEqual(calls[0].inputs, [image]);
    assert.equal(result.reply, response.reply);
    assert.equal(result.prompt, response.prompt);
    assert.equal(result.text, undefined, "Chat must not masquerade as approved text output");
  }
});

// Reuse the server's real normalizer without importing its listening server.
const server = readFileSync(new URL("../server/index.js", import.meta.url), "utf8");
function serverFunction(name) {
  const start = server.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return server.slice(start, server.indexOf("\n}", start) + 2);
}
const normalizedMediaInputs = new Function("workflowAssetsPrefix", `${["isLocalAssetUrl", "normalizeSkillDirectorReferenceTag", "normalizedMediaInputs"].map(serverFunction).join("\n")};return normalizedMediaInputs;`)("/workflow-assets");
function routeHarness(result = llmResult()) {
  let handler;
  const paid = [], history = [], samples = [];
  const run = async request => { paid.push(request); if (result instanceof Error) throw result; return result; };
  registerAssistantRoutes({ post(path, fn) { assert.equal(path, "/api/node/assistant-chat"); handler = fn; } }, {
    normalizedMediaInputs, runTextLlm: run, runMediaDescriptionLlm: run,
    sampleVideos: async inputs => { samples.push(inputs); return { frames: [{ type: "image", asset: { buffer: Buffer.from("mock-jpeg"), mimeType: "image/jpeg" } }], videos: [{ url: inputs[0].url, duration: 3, sampleTimes: [1], frameCount: 1 }] }; },
    estimateTextProcessingCost: ({ usage }) => ({ amountUsd: usage?.cost ?? null }), appendHistory: async record => { history.push(record); },
    projectFromBody: body => ({ id: body.projectId }), nodeFromBody: body => ({ id: body.nodeId, title: body.nodeTitle })
  });
  return { paid, history, samples, async post(body) {
    let status = 200, data;
    await handler({ body }, { status(value) { status = value; return this; }, json(value) { data = value; return this; } });
    return { status, data };
  } };
}

test("registered API rejects malformed/local-asset/over-budget inputs before any paid adapter", async () => {
  const h = routeHarness();
  for (const patch of [{ message: " " }, { action: "generate-image" }, { imageInputs: {} }, { imageInputs: [{ url: "https://example.com/private.png" }] },
    { imageInputs: [{ url: "/uploads/../secret.png" }] }, { imageInputs: [{ unavailable: true }] }, { imageInputs: Array(7).fill(image) },
    { videoInputs: Array(4).fill(video) }, { textInputs: [{ text: "" }] }, { abilities: { propose: "true" } }]) {
    const result = await h.post({ message: "Discuss options", ...patch });
    assert.equal(result.status, 400, JSON.stringify(patch));
    assert.ok(result.data.error);
  }
  assert.equal(h.paid.length, 0);
  assert.equal(h.history.length, 0);
  assert.equal(h.samples.length, 0);
});

test("registered API accepts six images, records one scoped charge and returns a proposal separately", async () => {
  const h = routeHarness();
  const result = await h.post({ message: "Discuss options", imageInputs: Array(6).fill(image), textInputs: [{ label: "Brief", text: "Keep lettering exact" }], projectId: "project", nodeId: "assistant", nodeTitle: "Campaign" });
  assert.equal(result.status, 200);
  assert.equal(h.paid.length, 1);
  assert.equal(h.paid[0].inputs.length, 6);
  assert.match(h.paid[0].prompt, /Keep lettering exact/);
  assert.equal(result.data.reply, response.reply);
  assert.equal(result.data.prompt, response.prompt);
  assert.equal(result.data.resultText, undefined);
  assert.equal(h.history.length, 1);
  assert.equal(h.history[0].mode, "Assistant conversation");
  assert.deepEqual(h.history[0].project, { id: "project" });
  assert.deepEqual(h.history[0].node, { id: "assistant", title: "Campaign" });
  assert.equal(h.history[0].cost.amountUsd, 0.02);
  assert.equal(h.history[0].settings.proposedPrompt, response.prompt);
});

test("API samples video once and labels sparse frames in the same vision request", async () => {
  const h = routeHarness();
  const result = await h.post({ message: "Discuss the staging", videoInputs: [video], imageInputs: [image] });
  assert.equal(result.status, 200);
  assert.equal(h.samples.length, 1);
  assert.equal(h.paid.length, 1);
  assert.equal(h.paid[0].inputs.length, 2);
  assert.match(h.paid[0].inputs[1].label, /1\.000s of 3\.000s/);
  assert.match(h.paid[0].prompt, /Audio has not been reviewed/);
  assert.equal(h.history[0].settings.videoReview[0].frameCount, 1);
});

test("API applies disabled abilities before LLM and records billed malformed output without paid repair", async () => {
  const disabled = routeHarness();
  const result = await disabled.post({ message: "Just discuss", imageInputs: [image], videoInputs: [video], abilities: { references: false, review: false, propose: false } });
  assert.equal(result.status, 200);
  assert.equal(result.data.prompt, "");
  assert.equal(disabled.paid[0].inputs, undefined);
  assert.equal(disabled.samples.length, 0);
  const malformed = routeHarness(llmResult({ text: "not valid JSON" }));
  const failed = await malformed.post({ message: "Discuss options", projectId: "project", nodeId: "assistant" });
  assert.equal(failed.status, 502);
  assert.match(failed.data.error, /Existing conversation and prompt/);
  assert.equal(malformed.paid.length, 1);
  assert.equal(malformed.history.length, 1);
  assert.equal(malformed.history[0].cost.amountUsd, 0.02);
  assert.deepEqual(malformed.history[0].project, { id: "project" });
  const uncertain = routeHarness(new Error("Provider connection interrupted"));
  assert.equal((await uncertain.post({ message: "Discuss options" })).status, 500);
  assert.equal(uncertain.paid.length, 1);
});
