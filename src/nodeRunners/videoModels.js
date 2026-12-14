import { videoRecipe } from "../generationRecipes.js";
import { workflowContextPayload } from "../workflowContext.js";
import { isHappyWanModel, happyWanDurationOptions, happyWanResolutionOptions, happyWanAspectRatioOptions, validateHappyWanRequest } from "../happyWan.js";
import { normalizeUtilityOutpaintSettings } from "../videoOutpaint.js";
import {
  seedance25DurationOptions,
  seedance25AspectRatioOptions,
  seedance25ResolutionOptions,
  seedanceVideoAspectRatioOptions,
  seedanceVideoDurationOptions,
  seedanceVideoResolutionOptions
} from "../modelOptions.js";
import { seedanceImageReferenceLimit, seedance25ImageReferenceLimit } from "../seedanceDirectorReferences.js";
import { isSeedance25Model, validateSeedance25Task } from "../seedance25.js";
import { filmDirectorGenerateAudio, normalizeFilmDirectorAudioMode } from "../filmDirectorAudio.js";
import { filmDirectorMusicVideoError, filmDirectorSceneRules, filmDirectorUsesMusic, filmDirectorVisualStyleTreatment } from "../filmDirectorApproaches.js";
import { filmDirectorExtendInstructionForApproach } from "../filmDirectorScenes.js";
import {
  normalizeFilmDirectorVideoModel,
  validateFilmDirectorModelSettings,
  videoModelSupportsFilmDirector
} from "../filmDirectorVideoModels.js";
import { normalizeVideoGenerateAudio } from "../videoAudio.js";
import { validateCharacterVoiceReferences } from "../characterVoice.js";

export { videoModelSupportsFilmDirector };

export function filmDirectorVideoDuration(model, durationSeconds, fallback = "") {
  const normalizedModel = String(model || "").toLowerCase();
  const options = isHappyWanModel(model) ? happyWanDurationOptions
    : isSeedance25Model(model) ? seedance25DurationOptions.filter((option) => option !== "Auto")
    : normalizedModel.includes("seedance") ? seedanceVideoDurationOptions : [];
  if (!options.length) return fallback;

  const requestedSeconds = Number.parseInt(String(durationSeconds || "").match(/\d+/)?.[0] || "", 10);
  if (!Number.isFinite(requestedSeconds)) return options.includes(fallback) ? fallback : options[0];

  const requestedLabel = `${requestedSeconds} seconds`;
  if (options.includes(requestedLabel)) return requestedLabel;

  return options.reduce((closest, option) => {
    const optionSeconds = Number.parseInt(option, 10);
    const closestSeconds = Number.parseInt(closest, 10);
    const optionDistance = Math.abs(optionSeconds - requestedSeconds);
    const closestDistance = Math.abs(closestSeconds - requestedSeconds);
    return optionDistance < closestDistance || (optionDistance === closestDistance && optionSeconds < closestSeconds)
      ? option
      : closest;
  }, options[0]);
}

export function filmDirectorVideoResolution(model, resolution, fallback = "") {
  const normalizedModel = String(model || "").toLowerCase();
  const options = isHappyWanModel(model) ? happyWanResolutionOptions
    : isSeedance25Model(model) ? seedance25ResolutionOptions
    : normalizedModel.includes("seedance") ? seedanceVideoResolutionOptions : [];
  if (!options.length) return fallback;

  const requested = String(resolution || "").trim().toLowerCase();
  const exact = options.find((option) => option.toLowerCase() === requested);
  if (exact) return exact;

  const normalizedFallback = String(fallback || "").trim().toLowerCase();
  return options.find((option) => option.toLowerCase() === normalizedFallback) || options[0];
}

export function filmDirectorVideoAspectRatio(model, aspectRatio, fallback = "") {
  const normalizedModel = String(model || "").toLowerCase();
  const options = isHappyWanModel(model) ? happyWanAspectRatioOptions
    : isSeedance25Model(model) ? seedance25AspectRatioOptions.filter((option) => option !== "Auto")
    : normalizedModel.includes("seedance") ? seedanceVideoAspectRatioOptions : [];
  if (!options.length) return fallback;

  const ratioFor = (value) => String(value || "").match(/\d+(?:\.\d+)?:\d+(?:\.\d+)?/)?.[0] || "";
  const requested = ratioFor(aspectRatio);
  const exact = options.find((option) => ratioFor(option) === requested);
  if (exact) return exact;

  const normalizedFallback = ratioFor(fallback);
  return options.find((option) => ratioFor(option) === normalizedFallback) || options[0];
}

export function filmDirectorVideoGenerateAudio(audioMode, fallback = true) {
  if (!String(audioMode || "").trim()) return fallback !== false;
  return filmDirectorGenerateAudio(normalizeFilmDirectorAudioMode(audioMode));
}

// Match only lists of colors, and only change those assigned to the scene.
// A single light cue, an outfit, an object or an action is not a palette.
const colorTone = /(?:(?:deep|bright|pale|cool|warm|rich|soft|muted|saturated|vivid|electric|neon|pastel|dark|light|twilight)[ -])?(?:red|blue|green|yellow|orange|gold|pink|coral|magenta|violet|purple|cyan|teal|turquoise|mint|indigo|amber|white|black|gr[ae]y|brown)s?/i;
const colorList = new RegExp("\\b" + colorTone.source + "(?:(?:,\\s*(?:and )?|/| and | (?:balanced )?against )" + colorTone.source + ")+\\b", "gi");

function guidePalette(colors, index, text) {
  const before = text.slice(0, index);
  const after = text.slice(index + colors.length);
  if (/^\s+(?:surroundings|lighting|palette|color scheme)\b/i.test(after)) return "guide-matched";
  if (/\b(?:surround (?:@[\w-]+|the subject) with|(?:background|scene) palette:)\s*$/i.test(before) &&
      /^\s*(?:[,;.]|$)/.test(after)) return "the guide's colors";
  return colors;
}

// Older plans repeated a rendering preset in camera, continuity and shot
// directions. Replace only explicit medium cues, never dialogue or story text.
function visualStyleCoverage(section, guide) {
  if (!/^(?:Camera Direction:|Scene Continuity:|Shot List:|CUT\s+\d+\b)/i.test(section)) return section;
  const medium = /\b(in|using|rendered as|rendered in|\d+:\d+)\s+(?:(?:polished|stylized|realistic|cinematic|digital|flat|photorealistic|high-end|hand-drawn|[23]D)\s+)*(?:CGI|[23]D animation|cel animation|live[- ]action(?: realism)?|stop[- ]motion animation|photorealism)(?=\s*[,;:.]|$)/gim;
  return section.split(/("[^"]*"|“[^”]*”|‘[^’]*’|(?<!\w)'[^'\n]*'(?!\w))/).map((part, i) => {
    if (i % 2) return part;
    return part.replace(colorList, guidePalette)
      .replace(medium, (_, prefix) => prefix + (prefix.includes(":") ? " in" : "") + " the style of " + guide);
  }).join("");
}

// Keep boards separate from scene assets until the actual video request. Both
// providers resolve these aliases after ordering and deduplicating their media.
function addDirectorVisualStyle({ director, model, prompt, images, labels, characters, otherLabels, hasFrames }) {
  if (hasFrames) throw new Error("Visual Style requires reference-to-video. Move Start/End frames to Reference Images or turn off Visual Style in Director.");
  const boards = [...new Set(director.styleReferences.map(item => item.url))];
  const references = director.references || [];
  const content = new Set([...images, ...characters, ...references.map(item => item.url)].filter(Boolean));
  if (boards.some(url => !url || content.has(url))) {
    throw new Error("Connect a completed Mood Board distinct from your scene images, or turn off Visual Style.");
  }
  const limit = isHappyWanModel(model) ? 50 : isSeedance25Model(model) ? seedance25ImageReferenceLimit : seedanceImageReferenceLimit;
  if (content.size + boards.length > limit) throw new Error(`Visual Style needs room among the ${limit} image references for ${model}. Remove an image or turn off Visual Style. No references were dropped.`);
  const used = new Set([...labels, ...otherLabels, ...references.map(item => item.tag), ...(String(prompt || "").match(/@[\w-]+/g) || [])]
    .map(label => String(label).replace(/[^A-Za-z0-9_-]/g, "").toLowerCase()));
  let index = 0;
  const names = boards.map(() => {
    do { index += 1; } while (used.has("styleguide" + index));
    return "StyleGuide" + index;
  });
  const guide = names.map(name => "@" + name).join(", ");
  const targets = type => [...new Set(references.filter(item => item.type === type && item.tag)
    .map(item => "@" + item.tag.replace(/^@/, "")))].join(", ");
  const cast = targets("character");
  const sets = targets("location");
  const props = targets("prop");
  const extending = director.referenceVideoMode === "extend" && director.referenceVideo;
  const direction = [
    `Visual Style: use ${guide} as the sole rendering reference from frame one. Restyle every character, face, costume, prop, location and background. Match its contours, detail, shading, materials, lighting and palette across camera moves and cuts.`,
    `Rebuild ${cast || "every character"} in the style of ${guide}, including faces, eyes, hair and clothing. Keep recognizable features and wardrobe, not the sheet's rendering. For a flat 2D guide, redraw even photographic faces as graphic shapes with simplified shadows.`,
    `Restyle ${props || "all props"} and ${sets || "all environments"} in that same technique, including backgrounds, reflections and contact shadows. Preserve designs and geography. No pasted originals or filter-only treatment.`,
    "The guide overrides competing looks. Read Camera, Continuity and cuts for staging, movement and timing only, never for rendering or grading.",
    filmDirectorVisualStyleTreatment(director.approach),
    extending
      ? "Continue from the source video's exact ending pose, positions, action and camera motion without replay. Render the continuation in the guide's style from its first frame."
      : "",
    "Preserve recognizable identities, scripted action, blocking and camera. Never copy the guide's subjects, composition, panels, borders or text. Never show a board or character sheet as a frame. No unrequested text or subtitles."
  ].filter(Boolean).join(" ");
  // Lead with the board before asset declarations. Leave appended user and
  // voice instructions, the saved plan and provider media indices unchanged.
  const source = String(prompt || "");
  const plan = director.finalPrompt && source.startsWith(director.finalPrompt) ? director.finalPrompt : source;
  const rules = filmDirectorSceneRules(director.approach);
  const extend = extending && filmDirectorExtendInstructionForApproach(director.approach);
  const sections = plan.split(/\r?\n\r?\n/).filter(section => section !== rules && section !== extend)
    .map(section => visualStyleCoverage(section, guide));
  return {
    prompt: [direction, ...sections].join("\n\n") + source.slice(plan.length),
    referenceImageUrls: [...images, ...boards],
    referenceImageLabels: [...images.map((_, i) => labels[i] || ""), ...names]
  };
}

export function buildVideoGenerationRequest({
  node,
  prompt,
  workflowContext,
  projectId,
  projectName,
  startFrameUrls = [],
  endFrameUrls = [],
  referenceImageUrls = [],
  referenceImageLabels = [],
  characterReferenceUrls = [],
  characterReferenceLabels = [],
  referenceVideoUrls = [],
  referenceVideoLabels = [],
  referenceAudioUrls = [],
  referenceAudioLabels = [],
  characterVoiceReferences = [],
  filmDirector = null
}) {
  const activeFilmDirector = videoModelSupportsFilmDirector(node.data.model) ? filmDirector : null;
  const model = activeFilmDirector
    ? normalizeFilmDirectorVideoModel(activeFilmDirector.videoModel, node.data.model)
    : node.data.model;
  if (activeFilmDirector) validateFilmDirectorModelSettings({ videoModel: model,
    durationSeconds: activeFilmDirector.durationSeconds ?? "15", resolution: activeFilmDirector.resolution ?? node.data.resolution ?? "720p" });
  const seedanceTask = isSeedance25Model(node.data.model) ? node.data.seedanceTask || "reference" : "reference";
  if (!model) throw new Error("Select an available video model before generating.");
  const editing = validateSeedance25Task({ model, seedanceTask, videos: referenceVideoUrls,
    startFrames: startFrameUrls, endFrames: endFrameUrls, filmDirector: activeFilmDirector });
  const usesMusic = filmDirectorUsesMusic(activeFilmDirector?.approach, [activeFilmDirector?.musicReference]);
  if (usesMusic) {
    const music = filmDirector?.musicReference;
    const musicError = filmDirectorMusicVideoError({ approach: activeFilmDirector.approach, audioInputs: [music], videoModel: model });
    if (musicError) throw new Error(musicError);
    if (startFrameUrls.length || endFrameUrls.length) throw new Error("Director music uses reference-to-video. Move the start/end image to Reference Images so the music track is not ignored.");
    referenceAudioUrls = [music.url];
    referenceAudioLabels = [music.label || "Music"];
  }
  if (activeFilmDirector?.styleReferences?.length) {
    ({ prompt, referenceImageUrls, referenceImageLabels } = addDirectorVisualStyle({
      director: activeFilmDirector, model, prompt, images: referenceImageUrls, labels: referenceImageLabels,
      characters: characterReferenceUrls, otherLabels: [...characterReferenceLabels, ...referenceAudioLabels, ...referenceVideoLabels],
      hasFrames: startFrameUrls.length || endFrameUrls.length
    }));
  }
  const generateAudio = usesMusic ? true : activeFilmDirector
    ? filmDirectorVideoGenerateAudio(activeFilmDirector.audioMode, normalizeVideoGenerateAudio(node.data.generateAudio))
    : normalizeVideoGenerateAudio(node.data.generateAudio);
  const validatedAudioUrls = isHappyWanModel(model) ? [...new Set(referenceAudioUrls)] : referenceAudioUrls;
  validateCharacterVoiceReferences({ inputs: characterVoiceReferences, model, audioUrls: validatedAudioUrls, generateAudio,
    startFrames: startFrameUrls, endFrames: endFrameUrls, usesMusic });
  if (isHappyWanModel(model)) validateHappyWanRequest({ model, prompt, generateAudio,
    duration: activeFilmDirector ? filmDirectorVideoDuration(model, activeFilmDirector.durationSeconds, node.data.duration) : node.data.duration,
    resolution: activeFilmDirector ? filmDirectorVideoResolution(model, activeFilmDirector.resolution, node.data.resolution) : node.data.resolution,
    aspectRatio: activeFilmDirector ? filmDirectorVideoAspectRatio(model, activeFilmDirector.aspectRatio, node.data.aspectRatio) : node.data.aspectRatio,
    startFrames: startFrameUrls, endFrames: endFrameUrls, images: [...new Set([...referenceImageUrls, ...characterReferenceUrls])], videos: [...new Set(referenceVideoUrls)], audio: validatedAudioUrls });
  return {
    prompt,
    model,
    ...(isSeedance25Model(model) ? { seedanceTask, seedanceDraft: (activeFilmDirector ? activeFilmDirector.seedanceDraft : node.data.seedanceDraft) === true } : {}),
    duration: editing ? "Auto" : activeFilmDirector
      ? filmDirectorVideoDuration(model, activeFilmDirector.durationSeconds, node.data.duration)
      : node.data.duration,
    resolution: isSeedance25Model(model) && (activeFilmDirector ? activeFilmDirector.seedanceDraft : node.data.seedanceDraft) === true ? "480p" : activeFilmDirector
      ? filmDirectorVideoResolution(model, activeFilmDirector.resolution, node.data.resolution)
      : node.data.resolution,
    aspectRatio: editing ? "Auto" : activeFilmDirector
      ? filmDirectorVideoAspectRatio(model, activeFilmDirector.aspectRatio, node.data.aspectRatio)
      : node.data.aspectRatio,
    generateAudio,
    seed: node.data.seed || "",
    startFrameUrls,
    endFrameUrls,
    referenceImageUrls,
    referenceImageLabels,
    characterReferenceUrls,
    characterReferenceLabels,
    referenceVideoUrls,
    referenceVideoLabels,
    referenceAudioUrls,
    referenceAudioLabels,
    filmDirector: activeFilmDirector,
    wanFunControl: {
      preprocessVideo: node.data.preprocessVideo !== false,
      preprocessType: node.data.preprocessType || "depth",
      matchInputNumFrames: node.data.matchInputNumFrames !== false,
      numFrames: node.data.numFrames || 81,
      matchInputFps: node.data.matchInputFps !== false,
      fps: node.data.fps || 16,
      numInferenceSteps: node.data.numInferenceSteps || 27,
      guidanceScale: node.data.guidanceScale || 6,
      shift: node.data.shift || 5,
      seed: node.data.seed || ""
    },
    ...workflowContextPayload(workflowContext, projectId, projectName),
    nodeId: node.id,
    nodeTitle: node.data.title
  };
}

export function normalizeVideoGenerationResult(data, index, request) {
  return {
    ...(request ? { generationRecipe: videoRecipe(request, data) } : {}),
    url: data.video.localUrl,
    type: "video",
    label: data.seedanceDraft ? `Draft ${index + 1} (480p)` : data.seedanceDraftSource ? `Finished (${data.seedanceDraftResolution === "4k" ? "4K" : "1080p"})` : `Video ${index + 1}`,
    seed: data.seed,
    cost: data.cost,
    ...(data.seedanceDraft ? { seedanceDraft: data.seedanceDraft } : {}),
    ...(data.seedanceDraftSource ? { seedanceDraftSource: data.seedanceDraftSource, seedanceDraftResolution: data.seedanceDraftResolution || "1080p" } : {}),
    ...(data.warning ? { warning: data.warning } : {})
  };
}

export function buildUtilityVideoRequest({
  node,
  prompt,
  model,
  workflowContext,
  projectId,
  projectName,
  referenceImageUrls = [],
  referenceVideoUrls = [],
  maskVideoUrls = [],
  canvasVideoUrls = [],
  colorIdMatte,
  compositeVideo,
  voidNumFrames
}) {
  if (model === "Video Outpaint" && canvasVideoUrls.length > 1) throw new Error("Connect only one Canvas video for outpainting. No inputs have been discarded.");
  return {
    prompt,
    model,
    referenceImageUrls,
    referenceVideoUrls,
    maskVideoUrls,
    ...(model === "Video Outpaint" ? { videoOutpaint: normalizeUtilityOutpaintSettings(node.data.videoOutpaint), canvasVideoUrl: canvasVideoUrls[0] || "" } : {}),
    extractFrame: {
      frameTime: node.data.extractFrameTime ?? 0,
      format: node.data.extractFrameFormat || "png"
    },
    wanFunControl: {
      preprocessVideo: node.data.preprocessVideo !== false,
      preprocessType: node.data.preprocessType || "depth",
      matchInputNumFrames: node.data.matchInputNumFrames !== false,
      numFrames: node.data.numFrames || 81,
      matchInputFps: node.data.matchInputFps !== false,
      fps: node.data.fps || 16,
      numInferenceSteps: node.data.numInferenceSteps || 27,
      guidanceScale: node.data.guidanceScale || 6,
      shift: node.data.shift || 5,
      seed: node.data.seed || ""
    },
    sam3Video: {
      detectionThreshold: node.data.sam3VideoDetectionThreshold ?? 0.5
    },
    colorIdMatte,
    compositeVideo,
    wanVaceMaskToVideo: {
      negativePrompt: node.data.wanVaceNegativePrompt || "",
      matchInputNumFrames: node.data.wanVaceMatchInputNumFrames !== false,
      numFrames: node.data.wanVaceNumFrames || 81,
      matchInputFps: node.data.wanVaceMatchInputFps !== false,
      fps: node.data.wanVaceFps || 16,
      resolution: node.data.wanVaceResolution || "720p",
      aspectRatio: node.data.wanVaceAspectRatio || "auto",
      numInferenceSteps: node.data.wanVaceNumInferenceSteps || 30,
      guidanceScale: node.data.wanVaceGuidanceScale || 5,
      sampler: node.data.wanVaceSampler || "unipc",
      shift: node.data.wanVaceShift || 5,
      enableSafetyChecker: node.data.wanVaceEnableSafetyChecker !== false,
      enablePromptExpansion: Boolean(node.data.wanVaceEnablePromptExpansion),
      preprocess: Boolean(node.data.wanVacePreprocess),
      acceleration: node.data.wanVaceAcceleration || "regular",
      videoQuality: node.data.wanVaceVideoQuality || "high",
      videoWriteMode: node.data.wanVaceVideoWriteMode || "balanced",
      numInterpolatedFrames: node.data.wanVaceNumInterpolatedFrames || 0
    },
    wanVaceInpainting: {
      ...(model === "Video Outpaint" ? { seed: node.data.seed ?? "" } : {}),
      negativePrompt: node.data.wanVaceNegativePrompt || "",
      matchInputNumFrames: node.data.wanVaceMatchInputNumFrames !== false,
      numFrames: node.data.wanVaceNumFrames || 81,
      matchInputFps: node.data.wanVaceMatchInputFps !== false,
      fps: node.data.wanVaceFps || 16,
      resolution: node.data.wanVaceResolution || "720p",
      aspectRatio: node.data.wanVaceAspectRatio || "auto",
      numInferenceSteps: node.data.wanVaceNumInferenceSteps || 30,
      guidanceScale: node.data.wanVaceGuidanceScale || 5,
      sampler: node.data.wanVaceSampler || "unipc",
      shift: node.data.wanVaceShift || 5,
      enableSafetyChecker: node.data.wanVaceEnableSafetyChecker !== false,
      enablePromptExpansion: Boolean(node.data.wanVaceEnablePromptExpansion),
      preprocess: Boolean(node.data.wanVacePreprocess),
      acceleration: node.data.wanVaceAcceleration || "regular",
      videoQuality: node.data.wanVaceVideoQuality || "high",
      videoWriteMode: node.data.wanVaceVideoWriteMode || "balanced",
      numInterpolatedFrames: node.data.wanVaceNumInterpolatedFrames || 0
    },
    voidVideoInpainting: {
      maskPrompt: node.data.voidMaskPrompt || "",
      enablePass2Refinement: Boolean(node.data.voidPass2Refinement),
      negativePrompt: node.data.voidNegativePrompt || "",
      numInferenceSteps: node.data.voidNumInferenceSteps || 30,
      guidanceScale: node.data.voidGuidanceScale || 1,
      strength: node.data.voidStrength || 1,
      numFrames: voidNumFrames,
      enableSafetyChecker: node.data.voidEnableSafetyChecker !== false,
      seed: node.data.voidSeed || ""
    },
    rifeVideo: {
      numFrames: node.data.rifeNumFrames || 1,
      useSceneDetection: node.data.rifeUseSceneDetection !== false,
      useCalculatedFps: node.data.rifeUseCalculatedFps !== false,
      fps: node.data.rifeFps || 24,
      loop: Boolean(node.data.rifeLoop)
    },
    bytedanceVideoUpscaler: {
      targetResolution: node.data.bytedanceUpscalerTargetResolution || "1080p",
      targetFps: node.data.bytedanceUpscalerTargetFps || "30fps",
      enhancementPreset: node.data.bytedanceUpscalerPreset || "general",
      enhancementTier: node.data.bytedanceUpscalerTier || "standard",
      fidelity: node.data.bytedanceUpscalerFidelity || "high",
      scaleRatio: node.data.bytedanceUpscalerScaleRatio || ""
    },
    topazVideoUpscaler: {
      model: node.data.topazUpscalerModel || "Proteus",
      upscaleFactor: node.data.topazUpscalerFactor || 2,
      targetFps: node.data.topazUpscalerTargetFps === "source" ? "" : node.data.topazUpscalerTargetFps || "",
      billingResolutionTier: node.data.topazUpscalerBillingTier || "auto",
      h264Output: Boolean(node.data.topazUpscalerH264Output),
      compression: node.data.topazUpscalerCompression ?? "",
      noise: node.data.topazUpscalerNoise ?? "",
      halo: node.data.topazUpscalerHalo ?? "",
      grain: node.data.topazUpscalerGrain ?? "",
      recoverDetail: node.data.topazUpscalerRecoverDetail ?? ""
    },
    birefnet: {
      model: node.data.birefnetModel || "General Use (Light)",
      operatingResolution: node.data.birefnetOperatingResolution || "1024x1024",
      outputMask: Boolean(node.data.birefnetOutputMask),
      refineForeground: node.data.birefnetRefineForeground !== false,
      outputFormat: node.data.birefnetOutputFormat || "png",
      maskOnly: Boolean(node.data.birefnetMaskOnly),
      videoOutputType: node.data.birefnetVideoOutputType || "X264 (.mp4)",
      videoQuality: node.data.birefnetVideoQuality || "high",
      videoWriteMode: node.data.birefnetVideoWriteMode || "balanced"
    },
    ...workflowContextPayload(workflowContext, projectId, projectName),
    nodeId: node.id,
    nodeTitle: node.data.title
  };
}

export function normalizeUtilityVideoGenerationResult(data, index) {
  if (data.image?.localUrl) {
    return {
      url: data.image.localUrl,
      type: "image",
      label: data.image.label || data.modelName || `Frame ${index + 1}`,
      text: data.text || "",
      cost: data.cost
    };
  }

  if (Array.isArray(data.videos) && data.videos.length) {
    return data.videos
      .filter((video) => video?.localUrl)
      .map((video, itemIndex) => ({
        url: video.localUrl,
        type: "video",
        label: video.label || `${data.modelName || "Video"} ${itemIndex + 1}`,
        seed: data.seed,
        cost: itemIndex === 0 ? data.cost : null
      }));
  }

  return {
    url: data.video.localUrl,
    type: "video",
    label: data.modelName || `Video ${index + 1}`,
    seed: data.seed,
    cost: data.cost,
    ...(data.videoOutpaint ? { videoOutpaint: data.videoOutpaint } : {}),
    ...(data.warning ? { warning: data.warning } : {})
  };
}
