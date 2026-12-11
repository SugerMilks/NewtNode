import test from "node:test";
import assert from "node:assert/strict";
import { sameRasterLayers, selectRasterLayers, rasterSelectionBounds, translateRasterLayers, constrainRasterDrag, snapRasterDrag, resizeRasterSelection, rotateRasterSelection, duplicateRasterSelection, dropRasterSelection, rasterComparisonPercent } from "../src/rasterLayerSelection.js";
import { rotateLayerPoint, rotatedLayerBounds } from "../src/rasterLayerGeometry.js";
import { rasterLayerPositionLimit } from "../src/imageLayers.js";

const layer = (id, x, y, locked = false) => ({ id, name: id, url: `/outputs/${id}.png`, x, y, width: 100, height: 50, visible: true, locked, opacity: 1 });
const document = { id: "test", width: 800, height: 450, layers: [layer("a", 100, 100), layer("b", 300, 200), layer("c", 500, 250, true)] };

test("Layer equality ignores property insertion order but preserves layer order and edits", () => {
  const reordered = document.layers.map(item => Object.fromEntries(Object.entries(item).reverse()));
  assert.equal(sameRasterLayers(document.layers, reordered), true);
  assert.equal(sameRasterLayers(document.layers, [...reordered].reverse()), false);
  assert.equal(sameRasterLayers(document.layers, reordered.slice(1)), false);
  assert.equal(sameRasterLayers(document.layers, reordered.map(item => ({ ...item, visible: false }))), false);
});

test("Shift selection toggles membership and a drag keeps the existing selection", () => {
  assert.deepEqual(selectRasterLayers(document.layers, ["a"], "b", { toggle: true }), ["a", "b"]);
  assert.deepEqual(selectRasterLayers(document.layers, ["a", "b"], "a", { toggle: true }), ["b"]);
  assert.deepEqual(selectRasterLayers(document.layers, ["a", "b"], "a", { keep: true }), ["a", "b"]);
  assert.deepEqual(selectRasterLayers(document.layers, ["a", "b"], "a"), ["a"]);
  assert.deepEqual(selectRasterLayers(document.layers, ["gone", "b"], "missing"), ["b"]);
});

test("Multi-layer translation preserves spacing at boundaries and does not move locked layers", () => {
  const moved = translateRasterLayers(document, ["a", "b", "c"], 50, -20);
  assert.deepEqual(moved.map(({ x, y }) => [x, y]), [[150, 80], [350, 180], [500, 250]]);
  assert.equal(moved[2], document.layers[2]);
  for (const delta of [-100000, 100000]) {
    const bounded = translateRasterLayers(document, ["a", "b"], delta, delta);
    assert.equal(bounded[1].x - bounded[0].x, 200);
    assert.equal(bounded[1].y - bounded[0].y, 100);
    assert.ok(bounded.every(item => Math.abs(item.x) <= rasterLayerPositionLimit && Math.abs(item.y) <= rasterLayerPositionLimit));
  }
});

test("Shift movement locks the dominant canvas axis until released and preserves spacing and locks", () => {
  assert.deepEqual(constrainRasterDrag(0, 0, true), { dx: 0, dy: 0, axis: "" });
  assert.deepEqual(constrainRasterDrag(40, -12, true), { dx: 40, dy: 0, axis: "x" });
  assert.deepEqual(constrainRasterDrag(-5, 80, true), { dx: 0, dy: 80, axis: "y" });
  assert.deepEqual(constrainRasterDrag(-5, 80, true, "x"), { dx: -5, dy: 0, axis: "x" });
  assert.deepEqual(constrainRasterDrag(80, -5, true, "y"), { dx: 0, dy: -5, axis: "y" });
  assert.deepEqual(constrainRasterDrag(20, 80, false, "x"), { dx: 20, dy: 80, axis: "" });
  assert.deepEqual(constrainRasterDrag(20, 80, true), { dx: 0, dy: 80, axis: "y" });
  const doc = { ...document, layers: document.layers.map(item => ({ ...item, rotation: 37 })) };
  const delta = constrainRasterDrag(-1e6, 100, true);
  const moved = translateRasterLayers(doc, ["a", "b", "c"], delta.dx, delta.dy);
  assert.deepEqual(moved.map(item => item.y), doc.layers.map(item => item.y));
  assert.equal(moved[1].x - moved[0].x, 200); assert.equal(moved[0].rotation, 37);
  assert.deepEqual(moved[2], doc.layers[2]);
});

test("Selected layers scale around the shared opposite corner with locks and limits preserved", () => {
  const ids = ["a", "b", "c"];
  assert.deepEqual(rasterSelectionBounds(document.layers, ids), { x: 100, y: 100, width: 300, height: 150 });
  const next = resizeRasterSelection(document, ids, "nw", -300, -150);
  assert.deepEqual(next.map(({ x, y, width, height }) => [x, y, width, height]), [[-200, -50, 200, 100], [200, 150, 200, 100], [500, 250, 100, 50]]);
  assert.equal(document.layers[0].x, 100);
  const bounded = resizeRasterSelection(document, ids, "nw", -100000, -100000);
  assert.ok(bounded.every(item => item.width <= 8192 && item.height <= 8192));
  const atLimit = { ...document, layers: document.layers.map(item => ({ ...item, x: -rasterLayerPositionLimit + item.x })) };
  assert.throws(() => resizeRasterSelection(atLimit, ids, "nw", -100000, -100000), /Invalid layer/);
});

test("Canvas snapping aligns every edge and corner from inside or outside without clamping", () => {
  const bounds = rasterSelectionBounds(document.layers, ["a"]);
  for (const offset of [-4, 4]) {
    const topLeft = snapRasterDrag(bounds, document, -100 + offset, -100 + offset, 1);
    assert.deepEqual(topLeft, { dx: -100, dy: -100, guides: { x: 0, y: 0 } });
    const bottomRight = snapRasterDrag(bounds, document, 600 + offset, 300 + offset, 1);
    assert.deepEqual(bottomRight, { dx: 600, dy: 300, guides: { x: 800, y: 450 } });
    const outside = snapRasterDrag(bounds, document, -200 + offset, -150 + offset, 1);
    assert.deepEqual(outside, { dx: -200, dy: -150, guides: { x: 0, y: 0 } });
  }
  assert.deepEqual(snapRasterDrag(bounds, document, -111, -112, 1), { dx: -111, dy: -112, guides: { x: null, y: null } });
  assert.deepEqual(snapRasterDrag(bounds, document, -98, 900, 1), { dx: -98, dy: 900, guides: { x: null, y: null } }, "no distant infinite-edge attraction");
  assert.deepEqual(snapRasterDrag(null, document, 4, 5, 1), { dx: 4, dy: 5, guides: { x: null, y: null } });
});

test("Snapping tolerance stays six displayed pixels at every zoom and chooses the nearest edge", () => {
  const bounds = rasterSelectionBounds(document.layers, ["a"]);
  for (const scale of [.25, .75, 1, 2, 8]) {
    const close = snapRasterDrag(bounds, document, -100 + 5 / scale, 0, scale);
    assert.equal(close.dx, -100); assert.equal(close.guides.x, 0);
    const far = snapRasterDrag(bounds, document, -100 + 7 / scale, 0, scale);
    assert.equal(far.dx, -100 + 7 / scale); assert.equal(far.guides.x, null);
  }
  const tiny = snapRasterDrag({ x: -5, y: 100, width: 8, height: 10 }, document, 0, 0, 1);
  assert.equal(tiny.dx, -3, "right edge is nearer than the left");
});

test("Snapping respects Shift's axis and translated rotated groups exclude inherited locks", () => {
  const bounds = { x: 100, y: 3, width: 100, height: 50 };
  assert.deepEqual(snapRasterDrag(bounds, document, -98, 0, 1, "x"), { dx: -100, dy: 0, guides: { x: 0, y: null } });
  assert.deepEqual(snapRasterDrag({ ...bounds, x: 3, y: 100 }, document, 0, -98, 1, "y"), { dx: 0, dy: -100, guides: { x: null, y: 0 } });
  const doc = { ...document, folders: [{ id: "locked", name: "Locked", locked: true }], layers: [
    { ...document.layers[0], rotation: 31 }, { ...document.layers[1], rotation: -12 },
    { ...document.layers[2], locked: false, folderId: "locked" }
  ] };
  const ids = doc.layers.map(layer => layer.id), group = rasterSelectionBounds(doc.layers, ids, doc.folders);
  const delta = snapRasterDrag(group, doc, -group.x + 3, -group.y + 3, 1);
  const next = translateRasterLayers(doc, ids, delta.dx, delta.dy), snapped = rasterSelectionBounds(next, ids, doc.folders);
  assert.ok(Math.abs(snapped.x) <= .5 && Math.abs(snapped.y) <= .5, "rotated bounds align to the nearest native pixel");
  assert.equal(next[1].x - next[0].x, doc.layers[1].x - doc.layers[0].x);
  assert.equal(next[1].y - next[0].y, doc.layers[1].y - doc.layers[0].y);
  assert.equal(next[2], doc.layers[2]);
  assert.deepEqual(next.map(layer => layer.rotation), doc.layers.map(layer => layer.rotation));
});

test("Center scaling keeps single-layer centers fixed in rotated axes at every corner", () => {
  for (const rotation of [0, 32, -75, 180]) {
    const original = { ...document.layers[0], rotation, maskUrl: "/outputs/mask.png", blendMode: "multiply", adjustments: { brightness: 10 } };
    const doc = { ...document, layers: [original, ...document.layers.slice(1)] };
    for (const corner of ["nw", "ne", "sw", "se"]) for (const factor of [.5, 1.6]) {
      const delta = rotateLayerPoint((corner.includes("w") ? -1 : 1) * original.width * (factor - 1) / 2,
        (corner.includes("n") ? -1 : 1) * original.height * (factor - 1) / 2, rotation);
      const next = resizeRasterSelection(doc, ["a"], corner, delta.x, delta.y, true);
      const { x, y, width, height } = next[0];
      assert.equal(width, Math.round(original.width * factor)); assert.equal(height, Math.round(original.height * factor));
      assert.ok(Math.abs(x + width / 2 - original.x - original.width / 2) <= .5);
      assert.ok(Math.abs(y + height / 2 - original.y - original.height / 2) <= .5);
      assert.ok(sameRasterLayers([original], [{ ...next[0], x: original.x, y: original.y, width: original.width, height: original.height }]));
      assert.deepEqual(next.slice(1), doc.layers.slice(1));
    }
  }
});

test("Center scaling shares a group pivot and respects direct and inherited locks", () => {
  for (const corner of ["nw", "ne", "sw", "se"]) {
    const next = resizeRasterSelection(document, ["a", "b", "c"], corner, corner.includes("w") ? -150 : 150, corner.includes("n") ? -75 : 75, true);
    assert.deepEqual(next.map(({ x, y, width, height }) => [x, y, width, height]), [[-50, 25, 200, 100], [350, 225, 200, 100], [500, 250, 100, 50]]);
    const bounds = rasterSelectionBounds(next, ["a", "b", "c"]);
    assert.equal(bounds.x + bounds.width / 2, 250); assert.equal(bounds.y + bounds.height / 2, 175);
  }
  const folders = [{ id: "locked", name: "Locked", locked: true, visible: true, collapsed: false }];
  const doc = { ...document, folders, layers: document.layers.map(item => item.id === "b" ? { ...item, folderId: "locked" } : item) };
  const next = resizeRasterSelection(doc, ["a", "b", "c"], "se", 50, 25, true);
  assert.deepEqual(next.slice(1), doc.layers.slice(1));
  assert.equal(next[0].x + next[0].width / 2, 150); assert.equal(next[0].y + next[0].height / 2, 125);
  assert.deepEqual(resizeRasterSelection(doc, ["b", "c"], "se", 50, 25, true), doc.layers);
  const atLimit = { ...document, layers: document.layers.map(item => ({ ...item, x: -rasterLayerPositionLimit + item.x })) };
  assert.throws(() => resizeRasterSelection(atLimit, ["a", "b"], "nw", -100000, -100000, true), /Invalid layer/);
});

test("Batch duplication and reordering preserve paint order and skip locked layers", () => {
  let id = 0;
  const next = duplicateRasterSelection(document, ["a", "b", "c"], () => `copy${++id}`);
  assert.deepEqual(next.selectedIds, ["copy1", "copy2"]);
  assert.deepEqual(next.layers.map(item => item.id), ["a", "copy1", "b", "copy2", "c"]);
  assert.equal(next.layers[1].url, "/outputs/a.png");
  assert.equal(next.layers[1].name, "a copy"); assert.equal(document.layers.length, 3);
  assert.throws(() => duplicateRasterSelection({ ...document, width: 8192, height: 4000, layers: document.layers.map(item => ({ ...item, width: 8192, height: 4000 })) }, ["a"], () => "extra"), /too large/);
  assert.throws(() => duplicateRasterSelection({ ...document, layers: Array.from({ length: 24 }, (_, i) => layer(`${i}`, 0, 0)) }, ["0", "1"], () => `extra${++id}`), /1-24/);
  const stack = [layer("a", 0, 0), layer("b", 0, 0), layer("c", 0, 0), layer("d", 0, 0)];
  assert.deepEqual(dropRasterSelection(stack, ["a", "b"], "d").map(item => item.id), ["c", "d", "a", "b"]);
  assert.equal(dropRasterSelection(document.layers, ["a"], "c"), document.layers);
});

test("Comparison wipe uses displayed bounds, preserves grab offset and clamps both ends", () => {
  assert.equal(rasterComparisonPercent(350, { left: 100, width: 1000 }), 25);
  assert.equal(rasterComparisonPercent(360, { left: 100, width: 1000 }, 10), 25);
  assert.equal(rasterComparisonPercent(600, { left: 100, width: 2000 }), 25);
  assert.equal(rasterComparisonPercent(-100, { left: 100, width: 1000 }), 0);
  assert.equal(rasterComparisonPercent(2000, { left: 100, width: 1000 }), 100);
});

test("Rotation preserves single centers, snaps absolute angles and rotates groups around a shared pivot without moving locked layers", () => {
  const single = rotateRasterSelection(document, ["a"], 93, true);
  assert.equal(single[0].rotation, 90); assert.equal(single[0].x, 100); assert.equal(single[0].y, 100);
  const bounds = rasterSelectionBounds(single, ["a"]);
  assert.ok(Math.abs(bounds.width - 50) < 1e-6 && Math.abs(bounds.height - 100) < 1e-6);
  const angled = { ...document, layers: document.layers.map((item, i) => i ? item : { ...item, rotation: 7 }) };
  assert.equal(rotateRasterSelection(angled, ["a"], 3, true)[0].rotation, 15);
  const group = rotateRasterSelection(document, ["a", "b", "c"], 90);
  assert.deepEqual(group.map(({ x, y, rotation }) => [x, y, rotation || 0]), [[250, 50, 90], [150, 250, 90], [500, 250, 0]]);
  assert.equal(sameRasterLayers(single, document.layers), false);
  assert.equal(sameRasterLayers(rotateRasterSelection(document, ["a"], 360), document.layers), true);
  assert.deepEqual(rotateRasterSelection(document, ["c"], 30), document.layers);
  assert.deepEqual(rotateRasterSelection(document, ["a"], NaN), document.layers);
});

test("Rotated resizing holds the opposite corner fixed and keeps rotation through move and duplication", () => {
  const doc = { ...document, layers: rotateRasterSelection(document, ["a"], 32) };
  const cornerPoint = (layer, corner) => {
    const offset = rotateLayerPoint((corner.includes("w") ? -1 : 1) * layer.width / 2, (corner.includes("n") ? -1 : 1) * layer.height / 2, layer.rotation);
    return { x: layer.x + layer.width / 2 + offset.x, y: layer.y + layer.height / 2 + offset.y };
  };
  for (const [corner, opposite] of [["nw", "se"], ["ne", "sw"], ["sw", "ne"], ["se", "nw"]]) {
    const delta = rotateLayerPoint(corner.includes("w") ? -30 : 30, corner.includes("n") ? -15 : 15, 32);
    const next = resizeRasterSelection(doc, ["a"], corner, delta.x, delta.y)[0];
    assert.equal(next.rotation, 32); assert.equal(next.width, 130); assert.equal(next.height, 65);
    const before = cornerPoint(doc.layers[0], opposite), after = cornerPoint(next, opposite);
    assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < .8);
  }
  assert.equal(translateRasterLayers(doc, ["a"], 2, 2)[0].rotation, 32);
  assert.equal(duplicateRasterSelection(doc, ["a"], () => "copy").layers[1].rotation, 32);
  const large = rotatedLayerBounds({ x: 0, y: 0, width: 500, height: 500, rotation: 45 });
  assert.ok(large.width > 700 && large.height > 700);
});
