import test from "node:test";
import assert from "node:assert/strict";
import { imageEditorLayerImages, rememberEditorLayerImages, resetEditorLayerImage } from "../src/imageEditor.js";

const original = { id: "subject", url: "/uploads/subject.png" };

test("Image reset restores only pixels and adjustments, preserving the layer's composition settings", () => {
  const layer = { ...original, url: "/outputs/edited.png", adjustments: { hue: 90, blur: 5 },
    name: "Renamed", folderId: "group", x: 50, y: -20, width: 500, height: 700, rotation: 30,
    opacity: .5, blendMode: "multiply", visible: false, locked: false, maskUrl: "/uploads/mask.png", maskEnabled: true };
  const { adjustments, ...unchanged } = layer;
  assert.deepEqual(resetEditorLayerImage(layer, [original]), { ...unchanged, url: original.url });
  assert.deepEqual(layer.adjustments, adjustments, "reset never mutates the current layer");
  const adjustedOriginal = { ...original, adjustments: { contrast: 15 } };
  assert.deepEqual(resetEditorLayerImage(layer, [adjustedOriginal]), { ...unchanged, url: original.url, adjustments: { contrast: 15 } });
});

test("Unchanged, missing and invalid image backups are no-ops", () => {
  assert.equal(resetEditorLayerImage(original, [original]), original);
  assert.equal(resetEditorLayerImage(original, []), original);
  assert.equal(resetEditorLayerImage(undefined, [original]), undefined);
  assert.equal(resetEditorLayerImage(original, [{ ...original, url: "https://example.com/image.png" }]), original);
  const zero = { ...original, adjustments: { brightness: 0 } };
  assert.equal(resetEditorLayerImage(zero, [original]), zero);
});

test("First-seen images survive edits, deletion, undo, new layers and serialization", () => {
  const edited = { ...original, url: "/outputs/edit.png", adjustments: { brightness: 30 } };
  const added = { id: "later-import", url: "/uploads/second.png" };
  const generated = { id: "separated", url: "/outputs/separated.png" };
  const blank = { id: "blank", url: "/uploads/blank.png" };
  const merged = { id: "merged", url: "/outputs/merged.png" };
  const duplicate = { ...edited, id: "duplicate" };
  const initial = rememberEditorLayerImages([original]);
  const next = rememberEditorLayerImages(initial, [edited, added, generated, blank, merged, duplicate]);
  assert.deepEqual(next, [original, added, generated, blank, merged, duplicate]);
  const deleted = rememberEditorLayerImages(next, []);
  const data = JSON.parse(JSON.stringify({ imageEditorLayerImages: deleted, imageEditorDocument: { layers: [edited] } }));
  assert.deepEqual(imageEditorLayerImages(data), next);
  assert.deepEqual(rememberEditorLayerImages(next, [edited]), next);
  assert.deepEqual(resetEditorLayerImage({ ...added, url: edited.url }, next), added);
  assert.deepEqual(resetEditorLayerImage({ ...duplicate, url: "/outputs/later-edit.png" }, next), duplicate);
});

test("Legacy migration prioritizes initial imports, then oldest matching versions, then current pixels", () => {
  const edited = { ...original, url: "/outputs/edited.png" };
  const later = { id: "later", url: "/outputs/first-separation.png" };
  const unknown = { id: "unknown", url: "/uploads/current.png" };
  const data = { imageEditorOriginal: { layers: [original] }, imageEditorVersions: [
    { layers: [edited, later] }, { layers: [{ ...later, url: "/outputs/edited-later.png" }] }
  ], imageEditorDocument: { layers: [edited, unknown] } };
  assert.deepEqual(imageEditorLayerImages(data), [original, later, unknown]);
  data.imageEditorLayerImages = [edited];
  assert.deepEqual(imageEditorLayerImages(data), [edited, later, unknown], "saved per-layer backups take priority");
  assert.deepEqual(rememberEditorLayerImages(null, [null, { ...original, adjustments: { invalid: 2 } }, original]), [original]);
});
