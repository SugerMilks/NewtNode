import {
  filmDirectorShotDescriptionExample,
  filmDirectorShotDetailDirective
} from "./filmDirectorShotDetail.js";
import {
  filmDirectorDurationPromptList,
  normalizeFilmDirectorDuration
} from "./filmDirectorDurations.js";
import {
  filmDirectorAspectRatioPromptList,
  normalizeFilmDirectorAspectRatio
} from "./filmDirectorAspectRatios.js";
import { filmDirectorResolutionOptions, normalizeFilmDirectorResolution } from "./filmDirectorResolutions.js";
import { filmDirectorStyleDirectionDirective } from "./filmDirectorStyle.js";
import { filmDirectorApproachDirective, filmDirectorApproachOptions, normalizeFilmDirectorApproach } from "./filmDirectorApproaches.js";
import { filmDirectorAudioModeOptions, normalizeFilmDirectorAudioMode } from "./filmDirectorAudio.js";
import {
  filmDirectorVideoModelOptions,
  normalizeFilmDirectorVideoModel,
  validateFilmDirectorModelSettings
} from "./filmDirectorVideoModels.js";

export const filmDirectorRevisionHistoryLimit = 25;
const filmDirectorRevisionReferenceKeys = ["activeReferenceTags", "active_reference_tags"];
const filmDirectorRevisionSnapshotKeys = [
  "sceneName",
  "skillDurationSeconds",
  "durationSeconds",
  "skillVideoModel",
  "skillResolution",
  "skillSeedanceDraft",
  "skillAspectRatio",
  "skillDirectorVisualStyle",
  "skillDirectorDisabledInputs",
  "skillDirectorFreedom",
  "skillDirectorContinue",
  "skillDirectorLockedEnding",
  "skillDirectorAudioMode",
  "skillApproach",
  "skillDirectorLockedApproach",
  "skillDirectorLockedMusicSignature",
  "skillDirectorReferenceVideoOptions",
  "skillDirectorReferenceVideoAnalysis",
  "skillDirectorReferenceVideoAnalysisSource",
  "skillDirectorReferenceVideoBlueprint",
  "skillDirectorLockedReferenceVideoSignature",
  "skillShotCount",
  "shotCount",
  "skillReferenceNotes",
  "styleDirection",
  "skillDirectorDirectionSources",
  "motionDirection",
  "motionBrief",
  "sceneOverview",
  "text",
  "shotList",
  "shotListNotes",
  "skillDirectorShotListSourceSignature",
  "skillDirectorLockedStyleInputSignature",
  "skillDirectorLockedAssetInputSignature",
  "skillDirectorLockedInputManifest",
  "skillDirectorLockedInputManifestInitialized",
  "resultText",
  "skillDirectorLocks",
  "skillDirectorStaleStages",
  "skillDirectorCollapsed",
  "skillDirectorBuilt",
  "skillDirectorRebuildAfterStyle",
  "skillDirectorRefreshAfterStyle",
  "skillDirectorRefreshShotListAfterMotion",
  "skillPreviewOpen",
  "lastRunModel",
  "lastRunSkillName",
  "lastRunShotCount",
  "lastRunDurationSeconds",
  "lastRunActualShotCount",
  "lastRunReferenceSetup",
  "lastRunReferenceTags"
];

export function buildFilmDirectorRevisionPrompt({
  revisionNotes = "",
  durationLabel = "15-second",
  durationSeconds = "15",
  videoModel = "",
  resolution = "720p",
  aspectRatio = "16:9",
  audioMode = "production",
  approach = "cinematic",
  currentCutCount = 0,
  sceneName = "",
  referenceSetup = "",
  styleDirection = "",
  cameraDirection = "",
  sceneOverview = "",
  shotListNotes = "",
  shotList = "",
  finalPrompt = "",
  shotLogic = ""
} = {}) {
  const notes = String(revisionNotes || "").trim();
  if (!notes) return "";

  return [
    `Revise this completed Director package for one ${durationLabel} AI video scene.`,
    "The user's revision notes are the authority for this pass. Apply them precisely, including removals, wording changes, shot adjustments, dialogue changes, or continuity corrections.",
    "Apply every requested change in one pass. Update every dependent field needed to keep the package internally consistent, while preserving unaffected material verbatim whenever practical.",
    "Examples: removing or adding a shot must update recommendedShotCount, renumber every CUT, and revise continuity; tighter framing or camera movement must update both cameraDirection and the affected CUT fields; a style note must update only the visual appearance in styleDirection and any directly dependent visual language.",
    "Keep each section inside its job: styleDirection owns the visible cinematic treatment, emotional tone, and performance texture; cameraDirection owns camera behavior and framing strategy; sceneOverview owns story and action; cuts own shot-specific execution. Never copy camera movement, blocking, action choreography, plot summary, or poetic non-literal story language into styleDirection.",
    filmDirectorStyleDirectionDirective(approach),
    `The approach is ${normalizeFilmDirectorApproach(approach)}. Preserve it unless the user explicitly requests a different approach. approach must be one of ${filmDirectorApproachOptions.map((option) => option.value).join(", ")}. If explicitly changed, update dependent style, camera and CUT language to match the new approach, replacing the previous approach's conflicting guidance while preserving story and assets.`,
    `Alternative approach guidance, only when explicitly requested:\n${filmDirectorApproachOptions.filter((option) => option.value !== normalizeFilmDirectorApproach(approach)).map((option) => option.value === "cinematic" ? filmDirectorStyleDirectionDirective() : filmDirectorApproachDirective(option.value)).join("\n")}`,
    "Music Video requires an available connected music file and an audio-reference-capable video model (Seedance 2.0, Seedance 2.5, HappyWan or HappyWan Prime). Montage may optionally use a connected music file with the same supported models. Never claim to hear a track from its name or invent lyrics. When Music Video is explicitly requested or Montage has an active connected track, set audioMode to full; the connected soundtrack supersedes Production Sound and Silent. For other approaches ignore connected music. Otherwise preserve the selected audio policy.",
    "Scene name, video model, duration, resolution, aspect ratio, and audio mode may change only when the user explicitly requests them. If duration changes, rebalance pacing and CUT count for the new duration.",
    `videoModel must be one of ${filmDirectorVideoModelOptions.join(", ")} or an empty string for Connected Model. Preserve the current setting unless explicitly changed. Seedance 2.0 supports 4-15 seconds, Seedance 2.5 supports 4-30, and HappyWan or HappyWan Prime support 2-45.`,
    `durationSeconds must be one of ${filmDirectorDurationPromptList()}. Otherwise preserve the current duration.`,
    "Only HappyWan and HappyWan Prime support the extended 2-45 second duration range. Other models retain the 4-30 second planning range. HappyWan resolutions are 480p, 720p and 1080p only; never request 4K for these models.",
    `resolution must be one of ${filmDirectorResolutionOptions.join(", ")}. Otherwise preserve the current resolution.`,
    `aspectRatio must be one of ${filmDirectorAspectRatioPromptList()}. Otherwise preserve the current aspect ratio.`,
    `audioMode must be one of ${filmDirectorAudioModeOptions.map((option) => option.value).join(", ")}. Otherwise preserve the current audio mode.`,
    "Use production for dialogue or room tone without music, full for an unrestricted native soundtrack, and silent when the user requests no audio at all.",
    "Keep every still-active connected @tag exactly as written. Do not rename or invent tagged assets. When the user removes an asset from the scene, remove that tag from every revised field and from activeReferenceTags.",
    "activeReferenceTags must contain exactly the connected @tags still used by the revised scene. Omit unused or removed assets, even if they remain physically connected. Return an empty array when the revised scene uses no connected assets.",
    currentCutCount
      ? `Preserve the current ${currentCutCount} CUT sections unless the user explicitly asks to add, remove, combine, or restructure shots.`
      : "Preserve the current shot structure unless the user explicitly asks to change it.",
    "Return strict JSON only with this exact shape:",
    `{"changeSummary":"one short sentence","sceneName":"complete revised scene name","videoModel":"Seedance 2.5","durationSeconds":"15","resolution":"720p","aspectRatio":"16:9","audioMode":"production","approach":"${normalizeFilmDirectorApproach(approach)}","activeReferenceTags":["@ExactConnectedTag"],"styleDirection":"concise literal visual treatment only","cameraDirection":"complete revised camera direction","sceneOverview":"complete revised scene overview","recommendedShotCount":3,"continuityLedger":"one compact line","mustHaveActions":"one compact line","cuts":[{"number":1,"shotFrame":"WS","cameraMovement":"Static","shotType":"Over-the-Shoulder","description":"${filmDirectorShotDescriptionExample(currentCutCount, durationSeconds)}"}]}`,
    shotLogic,
    filmDirectorShotDetailDirective(currentCutCount || "Auto", durationSeconds),
    "Do not return a partial patch. Return the complete revised values so NewtNode can replace the finished package safely. Do not use markdown or add keys outside the schema.",
    `USER REVISION NOTES:\n${notes}`,
    sceneName ? `Scene name:\n${sceneName}` : "",
    `Current video model:\n${normalizeFilmDirectorVideoModel(videoModel) || "Connected Model"}`,
    `Current resolution:\n${normalizeFilmDirectorResolution(resolution)}`,
    `Current aspect ratio:\n${normalizeFilmDirectorAspectRatio(aspectRatio)}`,
    `Current audio mode:\n${normalizeFilmDirectorAudioMode(audioMode)}`,
    referenceSetup ? `Locked reference setup:\n${referenceSetup}` : "",
    styleDirection ? `Current Style Direction:\n${styleDirection}` : "",
    cameraDirection ? `Current Camera Direction:\n${cameraDirection}` : "",
    sceneOverview ? `Current Scene Overview:\n${sceneOverview}` : "",
    shotListNotes ? `Current continuity and required-action notes:\n${shotListNotes}` : "",
    shotList ? `Current Shot List:\n${shotList}` : "",
    finalPrompt ? `Current final output:\n${finalPrompt}` : ""
  ]
    .filter(Boolean)
    .join("\n\n");
}

function normalizedFilmDirectorReferenceTag(value = "") {
  const normalized = String(value || "").replace(/^@+/, "").trim().toLowerCase();
  return normalized ? `@${normalized}` : "";
}

function filmDirectorReferenceTagsInText(value = "") {
  return [...String(value || "").matchAll(/@([A-Za-z0-9][A-Za-z0-9_-]*)/g)]
    .map((match) => normalizedFilmDirectorReferenceTag(match[1]))
    .filter(Boolean);
}

export function filmDirectorRevisionActiveReferenceTags(result = {}, availableTags = [], revisedText = "") {
  const available = new Map(
    (Array.isArray(availableTags) ? availableTags : [])
      .map((tag) => [
        normalizedFilmDirectorReferenceTag(tag),
        String(tag || "").startsWith("@") ? String(tag) : `@${tag}`
      ])
      .filter(([key]) => key)
  );
  const manifestKey = filmDirectorRevisionReferenceKeys.find((key) => Object.prototype.hasOwnProperty.call(result || {}, key));
  const manifest = manifestKey
    ? (Array.isArray(result[manifestKey]) ? result[manifestKey] : [])
    : filmDirectorReferenceTagsInText(revisedText);
  const requested = new Set(manifest.map(normalizedFilmDirectorReferenceTag).filter(Boolean));
  return [...available.entries()]
    .filter(([key]) => requested.has(key))
    .map(([, original]) => original);
}

function revisionString(result, key, fallback = "") {
  return Object.prototype.hasOwnProperty.call(result || {}, key)
    ? String(result[key] ?? "").trim()
    : String(fallback || "").trim();
}

export function filmDirectorRevisionStatePatch(current = {}, result = {}) {
  const resolvedShotCount = Number.parseInt(
    String(result.resolvedShotCount || result.actualShotCount || result.shotCount || ""),
    10
  );
  const currentShotCount = String(current.skillShotCount || current.shotCount || "Auto");
  const nextShotCount = Number.isInteger(resolvedShotCount) && resolvedShotCount > 0
    ? String(resolvedShotCount)
    : currentShotCount;
  const currentDuration = current.skillDurationSeconds || current.durationSeconds || "15";
  const nextDuration = normalizeFilmDirectorDuration(result.durationSeconds, currentDuration);
  const nextVideoModel = normalizeFilmDirectorVideoModel(result.videoModel, current.skillVideoModel || "");
  const nextResolution = normalizeFilmDirectorResolution(result.resolution, current.skillResolution || "720p");
  validateFilmDirectorModelSettings({ videoModel: nextVideoModel, durationSeconds: nextDuration, resolution: nextResolution });
  const nextAspectRatio = normalizeFilmDirectorAspectRatio(result.aspectRatio, current.skillAspectRatio || "16:9");
  const nextAudioMode = normalizeFilmDirectorAudioMode(result.audioMode, current.skillDirectorAudioMode || "production");
  const nextApproach = normalizeFilmDirectorApproach(result.approach, normalizeFilmDirectorApproach(current.skillApproach));
  const finalPrompt = revisionString(result, "text", current.resultText);
  const sceneOverview = revisionString(result, "sceneOverview", current.sceneOverview ?? current.text);
  const styleDirection = revisionString(result, "styleDirection", current.styleDirection);
  const cameraDirection = revisionString(result, "motionDirection", current.motionDirection ?? current.motionBrief);
  const sources = { ...current.skillDirectorDirectionSources };
  if (styleDirection !== current.styleDirection) sources.style = "manual";
  if (cameraDirection !== (current.motionDirection ?? current.motionBrief)) sources.motion = "manual";

  return {
    sceneName: revisionString(result, "sceneName", current.sceneName),
    skillDurationSeconds: nextDuration,
    durationSeconds: nextDuration,
    skillVideoModel: nextVideoModel,
    skillResolution: nextResolution,
    skillAspectRatio: nextAspectRatio,
    skillDirectorAudioMode: nextAudioMode,
    skillApproach: nextApproach,
    skillDirectorLockedApproach: nextApproach,
    skillShotCount: nextShotCount,
    shotCount: nextShotCount,
    styleDirection,
    skillDirectorDirectionSources: sources,
    motionDirection: cameraDirection,
    motionBrief: cameraDirection,
    sceneOverview,
    text: sceneOverview,
    shotList: revisionString(result, "shotList", current.shotList),
    shotListNotes: revisionString(result, "shotListNotes", current.shotListNotes),
    resultText: finalPrompt,
    skillDirectorLocks: { ...current.skillDirectorLocks },
    skillDirectorStaleStages: {},
    skillDirectorBuilt: Boolean(finalPrompt),
    skillPreviewOpen: Boolean(finalPrompt)
  };
}

function cloneRevisionValue(value) {
  if (!value || typeof value !== "object") return value;
  return JSON.parse(JSON.stringify(value));
}

export function createFilmDirectorRevisionSnapshot(data = {}) {
  return Object.fromEntries(
    filmDirectorRevisionSnapshotKeys
      .filter((key) => ["skillApproach", "skillDirectorLockedApproach"].includes(key) || Object.prototype.hasOwnProperty.call(data || {}, key))
      .map((key) => [key, ["skillApproach", "skillDirectorLockedApproach"].includes(key) ? normalizeFilmDirectorApproach(data[key]) : cloneRevisionValue(data[key])])
  );
}

export function trimFilmDirectorRevisionHistory(history = [], limit = filmDirectorRevisionHistoryLimit) {
  const entries = Array.isArray(history) ? history.filter(Boolean) : [];
  const safeLimit = Math.max(2, Number.parseInt(String(limit || filmDirectorRevisionHistoryLimit), 10) || filmDirectorRevisionHistoryLimit);
  if (entries.length <= safeLimit) return entries;
  const original = entries.find((entry) => entry?.kind === "original" && entry?.snapshot);
  const remainder = entries.filter((entry) => entry !== original).slice(-(safeLimit - (original ? 1 : 0)));
  return original ? [original, ...remainder] : remainder;
}

export function updateFilmDirectorRevisionVersionSnapshot(history = [], versionId = "", data = {}) {
  const targetId = String(versionId || "");
  if (!targetId) return Array.isArray(history) ? history : [];
  return (Array.isArray(history) ? history : []).map((entry) => (
    String(entry?.id || "") === targetId && entry?.snapshot
      ? { ...entry, snapshot: createFilmDirectorRevisionSnapshot(data) }
      : entry
  ));
}

export function appendFilmDirectorRevisionVersionHistory(history = [], {
  current = {},
  revised = {},
  notes = "",
  summary = "",
  selectedId = "",
  createdAt = new Date().toISOString()
} = {}) {
  let next = updateFilmDirectorRevisionVersionSnapshot(history, selectedId, current);
  const restorableVersions = next.filter((entry) => entry?.snapshot);
  if (!restorableVersions.length) {
    next = [
      ...next,
      {
        id: `${createdAt}-original`,
        kind: "original",
        label: "Original Setup",
        notes: "",
        summary: "Before revisions",
        createdAt,
        snapshot: createFilmDirectorRevisionSnapshot(current)
      }
    ];
  }

  const revisionNumber = next.filter((entry) => entry?.kind === "revision" && entry?.snapshot).length + 1;
  const revisionEntry = {
    id: `${createdAt}-revision-${revisionNumber}`,
    kind: "revision",
    label: `Revision ${revisionNumber}`,
    notes: String(notes || "").trim(),
    summary: String(summary || "").trim() || "Revision applied",
    createdAt,
    snapshot: createFilmDirectorRevisionSnapshot(revised)
  };
  return {
    history: trimFilmDirectorRevisionHistory([...next, revisionEntry]),
    selectedId: revisionEntry.id
  };
}

export function appendFilmDirectorRevisionHistory(history = [], entry = {}, limit = 8) {
  const nextEntry = {
    notes: String(entry.notes || "").trim(),
    summary: String(entry.summary || "").trim(),
    createdAt: String(entry.createdAt || new Date().toISOString())
  };
  if (!nextEntry.notes) return Array.isArray(history) ? history.slice(-limit) : [];
  return [...(Array.isArray(history) ? history : []), nextEntry].slice(-Math.max(1, limit));
}
