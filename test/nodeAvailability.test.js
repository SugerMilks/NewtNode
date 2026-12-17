import test from "node:test";
import assert from "node:assert/strict";
import { nodeApi } from "../src/api/newtApi.js";
import { enabledEdges, inputMuted } from "../src/nodeAvailability.js";
import { addFilmDirectorScene, switchFilmDirectorScene } from "../src/filmDirectorScenes.js";
import { directorCanvasActivity, directorUnusedInputs, filmDirectorPlan } from "../src/filmDirectorPlan.js";
import { createFilmDirectorRevisionSnapshot } from "../src/filmDirectorRevision.js";
import { runSkillDirectorNode } from "../src/nodeRunners/skillDirector.js";
import { batchPlan } from "../src/batchNode.js";
import { isRunnableNode } from "../src/nodeRunner.js";
import { remapImportedGraph } from "../src/workflowState.js";

const wire = (nodeId, port, target, input) => ({
  id: nodeId + input, from: { nodeId, port }, to: { nodeId: target, port: input }
});
const source = { id: "image", type: "image", x: 0, y: 0, data: { title: "Coast", resultUrl: "/uploads/coast.png" } };
const edge = wire("image", "imageOut", "director", "locationIn");
const muted = { skillDirectorDisabledInputs: [{ nodeId: source.id, port: "imageOut", input: "locationIn" }] };

test("finished scenes follow final tags only and never disable shared sources globally", () => {
  const locations = ["Location", "Location2"].map((title, index) => ({
    source: { id: title, type: "image", data: { title, resultUrl: "/uploads/" + index + ".png" } },
    edge: wire(title, "imageOut", "director", "locationIn")
  }));
  const director = { id: "director", type: "skillDirector", data: { skillDirectorBuilt: true,
    sceneOverview: "@Location", lastRunReferenceTags: ["@Location"], skillDirectorRevisionNotes: "Remove @Location",
    skillDirectorLocks: { setup: true }, resultText: "A scene at @LOCATION2." } };
  const graph = { nodes: [director, ...locations.map(row => row.source)], edges: locations.map(row => row.edge) };
  const before = structuredClone(graph);
  const activity = () => directorCanvasActivity(graph, () => ({ locationIn: locations }));
  assert.deepEqual([...activity().unusedNodes], ["Location"]);
  assert.deepEqual([...activity().unusedEdges], [locations[0].edge.id]);
  assert.deepEqual(graph, before);
  graph.edges.push(wire("Location", "imageOut", "another", "imagePromptIn"));
  assert.equal(activity().unusedNodes.size, 0);
  assert.deepEqual([...activity().unusedEdges], [locations[0].edge.id]);
  director.data.resultText = "A scene at @Location.";
  assert.deepEqual([...activity().unusedNodes], ["Location2"]);
});

test("draft eligibility matches the planning payload and ignores superseded coverage", async t => {
  let payload;
  t.mock.method(nodeApi, "runSkillDirector", async body => {
    payload = body;
    return { response: { ok: true }, data: { text: "Test" } };
  });
  const other = { id: "forest", type: "image", data: { title: "Forest", resultUrl: "/uploads/forest.png" } };
  const incoming = { locationIn: [{ source, edge }, { source: other, edge: wire(other.id, "imageOut", "director", "locationIn") }] };
  const data = { skillVideoModel: "Seedance 2.5", sceneOverview: "A sunrise in the forest.", skillDirectorStaleStages: { overviewEdited: true },
    lastRunReferenceTags: ["@Coast"], skillDirectorOutputStale: true, resultText: "Old @Coast", shotList: "CUT 1: @Coast" };
  assert.equal(directorUnusedInputs({}, incoming).size, 0, "blank scenes leave assets available");
  const unused = directorUnusedInputs(data, incoming);
  assert.deepEqual([...unused], [incoming.locationIn[0]]);
  await runSkillDirectorNode({ node: { id: "director", type: "skillDirector", data }, incoming, sourceLabel: s => s.data.title });
  assert.deepEqual(payload.locationInputs.map(item => item.url), [other.data.resultUrl]);
  assert.equal(directorUnusedInputs({ ...data, skillDirectorLocks: { shotList: true } }, incoming).size, 0);
});

test("style context is automatic, video and music follow their own settings", () => {
  const board = { source }, clip = { source }, track = { source };
  const incoming = { styleIn: [board], referenceVideoIn: [clip], musicIn: [track] };
  const data = { skillDirectorBuilt: true, resultText: "A finished scene", skillDirectorVisualStyle: false };
  assert.deepEqual(directorUnusedInputs(data, incoming), new Set([clip, track]));
  assert.equal(directorUnusedInputs({ ...data, skillApproach: "montage", skillDirectorReferenceVideoOptions: { camera: true } }, incoming).size, 0);
});

test("legacy scene exclusions survive scene changes, versions and copied node IDs", () => {
  const data = { ...muted, sceneName: "Coast", skillDirectorRevisionHistory: [{ snapshot: createFilmDirectorRevisionSnapshot(muted) }] };
  const director = { id: "director", type: "skillDirector", data, x: 400, y: 0 };
  assert.ok(inputMuted(source, director, edge));
  assert.ok(!inputMuted(source, director, wire("image", "imageOut", "director", "imageIn")));
  Object.assign(data, addFilmDirectorScene(data));
  assert.ok(!inputMuted(source, director, edge));
  Object.assign(data, switchFilmDirectorScene(data, data.skillDirectorScenes[0].id));
  assert.ok(inputMuted(source, director, edge));
  const copy = remapImportedGraph({ nodes: [source, director], edges: [edge] });
  const [image, dir] = copy.nodes;
  assert.notEqual(image.id, source.id);
  assert.ok(inputMuted(image, dir, copy.edges[0]));
  assert.equal(dir.data.skillDirectorScenes[0].state.skillDirectorDisabledInputs[0].nodeId, image.id);
  assert.equal(dir.data.skillDirectorRevisionHistory[0].snapshot.skillDirectorDisabledInputs[0].nodeId, image.id);
  assert.equal(data.skillDirectorDisabledInputs[0].nodeId, source.id);
});

test("disabled nodes are neither runnable nor dependencies; scene switches affect only the chosen route", () => {
  const director = { id: "director", type: "skillDirector", data: muted };
  const model = { id: "model", type: "imageModel", data: {} };
  const image = wire("image", "imageOut", model.id, "imagePromptIn");
  const active = () => enabledEdges([source, director, model], [edge, image]);
  assert.deepEqual(active(), [image]);
  assert.equal(isRunnableNode(model), true);
  model.data.nodeDisabled = true;
  assert.equal(isRunnableNode(model), false);
  assert.deepEqual(active(), []);
});

test("muting a used reference makes the plan stale without editing tags or breaking locked coverage", () => {
  const draft = { sceneOverview: "At the @Coast", shotList: "CUT 1: @Coast", styleDirection: "Daylight", motionDirection: "Static",
    skillDirectorLocks: { scene: true, motion: true, shotList: true } };
  const incoming = { locationIn: [{ source, edge }] };
  const saved = { ...draft, ...filmDirectorPlan(draft, incoming).patch, skillDirectorStaleStages: {}, skillDirectorBuilt: true };
  const plan = filmDirectorPlan({ ...saved, ...muted }, { mutedInputs: incoming.locationIn });
  assert.equal(plan.inputsChanged, true);
  assert.deepEqual(plan.conflicts, []);
  assert.deepEqual(plan.references, []);
  assert.equal(plan.patch.shotList, undefined);
  assert.equal(plan.patch.sceneOverview, undefined);
  assert.equal(filmDirectorPlan({ ...saved, ...plan.patch }, incoming).inputsChanged, true);
});

test("muted Director references and cached camera analysis never enter the request", async t => {
  let payload;
  t.mock.method(nodeApi, "runSkillDirector", async value => {
    payload = value;
    return { response: { ok: true }, data: { text: "Test" } };
  });
  const node = { id: "director", type: "skillDirector", data: { ...muted, skillVideoModel: "Seedance 2.5",
    skillDirectorReferenceVideoOptions: { camera: true }, skillDirectorReferenceVideoAnalysis: "Old camera",
    skillDirectorReferenceVideoAnalysisSource: "/uploads/previous.mp4", skillDirectorReferenceVideoBlueprint: { shotCount: 4 },
    sceneOverview: "At the @Coast", shotList: "CUT 1: @Coast" } };
  await runSkillDirectorNode({ node, incoming: { mutedInputs: [{ edge, source }] }, sourceLabel: s => s.data.title });
  assert.deepEqual(payload.locationInputs, []);
  assert.deepEqual(payload.videoInputs, []);
  assert.equal(payload.referenceVideoMode, "");
  assert.equal(payload.referenceVideoAnalysis, "");
  assert.equal(payload.referenceVideoAnalysisSource, "");
  assert.deepEqual(payload.referenceVideoBlueprint, {});
  assert.equal(node.data.skillDirectorReferenceVideoOptions.camera, true);
});

test("Batch skips a muted row in every paired lane, and still reports missing connections", () => {
  const slots = ["prompt", "prompt", "image", "image"].map((kind, i) => ({ kind, id: "batchIn" + i }));
  const batch = { type: "batch", id: "b", data: { batchSlots: slots } };
  const input = Object.fromEntries(["prompt", "image"].map(kind => [kind, [{ source: batch, edge: wire("b", kind + "Out", "model", kind) }]]));
  const wires = slots.map(slot => ({ source: { id: slot.id }, edge: wire(slot.id, slot.kind + "Out", "b", slot.id) }));
  const b = { batchIn0: [wires[0]], batchIn1: [wires[1]], mutedInputs: [wires[2]], batchIn3: [wires[3]] };
  const result = batchPlan(input, { b });
  assert.equal(result.count, 1);
  assert.deepEqual(Object.values(result.rows[0]).map(([item]) => item.source.id), ["batchIn1", "batchIn3"]);
  assert.match(batchPlan(input, { b: { ...b, mutedInputs: [] } }).issue, /missing Batch input/);
});
