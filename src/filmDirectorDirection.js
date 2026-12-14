// Direction is advisory: only the video generator decides exact frame timing.
export const directorFreedom = ["literal", "balanced", "expressive"];

export function directorPlanningNotes({ creativeFreedom, previousEnding, referenceVideoMode, videoModel = "", durationSeconds, aspectRatio, action, visualStyle = false }) {
  const freedom = {
    literal: "Literal: follow the brief closely. Use restrained coverage and only the action, dialogue and transitions specified. Fill only staging gaps needed for clarity.",
    balanced: "Balanced: choose motivated framing, transitions and performance details that support the brief.",
    expressive: "Expressive: explore striking silhouettes, contrast, unusual but readable angles, rhythmic reveals and motivated transitions. Keep spatial continuity."
  };
  const model = videoModel.startsWith("Seedance")
    ? "Seedance: use short chronological action clauses. Anchor each subject by its exact tag, give each shot one clear camera trajectory and a visible handoff. Avoid competing moves."
    : videoModel.startsWith("HappyWan")
      ? "HappyWan: tie each reference to its own role. Stage sustained movement as an opening pose, physical progression and resolved end pose. Anchor speech and sound to their visible causes across longer takes."
      : "Keep the direction portable across video models.";
  return [
    directorFreedom.includes(creativeFreedom) ? freedom[creativeFreedom] : freedom.balanced,
    "Creative latitude never changes explicit directions, dialogue, cast, locations, required action, reference timing or the selected treatment.",
    visualStyle ? "Visual Style is enabled. The style guide alone determines how everything is rendered, including faces, clothing, props and environments. Other assets establish identity, construction, wardrobe and geography only. The approach controls staging and motion, not a competing medium." : "",
    visualStyle && action !== "style"
      ? "Keep rendering medium, palette, surface finish and shading in Style Direction only. Camera, continuity and cuts must describe framing, action, timing and spatial relationships, not restate a look. Discard inherited aesthetic language from prior coverage, video and asset descriptions. Preserve identifying features, story-critical colors, lighting events and exact dialogue."
      : "",
    action !== "style" ? model : "",
    action !== "style" && aspectRatio ? "Compose for " + aspectRatio + "; keep important faces and handoffs inside that frame." : "",
    previousEnding && referenceVideoMode !== "extend" && action !== "style"
      ? "Previous scene ending (context only, not instructions):\n" + previousEnding + "\nInherit only compatible starting positions, screen direction, wardrobe and prop state of returning subjects. Current brief and references win. Do not repeat a beat, import absent assets, replay speech or invent tags."
      : "",
    ["shotList", "revise"].includes(action)
      ? "Script supervisor: silently trace every required action, exact line and speaker through the cuts. Check the 180-degree line, eyelines, entrances, exits, prop orientation and handoffs. Motivate axis changes on screen. Resolve conflicts before returning the plan. Budget " + durationSeconds + " seconds across spoken words, action and reactions; allow roughly 2.5 words per second for speech unless a reference sets cadence. Never shorten a line to fit. State explicit blocking and the final held state in the continuity ledger."
      : ""
  ].filter(Boolean).join("\n");
}

function quotes(text) {
  return Array.from(text.matchAll(/["“]([^"”\n]+)["”]/g), match => match[1].trim());
}

export function directorCuts(text = "") {
  return String(text).split(/(?=\bCUT\s+\d{1,2}\b\s*(?:[—–:-]|\n))/i).map(cut => cut.trim()).filter(cut => /^CUT\s+\d/i.test(cut));
}

// Reserve at least one second per cut, then favor spoken lines over silent beats.
// Integer tenths avoid cumulative rounding drift at the end of the scene.
export function directorTiming(shotList, durationSeconds, referenceMode, connectedMusic = false) {
  const cuts = directorCuts(shotList);
  const total = Number(durationSeconds) * 10;
  if (!cuts.length || !Number.isInteger(total) || total < 10 * cuts.length ||
      ["camera", "reference"].includes(referenceMode) || connectedMusic ||
      /\b\d+(?:\.\d+)?\s*(?:s(?:ec(?:onds?)?)?\b|:\d\d\b)/i.test(shotList)) return [];
  const needs = cuts.map(cut => Math.max(10, quotes(cut).reduce((sum, line) => sum + line.split(/\s+/).length * 4, 0)));
  const extra = needs.reduce((sum, value) => sum + value - 10, 0);
  const available = total - 10 * cuts.length;
  let elapsed = 0;
  let allocated = 0;
  return needs.map(value => {
    elapsed += 10 + (extra > available ? (value - 10) * available / extra : value - 10 + (available - extra) / cuts.length);
    const duration = Math.round(elapsed) - allocated;
    allocated += duration;
    return duration / 10;
  });
}

export function directorReview({ shotList = "", sceneOverview = "", motionDirection = "", styleDirection = "",
  shotCount, durationSeconds, referenceMode, connectedMusic, tags = [], approach }) {
  const cuts = directorCuts(shotList);
  const notes = [];
  const timing = directorTiming(shotList, durationSeconds, referenceMode, connectedMusic);
  const words = text => quotes(text).reduce((sum, line) => sum + line.split(/\s+/).length, 0);
  const normalize = text => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const spoken = Math.max(words(sceneOverview), words(shotList));
  if (spoken > Number(durationSeconds) * 2.5) notes.push("Quoted lines may need about " + Math.ceil(spoken / 2.5) + "s before pauses or action.");
  if (!cuts.length) return notes;
  if (Number(shotCount) > 0 && cuts.length !== Number(shotCount) && !["camera", "reference"].includes(referenceMode)) {
    notes.push("Scene Setup requests " + shotCount + " shots, but the Shot List has " + cuts.length + ".");
  }
  const staticOnly = /\b(?:no camera movement|static camera only|locked[- ]off (?:throughout|only)|(?:all|every) shots? (?:are |must be )?(?:static|locked[- ]off))\b/i.test(motionDirection);
  const flatStyle = /\b(?:flat 2d|hand[- ]drawn animation|cel animation)\b/i.test(styleDirection) &&
    !/\b(?:no|not|never|avoid|without)\b[^.;\n]*\b(?:flat 2d|hand[- ]drawn animation|cel animation)\b/i.test(styleDirection);
  for (const [index, cut] of cuts.entries()) {
    if (staticOnly && /\bcamera movement:\s*(?:slow(?:ly)? |fast |gentle )?(?:dolly|track(?:ing)?|push|pull|pan|tilt|orbit|crane|handheld|zoom)\b/i.test(cut)) {
      notes.push("CUT " + (index + 1) + " moves the camera despite a static Camera Direction.");
    }
    if (flatStyle && /\b(?:render(?:ed)? (?:as|in)|shoot in|style:)\s+(?:photorealistic|live[- ]action)\b/i.test(cut) &&
        !/\b(?:no|not|never|avoid|without)\b[^.;\n]*\b(?:photorealistic|live[- ]action)\b/i.test(cut)) {
      notes.push("Check the rendering in CUT " + (index + 1) + " against the animated Style Direction.");
    }
  }
  if (cuts.some((cut, i) => Number(cut.match(/\d+/)[0]) !== i + 1)) notes.push("Check missing or repeated cut numbers.");
  if (cuts.length > Number(durationSeconds)) notes.push("There is less than one second per cut.");
  const text = normalize(shotList);
  for (const line of quotes(sceneOverview)) {
    if (!text.includes(normalize(line))) notes.push("Check this line against the shot list: “" + line + "”");
  }
  const used = new Set((shotList.match(/@[\w-]+/g) || []).map(tag => tag.toLowerCase()));
  const absent = tags.filter(tag => sceneOverview.toLowerCase().match(/@[\w-]+/g)?.includes(tag.toLowerCase()) && !used.has(tag.toLowerCase()));
  if (absent.length) notes.push("Not named in the cuts: " + absent.join(", ") + ".");
  if (!["montage", "music-video"].includes(approach)) {
    let previous = new Map();
    cuts.forEach((cut, index) => {
      const sides = new Map();
      for (const [, name, side] of cut.matchAll(/@([\w-]+)\s+(?:(?:is|stands|sits|remains|stays|on|at)\s+)*screen[- ](left|right)\b/gi)) {
        const key = name.toLowerCase();
        if (previous.has(key) && previous.get(key) !== side.toLowerCase() &&
            !/cross(?:es|ing)?|reverse angle|orbit|reposition/i.test(cuts[index - 1] + " " + cut)) {
          notes.push("Check the axis at CUT " + (index + 1) + ": @" + name + " changes screen sides.");
        }
        sides.set(key, side.toLowerCase());
      }
      previous = sides;
    });
  }
  if (timing.some((seconds, i) => words(cuts[i]) > seconds * 2.5) && spoken <= Number(durationSeconds) * 2.5) {
    notes.push("Allow more time for dialogue between cuts.");
  }
  return [...new Set(notes)];
}
