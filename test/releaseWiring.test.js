import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";
import { estimateImageRunCost, estimateVideoRunCost } from "../src/generationPricing.js";
import { isCoverageNode } from "../src/coveragePresets.js";
import { videoModelSupportsFilmDirector } from "../src/filmDirectorVideoModels.js";
import { runRunnableNodesByDependencyOrder } from "../src/nodeRunner.js";
import { batchDependencyEdges, hasBatchInputs } from "../src/batchNode.js";

const traverse = traverseModule.default;
const editor = readFileSync(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
const server = readFileSync(new URL("../server/index.js", import.meta.url), "utf8");
const trees = [editor, server].map((text) => parse(text, { sourceType: "module", plugins: ["jsx"] }));
function find(tree, type, match) {
  let result;
  traverse(tree, { [type](path) { if (match(path.node)) result = path.node; } });
  assert.ok(result, `Missing ${type}`);
  return result;
}
function evaluate(text, node, deps) {
  return new Function(...Object.keys(deps), `return (${text.slice(node.start, node.end)});`)(...Object.values(deps));
}

test("critical server and editor callbacks have their own runtime bindings", () => {
  const names = new Set(["sharp", "finiteNumber", "resolvedPromptText", "onStoryboardFrameImport"]);
  for (const tree of trees) traverse(tree, { ReferencedIdentifier(path) {
    if (names.has(path.node.name)) assert.ok(path.scope.hasBinding(path.node.name), `${path.node.name} at line ${path.node.loc.start.line} is unbound`);
  } });
  const card = find(trees[0], "FunctionDeclaration", (node) => node.id.name === "NodeCard");
  assert.match(editor.slice(card.start, card.end), /onStoryboardFrameImport=\{onStoryboardFrameImport\}/);
});

const directorPromptIssue = evaluate(editor, find(trees[0], "FunctionDeclaration", node => node.id.name === "directorPromptIssue"), {});
const videoDirectorRunIssue = evaluate(editor, find(trees[0], "FunctionDeclaration", node => node.id.name === "videoDirectorRunIssue"), {
  videoModelSupportsFilmDirector, directorPromptIssue
});

test("Run All cannot rebuild a stale Director implicitly and start the selected video", async () => {
  const director = { id: "d", type: "skillDirector", data: { resultText: "Old prompt", skillDirectorOutputStale: true } };
  const video = { id: "v", type: "videoModel", data: { model: "Seedance 2.5", prompt: "Local fallback" } };
  const nodes = [director, video];
  const edge = { from: { nodeId: "d", port: "directorOut" }, to: { nodeId: "v", port: "directorIn" } };
  const runAll = evaluate(editor, find(trees[0], "FunctionDeclaration", node => node.id.name === "runNodesByDependencyOrder"), {
    nodesRef: { current: nodes }, edgesRef: { current: [edge] }, videoModelSupportsFilmDirector, directorPromptIssue,
    runRunnableNodesByDependencyOrder, batchDependencyEdges, buildIncomingByNode: () => ({}), updateNode() {}, setSaveStatus() {},
    runNode: () => assert.fail("Neither the old plan nor the fallback prompt should run")
  });
  assert.deepEqual(await runAll(nodes), { completed: 0, failed: 1, skipped: 1 });
});

test("Newt can review connected image and video prompts without a runtime error", () => {
  const description = find(trees[0], "ObjectProperty", (node) => node.key.name === "describeRun").value;
  const connectedText = evaluate(editor, find(trees[0], "FunctionDeclaration", (node) => node.id.name === "connectedText"), {});
  const incoming = { promptIn: [{ source: { type: "plainText", data: { text: "Keep the connected scene." } } }] };
  const describeRun = evaluate(editor, description, {
    nodesRef: { current: [] }, edgesRef: { current: [] }, generationProvider: "fal", isCoverageNode,
    buildIncomingByNode: () => ({ test: incoming }), connectedText, hasBatchInputs,
    connectedImagePromptItems: () => [], imageReferenceConnectionsForModel: () => [],
    imageInstructionSourcesForModel: () => [], buildEffectiveImagePrompt: (prompt) => prompt,
    isOpenAiImage26Model: () => false, isSeedance25Model: (model) => model === "Seedance 2.5", estimateImageRunCost, estimateVideoRunCost,
    videoModelSupportsFilmDirector, videoDirectorRunIssue, connectedDirectorPackageSource: () => null, connectedDirectorPackageText: () => "",
    expandVideoDirectorPackageIncoming: (value) => value, videoModelSupportsCharacterInput: () => true,
    uniqueAssetItems: (value) => value, connectedAssetItems: () => [], connectedCharacterReferences: () => [],
    normalizeVideoGenerateAudio: (value) => value !== false, buildEffectiveVideoPrompt: (prompt) => prompt
  });
  for (const type of ["imageModel", "videoModel", "utility"]) {
    const result = describeRun({ id: "test", type, data: {
      title: "Test", model: type === "videoModel" ? "Seedance 2.0" : "Nano Banana Pro",
      utilityMode: "image", utilityImageModel: "Coverage",
      prompt: "Old node text", batchCount: "2", duration: "8 seconds", resolution: type === "videoModel" ? "720p" : "2K", aspectRatio: "16:9"
    } }, "generate");
    assert.equal(result.prompt, type === "utility" ? "Nine Standard camera-angle generations" : "Keep the connected scene.");
    assert.equal(result.count, type === "utility" ? 9 : 2);
    assert.ok(result.estimatedCost > 0);
  }
  incoming.directorIn = [{ source: { type: "skillDirector", data: { skillDirectorBuilt: false, resultText: "Previous" } } }];
  assert.throws(() => describeRun({ id: "test", type: "videoModel", data: { model: "Seedance 2.5" } }, "generate"), /Update Final Prompt/);
});

test("Storyboard frame drops pass canvas images and local files to the import callback", () => {
  const drop = find(trees[0], "FunctionDeclaration", (node) => node.id.name === "handleFrameDrop");
  for (const fromCanvas of [true, false]) {
    const calls = [];
    const node = { id: "board" }, outputItem = { type: "image", url: "/outputs/full.png" }, file = { name: "local.png" };
    const run = evaluate(editor, drop, {
      storyboardLocked: false, node,
      outputItemFromDataTransfer: () => fromCanvas ? outputItem : null,
      firstAcceptedFile: () => file,
      onStoryboardFrameImport: (...args) => calls.push(args)
    });
    run({ preventDefault() {}, stopPropagation() {}, dataTransfer: { getData: () => "", files: [file] } }, "frame-1");
    assert.deepEqual(calls, [[node, "frame-1", fromCanvas ? { outputItem } : { file }]]);
  }
});

test("Composer saved poses preserve finite signed coordinates and default invalid values", () => {
  const normalize = evaluate(server, find(trees[1], "FunctionDeclaration", (node) => node.id.name === "normalizeComposerPose"), {
    composerPoseFieldKeys: ["rotX", "rotY", "rotZ", "x", "y", "z"], safeComposerPoseFileName: (value) => value || ""
  });
  const result = normalize({ id: "saved", name: "Saved pose", rotX: -42, rotY: "90", rotZ: Infinity, x: "invalid", y: 0 });
  assert.deepEqual([result.rotX, result.rotY, result.rotZ, result.x, result.y, result.z], [-42, 90, 0, 0, 0, 0]);
  assert.equal(result.name, "Saved pose");
  assert.equal(normalize(null), null);
});
