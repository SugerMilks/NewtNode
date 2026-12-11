import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { importEditorSources, editorSavedPatch } from "../src/imageEditor.js";
import { openAiImage26Models } from "../src/openAiImage26.js";
import { rasterTextDefaults } from "../src/rasterText.js";

const source = readFileSync(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
const validation = source.slice(source.indexOf("  function getConnectionError("), source.indexOf("  function getPortPoint("));
const compiled = buildSync({ stdin: { contents: `${source}\n${validation}\nexport { getConnectionError, normalizeEditorGraph, normalizeCurrentNode, createDefaultNodeData, connectedOutputItem, previewSourceResultItems, outputPortDefinitionsForNode };`, resolveDir: fileURLToPath(new URL("../src", import.meta.url)), loader: "jsx" },
  bundle: true, write: false, platform: "node", format: "cjs", packages: "external", jsx: "automatic", define: { "import.meta.env": "{}" }, external: ["/newt-mark.png"], loader: { ".css": "empty" } });
const module = { exports: {} };
new Function("require", "module", "exports", compiled.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const editor = module.exports;
const wire = (from, to, input = "imageIn", output = "imageOut") => ({ id: `${from}-${to}-${input}`, from: { nodeId: from, port: output }, to: { nodeId: to, port: input } });
function fixture(publish = false) {
  const input = { id: "image", type: "image", data: { url: "/uploads/source.png" } };
  const { document, bindings } = importEditorSources(null, [], [{ key: "image:imageOut", label: "Source", url: input.data.url, width: 800, height: 450 }]);
  const saved = { ...document, id: "saved", items: [{ url: "/outputs/composite.png", type: "image" }] };
  const data = { ...editor.createDefaultNodeData("imageEditor", "Image Editor", 1), imageEditorDocument: document, imageEditorOriginal: document, imageEditorSources: bindings };
  return { input, node: { id: "editor", type: "imageEditor", data: { ...data, ...editorSavedPatch(data, saved, publish) } } };
}

test("Real graph supports multiple Image Editor inputs and preserves draft/published separation on restore", () => {
  const { input, node } = fixture(true), input2 = { ...input, id: "image2" }, target = { id: "model", type: "imageModel", data: {} };
  node.data.imageEditorDocument = structuredClone(node.data.imageEditorDocument); node.data.imageEditorDocument.layers[0].x = 44;
  const edges = [wire(input.id, node.id), wire(input2.id, node.id), wire(node.id, target.id, "imagePromptIn")];
  const graph = editor.normalizeEditorGraph(...JSON.parse(JSON.stringify([[input, input2, node, target], edges, []])));
  assert.equal(graph.edges.length, 3);
  const restored = graph.nodes.find(item => item.id === node.id);
  assert.equal(restored.data.imageEditorDocument.layers[0].x, 44);
  assert.equal(editor.connectedOutputItem(restored, edges[2]).url, "/outputs/composite.png");
  assert.equal(editor.connectedOutputItem(restored, edges[2]).imageLayersDocument.layers[0].x, 0);
  assert.equal(editor.previewSourceResultItems(restored, edges[2]).length, 1);
  assert.equal(editor.outputPortDefinitionsForNode(restored)[0].disabled, false);
  assert.deepEqual(editor.normalizeCurrentNode(restored), restored);
});

test("Image Editor connections honor readiness, port types, and target model restrictions", () => {
  const { input, node } = fixture(), model = { id: "model", type: "imageModel", data: {} };
  const check = (a, b, edge) => editor.getConnectionError(edge.from, edge.to, [a, b]);
  assert.equal(check(input, node, wire(input.id, node.id)), "");
  assert.equal(editor.outputPortDefinitionsForNode(node)[0].disabled, true);
  assert.match(check(node, model, wire(node.id, model.id, "imagePromptIn")), /Update Output/);
  const text = { id: "text", type: "plainText", data: { text: "Direction" } };
  assert.match(check(text, node, wire(text.id, node.id, "promptIn", "promptOut")), /valid input/);
  assert.match(check(text, node, wire(text.id, node.id, "imageIn", "promptOut")), /matching/);
  const ready = fixture(true).node;
  assert.equal(check(ready, model, wire(ready.id, model.id, "imagePromptIn")), "");
  const vector = { id: "vector", type: "vector", data: { vectorModel: openAiImage26Models.flare } };
  assert.notEqual(check(ready, vector, wire(ready.id, vector.id)), "", "text-only SVG models must not receive raster inputs");
  const character = { id: "character", type: "character", data: {} };
  assert.match(check(character, node, wire(character.id, node.id, "imageIn", "characterOut")), /Lock/);
});

test("restoring Image Editor removes retired text wires without changing nodes, image wires or layers", () => {
  const { input, node } = fixture(true), input2 = { ...input, id: "image2" };
  const text = { id: "text", type: "plainText", data: { text: "Keep my source text", title: "Direction" } };
  const model = { id: "model", type: "imageModel", data: {} };
  const kept = [wire(input.id, node.id), wire(input2.id, node.id), wire(node.id, model.id, "imagePromptIn"), wire(text.id, model.id, "promptIn", "promptOut")];
  const graph = editor.normalizeEditorGraph([input, input2, node, text, model], [...kept, wire(text.id, node.id, "promptIn", "promptOut")]);
  assert.deepEqual(graph.edges.map(edge => edge.id), kept.map(edge => edge.id));
  assert.equal(graph.nodes.find(item => item.id === text.id).data.text, text.data.text);
  const restored = graph.nodes.find(item => item.id === node.id);
  for (const key of ["imageEditorDocument", "imageEditorOriginal", "imageEditorSources", "imageEditorPublished", "imageEditorVersions"])
    assert.deepEqual(restored.data[key], node.data[key]);
});

test("Project packaging collects and remaps all working, original and published layer assets", () => {
  const server = readFileSync(new URL("../server/index.js", import.meta.url), "utf8");
  const block = server.slice(server.indexOf("function collectWorkflowAssetUrls("), server.indexOf("function rewriteWorkflowPackageAssetReferences("));
  const { collectWorkflowAssetUrls, rewriteWorkflowAssetUrls } = new Function("tryLocalPublicPath", `${block}; return { collectWorkflowAssetUrls, rewriteWorkflowAssetUrls };`)(value => /^\/(uploads|outputs)\//.test(value) ? value : "");
  const { node } = fixture(true);
  node.data.imageEditorDocument = structuredClone(node.data.imageEditorDocument); node.data.imageEditorDocument.layers[0].url = "/outputs/draft-edit.png";
  node.data.imageEditorDocument.layers[0].maskUrl = "/uploads/mask.png"; node.data.imageEditorDocument.layers[0].maskEnabled = false;
  const text = { ...rasterTextDefaults, content: "Portable text", width: 800, height: 450 };
  node.data.imageEditorDocument.layers[0].text = text;
  node.data.imageEditorLayerImages = [{ id: "later-layer", url: "/outputs/original-layer.png", adjustments: { contrast: 10 } }];
  const urls = [...collectWorkflowAssetUrls(node)], mapping = new Map(urls.map((url, i) => [url, `/workflow-assets/project/asset-${i}.png`]));
  assert.deepEqual(new Set(urls), new Set(["/uploads/source.png", "/outputs/composite.png", "/outputs/draft-edit.png", "/uploads/mask.png", "/outputs/original-layer.png"]));
  const restored = editor.normalizeCurrentNode(rewriteWorkflowAssetUrls(node, mapping));
  assert.equal(restored.data.imageEditorDocument.layers[0].url, mapping.get("/outputs/draft-edit.png"));
  assert.equal(restored.data.imageEditorDocument.layers[0].maskUrl, mapping.get("/uploads/mask.png"));
  assert.equal(restored.data.imageEditorDocument.layers[0].maskEnabled, false);
  assert.deepEqual(restored.data.imageEditorDocument.layers[0].text, text);
  assert.equal(restored.data.imageEditorOriginal.layers[0].url, mapping.get("/uploads/source.png"));
  assert.deepEqual(restored.data.imageEditorLayerImages, [{ id: "later-layer", url: mapping.get("/outputs/original-layer.png"), adjustments: { contrast: 10 } }]);
  assert.equal(restored.data.imageEditorSources[0].url, mapping.get("/uploads/source.png"));
  assert.equal(restored.data.resultUrl, mapping.get("/outputs/composite.png"));
  assert.equal(restored.data.resultItems[0].imageLayersDocument.layers[0].url, mapping.get("/uploads/source.png"));
});
