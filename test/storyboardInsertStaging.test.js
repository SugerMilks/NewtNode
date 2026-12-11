import test from "node:test";
import assert from "node:assert/strict";
import { normalizeStoryboardInsertStaging, storyboardSpatialPlanIssues } from "../src/storyboardSpatial.js";
import { storyboardCastRepairTargets, storyboardSkillVersion } from "../src/storyboardWorkflow.js";
import { registerStoryboardRoutes } from "../server/routes/storyboard.js";
import { validateCreativeResponse } from "../server/creative-llm.js";

const characters = [{ tag: "Maker", name: "Maker" }];
const place = "work position behind desk", tabletop = "phone landing area";
function inserts(stalePlace = false) {
  const first = {
    id: "placement", number: 1, shotId: "phone-placement", phase: "single", purpose: "Place phone", beat: "@Maker places the phone.",
    prompt: "@Maker is visible only as a right hand placing the phone in the tabletop insert.", notes: "", shot: "CU", lens: "50mm", angle: "High Angle", durationSeconds: 2,
    cameraSide: "Right of desk", stateBefore: "Phone held over desk", stateAfter: "Phone rests on desk with right fingers touching its side.",
    cast: [{ tag: "Maker", visibility: "visible", position: "Right hand at upper-left edge", action: "Places phone", eyeline: "Phone; face outside crop" }],
    spatial: { spaceId: "desk", cameraSetupId: "phone-insert", view: "Phone and right hand visible; head, torso and left hand beyond upper-left crop.",
      visiblePlaces: [place, tabletop], present: [{ tag: "Maker", place }], hidden: [], blockingChange: "" }
  };
  const second = { ...structuredClone(first), id: "withdrawal", number: 2, shotId: "phone-resting", purpose: "Hold on resting phone",
    beat: "@Maker's hand withdraws.", prompt: "The phone rests alone. @Maker remains at the same desk position outside the crop.",
    stateBefore: first.stateAfter, stateAfter: "Right hand withdrawn completely beyond the upper-left crop. Phone remains unmoved.",
    cast: [{ tag: "Maker", visibility: "offscreen", position: "Beyond upper-left crop", action: "Has withdrawn right hand", eyeline: "Not seen" }],
    spatial: { ...structuredClone(first.spatial), view: "Same phone and desk crop; body and both hands now beyond upper-left boundary.",
      visiblePlaces: stalePlace ? [place, tabletop] : [tabletop], hidden: [{ tag: "Maker", reason: "outside-frame", explanation: "Body remains outside crop; the only visible hand has withdrawn beyond the upper-left boundary." }] }
  };
  return [first, second];
}
const issues = frames => storyboardSpatialPlanIssues(frames, characters).map(issue => issue.message).join("\n");

test("a locked insert's authored hand withdrawal corrects metadata without changing camera, action or panels", () => {
  for (const stalePlace of [false, true]) {
    const frames = inserts(stalePlace), before = structuredClone(frames);
    assert.match(issues(frames), /unchanged camera|still in view/);
    const fixed = normalizeStoryboardInsertStaging(frames);
    assert.equal(issues(fixed), "");
    assert.deepEqual(storyboardCastRepairTargets(fixed, characters), []);
    assert.equal(fixed[0], frames[0]);
    assert.deepEqual(fixed[1], { ...frames[1], spatial: { ...frames[1].spatial,
      visiblePlaces: [tabletop], blockingChange: "Right hand withdrawn completely beyond the upper-left crop." } });
    assert.deepEqual(frames, before);
    assert.deepEqual(normalizeStoryboardInsertStaging(fixed), fixed);
  }
});

test("an explicitly entering hand is visible without moving the offscreen body or reframing", () => {
  const [visible, hidden] = inserts();
  const start = { ...hidden, id: "start", number: 1, shotId: "start", stateAfter: "Phone rests alone." };
  const reach = { ...visible, id: "reach", number: 2, shotId: "reach", stateAfter: "Right hand enters through the upper-left frame edge to reach the phone." };
  reach.spatial.visiblePlaces = [tabletop];
  const fixed = normalizeStoryboardInsertStaging([start, reach]);
  assert.equal(issues(fixed), "");
  assert.deepEqual(fixed[1].spatial.visiblePlaces, [tabletop, place]);
  assert.equal(fixed[1].spatial.blockingChange, reach.stateAfter);
});

test("normalization only touches selected, unprotected planning frames and preserves saved media", () => {
  const frames = inserts(true);
  Object.assign(frames[0], { protected: true, resultUrl: "/outputs/keep.png", versions: [{ resultUrl: "/outputs/older.png" }] });
  const before = structuredClone(frames);
  assert.equal(normalizeStoryboardInsertStaging(frames, ["withdrawal"])[0], frames[0]);
  assert.deepEqual(normalizeStoryboardInsertStaging(frames, ["placement"]), before);
  frames[1].protected = true;
  assert.deepEqual(normalizeStoryboardInsertStaging(frames), frames);
  const legacy = frames.map(({ spatial, ...frame }) => frame);
  assert.deepEqual(normalizeStoryboardInsertStaging(legacy), legacy);
});

test("a glance, negated or future movement and stateBefore alone cannot excuse disappearing cast", () => {
  for (const action of ["Attention returns to the game.", "Right hand has not withdrawn beyond the crop.",
    "Right hand hasn't withdrawn beyond the crop.", "Right hand hasn\u2019t withdrawn beyond the crop.",
    "Right hand will withdraw beyond the frame.", "Right hand might withdraw beyond the crop.",
    "Right hand remains touching the phone before it withdraws beyond the crop.", "Right hand withdraws from the phone."]) {
    const frames = inserts();
    Object.assign(frames[1], { stateBefore: frames[1].stateAfter, stateAfter: action, beat: "Phone rests", prompt: "@Maker is offscreen." });
    assert.deepEqual(normalizeStoryboardInsertStaging(frames), frames, action);
    assert.match(issues(frames), /unchanged camera/);
  }
});

test("hand staging cannot hide seat teleporting, wider visibility, occlusion or unrelated view changes", () => {
  for (const change of [
    frames => { frames[1].spatial.present[0].place = "other seat"; },
    frames => { frames[1].spatial.spaceId = "later"; },
    frames => { frames[1].spatial.cameraSetupId = "reverse"; },
    frames => { frames[1].lens = "85mm"; },
    frames => { frames[1].shot = "WS"; },
    frames => { frames[1].angle = "Low Angle"; },
    frames => { frames[1].cameraSide = "Left of desk"; },
    frames => { frames[1].spatial.visiblePlaces.push("new doorway"); },
    frames => { frames[1].spatial.hidden[0].reason = "occluded"; },
    frames => { frames[1].spatial.hidden = []; },
    frames => { frames[0].cast[0].position = "Hand and shoulder at left"; },
    frames => { frames[0].cast[0].position = "Seated in midground"; },
    frames => { frames[0].prompt = "@Maker is seated."; frames[0].spatial.view = "Head and torso in frame, hand reaching phone."; },
    frames => { frames[0].prompt = "@Maker is seated."; frames[0].spatial.view = "Head and torso are not outside the frame."; },
    frames => { for (const frame of frames) frame.spatial.present.push({ tag: "Partner", place: "other seat" }); }
  ]) {
    const frames = inserts(); change(frames);
    assert.deepEqual(normalizeStoryboardInsertStaging(frames), frames);
  }
});

test("a repeated camera separated by another shot still requires explicit blocking evidence", () => {
  const [first, last] = inserts();
  const reverse = { ...structuredClone(first), id: "reverse", number: 2 };
  reverse.spatial.cameraSetupId = "reverse";
  last.number = 3;
  const frames = [first, reverse, last];
  assert.deepEqual(normalizeStoryboardInsertStaging(frames), frames);
  assert.match(issues(frames), /unchanged camera/);
});

test("plan and selected-revision routes accept hand inserts without an extra paid correction", async () => {
  for (const mode of ["plan-v2", "revise"]) {
    const handlers = new Map(), calls = [], history = [], frames = inserts(true);
    const plan = { sceneTitle: "Desk insert", analysis: "Phone placement then hand withdrawal", continuity: { geography: "Desk", axis: "Right side", lighting: "Fixed", props: [] }, frames };
    const value = mode === "plan-v2" ? plan : { summary: "Hold on phone", frames: [frames[1]], affectedFrameIds: [], warnings: [] };
    const run = async request => {
      calls.push(request);
      assert.notEqual(request.route, "storyboard-cast-repair");
      validateCreativeResponse({}, { route: request.route, provider: "test", text: JSON.stringify(value) });
      return { text: JSON.stringify(value), provider: "test", usage: {} };
    };
    registerStoryboardRoutes({ post: (url, handler) => handlers.set(url, handler) }, {
      runTextLlm: run, runMediaDescriptionLlm: run, recordHistory: async item => history.push(item), estimateCost: () => ({ amountUsd: .01 }),
      readLocalAsset: async () => assert.fail("No reference analysis needed"), connection: () => ({})
    });
    const original = structuredClone(frames); original[0].protected = true;
    const before = structuredClone(original);
    const body = { sceneDescription: "@Maker puts down a phone, then withdraws the right hand completely beyond the locked insert crop.", characters,
      frames: original, frameIds: [frames[1].id], instruction: "Hold on the resting phone after the hand withdraws.",
      ...(mode === "plan-v2" ? { storyboardApproach: "Shot List", shots: frames.map(frame => ({ id: frame.id, number: frame.number,
        description: frame.prompt, shot: frame.shot, lens: frame.lens, angle: frame.angle })) } : {}) };
    let code = 200, response;
    await handlers.get(`/api/node/storyboard-${mode}`)({ body }, { status(value) { code = value; return this; }, json(value) { response = value; } });
    assert.equal(code, 200, response.error);
    const corrected = mode === "plan-v2" ? response.plan.frames[1] : response.revision.frames[0];
    assert.equal(corrected.spatial.blockingChange, "Right hand withdrawn completely beyond the upper-left crop.");
    assert.deepEqual(corrected.spatial.visiblePlaces, [tabletop]);
    assert.equal(corrected.id, frames[1].id);
    assert.equal(corrected.prompt, frames[1].prompt);
    assert.equal(response.skillVersion, storyboardSkillVersion);
    assert.equal(calls.length, 1); assert.equal(history.length, 1); assert.equal(response.cost.amountUsd, .01);
    assert.deepEqual(original, before);
  }
});
