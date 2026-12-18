import test from "node:test";
import assert from "node:assert/strict";
import { batchDependencyEdges, batchLanes, batchPlan, batchPreviewSources, batchRunSources, createBatchInputs, moveBatchSlot, normalizeBatchSlots, runBatchRows } from "../src/batchNode.js";
import { runRunnableNodesByDependencyOrder } from "../src/nodeRunner.js";

const source = (id, kind = "image") => ({ id, type: kind, data: { title: id } });
const wire = (node, port, target, input) => ({ source: node, edge: {
  from: { nodeId: node.id, port }, to: { nodeId: target, port: input }
} });

function setup(kinds) {
  const batch = source("sequence", "batch");
  const ports = {}, inputs = {};
  batch.data.batchSlots = kinds.map((kind, i) => {
    const id = "batchIn" + i;
    const node = source("source" + i, kind);
    ports[id] = [wire(node, kind + "Out", batch.id, id)];
    inputs[kind + "In"] = [wire(batch, kind + "Out", "model", kind + "In")];
    return { kind, id };
  });
  return { batch, ports, inputs, plan: () => batchPlan(inputs, { sequence: ports }) };
}

test("Batch Run All targets distinct runnable inputs, not static, missing, muted or unrelated sources", () => {
  const { batch, ports } = setup(["image", "image", "image", "image", "image", "video", "audio"]);
  const slots = batch.data.batchSlots;
  assert.deepEqual(batchRunSources(slots, ports), []);
  const board = source("board", "storyboard"), video = source("film", "videoModel");
  ports.batchIn0 = [wire(board, "frameOut:first", batch.id, "batchIn0")];
  ports.batchIn1 = [wire({ ...board }, "frameOut:last", batch.id, "batchIn1")];
  ports.batchIn2[0].source = { ...source("disabled", "imageModel"), data: { nodeDisabled: true } };
  delete ports.batchIn3;
  ports.batchIn5[0].source = video;
  ports.mutedInputs = [wire(source("muted", "audioModel"), "audioOut", batch.id, "batchIn6")];
  delete ports.batchIn6;
  ports.batchIn7 = [wire(source("extra", "imageModel"), "imageOut", batch.id, "batchIn7")];
  assert.deepEqual(batchRunSources(slots, ports), [board, video]);
});

test("Preview follows only the selected lane in slot order, preserving full history and skipping unavailable rows", () => {
  const { batch, ports } = setup(["image", "prompt", "image", "image", "image", "image"]);
  batch.data.batchSlots = moveBatchSlot(batch.data.batchSlots, "batchIn5", "batchIn0");
  ports.mutedInputs = ports.batchIn2;
  delete ports.batchIn2;
  delete ports.batchIn3;
  ports.batchIn5[0].edge.from.port = "frameOut:opening";
  const seen = [];
  const [group] = batchPreviewSources(batch, "imageOut", ports, ({ source, edge }) => {
    seen.push(edge.from.port);
    if (source.id === "source4") return null;
    const urls = source.id === "source0" ? ["one", "two"] : ["opening"];
    return { items: urls.map(url => ({ url, type: "image", sourceNodeId: source.id })) };
  });
  assert.deepEqual(seen, ["frameOut:opening", "imageOut", "imageOut"]);
  assert.deepEqual(group.items.map(i => [i.url, i.batchSlotId, i.sourceNodeId]), [
    ["opening", "batchIn5", "source5"], ["one", "batchIn0", "source0"], ["two", "batchIn0", "source0"]
  ]);
  assert.equal(group.id, "sequence:imageOut");
  assert.deepEqual(batchPreviewSources(batch, "videoOut", ports, assert.fail), []);
});

test("Batch selects live source ports and ready storyboard frames, never the composite", () => {
  const board = source("board", "storyboard");
  const outputs = node => node === board ? [{ id: "boardOut" }, { id: "frameOut:first" }, { id: "frameOut:pending", disabled: true }, { id: "frameOut:last" }] : [{ id: "imageOut" }];
  const { slots, edges } = createBatchInputs("b", [board, source("still")], outputs, () => "image", { image: "blue" });
  assert.deepEqual(edges.map(e => e.from.port), ["frameOut:first", "frameOut:last", "imageOut"]);
  assert.deepEqual(edges.map(e => e.to.port), slots.map(s => s.id));
  assert.deepEqual(batchLanes(slots).map(l => l.id), ["imageOut"]);
  assert.ok(edges.every(e => e.color === "blue"));
  const mixed = createBatchInputs("mixed", [source("a", "prompt"), source("b"), source("c", "prompt")],
    () => [{ id: "out" }], node => node.type, {});
  assert.deepEqual(mixed.slots.map(slot => slot.id), ["batchIn0", "batchIn2", "batchIn1"]);
  assert.match(createBatchInputs("b", [source("empty")], () => [], () => "", {}).issue, /empty/);
});

test("Batch pairs by lane position, reuses singletons and leaves ordinary wires and originals alone", () => {
  const { batch, ports, inputs, plan } = setup(["prompt", "image", "camera", "prompt", "image"]);
  const shared = wire(source("grade", "style"), "styleOut", "model", "styleIn");
  inputs.styleIn = [shared];
  const slots = batch.data.batchSlots;
  batch.data.batchSlots = moveBatchSlot(slots, "batchIn4", "batchIn1");
  const { rows, count } = plan();
  assert.equal(count, 2);
  assert.deepEqual(rows.map(row => [row.promptIn[0].source.id, row.imageIn[0].source.id, row.cameraIn[0].source.id]),
    [["source0", "source4", "source2"], ["source3", "source1", "source2"]]);
  assert.ok(rows.every(row => row.styleIn[0] === shared && row.imageIn[0].edge.to.nodeId === "model"));
  assert.equal(ports.batchIn1[0].edge.to.nodeId, "sequence");
  assert.equal(slots[1].id, "batchIn1");
  assert.equal(moveBatchSlot(slots, "batchIn0", "batchIn1"), slots);
  assert.deepEqual(moveBatchSlot(slots, "batchIn0", "batchIn3").map(s => s.id),
    ["batchIn3", "batchIn1", "batchIn2", "batchIn0", "batchIn4"]);
  assert.equal(batchPlan({ styleIn: [shared] }, {}), null);
  assert.deepEqual(normalizeBatchSlots([...slots, slots[1], { id: "__proto__", kind: "prompt" }, null]), slots);
});

test("Only connected outputs contribute to counts. Missing, mismatched, conflicting or looping inputs stop before submission", async () => {
  const { inputs, ports, plan } = setup(["image", "prompt", "prompt", "image", "image"]);
  assert.match(plan().issue, /Match Batch counts/);
  delete inputs.promptIn;
  assert.equal(plan().count, 3);
  inputs.imageIn.push(inputs.imageIn[0]);
  assert.match(plan().issue, /only one/);
  inputs.imageIn.pop();
  ports.batchIn3[0].source.id = "model";
  assert.match(plan().issue, /itself/);
  delete ports.batchIn3;
  await assert.rejects(runBatchRows(plan(), () => assert.fail("Invalid row reached preparation")), /missing Batch input/);
});

test("Director slots keep the source package intact and cannot compete with another Director on the same port", () => {
  const { inputs, ports, plan } = setup(["director", "director"]);
  ports.batchIn1[0].source.data.resultText = "Second scene";
  assert.equal(plan().rows[1].directorIn[0].source.data.resultText, "Second scene");
  inputs.directorIn.push(wire(source("other", "skillDirector"), "directorOut", "model", "directorIn"));
  assert.match(plan().issue, /other source/);
});

test("Batch validates every row before submitting and stops on first failure without losing successful rows", async () => {
  const { plan } = setup(["image", "image", "image"]);
  let submissions = 0;
  await assert.rejects(runBatchRows(plan(), (_, i) => {
    if (i === 2) throw new Error("Missing image");
    return () => { submissions++; };
  }), /row 3: Missing/);
  assert.equal(submissions, 0);
  const published = [];
  await assert.rejects(runBatchRows(plan(), (_, i) => async () => {
    submissions++;
    if (i === 1) throw new Error("Unconfirmed");
    return [{ url: "first" }];
  }, (items, n) => published.push([items.map(item => item.url), n])), /row 2 of 3.*Unconfirmed/);
  assert.deepEqual(published, [[["first"], 1]]);
  assert.equal(submissions, 2);
});

test("Run All waits on source models feeding the connected lane and skips their downstream model on failure", async () => {
  const { batch, ports, inputs } = setup(["image", "image", "prompt"]);
  const nodes = [source("model", "imageModel"), source("source0", "imageModel"), source("source1", "imageModel")];
  const edges = [...Object.values(ports).map(items => items[0].edge), inputs.imageIn[0].edge];
  const routing = batchDependencyEdges([...nodes, batch], edges);
  assert.deepEqual(routing.slice(edges.length).map(e => e.from.nodeId), ["source0", "source1"]);
  const order = [];
  const result = await runRunnableNodesByDependencyOrder(nodes, routing, {
    delayMs: 0, runNode: async node => { order.push(node.id); return { status: node.id === "source1" ? "error" : "complete" }; }
  });
  assert.deepEqual(order, ["source0", "source1"]);
  assert.deepEqual(result, { completed: 1, failed: 1, skipped: 1 });
});
