import test from "node:test";
import assert from "node:assert/strict";
import { imageEditorDefaults, importEditorSources, imageEditorSignature, imageEditorOutput, normalizeImageEditorData, pendingEditorSources, editorSavedPatch, prepareEditorLayerMerge, remapImageEditorBindings } from "../src/imageEditor.js";
import { remapImportedGraph } from "../src/workflowState.js";
import { isRunnableNode } from "../src/nodeRunner.js";

const source = (key, width = 800, height = 450) => ({ key, width, height, label: key, url: `/uploads/${key}.png` });
const imported = () => importEditorSources(null, [], [source("background"), source("portrait", 200, 300)]);
const saved = document => ({ ...document, id: "version", items: [{ url: "/outputs/composite.png", type: "image", width: document.width, height: document.height }] });

test("Image Editor imports multiple sources locally with their own pixels and centered aspect ratios", () => {
  const inputs = [source("background"), source("portrait", 200, 300), source("large", 1600, 1600)];
  const before = structuredClone(inputs), result = importEditorSources(null, [], inputs);
  assert.deepEqual(inputs, before);
  assert.equal(result.document.width, 800); assert.equal(result.document.height, 450);
  assert.deepEqual(result.document.layers.map(({ x, y, width, height }) => [x, y, width, height]), [[0, 0, 800, 450], [300, 75, 200, 300], [175, 0, 450, 450]]);
  assert.deepEqual(result.document.layers.map(layer => layer.url), inputs.map(item => item.url));
  assert.deepEqual(result.document.layers.map(layer => layer.name), inputs.map(item => item.label));
  assert.equal(result.bindings.length, 3);
  assert.equal(isRunnableNode({ type: "imageEditor", data: imageEditorDefaults() }), false);
});

test("The same input replaces only its linked layer, preserving identity, placement and adjustments", () => {
  const { document, bindings } = imported();
  document.folders = [{ id: "f", name: "People", locked: false, visible: true, collapsed: true }];
  Object.assign(document.layers[1], { name: "Talent", x: 100, rotation: 17, opacity: .7, flipX: true,
    adjustments: { contrast: 20 }, folderId: "f", blendMode: "multiply", maskUrl: "/uploads/mask.png", maskEnabled: true });
  document.layers.reverse();
  const before = structuredClone(document), updated = { ...source("portrait", 200, 300), url: "/outputs/portrait-v2.png" };
  assert.deepEqual(pendingEditorSources([updated, source("portrait"), source("new"), { key: "waiting" }, updated], bindings), [updated, source("new")]);
  const next = importEditorSources(document, bindings, [updated]);
  assert.deepEqual(document, before);
  assert.deepEqual(next.document.layers, [{ ...before.layers[0], url: updated.url }, before.layers[1]]);
  assert.equal(next.bindings.length, 2);
  assert.deepEqual(next.replacements, [{ id: before.layers[0].id, url: updated.url }]);
  const first = source("portrait", 200, 300);
  assert.deepEqual(pendingEditorSources([updated, first], next.bindings), [first]);
  assert.deepEqual(importEditorSources(next.document, next.bindings, [first]).document, before);
  next.document.folders[0].locked = true;
  assert.deepEqual(pendingEditorSources([first], next.bindings, next.document), [], "inherited locks defer changes");
  next.document.layers.shift();
  assert.deepEqual(pendingEditorSources([first], next.bindings, next.document), [], "a deleted layer cannot be resurrected by a new URL");
  assert.deepEqual(pendingEditorSources([{ ...updated, key: "another-node:imageOut" }], next.bindings), [{ ...updated, key: "another-node:imageOut" }], "a distinct attached node gets its own layer");
});

test("Aspect changes fit the existing frame without shrinking successive swaps or resizing the canvas", () => {
  const { document, bindings } = imported();
  const landscape = { ...source("portrait", 1000, 500), url: "/outputs/landscape.png" };
  const next = importEditorSources(document, bindings, [landscape]);
  assert.deepEqual(next.document.layers[1], { ...document.layers[1], width: 200, height: 100, y: 175, url: landscape.url });
  const back = importEditorSources(next.document, next.bindings, [source("portrait", 200, 300)]);
  assert.deepEqual(back.document, document);
  const full = importEditorSources(null, [], Array.from({ length: 24 }, (_, i) => source(`source-${i}`)));
  const swapped = importEditorSources(full.document, full.bindings, [{ ...landscape, key: "source-4" }]);
  assert.equal(swapped.document.layers.length, 24);
  assert.equal(swapped.document.layers[4].url, landscape.url);
});

test("Legacy imports target the most recent linked layer without overwriting older copies", () => {
  const { document, bindings } = imported();
  const old = document.layers[1], newer = { ...old, id: "another", url: "/outputs/v2.png" };
  document.layers.push(newer);
  bindings.push({ key: "portrait", url: newer.url, layerIds: [newer.id] });
  const next = importEditorSources(document, bindings, [{ ...source("portrait", 200, 300), url: "/outputs/v3.png" }]);
  assert.deepEqual(next.document.layers.slice(0, 2), document.layers.slice(0, 2));
  assert.deepEqual(next.document.layers[2], { ...newer, url: "/outputs/v3.png" });
  assert.equal(next.bindings.filter(binding => binding.key === "portrait").length, 1);
});

test("Local pixel edits and incompatible masks survive on independent hidden backups", () => {
  for (const edited of [true, false]) {
    const { document, bindings } = imported(), original = document.layers[1];
    if (edited) original.url = "/outputs/retouched.png";
    Object.assign(original, { maskUrl: "/uploads/portrait-mask.png", maskEnabled: true, adjustments: { hue: 30 } });
    const update = { ...source("portrait", edited ? 200 : 400, edited ? 300 : 600), url: "/uploads/change.png" };
    const result = importEditorSources(document, bindings, [update]);
    const [, backup, linked] = result.document.layers;
    assert.notEqual(backup.id, original.id);
    assert.deepEqual(backup, { ...original, name: "portrait (backup)", id: backup.id, visible: false });
    assert.equal(linked.id, original.id);
    assert.equal(linked.url, update.url);
    assert.equal(linked.maskUrl, edited ? original.maskUrl : undefined);
    assert.deepEqual(linked.adjustments, original.adjustments);
    const again = importEditorSources(result.document, result.bindings, [{ ...update, url: "/uploads/again.png" }]);
    assert.equal(again.document.layers.length, 3);
    assert.deepEqual(again.document.layers[1], backup);
  }
});

test("A single layered source retains folders and transforms with independent identities", () => {
  const { document } = imported();
  document.folders = [{ id: "folder", name: "People", visible: true, locked: false, collapsed: true }];
  document.layers[1] = { ...document.layers[1], folderId: "folder", rotation: 25, opacity: .6 };
  const snapshot = saved(document), next = importEditorSources(null, [], [{ ...source("layered"), url: snapshot.items[0].url, imageLayersDocument: snapshot }]);
  assert.equal(next.document.layers.length, 2); assert.equal(next.document.layers[1].rotation, 25);
  assert.equal(next.document.layers[1].opacity, .6); assert.equal(next.document.folders[0].name, "People");
  assert.equal(next.document.layers[1].folderId, next.document.folders[0].id);
  assert.notEqual(next.document.layers[1].id, document.layers[1].id);
  assert.notEqual(next.document.folders[0].id, "folder");
  assert.equal(next.bindings[0].layerIds.length, 2);
});

test("Save Version is isolated from published output, including after serialization", () => {
  const { document } = imported(), snapshot = saved(document);
  let data = { ...imageEditorDefaults(), imageEditorDocument: document };
  data = { ...data, ...editorSavedPatch(data, snapshot) };
  assert.equal(data.resultUrl, ""); assert.equal(data.imageEditorPublished, null);
  data = { ...data, ...editorSavedPatch(data, snapshot, true) };
  assert.equal(data.resultUrl, "/outputs/composite.png"); assert.equal(data.imageEditorVersions.length, 1);
  const edited = structuredClone(document); edited.layers[0].visible = false;
  data.imageEditorDocument = edited;
  data = normalizeImageEditorData(JSON.parse(JSON.stringify(data)));
  assert.equal(data.resultUrl, "/outputs/composite.png"); assert.equal(data.resultItems[0].imageLayersDocument.layers[0].visible, true);
  assert.notEqual(imageEditorSignature(edited), imageEditorSignature(data.imageEditorPublished));
  assert.equal(imageEditorSignature(document), imageEditorSignature(snapshot));
  assert.equal(imageEditorOutput(null), null);
  assert.equal(imageEditorOutput({ items: [{ url: "https://untrusted.example/image.png" }] }), null);
  assert.equal(normalizeImageEditorData({ resultUrl: "/uploads/unpublished.png" }).resultUrl, "");
});

test("Merge renders only selected layers in paint order and preserves every unselected layer", () => {
  const { document } = importEditorSources(null, [], [source("background"), source("first", 200, 300), source("between"), source("second", 200, 300), source("top")]);
  document.layers[1] = { ...document.layers[1], opacity: .6, rotation: 25, maskUrl: "/uploads/mask.png", maskEnabled: true, adjustments: { hue: 25 }, blendMode: "multiply" };
  document.layers[2].locked = true;
  const before = structuredClone(document), ids = [document.layers[3].id, document.layers[1].id];
  const plan = prepareEditorLayerMerge(document, ids, () => "merged");
  assert.deepEqual(document, before);
  assert.deepEqual(plan.renderDocument.layers, [before.layers[1], before.layers[3]], "selection order does not reorder paint");
  assert.equal(plan.mergedId, "merged"); assert.equal(plan.document.layers.length, 6);
  for (const layer of before.layers) assert.deepEqual(plan.document.layers.find(item => item.id === layer.id), ids.includes(layer.id) ? { ...layer, visible: false } : layer);
  assert.deepEqual(plan.document.layers.map(layer => layer.id), [...before.layers.slice(0, 4).map(layer => layer.id), "merged", before.layers[4].id]);
  const merged = plan.document.layers[4];
  assert.deepEqual([merged.name, merged.x, merged.y, merged.width, merged.height, merged.opacity, merged.visible], ["Merged layers", 0, 0, 800, 450, 1, true]);
  for (const baked of ["rotation", "maskUrl", "adjustments", "blendMode"]) assert.equal(merged[baked], undefined, `${baked} must not be applied twice`);
});

test("Imports enforce render budgets atomically and snapshots retain only the newest 20 versions", () => {
  const { document, bindings } = imported(), before = structuredClone(document);
  assert.throws(() => importEditorSources(document, bindings, [source("x", 9000, 100)]));
  assert.throws(() => importEditorSources(document, bindings, Array.from({ length: 24 }, (_, i) => source(`x${i}`))));
  assert.throws(() => importEditorSources(null, [], [source("huge", 8192, 8192)]));
  assert.deepEqual(document, before);
  let data = imageEditorDefaults();
  for (let i = 0; i < 22; i++) data = { ...data, ...editorSavedPatch(data, { ...saved(document), id: `v${i}` }) };
  assert.equal(data.imageEditorVersions.length, 20); assert.equal(data.imageEditorVersions[0].id, "v2");
});

test("Merge respects folder nesting, contiguous stacks and unselected folder contents", () => {
  const { document } = importEditorSources(null, [], [source("background"), source("first"), source("second"), source("third"), source("top")]);
  document.folders = [{ id: "outer", name: "Outer", visible: true, locked: false, collapsed: false }, { id: "inner", name: "Inner", parentId: "outer", visible: true, locked: false, collapsed: false }];
  document.layers[1].folderId = "outer";
  document.layers[2].folderId = "inner"; document.layers[3].folderId = "inner";
  const ids = indexes => indexes.map(index => document.layers[index].id);
  for (const [selection, parent, position] of [[[2, 3], "inner", 4], [[1, 2], "outer", 4], [[0, 2], undefined, 4]]) {
    const plan = prepareEditorLayerMerge(document, ids(selection), () => "merged");
    assert.equal(plan.document.layers[position].id, "merged"); assert.equal(plan.document.layers[position].folderId, parent);
    assert.deepEqual(plan.document.folders, document.folders);
    assert.deepEqual(plan.renderDocument.layers.map(layer => layer.id), ids(selection));
    assert.deepEqual(plan.document.layers.filter(layer => !ids(selection).includes(layer.id) && layer.id !== "merged"), document.layers.filter(layer => !ids(selection).includes(layer.id)));
  }
  const rootOnly = prepareEditorLayerMerge(document, ids([0, 4]));
  assert.equal(rootOnly.renderDocument.folders, undefined, "unselected folders are not sent to the renderer");
  const collapsed = { ...document, folders: document.folders.map(folder => ({ ...folder, collapsed: true })) };
  assert.ok(prepareEditorLayerMerge(collapsed, ids([2, 3])).document.folders.every(folder => !folder.collapsed), "open the new merged layer's ancestors");
  assert.ok(collapsed.folders.every(folder => folder.collapsed));
});

test("Merge rejects empty, stale, hidden, locked or oversized selections before rendering", () => {
  const { document } = imported(), ids = document.layers.map(layer => layer.id);
  for (const selection of [[], [ids[0]], [ids[0], ids[0]], [...ids, "missing"]]) assert.throws(() => prepareEditorLayerMerge(document, selection), /at least two/);
  for (const change of [{ visible: false }, { locked: true }]) {
    assert.throws(() => prepareEditorLayerMerge({ ...document, layers: document.layers.map((layer, i) => i ? { ...layer, ...change } : layer) }, ids), /visible, unlocked/);
    assert.throws(() => prepareEditorLayerMerge({ ...document, folders: [{ id: "folder", name: "Folder", ...change }], layers: document.layers.map(layer => ({ ...layer, folderId: "folder" })) }, ids), /visible, unlocked/);
  }
  const full = importEditorSources(null, [], Array.from({ length: 24 }, (_, i) => source(`full-${i}`))).document;
  assert.throws(() => prepareEditorLayerMerge(full, full.layers.slice(0, 2).map(layer => layer.id)), /fewer than 24/);
  const large = { ...document, width: 6000, height: 6000, layers: Array.from({ length: 3 }, (_, i) => ({ ...document.layers[0], id: `large-${i}` })) };
  assert.throws(() => prepareEditorLayerMerge(large, large.layers.map(layer => layer.id)), /too large/);
  assert.deepEqual(document.layers.map(layer => layer.visible), [true, true]);
});

test("Copies remap source bindings without restarting jobs or losing documents", () => {
  const { document } = imported();
  const bindings = [
    { key: "source:imageOut", url: "/uploads/source.png", layerIds: [document.layers[0].id] },
    { key: "source:imageOut", url: "/outputs/source-v2.png", layerIds: ["deleted-layer"] }
  ];
  const data = { ...imageEditorDefaults(), imageEditorDocument: document, imageEditorSources: bindings, layersPsdJob: { id: "pending" } };
  assert.equal(remapImageEditorBindings(data, new Map([["source", "new-source"]])).imageEditorSources[0].key, "new-source:imageOut");
  const graph = remapImportedGraph({ nodes: [{ id: "source", type: "image", data: {} }, { id: "editor", type: "imageEditor", data }], edges: [] });
  assert.equal(graph.nodes[1].data.imageEditorSources[0].key, `${graph.nodes[0].id}:imageOut`);
  assert.equal(graph.nodes[1].data.imageEditorSources[1].key, `${graph.nodes[0].id}:imageOut`);
  const restored = normalizeImageEditorData(JSON.parse(JSON.stringify(graph.nodes[1].data)));
  assert.deepEqual(pendingEditorSources(bindings.map(binding => ({ ...binding, key: `${graph.nodes[0].id}:imageOut` })), restored.imageEditorSources), []);
  assert.equal(graph.nodes[1].data.layersPsdJob, null); assert.deepEqual(graph.nodes[1].data.imageEditorDocument, document);
});
