import { nodeApi } from "../api/newtApi.js";
import { assertCharacterOutputReferences } from "../characterSheetLibrary.js";
import { directorReferenceContext, directorReferenceItems, directorStageNames, filmDirectorDirectionDefaults, filmDirectorPlan, skillDirectorReferenceTag } from "../filmDirectorPlan.js";
import { filmDirectorPreviousEnding, filmDirectorReferenceVideoMode, filmDirectorUsesReference } from "../filmDirectorScenes.js";
import { filmDirectorShotListDraftsForRequest, filmDirectorShotListSourceSignature, filmDirectorStageDraftForRequest } from "../filmDirectorStageLocks.js";
import { normalizeFilmDirectorAudioMode } from "../filmDirectorAudio.js";
import { filmDirectorMusicVideoError, filmDirectorSupportsMusic, filmDirectorUsesMusic, normalizeFilmDirectorApproach } from "../filmDirectorApproaches.js";
import { workflowContextPayload } from "../workflowContext.js";
import { validateFilmDirectorModelSettings } from "../filmDirectorVideoModels.js";
import { filmDirectorCutLimit } from "../filmDirectorLimits.js";

export async function runSkillDirectorNode({
  node,
  incoming,
  skill,
  workflowContext,
  sourceLabel
}) {
  const action = node.data.skillDirectorAction || "build";
  if (directorStageNames[action] && node.data.skillDirectorLocks?.[action]) {
    throw new Error("Unlock " + directorStageNames[action] + " before regenerating it.");
  }
  validateFilmDirectorModelSettings({ videoModel: node.data.skillVideoModel,
    durationSeconds: node.data.skillDurationSeconds || node.data.durationSeconds || "15", resolution: node.data.skillResolution || "720p" });
  const audioInputs = filmDirectorSupportsMusic(node.data.skillApproach) ? connectedMediaInputItems(incoming.musicIn, "audio", sourceLabel, {}).slice(-1) : [];
  const musicError = filmDirectorMusicVideoError({ approach: node.data.skillApproach, audioInputs, videoModel: node.data.skillVideoModel });
  if (musicError) throw new Error(musicError);
  const context = action === "revise" ? node.data : directorReferenceContext(node.data);
  if (action !== "style") checkDirectorCharacters(incoming, context, sourceLabel);
  const items = directorReferenceItems(incoming, node.data, sourceLabel);
  const inputs = type => items.filter(item => item.type === type)
    .map(({ url, label, type, tag, description }) => ({ url, label, type, tag, description }));
  const referenceVideoMode = incoming.referenceVideoIn?.length ? filmDirectorReferenceVideoMode(node.data.skillDirectorReferenceVideoOptions) : "";
  const referenceVideoInput = connectedMediaInputItems(incoming.referenceVideoIn, "video", sourceLabel, {}).at(-1) || null;
  const videoInputs = ["extend", "camera", "reference"].includes(referenceVideoMode) && referenceVideoInput ? [referenceVideoInput] : [];
  const activeCharacterInputs = activeSceneReferenceItems(inputs("character"), context, action, "character");
  const activeLocationInputs = activeSceneReferenceItems(inputs("location"), context, action, "location");
  const activeElementInputs = activeSceneReferenceItems(inputs("element"), context, action, "element");
  const requestDrafts = filmDirectorShotListDraftsForRequest(action, node.data);
  // Newt and Run All can request a single stage without going through runDirectorPlan.
  const defaults = filmDirectorDirectionDefaults(node.data, incoming);
  const needsDirections = action === "shotList" || action === "build";
  const styleDirection = (needsDirections || action === "motion") && !node.data.styleDirection?.trim()
    ? defaults.style : node.data.styleDirection;
  const motionDirection = needsDirections && !node.data.motionDirection?.trim()
    ? node.data.motionBrief?.trim() || defaults.motion : node.data.motionDirection;
  const cameraBrief = node.data.motionBrief?.trim() || node.data.motionDirection?.trim() ||
    (action === "motion" && !videoInputs.length ? defaults.motion : "");
  const fixedShots = action === "motion" && (node.data.skillDirectorLocks?.shotList || node.data.skillDirectorStaleStages?.shotListEdited)
    ? node.data.shotList?.trim() : "";
  const { response, data } = await nodeApi.runSkillDirector({
    action,
    sceneName: node.data.sceneName,
    visualStyle: node.data.skillDirectorVisualStyle === true &&
      (incoming.styleIn || []).some(item => Boolean(item.url ?? item.source.data.resultUrl)),
    creativeFreedom: node.data.skillDirectorFreedom || "balanced",
    previousEnding: node.data.skillDirectorContinue && referenceVideoMode !== "extend" ? filmDirectorPreviousEnding(node.data) : "",
    sceneOverview: node.data.sceneOverview ?? node.data.text,
    motionBrief: fixedShots
      ? [cameraBrief, "Match the following fixed coverage. Preserve its framing, movement, order and blocking. Return only camera direction:", fixedShots].filter(Boolean).join("\n")
      : cameraBrief,
    styleDirection: action === "style"
      ? filmDirectorStageDraftForRequest("style", node.data.styleDirection, node.data)
      : styleDirection,
    motionDirection: fixedShots ? "" : motionDirection,
    shotList: requestDrafts.shotList,
    shotListNotes: requestDrafts.shotListNotes,
    revisionNotes: action === "revise" ? node.data.skillDirectorRevisionNotes : "",
    currentFinalPrompt: action === "revise" ? node.data.resultText : "",
    characterInputs: activeCharacterInputs,
    locationInputs: activeLocationInputs,
    elementInputs: activeElementInputs,
    styleInputs: action === "style" ? connectedMediaInputItems(incoming.styleIn, "style", sourceLabel) : [],
    videoInputs,
    audioInputs,
    referenceVideoMode,
    referenceVideoAnalysis: videoInputs.length ? node.data.skillDirectorReferenceVideoAnalysis || "" : "",
    referenceVideoAnalysisSource: videoInputs.length ? node.data.skillDirectorReferenceVideoAnalysisSource || "" : "",
    referenceVideoBlueprint: videoInputs.length ? node.data.skillDirectorReferenceVideoBlueprint || {} : {},
    shotCount: node.data.skillShotCount || node.data.skillSceneCount || node.data.shotCount || "3",
    durationSeconds: node.data.skillDurationSeconds || node.data.durationSeconds || "15",
    videoModel: node.data.skillVideoModel || "",
    resolution: node.data.skillResolution || "720p",
    aspectRatio: node.data.skillAspectRatio || "16:9",
    audioMode: filmDirectorUsesMusic(node.data.skillApproach, audioInputs) ? "full" : normalizeFilmDirectorAudioMode(node.data.skillDirectorAudioMode),
    approach: normalizeFilmDirectorApproach(node.data.skillApproach),
    ...workflowContextPayload(workflowContext),
    nodeId: node.id,
    nodeTitle: node.data.title
  });
  if (!response.ok) throw new Error(data?.error || "Director failed.");
  const outputFields = { style: "styleDirection", motion: "motionDirection", shotList: "shotList", build: "text", revise: "text" };
  const output = data?.[outputFields[action]] || data?.text;
  if (typeof output !== "string" || !output.trim()) {
    throw new Error("Director returned an invalid or empty result. Retry this step.");
  }

  return {
    action: data.action || node.data.skillDirectorAction || "build",
    text: data.text || "",
    model: data.model || "",
    skillName: data.skill?.name || skill?.name || "",
    skill: data.skill || skill || null,
    shotCount: data.shotCount || "",
    resolvedShotCount: data.resolvedShotCount || data.actualShotCount || 0,
    durationSeconds: data.durationSeconds || node.data.skillDurationSeconds || node.data.durationSeconds || "15",
    videoModel: Object.prototype.hasOwnProperty.call(data, "videoModel") ? data.videoModel : node.data.skillVideoModel || "",
    resolution: data.resolution || node.data.skillResolution || "720p",
    aspectRatio: data.aspectRatio || node.data.skillAspectRatio || "16:9",
    audioMode: normalizeFilmDirectorAudioMode(data.audioMode, node.data.skillDirectorAudioMode || "production"),
    approach: normalizeFilmDirectorApproach(data.approach, normalizeFilmDirectorApproach(node.data.skillApproach)),
    actualShotCount: data.actualShotCount || 0,
    sceneName: Object.prototype.hasOwnProperty.call(data, "sceneName") ? data.sceneName : node.data.sceneName || "",
    referenceSetup: data.referenceSetup || "",
    styleDirection: data.styleDirection || (action === "build" ? styleDirection : ""),
    motionDirection: data.motionDirection || (action === "build" ? motionDirection : ""),
    shotList: data.shotList || "",
    shotListNotes: data.shotListNotes || "",
    sceneOverview: data.sceneOverview || node.data.sceneOverview || "",
    revisionSummary: data.revisionSummary || "",
    referenceVideoMode: data.referenceVideoMode || referenceVideoMode,
    referenceVideoAnalysis: data.referenceVideoAnalysis || node.data.skillDirectorReferenceVideoAnalysis || "",
    referenceVideoAnalysisSource: data.referenceVideoAnalysisSource || node.data.skillDirectorReferenceVideoAnalysisSource || "",
    referenceVideoBlueprint: data.referenceVideoBlueprint || node.data.skillDirectorReferenceVideoBlueprint || {},
    referenceTags: action === "style"
      ? undefined
      : Array.isArray(data.referenceTags)
        ? data.referenceTags
        : [...activeCharacterInputs, ...activeLocationInputs, ...activeElementInputs].map((item) => item.tag).filter(Boolean),
    shotListSourceSignature: action === "shotList" ? filmDirectorShotListSourceSignature(node.data) : ""
  };
}

function activeSceneReferenceItems(items = [], data = {}, action = "build", type = "image") {
  if (action === "style") return [];
  return items.filter((item) => filmDirectorUsesReference(data, {
    tag: item.tag,
    label: item.label,
    type,
    categoryCount: items.length,
    useSavedTags: true
  }));
}

function checkDirectorCharacters(incoming, context, sourceLabel) {
  assertCharacterOutputReferences((incoming.characterIn || []).filter(({ source }) => {
    const label = source.data.characterName || source.data.title || sourceLabel(source);
    return filmDirectorUsesReference(context, {
      tag: skillDirectorReferenceTag(label), label, type: "character", categoryCount: incoming.characterIn.length
    });
  }));
}

function connectedMediaInputItems(items = [], mediaType, sourceLabel, referenceNotes = {}) {
  return items.flatMap(({ source, url = source.data.resultUrl }) => {
    if (!url) return [];
    const label = source.data.title || sourceLabel(source);
    return [{ url, label, tag: skillDirectorReferenceTag(label),
      description: referenceNotes[`${source.id}:${url}`] || "", type: mediaType }];
  });
}

// Only an explicit Final Prompt click can run more than one Director step.
export async function runDirectorPlan({ node, incoming, sourceLabel, workflowContext, progress, checkCurrent }) {
  const { patch, steps, references, used, conflicts, reviewEdits, held, refreshBoardStyle } = filmDirectorPlan(node.data, incoming, sourceLabel);
  const action = node.data.skillDirectorAction || "build";
  if (conflicts.length) throw new Error(conflicts.join(" "));
  if (action === "build" && reviewEdits.length) {
    throw new Error("Review your " + reviewEdits.map(key => directorStageNames[key]).join(" and ") + " edits before building.");
  }
  const actions = action === "build" ? [...steps, "build"] : [action];
  patch.skillDirectorDirectionSources = { ...node.data.skillDirectorDirectionSources };
  const data = { ...node.data, ...patch };
  if (action !== "style") {
    const mode = incoming.referenceVideoIn?.length ? filmDirectorReferenceVideoMode(data.skillDirectorReferenceVideoOptions) : "";
    if (data.skillDirectorVisualStyle && incoming.styleIn?.some(entry => !(entry.url ?? entry.source.data.resultUrl))) {
      throw new Error("Finish the connected Mood Board or turn off Visual Style.");
    }
    const limit = filmDirectorCutLimit(data.skillDurationSeconds || data.durationSeconds);
    if (!["camera", "reference"].includes(mode) && Number(data.skillShotCount) > limit) {
      throw new Error(`This duration supports up to ${limit} cuts. Reduce the shot count or increase the duration.`);
    }
    const tags = references.map(item => item.tag.slice(1).toLowerCase()).filter(tag => used.has(tag));
    const duplicate = tags.find((tag, index) => tags.indexOf(tag) !== index);
    if (duplicate) throw new Error(`More than one connected asset matches @${duplicate}. Rename one before building.`);
    checkDirectorCharacters(incoming, directorReferenceContext(data), sourceLabel);
    const defaults = filmDirectorDirectionDefaults(data, incoming);
    if (!data.styleDirection?.trim() && !steps.includes("style") && defaults.style) {
      patch.styleDirection = defaults.style;
      patch.skillDirectorDirectionSources.style = "default";
    }
    if (!data.motionDirection?.trim() && !steps.includes("motion")) {
      patch.motionDirection = patch.motionBrief = data.motionBrief?.trim() || defaults.motion;
      if (!data.motionBrief?.trim()) patch.skillDirectorDirectionSources.motion = "default";
    }
  }
  let result;
  for (const step of actions) {
    checkCurrent?.(patch);
    progress?.({ skillDirectorActiveStep: step });
    const current = { ...data, ...patch, skillDirectorAction: step };
    if (step === "style" && refreshBoardStyle) {
      // Only this request can pass through the lock. Never change the saved lock.
      current.skillDirectorLocks = { ...current.skillDirectorLocks, style: false };
    }
    // Generated coverage is not the user's brief for a different scene or style.
    if (step === "motion" && current.skillDirectorStaleStages.motion && node.data.skillDirectorLockedInputManifestInitialized) {
      current.motionDirection = current.motionBrief = "";
    }
    result = await runSkillDirectorNode({ node: { ...node, data: current }, incoming, sourceLabel, workflowContext });
    checkCurrent?.(patch);
    if (step === "build") {
      patch.skillDirectorStaleStages = Object.fromEntries(held.map(key => [key, true]));
      break;
    }
    if (step === "style") {
      patch.styleDirection = result.styleDirection || result.text;
      patch.skillDirectorDirectionSources = { ...patch.skillDirectorDirectionSources, style: incoming.styleIn?.length ? "board" : "generated" };
    }
    if (step === "motion") {
      patch.motionDirection = patch.motionBrief = result.motionDirection || result.text;
      patch.skillDirectorDirectionSources = { ...patch.skillDirectorDirectionSources, motion: "generated" };
    }
    if (step === "shotList") {
      patch.shotList = result.shotList || result.text;
      patch.shotListNotes = result.shotListNotes;
      patch.lastRunReferenceTags = result.referenceTags;
    }
    patch.skillDirectorReferenceVideoAnalysis = result.referenceVideoAnalysis;
    patch.skillDirectorReferenceVideoAnalysisSource = result.referenceVideoAnalysisSource;
    patch.skillDirectorReferenceVideoBlueprint = result.referenceVideoBlueprint;
    if (["camera", "reference"].includes(result.referenceVideoMode)) {
      patch.skillDurationSeconds = patch.durationSeconds = result.durationSeconds;
      patch.skillShotCount = String(result.resolvedShotCount || result.shotCount || current.skillShotCount);
    }
    patch.skillDirectorStaleStages = { ...patch.skillDirectorStaleStages, [step]: false, [step + "Edited"]: false };
    if (step === "style") delete patch.skillDirectorStaleStages.refreshBoardStyle;
    if (action === "style" && patch.styleDirection !== current.styleDirection) {
      if (!refreshBoardStyle && (current.motionDirection?.trim() || current.motionBrief?.trim())) patch.skillDirectorStaleStages.motion = true;
      patch.skillDirectorStaleStages.shotList = true;
      patch.skillDirectorStaleStages.preserveCoverage = false;
    }
    if (action === "motion" && patch.motionDirection !== current.motionDirection) {
      patch.skillDirectorStaleStages.shotList = true;
      patch.skillDirectorStaleStages.preserveCoverage = false;
    }
    if (step === "shotList") {
      patch.skillDirectorStaleStages.overviewEdited = false;
      patch.skillDirectorStaleStages.preserveCoverage = false;
      patch.skillDirectorShotListSourceSignature = filmDirectorShotListSourceSignature({ ...data, ...patch });
    }
    // Commit successful drafts as we go. An explicit retry starts at the failed step.
    if (action === "build") progress?.({ ...patch, skillDirectorBuilt: false, skillDirectorOutputStale: true });
  }
  return { ...result, planPatch: patch };
}
