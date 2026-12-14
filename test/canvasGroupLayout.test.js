import test from "node:test";
import assert from "node:assert/strict";
import { canvasGroupView } from "../src/canvasGroups.js";
import { applyCanvasPositions, groupExpansionPositions } from "../src/canvasGroupLayout.js";
import { groupToRect, rectsOverlap } from "../src/nodeGeometry.js";

const node = (id, x, y, width = 100, height = 100) => ({ id, x, y, width, height, data: { title: id } });
const edge = (a, b) => ({ from: { nodeId: a, port: "out" }, to: { nodeId: b, port: "in" } });
const opening = { id: "open", x: 0, y: 0, width: 800, height: 600, nodeIds: ["a", "b"] };
function scene(nodes, groups = [], edges = []) {
  return { nodes: [node("a", 50, 60), node("b", 320, 60), ...nodes], groups: [opening, ...groups], edges };
}
function expand(graph, options = {}) {
  const view = canvasGroupView(graph, (_, id) => ({ id }));
  return groupExpansionPositions(graph, view, graph.groups[0], { nodeRect: groupToRect, ...options });
}
function moved(graph, positions) {
  return { ...graph, nodes: applyCanvasPositions(graph.nodes, positions.nodes), groups: applyCanvasPositions(graph.groups, positions.groups) };
}

test("expansion clears all four edges without shifting the anchor, changing membership or drifting on reopen", () => {
  const graph = scene([node("left", -90, 120), node("right", 804, 220), node("top", 220, -60),
    node("bottom", 160, 520), node("far", 1200, 200)], [], [edge("a", "right"), edge("left", "b")]);
  const before = structuredClone(graph);
  const changes = expand(graph);
  assert.deepEqual(changes.nodes, new Map([
    ["left", { x: -128, y: 120 }], ["right", { x: 828, y: 220 }],
    ["top", { x: 220, y: -128 }], ["bottom", { x: 160, y: 628 }]
  ]));
  assert.equal(changes.groups.size, 0);
  assert.deepEqual(graph, before);
  const result = moved(graph, changes);
  assert.equal(expand(result).nodes.size, 0);
  assert.strictEqual(result.nodes[0], graph.nodes[0]);
  assert.strictEqual(result.nodes.at(-1), graph.nodes.at(-1));
});

test("a connected workflow moves together past occupied space, without blocking on empty space between cards", () => {
  const graph = scene([node("first", 730, 100), node("second", 1120, 100), node("stay", 860, 100),
    node("above", 300, -250), node("below", 300, 900)], [],
    [edge("first", "second"), edge("second", "first"), edge("above", "below")]);
  const changes = expand(graph);
  assert.deepEqual(changes.nodes, new Map([["first", { x: 988, y: 100 }], ["second", { x: 1378, y: 100 }]]));
  assert.equal(expand(moved(graph, changes)).nodes.size, 0);
});

test("both kinds of neighboring group move as rigid units, including nested hidden cards and locked members", () => {
  for (const collapsed of [true, false]) {
    const other = { id: "other", x: 700, y: 100, width: 640, height: 340, nodeIds: ["c", "d"], locked: true, collapsed };
    const child = { ...other, id: "child", x: 1050, width: 250, nodeIds: ["d"], collapsed: true };
    const graph = scene([node("c", 860, 180), node("d", 1140, 160)], [other, child]);
    const changes = expand(graph, { snap: true });
    const result = moved(graph, changes);
    for (const item of [...graph.nodes.slice(2), other, child]) {
      const next = changes.nodes.get(item.id) || changes.groups.get(item.id);
      assert.deepEqual(next, { x: item.x + 140, y: item.y });
    }
    assert.equal(result.groups[1].locked, true);
    assert.equal(result.groups[1].collapsed, collapsed);
    assert.equal(expand(result).nodes.size, 0);
  }
});

test("measure visible geometry: allow compact neighbors, but clear members extending beyond their backdrop", () => {
  const compact = { id: "compact", x: -600, y: 100, width: 900, height: 900, collapsed: true, nodeIds: ["hidden"] };
  const graph = scene([node("hidden", 310, 300), node("near", 930, 120)], [compact]);
  const changes = expand(graph, {
    nodeRect: item => {
      assert.notEqual(item.id, "hidden");
      return groupToRect(item.id === "b" ? { ...item, width: 660 } : item);
    },
    groupRect: item => groupToRect(item === compact ? { ...item, width: 356, height: 110 } : item)
  });
  assert.deepEqual(changes.nodes, new Map([["near", { x: 930, y: 188 }]]));
  assert.equal(changes.groups.size, 0);
});

test("opening a nested group does not pull siblings out of a locked parent", () => {
  const parent = { id: "parent", x: -50, y: -50, width: 1050, height: 740, nodeIds: ["a", "b", "sibling"], locked: true };
  const graph = scene([node("sibling", 810, 100), node("outside", 700, 550)], [parent]);
  const changes = expand(graph);
  assert.deepEqual([...changes.nodes.keys()], ["outside"]);
  assert.equal(changes.groups.size, 0);
  assert.equal(expand(moved(graph, changes)).nodes.size, 0);
});

test("crowded expansions leave no new collisions and position changes preserve live job data", () => {
  const graph = scene(Array.from({ length: 15 }, (_, i) => node("near" + i, 180 + (i % 5) * 140, 100 + Math.floor(i / 5) * 160)));
  const positions = expand(graph);
  const live = { status: "complete", resultUrl: "/outputs/finished.png" };
  graph.nodes[2].data = live;
  const result = moved(graph, positions);
  assert.strictEqual(result.nodes[2].data, live);
  const occupied = [groupToRect(opening)];
  for (const item of result.nodes.slice(2)) {
    const rect = groupToRect(item);
    assert.ok(!occupied.some(other => rectsOverlap(rect, other)));
    occupied.push(rect);
  }
  assert.equal(expand(result).nodes.size, 0);
});
