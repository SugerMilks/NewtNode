import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canCollapseGroup, canvasGroupView, groupConnectionError, groupOptions, groupPortChoices, groupStatus, hasMultipleCanvasItems, wholeGroupSelection } from "../src/canvasGroups.js";
import { cloneGroup, remapImportedGraph } from "../src/workflowState.js";
import { nodeIsWorking, copyCanvasGraph } from "../src/projectCanvases.js";
import { createConnectionHarness } from "./helpers/connectionHarness.js";

const editor = readFileSync(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
const out = nodeId => ({ nodeId, port: "imageOut" });
const input = nodeId => ({ nodeId, port: "imageIn" });
const edge = (a, b) => ({ id: a + b, from: out(a), to: input(b), color: "blue" });
const port = (_, id) => ({ id, color: "blue", label: "Image" });
const group = (id, nodeIds) => ({ id, name: id, canvasId: "canvas", nodeIds, x: 14, y: 24, width: 820, height: 530, collapsed: true });
function graph() {
  return {
    nodes: ["src", "first", "second", "dest", "other"].map((id, i) => ({
      id, type: "imageModel", canvasId: "canvas", x: 250 * i, y: 50, data: { title: "Shot", status: "ready" }
    })),
    edges: [edge("src", "first"), edge("first", "second"), edge("second", "dest"), edge("second", "other")],
    groups: [{ ...group("main", ["first", "second"]), exposedPorts: [
      { ...input("first"), side: "input" }, { ...out("first"), side: "output" }
    ] }]
  };
}

test("collapse is only a projection: keep external wiring, one handle per endpoint and distinct captions", () => {
  const data = graph(), original = structuredClone(data);
  const view = canvasGroupView(data, port), card = view.cards.get("main");
  assert.deepEqual(view.edges.map(e => e.id), ["srcfirst", "seconddest", "secondother"]);
  assert.deepEqual(card.internalEdges, [data.edges[1]]);
  assert.deepEqual(card.input.map(i => i.key), ["first:imageIn"]);
  assert.deepEqual(card.output.map(i => i.key), ["first:imageOut", "second:imageOut"]);
  assert.deepEqual(card.output.map(i => i.caption), ["Shot 1", "Shot 2"]);
  assert.equal(card.output[0].port.color, "blue");
  assert.equal(card.connected.has("first:imageOut"), false);
  assert.deepEqual(data, original);
  data.groups[0].collapsed = false;
  assert.strictEqual(canvasGroupView(data, port).edges, data.edges);
});

test("expanded groups retain valid return positions on reload but copies never move the original neighbors", () => {
  const data = graph(), main = data.groups[0];
  const move = { kind: "node", id: "src", x: 0, y: 50, toX: 1120, toY: 50 };
  main.collapsed = false;
  main.expansionMoves = [move, null, { ...move, x: NaN }, { ...move, kind: "edge" }];
  assert.deepEqual(groupOptions(main, main.nodeIds).expansionMoves, [move]);
  assert.equal(groupOptions({ ...main, collapsed: true }, main.nodeIds).expansionMoves, undefined);
  assert.equal(copyCanvasGraph(data, "canvas", "copy").groups[0].expansionMoves, undefined);
});

test("the selection toolbar counts a collapsed group as one visible item, even when locked", () => {
  const data = graph();
  data.groups.push({ ...group("targets", ["dest", "other"]), locked: true });
  const view = canvasGroupView(data, port);
  assert.equal(hasMultipleCanvasItems(view, []), false);
  assert.equal(hasMultipleCanvasItems(view, ["src"]), false);
  assert.equal(hasMultipleCanvasItems(view, ["first", "second"]), false);
  assert.equal(hasMultipleCanvasItems(view, ["dest", "other"]), false);
  assert.equal(hasMultipleCanvasItems(view, ["first", "second", "src"]), true);
  assert.equal(hasMultipleCanvasItems(view, ["src", "first", "second"]), true);
  assert.equal(hasMultipleCanvasItems(view, ["first", "second", "dest", "other"]), true);
  data.groups[0].collapsed = false;
  assert.equal(hasMultipleCanvasItems(canvasGroupView(data, port), ["first", "second"]), true);
});

test("wires between groups use both real endpoints and disconnect leaves manual exposures available", () => {
  const data = graph();
  data.groups.push(group("targets", ["dest", "other"]));
  const view = canvasGroupView(data, port);
  assert.equal(view.cards.get("targets").input.length, 2);
  assert.equal(view.cards.get("main").output.length, 2);
  data.edges = [];
  const detached = canvasGroupView(data, port);
  assert.equal(detached.cards.get("targets").input.length, 0);
  assert.deepEqual(detached.cards.get("main").output.map(i => i.node.id), ["first"]);
  assert.equal(detached.cards.get("main").input[0].node.id, "first");
});

test("a compact drop cannot rewire internal nodes or replace a hidden single input", () => {
  const data = graph();
  data.nodes.find(n => n.id === "second").type = "autoAspect";
  const groupView = canvasGroupView(data, port);
  for (const from of [out("first"), out("src")]) {
    const h = createConnectionHarness(editor, { ...data, groupView, draftEdge: { from, color: "blue" },
      document: { elementFromPoint: () => ({ closest: () => ({ dataset: { nodeId: "second", portId: "imageIn" } }) }) } });
    h.finishConnection({ clientX: 10, clientY: 20 });
    assert.match(h.state.status, /Expand the group/);
    assert.strictEqual(h.state.edges, data.edges);
    assert.equal(h.state.undoCount, 0);
    assert.deepEqual(h.state.patches, []);
  }
});

test("old or malformed group data never exposes missing members or creates duplicate ports", () => {
  const ref = { ...input("first"), side: "input" };
  const data = graph(), [main] = data.groups;
  assert.deepEqual(groupOptions({}, main.nodeIds), {});
  const options = groupOptions({ locked: true, exposedPorts: [null, ref, ref,
    { ...ref, side: "bad" }, { ...ref, nodeId: "unrelated" }] }, main.nodeIds);
  assert.deepEqual(options, { locked: true, exposedPorts: [ref] });
  assert.deepEqual(groupPortChoices([{ ...main, ...options }], ref), []);
  assert.equal(groupPortChoices([main], ref)[0].exposed, true);
  assert.deepEqual(groupOptions(options, []), {});
  const card = canvasGroupView(data, () => null).cards.get("main");
  assert.equal(card.output.length, 1);
  assert.equal(card.output[0].port.disabled, true);
});

test("lock and collapse are independent on load, selection and wiring", () => {
  const data = graph(), [main] = data.groups;
  for (const collapsed of [false, true]) {
    for (const locked of [false, true]) {
      const saved = groupOptions({ locked, collapsed }, main.nodeIds);
      assert.equal(Boolean(saved.collapsed), collapsed);
      assert.equal(Boolean(saved.locked), locked);
      data.groups = [{ ...main, collapsed, locked }];
      const view = canvasGroupView(data, port);
      assert.equal(view.owner.has("first"), collapsed);
      assert.equal(view.lockedIds.has("second"), locked);
      assert.equal(view.lockedIds.has("src"), false);
      assert.equal(hasMultipleCanvasItems(view, main.nodeIds), !locked && !collapsed);
      assert.equal(hasMultipleCanvasItems(view, ["src", ...main.nodeIds]), true);
      assert.deepEqual(wholeGroupSelection(view, ["first"]), locked || collapsed ? main.nodeIds : ["first"]);
      const error = groupConnectionError(view, data.edges, out("first"), input("second"), () => false);
      assert.equal(Boolean(error), locked || collapsed);
      if (locked) assert.match(error, /Unlock/);
    }
  }
});

test("nested groups cannot expose, move or replace part of a locked workflow", () => {
  const data = graph(), [main] = data.groups;
  data.groups.push({ ...group("outer", ["src", ...main.nodeIds]), locked: true, collapsed: false });
  const view = canvasGroupView(data, port);
  assert.deepEqual(groupPortChoices(data.groups, main.exposedPorts[0]), []);
  assert.deepEqual(new Set(wholeGroupSelection(view, ["second"])), new Set(["src", ...main.nodeIds]));
  assert.match(groupConnectionError(view, data.edges, out("other"), input("first"), () => true), /Unlock/);
  assert.equal(groupConnectionError(view, data.edges, out("second"), input("outside"), () => true), "");
});

test("independent group snapshots and copied canvases retain locks and remap exposed inputs and outputs", () => {
  const data = graph(), [main] = data.groups;
  main.locked = true;
  const snapshot = cloneGroup(main);
  snapshot.exposedPorts[0].port = "changed";
  assert.equal(main.exposedPorts[0].port, "imageIn");
  for (const next of [remapImportedGraph(data, { x: 10, y: 10 }), copyCanvasGraph(data, "canvas", "copy")]) {
    const [copy] = next.groups;
    assert.equal(copy.collapsed, true);
    assert.equal(copy.locked, true);
    assert.notEqual(copy.id, main.id);
    assert.deepEqual(copy.exposedPorts.map(p => p.nodeId), [next.nodes[1].id, next.nodes[1].id]);
    assert.deepEqual(copy.nodeIds, [next.nodes[1].id, next.nodes[2].id]);
    assert.equal(canvasGroupView(next, port).cards.get(copy.id).input.length, 1);
  }
});

test("prevent overlapping collapse and show only the outer card for nested groups", () => {
  const data = graph(), [main] = data.groups;
  const outer = group("outer", ["src", ...main.nodeIds]);
  assert.equal(canCollapseGroup(group("conflict", ["second", "dest"]), data.groups), false);
  assert.equal(canCollapseGroup(outer, data.groups), true);
  data.groups.push(outer);
  const view = canvasGroupView(data, port);
  assert.deepEqual([...view.cards.keys()], ["outer"]);
  assert.equal(view.hiddenGroups.has("main"), true);
  assert.equal(view.owner.get("second").group, outer);
});

test("group indicators track active jobs and errors independently", () => {
  const members = [{ data: { title: "Frame", storyboardFrames: [{ status: "running" }] } },
    { data: { title: "Render", status: "error" } }, { data: { title: "Chat", assistantBusy: true } }];
  assert.deepEqual(groupStatus(members, nodeIsWorking), { pending: ["Frame", "Chat"], failures: ["Render"] });
  assert.deepEqual(groupStatus(graph().nodes, nodeIsWorking), { pending: [], failures: [] });
});
