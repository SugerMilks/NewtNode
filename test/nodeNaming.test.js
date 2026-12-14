import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { nodeTypeDefinitions, copiedNodeTitle } from "../src/nodeRegistry.js";
import { normalizeEditorTimeline } from "../src/editorTimeline.js";
import { remapGroupPorts } from "../src/canvasGroups.js";
import { cloneGroup, cloneNode, cloneEdge, createNodeId, resetCopiedNodeRuntime } from "../src/workflowState.js";

const source = readFileSync(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
const compiled = buildSync({ stdin: { contents: `${source}\nexport { createDefaultNodeData, normalizeEditorGraph };`,
  resolveDir: fileURLToPath(new URL("../src", import.meta.url)), loader: "jsx" }, bundle: true, write: false,
  platform: "node", format: "cjs", packages: "external", jsx: "automatic", define: { "import.meta.env": "{}" },
  external: ["/newt-mark.png"], loader: { ".css": "empty" } });
const module = { exports: {} };
new Function("require", "module", "exports", compiled.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { createDefaultNodeData, normalizeEditorGraph } = module.exports;

test("every new node uses the plain catalog name regardless of existing count", () => {
  for (const { type, label } of nodeTypeDefinitions) {
    for (const count of [1, 2, 10, 100]) assert.equal(createDefaultNodeData(type, label, count).title, label, `${type} ${count}`);
  }
  assert.equal(createDefaultNodeData("image", "Hero Shot 2", 12).title, "Hero Shot 2");
});

test("copies simplify only default names and preserve authored numbers and Copy text", () => {
  for (const { type, label } of nodeTypeDefinitions) {
    for (const suffix of ["", " 2", " Copy", " 4 Copy Copy", " Copy 2", " 3 Copy 2 Copy"]) {
      const node = { type, data: { title: label + suffix } }, before = structuredClone(node);
      assert.equal(copiedNodeTitle(node), label);
      assert.deepEqual(node, before);
    }
    assert.equal(copiedNodeTitle({ type, data: {} }), label);
  }
  for (const title of ["Hero Shot 2", "Final Copy", "Image treatment 2", "Image2", "Image Model 2 alternate", "Image Model Copywriting", "1984"]) {
    assert.equal(copiedNodeTitle({ type: "imageModel", data: { title } }), title);
  }
});

test("Video Editor upgrades old default titles without changing custom names, timelines or saved media", () => {
  for (const title of [undefined, "", "Editor", "Editor 2", "Editor Copy", "Editor 3 Copy 2", "Video Editor", "Video Editor 2", "My Cut", "Editor notes", "Editor 2 alternate"]) {
    const data = createDefaultNodeData("editor", "Video Editor", 1);
    data.editorTimeline = normalizeEditorTimeline(data.editorTimeline);
    const node = { id: "timeline", type: "editor", x: 25, y: 50, data: { ...data, title,
      resultUrl: "/outputs/sequence.mp4", resultItems: [{ url: "/outputs/sequence.mp4", label: "Editor export", type: "video" }],
      editorStills: [{ url: "/outputs/still.png", label: "Still 1" }] } };
    const before = structuredClone(node);
    const edges = [{ id: "preview-wire", from: { nodeId: "timeline", port: "videoOut" }, to: { nodeId: "preview", port: "sourceIn" } }];
    const preview = { id: "preview", type: "preview", x: 1200, y: 50, data: createDefaultNodeData("preview", "Preview", 1) };
    const graph = normalizeEditorGraph([node, preview], edges);
    const expectedTitle = !title || /^Editor(?: \d+| Copy)*$/.test(title) ? "Video Editor" : title;
    assert.deepEqual(graph.nodes[0], { ...before, data: { ...before.data, title: expectedTitle } });
    assert.deepEqual(graph.edges, edges);
    assert.deepEqual(normalizeEditorGraph(graph.nodes, graph.edges), graph);
    assert.deepEqual(node, before);
  }
});

test("actual clipboard copy/paste keeps clean titles, distinct IDs, wires, media and custom names", () => {
  const originals = [
    { id: "source", type: "plainText", canvasId: "one", x: 0, y: 0, data: { title: "Text 3 Copy", text: "A city" } },
    { id: "model", type: "imageModel", canvasId: "one", x: 500, y: 0, data: { title: "Hero Shot 2", model: "Nano Banana Pro", resultUrl: "/outputs/saved.png" } }
  ];
  const originalEdges = [{ id: "wire", from: { nodeId: "source", port: "promptOut" }, to: { nodeId: "model", port: "promptIn" } }];
  const before = structuredClone(originals), clipboardRef = { current: null };
  let nodes = originals, edges = originalEdges, selected = [], undo = 0;
  const originalGroup = { id: "group", x: 0, y: 0, nodeIds: originals.map(n => n.id),
    collapsed: true, locked: true, exposedPorts: [{ nodeId: "model", port: "imageOut", side: "output" }] };
  let groups = [originalGroup];
  const deps = { nodes, edges, cloneGroup, remapGroupPorts, getSelectedGroupsForNodeIds: () => [originalGroup],
    setGroups: update => { groups = update(groups); }, selectedNodeIds: originals.map(node => node.id), clipboardRef, activeCanvasId: "one",
    cloneNode, cloneEdge, createNodeId, resetCopiedNodeRuntime, copiedNodeTitle, normalizeEditorGraph,
    pushUndoSnapshot: () => { undo++; }, setSaveStatus() {}, setSelectedEdgeId() {},
    setSelectedNodeIds: ids => { selected = ids; }, setNodes: update => { nodes = update(nodes); }, setEdges: update => { edges = update(edges); } };
  const functions = source.slice(source.indexOf("  function copySelection("), source.indexOf("  async function loadOutputHistory("));
  const clipboard = new Function(...Object.keys(deps), `${functions}\nreturn { copySelection, pasteSelection };`)(...Object.values(deps));
  clipboard.copySelection();
  for (let pass = 0; pass < 2; pass++) {
    clipboard.pasteSelection();
    const pasted = nodes.filter(node => selected.includes(node.id)), wire = edges.at(-1);
    assert.deepEqual(pasted.map(node => node.data.title), ["Text", "Hero Shot 2"]);
    assert.equal(pasted[1].data.resultUrl, "/outputs/saved.png");
    assert.equal(wire.from.nodeId, pasted[0].id);
    assert.equal(wire.to.nodeId, pasted[1].id);
    assert.equal(groups.at(-1).locked, true);
    assert.notEqual(groups.at(-1).id, "group");
    assert.deepEqual(groups.at(-1).nodeIds, selected);
    assert.equal(groups.at(-1).exposedPorts[0].nodeId, pasted[1].id);
    assert.equal(originalGroup.exposedPorts[0].nodeId, "model");
    assert.equal(new Set(nodes.map(node => node.id)).size, nodes.length);
  }
  assert.equal(undo, 2);
  assert.deepEqual(originals, before);
  assert.deepEqual(clipboardRef.current.nodes, before);
  assert.equal(normalizeEditorGraph(originals, originalEdges).nodes[0].data.title, "Text 3 Copy", "Reopening does not rename existing nodes");
});
