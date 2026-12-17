import test from "node:test";
import assert from "node:assert/strict";
import { exploreRequest, exploreDirectionRequest, explorePlanningPrompt, explorePlanningInstructions, explorePlannerInstructions, exploreImagePrompt, exploreDefaults } from "../src/explore.js";
import { exploreContrastBriefs, exploreMediumGuidance } from "../src/exploreArtDirection.js";
import { stylePresetPrompts } from "../src/modelOptions.js";
import { runExploreGeneration } from "../src/nodeRunners/explore.js";
import { registerExploreRoutes } from "../server/routes/explore.js";

const request = (data = {}, extra = {}) => exploreRequest({ data: { ...exploreDefaults(), ...data }, prompt: "A tree", random: () => .3, ...extra });
const direction = index => ({ name: `World ${index}`, concept: `Physical miniature staging ${index}`, composition: `Viewpoint and scale ${index}`,
  lighting: `Distinct light character ${index}`, palette: `Palette system ${index}`, treatment: `Tactile rendering ${index}`, styleBrief: `Reusable look ${index}`, prompt: `One standalone tree image, direction ${index}` });

test("fixed Claymation and cinematic styles receive nine genuinely different multi-axis strategies", () => {
  for (const styleFamily of ["Claymation", "Cinematic Standard", "Cinematic Indie"]) {
    const planned = request({ styleFamily });
    assert.equal(planned.version, 3);
    assert.equal(planned.creativeRange, 55);
    assert.equal(planned.directionBriefs.length, 9);
    assert.equal(planned.directionLooks.every(look => look.styleFamily === styleFamily), true);
    for (const axis of ["camera", "composition", "lighting", "palette", "artDirection", "texture"]) {
      assert.equal(new Set(planned.directionBriefs.map(brief => brief[axis])).size, 9, `${styleFamily}: no repeated ${axis}`);
    }
    const prompt = JSON.parse(explorePlanningPrompt(planned));
    assert.equal(new Set(prompt.contrastAssignments).size, 9);
    assert.ok(prompt.contrastAssignments.some(value => value.includes("Ground-level")));
    assert.ok(prompt.contrastAssignments.some(value => value.includes("True overhead")));
    assert.ok(prompt.contrastAssignments.some(value => value.includes("monochrome")));
    assert.equal(prompt.lookGuidance.styles[styleFamily], exploreMediumGuidance[styleFamily]);
    for (let i = 0; i < 9; i++) {
      const resolved = exploreDirectionRequest(planned, i), image = exploreImagePrompt(resolved, direction(i));
      assert.ok(image.includes(prompt.contrastAssignments[i]), "the image receives the same assigned strategy as the planner");
      for (const field of ["concept", "composition", "lighting", "palette", "treatment", "prompt"]) assert.ok(image.includes(direction(i)[field]));
      assert.ok(!image.includes(stylePresetPrompts[styleFamily]), "shared narrow lighting/lens boilerplate cannot erase the planned look");
    }
  }
  assert.match(explorePlanningInstructions, /at least four unconstrained axes/);
  assert.match(explorePlanningInstructions, /Silently compare all pairs/);
  assert.match(explorePlanningInstructions, /not sequential shots of the same setup/);
  assert.match(explorePlanningInstructions, /not director-name shorthand/);
});

test("contrast assignments remain distinct across 25 images even with deterministic randomness", () => {
  for (const random of [() => 0, () => .3, () => .999]) {
    for (const preserveImageContent of [true, false]) {
      const briefs = exploreContrastBriefs({ count: 25, exploreMode: true, action: "explore", preserveImageContent, creativeTask: "Auto", random });
      assert.equal(new Set(briefs.map(brief => JSON.stringify(brief))).size, 25);
      for (let i = 0; i < briefs.length; i++) for (let j = i + 1; j < briefs.length; j++) {
        assert.ok(Object.keys(briefs[i]).filter(key => briefs[i][key] !== briefs[j][key]).length >= (preserveImageContent ? 3 : 4));
      }
    }
  }
  assert.notDeepEqual(request({}, { random: () => .1 }).directionBriefs, request({}, { random: () => .8 }).directionBriefs);
});

test("attached image composition is protected while mood and character references permit varied staging", () => {
  const locked = request({ styleFamily: "Claymation" }, { references: [{ url: "/outputs/tree.png", role: "product" }] });
  for (const brief of locked.directionBriefs) assert.deepEqual(Object.keys(brief), ["lighting", "palette", "texture", "tonalDesign"]);
  const image = exploreImagePrompt(exploreDirectionRequest(locked, 0), direction(0));
  assert.match(image, /camera viewpoint, framing and spatial relationships/);
  assert.match(image, /keep the supplied image content and composition fixed/);
  assert.doesNotMatch(JSON.parse(explorePlanningPrompt(locked)).contrastAssignments.join("\n"), /camera:|composition:|artDirection:/);
  for (const role of ["mood", "character"]) {
    const unlocked = request({}, { references: [{ url: "/outputs/reference.png", role }] });
    assert.equal(unlocked.preserveImageContent, false);
    assert.ok(unlocked.directionBriefs.every(brief => Number.isInteger(brief.camera)));
  }
});

test("explicit grade, camera and monochrome styles override incompatible contrast suggestions", () => {
  for (const data of [{ styleFamily: "Photography B&W" }, { styleFamily: "Storyboard" }, { gradePreset: "Warm" }]) {
    const planned = request(data, { camera: "Locked eye-level 50mm medium shot" });
    const planning = JSON.parse(explorePlanningPrompt(planned));
    for (let i = 0; i < 9; i++) {
      assert.doesNotMatch(planning.contrastAssignments[i], /camera:|palette:/);
      assert.match(planning.contrastAssignments[i], /tonalDesign:/);
      const image = exploreImagePrompt(exploreDirectionRequest(planned, i), direction(i));
      assert.ok(image.includes(planning.contrastAssignments[i]));
      assert.match(image, /Locked eye-level 50mm medium shot/);
    }
  }
  const color = JSON.parse(explorePlanningPrompt(request({ styleFamily: "Photography Color" })));
  assert.doesNotMatch(color.contrastAssignments.join("\n"), /Expressive monochrome/);
});

test("open portrait briefs in Auto and realistic casting vary people, not the photography", () => {
  const prompt = "A person in their twenties with natural hair, realistic skin, all of the face visible. Soft light, plain gray background.";
  for (const creativeTask of ["Auto", "Realistic Character", "Character Design"]) {
    const planned = request({ creativeTask, styleFamily: "Photography Color" }, { prompt, camera: "Eye level, 50mm", references: [{ role: "mood", url: "/uploads/look.jpg" }] });
    assert.equal(planned.casting, true);
    const payload = JSON.parse(explorePlanningPrompt(planned));
    const instructions = explorePlannerInstructions(planned);
    assert.match(instructions, /One role, different people/);
    assert.match(instructions, /both women and men/);
    assert.match(instructions, /Discard any trait that conflicts/);
    assert.doesNotMatch(instructions, /same subject must|different visual worlds|ground-level monumental/);
    assert.equal(payload.prompt, prompt);
    assert.equal(payload.camera, "Eye level, 50mm");
    assert.equal(new Set(planned.directionBriefs.map(item => item.sex)).size, 2);
    for (const feature of ["complexion", "hair", "features", "build"]) {
      assert.equal(new Set(planned.directionBriefs.map(item => item[feature])).size, 9);
    }
    for (const assignment of payload.contrastAssignments) assert.doesNotMatch(assignment, /composition:|camera:|lighting:/);
    const resolved = exploreDirectionRequest(planned, 0);
    const chosen = { ...direction(0), prompt: "A lean woman with an oval face and flowing blond waves." };
    const image = exploreImagePrompt(resolved, chosen);
    assert.ok(image.includes(chosen.prompt));
    assert.ok(image.includes(prompt));
    assert.doesNotMatch(image, /differ radically|sex:|complexion:|Ground-level/);
  }
  const pair = request({ creativeTask: "Realistic Character", directionCount: 2 });
  const [a, b] = pair.directionBriefs;
  assert.notEqual(a.sex, b.sex);
  assert.ok(Math.abs(a.complexion - b.complexion) >= 4);
  const many = request({ creativeTask: "Realistic Character", directionCount: 25, styleFamily: "Random" });
  assert.equal(new Set(many.directionBriefs.map(b => JSON.stringify(b))).size, 25);
  assert.ok(many.directionLooks.every(item => /^(Photography|Cinematic|Vintage 8mm)/.test(item.styleFamily)));
});

test("Realistic Character respects identity, framing, prior selections and restrained mode", () => {
  const data = { creativeTask: "Realistic Character" };
  const prompt = "A portrait of a woman with black hair.";
  for (const role of ["product", "character"]) {
    const planned = request(data, { prompt, references: [{ role, url: "/uploads/portrait.jpg" }] });
    assert.equal(planned.casting, false);
    assert.ok(planned.directionBriefs.every(b => !("sex" in b || "hair" in b || "build" in b)));
    assert.match(explorePlannerInstructions(planned), role === "character" ? /attached character's face/ : /supplied image fixes the cast/);
  }
  for (const action of ["push", "refine", "more", "combine"]) {
    const parents = Array.from({ length: action === "combine" ? 2 : 1 }, (_, i) => ({ url: "/outputs/" + i + ".png" }));
    const branch = request(data, { action, parents, prompt, note: "Change light" });
    assert.equal(branch.casting, false);
    assert.match(explorePlannerInstructions(branch), /without recasting/);
  }
  const fixed = request(data, { prompt: "The same person with different hair in each shot" });
  assert.equal(fixed.casting, false);
  assert.ok(fixed.directionBriefs.every(brief => !("features" in brief)));
  assert.equal(request({}, { prompt: "A group portrait of three people." }).casting, false);
  assert.equal(request({ ...data, styleFamily: "Claymation" }, { prompt }).styleFamily, "Auto");
  assert.equal(request({ ...data, styleFamily: "Photography Color" }, { prompt }).styleFamily, "Photography Color");
  const restrained = request({ ...data, exploreMode: false }, { prompt });
  assert.deepEqual(restrained.directionBriefs, []);
  assert.match(explorePlannerInstructions(restrained), /people distinct/);
  assert.match(restrained.style, /Photograph a believable real person/);
});

test("the server rebuilds exactly the supplied casting plan; invalid casting axes never reach a provider", async () => {
  let handler, calls = 0;
  const planned = request({ creativeTask: "Realistic Character", directionCount: 2 }, { prompt: "A charismatic musician" });
  registerExploreRoutes({ post: (_, fn) => { handler = fn; } }, {
    runTextLlm: async options => {
      calls++;
      assert.equal(options.prompt, explorePlanningPrompt(planned));
      assert.match(options.systemPrompt, /open casting session/);
      return { text: JSON.stringify({ directions: [direction(0), direction(1)] }) };
    }, recordHistory: async () => {}, estimateCost: () => ({})
  });
  const res = { code: 200, status(code) { this.code = code; return this; }, json(value) { this.value = value; } };
  await handler({ body: planned }, res);
  assert.equal(res.code, 200, res.value.error);
  planned.directionBriefs[0].sex = 2;
  await handler({ body: planned }, res);
  assert.equal(res.code, 400);
  assert.equal(calls, 1);
});

test("Character Design explores different candidates rather than camera setups, with or without a mood board", () => {
  for (const references of [[], [{ role: "mood", url: "/outputs/mood.png" }]]) {
    const planned = request({ creativeTask: "Character Design", directionCount: 25 }, { prompt: "An inventor", references });
    const payload = JSON.parse(explorePlanningPrompt(planned));
    assert.equal(planned.creativeTask, "Character Design");
    assert.match(explorePlannerInstructions(planned), /different candidate per direction/);
    assert.doesNotMatch(payload.lookGuidance.styles.Auto, /distinct art-directed worlds/);
    assert.equal(new Set(payload.contrastAssignments).size, 25);
    for (const axis of ["silhouette", "features", "wardrobe", "gesture"]) {
      assert.equal(new Set(planned.directionBriefs.slice(0, 9).map(brief => brief[axis])).size, 9);
    }
    for (const [index, assignment] of payload.contrastAssignments.entries()) {
      assert.doesNotMatch(assignment, /camera:|artDirection:|composition:/);
      const image = exploreImagePrompt(exploreDirectionRequest(planned, index), direction(index));
      assert.ok(image.includes(assignment));
      assert.match(image, /one individual who fits the role/);
      assert.doesNotMatch(image, /distinct art-directed worlds|differ radically from other directions/);
    }
  }
  const restrained = request({ creativeTask: "Character Design", exploreMode: false });
  assert.deepEqual(restrained.directionBriefs, []);
  assert.match(explorePlannerInstructions(restrained), /subtle design differences/);
  assert.equal(explorePlannerInstructions(request()), explorePlanningInstructions);
});

test("Character Design protects attached identities, image composition and selected revision subjects", () => {
  const settings = { creativeTask: "Character Design" };
  const character = { role: "character", url: "/outputs/identity.png" };
  const locked = request(settings, { references: [character] });
  assert.doesNotMatch(explorePlannerInstructions(locked), /different candidate per direction/);
  assert.match(exploreImagePrompt(exploreDirectionRequest(locked, 0), direction(0)), /face, proportions, hair and wardrobe/);
  assert.ok(locked.directionBriefs.every(brief => Number.isInteger(brief.gesture) && !("features" in brief) && !("wardrobe" in brief)));
  const still = request(settings, { references: [character, { role: "product", url: "/outputs/scene.png" }] });
  assert.deepEqual(Object.keys(still.directionBriefs[0]), ["lighting", "palette", "texture", "tonalDesign"]);
  assert.match(exploreImagePrompt(exploreDirectionRequest(still, 0), direction(0)), /CONTENT LOCK/);
  for (const action of ["push", "refine", "more"]) {
    const branch = request(settings, { action, parents: [{ url: "/outputs/parent.png", direction: direction(0) }], note: "Soften the shadows" });
    assert.match(explorePlannerInstructions(branch), /without recasting/);
    assert.ok(branch.directionBriefs.every(brief => !("silhouette" in brief)));
  }
});

test("the planning route preserves Character Design assignments and rejects mismatched references before billing", async () => {
  let handler, calls = 0;
  const planned = request({ creativeTask: "Character Design", directionCount: 1 }, { prompt: "An inventor" });
  registerExploreRoutes({ post: (_, fn) => { handler = fn; } }, {
    runTextLlm: async options => {
      calls++;
      assert.match(options.systemPrompt, /different candidate per direction/);
      assert.deepEqual(JSON.parse(options.prompt).directionBriefs, planned.directionBriefs);
      return { text: JSON.stringify({ directions: [direction(0)] }) };
    },
    recordHistory: async () => {}, estimateCost: () => ({ amountUsd: 0 })
  });
  const response = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  await handler({ body: planned }, response);
  assert.equal(response.code, 200);
  await handler({ body: { ...planned, references: [{ role: "character", url: "/outputs/identity.png" }] } }, response);
  assert.equal(response.code, 400);
  assert.match(response.body.error, /invalid saved art-direction choices/);
  assert.equal(calls, 1);
});

test("graphic briefs receive graphic projections instead of a lens prescription", () => {
  const planned = request({ creativeTask: "Brand / Logo", styleFamily: "2D Animation" }, { prompt: "A tree logo" });
  for (const brief of planned.directionBriefs) { assert.equal(brief.camera, undefined); assert.ok(Number.isInteger(brief.graphicView)); }
  assert.doesNotMatch(JSON.parse(explorePlanningPrompt(planned)).contrastAssignments.join("\n"), /wide-angle|Long-lens|Dutch angle/);
  assert.match(explorePlanningInstructions, /for flat graphics specify hierarchy, projection and negative space/);
});

test("off and focused branches never receive new randomized world-building strategies", () => {
  const off = request({ exploreMode: false, styleFamily: "Claymation" });
  assert.deepEqual(off.directionBriefs, []);
  assert.equal(exploreDirectionRequest(off, 0).style, stylePresetPrompts.Claymation);
  assert.match(exploreImagePrompt(off, direction(0)), /restrained, faithful/);
  const parent = { url: "/outputs/approved.png", direction: direction(0), exploreSettings: { styleFamily: "Claymation", gradePreset: "Warm" } };
  for (const action of ["more", "refine", "combine"]) {
    const branch = request({ styleFamily: "Random", gradePreset: "Random" }, { action, parents: action === "combine" ? [parent, { ...parent, url: "/outputs/second.png" }] : [parent], note: "Only soften the shadows" });
    assert.deepEqual(branch.directionBriefs, []);
    assert.deepEqual(branch.directionLooks, [{ styleFamily: "Claymation", gradePreset: "Warm" }]);
    assert.match(exploreImagePrompt(exploreDirectionRequest(branch, 0), direction(0)), /focused branch, not a new eclectic batch/);
  }
  assert.equal(request({}, { action: "push", parents: [parent] }).directionBriefs.length, 1);
});

test("planning reconstruction preserves exact strategy assignments and rejects invalid data before billing", async () => {
  let handler, captured, calls = 0;
  registerExploreRoutes({ post: (_, value) => { handler = value; } }, {
    runTextLlm: async options => { calls++; captured = JSON.parse(options.prompt); return { text: JSON.stringify({ directions: [direction(0), direction(1)] }) }; },
    recordHistory: async () => {}, estimateCost: () => ({ amountUsd: 0 })
  });
  const planned = request({ directionCount: 2, styleFamily: "Claymation" });
  const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(value) { this.value = value; } });
  const ok = response(); await handler({ body: planned }, ok);
  assert.equal(ok.code, 200); assert.deepEqual(captured.directionBriefs, planned.directionBriefs);
  assert.deepEqual(captured.contrastAssignments, JSON.parse(explorePlanningPrompt(planned)).contrastAssignments);
  for (const directionBriefs of [[], [planned.directionBriefs[0]], [null, planned.directionBriefs[1]],
    [{ ...planned.directionBriefs[0], camera: 9 }, planned.directionBriefs[1]], [{ ...planned.directionBriefs[0], camera: "2" }, planned.directionBriefs[1]],
    [{ ...planned.directionBriefs[0], invented: 1 }, planned.directionBriefs[1]]]) {
    const rejected = response(); await handler({ body: { ...planned, directionBriefs } }, rejected);
    assert.equal(rejected.code, 400);
  }
  assert.equal(calls, 1);
});

test("pause and resume preserve contrast snapshots and keep one planning call per batch", async () => {
  let data = { ...exploreDefaults(), prompt: "A tree", directionCount: 3, styleFamily: "Claymation" }, plans = 0, stopped = false;
  const generated = [];
  const run = () => runExploreGeneration({ node: { id: "test", data }, prompt: data.prompt, references: [],
    update: patch => { data = { ...data, ...structuredClone(patch) }; }, shouldStop: () => stopped,
    plan: async () => { plans++; return { directions: [direction(0), direction(1), direction(2)] }; },
    generate: async options => { generated.push(options); if (generated.length === 1) stopped = true; return [{ url: `/outputs/${generated.length}.png`, type: "image" }]; }
  });
  await run();
  const queue = structuredClone(data.exploreQueue);
  assert.equal(generated.length, 1);
  stopped = false;
  data = JSON.parse(JSON.stringify({ ...data, exploreAction: "retry", exploreMode: false, styleFamily: "Photography B&W" }));
  await run();
  assert.equal(plans, 1); assert.equal(generated.length, 3);
  for (let i = 0; i < 3; i++) {
    assert.equal(generated[i].prompt, exploreImagePrompt(queue[i].request, queue[i].direction));
    assert.deepEqual(data.resultItems[i].exploreSettings.contrastBrief, queue[i].request.contrastBrief);
  }
});

test("legacy queue prompts retain their pre-update guidance and do not gain new strategies", () => {
  const legacy = { ...request({ styleFamily: "Claymation" }), version: 2, style: stylePresetPrompts.Claymation };
  delete legacy.directionBriefs;
  const resolved = exploreDirectionRequest(legacy, 0), image = exploreImagePrompt(resolved, direction(0));
  assert.equal(resolved.style, stylePresetPrompts.Claymation);
  assert.doesNotMatch(image, /complete art direction|Exploration strategy|Composition \/ camera:/);
  assert.match(image, /planned look distinct and intentional through visual treatment/);
});
