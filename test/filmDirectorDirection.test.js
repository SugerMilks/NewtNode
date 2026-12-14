import test from "node:test";
import assert from "node:assert/strict";
import { directorTiming, directorReview, directorPlanningNotes } from "../src/filmDirectorDirection.js";
import { filmDirectorApproachOptions, filmDirectorSceneRules } from "../src/filmDirectorApproaches.js";
import { addFilmDirectorScene, filmDirectorExtendInstructionForApproach, filmDirectorPreviousEnding, switchFilmDirectorScene } from "../src/filmDirectorScenes.js";
import { createFilmDirectorRevisionSnapshot } from "../src/filmDirectorRevision.js";
import { filmDirectorPlan } from "../src/filmDirectorPlan.js";
import { buildVideoGenerationRequest } from "../src/nodeRunners/videoModels.js";
import { rewriteHappyWanMentions } from "../src/happyWan.js";
import { mergeSeedanceDirectorReferences } from "../src/seedanceDirectorReferences.js";

test("Visual Style adds unique style-only aliases without overwriting scene bindings or the editable prompt", () => {
  const prompt = "@StyleGuide1 enters.";
  const content = { url: "/uploads/subject.png", tag: "@StyleGuide1" };
  const board = { url: "/outputs/board.png" };
  const director = { finalPrompt: prompt, references: [content], styleReferences: [board, board] };
  const args = { prompt, filmDirector: director, referenceImageUrls: [content.url], referenceImageLabels: [content.tag] };
  for (const model of ["Seedance 2.0", "Seedance 2.5", "HappyWan", "HappyWan Prime"]) {
    const node = { data: { model, resolution: "720p", aspectRatio: "16:9" } };
    const request = buildVideoGenerationRequest({ ...args, node });
    assert.deepEqual(request.referenceImageUrls, [content.url, board.url]);
    assert.deepEqual(request.referenceImageLabels, [content.tag, "StyleGuide2"]);
    assert.equal(request.filmDirector.finalPrompt, prompt);
    assert.match(request.prompt, /Visual Style: use @StyleGuide2/);
    assert.match(request.prompt, /Never copy/);
    assert.match(request.prompt, /Never show a board or character sheet as a frame/);
    if (model.startsWith("HappyWan")) {
      const images = request.referenceImageLabels.map(label => ({ label }));
      assert.match(rewriteHappyWanMentions(request.prompt, { images }), /^Visual Style: use Image 2[\s\S]+Image 1 enters\.$/);
    } else {
      const merged = mergeSeedanceDirectorReferences({ directUrls: request.referenceImageUrls, directLabels: request.referenceImageLabels, directorReferences: [content] });
      assert.deepEqual(merged.labels, [content.tag, "StyleGuide2"]);
    }
    const plain = buildVideoGenerationRequest({ ...args, node, filmDirector: { ...director, styleReferences: [] } });
    assert.equal(plain.prompt, prompt);
    assert.deepEqual(plain.referenceImageUrls, [content.url]);
    assert.throws(() => buildVideoGenerationRequest({ ...args, node, startFrameUrls: ["/first.png"] }), /Visual Style requires/);
    assert.throws(() => buildVideoGenerationRequest({ ...args, node, referenceImageUrls: [board.url] }), /distinct/);
  }
  assert.throws(() => buildVideoGenerationRequest({ ...args, node: { data: { model: "Seedance 2.0" } },
    referenceImageUrls: Array.from({ length: 9 }, (_, i) => "/" + i + ".png") }), /9 image references/);
  assert.deepEqual(args.referenceImageUrls, [content.url]);
});

test("Visual Style rebinds outdated rendering cues, not dialogue, story, wardrobe, audio or the editable plan", () => {
  const references = [
    { type: "character", url: "/uploads/jo.png", tag: "@Jo" },
    { type: "location", url: "/uploads/lobby.png", tag: "Lobby" },
    { type: "prop", url: "/uploads/case.png", tag: "Case" }
  ];
  const overview = "Scene Overview:\n@Jo brings @Case into @Lobby to pitch a film in CGI.";
  const dialogue = '“In CGI, anything is possible.” She says "In live action, we need a set."';
  const voice = "VOICE REFERENCE ONLY: @Audio1 for @Jo.";
  const finalPrompt = [
    "@Jo = Character.", filmDirectorSceneRules("animation"), "Audio policy: Full native synchronized audio.",
    overview, "Style Direction:\nUse graphic cel animation, mint and blue.",
    "Camera Direction:\nCompose in 16:9 using polished stylized CGI, track left. Surround @Jo with saturated magenta, violet and electric orange balanced against twilight blues, soft haze.",
    "Scene Continuity:\n16:9 stylized CGI; keep the red and blue jacket. Magenta/violet/electric-orange surroundings.",
    "Shot List:\nCUT 1: In polished stylized CGI, hold on @Jo. " + dialogue,
    "CUT 2: Follow @Case as @Jo exits."
  ].join("\n\n");
  const prompt = finalPrompt + "\n\n" + voice;
  for (const model of ["Seedance 2.5", "HappyWan Prime"]) {
    const node = { data: { model, resolution: "720p", aspectRatio: "16:9" } };
    const filmDirector = { approach: "animation", finalPrompt, references, styleReferences: [{ url: "/outputs/art.png" }] };
    const request = buildVideoGenerationRequest({ node, prompt, filmDirector });
    assert.match(request.prompt, /^Visual Style: use @StyleGuide1/);
    assert.match(request.prompt, /Rebuild @Jo in the style of @StyleGuide1/);
    assert.match(request.prompt, /Restyle @Case and @Lobby/);
    assert.doesNotMatch(request.prompt, /stylized CGI|magenta|electric[- ]orange/i);
    for (const text of [overview, dialogue, "red and blue jacket", "track left", "mint and blue", "Audio policy:", "CUT 1:", "CUT 2:", voice]) {
      assert.ok(request.prompt.includes(text), text);
    }
    assert.equal(request.filmDirector.finalPrompt, finalPrompt);
    assert.equal(buildVideoGenerationRequest({ node, prompt, filmDirector: { ...filmDirector, styleReferences: [] } }).prompt, prompt);
  }
});

test("Visual Style replaces stock rendering rules across approaches while preserving motion and Extend continuity", () => {
  const expected = {
    cinematic: /cinematic framing/,
    vintage: /8mm optics/,
    animation: /expressive key poses.*stable in motion/,
    "stop-motion": /stepped, frame-by-frame/,
    commercial: /product geometry.*brand colors/,
    "music-video": /soundtrack.*lip sync/,
    montage: /vignettes.*changes of place/
  };
  const action = "Follow Jo through the doorway.";
  const node = { data: { model: "Seedance 2.5", resolution: "720p", aspectRatio: "16:9" } };
  const build = (approach, prompt, options = {}) => buildVideoGenerationRequest({
    node, prompt, filmDirector: {
      approach, finalPrompt: prompt, styleReferences: [{ url: "/outputs/style.png" }],
      musicReference: approach === "music-video" ? { url: "/uploads/music.wav" } : null,
      ...options
    }
  }).prompt;
  for (const { value } of filmDirectorApproachOptions) {
    const rules = filmDirectorSceneRules(value);
    const prompt = [rules, action].join("\n\n");
    const styled = build(value, prompt);
    assert.ok(styled.endsWith(action));
    assert.ok(!styled.includes(rules));
    assert.match(styled, expected[value], value);
    assert.match(styled, /Restyle every character, face, costume, prop, location and background.*camera moves and cuts/);
    assert.match(styled, /flat 2D guide.*redraw even photographic faces/);
    assert.doesNotMatch(styled, /source video's exact ending/);
    assert.equal(build(value, prompt, { styleReferences: [] }), prompt);
    const extend = filmDirectorExtendInstructionForApproach(value);
    const extended = build(value, [rules, extend, action].join("\n\n"), {
      referenceVideoMode: "extend", referenceVideo: { url: "/uploads/scene.mp4" }
    });
    assert.ok(!extended.includes(extend));
    assert.match(extended, /exact ending pose.*camera motion without replay.*guide's style from its first frame/);
    assert.ok(extended.endsWith(action));
  }
  assert.equal(build("unknown", action), build("cinematic", action));
});

test("continuation inherits only the previous finished ending and local flags survive tabs and versions", () => {
  const original = { sceneName: "Platform", shotList: 'CUT 1: Do not repeat.\nCUT 2: @Jo stands screen left. “Goodbye.”',
    resultText: "Final", skillDirectorBuilt: true, skillDirectorVisualStyle: true, skillDirectorFreedom: "expressive" };
  const next = addFilmDirectorScene(original);
  assert.equal(next.skillDirectorVisualStyle, false);
  assert.equal(next.skillDirectorFreedom, "balanced");
  assert.equal(next.skillDirectorContinue, false);
  const ending = filmDirectorPreviousEnding(next);
  assert.match(ending, /Jo stands screen left/);
  assert.doesNotMatch(ending, /@Jo|Goodbye|repeat/);
  const scene = { ...next, skillDirectorContinue: true, styleDirection: "Ink", shotList: "CUT 1: A wave." };
  const plan = filmDirectorPlan(scene);
  assert.deepEqual(plan.steps, ["motion", "shotList"]);
  const built = { ...scene, ...plan.patch, skillDirectorStaleStages: {} };
  assert.deepEqual(filmDirectorPlan(built).steps, []);
  assert.deepEqual(filmDirectorPlan({ ...built, skillDirectorVisualStyle: true }).steps, []);
  assert.equal(createFilmDirectorRevisionSnapshot(built).skillDirectorContinue, true);
  const restored = switchFilmDirectorScene(built, "scene-1");
  assert.equal(restored.skillDirectorVisualStyle, true);
  assert.equal(restored.skillDirectorFreedom, "expressive");
  scene.skillDirectorScenes[0].state.skillDirectorBuilt = false;
  assert.equal(filmDirectorPreviousEnding(scene), "");
  assert.deepEqual(filmDirectorPlan(built).steps, ["motion", "shotList"]);
});

test("direction respects the treatment and script; Extend wins over prior scene memory", () => {
  const args = { action: "shotList", previousEnding: "Parked outside", durationSeconds: "8", aspectRatio: "9:16" };
  assert.match(directorPlanningNotes({ ...args, videoModel: "Seedance 2.5", creativeFreedom: "literal" }), /Literal:[\s\S]+Seedance:[\s\S]+9:16[\s\S]+Parked outside[\s\S]+180-degree/);
  const revised = directorPlanningNotes({ ...args, action: "revise", videoModel: "HappyWan Prime", referenceVideoMode: "extend", creativeFreedom: "expressive" });
  assert.match(revised, /Expressive:[\s\S]+HappyWan:/);
  assert.doesNotMatch(revised, /Parked outside/);
});

test("timing keeps exact tenths, prioritizes dialogue and never fights a supplied timeline", () => {
  const shots = 'CUT 1: Wait.\nCUT 2: “I have been waiting here all day.”\nCUT 3: React.';
  const times = directorTiming(shots, 11);
  assert.ok(times[1] > times[0]);
  for (let i = 3; i <= 45; i++) {
    const result = directorTiming(shots, i);
    assert.ok(result.every(value => value >= 1));
    assert.equal(Math.round(result.reduce((sum, s) => sum + s, 0) * 10), i * 10);
  }
  for (const mode of ["camera", "reference"]) assert.deepEqual(directorTiming(shots, 11, mode), []);
  assert.deepEqual(directorTiming(shots, 11, "", true), []);
  assert.deepEqual(directorTiming(shots + " Hold 2s.", 11), []);
});

test("script checks flag likely reversals, dropped lines, tags and infeasible dialogue without rewriting", () => {
  const shotList = "CUT 1: @Sam screen left.\nCUT 2: @Sam stays screen right.";
  const warnings = directorReview({ shotList, sceneOverview: '@Sam tells @Lee “Let us go back to the station right now.”', tags: ["@Lee"], durationSeconds: 3 }).join(" ");
  for (const issue of [/axis at CUT 2/, /station/, /@Lee/, /Quoted lines/]) assert.match(warnings, issue);
  assert.deepEqual(directorReview({ shotList, approach: "montage", durationSeconds: 10 }), []);
});

test("script checks compare the chosen framing, treatment and shot count without fighting a timed blueprint", () => {
  const args = { shotCount: "2", durationSeconds: 6, styleDirection: "Flat 2D animation.", motionDirection: "No camera movement.",
    shotList: "CUT 1: shot frame: WS; camera movement: Dolly in; shot type: Wide:\nRender as live action." };
  const notes = directorReview(args).join(" ");
  assert.match(notes, /requests 2 shots/);
  assert.match(notes, /CUT 1 moves the camera/);
  assert.match(notes, /animated Style Direction/);
  assert.deepEqual(directorReview({ ...args, referenceMode: "camera",
    shotList: "CUT 1: camera movement: Static; never render as live action." }), []);
  assert.deepEqual(directorReview({ ...args, shotCount: "Auto", motionDirection: "Start static, then dolly forward.",
    styleDirection: "Avoid flat 2D." }), []);
});
