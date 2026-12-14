import test from "node:test";
import assert from "node:assert/strict";
import { cameraCoverageDefaults, normalizeCameraCoverageData, validateCoverageRequest,
  coverageOutputPatch, applyCoverageVersion, coverageRequestedCamera, cameraCoverageRefinePrompt, selectCoverageVersion, coverageRefineRatio } from "../src/cameraCoverage.js";
import { resetCopiedNodeRuntime, clearStaleRunningState, remapImportedGraph } from "../src/workflowState.js";
import { nodeTypeDefinitions } from "../src/nodeRegistry.js";
import { estimatedNodeWidth } from "../src/nodeGeometry.js";

const shot = (id = "one") => ({ id, label: `Shot ${id}`, originalUrl: "/outputs/original.png", versionId: "original", versions: [{ id: "original", kind: "original", url: "/outputs/original.png" }] });
test("ReFrame has isolated defaults and retains legacy width without a standalone menu entry", () => {
  const first = cameraCoverageDefaults(), second = cameraCoverageDefaults();
  first.coveragePasses.push({ id: "saved" });
  assert.deepEqual(second.coveragePasses, []);
  assert.equal(first.model, "Nano Banana 3"); assert.equal(first.coverageAutoRefine, true);
  assert.equal(normalizeCameraCoverageData({ model: "Nano Banana Pro" }).model, "Nano Banana Pro");
  assert.equal(normalizeCameraCoverageData({ coverageAutoRefine: false }).coverageAutoRefine, false);
  assert.equal(nodeTypeDefinitions.some(n => n.type === "cameraCoverage"), false);
  assert.equal(estimatedNodeWidth("cameraCoverage"), 780);
});
test("ReFrame migrates only old default titles, preserving saved media and jobs", () => {
  for (const [before, after] of [[undefined, "ReFrame"], ["", "ReFrame"], ["Camera Coverage", "ReFrame"],
    ["Camera Coverage 3", "ReFrame 3"], ["Camera Coverage 3 Copy Copy", "ReFrame 3 Copy Copy"],
    ["Camera Coverage Copy", "ReFrame Copy"], ["Product angles", "Product angles"],
    ["Camera Coverage Kitchen", "Camera Coverage Kitchen"], ["ReFrame 2", "ReFrame 2"]]) {
    const raw = { ...cameraCoverageDefaults(), title: before, coverageJob: { id: "existing", kind: "pass", status: "queued" },
      ...coverageOutputPatch([shot()], "one") };
    const normalized = normalizeCameraCoverageData(raw);
    assert.equal(normalized.title, after);
    assert.deepEqual(normalized.coverageJob, raw.coverageJob);
    assert.deepEqual(normalized.coverageShots, raw.coverageShots);
    assert.equal(normalized.resultUrl, raw.resultUrl);
    assert.deepEqual(normalizeCameraCoverageData(normalized), normalized);
  }
});
test("saved pass camera metadata can still be read after reopening", () => {
  const trajectory = [{ time: 0, azimuth: 0, elevation: 0, distance: 1 }, { time: 1, azimuth: 40, elevation: 0, distance: 1 }];
  const { coveragePasses } = normalizeCameraCoverageData({ coveragePasses: [{ id: "saved", url: "/outputs/pass.mp4", duration: 10, trajectory }] });
  assert.equal(coverageRequestedCamera(coveragePasses[0], 5).azimuth, 20);
});
test("ReFrame only submits valid saved-image upscales", () => {
  const base = { kind: "upscale", sourceUrl: "/outputs/a.png", upscaleFactor: 2 };
  assert.deepEqual(validateCoverageRequest(base), base);
  for (const patch of [{ kind: "pass" }, { kind: "video" }, { sourceUrl: "https://example.com/a.png" }, { sourceUrl: "file:///private/a.png" }, { upscaleFactor: 8 }]) {
    assert.throws(() => validateCoverageRequest({ ...base, ...patch }));
  }
});
test("versions preserve originals and canonical selected outputs through round trips", () => {
  let data = { ...cameraCoverageDefaults(), ...coverageOutputPatch([shot(), shot("two")], "two") };
  data = { ...data, ...applyCoverageVersion(data, "one", { id: "refine1", kind: "refine", url: "/outputs/refined.png" }) };
  assert.equal(data.coverageShots[0].versions.length, 2); assert.equal(data.coverageShots[0].originalUrl, "/outputs/original.png");
  assert.equal(data.coverageShotId, "two"); assert.equal(data.selectedResultIndex, 2);
  assert.equal(data.resultItems.length, 3);
  assert.deepEqual(data.resultItems.map(i => i.versionId), ["original", "refine1", "original"]);
  assert.equal(applyCoverageVersion(data, "one", { id: "refine1", url: "/outputs/refined.png" }).coverageShots[0].versions.length, 2);
  const restored = normalizeCameraCoverageData(JSON.parse(JSON.stringify({ ...data, ...coverageOutputPatch(data.coverageShots, "one") })));
  assert.equal(restored.resultUrl, "/outputs/refined.png"); assert.equal(restored.resultItems[0].shotId, "one");
  assert.equal(coverageOutputPatch([], "one").resultUrl, "");
  assert.match(cameraCoverageRefinePrompt, /exact camera viewpoint/); assert.match(cameraCoverageRefinePrompt, /not a new composition/);
});
test("selecting any Preview version updates both shot and version without losing media", () => {
  let data = { ...cameraCoverageDefaults(), ...coverageOutputPatch([shot(), shot("two")], "two") };
  data = { ...data, ...applyCoverageVersion(data, "one", { id: "refine", label: "Refined", kind: "refine", url: "/outputs/refined.png" }) };
  data = { ...data, ...selectCoverageVersion(data, "one", "original") };
  assert.equal(data.coverageShotId, "one"); assert.equal(data.coverageShots[0].versionId, "original");
  assert.equal(normalizeCameraCoverageData(data).resultUrl, "/outputs/original.png");
  data = { ...data, ...selectCoverageVersion(data, "one", "refine") };
  assert.equal(normalizeCameraCoverageData(data).resultUrl, "/outputs/refined.png"); assert.equal(data.selectedResultIndex, 1);
  assert.equal(data.resultItems.length, 3);
  assert.equal(selectCoverageVersion(data, "one", "missing").resultUrl, data.resultUrl);
});
test("refinement uses captured dimensions and supported ratios, including portrait frames", () => {
  const portrait = shot(); portrait.versions[0].width = 540; portrait.versions[0].height = 960;
  assert.equal(coverageRefineRatio(portrait, ["Auto", "16:9", "9:16", "1:1"]), "9:16");
  assert.equal(coverageRefineRatio(shot(), ["1:1", "16:9"]), "16:9");
});
test("copied/imported nodes do not inherit paid jobs; reopening only retains status receipts", () => {
  const data = { ...cameraCoverageDefaults(), coverageJob: { id: "receipt" }, coverageEnhancing: { id: "refine" }, ...coverageOutputPatch([shot()], "one") };
  const reopened = clearStaleRunningState({ type: "cameraCoverage", data });
  assert.equal(reopened.data.coverageJob.id, "receipt"); assert.equal(reopened.data.coverageEnhancing, null);
  assert.match(reopened.data.error, /Check History/);
  const copied = resetCopiedNodeRuntime(data); assert.equal(copied.coverageJob, null); assert.equal(copied.coverageEnhancing, null); assert.equal(copied.resultUrl, data.resultUrl);
  const imported = remapImportedGraph({ nodes: [{ id: "a", type: "cameraCoverage", data, x: 0, y: 0 }] });
  assert.equal(imported.nodes[0].data.coverageJob, null); assert.equal(imported.nodes[0].data.coverageShots.length, 1);
});
test("background versions preserve manual selection, shot edits and concurrent results", () => {
  let data = { ...cameraCoverageDefaults(), ...coverageOutputPatch([shot(), shot("two")], "one"), coverageView: "pass" };
  data = { ...data, ...applyCoverageVersion(data, "one", { id: "first", url: "/outputs/first.png" }) };
  data = { ...data, ...selectCoverageVersion(data, "one", "original") };
  data.coverageShots[0].label = "Renamed during refinement";
  data = { ...data, ...applyCoverageVersion(data, "two", { id: "other", url: "/outputs/other.png" }, "original") };
  data = { ...data, ...applyCoverageVersion(data, "one", { id: "late", url: "/outputs/late.png" }, "first") };
  assert.equal(data.coverageShots[0].versionId, "original");
  assert.equal(data.coverageShots[0].label, "Renamed during refinement");
  assert.equal(data.coverageShots[1].versionId, "other");
  assert.equal(data.resultItems.length, 5); assert.equal(data.resultUrl, "/outputs/original.png");
  assert.equal(applyCoverageVersion(data, "deleted", { id: "missing", url: "/outputs/missing.png" }).resultItems.length, 5);
});

test("parallel job receipts reopen without replay and copies/imports drop every active job", () => {
  const data = { ...cameraCoverageDefaults(), coverageJob: { id: "pass", kind: "pass", status: "queued" },
    coverageShotJobs: [{ id: "refine", kind: "refine", shotId: "one", status: "running" },
      { id: "upscale", kind: "upscale", shotId: "two", status: "queued" }], ...coverageOutputPatch([shot(), shot("two")], "one") };
  const reopened = clearStaleRunningState({ data }).data;
  assert.equal(reopened.coverageJob.id, "pass");
  assert.equal(reopened.coverageShotJobs[0].status, "interrupted");
  assert.match(reopened.coverageShotJobs[0].error, /no request was replayed/);
  assert.equal(reopened.coverageShotJobs[1].status, "queued");
  assert.equal(normalizeCameraCoverageData(data).coverageShotJobs[0].status, "running", "normal rendering does not interrupt active work");
  const copied = resetCopiedNodeRuntime(data);
  assert.equal(copied.coverageJob, null); assert.deepEqual(copied.coverageShotJobs, []);
  const imported = remapImportedGraph({ nodes: [{ id: "a", type: "cameraCoverage", data, x: 0, y: 0 }] }).nodes[0].data;
  assert.equal(imported.coverageJob, null); assert.deepEqual(imported.coverageShotJobs, []);
  assert.equal(imported.resultItems.length, 2);
});

test("legacy single upscale and refinement migrate without losing their receipts", () => {
  const old = { coverageJob: { id: "upscale", kind: "upscale", shotId: "two", status: "queued", factor: 2 },
    coverageEnhancing: { id: "refine", shotId: "one" } };
  const migrated = normalizeCameraCoverageData(old);
  assert.equal(migrated.coverageJob, null); assert.equal(migrated.coverageEnhancing, null);
  assert.equal(migrated.coverageShotJobs.length, 2);
  assert.equal(migrated.coverageShotJobs[0].id, "upscale"); assert.equal(migrated.coverageShotJobs[0].factor, 2);
  assert.equal(migrated.coverageShotJobs[1].status, "interrupted");
  assert.equal(normalizeCameraCoverageData(migrated).coverageShotJobs.length, 2);
});

test("reopening during submission keeps durable receipts checkable without a replay", () => {
  const raw = { ...cameraCoverageDefaults(), coverageJob: { id: "pass", kind: "pass", status: "submitting" },
    coverageShotJobs: [{ id: "upscale", kind: "upscale", shotId: "one", status: "submitting" }] };
  const reopened = clearStaleRunningState({ data: raw }).data;
  assert.equal(reopened.coverageJob.id, "pass"); assert.equal(reopened.coverageJob.status, "uncertain");
  assert.equal(reopened.coverageShotJobs[0].id, "upscale"); assert.equal(reopened.coverageShotJobs[0].status, "uncertain");
  assert.match(reopened.coverageJob.error, /Check the existing request/);
  assert.equal(normalizeCameraCoverageData(raw).coverageJob.status, "submitting", "normal rendering leaves active submissions alone");
});
