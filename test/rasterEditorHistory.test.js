import test from "node:test";
import assert from "node:assert/strict";
import { RasterEditorHistory, editorHistorySnapshot } from "../src/rasterEditorHistory.js";
import { RasterMaskPixels } from "../src/rasterLayerMask.js";
import { editorUndoDirection, nativeTextUndo, activeEditorHistoryRoot } from "../src/components/useEditorUndo.js";

const source = { id: "original", width: 800, height: 450, sourceUrl: "/uploads/image.png" };
const layers = [{ id: "bg", name: "Background", url: source.sourceUrl, x: 0, y: 0, width: 800, height: 450, visible: true, opacity: 1 },
  { id: "subject", name: "Subject", url: "/uploads/subject.png", x: 20, y: 30, width: 200, height: 280, visible: true, opacity: 1 }];
const snapshot = (stack = layers, folders = [], selected = ["subject"], selectedFolder = "", doc = source) => editorHistorySnapshot(doc, stack, folders, selected, selectedFolder);

test("Editor history restores each document action and its layer/folder context in both directions", () => {
  const history = new RasterEditorHistory(), original = snapshot(); history.resume(original);
  const grouped = snapshot(layers.map(layer => ({ ...layer, folderId: "group" })), [{ id: "group", name: "Group", visible: true, locked: false }], ["bg", "subject"], "group");
  const hidden = { ...grouped, folders: [{ ...grouped.folders[0], visible: false }] };
  const masked = { ...hidden, layers: hidden.layers.map(layer => ({ ...layer, maskUrl: "/uploads/mask.png", maskEnabled: true })) };
  for (const [before, after] of [[original, grouped], [grouped, hidden], [hidden, masked]]) assert.equal(history.record(before, after), true);
  assert.deepEqual(history.undo(), hidden); assert.deepEqual(history.undo(), grouped); assert.deepEqual(history.undo(), original);
  assert.equal(history.undo(), null);
  assert.deepEqual(history.undo(true), grouped); assert.deepEqual(history.undo(true), hidden); assert.deepEqual(history.undo(true), masked);
  assert.equal(history.undo(true), null);
});

test("No-op edits preserve redo; a new real edit invalidates redo and history stays bounded", () => {
  const history = new RasterEditorHistory(), original = snapshot(); history.resume(original);
  const moved = snapshot(layers.map(layer => ({ ...layer, x: 50 })));
  history.record(original, moved); history.undo();
  assert.equal(history.record(original, structuredClone(original)), false); assert.equal(history.future.length, 1);
  const edited = snapshot(layers.map(layer => ({ ...layer, url: "/outputs/ai-edit.png" })));
  history.record(original, edited); assert.equal(history.future.length, 0);
  let previous = edited;
  for (let i = 0; i < 70; i++) { const next = snapshot(layers.map(layer => ({ ...layer, x: i }))); history.record(previous, next); previous = next; }
  assert.equal(history.past.length, 50);
});

test("Reopening or saving retains history; an external document replacement resets it", () => {
  const history = new RasterEditorHistory(), original = snapshot(); history.resume(original);
  const moved = snapshot(layers.map(layer => ({ ...layer, x: 50 })));
  history.record(original, moved);
  history.resume({ ...structuredClone(moved), source: { ...source, id: "saved-copy", items: [{ url: "/outputs/composite.png" }] } });
  assert.equal(history.past.length, 1); assert.deepEqual(history.undo(), original);
  history.resume(original); assert.equal(history.future.length, 1);
  history.resume(snapshot(layers.slice(0, 1))); assert.equal(history.past.length, 0); assert.equal(history.future.length, 0);
});

test("Version loads are undoable and missing selected layers/folders normalize safely", () => {
  const history = new RasterEditorHistory(), original = snapshot(); history.resume(original);
  const other = snapshot([layers[0]], [], ["deleted"], "missing", { ...source, width: 900, id: "other-version" });
  assert.deepEqual(other.selected, ["bg"]); assert.equal(other.selectedFolder, "");
  history.record(original, other); assert.deepEqual(history.undo(), original); assert.deepEqual(history.undo(true), other);
});

test("Each mask stroke is one history step; cancelled and unchanged strokes retain redo", () => {
  const engine = new RasterMaskPixels(2, 1);
  const begin = () => engine.begin({ size: 1, hardness: 1, opacity: 1, reveal: false });
  begin(); engine.paint({ x: .5, y: .5 }); engine.paint({ x: .5, y: .5 }); engine.finish();
  assert.equal(engine.past.length, 1); assert.deepEqual([...engine.state.mask], [0, 255]);
  begin(); engine.paint({ x: 1.5, y: .5 }); engine.finish();
  engine.action("toggle"); assert.equal(engine.past.length, 3);
  engine.undo(); assert.equal(engine.state.enabled, true);
  engine.undo(); assert.deepEqual([...engine.state.mask], [0, 255]);
  begin(); engine.paint({ x: .5, y: .5 }); engine.finish();
  assert.equal(engine.future.length, 2, "painting already hidden pixels must not destroy redo");
  begin(); engine.paint({ x: 1.5, y: .5 }); engine.cancel();
  assert.equal(engine.future.length, 2); assert.deepEqual([...engine.state.mask], [0, 255]);
  engine.undo(); assert.equal(engine.state.exists, false);
  engine.undo(true); engine.undo(true); engine.undo(true);
  assert.deepEqual([...engine.state.mask], [0, 0]); assert.equal(engine.state.enabled, false);
});

test("Editor shortcuts recognize both redo conventions and preserve native text undo", () => {
  assert.equal(editorUndoDirection({ key: "z", metaKey: true }), false);
  assert.equal(editorUndoDirection({ key: "Z", ctrlKey: true, shiftKey: true }), true);
  assert.equal(editorUndoDirection({ key: "y", ctrlKey: true }), true);
  assert.equal(editorUndoDirection({ key: "z", ctrlKey: true, altKey: true }), null);
  assert.equal(editorUndoDirection({ key: "z", metaKey: true, isComposing: true }), null);
  assert.equal(nativeTextUndo({ tagName: "INPUT", type: "range" }), false);
  assert.equal(nativeTextUndo({ tagName: "INPUT", type: "text" }), true);
  assert.equal(nativeTextUndo({ tagName: "INPUT", type: "text", closest: selector => selector === "[data-editor-history-field]" }), false);
  const visible = { getClientRects: () => [1], closest: () => null };
  const workspace = { ...visible }, hidden = { ...visible, closest: () => ({ hidden: true }) };
  const modal = { ...visible, querySelectorAll: () => [workspace, hidden] };
  assert.equal(activeEditorHistoryRoot({ querySelectorAll: () => [modal] }), workspace);
  assert.equal(activeEditorHistoryRoot({ querySelectorAll: () => [{ ...modal, querySelectorAll: () => [], matches: () => false }] }), null);
});
