import test from "node:test";
import assert from "node:assert/strict";
import { imageEditorImageNode } from "../src/imageEditorExport.js";
import { imageEditorDefaults, importEditorSources } from "../src/imageEditor.js";
import { estimatedNodeRect, rectsOverlap } from "../src/nodeGeometry.js";

const fixture = () => {
  const { document } = importEditorSources(null, [], [{ key: "image", url: "/uploads/source.png", width: 800, height: 450 }]);
  document.layers[0] = { ...document.layers[0], name: "Subject", maskUrl: "/uploads/mask.png", maskEnabled: true, rotation: 12, blendMode: "multiply", adjustments: { saturation: 30 } };
  const saved = { ...document, items: [{ url: "/outputs/new-composite.png", thumbnailUrl: "/outputs/thumbnail.png", type: "image", width: 800, height: 450 }] };
  const editor = { id: "editor", type: "imageEditor", canvasId: "owner", x: 100, y: 100, data: { ...imageEditorDefaults(), imageEditorDocument: document, resultUrl: "/outputs/old.png" } };
  return { saved, editor };
};

test("Image Node export preserves the editable full-resolution comp without publishing or mutating the editor", () => {
  const { saved, editor } = fixture(), nodes = [editor], before = structuredClone({ nodes, saved });
  const image = imageEditorImageNode(nodes, editor.id, saved, { imageData: { customSetting: true, title: "Unused" } });
  assert.equal(image.type, "image"); assert.equal(image.canvasId, "owner"); assert.equal(image.data.title, "Image");
  assert.equal(image.data.resultUrl, saved.items[0].url); assert.equal(image.data.fileName, "new-composite.png");
  assert.equal(image.data.customSetting, true); assert.equal(image.data.status, "complete");
  assert.deepEqual(image.data.resultItems[0].imageLayersDocument, saved);
  assert.notEqual(image.data.resultItems[0].imageLayersDocument, saved);
  assert.deepEqual({ nodes, saved }, before);
  assert.equal(rectsOverlap(estimatedNodeRect(editor), { ...estimatedNodeRect(image), bottom: image.y + 400 }), false);
  assert.deepEqual(JSON.parse(JSON.stringify(image)).data.resultItems[0].imageLayersDocument, saved);
});

test("Image Node export uses measured placement and separate identities", () => {
  const { editor, saved } = fixture();
  const options = { editorRect: { left: 100, top: 100, right: 800, bottom: 700, width: 700, height: 600 }, occupied: [{ left: 880, right: 1260, top: 100, bottom: 500, width: 380, height: 400 }] };
  const first = imageEditorImageNode([editor], editor.id, saved, options), second = imageEditorImageNode([editor], editor.id, saved, options);
  assert.notEqual(first.id, second.id);
  assert.equal(rectsOverlap({ left: first.x, top: first.y, right: first.x + 380, bottom: first.y + 400 }, options.occupied[0]), false);
});

test("Image Node export rejects missing editors, invalid documents and unmanaged outputs", () => {
  const { editor, saved } = fixture();
  assert.throws(() => imageEditorImageNode([], editor.id, saved), /no longer/);
  assert.throws(() => imageEditorImageNode([{ ...editor, type: "editor" }], editor.id, saved), /no longer/);
  assert.throws(() => imageEditorImageNode([editor], editor.id, { ...saved, width: 0 }), /dimensions/);
  assert.throws(() => imageEditorImageNode([editor], editor.id, { ...saved, items: [] }), /missing/);
  assert.throws(() => imageEditorImageNode([editor], editor.id, { ...saved, items: [{ url: "https://example.com/image.png" }] }), /missing/);
});

test("Thumbnail delivery prefers the drop location while retaining collision avoidance", () => {
  const { editor, saved } = fixture(), position = { x: 1400, y: 700 };
  const node = imageEditorImageNode([editor], editor.id, saved, { position });
  assert.equal(node.x, position.x); assert.equal(node.y, position.y);
  const occupied = [{ left: 1400, right: 1780, top: 700, bottom: 1100 }];
  const shifted = imageEditorImageNode([editor], editor.id, saved, { position, occupied });
  assert.ok(shifted.x >= 1860); assert.equal(shifted.y, position.y);
});
