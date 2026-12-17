import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizedResultItems } from "../src/mediaResults.js";
import { nearbyNodePosition } from "../src/nodeGeometry.js";
import { storyboardPanelEditingLocked } from "../src/storyboardWorkflow.js";
import { nodeApi } from "../src/api/newtApi.js";

const source = readFileSync(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
const body = source.slice(source.indexOf("  async function acceptAiImageEdit("), source.indexOf("  async function applyPreviewLayoutImageEdit("));
function editor(nodes) {
  const nodesRef = { current: nodes }, applied = [], snapshots = [];
  const placementRect = node => ({ left: node.x, top: node.y, right: node.x + (node.width ?? 380), bottom: node.y + 400 });
  const dependencies = { nodesRef, normalizedResultItems, placementRect, nearbyNodePosition, storyboardPanelEditingLocked, activeCanvasRef: { current: "canvas-1" },
    pushUndoSnapshot: () => snapshots.push(structuredClone(nodesRef.current)),
    restorePreviewLayoutImageEdit: async (item) => applied.push(item),
    createNodeId: () => "new-image", createNodeData: () => ({}), defaultNodePosition: () => ({ x: 0, y: 0 }),
    occupiedPlacementRects: () => nodesRef.current.map(placementRect),
    setNodes: (value) => { nodesRef.current = value; }, setSelectedNodeIds: () => {}, settleNewNodePlacement: async () => {}, setPreviewLightboxItem: () => {}
  };
  const accept = new Function(...Object.keys(dependencies), `${body}; return acceptAiImageEdit;`)(...Object.values(dependencies));
  return { accept, nodesRef, applied, snapshots };
}
const original = { id: "source", type: "image", x: 0, y: 0, data: { resultUrl: "/uploads/original.png" } };
const image = { url: original.data.resultUrl, editContext: { type: "nodeResult", nodeId: "source", itemIndex: 0 } };
const result = { url: "/outputs/edit.png", thumbnailUrl: "/outputs/thumb.jpg", fileName: "edit.png", width: 1200, height: 1800, before: image.url, sourceUrl: image.url };

test("adding an edit creates a separate non-overlapping image with the full-resolution result and undo snapshot", async () => {
  const existing = [structuredClone(original), { id: "neighbor", x: 440, y: 0, data: {} }];
  const state = editor(existing);
  await state.accept(image, result, "copy");
  assert.equal(state.nodesRef.current.length, 3); assert.deepEqual(state.nodesRef.current[0], original);
  const added = state.nodesRef.current[2];
  assert.equal(added.type, "image"); assert.equal(added.data.resultUrl, result.url);
  assert.equal(added.data.resultItems[0].sourceUrl, image.url);
  assert.equal(added.data.resultItems[0].before, undefined);
  assert.equal(state.snapshots[0].length, 2);
  for (const node of existing) assert.ok(added.x >= node.x + 380 || added.x + 380 <= node.x || added.y >= node.y + 400 || added.y + 400 <= node.y);
});

test("a Prompt Edit copy is anchored to the displayed edge of a wide source", async () => {
  const state = editor([{ ...original, x: -900, y: 40, width: 1250 }]);
  await state.accept(image, result, "copy");
  const added = state.nodesRef.current[1];
  assert.equal(added.x, 450);
  assert.equal(added.y, 40);
});

test("applying an edit retains its node context and is undoable", async () => {
  const state = editor([structuredClone(original)]); await state.accept(image, result, "apply");
  assert.equal(state.snapshots.length, 1); assert.equal(state.nodesRef.current.length, 1);
  assert.equal(state.applied[0].url, result.url); assert.deepEqual(state.applied[0].editContext, image.editContext);
});

test("a deleted, changed or generating source cannot be overwritten", async () => {
  for (const nodes of [[], [{ ...original, data: { resultUrl: "/outputs/new.png" } }], [{ ...original, data: { ...original.data, status: "running" } }]]) {
    const state = editor(nodes); await assert.rejects(state.accept(image, result, "apply"), /changed|generating/);
    assert.equal(state.applied.length, 0); assert.equal(state.snapshots.length, 0);
  }
});

test("the image editing API wrapper does not use the generic retrying transport", () => {
  const section = nodeApi.editImage.toString();
  assert.match(section, /fetch\(/); assert.doesNotMatch(section, /postNodeJson|postNodeForm/);
});

test("an idle Storyboard panel accepts edits while another renders, but active/protected panels cannot", async () => {
  for (const status of ["complete", "running", "reviewing", "queued"]) {
    const node = { id: "board", type: "storyboard", data: { status: "running", storyboardFrames: [{ id: "f1", resultUrl: image.url, status }, { id: "f2", status: "running" }] } };
    const source = { url: image.url, editContext: { type: "storyboardFrame", nodeId: "board", itemId: "f1" } };
    const state = editor([node]);
    if (status === "complete") { await state.accept(source, result, "apply"); assert.equal(state.applied.length, 1); }
    else { await assert.rejects(state.accept(source, result, "apply"), /generating/); assert.equal(state.applied.length, 0); }
  }
});
