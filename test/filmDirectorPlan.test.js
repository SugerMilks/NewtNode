import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { directorRevisionSections, filmDirectorApproachPatch, filmDirectorDraftPatch, filmDirectorPlan } from "../src/filmDirectorPlan.js";
import { filmDirectorSceneSnapshot } from "../src/filmDirectorScenes.js";
import { createFilmDirectorRevisionSnapshot, filmDirectorRevisionStatePatch } from "../src/filmDirectorRevision.js";
import { filmDirectorApproachOptions, filmDirectorDefaultCameraDirection } from "../src/filmDirectorApproaches.js";
import { filmDirectorDefaultStyleDirection } from "../src/filmDirectorStyle.js";
import { filmDirectorInputSourceSignature, applyFilmDirectorReferenceChanges } from "../src/filmDirectorStageLocks.js";
import { runDirectorPlan, runSkillDirectorNode } from "../src/nodeRunners/skillDirector.js";
import { creativeAnalysisKey, createCreativeAnalysisCache } from "../server/creative-analysis-cache.js";
import { directorLlmModels } from "../server/creative-llm.js";

const entry = (id, title, resultUrl) => ({ source: { id, data: { title, resultUrl } } });
const lobby = entry("location", "Lobby", "/lobby.png");
const newspaper = entry("prop", "Paper", "/paper.png");
const other = entry("spare", "Keys", "/keys.png");
const original = { locationIn: [lobby], imageIn: [newspaper, other] };
function built(overview = "@Kim reads the @Paper in the @Lobby.", incoming = original) {
  const scene = { sceneOverview: overview, styleDirection: "Pastel", motionDirection: "Dolly", shotList: "CUT 1: " + overview };
  return { ...scene, ...filmDirectorPlan(scene, incoming).patch, skillDirectorStaleStages: {},
    skillDirectorBuilt: true, resultText: "Finished: " + overview };
}

test("changing a shared connection only schedules stages for scenes that actually use it", () => {
  const a = built(), b = built("A close-up of the Keys.");
  const next = { ...original, imageIn: [entry("spare", "Keys", "/new.png"), newspaper] };
  assert.deepEqual(filmDirectorPlan(a, next).steps, []);
  assert.equal(filmDirectorPlan(a, next).inputsChanged, false);
  assert.deepEqual(filmDirectorPlan(b, next).steps, ["shotList"]);
  const notes = { "spare:/keys.png": "Brass" };
  assert.deepEqual(filmDirectorPlan({ ...a, skillReferenceNotes: notes }, original).steps, []);
  assert.deepEqual(filmDirectorPlan({ ...b, skillReferenceNotes: notes }, original).steps, ["shotList"]);
  assert.deepEqual(filmDirectorPlan(a, { ...original, locationIn: [entry("location", "Lobby", "/night.png")] }).steps, ["motion", "shotList"]);
  assert.deepEqual(filmDirectorPlan(a, original).steps, []);
});

test("same effective references ignore rewiring, unused ports, result history, order and non-active media", () => {
  const scene = built();
  const copy = entry("copy", "Paper", "/paper.png");
  copy.source.data.resultItems = [{ url: "/inactive.png" }];
  const next = { ...original, imageIn: [other, copy], musicIn: [other], referenceVideoIn: [other] };
  assert.deepEqual(filmDirectorPlan(scene, next).steps, []);
  assert.deepEqual(filmDirectorPlan(scene, { ...next, imageIn: [{ ...copy, url: "/published.png" }, other] }).steps, ["shotList"]);
  const legacy = built();
  legacy.skillDirectorLockedInputManifest[0].signature = filmDirectorInputSourceSignature([lobby], "location");
  legacy.skillDirectorLockedReferenceVideoSignature = "|reference-video-old";
  legacy.skillDirectorLockedStyleInputSignature = filmDirectorInputSourceSignature([], "style-inputs");
  assert.deepEqual(filmDirectorPlan(legacy, original).steps, []);
});

test("renames map once, even if names are exchanged; reconnected tags are retained", () => {
  assert.equal(applyFilmDirectorReferenceChanges("@Kim @Ann @Anna", { replacements: [
    { from: "@Kim", to: "@Ann" }, { from: "@Ann", to: "@Kim" }
  ] }), "@Ann @Kim @Anna");
  const plan = filmDirectorPlan(built(), { ...original, imageIn: [entry("new", "Paper", "/new.png"), entry("b", "Bell", "/b.png")] });
  assert.deepEqual(plan.steps, ["shotList"]);
  assert.equal(plan.patch.sceneOverview ?? built().sceneOverview, built().sceneOverview);
});

function mockDirector(t, failOnce) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const request = JSON.parse(options.body);
    requests.push(request);
    if (failOnce === request.action) {
      failOnce = "";
      return Response.json({ error: "Interrupted" }, { status: 503 });
    }
    return Response.json({ action: request.action, text: "New " + request.action, styleDirection: request.action === "style" ? "New style" : request.styleDirection,
      motionDirection: request.action === "motion" ? "New camera" : request.motionDirection,
      shotList: request.action === "shotList" ? "CUT 1: New shot" : request.shotList });
  });
  return requests;
}

test("Approach replaces stock directions immediately without unlocking, re-planning them, or publishing", () => {
  for (const locked of [true, false]) {
    const data = { ...built("Arrival.", {}), skillDirectorLocks: { style: locked, motion: locked },
      styleDirection: filmDirectorDefaultStyleDirection(), motionDirection: filmDirectorDefaultCameraDirection() };
    for (const { value } of filmDirectorApproachOptions.slice(1)) {
      Object.assign(data, filmDirectorApproachPatch(data, value));
      assert.equal(data.styleDirection, filmDirectorDefaultStyleDirection(value));
      assert.equal(data.motionDirection, filmDirectorDefaultCameraDirection(value));
      assert.equal(data.motionBrief, data.motionDirection);
      assert.deepEqual(data.skillDirectorLocks, { style: locked, motion: locked });
      assert.equal(data.skillDirectorBuilt, false);
      assert.equal(data.skillDirectorOutputStale, true);
      assert.equal(data.resultText, "Finished: Arrival.");
      assert.deepEqual(filmDirectorPlan(data).steps, ["shotList"]);
    }
  }
});

test("Approach preserves manual directions after building, changing scenes and restoring revisions", async t => {
  const requests = mockDirector(t);
  const incoming = { styleIn: [entry("board", "Board", "/guide.png")] };
  const data = built("Arrival.", incoming);
  Object.assign(data, filmDirectorDraftPatch(data, { styleDirection: "Draw in graphite.", motionDirection: "Tilt down.", motionBrief: "Tilt down." }));
  Object.assign(data, (await runDirectorPlan({ node: { data }, incoming })).planPatch);
  assert.deepEqual(data.skillDirectorStaleStages, {});
  for (const saved of [filmDirectorSceneSnapshot(data), createFilmDirectorRevisionSnapshot(data)]) {
    const next = { ...saved, ...filmDirectorApproachPatch(saved, "animation", incoming) };
    assert.equal(next.styleDirection, "Draw in graphite.");
    assert.equal(next.motionDirection, "Tilt down.");
    assert.equal(filmDirectorPlan(next, incoming).refreshBoardStyle, false);
    assert.deepEqual(filmDirectorPlan(next, incoming).steps, ["shotList"]);
    await runDirectorPlan({ node: { data: next }, incoming });
    assert.equal(requests.at(-1).styleDirection, "Draw in graphite.");
    assert.equal(requests.at(-1).motionDirection, "Tilt down.");
  }
  const revised = filmDirectorRevisionStatePatch({ ...data, skillDirectorDirectionSources: { style: "board" } }, { styleDirection: "More texture." });
  assert.equal(revised.skillDirectorDirectionSources.style, "manual");
  assert.ok(requests.every(request => ["shotList", "build"].includes(request.action)));
});

test("older board-linked text requires a decision only when its edit origin is unknown", () => {
  const incoming = { styleIn: [entry("board", "Board", "/guide.png")] };
  const data = { ...built("Arrival.", incoming), skillDirectorLocks: { style: true } };
  assert.equal(filmDirectorApproachPatch(data, "animation", incoming), null);
  for (const approve of [true, false]) {
    const next = { ...data, ...filmDirectorApproachPatch(data, "animation", incoming, approve) };
    assert.equal(filmDirectorPlan(next, incoming).refreshBoardStyle, approve);
    assert.equal(next.styleDirection, data.styleDirection);
    assert.notEqual(filmDirectorApproachPatch(next, "vintage", incoming), null);
  }
  const beforeBuild = { ...data, skillDirectorStaleStages: { styleEdited: false } };
  const known = filmDirectorApproachPatch(beforeBuild, "animation", incoming);
  assert.equal(known.skillDirectorStaleStages.refreshBoardStyle, true);
  const waiting = filmDirectorPlan({ ...beforeBuild, ...known }, { styleIn: [entry("board", "Board", "")] });
  assert.match(waiting.conflicts[0], /Finish the Mood Board/);
  assert.deepEqual(filmDirectorApproachPatch(data, "cinematic", incoming), {});
});

test("an Approach change refreshes a locked board once, with fresh instructions, then respects the lock again", async t => {
  const requests = mockDirector(t, "style");
  const incoming = { styleIn: [entry("board", "Board", "/guide.png")] };
  const data = { ...built("Arrival.", incoming), skillDirectorLocks: { style: true, motion: true },
    skillDirectorVisualStyle: true, skillDirectorDirectionSources: { style: "board", motion: "default" },
    motionDirection: filmDirectorDefaultCameraDirection() };
  Object.assign(data, filmDirectorApproachPatch(data, "animation", incoming));
  assert.equal(data.motionDirection, filmDirectorDefaultCameraDirection("animation"));
  assert.deepEqual(filmDirectorPlan(data, incoming).steps, ["style", "shotList"]);
  const style = () => runDirectorPlan({ node: { data: { ...data, skillDirectorAction: "style" } }, incoming });
  await assert.rejects(style(), /Interrupted/);
  assert.equal(data.styleDirection, "Pastel");
  assert.equal(requests.length, 1);
  Object.assign(data, (await style()).planPatch);
  assert.equal(requests[1].styleDirection, "");
  assert.equal(requests[1].approach, "animation");
  assert.equal(requests[1].visualStyle, true);
  assert.equal(requests[1].styleInputs[0].url, "/guide.png");
  assert.deepEqual(data.skillDirectorLocks, { style: true, motion: true });
  assert.equal(data.styleDirection, "New style");
  assert.deepEqual(filmDirectorPlan(data, incoming).steps, ["shotList"]);
  await assert.rejects(style(), /Unlock Style/);
  await runDirectorPlan({ node: { data }, incoming });
  assert.deepEqual(requests.map(r => r.action), ["style", "style", "shotList", "build"]);
  assert.equal(requests.at(-1).styleDirection, "New style");
  assert.equal(requests.at(-1).motionDirection, filmDirectorDefaultCameraDirection("animation"));
});

test("a Setup lock can draft Style from a Mood Board before the overview and reuse it on build", async t => {
  const requests = mockDirector(t);
  const incoming = { styleIn: [entry("board", "Board", "/chalk.jpg")] };
  const data = { skillDirectorLocks: { setup: true }, skillApproach: "animation" };
  const preview = await runDirectorPlan({ node: { data: { ...data, skillDirectorAction: "style" } }, incoming });
  assert.deepEqual(requests.map(r => r.action), ["style"]);
  assert.equal(requests[0].styleInputs[0].url, "/chalk.jpg");
  assert.equal(requests[0].approach, "animation");
  Object.assign(data, preview.planPatch);
  assert.equal(data.styleDirection, "New style");
  assert.equal(data.skillDirectorLocks.setup, true);
  Object.assign(data, filmDirectorDraftPatch(data, { sceneOverview: "The lights come up." }));
  await runDirectorPlan({ node: { data }, incoming });
  assert.deepEqual(requests.map(r => r.action), ["style", "shotList", "build"]);
  assert.ok(requests.slice(1).every(r => r.styleDirection === "New style"));
});

test("a new board, an edited style and a style preview all refresh dependent coverage in order", async t => {
  const requests = mockDirector(t);
  const data = built();
  const incoming = { ...original, styleIn: [entry("board", "Board", "/chalk.jpg")] };
  await runDirectorPlan({ node: { data }, incoming });
  assert.deepEqual(requests.map(r => r.action), ["style", "motion", "shotList", "build"]);
  assert.equal(requests[1].styleDirection, "New style");
  assert.equal(requests[1].motionBrief, filmDirectorDefaultCameraDirection());
  assert.equal(requests[2].motionDirection, "New camera");
  assert.equal(requests[2].shotList, "");
  requests.length = 0;
  const edited = { ...data, ...filmDirectorDraftPatch(data, { styleDirection: "Chalk" }) };
  await runDirectorPlan({ node: { data: edited }, incoming: original });
  assert.deepEqual(requests.map(r => r.action), ["motion", "shotList", "build"]);
  assert.ok(requests.every(r => r.styleDirection === "Chalk"));
  requests.length = 0;
  const preview = await runDirectorPlan({ node: { data: { ...data, skillDirectorAction: "style" } }, incoming: original });
  assert.deepEqual(requests.map(r => r.action), ["style"]);
  assert.deepEqual(filmDirectorPlan({ ...data, ...preview.planPatch }, original).steps, ["motion", "shotList"]);
});

test("overview edits retire stale camera references and shots; a retry reuses the new camera", async t => {
  const requests = mockDirector(t, "shotList");
  const data = { ...built(), motionDirection: "Push through the @Lobby", motionBrief: "Push through the @Lobby" };
  Object.assign(data, filmDirectorDraftPatch(data, { sceneOverview: "A detail of the @Keys." }));
  const options = { node: { data }, incoming: original, progress: patch => Object.assign(data, patch) };
  await assert.rejects(runDirectorPlan(options), /Interrupted/);
  assert.equal(requests[0].motionDirection, "");
  assert.equal(requests[0].motionBrief, filmDirectorDefaultCameraDirection());
  await runDirectorPlan(options);
  assert.deepEqual(requests.map(r => r.action), ["motion", "shotList", "shotList", "build"]);
  assert.ok(requests.every(r => !r.locationInputs.length && r.elementInputs[0]?.tag === "@Keys"));
  assert.equal(requests[2].shotList, "");
  assert.equal(requests[2].motionDirection, "New camera");
});

test("locks survive changes, unblock in order and keep downstream drafts intact", async t => {
  const requests = mockDirector(t);
  const data = { ...built(), skillDirectorLocks: { style: true, motion: true, shotList: true } };
  const incoming = { ...original, styleIn: [entry("board", "Board", "/chalk.jpg")] };
  const options = { node: { data }, incoming };
  const result = await runDirectorPlan(options);
  assert.deepEqual(requests.map(r => r.action), ["build"]);
  assert.equal(requests[0].styleDirection, data.styleDirection);
  assert.equal(requests[0].motionDirection, data.motionDirection);
  assert.equal(requests[0].shotList, data.shotList);
  Object.assign(data, result.planPatch);
  assert.deepEqual(filmDirectorPlan(data, incoming).held, ["style"]);
  await assert.rejects(runDirectorPlan({ ...options, node: { data: { ...data, skillDirectorAction: "style" } } }), /Unlock Style/);
  data.skillDirectorLocks = { shotList: true };
  assert.deepEqual(filmDirectorPlan(data, incoming).steps, ["style", "motion"]);
  const refreshed = await runDirectorPlan(options);
  assert.deepEqual(requests.map(r => r.action), ["build", "style", "motion", "build"]);
  assert.ok(requests[2].motionBrief.includes(data.shotList));
  assert.equal(requests[3].shotList, data.shotList);
  assert.deepEqual(filmDirectorPlan({ ...data, ...refreshed.planPatch, skillDirectorLocks: {} }, incoming).steps, ["shotList"]);
});

test("reference remapping cannot change locked text, even during a single-stage preview", async t => {
  const requests = mockDirector(t);
  const incoming = { ...original, locationIn: [entry("location", "Hall", "/lobby.png")] };
  const data = { ...built(), skillDirectorLocks: { scene: true, shotList: true } };
  const plan = filmDirectorPlan(data, incoming);
  assert.equal(plan.patch.sceneOverview, undefined);
  assert.equal(plan.patch.shotList, undefined);
  for (const skillDirectorAction of ["style", "build"]) {
    await assert.rejects(runDirectorPlan({ node: { data: { ...data, skillDirectorAction } }, incoming }), /Unlock Scene Overview.*Unlock Shot List/);
  }
  assert.deepEqual(requests, []);
  assert.match(filmDirectorPlan({ ...data, skillDirectorLocks: {} }, incoming).patch.sceneOverview, /@Hall/);
});

test("a later upstream edit requires a choice before reusing manual shots; newer shots take precedence", async t => {
  const requests = mockDirector(t);
  const data = { ...built(), shotListNotes: "Previously in the lobby" };
  Object.assign(data, filmDirectorDraftPatch(data, { shotList: "CUT 1: Jo runs." }));
  assert.equal(data.shotListNotes, "");
  Object.assign(data, filmDirectorDraftPatch(data, { sceneOverview: "Jo sits down." }));
  assert.deepEqual(filmDirectorPlan(data, original).reviewEdits, ["shotList"]);
  await assert.rejects(runDirectorPlan({ node: { data }, incoming: original }), /Review your Shot List/);
  assert.deepEqual(requests, []);
  Object.assign(data, filmDirectorDraftPatch(data, { shotList: "CUT 1: Jo sits down." }));
  await runDirectorPlan({ node: { data }, incoming: original });
  assert.deepEqual(requests.map(r => r.action), ["motion", "build"]);
  assert.equal(requests[1].shotList, data.shotList);
  assert.equal(requests[1].shotListNotes, "");
});

test("revision confirmation names only the locked sections and is absent for unlocked plans", () => {
  assert.deepEqual(directorRevisionSections({ style: false }), []);
  assert.deepEqual(directorRevisionSections({ style: true, motion: true, scene: false }), ["Style", "Camera"]);
  assert.deepEqual(directorRevisionSections({ scene: true, setup: true, shotList: true }), ["Scene Setup", "Scene Overview", "Shot List"]);
});

test("only a connected, enabled guide changes planning instructions and only Style receives its pixels", async t => {
  const requests = mockDirector(t);
  const styleIn = [entry("board", "Board", "/guide.png")];
  for (const [enabled, connected] of [[true, true], [false, true], [true, false]]) {
    requests.length = 0;
    const data = { sceneOverview: "A train arrives.", skillDirectorVisualStyle: enabled,
      skillDirectorStaleStages: { style: true, motion: true, shotList: true } };
    await runDirectorPlan({ node: { data }, incoming: { styleIn: connected ? styleIn : [] } });
    assert.deepEqual(requests.map(r => r.action), ["style", "motion", "shotList", "build"]);
    assert.ok(requests.every(r => r.visualStyle === (enabled && connected)));
    assert.deepEqual(requests.map(r => r.styleInputs.length), [connected ? 1 : 0, 0, 0, 0]);
  }
});

test("overview alone supplies the generated style and default camera to shots and assembly", async t => {
  const requests = mockDirector(t);
  const data = { sceneOverview: "A train arrives.", skillApproach: "cinematic" };
  const { planPatch } = await runDirectorPlan({ node: { data }, incoming: {} });
  assert.equal(planPatch.styleDirection, "New style");
  assert.equal(planPatch.motionDirection, filmDirectorDefaultCameraDirection());
  assert.equal(planPatch.motionBrief, planPatch.motionDirection);
  assert.deepEqual(requests.map(r => r.action), ["style", "shotList", "build"]);
  assert.deepEqual(requests[0].styleInputs, []);
  assert.equal(requests[0].sceneOverview, data.sceneOverview);
  for (const request of requests.slice(1)) {
    assert.equal(request.styleDirection, "New style");
    assert.equal(request.motionDirection, filmDirectorDefaultCameraDirection("cinematic"));
  }
});

test("blank saved locks get visible directions matching the shot list and final prompt without extra calls", async t => {
  const requests = mockDirector(t);
  for (const { value: skillApproach } of filmDirectorApproachOptions) {
    requests.length = 0;
    const data = { sceneOverview: "Opening night.", skillApproach, styleDirection: " ", motionDirection: " ",
      skillDirectorLocks: { style: true, motion: true } };
    const incoming = skillApproach === "music-video" ? { musicIn: [entry("song", "Music", "/song.wav")] } : {};
    const { planPatch } = await runDirectorPlan({ node: { data }, incoming });
    assert.deepEqual(requests.map(r => r.action), ["shotList", "build"]);
    assert.equal(planPatch.styleDirection, filmDirectorDefaultStyleDirection(skillApproach));
    assert.equal(planPatch.motionDirection, filmDirectorDefaultCameraDirection(skillApproach));
    assert.equal(planPatch.motionBrief, planPatch.motionDirection);
    for (const request of requests) {
      assert.ok(request.styleDirection && request.motionDirection);
      assert.equal(request.styleDirection, planPatch.styleDirection);
      assert.equal(request.motionDirection, planPatch.motionDirection);
    }
  }
});

test("a standalone build uses defaults but respects a saved camera brief and video guidance", async t => {
  const requests = mockDirector(t);
  const data = { skillApproach: "animation", skillDirectorAction: "build", shotList: "CUT 1: Arrival." };
  await runSkillDirectorNode({ node: { data }, incoming: {} });
  assert.match(requests[0].styleDirection, /animation/);
  assert.match(requests[0].motionDirection, /virtual-camera/);
  await runSkillDirectorNode({ node: { data: { ...data, motionBrief: "Fixed overhead.", styleDirection: "Chalk." } }, incoming: {} });
  assert.equal(requests[1].motionDirection, "Fixed overhead.");
  assert.equal(requests[1].styleDirection, "Chalk.");
  for (const mode of ["camera", "reference", "extend"]) {
    const video = { ...data, skillDirectorReferenceVideoOptions: { [mode]: true }, skillDirectorLocks: { motion: true } };
    const incoming = { referenceVideoIn: [entry("clip", "Clip", "/clip.mp4")] };
    const { planPatch } = await runDirectorPlan({ node: { data: video }, incoming });
    assert.match(planPatch.motionDirection, mode === "extend" ? /final frame/ : /reference video/);
    assert.equal(requests.at(-1).motionDirection, planPatch.motionDirection);
  }
});

test("a scheduled camera pass starts from the approach default only without camera guidance", async t => {
  const requests = mockDirector(t);
  const scene = { sceneOverview: "A train arrives.", skillApproach: "animation", motionBrief: " ",
    skillDirectorStaleStages: { style: true, motion: true, shotList: true } };
  for (const [overrides, incoming, expected] of [
    [{}, {}, filmDirectorDefaultCameraDirection("animation")],
    [{ motionDirection: "Track the wheels." }, {}, "Track the wheels."],
    [{ skillDirectorReferenceVideoOptions: { camera: true } }, { referenceVideoIn: [entry("clip", "Clip", "/clip.mp4")] }, ""]
  ]) {
    requests.length = 0;
    await runDirectorPlan({ node: { data: { ...scene, ...overrides } }, incoming });
    assert.deepEqual(requests.map(r => r.action), ["style", "motion", "shotList", "build"]);
    assert.equal(requests[1].styleDirection, "New style");
    assert.equal(requests[1].motionBrief, expected);
    assert.equal(requests[2].motionDirection, "New camera");
    assert.equal(requests[3].motionDirection, "New camera");
  }
});

test("one click runs dependent steps in order with fresh drafts, never a video generation", async t => {
  const requests = mockDirector(t);
  const data = { ...built(), skillApproach: "animation", skillDirectorAction: "build" };
  const result = await runDirectorPlan({ node: { data }, incoming: original, sourceLabel: () => "" });
  assert.deepEqual(requests.map(r => r.action), ["style", "motion", "shotList", "build"]);
  assert.equal(requests[1].styleDirection, "New style");
  assert.equal(requests[2].motionDirection, "New camera");
  assert.equal(requests[3].shotList, "CUT 1: New shot");
  assert.deepEqual(requests[2].elementInputs.map(item => item.tag), ["@Paper"]);
  assert.deepEqual(result.planPatch.skillDirectorStaleStages, {});
  assert.equal(data.resultText, built().resultText);
  await runDirectorPlan({ node: { data: built() }, incoming: original });
  assert.deepEqual(requests.slice(4).map(r => r.action), ["build"]);
});

test("manual drafts win and a new overview cannot recruit old props", async t => {
  const requests = mockDirector(t);
  const data = { ...built(), sceneOverview: "The Keys.", motionDirection: "Handheld", skillDirectorStaleStages: {
    shotList: true, motionEdited: true, overviewEdited: true
  } };
  await runDirectorPlan({ node: { data }, incoming: original });
  assert.deepEqual(requests.map(r => r.action), ["shotList", "build"]);
  assert.equal(requests[0].motionDirection, "Handheld");
  assert.equal(requests[0].shotList, "");
  assert.deepEqual(requests[0].elementInputs.map(item => item.tag), ["@Keys"]);
  assert.deepEqual(requests[0].locationInputs, []);
});

test("a failed step stops the chain, keeps the original output and resumes on explicit retry", async t => {
  const requests = mockDirector(t, "motion");
  const data = { ...built(), skillApproach: "animation" };
  const options = { node: { data }, incoming: original, progress: patch => Object.assign(data, patch) };
  await assert.rejects(runDirectorPlan(options), /Interrupted/);
  assert.equal(data.styleDirection, "New style");
  assert.equal(data.resultText, built().resultText);
  assert.deepEqual(requests.map(r => r.action), ["style", "motion"]);
  await runDirectorPlan(options);
  assert.deepEqual(requests.map(r => r.action), ["style", "motion", "motion", "shotList", "build"]);
});

test("asset-only refreshes pass the earlier coverage, while changing a reference video is mode-specific", async t => {
  const requests = mockDirector(t);
  const data = built();
  const incoming = { ...original, imageIn: [entry("prop", "Paper", "/updated.png")] };
  await runDirectorPlan({ node: { data }, incoming });
  assert.deepEqual(requests.map(r => r.action), ["shotList", "build"]);
  assert.equal(requests[0].shotList, data.shotList);
  const video = { ...original, referenceVideoIn: [entry("clip", "Clip", "/clip.mp4")] };
  const active = { ...data, skillDirectorReferenceVideoOptions: { extend: true } };
  assert.deepEqual(filmDirectorPlan(active, video).steps, ["style", "motion", "shotList"]);
  assert.deepEqual(filmDirectorPlan(data, video).steps, []);
});

test("invalid setup stops before any paid work and previews submit only their named stage", async t => {
  const requests = mockDirector(t);
  const incoming = { ...original, imageIn: [newspaper, entry("copy", "Paper", "/other.png")] };
  const data = { ...built(), styleDirection: "" };
  await assert.rejects(runDirectorPlan({ node: { data }, incoming }), /More than one/);
  await assert.rejects(runDirectorPlan({ node: { data: { ...data, skillShotCount: "10", skillDurationSeconds: "5" } }, incoming: original }), /up to 5 cuts/);
  assert.deepEqual(requests, []);
  await runDirectorPlan({ node: { data: { ...data, skillDirectorAction: "style" } }, incoming: original });
  assert.deepEqual(requests.map(r => r.action), ["style"]);
});

test("a changing input during an ordered build cannot publish or start the next generation", async t => {
  const requests = mockDirector(t);
  const data = { ...built(), skillApproach: "animation" };
  const progress = [];
  await assert.rejects(runDirectorPlan({ node: { data }, incoming: original, progress: patch => progress.push(patch),
    checkCurrent() { if (requests.length) throw new Error("inputs changed"); }
  }), /inputs changed/);
  assert.deepEqual(requests.map(r => r.action), ["style"]);
  assert.deepEqual(progress, [{ skillDirectorActiveStep: "style" }]);
});

const source = await readFile(new URL("../server/index.js", import.meta.url), "utf8");
const imageAnalysis = source.slice(source.indexOf("async function describeFilmDirectorImageInputs"), source.indexOf("async function describeFilmDirectorReferenceVideo"));
test("visual analysis sends one batch of changed bytes, validates tags and reuses concurrent work", async () => {
  const calls = [];
  const pixels = new Map();
  const deps = {
    requireActiveLlmProvider: () => "fal", activeLlmCredential: () => "key", directorModels: directorLlmModels({}),
    skillDirectorVisionInstructionForType: type => type,
    readLocalAsset: async url => ({ buffer: Buffer.from(pixels.get(url) || url), mimeType: "image/png" }),
    creativeAnalysisKey, reuseDirectorVisualAnalysis: createCreativeAnalysisCache(), skillDirectorStructuredObject: JSON.parse,
    runMediaDescriptionLlm: async ({ inputs, falModel, openAiModel, atlasModel }) => {
      assert.equal(falModel, deps.directorModels.vision.falModel);
      assert.equal(openAiModel, "gpt-6.3-astra");
      assert.equal(atlasModel, "gpt-6-astra");
      calls.push(inputs.map(item => item.label));
      const assets = inputs.map(({ label, asset }) => ({ tag: label, description: asset.buffer.toString() })).reverse();
      return { text: JSON.stringify({ assets }), usages: [{ cost: 0.04 }] };
    }
  };
  const describe = new Function(...Object.keys(deps), imageAnalysis + ";return describeFilmDirectorImageInputs;")(...Object.values(deps));
  const a = { tag: "@A", url: "first" }, b = { tag: "@B", url: "second" }, c = { tag: "@C", url: "third" };
  assert.deepEqual((await describe([a, b])).descriptions, ["@A (image): first", "@B (image): second"]);
  const cached = await describe([b, a]);
  assert.deepEqual(cached.usages, []);
  assert.equal(cached.analyzedCount, 0);
  pixels.set("second", "changed");
  const results = await Promise.all([describe([a, b, c]), describe([c, b])]);
  assert.equal(results.flatMap(r => r.usages).length, 1);
  assert.deepEqual(results[0].descriptions, ["@A (image): first", "@B (image): changed", "@C (image): third"]);
  assert.deepEqual(calls, [["@A", "@B"], ["@C", "@B"]]);
  await assert.rejects(describe([a, a]), /unique tags/);
  assert.equal(calls.length, 2);
  deps.directorModels.vision.falModel = "openai/gpt-6-astra";
  assert.equal((await describe([a])).analyzedCount, 1, "Different visual models must not share cached descriptions");
});

test("rejected batches are not cached or billed twice to waiting callers", async () => {
  const cache = createCreativeAnalysisCache();
  const error = Object.assign(new Error("Invalid analysis"), { cost: { amountUsd: 0.02 } });
  const failed = cache.batch(["a", "b"], async () => { throw error; });
  const waiting = cache.batch(["a"], () => assert.fail("duplicate request"));
  await assert.rejects(failed, e => e === error);
  await assert.rejects(waiting, e => e.cost.amountUsd === 0);
  assert.deepEqual((await cache.batch(["b"], async () => ({ descriptions: ["valid"], usages: [] }))).descriptions, ["valid"]);
});
