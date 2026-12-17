import assert from "node:assert/strict";
import test from "node:test";
import { filmDirectorPlan, syncDirectorWardrobes } from "../src/filmDirectorPlan.js";
import { directorWardrobeNotes } from "../src/filmDirectorWardrobe.js";
import { switchFilmDirectorScene } from "../src/filmDirectorScenes.js";
import { runDirectorPlan } from "../src/nodeRunners/skillDirector.js";

const daughter = {
  id: "child", type: "character", data: {
    characterName: "Daughter", locked: true, activated: true, cuVideoGeneration: true,
    activeCharacterSheetId: "generated:one",
    characterSheetVariants: ["one", "two"].map(wardrobeId => ({ wardrobeId,
      generated: { url: "/" + wardrobeId + ".png" }, videoGenerated: { url: "/" + wardrobeId + "-cu.png" } })),
    characterCustomSheets: [{ id: "three", localUrl: "/custom.png" }]
  }
};
const dad = { id: "dad", type: "character", data: { characterName: "Dad", locked: true, activated: true, resultUrl: "/dad.png" } };
const changed = { ...daughter, data: { ...daughter.data, activeCharacterSheetId: "generated:two" } };
const incoming = source => ({ characterIn: [dad, source].map(source => ({ source })) });
const edges = [dad, daughter].map(source => ({ from: { nodeId: source.id, port: "characterOut" }, to: { nodeId: "director", port: "characterIn" } }));
const ledger = "Continuity ledger: @Dad: navy blazer, gray trousers. @Daughter: low bun, understated makeup, black coat/dress, heeled boots. Keep keys in her right hand.\nMust-have shots or actions: @Dad hands over keys.";
const scene = {
  sceneOverview: "@Dad gives @Daughter the keys.", motionDirection: "Locked close-up.", styleDirection: "Natural light.",
  shotList: 'CUT 1: @Daughter stays right and says "Where is the coat?" at 3s.', shotListNotes: ledger,
  skillDirectorLocks: { setup: true, motion: true, style: true, scene: true, shotList: true },
  skillDirectorBuilt: true, resultText: "Previous @Dad and @Daughter", skillDirectorStaleStages: {}
};
function built(data = scene) {
  return { ...data, ...filmDirectorPlan({ ...data, shotListNotes: "" }, incoming(daughter)).patch, skillDirectorStaleStages: {} };
}

test("wardrobe update is scoped to the named inventory, not another actor, dialogue, props or action", () => {
  const refreshed = directorWardrobeNotes(ledger, ["@Daughter"]);
  assert.equal(refreshed, ledger.replace("black coat/dress, heeled boots", "the outfit from the selected character sheet"));
  assert.equal(directorWardrobeNotes(refreshed, ["@Daughter"]), refreshed);
  const earlier = "Continuity ledger: @Daughter retains low bun, black coat/dress and heeled boots; @Daughter hands over a coat.";
  assert.equal(directorWardrobeNotes(earlier, ["@Daughter"]), earlier.replace("black coat/dress and heeled boots", "the outfit from the selected character sheet"));
  const mixed = 'Continuity ledger: @Daughter2 wears a coat. @Daughter: holds the coat, stays left. "Keep @Daughter in a coat."';
  const notes = directorWardrobeNotes(mixed, ["@Daughter"]);
  assert.ok(notes.startsWith(mixed));
  assert.equal(directorWardrobeNotes(notes, ["@Daughter"]), notes);
});

test("changing sheets invalidates all affected scenes, not unrelated scenes, revisions or disconnected Directors", () => {
  const original = built();
  const other = built({ ...scene, sceneOverview: "@Dad waits.", shotList: "CUT 1: @Dad waits.", shotListNotes: "Keep @Dad left.", resultText: "@Dad waits." });
  const director = { id: "director", type: "skillDirector", data: { ...original,
    skillDirectorActiveSceneId: "a", skillDirectorRevisionHistory: [{ snapshot: original }],
    skillDirectorScenes: [{ id: "a", state: original }, { id: "b", state: original }, { id: "c", state: other }]
  } };
  const copy = { ...director, id: "disconnected" };
  const graph = [changed, dad, director, copy];
  const updated = syncDirectorWardrobes(graph, edges, daughter);
  const data = updated[2].data;
  for (const state of [data, ...data.skillDirectorScenes.slice(0, 2).map(s => s.state), switchFilmDirectorScene(data, "b")]) {
    assert.equal(state.skillDirectorBuilt, false);
    assert.equal(state.skillDirectorOutputStale, true);
    assert.doesNotMatch(state.shotListNotes, /coat|boots/);
    for (const key of ["sceneOverview", "motionDirection", "styleDirection", "shotList", "resultText", "skillDirectorLocks"]) {
      assert.deepEqual(state[key], original[key]);
    }
  }
  assert.equal(data.skillDirectorScenes[2].state, other);
  assert.equal(updated[3], copy);
  assert.equal(data.skillDirectorRevisionHistory[0].snapshot.shotListNotes, ledger);
  assert.equal(syncDirectorWardrobes(updated, edges, changed), updated);
  assert.equal(filmDirectorPlan(other, incoming(changed)).inputsChanged, false);
});

test("a wardrobe-only switch uses local final assembly, preserves locked and unlocked coverage and guards restored scenes", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const request = JSON.parse(options.body);
    calls.push(request.action);
    assert.equal(request.shotList, scene.shotList);
    assert.equal(request.shotListNotes, directorWardrobeNotes(ledger, ["@Daughter"]));
    assert.equal(request.characterInputs.find(item => item.tag === "@Daughter").url, "/two.png");
    return Response.json({ action: request.action, text: "Final" });
  });
  for (const locks of [scene.skillDirectorLocks, {}]) {
    const data = built({ ...scene, skillDirectorLocks: locks });
    const inputs = incoming(changed);
    assert.equal(filmDirectorPlan(data, inputs).inputsChanged, true);
    const { planPatch } = await runDirectorPlan({ node: { data }, incoming: inputs });
    assert.equal(planPatch.shotListNotes, directorWardrobeNotes(ledger, ["@Daughter"]));
    assert.equal(filmDirectorPlan({ ...data, ...planPatch }, inputs).inputsChanged, false);
  }
  assert.deepEqual(calls, ["build", "build"]);
});

test("custom and CU changes count, inactive variants and preview changes do not; actual identity changes still replan", () => {
  const data = built({ ...scene, skillDirectorLocks: {} });
  const plan = patch => filmDirectorPlan(data, incoming({ ...daughter, data: { ...daughter.data, ...patch } }));
  assert.equal(plan({ activeCharacterSheetId: "custom:three" }).inputsChanged, true);
  assert.equal(plan({ cuVideoGeneration: false }).inputsChanged, true);
  assert.equal(plan({ characterSheetPreviewKind: "video", characterSheetVariants: daughter.data.characterSheetVariants.slice(0, 1) }).inputsChanged, false);
  assert.deepEqual(plan({ ...changed.data, characterPortrait: { url: "/someone-else.png" } }).steps, ["motion", "shotList"]);
});

test("older scenes repair stale multi-outfit inventories on update without touching other cast or triggering a new plan", () => {
  const legacy = built();
  legacy.skillDirectorLockedInputManifest = legacy.skillDirectorLockedInputManifest.map(({ identity, wardrobe, ...old }) => old);
  const plan = filmDirectorPlan(legacy, incoming(daughter));
  assert.equal(plan.inputsChanged, false);
  assert.deepEqual(plan.steps, []);
  assert.equal(plan.patch.shotListNotes, directorWardrobeNotes(ledger, ["@Daughter"]));
  assert.equal(legacy.shotListNotes, ledger);
  const director = { id: "director", type: "skillDirector", data: legacy };
  const updated = syncDirectorWardrobes([changed, dad, director], edges, daughter)[2].data;
  assert.equal(updated.skillDirectorOutputStale, true);
  assert.equal(updated.shotListNotes, plan.patch.shotListNotes);
  assert.deepEqual(filmDirectorPlan(updated, incoming(changed)).steps, []);
});
