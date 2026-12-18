import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { myNewtRunInputDigest } from "../src/myNewt/runReuse.js";
import { resetCopiedNodeRuntime, remapImportedGraph } from "../src/workflowState.js";
import { copyCanvasGraph } from "../src/projectCanvases.js";
import { nodeApi } from "../src/api/newtApi.js";
import { runImageModelGeneration } from "../src/nodeRunners/mediaModels.js";
import { runAssistantConversation } from "../src/nodeRunners/assistant.js";
import { processAssistantConversation } from "../server/assistant-conversation.js";
import { hasBatchInputs } from "../src/batchNode.js";

const source = readFileSync(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
const helpers = ["assistantWorkspace", "assistantRevisionSource", "normalizeEditorGraph", "buildIncomingByNode", "connectedAssetItems", "outputPortIdsForNode", "inputPortIdsForNode", "isVideoModelUnsupportedInput", "getPortCompatibilityError", "isReframeNode", "isCoverageNode", "isModel3DNode", "utilityOutputType", "connectedOutputItem",
  "getNodeConfig", "createDefaultNodeData", "nodeTypeLabel", "connectedText", "AssistantNodeBody", "assistantCompletionPatch", "isAssistantQuickAction", "prepareAssistantQuickAction", "assistantQuickActionCompletionPatch", "smartTextGenerationContext", "assistantImageTargets", "assistantTarget", "assistantSelectedImage", "assistantImageCompletionPatch", "assistantCanAutoRevise", "assistantEditedImagePatch", "syncConnectedPreviewNodes",
  "assistantLookContext", "assistantModelContext", "assistantRevisionPrompt", "assistantLinkedImages", "assistantLinkedImagePatch", "assistantCanGenerate", "assistantCanCreateSet", "assistantGenerationSignature", "runAssistantImageSet", "isSam3ImageModel", "imageModelRunIssue", "imageReferenceConnectionsForModel", "assertCharacterOutputReferences", "connectedOutputUrl", "uniqueAssetItems", "connectedImagePromptItems", "buildEffectiveImagePrompt", "imageInstructionSourcesForModel", "nodeBatchCount", "settleSequential", "nodeRunIndexes", "fulfilledRunValues", "rejectedRunResults", "ensureRunSuccesses", "batchRunError", "appendedNodeResultState", "existingResultItemsForNode", "resultTextFromItems"];
helpers.push("assistantModelCommand", "assistantRenderInputs", "imageModelSelectionPatch", "isAutoImageAspectRatio", "imageModelAutoAspectInputUrls");
helpers.push("assistantControlScope", "validatedSettingChanges", "planAssistantSettings", "syncDirectorWardrobes", "hasCameraPreset", "styleOutputEnabled");
helpers.push("assistantControlAdditions", "estimatedNodeRect", "isPaletteGrade", "normalizeStyleGradePresetName", "gradePromptPiece", "libraryLookPrompt");
helpers.push("assistantRequestsImageModel", "assistantNewModelChoice", "assistantPendingModel", "sameAssistantContext");
const previewSyncSource = source.slice(source.indexOf("  function syncConnectedPreviewNodes("), source.indexOf("  function captureEditorStill("));
const compiled = buildSync({ stdin: { contents: `${source}\n${previewSyncSource}\nexport { ${helpers.join(", ")} };`, resolveDir: fileURLToPath(new URL("../src", import.meta.url)), loader: "jsx" },
  bundle: true, write: false, platform: "node", format: "cjs", packages: "external", jsx: "automatic", define: { "import.meta.env": "{}" }, external: ["/newt-mark.png"], loader: { ".css": "empty" } });
const module = { exports: {} };
new Function("require", "module", "exports", compiled.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { default: _NodeEditor, ...editor } = module.exports;

test("muting one scene or the whole image node filters published references without changing saved wires or pins", () => {
  const source = { id: "img", type: "image", data: { resultUrl: "/uploads/a.png", pinnedOutput: { type: "image", url: "/uploads/b.png" } } };
  const model = { id: "imgmodel", type: "imageModel", data: { model: "Nano Banana 3" } };
  const director = { id: "dir", type: "skillDirector", data: {} };
  const edges = [ [model, "imagePromptIn"], [director, "imageIn"] ].map(([target, port]) => ({
    from: { nodeId: source.id, port: "imageOut" }, to: { nodeId: target.id, port }
  }));
  const graph = () => editor.buildIncomingByNode([source, model, director], edges);
  const images = () => editor.connectedImagePromptItems(editor.imageReferenceConnectionsForModel(model.data.model, graph().imgmodel), graph()).map(item => item.url);
  assert.deepEqual(images(), ["/uploads/b.png"]);
  director.data.skillDirectorDisabledInputs = [{ nodeId: source.id, port: "imageOut", input: "imageIn" }];
  assert.equal(graph().dir.imageIn, undefined);
  assert.deepEqual(images(), ["/uploads/b.png"]);
  source.data.nodeDisabled = true;
  director.data.skillDirectorDisabledInputs = [];
  assert.deepEqual(images(), []);
  assert.equal(graph().dir.imageIn, undefined);
  assert.equal(graph().dir.mutedInputs.length, 1);
  source.data.nodeDisabled = false;
  assert.equal(graph().dir.imageIn[0].source.data.resultUrl, "/uploads/b.png");
  assert.deepEqual(images(), ["/uploads/b.png"]);
  assert.equal(source.data.resultUrl, "/uploads/a.png");
  assert.equal(edges.length, 2);
});
const validatorSource = source.slice(source.indexOf("  function getConnectionError("), source.indexOf("  function getPortPoint("));
const validate = new Function(...Object.keys(editor), `${validatorSource};return getConnectionError;`)(...Object.values(editor));
const smart = { id: "smart", type: "text", data: { text: "Describe the staging", resultText: "Saved good output" } };
const edge = (node, port = "videoIn") => ({ id: "reference", from: { nodeId: node.id, port: node.type === "utility" ? "utilityOut" : node.type === "image" ? "imageOut" : "videoOut" }, to: { nodeId: smart.id, port } });

test("canvas accepts uploaded/generated/Utility videos and exported Editor sequences", () => {
  for (const type of ["video", "videoModel", "utility", "editor"]) {
    const clip = { id: "clip", type, data: { resultUrl: "/outputs/clip.mp4", utilityMode: "video", utilityVideoModel: "RIFE Video", editorTimeline: {}, editorExportTimeline: {} } };
    const wire = edge(clip);
    assert.equal(validate(wire.from, wire.to, [clip, smart]), "", type);
    const items = editor.connectedAssetItems([{ source: clip, edge: wire }]);
    assert.equal(items.length, 1); assert.equal(items[0].type, "video"); assert.equal(items[0].url, clip.data.resultUrl);
    if (type === "editor") {
      delete clip.data.editorExportTimeline;
      assert.match(validate(wire.from, wire.to, [clip, smart]), /Export/);
      assert.deepEqual(editor.connectedAssetItems([{ source: clip, edge: wire }]), []);
    }
  }
});

test("Assistant media sockets reject mismatched types and cross-canvas connections", () => {
  const image = { id: "image", type: "image", data: { resultUrl: "/uploads/image.png" } };
  const wire = edge(image);
  assert.notEqual(validate(wire.from, wire.to, [image, smart]), "");
  wire.to.port = "imageIn";
  assert.equal(validate(wire.from, wire.to, [image, smart]), "");
  assert.match(validate(wire.from, wire.to, [{ ...image, canvasId: "one" }, { ...smart, canvasId: "two" }]), /between canvases/);
});

const wire = (from, to, input, output = "promptOut") => ({ id: `${from}-${to}-${input}`, from: { nodeId: from, port: output }, to: { nodeId: to, port: input } });
const roundtrip = value => JSON.parse(JSON.stringify(value));
const assistantNode = (data = {}) => ({ id: "smart", type: "text", canvasId: "canvas", x: 10, y: 20, data: {
  title: "Assistant", text: "Authored original", resultText: "Approved prompt", assistantMessage: "Make it blue",
  assistantBrief: "Working decisions", assistantProposal: "Unapproved proposal",
  assistantConversation: [{ role: "user", content: "Original request" }, { role: "assistant", content: "Saved reply", imageUrl: "/workflow-assets/project/outputs/version.png", imageLabel: "Version 1" }],
  assistantImages: [{ id: "version-1", type: "image", url: "/workflow-assets/project/outputs/version.png", prompt: "Saved generation prompt", model: "Nano Banana Pro", label: "Version 1" }],
  assistantSelectedImageId: "version-1", ...data
} });

test("real graph config restores Text context while retiring Style and exposing only approved text", () => {
  const brief = { id: "brief", type: "plainText", data: { text: "Connected brief", resultText: "Stale text" } };
  const upstream = { id: "upstream", type: "text", data: { text: "Private original", resultText: "Approved upstream", assistantProposal: "Draft upstream" } };
  const style = { id: "style", type: "style", data: {} };
  const target = assistantNode();
  const wires = [wire(brief.id, target.id, "textIn"), wire(upstream.id, target.id, "textIn")];
  for (const connection of wires) assert.equal(validate(connection.from, connection.to, [brief, upstream, target]), "");
  assert.deepEqual(editor.inputPortIdsForNode(target), ["textIn", "imageIn", "videoIn"]);
  assert.deepEqual(editor.outputPortIdsForNode(target), ["promptOut"]);
  const retired = wire(style.id, target.id, "styleIn", "styleOut");
  assert.notEqual(validate(retired.from, retired.to, [style, target]), "");
  const graph = editor.normalizeEditorGraph(...roundtrip([[brief, upstream, style, target], [...wires, retired], []]));
  assert.deepEqual(graph.edges.map(item => item.to.port), ["textIn", "textIn"]);
  assert.equal(graph.nodes.find(item => item.id === target.id).data.text, target.data.text);
  assert.equal(editor.connectedText(editor.buildIncomingByNode(graph.nodes, graph.edges).smart.textIn), "Connected brief\nApproved upstream");
  assert.equal(editor.connectedText([{ source: target }]), "Approved prompt");
  assert.equal(editor.connectedText([{ source: assistantNode({ resultText: "" }) }]), "");
});

test("Chat Model defaults and legacy numbered/copy names migrate without renaming custom nodes", () => {
  assert.equal(editor.nodeTypeLabel("text"), "Chat Model");
  assert.equal(editor.nodeTypeLabel("plainText"), "Text");
  for (const count of [1, 2]) {
    const defaults = editor.createDefaultNodeData("text", editor.nodeTypeLabel("text"), count);
    assert.equal(defaults.title, "Chat Model");
    assert.deepEqual(defaults.assistantConversation, []);
    assert.deepEqual(defaults.assistantImages, []);
  }
  for (const [title, expected] of [[undefined, "Chat Model"], ["", "Chat Model"], ["Text Model", "Chat Model"], ["Smart Text 2 Copy", "Chat Model 2 Copy"], ["Text 3 Copy Copy", "Chat Model 3 Copy Copy"], ["Assistant", "Chat Model"], ["Assistant Copy", "Chat Model Copy"], ["Assistant 4 Copy Copy", "Chat Model 4 Copy Copy"], ["Chat Model", "Chat Model"], ["Chat Model 2 Copy", "Chat Model 2 Copy"], ["Campaign writer", "Campaign writer"], ["Smart Text for launch", "Smart Text for launch"], ["Assistant for launch", "Assistant for launch"]]) {
    const restored = editor.normalizeEditorGraph([assistantNode({ title })]).nodes[0];
    assert.equal(restored.type, "text");
    assert.equal(restored.data.title, expected);
    assert.equal(restored.data.resultText, "Approved prompt");
    assert.equal(editor.normalizeEditorGraph([restored]).nodes[0].data.title, expected);
  }
});

test("serialization/reopen preserves conversation and image URLs while clearing stale Assistant jobs", () => {
  const original = assistantNode({ status: "running", assistantRequestId: "stale-request", assistantBusy: true });
  const restored = editor.normalizeEditorGraph(...roundtrip([[original], [], []])).nodes[0];
  assert.equal(restored.data.assistantRequestId, "");
  assert.equal(restored.data.assistantBusy, false);
  assert.notEqual(restored.data.status, "running");
  for (const field of ["text", "resultText", "assistantMessage", "assistantBrief", "assistantProposal", "assistantConversation", "assistantImages", "assistantSelectedImageId"]) assert.deepEqual(restored.data[field], original.data[field], field);
  assert.match(restored.data.error, /interrupted.*History/i);
  assert.equal(original.data.assistantRequestId, "stale-request");
});

test("copy/import clear live request identity without discarding saved Assistant work", () => {
  const original = assistantNode({ title: "Campaign writer Copy", status: "running", assistantRequestId: "in-flight", assistantBusy: true });
  const graph = { nodes: [original], edges: [], groups: [] };
  const copies = [
    { ...original, data: resetCopiedNodeRuntime(original.data) },
    remapImportedGraph(graph, {}, 123).nodes[0],
    copyCanvasGraph(graph, "canvas", "copy").nodes[0]
  ];
  for (const copy of copies) {
    assert.equal(copy.data.assistantRequestId, "");
    assert.equal(copy.data.assistantBusy, false);
    assert.notEqual(copy.data.status, "running");
    assert.equal(copy.data.title, original.data.title);
    assert.deepEqual(copy.data.assistantImages, original.data.assistantImages);
    assert.deepEqual(copy.data.assistantConversation, original.data.assistantConversation);
    assert.equal(copy.data.resultText, original.data.resultText);
  }
  assert.notEqual(copies[1].id, original.id);
  assert.notEqual(copies[2].id, original.id);
  assert.equal(original.data.status, "running");
});

test("import/canvas copy remap the selected model and Text wires to the copied graph", () => {
  const original = assistantNode({ assistantTargetId: "model" });
  const model = { id: "model", type: "imageModel", canvasId: "canvas", x: 100, y: 20, data: { model: "Nano Banana Pro" } };
  const brief = { id: "brief", type: "plainText", canvasId: "canvas", x: 0, y: 0, data: { text: "Connected authored context" } };
  const graph = { nodes: [brief, original, model], edges: [wire("brief", "smart", "textIn"), wire("smart", "model", "promptIn")], groups: [] };
  for (const copy of [remapImportedGraph(roundtrip(graph)), copyCanvasGraph(roundtrip(graph), "canvas", "copy")]) {
    const assistant = copy.nodes.find(node => node.type === "text"), target = copy.nodes.find(node => node.type === "imageModel");
    assert.equal(assistant.data.assistantTargetId, target.id);
    assert.notEqual(target.id, model.id);
    const restored = editor.normalizeEditorGraph(...roundtrip([copy.nodes, copy.edges, copy.groups]));
    const incoming = editor.buildIncomingByNode(restored.nodes, restored.edges);
    assert.equal(editor.connectedText(incoming[assistant.id].textIn), brief.data.text);
    assert.equal(editor.connectedText(incoming[target.id].promptIn), original.data.resultText);
    assert.equal(editor.assistantTarget(assistant, editor.assistantImageTargets(assistant.id, restored.nodes, restored.edges)).id, target.id);
  }
  const partial = remapImportedGraph({ nodes: [original], edges: [], groups: [] }).nodes[0];
  assert.equal(partial.data.assistantTargetId, "", "Copying Assistant alone must not target a model in the original graph");
});

test("copied Assistant remaps its observed model selection without changing the saved source", () => {
  const original = assistantNode({ assistantTargetId: "model", assistantLinkedSelection: { targetId: "model", url: "/outputs/external.png" } });
  const model = { id: "model", type: "imageModel", canvasId: "canvas", x: 100, y: 20, data: { model: "Nano Banana Pro" } };
  const graph = { nodes: [original, model], edges: [wire("smart", "model", "promptIn")], groups: [] };
  for (const copy of [remapImportedGraph(roundtrip(graph)), copyCanvasGraph(roundtrip(graph), "canvas", "copy")]) {
    const assistant = copy.nodes.find(node => node.type === "text"), target = copy.nodes.find(node => node.type === "imageModel");
    assert.deepEqual(assistant.data.assistantLinkedSelection, { targetId: target.id, url: "/outputs/external.png" });
    assert.equal(assistant.data.assistantSelectedImageId, "version-1");
  }
});

test("compact Chat Model keeps Context on the node and settings inside chat", () => {
  const updates = [], runs = [];
  const html = renderToStaticMarkup(React.createElement(editor.AssistantNodeBody, {
    node: assistantNode(), config: editor.getNodeConfig("text"), outputPort: editor.getNodeConfig("text").output[0],
    onUpdate: (...args) => updates.push(args), onRun: (...args) => runs.push(args), onConnectStart() {}, onDisconnectInput() {}
  }));
  for (const port of ["textIn", "imageIn", "videoIn", "promptOut"]) assert.ok(html.includes(port), port);
  for (const label of ["Open Chat", "Describe", "Improve Prompt", 'aria-label="Prompt"', "Approved prompt", "Context", "Original brief", "Working brief"]) assert.ok(html.includes(label), label);
  for (const label of ["Message Chat Model", "Proposed prompt", ">Apply Prompt<", "Generate Image", "Advanced", "Auto revise images"]) assert.ok(!html.includes(label), label);
  assert.doesNotMatch(html, /assistant-settings-panel|Show settings|lucide-settings|role="switch"/);
  assert.match(renderToStaticMarkup(React.createElement(editor.getNodeConfig("text").icon)), /lucide-message-square-text/);
  assert.doesNotMatch(html, /styleIn|Apply Revision/);
  assert.match(html, /aria-expanded="false"[^>]*title="Expand revisions"/);
  assert.match(html, /aria-label="Revise Prompt"[^>]*disabled=""/, "Revision requires a note");
  assert.match(html, /title="Connect an image or video to describe\."[^>]*disabled=""/);
  assert.doesNotMatch(html, /title="Improve and replace[^>]*disabled=""/, "Saved Prompt output enables Improve Prompt without attachments");
  assert.deepEqual(updates, []);
  assert.deepEqual(runs, []);
});

test("Chat Model keeps overview text removed in empty, saved and busy states", () => {
  for (const data of [{ assistantConversation: [], assistantProposal: "" }, {}, { assistantBusy: true }]) {
    const html = renderToStaticMarkup(React.createElement(editor.AssistantNodeBody, {
      node: assistantNode({ ...data, error: "An actionable error" }), config: editor.getNodeConfig("text"),
      outputPort: editor.getNodeConfig("text").output[0], onUpdate() {}, onRun() {}, onConnectStart() {}, onDisconnectInput() {}
    }));
    assert.doesNotMatch(html, /Open Conversation|Prompt output|New conversation|exchanges|Saved reply|Prompt awaiting review|assistant-node-status|assistant-node-excerpt/);
    assert.match(html, /role="alert">An actionable error/);
    assert.equal(html.includes("lucide-loader-circle"), Boolean(data.assistantBusy));
    assert.match(html, /aria-label="Open Chat"/);
  }
});

// Execute the real nested coordinator with controlled state and paid adapters.
const runSource = source.slice(source.indexOf("  async function runAssistantNode("), source.indexOf("  async function runNode(", source.indexOf("  async function runAssistantNode(")));
const updateAssistantSource = source.slice(source.indexOf("  function updateAssistantNode("), source.indexOf("  async function runAssistantNode("));
assert.ok(runSource.startsWith("  async function runAssistantNode("));
function coordinator(nodes, edges = [], overrides = {}) {
  const nodesRef = { current: roundtrip(nodes) }, edgesRef = { current: edges }, scope = { current: "project:/package" }, runs = { current: new Set() };
  const patches = [], context = { projectId: "project", workflowPackagePath: "/package" };
  const pendingUpdates = [];
  const flushUpdates = () => { for (const apply of pendingUpdates.splice(0)) apply(); };
  let historyLoads = 0;
  const deps = { ...editor, hasBatchInputs, nodesRef, edgesRef, assistantScopeRef: scope, assistantRunsRef: runs, groupView: { lockedIds: new Set() },
    crypto: { randomUUID: () => "request-1" }, workflowRequestContext: () => context,
    updateNode(id, patch) {
      patches.push({ id, patch });
      const apply = () => { nodesRef.current = nodesRef.current.map(node => node.id === id ? { ...node, data: { ...node.data, ...patch } } : node); };
      if (overrides.deferUpdates) pendingUpdates.push(apply); else apply();
    },
    setEdges(next) { edgesRef.current = next; },
    setNodes(next) {
      const apply = () => { nodesRef.current = next; };
      if (overrides.deferUpdates) pendingUpdates.push(apply); else apply();
    },
    loadOutputHistory() { historyLoads++; }, enabledImageModels: ["Nano Banana Pro"], generationProvider: "fal", imageRunStaggerMs: 0,
    resolveImageModelAspectRatio: async () => "1:1", runAssistantConversation: async () => assert.fail("Unexpected chat request"),
    runImageModelGeneration: async () => assert.fail("Unexpected image request"), ...overrides
  };
  deps.assistantSettingsRef = { current: { lockedIds: deps.groupView.lockedIds, models: deps.enabledImageModels, provider: deps.generationProvider,
    placementRect: editor.estimatedNodeRect, occupiedPlacementRects: () => nodesRef.current.map(n => editor.estimatedNodeRect(n)),
    settleNewNodePlacement: async () => {}, getConnectionError: validate,
    pushUndoSnapshot: overrides.pushUndoSnapshot || (() => {}) } };
  return { run: new Function(...Object.keys(deps), `${updateAssistantSource}\n${runSource};return runAssistantNode;`)(...Object.values(deps)), nodesRef, edgesRef, scope, runs, patches, flushUpdates,
    get: id => nodesRef.current.find(node => node.id === id), historyLoads: () => historyLoads };
}

for (const attachment of ["assistant", "model", "both"]) test(`first revision edits the original ${attachment} attachment once, then follows its result`, async () => {
  const node = assistantNode({ assistantImages: [], assistantSelectedImageId: "", assistantProposal: "", assistantMessage: "add color", assistantAutoPublish: false });
  const target = { id: "model", type: "imageModel", data: { model: "Nano Banana Pro", batchCount: 4 } };
  const reference = { id: "reference", type: "image", data: { title: "Original", resultUrl: "/uploads/original.png" } };
  const edges = [wire("smart", "model", "promptIn"),
    ...(attachment !== "model" ? [wire("reference", "smart", "imageIn", "imageOut")] : []),
    ...(attachment !== "assistant" ? [wire("reference", "model", "imagePromptIn", "imageOut")] : [])];
  const calls = [];
  const h = coordinator([node, target, reference], edges, {
    runAssistantConversation: async request => {
      assert.equal(request.canRevise, true);
      return { reply: "I will add color.", prompt: "Add color, retaining composition", brief: "", imageAction: "revise" };
    },
    runImageModelGeneration: async request => { calls.push(request); return [{ type: "image", url: `/outputs/color-${calls.length}.png` }]; }
  });
  const first = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(first.status, "complete", first.error?.stack);
  assert.equal(calls.length, 1, "Revision ignores the model's batch count");
  assert.deepEqual(calls[0].imagePromptItems.map(item => item.url), [reference.data.resultUrl]);
  assert.match(calls[0].prompt, /Edit the original attached image/);
  const data = h.get("smart").data;
  assert.equal(data.assistantImages.length, 1, "Original attachment is not a fake generated version");
  assert.equal(data.assistantImages[0].sourceImageUrl, reference.data.resultUrl);
  assert.equal(data.assistantConversation.at(-3).imageUrl, reference.data.resultUrl);
  assert.equal(data.assistantImages[0].label, "Version 1");
  assert.equal(data.resultText, node.data.resultText, "Manual prompt approval remains unchanged");
  h.get("smart").data.assistantMessage = "Make the colors softer";
  const second = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(second.status, "complete", second.error?.stack);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].imagePromptItems[0].url, "/outputs/color-1.png");
  assert.equal(h.get("smart").data.assistantImages.length, 2);
});

for (const change of ["source", "disconnect", "multiple", "references", "revisions", "proposal", "model"]) {
  test(`first attached-image revision stops when ${change} changes during chat`, async () => {
    const node = assistantNode({ assistantImages: [], assistantSelectedImageId: "", assistantProposal: "" });
    const target = { id: "model", type: "imageModel", data: { model: "Nano Banana Pro" } };
    const reference = { id: "reference", type: "image", data: { resultUrl: "/uploads/original.png" } };
    const h = coordinator([node, target, reference], [wire("smart", "model", "promptIn"), wire("reference", "smart", "imageIn", "imageOut")], {
      runAssistantConversation: async () => {
        if (change === "source") h.get("reference").data.resultUrl = "/uploads/changed.png";
        if (change === "disconnect") h.edgesRef.current = h.edgesRef.current.filter(edge => edge.from.nodeId !== "reference");
        if (change === "multiple") {
          h.nodesRef.current.push({ id: "second", type: "image", data: { resultUrl: "/uploads/second.png" } });
          h.edgesRef.current.push(wire("second", "smart", "imageIn", "imageOut"));
        }
        if (change === "references") h.get("smart").data.assistantUseReferences = false;
        if (change === "revisions") h.get("smart").data.assistantAutoRevise = false;
        if (change === "proposal") h.get("smart").data.assistantProposePrompt = false;
        if (change === "model") h.get("model").data.model = "changed";
        return { reply: "I will add color.", prompt: "Add color", brief: "", imageAction: "revise" };
      }
    });
    assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "error");
    assert.match(h.get("smart").data.error, /changed/);
    assert.equal(h.get("smart").data.assistantImages.length, 0);
    assert.equal(h.get("smart").data.resultText, node.data.resultText);
  });
}

test("attached source is rechecked after asynchronous aspect-ratio preparation", async () => {
  const node = assistantNode({ assistantImages: [], assistantSelectedImageId: "", assistantProposal: "" });
  const target = { id: "model", type: "imageModel", data: { model: "Nano Banana Pro" } };
  const reference = { id: "reference", type: "image", data: { resultUrl: "/uploads/original.png" } };
  const h = coordinator([node, target, reference], [wire("smart", "model", "promptIn"), wire("reference", "smart", "imageIn", "imageOut")], {
    runAssistantConversation: async () => ({ reply: "I will add color.", prompt: "Add color", brief: "", imageAction: "revise" }),
    resolveImageModelAspectRatio: async () => { h.get("reference").data.resultUrl = "/uploads/new.png"; return "1:1"; }
  });
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "error");
  assert.match(h.get("smart").data.error, /changed/);
  assert.equal(h.get("smart").data.assistantImages.length, 0);
});

test("real chat coordinator prevents duplicate sends and publishes a requested prompt by default", async () => {
  let finish, calls = 0;
  const h = coordinator([assistantNode()], [], { runAssistantConversation: () => { calls++; return new Promise(resolve => { finish = resolve; }); } });
  const pending = h.run(h.get("smart"), "assistant-chat");
  assert.equal(h.get("smart").data.status, "running");
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "skipped");
  finish({ reply: "Here is an idea", prompt: "New proposal", brief: "Updated decisions" });
  assert.equal((await pending).status, "complete");
  assert.equal(calls, 1);
  assert.equal(h.get("smart").data.resultText, "New proposal");
  assert.equal(h.get("smart").data.assistantProposal, "");
  assert.equal(h.get("smart").data.assistantMessage, "");
  assert.equal(h.get("smart").data.assistantRequestId, "");
  assert.notEqual(h.get("smart").data.status, "running", "Chat completion must release the node for another message");
  assert.equal(h.runs.current.size, 0);
});

for (const change of ["project", "package", "request", "deleted", "unmounted"]) test(`late chat completion cannot cross a changed ${change} scope`, async () => {
  let finish;
  const h = coordinator([assistantNode()], [], { runAssistantConversation: () => new Promise(resolve => { finish = resolve; }) });
  const pending = h.run(h.get("smart"), "assistant-chat");
  if (change === "project") h.scope.current = "other:/different-package";
  if (change === "package") h.scope.current = "project:/different-package";
  if (change === "request") h.get("smart").data.assistantRequestId = "new-request";
  if (change === "deleted") h.nodesRef.current = [];
  if (change === "unmounted") h.scope.current = null;
  const before = roundtrip(h.nodesRef.current), patchCount = h.patches.length;
  finish({ reply: "Late reply", prompt: "Late proposal", brief: "Late brief" });
  await pending;
  assert.deepEqual(h.nodesRef.current, before);
  assert.equal(h.patches.length, patchCount);
  assert.equal(h.runs.current.size, 0);
});

test("chat failure clears only its request and retains all saved work without retry", async () => {
  let calls = 0;
  const original = assistantNode();
  const h = coordinator([original], [], { runAssistantConversation: async () => { calls++; throw new Error("Uncertain response; check History"); } });
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "error");
  assert.equal(calls, 1);
  for (const field of ["text", "resultText", "assistantProposal", "assistantConversation", "assistantImages", "assistantMessage"]) assert.deepEqual(h.get("smart").data[field], original.data[field]);
  assert.equal(h.get("smart").data.assistantRequestId, "");
  assert.equal(h.get("smart").data.assistantBusy, false);
  assert.equal(h.runs.current.size, 0);
});

test("real image coordinator uses approved prompt, model styles/references and appends prior target results", async () => {
  const target = { id: "model", type: "imageModel", data: { model: "Nano Banana Pro", batchCount: 1, resultUrl: "/outputs/old.png", resultItems: [{ type: "image", url: "/outputs/old.png" }] } };
  const reference = { id: "reference", type: "image", data: { title: "Product reference", resultUrl: "/uploads/product.png" } };
  const style = { id: "style", type: "style", data: { stylePreset: "None", libraryStyle: { prompt: "Hand-painted gouache" } } };
  const original = assistantNode({ assistantProposal: "", assistantTargetId: target.id });
  const edges = [wire(original.id, target.id, "promptIn"), wire(reference.id, target.id, "imagePromptIn", "imageOut"), wire(style.id, target.id, "styleIn", "styleOut")];
  const submitted = [];
  const h = coordinator([original, target, reference, style], edges, { runImageModelGeneration: async request => { submitted.push(request); return [{ type: "image", url: "/outputs/new.png", label: "New result" }]; } });
  const result = await h.run(h.get("smart"), "assistant-generate-image");
  assert.equal(result.status, "complete", result.error?.stack);
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].node.id, target.id);
  assert.match(submitted[0].prompt, /Approved prompt/);
  assert.match(submitted[0].prompt, /Hand-painted gouache/);
  assert.doesNotMatch(submitted[0].prompt, /Authored original|Unapproved proposal/);
  assert.ok(submitted[0].imagePromptItems.some(item => item.url === reference.data.resultUrl));
  assert.equal(submitted[0].workflowContext.workflowPackagePath, "/package");
  assert.deepEqual(h.get(target.id).data.resultItems.map(item => item.url), ["/outputs/old.png", "/outputs/new.png"]);
  assert.deepEqual(h.get("smart").data.assistantImages.map(item => item.url), [original.data.assistantImages[0].url, "/outputs/new.png"]);
  assert.equal(h.get("smart").data.resultText, "Approved prompt");
  for (const id of ["smart", target.id]) { assert.equal(h.get(id).data.assistantRequestId, ""); assert.notEqual(h.get(id).data.status, "running"); }
});

test("image coordinator requires approval and an unambiguous target before calling the image adapter", async () => {
  const targets = ["one", "two"].map(id => ({ id, type: "imageModel", data: { model: "Nano Banana Pro" } }));
  const edges = targets.map(target => wire("smart", target.id, "promptIn"));
  for (const data of [{ resultText: "", assistantProposal: "" }, { assistantProposal: "Pending approval" }, { assistantProposal: "" }, { assistantProposal: "", assistantTargetId: "removed" }]) {
    let calls = 0;
    const h = coordinator([assistantNode(data), ...targets], edges, { runImageModelGeneration: async () => { calls++; assert.fail("Image submission must be blocked"); } });
    const result = await h.run(h.get("smart"), "assistant-generate-image");
    assert.equal(result.status, "error");
    assert.match(result.error.message, /Apply|Connect Assistant/);
    assert.equal(calls, 0);
    assert.equal(h.get("smart").data.assistantRequestId, "");
    assert.equal(h.runs.current.size, 0);
  }
});

test("Assistant passes a Film Still grade's clean reference and preserves provider warnings", async () => {
  const target = { id: "model", type: "imageModel", data: { model: "Nano Banana Pro", batchCount: 1 } };
  const colors = Array.from({ length: 10 }, (_, index) => `#${String(index).repeat(6)}`);
  const grade = { id: "grade", type: "style", data: { stylePreset: "None", gradePreset: "Custom", customPalettePreviewUrl: "/uploads/clean-still.png",
    filmStillGrade: { version: 1, colors, imageUrl: "/uploads/clean-still.png" } } };
  const original = assistantNode({ assistantProposal: "" });
  let submitted;
  const h = coordinator([original, target, grade], [wire("smart", "model", "promptIn"), wire("grade", "model", "styleIn", "styleOut")], {
    runImageModelGeneration: async request => { submitted = request; return [{ type: "image", url: "/outputs/graded.png", warning: "Provider quality warning" }]; }
  });
  const result = await h.run(h.get("smart"), "assistant-generate-image");
  assert.equal(result.status, "complete", result.error?.stack);
  assert.deepEqual(submitted.imagePromptItems.map(item => item.url), ["/uploads/clean-still.png"]);
  assert.match(submitted.prompt, /FILM STILL COLOR GRADE ONLY/);
  for (const id of ["smart", "model"]) assert.equal(h.get(id).data.error, "Provider quality warning");
});

for (const useReferences of [false, true]) test(`image coordinator preserves model references with Assistant references=${useReferences}`, async () => {
  const target = { id: "model", type: "imageModel", data: { model: "Nano Banana Pro", batchCount: 1 } };
  const local = { id: "local", type: "image", data: { title: "Assistant reference", resultUrl: "/uploads/assistant.png" } };
  const modelRef = { id: "model-reference", type: "image", data: { title: "Model reference", resultUrl: "/uploads/model.png" } };
  const node = assistantNode({ assistantProposal: "", assistantUseReferences: useReferences, assistantUseResult: true });
  const edges = [wire("smart", "model", "promptIn"), wire(local.id, "smart", "imageIn", "imageOut"), wire(modelRef.id, "model", "imagePromptIn", "imageOut")];
  let submitted;
  const h = coordinator([node, target, local, modelRef], edges, { runImageModelGeneration: async request => { submitted = request; return [{ type: "image", url: "/outputs/revised.png" }]; } });
  const result = await h.run(h.get("smart"), "assistant-generate-image");
  assert.equal(result.status, "complete", result.error?.stack);
  assert.deepEqual(submitted.imagePromptItems.map(item => item.url), [node.data.assistantImages[0].url, ...(useReferences ? [local.data.resultUrl] : []), modelRef.data.resultUrl]);
  assert.match(submitted.prompt, /Edit the selected generated image supplied as the first reference/);
});

test("late image response cannot publish into a replacement project and never resubmits", async () => {
  const target = { id: "model", type: "imageModel", data: { model: "Nano Banana Pro", batchCount: 1 } };
  let started, finish, calls = 0;
  const submission = new Promise(resolve => { started = resolve; });
  const h = coordinator([assistantNode({ assistantProposal: "" }), target], [wire("smart", "model", "promptIn")], {
    runImageModelGeneration: () => { calls++; started(); return new Promise(resolve => { finish = resolve; }); }
  });
  const pending = h.run(h.get("smart"), "assistant-generate-image");
  await submission;
  h.scope.current = "replacement:/other-package";
  const before = roundtrip(h.nodesRef.current), patchCount = h.patches.length;
  finish([{ type: "image", url: "/outputs/late.png" }]);
  await pending;
  assert.equal(calls, 1);
  assert.deepEqual(h.nodesRef.current, before);
  assert.equal(h.patches.length, patchCount);
  assert.equal(h.runs.current.size, 0);
});

test("image failure releases both request locks and preserves previous Assistant and model results", async () => {
  const target = { id: "model", type: "imageModel", data: { model: "Nano Banana Pro", batchCount: 1, resultUrl: "/outputs/old.png", resultItems: [{ type: "image", url: "/outputs/old.png" }] } };
  let calls = 0;
  const node = assistantNode({ assistantProposal: "" });
  const h = coordinator([node, target], [wire("smart", "model", "promptIn")], { runImageModelGeneration: async () => { calls++; throw new Error("Uncertain image response"); } });
  assert.equal((await h.run(h.get("smart"), "assistant-generate-image")).status, "error");
  assert.equal(calls, 1);
  assert.deepEqual(h.get("smart").data.assistantImages, node.data.assistantImages);
  assert.equal(h.get("smart").data.resultText, node.data.resultText);
  assert.deepEqual(h.get("model").data.resultItems, target.data.resultItems);
  for (const id of ["smart", "model"]) { assert.equal(h.get(id).data.assistantRequestId, ""); assert.notEqual(h.get(id).data.status, "running"); }
  assert.equal(h.get("smart").data.assistantBusy, false);
  assert.equal(h.runs.current.size, 0);
});

test("saved/reopened graph retains video inputs and media changes invalidate Newt reuse", async () => {
  const clip = { id: "clip", type: "video", data: { title: "Clip", resultUrl: "/uploads/clip.mov" } };
  const graph = { nodes: [clip, smart], edges: [edge(clip)], groups: [] };
  const restored = editor.normalizeEditorGraph(...[graph.nodes, graph.edges, graph.groups].map(value => JSON.parse(JSON.stringify(value))));
  assert.equal(restored.edges.length, 1); assert.equal(restored.edges[0].to.port, "videoIn");
  const savedSmart = restored.nodes.find(node => node.id === "smart");
  assert.equal(savedSmart.data.text, smart.data.text); assert.equal(savedSmart.data.resultText, smart.data.resultText);
  const incoming = editor.buildIncomingByNode(restored.nodes, restored.edges).smart;
  assert.equal(editor.connectedAssetItems(incoming.videoIn)[0].url, clip.data.resultUrl);
  const before = await myNewtRunInputDigest(graph, "smart");
  clip.data.resultUrl = "/uploads/new-clip.mov";
  assert.notEqual(await myNewtRunInputDigest(graph, "smart"), before);
});

const revisionTarget = { id: "model", type: "imageModel", data: { model: "Nano Banana Pro", batchCount: 6 } };
const revisionReply = { reply: "I'll make the jacket blue.", prompt: "Change only the jacket to blue.", brief: "Blue jacket requested", imageAction: "revise" };

const lookNode = (data = {}) => ({ id: "look", type: "style", data: { stylePreset: "None", gradePreset: "None", ...data } });
const lookWires = [wire("smart", "model", "promptIn"), wire("look", "model", "styleIn", "styleOut")];
const filmGrade = (name, colors = Array.from({ length: 10 }, (_, index) => `#${String(index).repeat(6)}`)) => ({
  gradePreset: "Custom", customPalettePreviewUrl: `/uploads/${name}.png`, filmStillGrade: { version: 1, colors, imageUrl: `/uploads/${name}.png` }
});

test("each revision rereads the selected target's live look and paired Film Still, not the previous version", async () => {
  const chats = [], renders = [];
  const h = coordinator([assistantNode({ assistantProposal: "", assistantUseReferences: false }), revisionTarget,
    lookNode({ libraryStyle: { prompt: "Hand-painted gouache" }, ...filmGrade("first") })], lookWires, {
    runAssistantConversation: async request => { chats.push(request); return revisionReply; },
    runImageModelGeneration: async request => { renders.push(request); return [{ type: "image", url: `/outputs/revision-${renders.length}.png` }]; }
  });
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "complete");
  const first = chats[0].generationContext.look;
  assert.match(first.style, /Hand-painted gouache/);
  assert.match(first.grade, /#999999/);
  assert.deepEqual(first.gradeReferenceUrls, ["/uploads/first.png"]);
  const newColors = Array.from({ length: 10 }, (_, index) => `#AA000${index}`);
  h.get("look").data = { stylePreset: "None", libraryStyle: { prompt: "Sculpted clay surfaces" }, ...filmGrade("second", newColors) };
  h.get("smart").data.assistantMessage = "Bring the framing closer";
  assert.equal(renders.length, 1, "A look change alone cannot generate");
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "complete");
  const current = chats[1].generationContext.look, rendered = renders[1];
  assert.match(current.style, /Sculpted clay surfaces/);
  assert.doesNotMatch(current.style, /Hand-painted gouache/);
  assert.deepEqual(current.gradeReferenceUrls, ["/uploads/second.png"]);
  assert.match(current.grade, /#AA0009/);
  assert.deepEqual(rendered.imagePromptItems.map(item => item.url), ["/outputs/revision-1.png", "/uploads/second.png"]);
  assert.match(rendered.prompt, /CURRENT CONNECTED LOOK OVERRIDE/);
  assert.match(rendered.prompt, /Sculpted clay surfaces/);
  assert.match(rendered.prompt, /#AA0009/);
  assert.match(rendered.prompt, /not a competing art medium/);
  assert.doesNotMatch(rendered.prompt, /Hand-painted gouache|#999999/);
  assert.equal(rendered.prompt.split("Sculpted clay surfaces").length, 2, "Current style is not duplicated");
  assert.equal(renders.length, 2, "One explicit revision generates once, ignoring the target batch count");
});

test("live look is target-specific and separates presets, grades, disabled settings and removed wires", () => {
  const other = { ...revisionTarget, id: "other" };
  const style = lookNode({ stylePreset: "Painterly 3D", gradePreset: "Cool Grade" });
  const nodes = [revisionTarget, other, style];
  const read = (target = revisionTarget, edges = lookWires) => editor.assistantLookContext(target, editor.buildIncomingByNode(nodes, edges));
  assert.deepEqual(read(other), { style: "", grade: "", gradeReferenceUrls: [] });
  const both = read();
  assert.ok(both.style.length > 100);
  assert.ok(both.grade.length > 100);
  const prompt = editor.assistantRevisionPrompt("Preserve old pixel art", both);
  assert.ok(prompt.indexOf("CURRENT CONNECTED LOOK OVERRIDE") > prompt.indexOf("Preserve old pixel art"));
  style.data.stylePreset = "None";
  assert.equal(read().style, "");
  assert.match(editor.assistantRevisionPrompt("Reframe", read()), /preserving the image's rendering medium/);
  style.data.gradePreset = "None";
  assert.deepEqual(read(), { style: "", grade: "", gradeReferenceUrls: [] });
  assert.doesNotMatch(editor.assistantRevisionPrompt("Reframe", read()), /CURRENT CONNECTED LOOK OVERRIDE/);
  style.data.stylePreset = "Painterly 3D";
  assert.match(editor.assistantRevisionPrompt("Reframe", read()), /without imposing an unrelated new color grade/);
  assert.deepEqual(read(revisionTarget, []), { style: "", grade: "", gradeReferenceUrls: [] });
});

for (const change of ["style", "grade", "film-image", "palette", "disconnect", "connect"]) test(`changed ${change} during chat preserves output and blocks the image charge`, async () => {
  let finish;
  const original = assistantNode({ assistantProposal: "" });
  const h = coordinator([original, revisionTarget, lookNode(filmGrade("first"))], change === "connect" ? lookWires.slice(0, 1) : lookWires, {
    runAssistantConversation: () => new Promise(resolve => { finish = resolve; })
  });
  const pending = h.run(h.get("smart"), "assistant-chat");
  if (change === "style") h.get("look").data.stylePreset = "Painterly 3D";
  if (change === "grade") h.get("look").data.gradePreset = "None";
  if (change === "film-image") h.get("look").data = filmGrade("different");
  if (change === "palette") h.get("look").data.filmStillGrade.colors[9] = "#112233";
  if (change === "disconnect") h.edgesRef.current = lookWires.slice(0, 1);
  if (change === "connect") h.edgesRef.current = lookWires;
  finish(revisionReply);
  const result = await pending;
  assert.equal(result.status, "error");
  assert.match(result.error.message, /Connected Image Model inputs changed while Assistant was replying/);
  for (const key of ["resultText", "assistantMessage", "assistantBrief", "assistantConversation", "assistantImages"]) assert.deepEqual(h.get("smart").data[key], original.data[key]);
  assert.equal(h.get("smart").data.assistantRequestId, "");
  assert.equal(h.get("smart").data.assistantBusy, false);
  assert.equal(h.runs.current.size, 0);
  assert.deepEqual(h.get("model"), revisionTarget);
});

test("look change after chat but before submission also blocks the charge and releases both locks", async () => {
  let h;
  h = coordinator([assistantNode({ assistantProposal: "" }), revisionTarget, lookNode({ gradePreset: "Cool Grade" })], lookWires, {
    runAssistantConversation: async () => revisionReply,
    resolveImageModelAspectRatio: async () => { h.get("look").data.gradePreset = "Warm Grade"; return "1:1"; }
  });
  const result = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(result.status, "error");
  assert.match(result.error.message, /Connected Image Model inputs changed before image submission/);
  for (const id of ["smart", "model"]) assert.equal(h.get(id).data.assistantRequestId, "");
  assert.equal(h.get("smart").data.assistantImages.length, 1);
});

test("discussion with an active look remains chat-only", async () => {
  const h = coordinator([assistantNode({ assistantProposal: "" }), revisionTarget, lookNode({ stylePreset: "Painterly 3D" })], lookWires, {
    runAssistantConversation: async request => {
      assert.ok(request.generationContext.look.style);
      return { ...revisionReply, prompt: "", imageAction: "none" };
    }
  });
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "complete");
  assert.equal(h.get("smart").data.assistantImages.length, 1);
});

const cameraNode = () => ({ id: "camera", type: "camera", data: { shotPreset: "CU", lensPreset: "85mm", typePreset: "Profile" } });
const boardNode = () => ({ id: "board", type: "transfer", data: { activated: true, locked: true, resultUrl: "/uploads/board-first.png" } });
const characterNode = (id = "alex", name = "Alex") => ({ id, type: "character", data: {
  characterName: name, locked: true, activated: true, activeCharacterSheetId: "custom:first",
  resultUrl: "/outputs/stale-character-preview.png", characterPhysicalDetails: "freckles",
  characterCustomSheets: [{ id: "first", localUrl: `/uploads/${id}-first.png` }, { id: "second", localUrl: `/uploads/${id}-second.png` }],
  characterVoices: [{ id: "voice", localUrl: "/uploads/voice.wav" }], activeVoiceId: "voice", characterVoiceReferenceOnly: true
} });
const controlWires = [wire("smart", "model", "promptIn"), wire("camera", "model", "cameraIn", "cameraOut"),
  wire("board", "model", "transferIn", "transferOut"), wire("alex", "model", "characterIn", "characterOut")];

test("Camera, Mood Board and named Character changes reach chat and the real image API payload together", async t => {
  const chats = [], payloads = [];
  t.mock.method(nodeApi, "generateImage", async payload => {
    payloads.push(payload);
    return { response: { ok: true }, data: { images: [{ localUrl: `/outputs/controls-${payloads.length}.png` }] } };
  });
  const h = coordinator([assistantNode({ assistantProposal: "" }), revisionTarget, cameraNode(), boardNode(),
    characterNode(), characterNode("jo", "Jo")], [...controlWires, wire("jo", "model", "characterIn", "characterOut")], {
    runAssistantConversation: async request => {
      chats.push(request);
      return { ...revisionReply, prompt: "@Alex and @Jo face each other. Keep the previous framing and wardrobe." };
    }, runImageModelGeneration
  });
  for (const run of [1, 2]) {
    if (run === 2) {
      h.get("camera").data = { shotPreset: "WS", lensPreset: "18mm", typePreset: "Low Angle" };
      h.get("board").data.resultUrl = "/uploads/board-second.png";
      h.get("alex").data.activeCharacterSheetId = "custom:second";
      h.get("smart").data.assistantMessage = "Revise the shot";
    }
    assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "complete");
    const controls = chats.at(-1).generationContext.controls, payload = payloads.at(-1);
    assert.match(controls.camera, run === 1 ? /close up.*85mm.*profile/is : /wide shot.*18mm.*low angle/is);
    assert.deepEqual(controls.references.map(ref => [ref.role, ref.tag, ref.url]), [
      ["character", "@Alex", `/uploads/alex-${run === 1 ? "first" : "second"}.png`],
      ["character", "@Jo", "/uploads/jo-first.png"],
      ["moodboard", "", `/uploads/board-${run === 1 ? "first" : "second"}.png`]
    ]);
    assert.match(payload.prompt, /Image 2 \("Alex Character Sheet"\).*Image 3 \("Jo Character Sheet"\).*Image 4 \(MOOD_BOARD.png\)/s);
    assert.deepEqual(payload.imagePromptUrls.slice(1), controls.references.map(ref => ref.url));
    assert.deepEqual(payload.imagePromptLabels.slice(1), controls.references.map(ref => ref.label));
    assert.equal(payload.imagePromptUrls[0], run === 1 ? assistantNode().data.assistantImages[0].url : "/outputs/controls-1.png");
    for (const text of ["Alex Character Sheet", "Jo Character Sheet", "CURRENT CHARACTER OVERRIDE", "CURRENT MOOD BOARD OVERRIDE", "CURRENT CAMERA OVERRIDE"]) assert.ok(payload.prompt.includes(text), text);
    assert.doesNotMatch(payload.prompt, /@Alex|@Jo/, "Tags resolve to the correct named reference labels");
    assert.ok(payload.prompt.indexOf("CURRENT CAMERA OVERRIDE") > payload.prompt.indexOf("Keep the previous framing"));
    assert.match(payload.prompt, /one character, not extra cast|one character, not extra/);
    assert.doesNotMatch(JSON.stringify(controls), /voice\.wav|stale-character-preview/);
    assert.equal(payload.imagePromptUrls.length, 4);
  }
  assert.equal(chats.length, 2);
  assert.equal(payloads.length, 2);
  assert.doesNotMatch(payloads[1].prompt, /85mm/);
  assert.deepEqual(h.get("alex").data.characterCustomSheets, characterNode().data.characterCustomSheets);
});

test("control context handles all-off Camera, unique character names, unready boards and base-only sheets", () => {
  const nodes = [revisionTarget, cameraNode(), boardNode(), characterNode()];
  const read = () => editor.assistantModelContext(revisionTarget, editor.buildIncomingByNode(nodes, controlWires));
  assert.match(read().controls.references.find(ref => ref.role === "character").instructions, /freckles/);
  nodes[1].data = { shotPreset: "None", lensPreset: "None", typePreset: "None" };
  assert.equal(read().controls.camera, "");
  nodes[2].data.activated = false;
  assert.throws(read, /Lock the connected Mood Board/);
  nodes[2].data.activated = true;
  nodes[3].data.locked = false;
  assert.throws(read, /lock the character/);
  nodes[3].data.locked = true;
  nodes[3].data.characterCustomSheets = [];
  nodes[3].data.characterBaseSheet = { url: nodes[3].data.resultUrl };
  assert.throws(read, /non-base sheet/);
  const duplicate = editor.buildIncomingByNode([revisionTarget, characterNode(), characterNode("other", "Alex")],
    [wire("alex", "model", "characterIn", "characterOut"), wire("other", "model", "characterIn", "characterOut")]);
  assert.throws(() => editor.assistantModelContext(revisionTarget, duplicate), /distinct name/);
});

for (const change of ["camera", "board", "sheet", "traits", "disconnect", "unlock"]) test(`changed ${change} during conversation cannot submit a stale image revision`, async () => {
  let finish;
  const original = assistantNode({ assistantProposal: "" });
  const h = coordinator([original, revisionTarget, cameraNode(), boardNode(), characterNode()], controlWires, {
    runAssistantConversation: () => new Promise(resolve => { finish = resolve; })
  });
  const pending = h.run(h.get("smart"), "assistant-chat");
  if (change === "camera") h.get("camera").data.lensPreset = "18mm";
  if (change === "board") h.get("board").data.resultUrl = "/uploads/board-new.png";
  if (change === "sheet") h.get("alex").data.activeCharacterSheetId = "custom:second";
  if (change === "traits") h.get("alex").data.characterTraits = ["Confident"];
  if (change === "disconnect") h.edgesRef.current = controlWires.filter(edge => edge.from.nodeId !== "alex");
  if (change === "unlock") h.get("alex").data.locked = false;
  finish(revisionReply);
  const result = await pending;
  assert.equal(result.status, "error");
  assert.match(result.error.message, /Connected Image Model inputs changed|lock the character/);
  for (const key of ["resultText", "assistantMessage", "assistantConversation", "assistantImages"]) assert.deepEqual(h.get("smart").data[key], original.data[key]);
  assert.equal(h.get("smart").data.assistantRequestId, "");
  assert.equal(h.runs.current.size, 0);
});

test("controls are rechecked before image submission; unrelated Character audio cannot invalidate a still revision", async () => {
  for (const audioOnly of [false, true]) {
    let h, calls = 0;
    h = coordinator([assistantNode({ assistantProposal: "" }), revisionTarget, characterNode()], [controlWires[0], controlWires[3]], {
      runAssistantConversation: async () => revisionReply,
      resolveImageModelAspectRatio: async () => {
        h.get("alex").data[audioOnly ? "activeVoiceId" : "activeCharacterSheetId"] = audioOnly ? "other-voice" : "custom:second";
        return "16:9";
      },
      runImageModelGeneration: async () => { calls++; return [{ type: "image", url: "/outputs/revision.png" }]; }
    });
    const result = await h.run(h.get("smart"), "assistant-chat");
    assert.equal(result.status, audioOnly ? "complete" : "error");
    assert.equal(calls, audioOnly ? 1 : 0);
    for (const id of ["smart", "model"]) assert.equal(h.get(id).data.assistantRequestId, "");
  }
});

test("shared pixels retain both selected-result and named character roles", async () => {
  const node = assistantNode({ assistantProposal: "" });
  node.data.assistantImages[0].url = "/uploads/alex-first.png";
  let rendered;
  const h = coordinator([node, revisionTarget, characterNode()], [controlWires[0], controlWires[3]], {
    runAssistantConversation: async () => revisionReply,
    runImageModelGeneration: async request => { rendered = request; return [{ type: "image", url: "/outputs/revision.png" }]; }
  });
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "complete");
  assert.deepEqual(rendered.imagePromptItems.map(item => item.url), ["/uploads/alex-first.png", "/uploads/alex-first.png"]);
  assert.notEqual(rendered.imagePromptItems[0].label, rendered.imagePromptItems[1].label);
});

for (const action of ["assistant-describe", "assistant-improve-prompt", "assistant-revise-prompt"]) test(`${action} publishes text without image generation even if the response requests a revision`, async () => {
  const revising = action === "assistant-revise-prompt";
  const original = assistantNode({ resultText: revising ? "A sunrise" : "", assistantRevisionNote: "Add fog.",
    assistantAutoPublish: false, assistantProposePrompt: false });
  const brief = { id: "brief", type: "plainText", data: { text: "Attached prompt" } };
  const reference = { id: "reference", type: "image", data: { resultUrl: "/uploads/reference.png" } };
  let calls = 0;
  const h = coordinator([original, revisionTarget, brief, reference], [wire("smart", "model", "promptIn"), wire("brief", "smart", "textIn"), wire("reference", "smart", "imageIn", "imageOut")], {
    deferUpdates: true,
    runAssistantConversation: async request => {
      calls++;
      assert.equal(request.generationContext.look, undefined, "Source-focused shortcuts do not inherit downstream Style/Grade");
      assert.equal(request.generationContext.controls, undefined, "Source-focused shortcuts do not inherit downstream model references");
      assert.equal(request.canRevise, false);
      assert.equal(request.node.data.assistantAutoRevise, false);
      assert.equal(request.node.data.assistantProposePrompt, true);
      assert.deepEqual(request.node.data.assistantImages, []);
      assert.equal(request.imageInputs[0].url, reference.data.resultUrl);
      assert.equal(request.quickAction, revising ? "assistant-improve-prompt" : action);
      assert.equal(request.incoming.textIn?.length || 0, action === "assistant-improve-prompt" ? 1 : 0);
      if (revising) assert.match(request.node.data.assistantMessage, /Add fog\.$/);
      return revisionReply;
    }
  });
  const outcome = await h.run(h.get("smart"), action);
  h.flushUpdates();
  assert.equal(outcome.status, "complete", outcome.error?.stack);
  assert.equal(calls, 1);
  const data = h.get("smart").data;
  assert.equal(data.assistantRevisionNote, revising ? "" : "Add fog.");
  assert.equal(data.resultText, revisionReply.prompt);
  assert.equal(data.assistantConversation.length, original.data.assistantConversation.length + 2);
  assert.equal(data.assistantAutoPublish, false);
  assert.equal(data.assistantProposePrompt, false);
  assert.equal(data.assistantMessage, original.data.assistantMessage);
  assert.deepEqual(data.assistantImages, original.data.assistantImages);
  assert.deepEqual(h.get("model"), revisionTarget);
  assert.equal(data.assistantRequestId, "");
  assert.equal(data.assistantBusy, false);
});

test("Describe prioritizes the user's exclusions in the vision request and only publishes text", async t => {
  const original = assistantNode({ text: "Describe the image but without any of the people.",
    assistantBrief: "Earlier portrait of a couple. Keep the warm lighting.", resultText: "Two people in a cafe." });
  const reference = { id: "reference", type: "image", data: { resultUrl: "/uploads/cafe.png" } };
  const scene = "Warm afternoon light falls across a quiet cafe with tall windows and oak tables.";
  t.mock.method(nodeApi, "assistantChat", async request => ({
    response: { ok: true },
    data: await processAssistantConversation(request, { runMediaDescriptionLlm: async ({ prompt, inputs }) => {
      const payload = JSON.parse(prompt.split("\n\n").at(-1));
      assert.equal(payload.originalBrief, original.data.text);
      assert.equal(payload.brief, original.data.assistantBrief);
      assert.match(payload.message, /Omit excluded subjects entirely from prompt/);
      assert.ok(!payload.message.includes(original.data.text), "The full brief is supplied once, not copied into the shorter message");
      assert.deepEqual(inputs.map(item => item.url), [reference.data.resultUrl]);
      assert.equal(payload.abilities.generate || payload.abilities.autoRevise || payload.abilities.imageSets, false);
      return { text: JSON.stringify({ reply: "Here is the setting.", prompt: scene, brief: "", imageAction: "none" }) };
    } })
  }));
  const h = coordinator([original, reference, revisionTarget], [
    wire("reference", "smart", "imageIn", "imageOut"), wire("smart", "model", "promptIn")
  ], { runAssistantConversation });
  const outcome = await h.run(h.get("smart"), "assistant-describe");
  assert.equal(outcome.status, "complete", outcome.error?.stack);
  assert.equal(h.get("smart").data.resultText, scene);
  assert.equal(h.get("smart").data.assistantMessage, original.data.assistantMessage);
  assert.deepEqual(h.get("model"), revisionTarget);
});

test("invalid quick action fails before submission and releases request state", async () => {
  const original = assistantNode({ resultText: " \n " });
  for (const action of ["assistant-describe", "assistant-improve-prompt"]) {
    const h = coordinator([original]);
    assert.equal((await h.run(h.get("smart"), action)).status, "error");
    assert.equal(h.get("smart").data.assistantRequestId, "");
    assert.deepEqual(h.get("smart").data.assistantConversation, original.data.assistantConversation);
    assert.equal(h.runs.current.size, 0);
  }
});

for (const newerEdit of [false, true]) test(`output-only improvement preserves graph state and newer edits=${newerEdit}`, async () => {
  const original = assistantNode({ resultText: "A quiet lake", assistantAutoPublish: false, assistantProposePrompt: false });
  let finish;
  const h = coordinator([original, revisionTarget], [wire("smart", "model", "promptIn")], {
    deferUpdates: true,
    runAssistantConversation: request => {
      assert.equal(request.node.data.resultText, "A quiet lake");
      assert.equal(request.incoming.textIn, undefined);
      assert.equal(request.canRevise, false);
      return new Promise(resolve => { finish = resolve; });
    }
  });
  const pending = h.run(h.get("smart"), "assistant-improve-prompt");
  if (newerEdit) h.get("smart").data.resultText = "My newer handwritten scene";
  finish(revisionReply);
  assert.equal((await pending).status, "complete");
  h.flushUpdates();
  assert.equal(h.get("smart").data.resultText, newerEdit ? "My newer handwritten scene" : revisionReply.prompt);
  assert.equal(h.get("smart").data.assistantMessage, original.data.assistantMessage);
  assert.equal(h.get("smart").data.assistantRequestId, "");
  assert.deepEqual(h.get("model"), revisionTarget, "Improving text never generates an image");
});

test("automatic revision survives deferred React updates after Advanced Edit without leaving a busy target", async () => {
  const original = assistantNode({ assistantProposal: "" });
  const edit = editor.assistantEditedImagePatch(original.data,
    { ...original.data.assistantImages[0], editContext: { imageId: "version-1" } },
    { type: "image", url: "/outputs/advanced-edit.png", editDescription: "Change their outfits" }, { runId: "edit" });
  const node = { ...original, data: { ...original.data, ...edit, assistantMessage: "Have them face each other" } };
  let finish, calls = 0;
  const h = coordinator([node, revisionTarget], [wire("smart", "model", "promptIn")], {
    deferUpdates: true,
    runAssistantConversation: () => new Promise(resolve => { finish = resolve; }),
    runImageModelGeneration: async request => {
      calls++; assert.equal(request.imagePromptItems[0].url, "/outputs/advanced-edit.png");
      return [{ type: "image", url: "/outputs/revised-edit.png" }];
    }
  });
  const pending = h.run(h.get("smart"), "assistant-chat");
  h.flushUpdates();
  finish(revisionReply);
  const outcome = await pending;
  h.flushUpdates();
  assert.equal(outcome.status, "complete", outcome.error?.stack);
  assert.equal(calls, 1);
  for (const id of ["smart", "model"]) {
    assert.equal(h.get(id).data.status, "complete");
    assert.equal(h.get(id).data.assistantRequestId, "");
  }
  assert.equal(h.get("smart").data.assistantBusy, false);
  assert.equal(h.get("smart").data.assistantImages.at(-1).url, "/outputs/revised-edit.png");
});

test("refresh clears the abandoned model lock while preserving the accepted edit and revised prompt", () => {
  const node = assistantNode({ resultText: revisionReply.prompt, assistantProposal: "",
    assistantImages: [{ id: "edited", type: "image", url: "/outputs/accepted-edit.png", editDescription: "Change their outfits" }],
    assistantSelectedImageId: "edited" });
  const target = { ...revisionTarget, data: { ...revisionTarget.data, status: "running", assistantRequestId: "abandoned", resultUrl: "/outputs/previous.png" } };
  const graph = editor.normalizeEditorGraph(...roundtrip([[node, target], [wire("smart", "model", "promptIn")], []]));
  const restored = graph.nodes.find(item => item.id === "smart"), model = graph.nodes.find(item => item.id === "model");
  assert.equal(restored.data.resultText, revisionReply.prompt);
  assert.deepEqual(restored.data.assistantImages, node.data.assistantImages);
  assert.equal(model.data.assistantRequestId, "");
  assert.notEqual(model.data.status, "running");
  assert.equal(model.data.resultUrl, target.data.resultUrl);
});
test("one chat send automatically revises the selected image once, even with manual output publishing", async () => {
  for (const assistantAutoPublish of [true, false]) {
    const node = assistantNode({ assistantProposal: "", assistantAutoPublish });
    const images = [], chats = [];
    const h = coordinator([node, revisionTarget], [wire("smart", "model", "promptIn")], {
      runAssistantConversation: async request => { chats.push(request); return revisionReply; },
      runImageModelGeneration: async request => { images.push(request); return [{ type: "image", url: "/outputs/revision.png" }]; }
    });
    const outcome = await h.run(h.get("smart"), "assistant-chat");
    assert.equal(outcome.status, "complete", outcome.error?.stack);
    assert.equal(chats.length, 1); assert.equal(chats[0].canRevise, true);
    assert.equal(images.length, 1, "An automatic revision never inherits a multi-image batch");
    assert.match(images[0].prompt, /Change only the jacket to blue/);
    assert.equal(images[0].imagePromptItems[0].url, node.data.assistantImages[0].url);
    const data = h.get("smart").data;
    assert.equal(data.assistantImages.length, 2);
    assert.equal(data.assistantImages.at(-1).parentImageId, "version-1");
    assert.equal(data.assistantConversation.at(-1).imageUrl, "/outputs/revision.png");
    assert.equal(data.resultText, assistantAutoPublish ? revisionReply.prompt : node.data.resultText);
    assert.equal(data.assistantUseResult, undefined, "Temporary revision source must not change manual settings");
    assert.equal(data.assistantRequestId, ""); assert.equal(data.assistantBusy, false);
  }
});

for (const mode of ["discussion", "description", "legacy", "disabled", "no-source", "no-target", "changed-source", "changed-output", "disconnected"]) {
  test(`chat does not automatically generate for ${mode}`, async () => {
    const node = assistantNode({ assistantProposal: "", ...(mode === "disabled" ? { assistantAutoRevise: false } : {}),
      ...(mode === "no-source" ? { assistantImages: [] } : {}) });
    let h;
    h = coordinator([node, revisionTarget], mode === "no-target" ? [] : [wire("smart", "model", "promptIn")], {
      runAssistantConversation: async () => {
        if (mode === "changed-source") h.get("smart").data.assistantImages = [{ id: "different", url: "/outputs/other.png" }];
        if (mode === "changed-output") h.get("smart").data.resultText = "Newer local prompt";
        if (mode === "disconnected") h.get("smart").data.assistantTargetId = "removed";
        const reply = { ...revisionReply };
        if (mode === "legacy") delete reply.imageAction;
        if (["discussion", "description"].includes(mode)) reply.imageAction = "none";
        if (mode === "discussion") reply.prompt = "";
        return reply;
      }
    });
    const result = await h.run(h.get("smart"), "assistant-chat");
    assert.equal(result.status, mode === "changed-source" ? "error" : "complete", result.error?.stack);
    assert.equal(h.get("smart").data.assistantRequestId, "");
  });
}

test("automatic revision failure keeps the reply and prior image without retrying", async () => {
  let calls = 0;
  const h = coordinator([assistantNode({ assistantProposal: "" }), revisionTarget], [wire("smart", "model", "promptIn")], {
    runAssistantConversation: async () => revisionReply,
    runImageModelGeneration: async () => { calls++; throw new Error("Uncertain provider response"); }
  });
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "error");
  assert.equal(calls, 1);
  assert.equal(h.get("smart").data.assistantConversation.at(-1).content, revisionReply.reply);
  assert.equal(h.get("smart").data.assistantImages.length, 1);
  assert.equal(h.get("smart").data.assistantBusy, false);
});

const generateReply = { reply: "I will create a new image.", prompt: "A futuristic glass pavilion at sunrise.", brief: "", imageAction: "generate", imageJobs: [] };

const addedControls = [
  { target: "camera1", field: "typePreset", value: "Low Angle", quote: "low angle" },
  { target: "camera1", field: "lensPreset", value: "35mm", quote: "35mm" },
  { target: "style1", field: "stylePreset", value: "Anime", quote: "Anime" },
  { target: "style1", field: "gradePreset", value: "Warm Grade", quote: "warm grade" }
];
const newControlsMessage = "Change the camera to low angle and 35mm, set the style to Anime with a warm grade.";

const newChat = (message, data = {}) => assistantNode({ assistantMessage: message, assistantProposal: "", assistantImages: [], assistantSelectedImageId: "", ...data });
const newt = { id: "private-agent", type: "myNewt", canvasId: "other", data: { favoriteImageModel: "Nano Banana 3" } };
const chatModels = ["Nano Banana Pro", "Nano Banana 3", "Seedream 5.5"];

test("Chat creates the Favorite, Camera and Style in one Undo and renders the first image from the new wires", async t => {
  const chat = newChat(newControlsMessage + " Set resolution to 4K and generate an image of a pavilion.");
  const renders = [], snapshots = [];
  t.mock.method(nodeApi, "assistantChat", async request => ({
    response: { ok: true },
    data: await processAssistantConversation(request, { runTextLlm: async ({ prompt, systemPrompt }) => {
      const input = JSON.parse(prompt.split("\n\n").at(-1));
      assert.equal(input.workspace.imageTarget, "onRequest");
      assert.deepEqual(input.workspace.destinations, []);
      assert.equal(input.abilities.generate, true);
      assert.match(systemPrompt, /onRequest/);
      assert.doesNotMatch(prompt, /private-agent/);
      assert.equal(input.generationContext.settings.targets.image.current.model, "Nano Banana 3");
      assert.equal(h.nodesRef.current.length, 2);
      assert.equal(h.edgesRef.current.length, 0);
      return { text: JSON.stringify({ ...generateReply, settingChanges: [...addedControls,
        { target: "image", field: "resolution", value: "4K", quote: "resolution to 4K" }] }) };
    } })
  }));
  const h = coordinator([chat, newt], [], {
    enabledImageModels: chatModels, runAssistantConversation, deferUpdates: true,
    pushUndoSnapshot: (owner, nodes) => snapshots.push({ owner, nodes, edges: h.edgesRef.current }),
    runImageModelGeneration: async request => { renders.push(request); return [{ type: "image", url: "/outputs/first.png" }]; }
  });
  const result = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(result.status, "complete", result.error?.stack);
  h.flushUpdates();
  assert.deepEqual(snapshots, [{ owner: "canvas", nodes: [chat, newt], edges: [] }]);
  assert.equal(renders.length, 1);
  assert.equal(renders[0].node.data.model, "Nano Banana 3");
  assert.equal(renders[0].node.data.resolution, "4K");
  assert.match(renders[0].prompt, /35mm.*low angle/is);
  assert.match(renders[0].prompt, /Stylized anime illustration/i);
  const model = h.get(renders[0].node.id);
  assert.equal(model.data.title, "Image Model");
  assert.equal(model.canvasId, chat.canvasId);
  assert.ok(model.x > editor.estimatedNodeRect(chat).right);
  assert.equal(model.data.resultUrl, "/outputs/first.png");
  assert.equal(h.get("smart").data.assistantImages[0].targetId, model.id);
  assert.equal(h.edgesRef.current.length, 3);
  const restored = editor.normalizeEditorGraph(...roundtrip([h.nodesRef.current, h.edgesRef.current, []]));
  const inputs = editor.buildIncomingByNode(restored.nodes, restored.edges)[model.id];
  assert.equal(inputs.promptIn[0].source.id, chat.id);
  assert.equal(inputs.promptIn[0].edge.color, editor.getNodeConfig("text").output[0].color);
  assert.equal(inputs.cameraIn.length, 1);
  assert.equal(inputs.styleIn.length, 1);
});

for (const [message, expected] of [
  ["Generate an image of a pavilion", "Nano Banana Pro"],
  ["Use Seedream 5.5 to create an image of a pavilion", "Seedream 5.5"],
  ["", "Nano Banana 3"]
]) test("Chat creates one model and reuses it: " + (message || "direct Prompt arrow"), async () => {
  const calls = [];
  const h = coordinator([newChat(message), ...(expected === "Nano Banana Pro" ? [] : [newt])], [], {
    enabledImageModels: chatModels,
    runAssistantConversation: async () => generateReply,
    runImageModelGeneration: async request => { calls.push(request.node); return [{ type: "image", url: `/outputs/${calls.length}.png` }]; }
  });
  const run = () => h.run(h.get("smart"), message ? "assistant-chat" : "assistant-generate-prompt");
  const first = await run();
  assert.equal(first.status, "complete", first.error?.stack);
  h.get("smart").data.assistantMessage = message ? "Generate another image" : "";
  const second = await run();
  assert.equal(second.status, "complete", second.error?.stack);
  assert.deepEqual(calls.map(node => node.data.model), [expected, expected]);
  assert.equal(calls[0].id, calls[1].id);
  assert.equal(h.edgesRef.current.length, 1);
  assert.equal(h.get(calls[0].id).data.resultItems.length, 2);
});

for (const mode of ["clarification", "help", "prompt", "disabled", "muted", "locked", "stale", "unavailable", "provider", "rewired", "favorite changed", "context changed", "invalid settings"]) {
  test("Chat does not create a model or render for " + mode, async () => {
    const chat = newChat(({ help: "How do I generate an image?", prompt: "Write a prompt to generate an image" })[mode] || "Generate an image of a pavilion", {
      assistantGenerateImages: mode !== "disabled", assistantTargetId: mode === "stale" ? "deleted" : ""
    });
    const muted = { ...revisionTarget, data: { ...revisionTarget.data, nodeDisabled: true } };
    let renders = 0, snapshots = 0;
    const h = coordinator([chat, newt, muted], mode === "muted" ? [controlWires[0]] : [], {
      enabledImageModels: mode === "unavailable" ? ["Nano Banana Pro"] : chatModels,
      generationProvider: mode === "provider" ? "atlas" : "fal",
      groupView: { lockedIds: new Set(mode === "locked" ? [chat.id] : []) },
      pushUndoSnapshot: () => snapshots++,
      runAssistantConversation: async request => {
        if (mode === "rewired") h.edgesRef.current.push(controlWires[0]);
        if (mode === "favorite changed") h.get(newt.id).data.favoriteImageModel = "Seedream 5.5";
        if (mode === "context changed") h.get("smart").data.text = "Keep the original scene.";
        if (mode === "clarification") return { reply: "Which location?", prompt: "", brief: "", imageAction: "none" };
        if (mode === "invalid settings") return { ...generateReply, settingChanges: addedControls };
        return generateReply;
      },
      runImageModelGeneration: async () => { renders++; return []; }
    });
    const result = await h.run(h.get("smart"), "assistant-chat");
    assert.equal(result.status, mode === "clarification" ? "complete" : "error");
    assert.equal(h.nodesRef.current.length, 3);
    assert.equal(h.edgesRef.current.length, ["muted", "rewired"].includes(mode) ? 1 : 0);
    assert.equal(renders, 0);
    assert.equal(snapshots, 0);
    assert.equal(h.get("smart").data.assistantRequestId || "", "");
  });
}

for (const render of [false, true]) test("Chat creates one Camera and Style on the selected model, persists, then reuses them" + (render ? " with an immediate render" : ""), async t => {
  const target = { ...revisionTarget, canvasId: "canvas", x: 1250, y: 20 };
  const other = { ...target, id: "other", x: 1900 };
  const original = assistantNode({ assistantTargetId: "model", assistantMessage: newControlsMessage + (render ? " Regenerate." : ""), assistantProposal: "" });
  const wires = [controlWires[0], wire("smart", "other", "promptIn")];
  const snapshots = [], renders = [];
  t.mock.method(nodeApi, "assistantChat", async request => {
    const { targets } = request.generationContext.settings;
    assert.equal(targets.camera1.create, snapshots.length ? undefined : true);
    assert.equal(targets.style1.create, snapshots.length ? undefined : true);
    assert.equal(targets.character1, undefined);
    if (!snapshots.length) {
      assert.ok(!targets.style1.options.gradePreset.includes("Custom"));
      assert.ok(!targets.camera1.options.shotPreset.includes("None"));
    }
    const settingChanges = snapshots.length ? [{ target: "camera1", field: "typePreset", value: "High Angle", quote: "high angle" }] : addedControls;
    return { response: { ok: true }, data: { ...(render && !snapshots.length ? revisionReply : { reply: "OK", prompt: "", brief: "", imageAction: "none" }), settingChanges } };
  });
  const h = coordinator([original, target, other], wires, {
    runAssistantConversation,
    pushUndoSnapshot: (owner, nodes) => snapshots.push({ nodes, edges: h.edgesRef.current }),
    runImageModelGeneration: async request => { renders.push(request); return [{ url: "/outputs/mocked.png", type: "image" }]; }
  });
  const run = () => h.run(h.get("smart"), "assistant-chat");
  const result = await run();
  assert.equal(result.status, "complete", result.error?.stack);
  assert.deepEqual(snapshots, [{ nodes: [original, target, other], edges: wires }]);
  assert.equal(h.nodesRef.current.length, 5);
  assert.equal(h.edgesRef.current.length, 4);
  const [camera, style] = h.nodesRef.current.slice(3);
  assert.equal(camera.data.title, "Camera");
  assert.equal(camera.data.lensPreset, "35mm");
  assert.equal(camera.data.typePreset, "Low Angle");
  assert.equal(style.data.title, "Style");
  assert.equal(style.data.stylePreset, "Anime");
  assert.equal(style.data.gradePreset, "Warm Grade");
  assert.equal(style.data.styleGradeVersion, 1);
  assert.ok(camera.x < target.x && style.x < target.x);
  assert.ok(editor.estimatedNodeRect(camera).bottom <= style.y);
  for (const node of [camera, style]) {
    assert.equal(node.canvasId, "canvas");
    const edge = h.edgesRef.current.find(e => e.from.nodeId === node.id);
    assert.deepEqual(edge.to, { nodeId: target.id, port: node.type + "In" });
    assert.equal(edge.from.port, node.type + "Out");
    assert.equal(edge.color, editor.getNodeConfig(node.type).output[0].color);
    assert.equal(validate(edge.from, edge.to, h.nodesRef.current), "");
  }
  const restored = editor.normalizeEditorGraph(...roundtrip([h.nodesRef.current, h.edgesRef.current, []]));
  const inputs = editor.buildIncomingByNode(restored.nodes, restored.edges);
  assert.equal(inputs.model.cameraIn[0].source.id, camera.id);
  assert.equal(inputs.model.styleIn[0].source.id, style.id);
  assert.equal(inputs.other.cameraIn, undefined);
  assert.equal(renders.length, render ? 1 : 0);
  if (render) {
    assert.match(renders[0].prompt, /35mm.*low angle/is);
    assert.match(renders[0].prompt, /Stylized anime illustration/i);
  } else {
    assert.match(h.get("smart").data.assistantConversation.at(-1).content, /Created and connected Camera and Style/);
    assert.equal(h.get("smart").data.resultText, original.data.resultText);
  }
  h.get("smart").data.assistantMessage = "Change to a high angle";
  assert.equal((await run()).status, "complete");
  assert.equal(h.nodesRef.current.length, 5);
  assert.equal(h.edgesRef.current.length, 4);
  assert.equal(h.get(camera.id).data.typePreset, "High Angle");
  assert.equal(h.get(camera.id).data.lensPreset, "35mm");
});

for (const state of ["locked", "disabled", "attached during chat", "invalid preset", "description"]) test("Chat won't create duplicate or unauthorized controls: " + state, async () => {
  const camera = cameraNode();
  if (state === "disabled") camera.data.nodeDisabled = true;
  const wired = ["locked", "disabled"].includes(state);
  const message = state === "description" ? "A low angle 35mm portrait, Anime with a warm grade" : newControlsMessage;
  const h = coordinator([assistantNode({ assistantMessage: message }), revisionTarget, camera], controlWires.slice(0, wired ? 2 : 1), {
    groupView: { lockedIds: new Set(state === "locked" ? ["camera"] : []) },
    runAssistantConversation: async request => {
      assert.equal(request.generationContext.settings.targets.camera1?.create, wired ? undefined : true);
      if (state === "attached during chat") h.edgesRef.current = controlWires.slice(0, 2);
      const changes = roundtrip(addedControls);
      if (state === "invalid preset") changes[3].value = "Custom";
      return { reply: "OK", prompt: "", brief: "", imageAction: "none", settingChanges: changes };
    }
  });
  const result = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(result.status, "error");
  assert.equal(h.nodesRef.current.length, 3);
  assert.deepEqual(h.get("camera"), camera);
  assert.deepEqual(h.edgesRef.current, controlWires.slice(0, wired || state === "attached during chat" ? 2 : 1));
});

for (const provider of ["fal", "krea", "atlas"]) test("Chat switches model and validates destination options on " + provider, async t => {
  const sunburst = "OpenAI Image 2.6 Sunburst";
  const message = "Use Sunburst with max quality and 4K" + (provider === "krea" ? "" : ", low planning and a transparent background");
  const node = assistantNode({ assistantMessage: message });
  const changes = [
    { target: "image", field: "quality", value: "max", quote: "max quality" },
    { target: "image", field: "resolution", value: "4K", quote: "4K" },
    { target: "image", field: "model", value: sunburst, quote: "Sunburst" }
  ];
  if (provider !== "krea") changes.push({ target: "image", field: "planningEffort", value: "low", quote: "low planning" },
    { target: "image", field: "background", value: "transparent", quote: "transparent background" });
  t.mock.method(nodeApi, "assistantChat", async request => {
    const { models } = request.generationContext.settings;
    assert.ok(models[sunburst].quality.includes("max"));
    assert.equal(!!models[sunburst].planningEffort, provider !== "krea");
    assert.equal(!!models[sunburst].background, provider !== "krea");
    assert.equal(!!models["Nano Banana 3"]?.thinkingLevel, provider !== "atlas");
    assert.equal(!!models["Seedream 5.5"], provider !== "krea");
    assert.equal(request.abilities.generate, false);
    return { response: { ok: true }, data: { ...generateReply, settingChanges: changes } };
  });
  const h = coordinator([node, revisionTarget], [controlWires[0]], {
    enabledImageModels: ["Nano Banana Pro", "Nano Banana 3", sunburst, "Seedream 5.5"],
    generationProvider: provider, runAssistantConversation
  });
  const result = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(result.status, "complete", result.error?.stack);
  for (const { field, value } of changes) assert.equal(h.get("model").data[field], value);
  assert.equal(h.get("smart").data.resultText, node.data.resultText);
});

const settingsMessage = "Set 4K, 9:16 and 3 generations. Use a wide shot, 35mm low angle, Anime style, warm grade and put @Alex in sheet 2.";
const settingsReply = { reply: "Settings", imageAction: "none", prompt: "", brief: "", imageJobs: [], settingChanges: [
  ["image", "resolution", "4K"], ["image", "aspectRatio", "9:16"], ["image", "batchCount", "3"],
  ["camera1", "shotPreset", "WS"], ["camera1", "lensPreset", "35mm"], ["camera1", "typePreset", "Low Angle"],
  ["style1", "stylePreset", "Anime"], ["style1", "gradePreset", "Warm Grade"], ["character1", "sheet", "Sheet 2: Custom character sheet"]
].map(([target, field, value]) => ({ target, field, value, quote: settingsMessage })) };

for (const render of [false, true]) test("Chat updates the actual connected nodes together " + (render ? "before one revision" : "without publishing or rendering"), async () => {
  const message = settingsMessage + (render ? " Regenerate." : "");
  const original = assistantNode({ assistantMessage: message, assistantProposal: "" });
  const snapshots = [], renders = [];
  const other = { ...revisionTarget, id: "other" };
  original.data.assistantTargetId = "model";
  const h = coordinator([original, revisionTarget, cameraNode(), lookNode({ stylePreset: "Photography Film" }), characterNode(),
    characterNode("jo", "Jo"), other], [...controlWires.filter(edge => edge.from.nodeId !== "board"), lookWires[1],
    wire("jo", "model", "characterIn", "characterOut"), wire("smart", "other", "promptIn")], {
    pushUndoSnapshot: (owner, nodes) => snapshots.push(nodes),
    resolveImageModelAspectRatio: async node => node.data.aspectRatio,
    runAssistantConversation: async ({ generationContext }) => {
      const { settings } = generationContext;
      assert.equal(settings.targets.character1.tag, "@Alex");
      assert.ok(settings.targets.character1.options.sheet.includes(settingsReply.settingChanges.at(-1).value));
      assert.doesNotMatch(JSON.stringify(settings), /uploads|outputs|custom:first/);
      return render ? { ...revisionReply, settingChanges: settingsReply.settingChanges } : settingsReply;
    },
    runImageModelGeneration: async input => { renders.push(input); return [{ url: "/outputs/new.png", type: "image" }]; }
  });
  const result = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(result.status, "complete", result.error?.stack);
  assert.equal(snapshots.length, 1);
  assert.deepEqual(snapshots[0][0].data, original.data);
  assert.equal(snapshots[0][1].data.batchCount, 6);
  assert.equal(h.get("model").data.batchCount, "3");
  assert.equal(h.get("model").data.resolution, "4K");
  assert.equal(h.get("model").data.aspectRatio, "9:16");
  assert.deepEqual(h.get("other").data, other.data);
  assert.deepEqual(h.get("camera").data, { shotPreset: "WS", lensPreset: "35mm", typePreset: "Low Angle" });
  assert.equal(h.get("look").data.stylePreset, "Anime");
  assert.equal(h.get("look").data.gradePreset, "Warm Grade");
  assert.equal(h.get("alex").data.activeCharacterSheetId, "custom:second");
  assert.equal(h.get("alex").data.resultUrl, "/uploads/alex-second.png");
  assert.equal(h.get("jo").data.activeCharacterSheetId, "custom:first");
  assert.equal(renders.length, render ? 1 : 0);
  if (render) {
    assert.equal(renders[0].aspectRatio, "9:16");
    assert.equal(renders[0].node.data.resolution, "4K");
    assert.match(renders[0].prompt, /wide shot.*35mm.*low angle/is);
    assert.ok(renders[0].imagePromptItems.some(item => item.url === "/uploads/alex-second.png"));
    assert.ok(!renders[0].imagePromptItems.some(item => item.url === "/uploads/alex-first.png"));
  } else {
    const data = h.get("smart").data;
    assert.equal(data.resultText, original.data.resultText);
    assert.equal(data.assistantBrief, original.data.assistantBrief);
    assert.deepEqual(data.assistantImages, original.data.assistantImages);
    assert.match(data.assistantConversation.at(-1).content, /4K.*35mm.*@Alex Sheet 2/);
    assert.equal(data.assistantConversation.at(-2).imageUrl, undefined);
  }
});

for (const scenario of ["lock", "busy", "rewire", "manual", "unsupported", "disconnect", "unrelated"]) test("Chat never partially applies settings: " + scenario, async () => {
  const groupView = { lockedIds: new Set() };
  const node = assistantNode({ assistantMessage: "Use Seedream 5.5 and change the lens to 35mm and set 2K" });
  const h = coordinator([node, revisionTarget, cameraNode()], controlWires.slice(0, 2), {
    groupView, enabledImageModels: ["Nano Banana Pro", "Seedream 5.5"],
    runAssistantConversation: async () => {
      if (scenario === "lock") groupView.lockedIds.add("camera");
      if (scenario === "busy") h.get("model").data.status = "running";
      if (scenario === "rewire") h.edgesRef.current = controlWires.slice(0, 1);
      if (scenario === "manual") h.get("model").data.resolution = "1K";
      const changes = [{ target: "image", field: "resolution", value: scenario === "unsupported" ? "4K" : "2K", quote: "set 2K" },
        { target: scenario === "unrelated" ? "camera2" : "camera1", field: "lensPreset", value: "35mm", quote: "lens to 35mm" }];
      if (scenario === "disconnect") changes.splice(1, 1, ...["shotPreset", "lensPreset", "typePreset"].map(field =>
        ({ target: "camera1", field, value: "None", quote: "lens to 35mm" })));
      return { ...settingsReply, settingChanges: changes };
    }
  });
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "error");
  assert.equal(h.get("model").data.model, "Nano Banana Pro");
  assert.equal(h.get("model").data.resolution, scenario === "manual" ? "1K" : undefined);
  assert.deepEqual(h.get("camera").data, cameraNode().data);
  assert.equal(h.get("smart").data.assistantMessage, node.data.assistantMessage);
});

for (const standalone of [true, false]) test("dictation switches the actual attached Image Model " + (standalone ? "without billing" : "before chat and rendering"), async () => {
  const target = { ...revisionTarget, data: { model: "Nano Banana 3", aspectRatio: "16:9", resolution: "1K", batchCount: "1" } };
  const node = assistantNode({ assistantMessage: "", assistantProposal: "" });
  const request = "Create a completely new image, something totally different";
  const voiceDraft = standalone ? "Switch to CDream 5.5." : request + ". And then let's use SeaDance 5.5 for this generation.";
  const calls = [];
  const h = coordinator([node, target], [wire("smart", "model", "promptIn")], {
    enabledImageModels: ["Nano Banana 3", "Seedream 5.5"],
    runAssistantConversation: async input => {
      calls.push("chat");
      assert.equal(input.node.data.assistantMessage, request);
      assert.equal(input.workspace.destinations.find(item => item.selected).settings.model, "Seedream 5.5");
      return { ...generateReply, freshImage: true };
    },
    runImageModelGeneration: async input => {
      calls.push(input.node.data.model);
      return [{ url: "/outputs/new.png", type: "image" }];
    }
  });
  const result = await h.run(h.get("smart"), "assistant-chat", voiceDraft);
  assert.equal(result.status, "complete", result.error?.stack);
  assert.equal(h.get("model").data.model, "Seedream 5.5");
  assert.deepEqual(calls, standalone ? [] : ["chat", "Seedream 5.5"]);
  const data = h.get("smart").data;
  assert.equal(data.assistantConversation.findLast(turn => turn.role === "user").content, voiceDraft);
  if (standalone) {
    assert.equal(data.resultText, node.data.resultText);
    assert.deepEqual(data.assistantImages, node.data.assistantImages);
  } else assert.equal(data.assistantImages.at(-1).model, "Seedream 5.5");
});

for (const hasImage of [false, true]) test(`chat generates one new image with prior result=${hasImage}, without reusing old pixels`, async () => {
  const node = assistantNode({ assistantProposal: "", assistantImages: hasImage ? assistantNode().data.assistantImages : [],
    assistantSelectedImageId: hasImage ? "version-1" : "", assistantMessage: "A futuristic glass pavilion at sunrise." });
  const reference = { id: "ref", type: "image", data: { resultUrl: "/uploads/reference.png" } };
  const calls = [];
  const h = coordinator([node, revisionTarget, reference], [wire("smart", "model", "promptIn"), wire("ref", "model", "imagePromptIn", "imageOut")], {
    runAssistantConversation: async request => { assert.equal(request.canGenerate, true); return generateReply; },
    runImageModelGeneration: async request => { calls.push(request); return [{ url: "/outputs/new.png", type: "image" }]; }
  });
  const result = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(result.status, "complete", result.error?.stack);
  assert.equal(calls.length, 1, "A single-image chat request cannot inherit the model's six-image batch");
  assert.match(calls[0].prompt, /futuristic glass pavilion/);
  assert.doesNotMatch(calls[0].prompt, /Edit the selected generated image/);
  assert.deepEqual(calls[0].imagePromptItems.map(item => item.url), ["/uploads/reference.png"]);
  assert.equal(h.get("smart").data.assistantImages.at(-1).parentImageId, undefined);
  assert.equal(h.get("smart").data.assistantConversation.at(-1).imageUrl, "/outputs/new.png");
  assert.equal(h.get("model").data.resultUrl, "/outputs/new.png");
  assert.equal(editor.assistantLinkedImages(h.get("smart"), [h.get("model")]).selected.url, "/outputs/new.png");
});

test("the empty-composer arrow generates exact Prompt output without another LLM call", async () => {
  const node = assistantNode({ assistantMessage: "", assistantProposal: "", assistantUseResult: true, resultText: "My authored image prompt" });
  const target = { ...revisionTarget, data: { ...revisionTarget.data, batchCount: 2 } };
  const calls = [];
  const h = coordinator([node, target], [wire("smart", "model", "promptIn")], {
    runImageModelGeneration: async request => { calls.push(request); return [{ url: `/outputs/direct-${request.index}.png`, type: "image" }]; }
  });
  const result = await h.run(h.get("smart"), "assistant-generate-prompt");
  assert.equal(result.status, "complete", result.error?.stack);
  assert.equal(calls.length, 2);
  for (const request of calls) {
    assert.match(request.prompt, /My authored image prompt/);
    assert.doesNotMatch(request.prompt, /Edit the selected/);
    assert.deepEqual(request.imagePromptItems, []);
  }
  assert.equal(h.get("smart").data.resultText, "My authored image prompt");
  assert.equal(h.get("smart").data.assistantUseResult, true, "Temporary source mode does not overwrite a saved setting");
  assert.ok(h.get("smart").data.assistantConversation.some(turn => turn.role === "user" && turn.prompt === "My authored image prompt"));
});

for (const mode of ["disabled", "propose-off", "no-target", "changed-target", "changed-prompt", "changed-settings", "changed-input"]) {
  test(`fresh chat generation blocks paid work for ${mode}`, async () => {
    const node = assistantNode({ assistantProposal: "", ...(mode === "disabled" ? { assistantGenerateImages: false } : {}),
      ...(mode === "propose-off" ? { assistantProposePrompt: false } : {}) });
    let h;
    h = coordinator([node, revisionTarget], mode === "no-target" ? [] : [wire("smart", "model", "promptIn")], {
      runAssistantConversation: async () => {
        if (mode === "changed-target") h.get("smart").data.assistantTargetId = "missing";
        if (mode === "changed-prompt") h.get("smart").data.resultText = "Newer prompt";
        if (mode === "changed-settings") h.get("model").data.resolution = "4K";
        if (mode === "changed-input") h.edgesRef.current.push(wire("missing", "model", "imagePromptIn", "imageOut"));
        return generateReply;
      }
    });
    assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "error");
    assert.equal(h.get("smart").data.assistantRequestId, "");
    assert.equal(h.get("smart").data.assistantBusy, false);
  });
}

for (const action of ["assistant-chat", "assistant-generate-prompt"]) test(`generation rechecks model settings after aspect resolution: ${action}`, async () => {
  let h;
  h = coordinator([assistantNode({ assistantProposal: "" }), revisionTarget], [wire("smart", "model", "promptIn")], {
    runAssistantConversation: async () => generateReply,
    resolveImageModelAspectRatio: async () => { h.get("model").data.resolution = "4K"; return "1:1"; }
  });
  assert.equal((await h.run(h.get("smart"), action)).status, "error");
  assert.equal(h.get("model").data.assistantRequestId, "");
});

test("externally generated images become conversation/revision sources without copying the whole gallery", async () => {
  const node = assistantNode({ assistantProposal: "", assistantImages: [], assistantSelectedImageId: "" });
  const target = { ...revisionTarget, data: { ...revisionTarget.data,
    resultUrl: "/outputs/external-2.png", resultItems: [1, 2, 3].map(index => ({ url: `/outputs/external-${index}.png`, type: "image" })) } };
  const h = coordinator([node, target], [wire("smart", "model", "promptIn")], {
    runAssistantConversation: async request => {
      assert.equal(request.canRevise, true);
      assert.equal(request.node.data.assistantImages.length, 1);
      assert.equal(editor.assistantSelectedImage(request.node.data).url, "/outputs/external-2.png");
      return revisionReply;
    },
    runImageModelGeneration: async request => {
      assert.equal(request.imagePromptItems[0].url, "/outputs/external-2.png");
      return [{ type: "image", url: "/outputs/revised-external.png" }];
    }
  });
  const result = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(result.status, "complete", result.error?.stack);
  assert.equal(h.get("smart").data.assistantImages.length, 2);
  assert.equal(editor.assistantLinkedImages(h.get("smart"), [h.get("model")]).images.length, 4);
  assert.equal(h.get("smart").data.assistantConversation.at(-3).imageUrl, "/outputs/external-2.png");
});

for (const timing of ["chat", "aspect"]) test(`editing Context during ${timing} stops a stale selected-image revision`, async () => {
  let submissions = 0;
  const h = coordinator([assistantNode({ assistantProposal: "" }), revisionTarget], [wire("smart", "model", "promptIn")], {
    runAssistantConversation: async () => {
      if (timing === "chat") h.get("smart").data.text = "Keep the original colors.";
      return revisionReply;
    },
    resolveImageModelAspectRatio: async () => {
      if (timing === "aspect") h.get("smart").data.assistantBrief = "Use muted colors.";
      return "1:1";
    },
    runImageModelGeneration: async () => { submissions++; return []; }
  });
  const outcome = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(outcome.status, "error");
  assert.match(outcome.error.message, /Context changed/);
  assert.equal(submissions, 0);
  const data = h.get("smart").data;
  assert.equal(data.assistantRequestId, "");
  if (timing === "chat") {
    assert.equal(data.text, "Keep the original colors.");
    assert.equal(data.resultText, "Approved prompt");
    assert.equal(data.assistantMessage, "Make it blue");
  } else assert.equal(data.assistantBrief, "Use muted colors.");
});

for (const timing of ["chat", "aspect"]) test(`a connected model selection change during ${timing} blocks a stale revision`, async () => {
  const node = assistantNode({ assistantProposal: "", assistantImages: [], assistantSelectedImageId: "" });
  const target = { ...revisionTarget, data: { ...revisionTarget.data, resultUrl: "/outputs/one.png",
    resultItems: [{ type: "image", url: "/outputs/one.png" }, { type: "image", url: "/outputs/two.png" }] } };
  let h;
  h = coordinator([node, target], [wire("smart", "model", "promptIn")], {
    runAssistantConversation: async () => { if (timing === "chat") h.get("model").data.resultUrl = "/outputs/two.png"; return revisionReply; },
    resolveImageModelAspectRatio: async () => { if (timing === "aspect") h.get("model").data.resultUrl = "/outputs/two.png"; return "1:1"; }
  });
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "error");
  assert.equal(h.get("model").data.resultUrl, "/outputs/two.png");
});

const setReply = { reply: "I will create three distinct portraits.", prompt: "", brief: "Keep identities and outfits consistent.", imageAction: "create_set",
  imageJobs: ["Alex", "Sam", "Chris"].map(name => ({ label: `${name} close-up`, prompt: `Solo close-up of @${name}, no other people, preserve wardrobe and lighting.` })) };

test("Chat uses newly connected Camera and Style for every shot in the same image set", async () => {
  const node = assistantNode({ assistantMessage: newControlsMessage + " Create three separate portraits.", assistantProposal: "" });
  const target = { ...revisionTarget, canvasId: "canvas", x: 1250, y: 20 };
  const prompts = [];
  const h = coordinator([node, target], [controlWires[0]], {
    runAssistantConversation: async () => ({ ...setReply, settingChanges: addedControls }),
    runImageModelGeneration: async ({ prompt, index }) => {
      prompts.push(prompt);
      return [{ type: "image", url: `/outputs/portrait-${index}.png` }];
    }
  });
  const result = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(result.status, "complete", result.error?.stack);
  assert.equal(h.nodesRef.current.length, 4);
  assert.equal(h.edgesRef.current.length, 3);
  assert.equal(prompts.length, setReply.imageJobs.length);
  for (const [index, prompt] of prompts.entries()) {
    assert.ok(prompt.includes(setReply.imageJobs[index].prompt));
    assert.match(prompt, /35mm.*low angle/is);
    assert.match(prompt, /Stylized anime illustration/i);
  }
});

for (const sourceType of ["selected", "attachment", "text-only"]) test(`distinct-image set uses independent prompts and shared ${sourceType} source, not prior set outputs`, async () => {
  const node = assistantNode({ assistantMessage: "Create three separate solo portraits", assistantAutoRevise: false,
    ...(sourceType === "selected" ? {} : { assistantImages: [], assistantSelectedImageId: "", resultText: "" }) });
  const reference = { id: "reference", type: "image", data: { resultUrl: "/uploads/group.png" } };
  const preview = { id: "preview", type: "preview", data: {} };
  const edges = [wire("smart", "model", "promptIn"), wire("model", "preview", "sourceIn", "imageOut"),
    ...(sourceType === "attachment" ? [wire("reference", "smart", "imageIn", "imageOut")] : [])];
  const calls = [], chats = [];
  const h = coordinator([node, revisionTarget, reference, preview], edges, { deferUpdates: true,
    runAssistantConversation: async request => { chats.push(request); return setReply; },
    runImageModelGeneration: async request => { calls.push(request); return [{ type: "image", url: `/outputs/set-${calls.length}.png` }]; }
  });
  const outcome = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(outcome.status, "complete", outcome.error?.stack);
  h.flushUpdates();
  assert.equal(chats.length, 1); assert.equal(chats[0].canCreateSet, true);
  assert.equal(calls.length, 3, "Image Model batch setting must not multiply distinct jobs");
  assert.equal(new Set(calls.map(call => call.prompt)).size, 3);
  for (const [index, call] of calls.entries()) {
    assert.ok(call.prompt.includes(setReply.imageJobs[index].prompt));
    assert.match(call.prompt, /ONE standalone image/);
    assert.deepEqual(call.imagePromptItems, calls[0].imagePromptItems, "No chaining through previous crops");
    assert.ok(!call.prompt.includes(node.data.resultText) || !node.data.resultText);
  }
  if (sourceType === "selected") assert.equal(calls[0].imagePromptItems[0].url, node.data.assistantImages[0].url);
  if (sourceType === "attachment") assert.equal(calls[0].imagePromptItems[0].url, reference.data.resultUrl);
  if (sourceType === "text-only") assert.deepEqual(calls[0].imagePromptItems, []);
  const data = h.get("smart").data;
  assert.equal(data.resultText, node.data.resultText, "Distinct prompts do not overwrite the wired single-prompt output");
  assert.equal(data.assistantProposal, node.data.assistantProposal, "Unrelated pending prompt stays intact");
  assert.deepEqual(data.assistantImages.slice(-3).map(item => item.label), setReply.imageJobs.map(job => job.label));
  assert.equal(new Set(data.assistantImages.slice(-3).map(item => item.id)).size, 3);
  assert.equal(data.assistantSetProgress, null); assert.equal(data.assistantRequestId, "");
  assert.equal(h.get("model").data.assistantRequestId, "");
  assert.equal(h.get("preview").data.previewItemIndex, h.get("model").data.selectedResultIndex);
  assert.match(data.assistantConversation.find(turn => turn.content.includes("billed individually")).content, /Creating 3 separate images/);
});

for (const failure of ["provider", "stop", "model", "input", "context", "source", "ability", "project"]) test(`partial set preserves results and stops remaining work on ${failure}`, async () => {
  const node = assistantNode({ assistantProposal: "" }), ref = { id: "ref", type: "image", data: { resultUrl: "/uploads/group.png" } };
  let calls = 0, h;
  h = coordinator([node, revisionTarget, ref], [wire("smart", "model", "promptIn"), wire("ref", "smart", "imageIn", "imageOut")], {
    runAssistantConversation: async () => setReply,
    runImageModelGeneration: async () => {
      calls++;
      if (failure === "provider" && calls === 2) throw new Error("Uncertain request");
      if (calls === 1) {
        if (failure === "stop") h.get("smart").data.assistantSetStop = true;
        if (failure === "model") h.get("model").data.resolution = "4K";
        if (failure === "input") h.get("ref").data.resultUrl = "/uploads/different.png";
        if (failure === "context") h.get("smart").data.assistantBrief = "A different direction.";
        if (failure === "source") {
          h.get("smart").data.assistantImages = [...h.get("smart").data.assistantImages, { id: "new-selection", url: "/outputs/elsewhere.png" }];
          h.get("smart").data.assistantSelectedImageId = "new-selection";
        }
        if (failure === "ability") h.get("smart").data.assistantImageSets = false;
        if (failure === "project") h.scope.current = "different";
      }
      return [{ type: "image", url: `/outputs/set-${calls}.png` }];
    }
  });
  const result = await h.run(h.get("smart"), "assistant-chat");
  assert.equal(result.status, "error"); assert.equal(calls, failure === "provider" ? 2 : 1);
  if (failure === "project") assert.equal(h.get("smart").data.assistantImages.length, 1);
  else {
    assert.ok(h.get("smart").data.assistantImages.some(item => item.url === "/outputs/set-1.png"));
    assert.match(h.get("smart").data.error, /1 of 3 images saved/);
    assert.equal(h.get("smart").data.assistantBusy, false); assert.equal(h.get("model").data.assistantRequestId, "");
  }
});

test("changed set inputs during chat preserve draft and prevent every image submission", async () => {
  let h;
  h = coordinator([assistantNode(), revisionTarget], [wire("smart", "model", "promptIn")], {
    runAssistantConversation: async () => { h.get("model").data.resolution = "4K"; return setReply; }
  });
  assert.equal((await h.run(h.get("smart"), "assistant-chat")).status, "error");
  assert.equal(h.get("smart").data.assistantMessage, "Make it blue");
  assert.equal(h.get("smart").data.assistantImages.length, 1);
});

test("real Advanced Edit acceptance appends an Assistant version and rejects stale project/source edits", async () => {
  const start = source.indexOf("  async function acceptAiImageEdit(");
  const fn = source.slice(start, source.indexOf("  async function applyPreviewLayoutImageEdit(", start));
  for (const invalid of ["", "project", "image", "busy", "deleted"]) {
    const original = assistantNode();
    const nodesRef = { current: invalid === "deleted" ? [] : [original] };
    if (invalid === "busy") original.data.status = "running";
    const preview = { ...original.data.assistantImages[0], onReturnToConversation() {}, editContext: {
      type: "assistantImage", nodeId: original.id, imageId: invalid === "image" ? "missing" : "version-1", scope: "original"
    } };
    let published, undo = 0;
    const deps = { ...editor, nodesRef, assistantScopeRef: { current: invalid === "project" ? "other" : "original" }, assistantRunsRef: { current: new Set() },
      crypto: { randomUUID: () => "edit-1" }, pushUndoSnapshot() { undo++; },
      setNodes(next) { nodesRef.current = next; }, edgesRef: { current: [] },
      setPreviewLightboxItem(value) { published = value; } };
    const accept = new Function(...Object.keys(deps), `${updateAssistantSource}\n${fn}; return acceptAiImageEdit;`)(...Object.values(deps));
    const action = accept(preview, { url: "/outputs/edited.png", editDescription: "Make the dress blue", editMethod: "edit", before: preview.url }, "apply");
    if (invalid) { await assert.rejects(action, /changed|removed|Wait/); assert.equal(undo, 0); continue; }
    await action;
    const data = nodesRef.current[0].data;
    assert.equal(undo, 1); assert.equal(data.assistantImages.length, 2);
    assert.equal(data.assistantImages[0].url, preview.url);
    assert.equal(data.assistantConversation.at(-1).imageUrl, "/outputs/edited.png");
    assert.match(data.assistantConversation.at(-1).content, /Advanced Edit.*Make the dress blue/);
    assert.equal(published.editContext.imageId, data.assistantSelectedImageId);
    assert.equal(published.onReturnToConversation, preview.onReturnToConversation);
    assert.equal(data.assistantImages.at(-1).before, undefined);
  }
});
