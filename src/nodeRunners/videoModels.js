import { workflowContextPayload } from "../workflowContext.js";
import { isKling4Model, kling4DurationOptions, kling4ResolutionOptions, kling4AspectRatioOptions } from "../kling4.js";
import { isHappyWanModel, happyWanDurationOptions, happyWanResolutionOptions, happyWanAspectRatioOptions, validateHappyWanRequest } from "../happyWan.js";
import { normalizeUtilityOutpaintSettings } from "../videoOutpaint.js";
import {
  klingO3ProAspectRatioOptions,
  klingO3ProDurationOptions,
  klingO34kResolutionOptions,
  klingO3ProResolutionOptions,
  seedance25DurationOptions,
  seedance25AspectRatioOptions,
  seedance25ResolutionOptions,
  seedanceVideoAspectRatioOptions,
  seedanceVideoDurationOptions,
  seedanceVideoResolutionOptions
} from "../modelOptions.js";
import { isSeedance25Model, validateSeedance25Task } from "../seedance25.js";
import { filmDirectorGenerateAudio, normalizeFilmDirectorAudioMode } from "../filmDirectorAudio.js";
import { filmDirectorMusicVideoError, filmDirectorUsesMusic } from "../filmDirectorApproaches.js";
import {
  normalizeFilmDirectorVideoModel,
  validateFilmDirectorModelSettings,
  videoModelSupportsFilmDirector
} from "../filmDirectorVideoModels.js";
import {
  isMiniMaxH3Model,
  minimaxH3AspectRatioOptions,
  minimaxH3DurationOptions,
  minimaxH3ResolutionOptions
} from "../minimaxH3.js";
import { normalizeVideoGenerateAudio } from "../videoAudio.js";
import { validateCharacterVoiceReferences } from "../characterVoice.js";

export { videoModelSupportsFilmDirector };

export function filmDirectorVideoDuration(model, durationSeconds, fallback = "") {
  const normalizedModel = String(model || "").toLowerCase();
  const options = isHappyWanModel(model) ? happyWanDurationOptions : isKling4Model(model)
    ? kling4DurationOptions
    : isMiniMaxH3Model(model)
    ? minimaxH3DurationOptions
    : isSeedance25Model(model)
      ? seedance25DurationOptions.filter((option) => option !== "Auto")
    : normalizedModel.includes("kling") && (normalizedModel.includes("o3") || normalizedModel.includes("03"))
      ? klingO3ProDurationOptions
      : normalizedModel.includes("seedance")
        ? seedanceVideoDurationOptions
        : [];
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
  const options = isHappyWanModel(model) ? happyWanResolutionOptions : isKling4Model(model)
    ? kling4ResolutionOptions
    : isMiniMaxH3Model(model)
    ? minimaxH3ResolutionOptions
    : isSeedance25Model(model)
      ? seedance25ResolutionOptions
    : normalizedModel.includes("kling") && (normalizedModel.includes("o3") || normalizedModel.includes("03"))
      ? normalizedModel.includes("4k") ? klingO34kResolutionOptions : klingO3ProResolutionOptions
      : normalizedModel.includes("seedance")
        ? seedanceVideoResolutionOptions
        : [];
  if (!options.length) return fallback;

  const requested = String(resolution || "").trim().toLowerCase();
  const exact = options.find((option) => option.toLowerCase() === requested);
  if (exact) return exact;

  const normalizedFallback = String(fallback || "").trim().toLowerCase();
  return options.find((option) => option.toLowerCase() === normalizedFallback) || options[0];
}

export function filmDirectorVideoAspectRatio(model, aspectRatio, fallback = "") {
  const normalizedModel = String(model || "").toLowerCase();
  const options = isHappyWanModel(model) ? happyWanAspectRatioOptions : isKling4Model(model)
    ? kling4AspectRatioOptions
    : isMiniMaxH3Model(model)
    ? minimaxH3AspectRatioOptions.filter((option) => option !== "Adaptive")
    : isSeedance25Model(model)
      ? seedance25AspectRatioOptions.filter((option) => option !== "Auto")
      : normalizedModel.includes("kling") && (normalizedModel.includes("o3") || normalizedModel.includes("03"))
        ? klingO3ProAspectRatioOptions
        : normalizedModel.includes("seedance")
          ? seedanceVideoAspectRatioOptions
          : [];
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
  if (isKling4Model(model) && referenceAudioUrls.length) throw new Error("Kling 4 does not accept reference audio files. Disconnect Reference Audio before generating.");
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
    if (model === "MiniMax H3" && !referenceImageUrls.length && !characterReferenceUrls.length && !referenceVideoUrls.length && !filmDirector.references?.length) {
      throw new Error("MiniMax H3 with Director music also needs a reference image or video.");
    }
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
    ...(!isKling4Model(model) ? {
      generateAudio,
      klingCfgScale: node.data.klingCfgScale ?? 0.5,
      negativePrompt: node.data.negativePrompt || "",
      seed: node.data.seed || "",
      enableSafetyChecker: node.data.enableSafetyChecker !== false
    } : {}),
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

export function normalizeVideoGenerationResult(data, index) {
  return {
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
