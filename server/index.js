import "dotenv/config";
import { projectGraphForStorage } from "../src/projectCanvases.js";
import { createVideoOutpaintService } from "./video-outpaint.js";
import { createVideoOutpaintRunner, registerVideoOutpaintRoutes } from "./routes/videoOutpaint.js";
import { registerVideoPreviewRoute } from "./routes/videoPreview.js";
import { finishSeedanceOutpaint } from "./seedance-outpaint.js";
import { wanOutpaintPrompt, wanOutpaintNegativePrompt } from "../src/wanOutpaintPrompt.js";

import cors from "cors";
import express from "express";
import multer from "multer";
import sharp from "sharp";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appendFile, copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { createWriteStream, existsSync, statSync } from "node:fs";
import { File } from "node:buffer";
import { createHash, randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { execFile as execFileCallback } from "node:child_process";
import { createRequire } from "node:module";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { deflateSync, inflateSync } from "node:zlib";
import { fal, createFalClient } from "@fal-ai/client";
import ffmpegStaticPath from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";
import { directoryStats, fileMetadata, readJsonFile, writeJsonAtomic } from "./json-store.js";
import { isDialogCancellation } from "./dialog-errors.js";
import { findRemoteHistoryAssetUrl } from "./local-asset-recovery.js";
import { registerComposerPoseRoutes } from "./routes/composerPoses.js";
import { registerAudioModelRoutes } from "./routes/audioModel.js";
import { registerExploreRoutes } from "./routes/explore.js";
import { createCameraCoverageService, registerCameraCoverageRoutes } from "./camera-coverage.js";
import { createSingleSubmissionFalClient } from "./fal-single-submission.js";
import { createKling4Generator } from "./kling4.js";
import { createHappyWanGenerator } from "./happy-wan.js";
import { happyWanModels, isHappyWanModel, happyWanEndpoint } from "../src/happyWan.js";
import { isKling4Model, kling4ModelName, kling4FalEndpoints } from "../src/kling4.js";
import { createStoryboardFalClient } from "./storyboard-fal.js";
import { registerStoryboardRoutes } from "./routes/storyboard.js";
import { registerStoryboardScriptRoutes } from "./routes/storyboardScripts.js";
import { scriptFileByteLimit } from "../src/storyboardScriptImport.js";
import { registerEditorRoutes } from "./routes/editor.js";
import { registerOutputRoutes } from "./routes/output.js";
import { createOutputAssetResolver } from "./output-export.js";
import { createLayersService } from "./image-layers.js";
import { createObjectSelectionService, registerObjectSelectionRoutes } from "./object-selection.js";
import { createObjectMoveService, registerObjectMoveRoutes } from "./object-move.js";
import { createImageThumbnailCache, writeImageThumbnail } from "./image-thumbnails.js";
import { createLayersPsdService } from "./image-layers-psd.js";
import { registerLayersRoutes } from "./routes/imageLayers.js";
import { registerLocalFontRoutes } from "./routes/localFonts.js";
import { registerImageEditRoutes } from "./routes/imageEdit.js";
import { createIdeogramVectorService } from "./ideogram-vector.js";
import { registerIdeogramVectorRoutes, secureVectorAssetResponse } from "./routes/ideogramVector.js";
import { createVectorLayerService, registerVectorLayerRoutes } from "./vector-layer-service.js";
import { registerVectorLookRoutes } from "./vector-design-looks.js";
import { registerLooksRoutes } from "./routes/looks.js";
import { createLookAnalyzer } from "./looks-analysis.js";
import { createVectorLayerNamer } from "./vector-layer-names.js";
import { ideogramVectorCost, ideogramVectorRates, vectorGenerationCost } from "../src/ideogramVector.js";
import { generateFalImageEdit, createIdeogramImageEditClient } from "./image-edit.js";
import { ideogramImageEditModel } from "../src/ideogramImageEdit.js";
import { migrateNanoBananaModel, migrateNanoBananaPreferences, isNanoBanana3Model, nanoBanana3ModelName, nanoBanana3FalTextEndpoint, nanoBanana3FalEditEndpoint, nanoBanana3AspectRatios, nanoBanana3Ratios, validateNanoBanana3Request, nanoBanana3Cost } from "../src/nanoBanana3.js";
import { createNanoBanana3Generator } from "./nano-banana-3.js";
import { generateKreaNanoBanana3Edit } from "./nano-banana-3-krea.js";
import { createNanoBanana3LayersClient } from "./nano-banana-3-layers.js";
import { normalizeOpenAiEditMask, openAiImage26Mask, finishOpenAiMaskedEdit } from "./openai-edit-mask.js";
import { normalizeCharacterWardrobeRequest } from "./character-wardrobe.js";
import { elevenLabsRates } from "./elevenlabs.js";
import { createAtlasClient } from "./atlas.js";
import { createAtlasMedia } from "./atlas-media.js";
import { validateAtlasVideoAssets } from "./atlas-validation.js";
import { supportsAtlasImageModel } from "../src/atlasImages.js";
import { supportsAtlasVideoModel } from "../src/atlasVideos.js";
import { registerCoreRoutes } from "./routes/core.js";
import { PricingRefresh } from "./pricing-refresh.js";
import { ProviderPricing } from "./provider-pricing.js";
import { registerPricingRoutes } from "./routes/pricing.js";
import { configurePricingReader, currentOpenAiRates } from "../src/pricingCatalog.js";
import { normalizeNodePreferences } from "../src/nodePreferences.js";
import { registerMyNewtRoutes } from "./routes/myNewt.js";
import { registerMyNewtRemoteRoutes } from "./my-newt-remote.js";
import { registerMyNewtVoiceRoutes } from "./routes/myNewtVoice.js";
import { createMyNewtVoiceTranscriber } from "./my-newt-voice.js";
import { MY_NEWT_VOICE_MODEL, myNewtVoiceCost } from "../src/myNewt/voiceConfig.js";
import { registerNewtPresetRoutes } from "./routes/newtPresets.js";
import { registerNewtSkillRoutes } from "./routes/newtSkills.js";
import { registerNewtLearningRoutes } from "./routes/newtLearning.js";
import { createNewtLearningSummarizer } from "./newt-learning-summary.js";
import { createMyNewtMediaInspector } from "./my-newt-media.js";
import { relayLocalVideo } from "./local-video-request.js";
import { isVideoGenerationRoute } from "../src/videoJobPolicy.js";
import { myNewtTokenCost, myNewtModelRates } from "../src/myNewt/intelligence.js";
import { creativeOpenAiModel, creativeFalModel, openAiLlmBody, falLlmInput, creativeFinalOutputText, validateCreativeResponse, directorReasoningSkill, storyboardReasoningSkill } from "./creative-llm.js";
import { llmResponseEndpoints, llmResponseModel, llmUsageCost, requestLlmResponse } from "./llm-responses.js";
import { currentAtlasLlmRates } from "../src/atlasLlmPricing.js";
import { createCreativeAnalysisCache, creativeAnalysisKey } from "./creative-analysis-cache.js";
import { createStoryboardQc } from "./storyboard-qc.js";
import { storyboardPlanIssues, storyboardQcUnavailable } from "../src/storyboardPlanValidation.js";
import { assertStoryboardCharacterTags, storyboardCastPlanningRules, storyboardCastPlanIssues, storyboardQcCharacterInputs } from "../src/storyboardCast.js";
import { storyboardPromptPolicy } from "../src/storyboardPromptPolicy.js";
import { storyboardContinuityRules } from "../src/storyboardContinuity.js";
import {
  apiKeyProviderIds,
  apiKeyProviderPreferences,
  migrateVsApiCredentials,
  normalizeApiKeyVersions
} from "../src/apiKeyVersions.js";
import { estimateOpenAiImage2Cost as estimateOpenAiImage2OutputCost, normalizeOpenAiImage2Quality, openAiImage2Costs, openAiImage2HighCosts, openAiImage2Quality } from "../src/openAiImage2.js";
import { migrateOpenAiImageModel, migrateOpenAiImagePreferences, openAiImage26Models, openAiImage26Variant, isOpenAiImage26Model, normalizeOpenAiImage26Quality, buildOpenAiImage26FalRequest, validateOpenAiImage26KreaRequest, openAiImage26KreaSelection, openAiImage26Cost } from "../src/openAiImage26.js";
import { nanoBananaProFalThinkingMode, nanoBananaProThinkingConfig } from "../src/nanoBananaPro.js";
import { seedream55ModelName, isSeedream55Model, seedream55FalEndpoint, seedream55Ratios, validateSeedream55Request, seedream55Cost, migrateSeedreamModel, migrateSeedreamPreferences } from "../src/seedream55.js";
import { createSeedream55Generator } from "./seedream5-5.js";
import { isRetiredNanoBanana2Model } from "../src/retiredImageModels.js";
import { filmDirectorAdjacentCoverageIssue } from "../src/filmDirectorCoverage.js";
import { normalizeFilmDirectorAspectRatio } from "../src/filmDirectorAspectRatios.js";
import { normalizeFilmDirectorDuration } from "../src/filmDirectorDurations.js";
import { filmDirectorCutLimit } from "../src/filmDirectorLimits.js";
import {
  buildFilmDirectorRevisionPrompt,
  filmDirectorRevisionActiveReferenceTags
} from "../src/filmDirectorRevision.js";
import {
  filmDirectorCameraInstruction,
  filmDirectorExtendInstructionForApproach,
  filmDirectorReferenceInstruction,
  filmDirectorReferenceVideoCacheKey,
  filmDirectorReferenceVideoMode,
  filterFilmDirectorReferencesForOutput,
  normalizeFilmDirectorReferenceVideoBlueprint
} from "../src/filmDirectorScenes.js";
import { normalizeFilmDirectorResolution } from "../src/filmDirectorResolutions.js";
import {
  filmDirectorAudioPolicyPrompt,
  normalizeFilmDirectorAudioMode
} from "../src/filmDirectorAudio.js";
import { normalizeFilmDirectorVideoModel, validateFilmDirectorModelSettings } from "../src/filmDirectorVideoModels.js";
import {
  filmDirectorShotDescriptionExample,
  filmDirectorShotDetailDirective,
  filmDirectorShotMaxCharsPerCut,
  filmDirectorShotMinimumWords
} from "../src/filmDirectorShotDetail.js";
import {
  compactFilmDirectorStyleDirection,
  filmDirectorStyleDirectionDirective
} from "../src/filmDirectorStyle.js";
import { filmDirectorApproachDirective, filmDirectorSceneRules, filmDirectorSceneTreatment, filmDirectorMusicVideoError, filmDirectorSupportsMusic, filmDirectorUsesMusic, normalizeFilmDirectorApproach } from "../src/filmDirectorApproaches.js";
import { createDirectorMusicAnalyzer } from "./director-music.js";
import {
  buildKlingDirectorOptimizationPrompt,
  clipKlingDirectorPrompt,
  klingDirectorOptimizationSystemPrompt,
  parseKlingDirectorOptimizations,
  protectKlingDirectorPrompt,
  restoreKlingDirectorPrompt
} from "../src/klingDirectorPromptOptimization.js";
import {
  llmProviderUnavailableMessage,
  resolveLlmProvider
} from "../src/llmProviders.js";
import {
  estimateKreaSeedanceCost,
  kreaSeedanceEndpoint,
  resolveSeedanceRuntimeProvider
} from "../src/kreaSeedance.js";
import { normalizeVideoGenerateAudio, videoAudioEnforcementMode } from "../src/videoAudio.js";
import {
  mergeSeedanceDirectorReferences,
  seedance25ImageReferenceLimit,
  seedanceImageReferenceLimit
} from "../src/seedanceDirectorReferences.js";
import {
  estimateSeedance25FalCost,
  isSeedance25Model,
  normalizeSeedance25AspectRatio,
  normalizeSeedance25Duration,
  normalizeSeedance25Resolution,
  seedance25FalEndpoint,
  seedance25ModelName,
  seedance25Krea4kHint,
  seedance25ReferenceLimits,
  validateSeedance25Task,
  validateSeedance25EditDuration,
  validateSeedance25ReferenceTags
} from "../src/seedance25.js";
import { validateSeedanceDraft, seedanceDraftCost } from "../src/seedanceDraft.js";
import { createSeedanceDraftStore, registerSeedanceDraftRoutes } from "./seedance-drafts.js";
import {
  estimateMiniMaxH3FalCost,
  isMiniMaxH3Model,
  miniMaxH3FalEndpoint,
  minimaxH3ModelName,
  minimaxH3ReferenceLimits,
  normalizeMiniMaxH3AspectRatio,
  normalizeMiniMaxH3Duration,
  normalizeMiniMaxH3Resolution,
  rewriteMiniMaxH3ReferenceMentions
} from "../src/minimaxH3.js";
import {
  buildKreaMiniMaxH3Input,
  buildKreaImageInput,
  estimateKreaImageCost,
  estimateKreaKlingCost,
  estimateKreaMiniMaxH3Cost,
  extractKreaJobResultUrl,
  kreaApiBaseUrl,
  kreaErrorMessage,
  kreaEndpointForModel,
  normalizeKreaImageResolution,
  resolveFalKreaProvider,
  shouldRetryKreaJobLookup,
  supportsKreaModel
} from "../src/kreaApi.js";
import { storyboardBoardGridForAspect } from "../src/storyboardBoardLayout.js";
import { resolveSmartTextFalModel, resolveSmartTextOpenAiModel } from "../src/smartTextModel.js";
import { normalizeSmartTextRequest } from "../src/smartTextPrompt.js";
import { processSmartText } from "./smart-text.js";
import { registerAssistantRoutes } from "./routes/assistant.js";
import { createSmartTextVideoSampler } from "./smart-text-video.js";
import {
  storyboardDirectorExpansionInstruction,
  storyboardDirectorFramePlan
} from "../src/storyboardShotExpansion.js";
import "./restart-marker.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);
const packageMetadata = require("../package.json");
const rootDir = path.resolve(__dirname, "..");
const uploadsDir = path.join(rootDir, "uploads");
const klingReferenceCacheDir = path.join(uploadsDir, ".kling-reference-cache");
const outputsDir = path.join(rootDir, "outputs");
const runtimeThumbnailsDir = path.join(outputsDir, "thumbnails", "runtime");
const storyboardAssetsDir = path.join(rootDir, "public", "storyboard");
const savedWorkflowsDir = path.join(rootDir, "saved_workflows");
const workflowAssetsPrefix = "/workflow-assets";
const workflowPackageInputDirName = "inputs";
const workflowPackageOutputDirName = "outputs";
const workflowPackageDependencyDirName = "dependencies";
const workflowPackageThumbnailDirName = "thumbnails";
const workflowPackageStoryboardDirName = "storyboards";
const workflowPackageMetadataDirName = ".newtnode";
const workflowPackageManifestFileName = "manifest.json";
const composerPosesDir = path.join(rootDir, "public", "models", "poses");
const dataDir = path.join(__dirname, "data");
const historyPath = path.join(dataDir, "history.json");
const falDebugLogPath = path.join(dataDir, "fal-debug.log");
const nodeProjectsPath = path.join(dataDir, "node-projects.json");
const historyIndexPath = path.join(dataDir, "history-index.json");
const workflowIndexPath = path.join(dataDir, "workflow-index.json");
const recentWorkflowsPath = path.join(dataDir, "recent-workflows.json");
const legacyHiddenWorkflowsPath = path.join(dataDir, "hidden-workflows.json");
const runtimeSettingsPath = path.join(dataDir, "runtime-settings.json");
const envFilePath = path.join(rootDir, ".env");
const clientRuntimeLogDir = path.join(rootDir, ".newtnode_logs");
const clientRuntimeLogPath = path.join(clientRuntimeLogDir, "client-runtime.log");
const appVersion = String(packageMetadata.version || "").trim();
const moodBoardOutputFileName = "MOOD_BOARD.png";
const maxHistoryItems = 500;
let historyWriteQueue = Promise.resolve();
let updatePromise = null;
let restartRequested = false;
let clientDiagnosticWriteQueue = Promise.resolve();
let falDebugWriteQueue = Promise.resolve();
const localAssetRecoveryJobs = new Map();
const atlasClient = createAtlasClient({ onProgress: (job) => console.info("Atlas Cloud prediction", job) });
const atlasMedia = createAtlasMedia({
  quoteInput: (input, key) => providerPricing.atlasInput(input, key),
  client: atlasClient,
  readLocalAsset,
  validateVideoAssets: (request) => validateAtlasVideoAssets(request, async (source) => {
    const asset = typeof source === "string" ? await readLocalAsset(source) : source;
    const filePath = typeof source === "string" ? (await resolveLocalAssetPath(source)).filePath : source.filePath;
    const metadata = asset.mimeType.startsWith("image/") ? await sharp(asset.buffer).metadata() : await probeVideoFile(filePath);
    return { ...metadata, bytes: asset.buffer.length, mimeType: asset.mimeType };
  }),
  imageSize: normalizeOpenAiImageSize,
  labelPrompt: promptWithReferenceLabels
});

function atlasMediaEnabled() {
  return !process.env.FAL_KEY && !process.env.KREA_API_KEY && Boolean(process.env.ATLAS_API_KEY);
}

const runtimeImageThumbnail = createImageThumbnailCache({ directory: runtimeThumbnailsDir, publicPath: "/outputs/thumbnails/runtime" });
const execFile = promisify(execFileCallback);
const updateRepositoryEnvKey = "NEWTNODE_UPDATE_REPOSITORY";
const apiKeyRuntimeConfig = Object.freeze({
  fal: Object.freeze({ envKey: "FAL_KEY" }),
  google: Object.freeze({ envKey: "GOOGLE_API_KEY" }),
  krea: Object.freeze({ envKey: "KREA_API_KEY" }),
  atlas: Object.freeze({ envKey: "ATLAS_API_KEY" }),
  openAi: Object.freeze({ envKey: "OPENAI_API_KEY" }),
  elevenLabs: Object.freeze({ envKey: "ELEVENLABS_API_KEY" })
});
const initialRuntimeApiKeyValues = Object.freeze(
  Object.fromEntries(
    Object.values(apiKeyRuntimeConfig).map(({ envKey }) => [envKey, String(process.env[envKey] || "")])
  )
);
const runtimeConfigSources = {
  FAL_KEY: process.env.FAL_KEY ? "runtime" : "",
  GOOGLE_API_KEY: process.env.GOOGLE_API_KEY ? "runtime" : "",
  KREA_API_KEY: process.env.KREA_API_KEY ? "runtime" : "",
  ATLAS_API_KEY: process.env.ATLAS_API_KEY ? "runtime" : "",
  OPENAI_API_KEY: process.env.OPENAI_API_KEY ? "runtime" : "",
  ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY ? "runtime" : "",
  [updateRepositoryEnvKey]: process.env[updateRepositoryEnvKey] ? "runtime" : ""
};
const defaultApiProviderPreferences = Object.freeze({
  fal: true,
  google: true,
  krea: true,
  atlas: true,
  openAi: true,
  elevenLabs: true
});
const ffmpegBinaryPath = process.env.FFMPEG_PATH || ffmpegStaticPath || "ffmpeg";
const ffprobeBinaryPath = process.env.FFPROBE_PATH || ffprobeStatic?.path || "ffprobe";
const analyzeDirectorMusic = createDirectorMusicAnalyzer({ resolveAsset: resolveLocalAssetPathFromUrl, ffmpegPath: ffmpegBinaryPath, ffprobePath: ffprobeBinaryPath });
const port = Number(process.env.PORT || 3336);
const seedanceStandardCostPerSecond = Number(process.env.SEEDANCE_STANDARD_COST_PER_SECOND || 0.3024);
const seedanceBillingFps = Number(process.env.SEEDANCE_BILLING_FPS || 24);
const seedanceStandardCostPerThousandTokens = Number(process.env.SEEDANCE_STANDARD_COST_PER_1000_TOKENS || 0.014);
const seedance4KCostPerThousandTokens = Number(process.env.SEEDANCE_4K_COST_PER_1000_TOKENS || 0.008);
const seedanceEndUserId = String(process.env.SEEDANCE_END_USER_ID || "newtnode-local-user").trim();
const klingO3ProCostPerSecond = Number(process.env.KLING_O3_PRO_COST_PER_SECOND || 0.112);
const klingO3ProAudioCostPerSecond = Number(process.env.KLING_O3_PRO_AUDIO_COST_PER_SECOND || 0.14);
const klingO34kCostPerSecond = Number(process.env.KLING_O3_4K_COST_PER_SECOND || 0.42);
const nanoBananaCost1K2K = Number(process.env.NANO_BANANA_IMAGE_COST_1K_2K || 0.15);
const nanoBananaCost4K = Number(process.env.NANO_BANANA_IMAGE_COST_4K || 0.3);
const hunyuan3DProBaseCost = Number(process.env.HUNYUAN_3D_PRO_BASE_COST || 0.375);
const hunyuan3DProAddOnCost = Number(process.env.HUNYUAN_3D_PRO_ADD_ON_COST || 0.15);
const nanoImageAspectRatios = ["21:9", "16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3", "4:5", "5:4"];
const openAiImageAspectRatios = [...nanoImageAspectRatios, "2:1", "1:2"];
const storyboardAspectRatioOptions = ["16:9", "21:9", "9:16", "1:1", "3:2", "2:3", "4:3", "3:4", "2:1", "1:2"];
const imageModelNames = {
  nanoBanana3: nanoBanana3ModelName,
  seedream55: seedream55ModelName,
  nanoBananaPro: "Nano Banana Pro",
  openAiImage2: "OpenAI Image 2",
  openAiImage26Sunburst: openAiImage26Models.sunburst,
  openAiImage26Flare: openAiImage26Models.flare
};
const imageModelOptions = [
  imageModelNames.nanoBanana3,
  imageModelNames.nanoBananaPro,
  imageModelNames.openAiImage2,
  imageModelNames.openAiImage26Sunburst,
  imageModelNames.openAiImage26Flare,
  imageModelNames.seedream55
];
const videoModelNames = {
  seedance: "Seedance 2.0",
  seedance25: seedance25ModelName,
  kling4: kling4ModelName,
  klingO3Pro: "Kling O3 Pro",
  klingO34k: "Kling O3 4K",
  minimaxH3: minimaxH3ModelName
};
const videoModelOptions = [
  videoModelNames.seedance,
  videoModelNames.seedance25,
  videoModelNames.kling4,
  ...happyWanModels,
  videoModelNames.klingO3Pro,
  videoModelNames.klingO34k,
  videoModelNames.minimaxH3
];
const defaultModelPreferences = {
  image: Object.fromEntries(imageModelOptions.map((model) => [model, isNanoBanana3Model(model) || model === imageModelNames.openAiImage2 || isOpenAiImage26Model(model) || isSeedream55Model(model)])),
  video: Object.fromEntries(videoModelOptions.map((model) => [model, true]))
};
const falNanoBananaProEndpoint = process.env.FAL_NANO_BANANA_PRO_ENDPOINT || "fal-ai/nano-banana-pro";
const falKlingO3ProTextEndpoint = process.env.FAL_KLING_O3_PRO_TEXT_ENDPOINT || "fal-ai/kling-video/o3/pro/text-to-video";
const falKlingO3ProReferenceEndpoint = process.env.FAL_KLING_O3_PRO_REFERENCE_ENDPOINT || "fal-ai/kling-video/o3/pro/reference-to-video";
const falKlingO34kTextEndpoint = process.env.FAL_KLING_O3_4K_TEXT_ENDPOINT || "fal-ai/kling-video/o3/4k/text-to-video";
const falKlingO34kImageEndpoint = process.env.FAL_KLING_O3_4K_IMAGE_ENDPOINT || "fal-ai/kling-video/o3/4k/image-to-video";
const falKlingO34kReferenceEndpoint = process.env.FAL_KLING_O3_4K_REFERENCE_ENDPOINT || "fal-ai/kling-video/o3/4k/reference-to-video";
const falTextRequestCost = Number(process.env.FAL_TEXT_REQUEST_COST || 0.001);
const falVisionTextUnitCost = Number(process.env.FAL_VISION_TEXT_UNIT_COST || 0.01);
const falVideoTextUnitCost = Number(process.env.FAL_VIDEO_TEXT_UNIT_COST || 0.01);
const wanFunControlCostPerSecond = 0.1;
const wanVaceCostPerSecond = {
  "480p": 0.04,
  "580p": 0.06,
  "720p": 0.08
};
const voidVideoInpaintingBaseCost = 0.05;
const voidVideoInpaintingPass2Cost = 0.05;
const voidVideoInpaintingSam3QuadMaskCost = 0.05;
const sam3ImageCostPerRequest = 0.005;
const sam3VideoCostPer16Frames = 0.005;
const bytedanceUpscalerCostPerSecond = {
  "1080p": 0.0072,
  "2k": 0.0144,
  "4k": 0.0288
};
const topazUpscalerCostPerSecond = {
  "up-to-720p": 0.01,
  "720p-1080p": 0.02,
  "above-1080p": 0.08
};
const dwposeCostPerComputeSecond = 0.0006;
const patinaBaseCost = 0.01;
const patinaMapCostPerMegapixel = 0.01;
const falUtilityImageTimeoutMs = Math.max(30000, Number(process.env.FAL_UTILITY_IMAGE_TIMEOUT_MS) || 180000);
const klingReferenceMaximumBytes = 9.5 * 1024 * 1024;
const imageGenerationConcurrency = clampInteger(process.env.NEWTNODE_IMAGE_GENERATION_CONCURRENCY, 1, 6, 3);
const openAiTextModel = process.env.OPENAI_TEXT_MODEL || "gpt-5.6-luna";
const smartTextOpenAiModel = resolveSmartTextOpenAiModel(process.env);
const smartTextFalModel = resolveSmartTextFalModel(process.env);
const sampleSmartTextVideos = createSmartTextVideoSampler({ resolveAsset: resolveLocalAssetPathFromUrl, probeVideo: probeVideoFile, runFfmpeg });
let openAiTextApiKey = process.env.OPENAI_TEXT_API_KEY || process.env.OPENAI_API_KEY;
const preferredTextLlmProvider = String(process.env.TEXT_LLM_PROVIDER || "fal").toLowerCase();
const falTextModel = process.env.FAL_TEXT_MODEL || "openai/gpt-5.6-luna";
const skillDirectorLlmEndpoint = "openrouter/router";
const skillDirectorFalModel = process.env.FILM_DIRECTOR_FAL_MODEL || process.env.SKILL_DIRECTOR_FAL_MODEL || creativeFalModel;
const skillDirectorVisionFalModel = process.env.FILM_DIRECTOR_VISION_FAL_MODEL || process.env.SKILL_DIRECTOR_VISION_FAL_MODEL || skillDirectorFalModel;
const skillDirectorOpenAiModel = process.env.FILM_DIRECTOR_OPENAI_MODEL || process.env.SKILL_DIRECTOR_OPENAI_MODEL || creativeOpenAiModel;
const klingDirectorPromptFalModel = process.env.KLING_DIRECTOR_PROMPT_MODEL || "openai/gpt-5.6-luna";
const storyboardFalModel = process.env.STORYBOARD_FAL_MODEL || creativeFalModel;
const storyboardOpenAiModel = process.env.STORYBOARD_OPENAI_MODEL || creativeOpenAiModel;
const storyboardVisionFalModel = process.env.STORYBOARD_VISION_FAL_MODEL || process.env.STORYBOARD_QC_FAL_MODEL || storyboardFalModel;
const storyboardVisionOpenAiModel = process.env.STORYBOARD_VISION_OPENAI_MODEL || storyboardOpenAiModel;
const reuseDirectorVisualAnalysis = createCreativeAnalysisCache();
const creativeUsageContext = new AsyncLocalStorage();
const falVisionTextModel = process.env.FAL_VISION_TEXT_MODEL || "openai/gpt-5.6-luna";
const sam3SegmentationModelsEnabled = false; // Flip back to true when revisiting SAM 3 segmentation.
const birefnetModelOptions = ["General Use (Light)", "General Use (Light 2K)", "General Use (Heavy)", "Matting", "Portrait", "General Use (Dynamic)"];
const birefnetResolutionOptions = ["1024x1024", "2048x2048", "2304x2304"];
const voidVideoFrameOptions = [69, 77, 85, 93, 101, 109, 117, 125, 133, 141, 149, 157, 165, 173, 181, 189, 197];
const bytedanceUpscalerResolutionOptions = ["1080p", "2k", "4k"];
const bytedanceUpscalerFpsOptions = ["30fps", "60fps"];
const bytedanceUpscalerPresetOptions = ["general", "ugc", "short_series", "aigc", "old_film"];
const bytedanceUpscalerTierOptions = ["fast", "standard", "pro"];
const bytedanceUpscalerFidelityOptions = ["high", "medium"];
const topazUpscalerModelOptions = [
  "Proteus",
  "Artemis HQ",
  "Artemis MQ",
  "Artemis LQ",
  "Nyx",
  "Nyx Fast",
  "Nyx XL",
  "Nyx HF",
  "Gaia HQ",
  "Gaia CG",
  "Gaia 2",
  "Starlight Precise 1",
  "Starlight Precise 2",
  "Starlight Precise 2.5",
  "Starlight HQ",
  "Starlight Mini",
  "Starlight Sharp",
  "Starlight Fast 1",
  "Starlight Fast 2"
];
const topazUpscalerBillingTierOptions = ["auto", "up-to-720p", "720p-1080p", "above-1080p"];
const composerPoseFieldKeys = [
  "leftUpperArm",
  "leftUpperArmX",
  "leftUpperArmY",
  "leftUpperArmZ",
  "leftLowerArm",
  "leftLowerArmX",
  "leftLowerArmY",
  "leftLowerArmZ",
  "rightUpperArm",
  "rightUpperArmX",
  "rightUpperArmY",
  "rightUpperArmZ",
  "rightLowerArm",
  "rightLowerArmX",
  "rightLowerArmY",
  "rightLowerArmZ",
  "leftUpperLeg",
  "leftUpperLegX",
  "leftUpperLegY",
  "leftUpperLegZ",
  "leftLowerLeg",
  "leftLowerLegX",
  "leftLowerLegY",
  "leftLowerLegZ",
  "rightUpperLeg",
  "rightUpperLegX",
  "rightUpperLegY",
  "rightUpperLegZ",
  "rightLowerLeg",
  "rightLowerLegX",
  "rightLowerLegY",
  "rightLowerLegZ",
  "leftHandRotX",
  "leftHandRotY",
  "leftHandRotZ",
  "rightHandRotX",
  "rightHandRotY",
  "rightHandRotZ",
  "headRotX",
  "headRotY",
  "headRotZ",
  "upperBodyRotX",
  "upperBodyRotY",
  "upperBodyRotZ",
  "lean"
];

const app = express();
const imageGenerationRequestLimiter = createRequestConcurrencyLimiter(imageGenerationConcurrency);
const runtimeThumbnailRequestLimiter = createRequestConcurrencyLimiter(2);

await Promise.all([
  mkdir(uploadsDir, { recursive: true }),
  mkdir(klingReferenceCacheDir, { recursive: true }),
  mkdir(outputsDir, { recursive: true }),
  mkdir(runtimeThumbnailsDir, { recursive: true }),
  mkdir(savedWorkflowsDir, { recursive: true }),
  mkdir(composerPosesDir, { recursive: true }),
  mkdir(dataDir, { recursive: true }),
  mkdir(clientRuntimeLogDir, { recursive: true })
]);

await refreshRuntimeConfigFromEnvFile();

const pricingRefresh = new PricingRefresh({
  filePath: path.join(dataDir, "pricing-catalog.json"),
  enableAtlasPricing: true,
  getFalKey: () => process.env.FAL_KEY || "",
  getProviderKey: provider => provider === "atlas" ? process.env.ATLAS_API_KEY || "" : provider === "fal" ? process.env.FAL_KEY || "" : "",
  getEnabledProviders: () => ({ fal: Boolean(process.env.FAL_KEY), krea: Boolean(process.env.KREA_API_KEY),
    atlas: Boolean(process.env.ATLAS_API_KEY), openai: Boolean(openAiTextApiKey), google: Boolean(process.env.GOOGLE_API_KEY) }),
  refreshKeys: refreshRuntimeConfigFromEnvFile
});
await pricingRefresh.ready;
const generationPricingScope = new AsyncLocalStorage();
const generationBillingScope = new AsyncLocalStorage();
configurePricingReader(() => generationPricingScope.getStore() || pricingRefresh.catalog());
const providerPricing = new ProviderPricing({ pricing: pricingRefresh, getKey: provider => pricingRefresh.getProviderKey(provider) });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadsDir),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname);
    const basename = path.basename(file.originalname, extension).replace(/[^a-z0-9_-]+/gi, "-").slice(0, 60) || "upload";
    callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${basename}${extension}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 200 * 1024 * 1024,
    files: 32
  }
});

app.use(cors());
app.use(express.json({ limit: "16mb" }));
// SVGs remain downloadable, but direct document navigation cannot execute scripts,
// styles or external resources. Vector previews use a separately rendered PNG.
app.use(["/uploads", "/outputs", "/workflow-assets"], secureVectorAssetResponse);
app.use("/uploads", express.static(uploadsDir));
app.use("/outputs", express.static(outputsDir));
app.get("/api/media-thumbnail", runtimeThumbnailRequestLimiter, async (req, res) => {
  try {
    const sourceUrl = String(req.query.url || "").trim();
    const thumbnailUrl = await ensureRuntimeImageThumbnail(sourceUrl);
    res.setHeader("Cache-Control", "no-store");
    res.redirect(302, thumbnailUrl);
  } catch (error) {
    sendApiError(res, error, "Could not create image preview.");
  }
});
app.use("/api", async (_req, _res, next) => {
  try {
    await refreshRuntimeConfigFromEnvFile();
    next();
  } catch (error) {
    next(error);
  }
});
registerCoreRoutes(app, {
  safeRelativeAssetPath,
  resolveLocalAssetPath,
  workflowPackagePublicPath,
  selectFolderWithDialog,
  selectSavePathWithDialog,
  selectWorkflowFileWithDialog,
  readWorkflowFromFilePath,
  readWorkflowFromPath,
  buildHealthPayload,
  timedApi,
  buildStorageDiagnostics,
  readRuntimeSettings,
  saveRuntimeSettings,
  pullRuntimeUpdate,
  requestServerRestart
});
registerPricingRoutes(app, pricingRefresh, providerPricing);
app.use(["/api/node", "/api/generate", "/api/my-newt/transcribe"], (_req, _res, next) => {
  pricingRefresh.ensureFresh().catch(() => {});
  generationBillingScope.run([], () => generationPricingScope.run(pricingRefresh.snapshot(), next));
});

app.post("/api/system/client-diagnostic", (req, res) => {
  queueClientDiagnostic(req.body);
  res.status(202).json({ ok: true });
});

registerComposerPoseRoutes(app, {
  composerPosesDir,
  readComposerPoses,
  normalizeComposerPose,
  safeComposerPoseFileName,
  uniqueComposerPoseFileName
});

registerEditorRoutes(app, {
  resolveAsset: resolveLocalAssetPathFromUrl,
  createTarget: createManagedAssetTarget,
  recordHistory: appendHistory,
  ffmpegPath: ffmpegBinaryPath,
  ffprobePath: ffprobeBinaryPath
});

registerOutputRoutes(app, {
  resolveAsset: createOutputAssetResolver({ uploadsDir, outputsDir, findRegisteredWorkflowPackage }),
  ffmpegPath: ffmpegBinaryPath,
  ffprobePath: ffprobeBinaryPath,
  receiptStorePath: path.join(dataDir, "output-receipts.json")
});

const resolveCoverageAsset = createOutputAssetResolver({ uploadsDir, outputsDir, findRegisteredWorkflowPackage });
const layersService = createLayersService({ directory: path.join(dataDir, "image-layers"), client: atlasClient,
  falClient: createNanoBanana3LayersClient(), getFalKey: () => process.env.FAL_KEY,
  falCharge: (requestId, endpoint, key) => providerPricing.falCharge(requestId, endpoint, key),
  getKey: () => process.env.ATLAS_API_KEY, resolveAsset: resolveCoverageAsset,
  createTarget: (body, kind, extension) => createManagedAssetTarget({ body }, kind, extension),
  recordHistory: entry => appendHistory(entry, { deduplicate: true, replaceExisting: true }) });
const layersPsdService = createLayersPsdService({ resolveAsset: resolveCoverageAsset,
  createTarget: (body, kind, extension) => createManagedAssetTarget({ body }, kind, extension) });
registerLayersRoutes(app, { service: layersService, psdService: layersPsdService, sendError: sendApiError, limiter: imageGenerationRequestLimiter });
registerLocalFontRoutes(app);
const objectSelectionService = createObjectSelectionService({ directory: path.join(dataDir, "object-selection"),
  getKey: () => process.env.FAL_KEY, resolveAsset: resolveCoverageAsset,
  createTarget: (body, kind, extension) => createManagedAssetTarget({ body }, kind, extension),
  charge: (requestId, endpoint, key) => providerPricing.falCharge(requestId, endpoint, key),
  recordHistory: entry => appendHistory(entry, { deduplicate: true, replaceExisting: true }) });
registerObjectSelectionRoutes(app, { service: objectSelectionService,
  sendError: sendApiError, limiter: imageGenerationRequestLimiter });
registerObjectMoveRoutes(app, { service: createObjectMoveService({ directory: path.join(dataDir, "object-moves"),
  getKey: () => process.env.FAL_KEY, resolveAsset: resolveCoverageAsset, selectionFor: body => objectSelectionService.selectionFor(body),
  createTarget: (body, kind, extension) => createManagedAssetTarget({ body }, kind, extension),
  charge: (requestId, endpoint, key) => providerPricing.falCharge(requestId, endpoint, key),
  recordHistory: entry => appendHistory(entry, { deduplicate: true, replaceExisting: true }) }),
  sendError: sendApiError, limiter: imageGenerationRequestLimiter });
const cameraCoverageService = createCameraCoverageService({
  directory: path.join(dataDir, "camera-coverage"),
  getKey: () => process.env.FAL_KEY,
  clientFor: (credentials, endpoint) => createSingleSubmissionFalClient({ credentials, endpoint, model: "ReFrame" }),
  prepareImage: async (url, client) => {
    const { filePath } = await resolveCoverageAsset(url);
    if ((await stat(filePath)).size > 32 * 1024 * 1024) throw httpError(400, "Choose an image no larger than 32 MB.");
    const buffer = await readFile(filePath);
    const metadata = await sharp(buffer, { limitInputPixels: 64000000 }).metadata();
    if (!metadata.width || !metadata.height || (metadata.pages || 1) > 1) throw httpError(400, "Choose a still image for ReFrame.");
    const png = await sharp(buffer, { limitInputPixels: 64000000 }).rotate().png().toBuffer();
    return uploadImageInputToFal({ buffer: png, mimeType: "image/png", fileName: "coverage-reference.png" }, 0, client);
  },
  saveResult: async job => {
    const video = job.request.kind === "pass";
    const saved = video ? await downloadVideo({ body: job.context }, job.remote.url, "camera-coverage")
      : await downloadImage({ body: job.context }, job.remote.url, "coverage-upscale", "image/png");
    const metadata = video ? await probeVideoFile(saved.filePath) : await sharp((await resolveCoverageAsset(saved.publicPath)).filePath).metadata();
    return { url: saved.publicPath, fileName: saved.fileName, thumbnailUrl: saved.thumbnailPublicPath || "", type: video ? "video" : "image",
      width: metadata.width, height: metadata.height, duration: metadata.duration, fps: metadata.fps, bytes: saved.bytes };
  },
  charge: (requestId, endpoint, key) => providerPricing.falCharge(requestId, endpoint, key),
  recordHistory: job => appendHistory({ id: job.id, createdAt: job.createdAt, provider: "fal", requestId: job.requestId,
    mediaType: job.result.type, modelName: job.request.kind === "pass" ? "H3 Max Camera Controls" : "Topaz Image Upscale",
    endpoint: job.endpoint, mode: "ReFrame", project: projectFromBody(job.context), node: nodeFromBody(job.context),
    settings: job.request, cost: job.cost, outputFileName: job.result.fileName, outputBytes: job.result.bytes,
    ...(job.result.type === "video" ? { localVideo: job.result.url } : { localImage: job.result.url }) }, { deduplicate: true }),
  log: writeFalDebugLog
});
registerCameraCoverageRoutes(app, { service: cameraCoverageService, sendError: sendApiError,
  capture: async body => {
    const { filePath } = await resolveCoverageAsset(body.sourceVideoUrl);
    const metadata = await probeVideoFile(filePath);
    if (!metadata.width || !metadata.duration || body.frameTime >= metadata.duration) throw httpError(400, "Choose a frame inside the camera pass.");
    const result = await createExtractFrameResult({ body: { ...body, format: "png", extractFrame: { format: "png", frameTime: body.frameTime } }, sourceVideoUrl: body.sourceVideoUrl });
    return { ...result, width: metadata.width, height: metadata.height, frameTime: body.frameTime };
  }
});

const outpaintDependencies = {
  isLocalAssetUrl, resolveAsset: resolveLocalAssetPathFromUrl, probeVideo: probeVideoFile, runFfmpeg, statFile: stat,
  createTarget: (body, kind, extension, dependency) => createManagedAssetTarget({ body }, kind, extension, dependency ? workflowPackageDependencyDirName : workflowPackageOutputDirName),
  appendHistory, projectFromBody, nodeFromBody, analyze: runMediaDescriptionLlm, estimateCost: estimateTextProcessingCost
};
const videoOutpaintService = createVideoOutpaintService(outpaintDependencies);
registerVideoOutpaintRoutes(app, { ...outpaintDependencies, service: videoOutpaintService });
registerVideoPreviewRoute(app, { limiter: runtimeThumbnailRequestLimiter, resolveAsset: resolveLocalAssetPathFromUrl, runFfmpeg, cacheDir: runtimeThumbnailsDir });
const runVideoOutpaint = createVideoOutpaintRunner({ ...outpaintDependencies, service: videoOutpaintService,
  seedanceConnection: () => {
    const provider = resolveSeedanceRuntimeProvider({ falKey: process.env.FAL_KEY, kreaKey: process.env.KREA_API_KEY }) || (atlasMediaEnabled() ? "atlas" : "");
    return { provider, apiKey: String(({ fal: process.env.FAL_KEY, atlas: process.env.ATLAS_API_KEY })[provider] || "").trim() };
  }, falKey: () => String(process.env.FAL_KEY || "").trim(), generateSeedance: handleVideoGeneration, generateWan: runWanVaceInpaintingUtility
});
registerExploreRoutes(app, { runTextLlm, runMediaDescriptionLlm, recordHistory: appendHistory, estimateCost: estimateTextProcessingCost });
registerStoryboardRoutes(app, { runTextLlm, runMediaDescriptionLlm, recordHistory: appendHistory, estimateCost: estimateTextProcessingCost, readLocalAsset,
  connection: () => { const provider = requireActiveLlmProvider(); return { provider, credential: activeLlmCredential(provider) }; } });

registerStoryboardScriptRoutes(app, { runTextLlm, runMediaDescriptionLlm, recordHistory: appendHistory, estimateCost: estimateTextProcessingCost,
  readAsset: async url => {
    const { filePath, fileName } = await resolveLocalAssetPathFromUrl(url);
    const info = await stat(filePath);
    if (!info.isFile() || info.size > scriptFileByteLimit) throw new Error("Choose a PDF no larger than 40 MB.");
    return { buffer: await readFile(filePath), fileName };
  } });

registerAudioModelRoutes(app, {
  getKey: () => process.env.ELEVENLABS_API_KEY,
  readAudio: async (url) => {
    if (!isLocalAssetUrl(url)) throw new Error("Upload the speech recording into NewtNode first.");
    const { filePath } = await resolveLocalAssetPathFromUrl(url);
    const metadata = await stat(filePath);
    if (metadata.size > 50 * 1024 * 1024) throw new Error("Speech-to-speech accepts an audio file up to 50 MB.");
    const audio = await readLocalAsset(url);
    if (!audio.mimeType.startsWith("audio/")) throw new Error("Speech-to-speech requires an audio file.");
    return { ...audio, durationSeconds: (await probeVideoFile(filePath)).duration };
  },
  saveAudio: async (req, buffer) => {
    const target = await createManagedAssetTarget(req, "elevenlabs-audio", ".mp3");
    await writeFile(target.filePath, buffer);
    return { url: target.publicPath, fileName: target.fileName, durationSeconds: (await probeVideoFile(target.filePath)).duration };
  },
  recordHistory: appendHistory
});

registerImageEditRoutes(app, {
  limiter: imageGenerationRequestLimiter,
  hasFal: () => Boolean(process.env.FAL_KEY),
  getProvider: () => process.env.FAL_KEY ? "fal" : process.env.KREA_API_KEY ? "krea" : atlasMediaEnabled() ? "atlas" : "",
  readSource: async (url) => {
    if (!isLocalAssetUrl(url)) throw httpError(400, "Use an image uploaded or generated in NewtNode.");
    const { filePath } = await resolveLocalAssetPathFromUrl(url);
    if ((await stat(filePath)).size > 32 * 1024 * 1024) throw httpError(400, "Image editing supports source files up to 32 MB.");
    return { buffer: await readFile(filePath) };
  },
  generate: async ({ provider, model, prompt, quality, editPrecision, resolution, thinkingLevel, size, images, mask }) => {
    if (provider === "krea" && isNanoBanana3Model(model)) {
      const kreaApiKey = String(process.env.KREA_API_KEY || "").trim();
      if (!kreaApiKey) throw httpError(400, "Enable Krea in Settings for Nano Banana 3 image editing.");
      return generateKreaNanoBanana3Edit({ prompt, resolution, thinkingLevel, images, mask }, {
        uploadImage: image => uploadAssetBufferToKrea(image, kreaApiKey),
        run: options => runKreaGeneration({ ...options, apiKey: kreaApiKey }), resultUrl: extractKreaJobResultUrl
      });
    }
    if (provider !== "fal") throw httpError(400, "Enable Fal for Draw and Edit.");
    const falKey = String(process.env.FAL_KEY || "").trim();
    if (model === ideogramImageEditModel && !falKey) throw httpError(400, "Enable Fal in Settings for Ideogram 4.5 image editing.");
    const nano3 = isNanoBanana3Model(model);
    if (nano3 && !falKey) throw httpError(400, `Enable Fal in Settings for ${model} image editing.`);
    const client = nano3 ? createSingleSubmissionFalClient({ credentials: falKey, endpoint: nanoBanana3FalEditEndpoint, model })
      : model === ideogramImageEditModel ? createIdeogramImageEditClient(falKey) : fal;
    return generateFalImageEdit({ model, prompt, quality, editPrecision, resolution, thinkingLevel, size, images, mask }, {
      uploadImage: (image, index) => uploadImageInputToFal(image, index, client),
      subscribe: (endpoint, options, context) => subscribeFal(endpoint, options, context, client, nano3 || model === ideogramImageEditModel ? falKey : undefined), firstImage: firstFalImageResult
    });
  },
  save: async (req, buffer) => {
    const target = await createManagedAssetTarget(req, "image-edit", ".png");
    await writeFile(target.filePath, buffer);
    const thumbnail = await createImagePreview(req, target, "image-edit");
    return { url: target.publicPath, fileName: target.fileName, thumbnailUrl: thumbnail?.publicPath || "" };
  },
  recordHistory: appendHistory,
  sendError: sendApiError
});

const vectorRates = Object.fromEntries(Object.entries(ideogramVectorRates).map(([name, fallback]) => {
  const key = `IDEOGRAM_VECTOR_${name.replace(/[A-Z]/g, letter => `_${letter}`).toUpperCase()}_USD`;
  const override = Number(process.env[key]);
  return [name, process.env[key]?.trim() && Number.isFinite(override) && override >= 0 ? override : fallback];
}));
async function saveVectorArtwork(context, artwork) {
  const request = { body: context }, created = [];
  const svg = await createManagedAssetTarget(request, "ideogram-vector", ".svg");
  const png = await createManagedAssetTarget(request, "ideogram-vector-preview", ".png");
  const alpha = artwork.alpha ? await createManagedAssetTarget(request, "ideogram-vector-alpha", ".png") : null;
  try {
    for (const [target, bytes] of [[svg, artwork.svg], [png, artwork.png], ...(alpha ? [[alpha, artwork.alpha]] : [])]) {
      await writeFile(target.filePath, bytes, { flag: "wx" }); created.push(target.filePath);
    }
  } catch (error) { for (const filePath of created) await rm(filePath, { force: true }).catch(() => {}); throw error; }
  const thumbnail = await createImagePreview(request, png, "ideogram-vector").catch(() => null);
  return { url: png.publicPath, fileName: png.fileName, bytes: artwork.png.length,
    svgUrl: svg.publicPath, svgFileName: svg.fileName, svgBytes: Buffer.byteLength(artwork.svg),
    thumbnailUrl: thumbnail?.publicPath || "", ...(alpha ? { alphaUrl: alpha.publicPath } : {}) };
}
const ideogramVectorService = createIdeogramVectorService({
  directory: path.join(dataDir, "ideogram-vector"),
  getKey: () => process.env.FAL_KEY,
  clientFor: (credentials, endpoint, model) => createSingleSubmissionFalClient({ credentials, endpoint, model }),
  readSource: async (url, mode) => {
    const { filePath, fileName } = await resolveCoverageAsset(url);
    const maximum = (mode === "vectorize" ? 50 : 10) * 1024 * 1024;
    if ((await stat(filePath)).size > maximum) throw httpError(400, `Ideogram Vector accepts ${mode === "vectorize" ? "source images up to 50" : "references up to 10"} MB.`);
    return { buffer: await readFile(filePath), fileName };
  },
  uploadImage: uploadImageInputToFal,
  subscribe: subscribeFal,
  estimateCost: request => vectorGenerationCost(request, vectorRates),
  charge: (requestId, endpoint, key) => providerPricing.falCharge(requestId, endpoint, key),
  save: saveVectorArtwork,
  recordHistory: item => appendHistory(item, { deduplicate: true })
});
registerIdeogramVectorRoutes(app, { service: ideogramVectorService, getRates: () => vectorRates, limiter: imageGenerationRequestLimiter, sendError: sendApiError });
registerVectorLayerRoutes(app, { service: createVectorLayerService({
  readSource: async url => {
    const { filePath } = await resolveCoverageAsset(url), info = await stat(filePath);
    if (!info.isFile() || info.size > 16 * 1024 * 1024) throw httpError(400, "Choose an SVG no larger than 16 MB.");
    return readFile(filePath);
  }, saveAssets: saveVectorArtwork, recordHistory: item => appendHistory(item, { deduplicate: true }),
  describeLayers: createVectorLayerNamer({ analyze: runMediaDescriptionLlm, estimateCost: estimateTextProcessingCost, recordHistory: appendHistory })
}), limiter: runtimeThumbnailRequestLimiter, sendError: sendApiError });

registerVectorLookRoutes(app, {
  directory: path.join(dataDir, "vector-looks"), assetDirectory: path.join(uploadsDir, "vector-looks"), assetUrl: "/uploads/vector-looks",
  readAsset: async url => { const { filePath } = await resolveCoverageAsset(url); if ((await stat(filePath)).size > 10 * 1024 * 1024) throw httpError(400, "Look references must be at most 10 MB."); return readFile(filePath); }
}, sendApiError);

registerLooksRoutes(app, {
  directory: path.join(dataDir, "looks"), assetDirectory: path.join(uploadsDir, "looks"),
  thumbnailDirectory: path.join(dataDir, "looks", "thumbnails"),
  readAsset: async url => { const { filePath } = await resolveCoverageAsset(url); if ((await stat(filePath)).size > 32 * 1024 * 1024) throw httpError(413, "Look references must be at most 32 MB."); return readFile(filePath); },
  analyzeLook: createLookAnalyzer({ directory: path.join(dataDir, "looks", "analyses"), analyze: runMediaDescriptionLlm, estimateCost: estimateTextProcessingCost, recordHistory: appendHistory })
});

const newtPresetStore = registerNewtPresetRoutes(app, {
  directory: path.join(rootDir, "server", "data", "newt-presets"),
  systemDirectory: path.join(rootDir, "server", "system-newt-presets"),
  assetsDirectory: path.join(outputsDir, "Newt-Presets", "dependencies"),
  assetsUrl: "/outputs/Newt-Presets/dependencies",
  resolveAsset: resolveLocalAssetPath,
  collectAssetUrls: collectWorkflowAssetUrls,
  rewriteAssetUrls: rewriteWorkflowAssetUrls
});

registerMyNewtVoiceRoutes(app, {
  getKey: () => process.env.OPENAI_API_KEY,
  transcribe: createMyNewtVoiceTranscriber({ runFfmpeg, probeVideo: probeVideoFile }),
  recordUsage: ({ durationSeconds, amountUsd, projectId, projectName, nodeId }) => appendHistory({
    id: randomUUID(), createdAt: new Date().toISOString(), mediaType: "text", modelName: MY_NEWT_VOICE_MODEL,
    endpoint: "https://api.openai.com/v1/audio/transcriptions", mode: "Newt voice dictation", provider: "openai",
    settings: { durationSeconds }, node: { id: nodeId, title: "Newt" },
    project: { id: projectId, name: projectName || "Node workspace" },
    cost: { amountUsd, currency: "USD", source: "OpenAI transcription estimate", pricingSource: "https://developers.openai.com/api/docs/pricing", estimated: true, durationSeconds, costPerMinute: myNewtVoiceCost(60) }
  })
});

const newtSkillStore = registerNewtSkillRoutes(app, { directory: path.join(rootDir, "server", "data", "newt-skills") });
const invokeNewtLlm = (body, key, connection) => requestLlmResponse(body, { ...connection, key }, {
  falRequest: (input, credential) => subscribeFal("openrouter/router/openai/v1/responses", { input, logs: true },
    { route: "my-newt-reasoning", model: input.model }, createFalClient({ credentials: credential }))
});
const newtLearningStore = registerNewtLearningRoutes(app, {
  directory: path.join(rootDir, "server", "data", "newt-learning"),
  localOrigins: [...new Set([Number(process.env.VITE_CLIENT_PORT || 5176), port])].flatMap(value => [`http://127.0.0.1:${value}`, `http://localhost:${value}`]),
  summarize: createNewtLearningSummarizer({ getConnection: newtLlmConnection, invoke: invokeNewtLlm, recordHistory: appendHistory })
});
const myNewtService = registerMyNewtRoutes(app, {
  skillStore: newtSkillStore,
  learningStore: newtLearningStore,
  presetStore: newtPresetStore,
  directory: path.join(rootDir, "server", "data", "my-newt"),
  getKey: () => process.env.OPENAI_API_KEY,
  getLlmConnection: newtLlmConnection,
  invoke: invokeNewtLlm,
  provider: () => process.env.FAL_KEY ? "fal" : process.env.KREA_API_KEY ? "krea" : process.env.ATLAS_API_KEY ? "atlas" : "fal",
  inspectAsset: createMyNewtMediaInspector({ resolveAsset: resolveLocalAssetPath, probeVideo: probeVideoFile, runFfmpeg }),
  verifyOutputs: async (outputs) => {
    for (const output of outputs || []) if (output.url) await resolveLocalAssetPath(output.url);
  },
  relay: async (route, body) => {
    if (isVideoGenerationRoute(route)) return relayLocalVideo(port, route, body);
    const response = await fetch(`http://127.0.0.1:${port}${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60 * 60 * 1000) });
    const data = await response.json().catch(() => ({ error: `The local runner returned HTTP ${response.status}. Check History before retrying.` }));
    return { status: response.status, data };
  },
  recordUsage: ({ job, usage, amountUsd, profile, model, provider = "openai", endpoint = llmResponseEndpoints.openai }) => appendHistory({
    id: randomUUID(), createdAt: new Date().toISOString(), mediaType: "text", modelName: model,
    endpoint, mode: "Newt reasoning", usage,
    settings: { reasoningEffort: profile.effort, maxOutputTokens: profile.maxOutputTokens },
    prompt: job.brief, text: job.message, node: { id: job.nodeId, title: "Newt" },
    project: { id: job.projectId, name: job.snapshot?.projectName || "Node workspace" }, provider,
    cost: { amountUsd, currency: "USD", source: `${provider} LLM usage`, estimated: usage?.cost == null, usage }
  })
});

await registerMyNewtRemoteRoutes(app, {
  port: Number(process.env.NEWT_REMOTE_PORT || 3337),
  trustPath: path.join(dataDir, "my-newt-remote-devices.json"),
  distDirectory: path.join(rootDir, "dist"),
  localOrigins: [...new Set([Number(process.env.VITE_CLIENT_PORT || 5176), port])].flatMap((value) => [`http://127.0.0.1:${value}`, `http://localhost:${value}`]),
  getJob: (id, projectId, nodeId) => {
    const job = myNewtService.jobs.get(id);
    if (!job || job.projectId !== projectId || job.nodeId !== nodeId) return null;
    const result = myNewtService.public(job);
    result.outputs = result.outputs.map((item) => {
      if (item.type !== "text") return item;
      const data = job.snapshot?.nodes?.find((node) => node.id === item.nodeId)?.data;
      return { ...item, text: String(data?.resultText || data?.text || "").slice(0, 16000) };
    });
    return result;
  },
  resolveAsset: resolveLocalAssetPath
}).ready;

function buildHealthPayload() {
  const apiKeysFound = Object.values(apiKeyRuntimeConfig).some(({ envKey }) => Boolean(process.env[envKey]));
  return {
    ok: true,
    version: appVersion,
    routes: {
      looksLibrary: true,
      looksStyleAnalysis: true,
      looksWorkspaceTools: true,
      looksSharedFolders: true,
      looksCreateStyleBoard: true,
      looksUnifiedSearch: true,
      looksFilmStills: true,
      myNewt: true,
      myNewtPlanning: true,
      myNewtLocalActions: true,
      myNewtBackgroundActions: true,
      myNewtApprovedWork: true,
      myNewtAutoReview: true,
      myNewtUnpricedGenerations: true,
      seedanceVideoEditing: true,
      kling4: true,
      happyWan: true,
      seedanceDrafts: true,
      seedance25FourK: true,
      seedanceFalDraft4k: true,
      assistantConversation: true,
      assistantLiveLook: true,
      assistantLiveControls: true,
      assistantImageSets: true,
      assistantImageGeneration: true,
      seedanceMultiProviderDrafts: true,
      nanoBanana3: true,
      nanoBanana3Krea: true,
      nanoBanana3Layers: true,
      seedream55: true,
      myNewtCreativeSkills: true,
      myNewtLearning: true,
      myNewtLearningAnalysis: true,
      myNewtCanvasOrganization: true,
      myNewtFavoriteModels: true,
      myNewtFavoritePresetCopies: true,
      myNewtRemote: true,
      myNewtRemoteRemembered: true,
      weeklyPricing: true,
      providerPricing: true,
      smartTextPromptEditor: true,
      smartTextImageRevisions: true,
      smartTextVideoReview: true,
      myNewtVoice: true,
      newtPresets: true,
      systemNewtPresets: true,
      utilityImage: true,
      imageLayers: true,
      imageLayersPsd: true,
      imageLayersRotation: true,
      imageLayerFolders: true,
      imageLayerSeparation: true,
      utilityVideo: true,
      videoOutpaint: true,
      colorIdMatte: true,
      colorIdVideoMatte: true,
      compositeVideo: true,
      wanVaceMaskToVideo: true,
      wanVaceInpainting: true,
      composerFrame: true,
      composerPoses: true,
      apiJsonErrors: true,
      voidFrameValidation: true,
      sam3VideoMaskOutput: true,
      extractVideoFrame: true,
      cameraCoverage: true,
      cameraCoverageTravel: true,
      cameraCoverageFraming: true,
      generate3d: true,
      gptImage26: true,
      gptImage26Settings: true,
      atlasCloud: true,
      apiCostVisibility: true,
      imageEditing: true,
      imageEditingLayers: true,
      imageEditingLayerMethods: true,
      imageLayerMasks: true,
      imageObjectSelection: true,
      imageObjectMove: true,
      imageObjectMoveMultiSelect: true,
      imageLayerText: true,
      imageLayerLocalFonts: true,
      imageLayerAdjustments: true,
      imageLayerDetailAdjustments: true,
      imageLayerCanvasBounds: true,
      imageLayerTransforms: true,
      imageLayerBlurEdges: true,
      imageLayerInvert: true,
      imageLayerBlendModes: true,
      ideogramVector: true,
      gptImage26Vector: true,
      nanoBanana3Vector: true,
      vectorLayers: true,
      vectorLayerEditor: true,
      vectorLayerTransforms: true,
      vectorLayerOrganization: true,
      vectorLayerAutoGroups: true,
      vectorArtworkEditor: true,
      vectorSelectionGrouping: true,
      generateAudio: true,
      editorTimeline: true,
      editorTransitions: true,
      editorClipPosition: true,
      editorClipFades: true,
      outputExport: true,
      elevenLabsVoices: true,
      elevenLabsV4: true,
      elevenLabsDialogue: true,
      exploreLookVariation: true,
      exploreArtDirection: true,
      projectCanvases: true,
      skillDirector: true,
      creativeReasoningV2: true,
      explore: true,
      storyboardQc: true,
      storyboardWorkflowV2: true,
      storyboardShotList: true,
      storyboardCinematography: true,
      storyboardScriptImport: true,
      storyboardBalancedQc: true,
      storyboardCastAutoRepair: true,
      mediaThumbnail: true,
      settings: true
    },
    ffmpeg: {
      configured: Boolean(ffmpegBinaryPath),
      bundled: Boolean(ffmpegStaticPath),
      binary: ffmpegBinaryPath ? path.basename(ffmpegBinaryPath) : "",
      ffprobeConfigured: Boolean(ffprobeBinaryPath),
      ffprobeBundled: Boolean(ffprobeStatic?.path)
    },
    falKeyConfigured: Boolean(process.env.FAL_KEY),
    googleApiKeyConfigured: Boolean(process.env.GOOGLE_API_KEY),
    kreaApiKeyConfigured: Boolean(process.env.KREA_API_KEY),
    atlasApiKeyConfigured: Boolean(process.env.ATLAS_API_KEY),
    atlasCloudApi: true,
    openAiApiKeyConfigured: Boolean(process.env.OPENAI_API_KEY),
    elevenLabsApiKeyConfigured: Boolean(process.env.ELEVENLABS_API_KEY),
    apiKeysFound,
    apiKeyStatus: apiKeysFound ? "API keys configured" : "No API keys found",
    googleImageModelsUseGoogleDirect: Boolean(process.env.GOOGLE_API_KEY),
    falKlingO3ProTextEndpoint,
    falKlingO3ProReferenceEndpoint,
    falKlingO34kTextEndpoint,
    falKlingO34kImageEndpoint,
    falKlingO34kReferenceEndpoint,
    falNanoBananaProEndpoint,
    openAiKeyConfigured: Boolean(process.env.OPENAI_API_KEY || openAiTextApiKey),
    openAiTextKeyConfigured: Boolean(openAiTextApiKey),
    openAiImage2ViaFalConfigured: Boolean(process.env.FAL_KEY),
    textLlmProvider: activeLlmProvider(),
    llmGatewayRouting: true,
    agentLlmProvider: activeLlmProvider("openai"),
    preferredTextLlmProvider,
    falTextModel,
    smartTextFalModel,
    smartTextOpenAiModel,
    skillDirectorFalModel,
    skillDirectorVisionFalModel,
    skillDirectorOpenAiModel,
    storyboardFalModel,
    storyboardOpenAiModel,
    storyboardVisionFalModel,
    storyboardVisionOpenAiModel,
    falVisionTextModel,
    imageGenerationConcurrency,
    outputDirectory: outputsDir
  };
}

function createRequestConcurrencyLimiter(maxConcurrent = 3) {
  const limit = Math.max(1, Number(maxConcurrent) || 1);
  const queue = [];
  let active = 0;

  function drain() {
    while (active < limit && queue.length) {
      const job = queue.shift();
      if (!job || job.res.destroyed) continue;
      active += 1;
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        active = Math.max(0, active - 1);
        queueMicrotask(drain);
      };
      job.res.once("finish", release);
      job.res.once("close", release);
      job.next();
    }
  }

  return (_req, res, next) => {
    res.setHeader("X-NewtNode-Image-Concurrency", String(limit));
    res.setHeader("X-NewtNode-Queue-Position", String(queue.length));
    queue.push({ res, next });
    drain();
  };
}

function queueClientDiagnostic(value = {}) {
  const diagnostic = {
    createdAt: new Date().toISOString(),
    event: safeDiagnosticText(value.event, 80) || "client-event",
    message: safeDiagnosticText(value.message, 1600),
    stack: safeDiagnosticText(value.stack, 3000),
    durationMs: diagnosticNumber(value.durationMs),
    usedHeapBytes: diagnosticNumber(value.usedHeapBytes),
    heapLimitBytes: diagnosticNumber(value.heapLimitBytes),
    path: safeDiagnosticText(value.path, 300),
    userAgent: safeDiagnosticText(value.userAgent, 500)
  };

  clientDiagnosticWriteQueue = clientDiagnosticWriteQueue
    .then(async () => {
      await mkdir(clientRuntimeLogDir, { recursive: true });
      const metadata = await stat(clientRuntimeLogPath).catch(() => null);
      if (metadata?.size > 2 * 1024 * 1024) {
        const rotatedPath = `${clientRuntimeLogPath}.1`;
        await rm(rotatedPath, { force: true }).catch(() => {});
        await rename(clientRuntimeLogPath, rotatedPath).catch(() => {});
      }
      await appendFile(clientRuntimeLogPath, `${JSON.stringify(diagnostic)}\n`, "utf8");
    })
    .catch((error) => console.warn("Could not write client diagnostic:", error.message));
}

function safeDiagnosticText(value, maxLength) {
  return String(value || "").replace(/[\r\n]+/g, " ").trim().slice(0, maxLength);
}

function diagnosticNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
}

async function readRuntimeSettings({ includeSecrets = false } = {}) {
  const [repository, branch, settingsValues, envValues] = await Promise.all([
    resolveUpdateRepository(),
    currentGitBranch(),
    readRuntimeSettingsStore(),
    readEnvFileValues(["FAL_KEY", "GOOGLE_API_KEY", "KREA_API_KEY", "ATLAS_API_KEY", "OPENAI_API_KEY", "ELEVENLABS_API_KEY"])
  ]);
  const branchStatus = await resolveBranchStatus(repository, branch);
  await myNewtService.ready;
  const nodePreferences = normalizeNodePreferences(settingsValues.nodePreferences, { hasUsedNewt: myNewtService.jobs.size > 0 });
  const resolvedApiKeys = resolveApiKeyVersions(settingsValues.apiKeyVersions, envValues);
  const providerPreferences = apiKeyProviderPreferences(settingsValues.apiKeyVersions);
  const configuredKeys = Object.fromEntries(
    apiKeyProviderIds.map((provider) => [
      provider,
      resolvedApiKeys[provider].some((entry) => entry.configured) ||
        (provider === "openAi" && Boolean(process.env.OPENAI_TEXT_API_KEY))
    ])
  );
  const apiKeysFound = Object.values(configuredKeys).some(Boolean);
  const activeApiKeysFound = apiKeyProviderIds.some((provider) =>
    resolvedApiKeys[provider].some((entry) => entry.enabled && entry.configured)
  );

  const payload = {
    version: appVersion,
    falKeyConfigured: configuredKeys.fal,
    googleApiKeyConfigured: configuredKeys.google,
    kreaApiKeyConfigured: configuredKeys.krea,
    atlasApiKeyConfigured: configuredKeys.atlas,
    openAiApiKeyConfigured: configuredKeys.openAi,
    elevenLabsApiKeyConfigured: configuredKeys.elevenLabs,
    apiKeysFound,
    activeApiKeysFound,
    apiKeyStatus: activeApiKeysFound ? "API keys configured" : apiKeysFound ? "API keys configured but disabled" : "No API keys found",
    keySources: {
      fal: preferredApiKeySource(resolvedApiKeys.fal),
      google: preferredApiKeySource(resolvedApiKeys.google),
      krea: preferredApiKeySource(resolvedApiKeys.krea),
      atlas: preferredApiKeySource(resolvedApiKeys.atlas),
      openAi: preferredApiKeySource(resolvedApiKeys.openAi),
      elevenLabs: preferredApiKeySource(resolvedApiKeys.elevenLabs)
    },
    apiKeyVersions: publicApiKeyVersions(resolvedApiKeys),
    providerPreferences,
    repository,
    branch,
    branchStatus,
    modelPreferences: normalizeModelPreferences(settingsValues.modelPreferences),
    nodePreferences,
    updateInProgress: Boolean(updatePromise),
    restartRequested
  };

  if (includeSecrets) {
    payload.secrets = {
      apiKeyVersions: settingsValues.apiKeyVersions,
      falKey: settingsValues.apiKeyVersions.fal[0]?.value || "",
      googleApiKey: settingsValues.apiKeyVersions.google[0]?.value || "",
      kreaApiKey: settingsValues.apiKeyVersions.krea[0]?.value || "",
      atlasApiKey: settingsValues.apiKeyVersions.atlas[0]?.value || "",
      openAiApiKey: settingsValues.apiKeyVersions.openAi[0]?.value || "",
      elevenLabsApiKey: settingsValues.apiKeyVersions.elevenLabs[0]?.value || ""
    };
  }

  return payload;
}

async function saveRuntimeSettings(body = {}) {
  const falKey = submittedRuntimeSetting(body.falKey);
  const googleApiKey = submittedRuntimeSetting(body.googleApiKey);
  const kreaApiKey = submittedRuntimeSetting(body.kreaApiKey);
  const atlasApiKey = submittedRuntimeSetting(body.atlasApiKey);
  const openAiApiKey = submittedRuntimeSetting(body.openAiApiKey);
  const elevenLabsApiKey = submittedRuntimeSetting(body.elevenLabsApiKey);
  const repository = normalizeUpdateRepository(body.repository);
  const current = await readRuntimeSettingsStore();
  const updates = {};

  if (body.apiKeyVersions !== undefined) {
    updates.apiKeyVersions = normalizeApiKeyVersions(body.apiKeyVersions);
    updates.providerPreferences = apiKeyProviderPreferences(updates.apiKeyVersions);
  } else {
    const legacyUpdates = { fal: falKey, google: googleApiKey, krea: kreaApiKey, atlas: atlasApiKey, openAi: openAiApiKey, elevenLabs: elevenLabsApiKey };
    if (Object.values(legacyUpdates).some((value) => value !== undefined)) {
      const nextVersions = normalizeApiKeyVersions(current.apiKeyVersions);
      for (const [provider, value] of Object.entries(legacyUpdates)) {
        if (value !== undefined) nextVersions[provider][0].value = value;
      }
      updates.apiKeyVersions = nextVersions;
    }
    if (body.providerPreferences !== undefined) {
      const preferences = normalizeApiProviderPreferences(body.providerPreferences);
      const nextVersions = normalizeApiKeyVersions(updates.apiKeyVersions || current.apiKeyVersions);
      for (const provider of apiKeyProviderIds) {
        nextVersions[provider] = nextVersions[provider].map((entry, index) => ({
          ...entry,
          enabled: Boolean(preferences[provider]) && index === 0
        }));
      }
      updates.apiKeyVersions = nextVersions;
      updates.providerPreferences = preferences;
    }
  }
  if (repository) updates.repository = repository;
  if (body.modelPreferences !== undefined) updates.modelPreferences = normalizeModelPreferences(body.modelPreferences);
  if (body.nodePreferences !== undefined) {
    const preferences = body.nodePreferences;
    if (!preferences || Array.isArray(preferences) || typeof preferences !== "object" || !Object.keys(preferences).length ||
      Object.entries(preferences).some(([key, value]) => !["myNewt", "showApiCosts"].includes(key) || typeof value !== "boolean")) {
      throw Object.assign(new Error("Choose enabled or disabled for each workspace setting."), { status: 400 });
    }
    await myNewtService.ready;
    updates.nodePreferences = normalizeNodePreferences({ ...current.nodePreferences, ...preferences }, { hasUsedNewt: myNewtService.jobs.size > 0 });
  }

  if (Object.keys(updates).length) {
    await writeRuntimeSettingsStore(updates);
  }

  await refreshRuntimeConfigFromEnvFile();
  return readRuntimeSettings();
}

async function pullRuntimeUpdate(body = {}) {
  if (updatePromise) {
    const error = new Error("An update is already running.");
    error.status = 409;
    throw error;
  }

  const repository = normalizeUpdateRepository(body.repository) || await resolveUpdateRepository();
  if (!repository) {
    const error = new Error("Enter a repository URL before updating.");
    error.status = 400;
    throw error;
  }

  if (normalizeUpdateRepository(body.repository)) {
    await writeRuntimeSettingsStore({ repository });
    await refreshRuntimeConfigFromEnvFile();
  }

  const branch = await currentGitBranch() || "main";
  const startedAt = new Date().toISOString();
  updatePromise = execFile("git", ["pull", "--ff-only", repository, branch], {
    cwd: rootDir,
    timeout: 300000,
    maxBuffer: 1024 * 1024,
    windowsHide: true
  });

  try {
    const { stdout = "", stderr = "" } = await updatePromise;
    return {
      ok: true,
      repository,
      branch,
      branchStatus: await resolveBranchStatus(repository, branch),
      startedAt,
      finishedAt: new Date().toISOString(),
      stdout: String(stdout).trim(),
      stderr: String(stderr).trim()
    };
  } catch (error) {
    error.status = error.status || 500;
    throw error;
  } finally {
    updatePromise = null;
  }
}

async function requestServerRestart() {
  if (!restartRequested) {
    restartRequested = true;
    const restartDelayMs = 650;
    const timer = setTimeout(() => {
      console.log("NewtNode server restart requested from settings panel.");
      writeRestartMarker().catch((error) => {
        console.error("Failed to write restart marker.", error);
        restartRequested = false;
      });
    }, restartDelayMs);
    timer.unref?.();

    return {
      ok: true,
      scheduled: true,
      delayMs: restartDelayMs
    };
  }

  return {
    ok: true,
    scheduled: true,
    delayMs: 0
  };
}

async function refreshRuntimeConfigFromEnvFile() {
  const [envValues, settingsValues] = await Promise.all([
    readEnvFileValues(["FAL_KEY", "GOOGLE_API_KEY", "KREA_API_KEY", "ATLAS_API_KEY", "OPENAI_API_KEY", "ELEVENLABS_API_KEY", updateRepositoryEnvKey]),
    readRuntimeSettingsStore()
  ]);

  const resolvedApiKeys = resolveApiKeyVersions(settingsValues.apiKeyVersions, envValues);
  for (const provider of apiKeyProviderIds) {
    const { envKey } = apiKeyRuntimeConfig[provider];
    const active = resolvedApiKeys[provider].find((entry) => entry.enabled && entry.value);
    if (active) {
      process.env[envKey] = active.value;
      runtimeConfigSources[envKey] = active.source;
    } else {
      delete process.env[envKey];
      runtimeConfigSources[envKey] = "disabled";
    }
  }
  applyRuntimeConfigValue(updateRepositoryEnvKey, envValues[updateRepositoryEnvKey], settingsValues.repository);

  const providerPreferences = apiKeyProviderPreferences(settingsValues.apiKeyVersions);
  openAiTextApiKey = providerPreferences.openAi
    ? process.env.OPENAI_API_KEY || process.env.OPENAI_TEXT_API_KEY || ""
    : "";

  if (process.env.FAL_KEY) {
    fal.config({ credentials: process.env.FAL_KEY });
  }
}

async function readRuntimeSettingsStore() {
  const data = await readJsonFile(runtimeSettingsPath, {});
  const providerPreferences = normalizeApiProviderPreferences(data?.providerPreferences);
  const legacyValues = {
    fal: optionalRuntimeSetting(data?.falKey) || "",
    google: optionalRuntimeSetting(data?.googleApiKey) || "",
    krea: optionalRuntimeSetting(data?.kreaApiKey) || "",
    atlas: optionalRuntimeSetting(data?.atlasApiKey) || "",
    openAi: optionalRuntimeSetting(data?.openAiApiKey) || "",
    elevenLabs: optionalRuntimeSetting(data?.elevenLabsApiKey) || ""
  };
  const savedVersions = data?.apiKeyVersions ?? (
    Object.prototype.hasOwnProperty.call(data || {}, "credentials")
      ? migrateVsApiCredentials(data.credentials, data.activeCredentialIds)
      : undefined
  );
  const apiKeyVersions = normalizeApiKeyVersions(savedVersions, {
    legacyValues,
    providerPreferences
  });
  return {
    apiKeyVersions,
    repository: normalizeUpdateRepository(data?.repository),
    modelPreferences: normalizeModelPreferences(data?.modelPreferences),
    nodePreferences: data?.nodePreferences,
    providerPreferences: apiKeyProviderPreferences(apiKeyVersions)
  };
}

async function writeRuntimeSettingsStore(patch) {
  const current = await readJsonFile(runtimeSettingsPath, {});
  const next = {
    ...(current && typeof current === "object" ? current : {}),
    updatedAt: new Date().toISOString()
  };
  if (patch.falKey !== undefined) next.falKey = String(patch.falKey || "");
  if (patch.googleApiKey !== undefined) next.googleApiKey = String(patch.googleApiKey || "");
  if (patch.kreaApiKey !== undefined) next.kreaApiKey = String(patch.kreaApiKey || "");
  if (patch.atlasApiKey !== undefined) next.atlasApiKey = String(patch.atlasApiKey || "");
  if (patch.openAiApiKey !== undefined) next.openAiApiKey = String(patch.openAiApiKey || "");
  if (patch.elevenLabsApiKey !== undefined) next.elevenLabsApiKey = String(patch.elevenLabsApiKey || "");
  if (patch.apiKeyVersions !== undefined) next.apiKeyVersions = normalizeApiKeyVersions(patch.apiKeyVersions);
  if (patch.repository !== undefined) next.repository = normalizeUpdateRepository(patch.repository);
  if (patch.modelPreferences !== undefined) next.modelPreferences = normalizeModelPreferences(patch.modelPreferences);
  if (patch.nodePreferences !== undefined) next.nodePreferences = normalizeNodePreferences({ ...current?.nodePreferences, ...patch.nodePreferences });
  if (patch.providerPreferences !== undefined) next.providerPreferences = normalizeApiProviderPreferences(patch.providerPreferences);
  await writeJsonAtomic(runtimeSettingsPath, next);
}

function normalizeApiProviderPreferences(value = {}) {
  const incoming = value && typeof value === "object" ? value : {};
  return Object.fromEntries(
    Object.entries(defaultApiProviderPreferences).map(([provider, defaultValue]) => [provider, Boolean(incoming[provider] ?? defaultValue)])
  );
}

function resolveApiKeyVersions(value, envValues = {}) {
  const normalized = normalizeApiKeyVersions(value);

  return Object.fromEntries(
    apiKeyProviderIds.map((provider) => {
      const { envKey } = apiKeyRuntimeConfig[provider];
      const versions = normalized[provider].map((entry, index) => {
        const settingsValue = optionalRuntimeSetting(entry.value);
        const envValue = index === 0 ? optionalRuntimeSetting(envValues?.[envKey]) : null;
        const runtimeValue = index === 0 ? optionalRuntimeSetting(initialRuntimeApiKeyValues[envKey]) : null;
        const resolvedValue = settingsValue || envValue || runtimeValue || "";
        const source = settingsValue ? "settings" : envValue ? "env" : runtimeValue ? "runtime" : "";
        return {
          ...entry,
          value: resolvedValue,
          configured: Boolean(resolvedValue),
          source
        };
      });
      return [provider, versions];
    })
  );
}

function publicApiKeyVersions(value) {
  return Object.fromEntries(
    apiKeyProviderIds.map((provider) => [
      provider,
      value[provider].map(({ id, enabled, configured, source }, index) => ({
        id,
        version: index + 1,
        enabled,
        configured,
        source
      }))
    ])
  );
}

function preferredApiKeySource(versions = []) {
  return versions.find((entry) => entry.enabled && entry.configured)?.source ||
    versions.find((entry) => entry.configured)?.source ||
    "";
}

function normalizeModelPreferences(value = {}) {
  const incomingImage = migrateNanoBananaPreferences(migrateSeedreamPreferences(migrateOpenAiImagePreferences(value?.image && typeof value.image === "object" ? value.image : {})));
  const incomingVideo = value?.video && typeof value.video === "object" ? value.video : {};
  const image = Object.fromEntries(imageModelOptions.map((model) => [model, Boolean(incomingImage[model] ?? defaultModelPreferences.image[model])]));
  const video = Object.fromEntries(videoModelOptions.map((model) => [model, Boolean(incomingVideo[model] ?? defaultModelPreferences.video[model])]));

  if (!Object.values(image).some(Boolean)) image[imageModelNames.openAiImage2] = true;
  if (!Object.values(video).some(Boolean)) video[videoModelNames.seedance] = true;

  return { image, video };
}

async function readEnvFileValues(keys) {
  if (!existsSync(envFilePath)) return {};
  const text = await readFile(envFilePath, "utf8");
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || !keys.includes(match[1])) continue;
    values[match[1]] = parseEnvValue(match[2]);
  }
  return values;
}

function parseEnvValue(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if ((text.startsWith("\"") && text.endsWith("\"")) || (text.startsWith("'") && text.endsWith("'"))) {
    try {
      return JSON.parse(text);
    } catch {
      return text.slice(1, -1);
    }
  }
  return text;
}

function applyRuntimeConfigValue(key, envValue, settingsValue, { preferSettings = false } = {}) {
  const settingsText = optionalRuntimeSetting(settingsValue);
  if (preferSettings && settingsText !== null) {
    process.env[key] = settingsText;
    runtimeConfigSources[key] = "settings";
    return;
  }

  const envText = optionalRuntimeSetting(envValue);
  if (envText !== null) {
    process.env[key] = envText;
    runtimeConfigSources[key] = "env";
    return;
  }

  if (!preferSettings && settingsText !== null) {
    process.env[key] = settingsText;
    runtimeConfigSources[key] = "settings";
    return;
  }

  if (runtimeConfigSources[key] === "env" || runtimeConfigSources[key] === "settings") {
    delete process.env[key];
    runtimeConfigSources[key] = "";
  }
}

async function writeRestartMarker() {
  const timestamp = new Date().toISOString();
  await writeFile(
    path.join(__dirname, "restart-marker.js"),
    `export const restartMarker = ${JSON.stringify(timestamp)};\n`,
    "utf8"
  );
}

async function resolveUpdateRepository() {
  const envRepository = normalizeUpdateRepository(process.env[updateRepositoryEnvKey]);
  if (envRepository) return envRepository;
  return gitRemoteOriginUrl();
}

async function resolveBranchStatus(repository, branch) {
  const cleanRepository = normalizeUpdateRepository(repository);
  const cleanBranch = String(branch || "").trim();
  if (!cleanRepository || !cleanBranch) {
    return {
      state: "unknown",
      label: "Unknown",
      detail: "Repository or branch unavailable"
    };
  }

  try {
    const [localHead, remoteHead] = await Promise.all([
      currentGitHead(),
      remoteBranchHead(cleanRepository, cleanBranch)
    ]);

    if (!localHead || !remoteHead) {
      return {
        state: "unknown",
        label: "Unknown",
        detail: "Could not compare branch"
      };
    }

    if (localHead === remoteHead) {
      return {
        state: "up-to-date",
        label: "Up-to-date",
        detail: cleanBranch,
        localHead: shortCommit(localHead),
        remoteHead: shortCommit(remoteHead)
      };
    }

    return {
      state: "update-available",
      label: "Update available",
      detail: cleanBranch,
      localHead: shortCommit(localHead),
      remoteHead: shortCommit(remoteHead)
    };
  } catch (error) {
    return {
      state: "unknown",
      label: "Could not check",
      detail: "Repository status unavailable"
    };
  }
}

async function currentGitHead() {
  try {
    const { stdout = "" } = await execFile("git", ["rev-parse", "HEAD"], {
      cwd: rootDir,
      timeout: 10000,
      windowsHide: true
    });
    return String(stdout).trim();
  } catch {
    return "";
  }
}

async function remoteBranchHead(repository, branch) {
  const { stdout = "" } = await execFile("git", ["ls-remote", repository, `refs/heads/${branch}`], {
    cwd: rootDir,
    timeout: 15000,
    maxBuffer: 256 * 1024,
    windowsHide: true
  });
  const [hash = ""] = String(stdout).trim().split(/\s+/);
  return /^[a-f0-9]{40}$/i.test(hash) ? hash : "";
}

function shortCommit(value) {
  return String(value || "").slice(0, 7);
}

async function currentGitBranch() {
  try {
    const { stdout = "" } = await execFile("git", ["branch", "--show-current"], {
      cwd: rootDir,
      timeout: 10000,
      windowsHide: true
    });
    return String(stdout).trim();
  } catch {
    return "";
  }
}

async function gitRemoteOriginUrl() {
  try {
    const { stdout = "" } = await execFile("git", ["remote", "get-url", "origin"], {
      cwd: rootDir,
      timeout: 10000,
      windowsHide: true
    });
    return normalizeUpdateRepository(stdout);
  } catch {
    return "";
  }
}

function optionalRuntimeSetting(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function submittedRuntimeSetting(value) {
  if (value === undefined || value === null) return undefined;
  return String(value).trim();
}

function normalizeUpdateRepository(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.length > 500 || /[\0\r\n]/.test(text)) {
    const error = new Error("Repository must be a single valid URL or path.");
    error.status = 400;
    throw error;
  }
  return text;
}

async function updateEnvFileValues(updates) {
  const keys = Object.keys(updates).filter((key) => /^[A-Z0-9_]+$/.test(key));
  if (!keys.length) return;

  let text = "";
  if (existsSync(envFilePath)) {
    text = await readFile(envFilePath, "utf8");
  }

  const usedKeys = new Set();
  const lines = text ? text.split(/\r?\n/) : [];
  const nextLines = lines.map((line) => {
    for (const key of keys) {
      if (new RegExp(`^\\s*${key}\\s*=`).test(line)) {
        usedKeys.add(key);
        return `${key}=${formatEnvValue(updates[key])}`;
      }
    }
    return line;
  });

  for (const key of keys) {
    if (!usedKeys.has(key)) nextLines.push(`${key}=${formatEnvValue(updates[key])}`);
  }

  await writeFile(envFilePath, `${trimTrailingBlankLines(nextLines).join("\n")}\n`, "utf8");
}

function formatEnvValue(value) {
  const text = String(value || "");
  if (/^[A-Za-z0-9_./:@+=-]+$/.test(text)) return text;
  return JSON.stringify(text);
}

function trimTrailingBlankLines(lines) {
  const nextLines = [...lines];
  while (nextLines.length && nextLines[nextLines.length - 1] === "") nextLines.pop();
  return nextLines;
}

app.get("/api/history", async (req, res) => {
  await timedApi("history:list", async () => {
    if (wantsSummary(req)) {
      return res.json(pageHistorySummaries(await readHistorySummaries(), req));
    }

    res.json(await readHistory());
  });
});

app.get("/api/stats", async (_req, res) => {
  await timedApi("stats", async () => {
    res.json({
      history: await readHistory(),
      projects: await readNodeProjects(),
      pricing: {
      elevenLabs: elevenLabsRates(),
      ideogramVector: { rates: vectorRates, ...ideogramVectorCost({}, vectorRates) },
      myNewtVoice: { model: MY_NEWT_VOICE_MODEL, costPerMinute: myNewtVoiceCost(60), currency: "USD" },
      currentCatalog: pricingRefresh.catalog(),
      myNewtReasoning: { models: currentOpenAiRates(myNewtModelRates), perTokens: 1000000, currency: "USD", pricingSource: "https://developers.openai.com/api/docs/pricing" },
      seedance: {
        standardCostPerSecond: seedanceStandardCostPerSecond,
        standardCostPerThousandTokens: seedanceStandardCostPerThousandTokens,
        billingFps: seedanceBillingFps,
        currency: "USD"
      },
      klingO3Pro: {
        costPerSecond: klingO3ProCostPerSecond,
        audioCostPerSecond: klingO3ProAudioCostPerSecond,
        currency: "USD"
      },
      klingO34k: {
        costPerSecond: klingO34kCostPerSecond,
        currency: "USD"
      },
      minimaxH3: {
        costPerSecond480P: 0.05,
        costPerSecond768P: 0.08,
        costPerSecond2K: 0.13,
        costPerSecond4K: 0.16,
        extraReferenceImageCost: 0.08,
        currency: "USD"
      },
      nanoBananaPro: {
        cost1K2K: nanoBananaCost1K2K,
        cost4K: nanoBananaCost4K,
        currency: "USD"
      },
      openAiImage2: {
        quality: openAiImage2Quality,
        costs: openAiImage2Costs,
        highCosts: openAiImage2HighCosts,
        currency: "USD"
      },
      openAiImage26: {
        models: Object.values(openAiImage26Models),
        ...openAiImage26Cost()
      },
      hunyuan3DPro: {
        baseCost: hunyuan3DProBaseCost,
        addOnCost: hunyuan3DProAddOnCost,
        currency: "USD"
      },
      textProcessing: {
        falRequestCost: falTextRequestCost,
        falVisionUnitCost: falVisionTextUnitCost,
        falVideoUnitCost: falVideoTextUnitCost,
        currency: "USD"
      },
      utility: {
        wanFunControl: {
          costPerSecond: wanFunControlCostPerSecond,
          currency: "USD"
        },
        wanVaceMaskToVideo: {
          costPerSecond480p: wanVaceCostPerSecond["480p"],
          costPerSecond580p: wanVaceCostPerSecond["580p"],
          costPerSecond720p: wanVaceCostPerSecond["720p"],
          billingFps: 16,
          currency: "USD"
        },
        wanVaceInpainting: {
          costPerSecond480p: wanVaceCostPerSecond["480p"],
          costPerSecond580p: wanVaceCostPerSecond["580p"],
          costPerSecond720p: wanVaceCostPerSecond["720p"],
          billingFps: 16,
          currency: "USD"
        },
        voidVideoInpainting: {
          baseCost: voidVideoInpaintingBaseCost,
          pass2Cost: voidVideoInpaintingPass2Cost,
          sam3QuadMaskCost: voidVideoInpaintingSam3QuadMaskCost,
          currency: "USD"
        },
        sam3Image: {
          costPerRequest: sam3ImageCostPerRequest,
          currency: "USD"
        },
        sam3Video: {
          costPer16Frames: sam3VideoCostPer16Frames,
          currency: "USD"
        },
        bytedanceUpscaler: {
          costPerSecond1080p: bytedanceUpscalerCostPerSecond["1080p"],
          costPerSecond2K: bytedanceUpscalerCostPerSecond["2k"],
          costPerSecond4K: bytedanceUpscalerCostPerSecond["4k"],
          proMultiplier: 10,
          fps60Multiplier: 2,
          currency: "USD"
        },
        topazUpscaler: {
          costPerSecondUpTo720p: topazUpscalerCostPerSecond["up-to-720p"],
          costPerSecond720pTo1080p: topazUpscalerCostPerSecond["720p-1080p"],
          costPerSecondAbove1080p: topazUpscalerCostPerSecond["above-1080p"],
          fps60Multiplier: 2,
          gaia2Multiplier: 0.5,
          currency: "USD"
        },
        dwpose: {
          costPerComputeSecond: dwposeCostPerComputeSecond,
          currency: "USD"
        },
        depthAnything: {
          costPerComputeSecond: 0,
          currency: "USD"
        },
        birefnet: {
          costPerComputeSecond: 0,
          currency: "USD"
        },
        patina: {
          baseCost: patinaBaseCost,
          mapCostPerMegapixel: patinaMapCostPerMegapixel,
          currency: "USD"
        }
      }
      }
    });
  });
});

app.get("/api/node-projects", async (_req, res) => {
  const projects = await readNodeProjects();
  res.json(projects.map(({ graph, ...project }) => project));
});

app.get("/api/saved-workflows", async (req, res) => {
  await timedApi("workflows:list", async () => {
    if (wantsSummary(req)) {
      return res.json(await readSavedWorkflowSummaries());
    }

    const workflows = await readSavedWorkflows();
    res.json(workflows.map(({ graph, ...workflow }) => workflow));
  });
});

app.get("/api/saved-workflows/:fileName", async (req, res) => {
  await timedApi("workflows:open", async () => {
    const fileName = safeWorkflowFileName(req.params.fileName);
    if (!fileName) {
      return res.status(400).json({ error: "Invalid workflow file name." });
    }
    const workflows = await readSavedWorkflows();
    const workflow = workflows.find((item) => item.fileName === fileName || item.registryFileName === fileName);

    if (!workflow) {
      return res.status(404).json({ error: "Workflow not found." });
    }

    res.json(workflow);
  });
});

app.post("/api/saved-workflows", async (req, res) => {
  await timedApi("workflows:save", async () => {
    try {
      const workflows = await readSavedWorkflowSummaryFiles();
      const now = new Date().toISOString();
      const id = String(req.body.id || randomUUID()).trim();
      const name = String(req.body.name || "Untitled node project").trim() || "Untitled node project";
      const existing = workflows.find((item) => item.id === id);
      if (existing?.version >= 2 && !Array.isArray(req.body.canvases)) {
        return res.status(409).json({ error: "This project contains canvases. Refresh NewtNode before saving so all canvases are preserved." });
      }
      const packagePath = workflowPackagePathFromSaveRequest(req.body, existing, name);
      const fileName = existing?.fileName || uniqueWorkflowFileName(name, workflows);
      const workflow = {
        id,
        name,
        fileName,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        app: "NewtNode",
        version: req.body.canvases ? 2 : 1,
        packagePath: packagePath || "",
        graph: projectGraphForStorage(req.body)
      };

      const savedWorkflow = packagePath ? await writeWorkflowPackage(workflow, packagePath) : workflow;
      const registeredWorkflow = await writeWorkflowFile(savedWorkflow);
      res.json(registeredWorkflow);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message || "Could not save workflow." });
    }
  });
});

app.post("/api/saved-workflows/register-package", async (req, res) => {
  try {
    const workflow = normalizeWorkflowPackageRegistration(req.body.workflow || req.body);
    const registered = await writeWorkflowFile(workflow);
    await rebuildWorkflowIndex().catch(() => {});
    res.json(registered);
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: error.message || "Could not register workflow package." });
  }
});

app.delete("/api/saved-workflows/:fileName", async (req, res) => {
  const fileName = safeWorkflowFileName(req.params.fileName);
  if (!fileName) {
    return res.status(400).json({ error: "Invalid workflow file name." });
  }

  await removeRecentWorkflowFileName(fileName);
  await rebuildWorkflowIndex().catch(() => {});
  res.json(await readSavedWorkflowSummaries());
});

app.get("/api/node-projects/:id", async (req, res) => {
  const project = (await readNodeProjects()).find((item) => item.id === req.params.id);

  if (!project) {
    return res.status(404).json({ error: "Project not found." });
  }

  res.json(project);
});

app.post("/api/node-projects", async (req, res) => {
  const projects = await readNodeProjects();
  const now = new Date().toISOString();
  const id = req.body.id || randomUUID();
  const name = String(req.body.name || "Untitled project").trim() || "Untitled project";
  const project = {
    id,
    name,
    createdAt: projects.find((item) => item.id === id)?.createdAt || now,
    updatedAt: now,
    graph: projectGraphForStorage(req.body)
  };

  const nextProjects = [project, ...projects.filter((item) => item.id !== id)];
  await writeNodeProjects(nextProjects);
  res.json(project);
});

app.delete("/api/node-projects/:id", async (req, res) => {
  const projects = await readNodeProjects();
  const nextProjects = projects.filter((item) => item.id !== req.params.id);

  if (nextProjects.length === projects.length) {
    return res.status(404).json({ error: "Project not found." });
  }

  await writeNodeProjects(nextProjects);
  res.json(nextProjects.map(({ graph, ...project }) => project));
});

app.delete("/api/history/:id", async (req, res) => {
  const history = await readHistory();
  const nextHistory = history.filter((item) => item.id !== req.params.id);

  if (nextHistory.length === history.length) {
    return res.status(404).json({ error: "History item not found." });
  }

  await writeHistory(nextHistory);
  res.json(nextHistory);
});

app.post("/api/node/upload-asset", upload.single("asset"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No asset uploaded." });
  }
  try {
    const extensionMimeType = mimeForExtension(path.extname(req.file.originalname).toLowerCase());
    const mimeType = req.file.mimetype && req.file.mimetype !== "application/octet-stream" ? req.file.mimetype : extensionMimeType;
    const target = await createManagedAssetTarget(req, req.file.filename, "", workflowPackageInputDirName);
    await moveUploadedFile(req.file.path, target.filePath);

    res.json({
      asset: {
        localUrl: target.publicPath,
        fileName: req.file.originalname,
        storedFileName: target.relativePath,
        mimeType,
        size: req.file.size,
        mediaType: mediaTypeForMime(mimeType)
      }
    });
  } catch (error) {
    if (req.file?.path) await rm(req.file.path, { force: true }).catch(() => {});
    console.error(error);
    res.status(500).json({ error: error.message || "Upload failed." });
  }
});

app.post("/api/node/composer-frame", async (req, res) => {
  try {
    const isFrameItCapture = req.body.captureKind === "frame-it";
    const captureLabel = isFrameItCapture ? "Frame It" : "Composer";
    const captureSlug = isFrameItCapture ? "frame-it" : "composer-frame";
    const imageDataUrl = String(req.body.imageDataUrl || "");
    const match = imageDataUrl.match(/^data:image\/png;base64,([a-z0-9+/=]+)$/i);
    if (!match) {
      return res.status(400).json({ error: `${captureLabel} frame must be a PNG data URL.` });
    }

    const bytes = Buffer.from(match[1], "base64");
    if (!bytes.length) {
      return res.status(400).json({ error: `${captureLabel} frame was empty.` });
    }

    const output = await createManagedAssetTarget(req, captureSlug, ".png", workflowPackageOutputDirName);
    await writeFile(output.filePath, bytes);
    const localUrl = output.publicPath;
    const title = String(req.body.nodeTitle || captureLabel).trim() || captureLabel;
    const cost = {
      amountUsd: 0,
      currency: "USD",
      unitRateUsd: 0,
      units: 1,
      unit: "local capture",
      mediaType: "image",
      pricingBasis: `Local ${captureLabel} viewport capture`,
      pricingSource: isFrameItCapture ? "local-frame-it" : "local-composer"
    };

    await appendHistory({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "image",
      provider: "local",
      modelName: captureLabel,
      endpoint: `local/${captureSlug}`,
      mode: `${captureLabel} frame capture`,
      prompt: title,
      submittedPrompt: title,
      project: projectFromBody(req.body),
      node: nodeFromBody(req.body),
      settings: {
        maquetteCount: Number(req.body.maquetteCount || 0),
        figureCount: Number(req.body.figureCount || 0),
        propCount: Number(req.body.propCount || 0),
        imagePlaneCount: Number(req.body.imagePlaneCount || 0),
        aspectRatio: req.body.aspectRatio || "16:9"
      },
      cost,
      localImage: localUrl,
      outputFileName: output.fileName,
      outputBytes: bytes.length,
      text: `${captureLabel} frame capture.`
    });

    res.json({
      image: {
        localUrl,
        fileName: output.fileName,
        mimeType: "image/png"
      },
      cost
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || "Viewport capture failed." });
  }
});

app.post("/api/node/upload-style-collage", upload.single("asset"), async (req, res) => {
  return handleTransferCollageUpload(req, res);
});

app.post("/api/node/upload-transfer-collage", upload.single("asset"), async (req, res) => {
  return handleTransferCollageUpload(req, res);
});

app.post("/api/node/color-id-matte", upload.single("asset"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No Color ID matte uploaded." });
    }

    const output = await createManagedAssetTarget(req, "color-id-matte", ".png", workflowPackageOutputDirName);
    await moveUploadedFile(req.file.path, output.filePath);

    const selectedColor = String(req.body.selectedColor || "").slice(0, 16);
    const tolerance = clampInteger(req.body.tolerance, 0, 96, 0);
    const sampleRadius = clampInteger(req.body.sampleRadius, 0, 3, 0);
    const invert = String(req.body.invert || "").toLowerCase() === "true";
    const width = positiveNumber(req.body.width);
    const height = positiveNumber(req.body.height);
    const matchedPixels = positiveNumber(req.body.matchedPixels);
    const text = `Color ID matte${selectedColor ? ` for ${selectedColor}` : ""}.`;
    const cost = {
      amountUsd: 0,
      currency: "USD",
      unitRateUsd: 0,
      units: 1,
      unit: "local mask",
      mediaType: "image",
      pricingBasis: "Local Color ID matte generation",
      pricingSource: "local-color-id-matte"
    };

    await appendHistory({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "image",
      provider: "local",
      modelName: "Color ID Matte",
      endpoint: "local/color-id-matte",
      mode: "Color ID matte",
      prompt: text,
      submittedPrompt: text,
      project: projectFromBody(req.body),
      node: nodeFromBody(req.body),
      settings: {
        model: "Color ID Matte",
        sourceImageUrl: req.body.sourceImageUrl || "",
        selectedColor,
        tolerance,
        sampleRadius,
        invert,
        width,
        height,
        matchedPixels
      },
      cost,
      localImage: output.publicPath,
      outputFileName: output.fileName,
      outputBytes: req.file.size,
      text
    });

    res.json({
      modelName: "Color ID Matte",
      text,
      cost,
      image: {
        label: "Color ID Matte",
        localUrl: output.publicPath,
        fileName: output.fileName,
        mimeType: "image/png"
      }
    });
  } catch (error) {
    if (req.file?.path) await rm(req.file.path, { force: true }).catch(() => {});
    console.error(error);
    sendApiError(res, error, "Color ID matte failed.");
  }
});

app.post("/api/node/extract-video-frame", async (req, res) => {
  try {
    const sourceVideoUrl = String(req.body.sourceVideoUrl || "").trim();
    if (!sourceVideoUrl) {
      return res.status(400).json({ error: "Connect a video to extract a frame." });
    }

    res.json(await createExtractFrameResult({ body: req.body, sourceVideoUrl }));
  } catch (error) {
    console.error(error);
    sendApiError(res, error, "Extract frame failed.");
  }
});

registerAssistantRoutes(app, { normalizedMediaInputs, runTextLlm, runMediaDescriptionLlm,
  falTextModel: smartTextFalModel, openAiTextModel: smartTextOpenAiModel, sampleVideos: sampleSmartTextVideos,
  estimateTextProcessingCost, appendHistory, projectFromBody, nodeFromBody });

app.post("/api/node/process-text", async (req, res) => {
  try {
    const imageInputs = normalizedMediaInputs(req.body.imageInputs, "image");
    if (Array.isArray(req.body.imageInputs) && req.body.imageInputs.length !== imageInputs.length) {
      return res.status(400).json({ error: "Smart Text supports up to six available local image references. Reconnect missing images or remove extra references." });
    }
    const videoInputs = normalizedMediaInputs(req.body.videoInputs, "video");
    if (req.body.videoInputs != null && (!Array.isArray(req.body.videoInputs) || req.body.videoInputs.length !== videoInputs.length)) {
      return res.status(400).json({ error: "Smart Text needs available local video references. Reconnect missing videos or remove extra references." });
    }
    const request = normalizeSmartTextRequest({ ...req.body, imageInputs, videoInputs });
    const { text, generationContext, action, revisionNote } = request;
    const result = await processTextWithLlm(request);
    const cost = estimateTextProcessingCost({ provider: result.provider, usage: result.usage, helperUsages: result.helperUsages, mainMediaType: imageInputs.length || videoInputs.length ? "image" : "text" });
    const usageRecord = result.usage || result.helperUsages?.length ? { request: result.usage || null, helpers: result.helperUsages || [] } : null;

    await appendHistory({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "text",
      provider: result.provider,
      modelName: result.model,
      endpoint: result.endpoint,
      mode: action === "revise" ? "Smart Text revision" : "Text processing",
      prompt: text,
      submittedPrompt: result.submittedPrompt || text,
      project: projectFromBody(req.body),
      node: nodeFromBody(req.body),
      settings: {
        model: result.model,
        provider: result.provider,
        action,
        ...(action === "revise" ? { revisionNote } : {}),
        imageInputCount: imageInputs.length,
        videoInputCount: videoInputs.length,
        ...(videoInputs.length ? { videoReview: result.videoReview } : {}),
        generationContext
      },
      cost,
      text: result.text,
      usage: usageRecord
    });

    res.json({
      text: result.text,
      model: result.model,
      provider: result.provider,
      cost,
      usage: usageRecord
    });
  } catch (error) {
    console.error(error);
    res.status(error.status || 500).json({ error: error.message || "Text processing failed." });
  }
});

app.post("/api/node/run-skill-director", async (req, res) => {
  try {
    const action = normalizeSkillDirectorAction(req.body.action || req.body.skillDirectorAction || "build");
    const sceneName = String(req.body.sceneName || "").trim();
    const sceneOverview = String(req.body.sceneOverview || req.body.text || "").trim();
    const motionBrief = String(req.body.motionBrief || "").trim();
    const styleDirection = String(req.body.styleDirection || "").trim();
    const motionDirection = String(req.body.motionDirection || "").trim();
    const shotList = String(req.body.shotList || "").trim();
    const shotListNotes = String(req.body.shotListNotes || "").trim();
    const revisionNotes = String(req.body.revisionNotes || "").trim();
    const currentFinalPrompt = String(req.body.currentFinalPrompt || req.body.resultText || "").trim();
    const characterInputs = normalizedMediaInputs(req.body.characterInputs, "character");
    const locationInputs = normalizedMediaInputs(req.body.locationInputs, "location");
    const elementInputs = normalizedMediaInputs(req.body.elementInputs || req.body.imageInputs, "element");
    const styleInputs = normalizedMediaInputs(req.body.styleInputs, "style");
    const videoInputs = normalizedMediaInputs(req.body.videoInputs, "video").slice(-1);
    const audioInputs = filmDirectorSupportsMusic(req.body.approach) ? normalizedMediaInputs(req.body.audioInputs, "audio").slice(-1) : [];
    const referenceVideoMode = filmDirectorReferenceVideoMode(
      req.body.referenceVideoOptions || {
        [String(req.body.referenceVideoMode || "")]: true
      }
    );
    const referenceVideoAnalysis = String(req.body.referenceVideoAnalysis || "").trim();
    const referenceVideoAnalysisSource = String(req.body.referenceVideoAnalysisSource || "").trim();
    const referenceVideoBlueprint = normalizeFilmDirectorReferenceVideoBlueprint(req.body.referenceVideoBlueprint);
    const shotCount = normalizeSkillDirectorShotCount(req.body.shotCount || req.body.sceneCount || "3");
    const durationSeconds = normalizeSkillDirectorDurationSeconds(req.body.durationSeconds || req.body.sceneDuration || "15");
    const videoModel = normalizeFilmDirectorVideoModel(req.body.videoModel);
    const resolution = normalizeFilmDirectorResolution(req.body.resolution);
    validateFilmDirectorModelSettings({ videoModel, durationSeconds, resolution });
    const aspectRatio = normalizeFilmDirectorAspectRatio(req.body.aspectRatio);
    const approach = normalizeFilmDirectorApproach(req.body.approach);
    const audioMode = filmDirectorUsesMusic(approach, audioInputs) ? "full" : normalizeFilmDirectorAudioMode(req.body.audioMode);
    const musicError = filmDirectorMusicVideoError({ approach, audioInputs, videoModel });
    if (musicError) return res.status(400).json({ error: musicError });
    const requestedCuts = requestedSkillDirectorShotCount(shotCount);
    const cutLimit = filmDirectorCutLimit(durationSeconds);
    if (!["camera", "reference"].includes(referenceVideoMode) && ["build", "shotList"].includes(action) && requestedCuts && requestedCuts > cutLimit) {
      return res.status(400).json({
        error: `${durationSeconds} seconds supports up to ${cutLimit} cuts at a one-second minimum in Director. Reduce the shot count or increase the scene duration.`
      });
    }
    if (action === "revise" && !revisionNotes) {
      return res.status(400).json({ error: "Add revision notes before updating the Director output." });
    }
    if (["extend", "camera", "reference"].includes(referenceVideoMode) && !videoInputs.length) {
      const modeLabel = referenceVideoMode === "camera" ? "Camera" : referenceVideoMode === "reference" ? "Reference" : "Extend";
      return res.status(400).json({ error: `Connect a reference video before using Director ${modeLabel}.` });
    }
    if (!sceneName && !sceneOverview && !motionBrief && !styleDirection && !motionDirection && !shotList && !characterInputs.length && !locationInputs.length && !elementInputs.length && !styleInputs.length && !videoInputs.length && action !== "build") {
      return res.status(400).json({ error: "Add a scene overview or connect scene references before running Director." });
    }

    const result = await runFilmDirector({
      action,
      sceneName,
      sceneOverview,
      motionBrief,
      styleDirection,
      motionDirection,
      shotList,
      shotListNotes,
      revisionNotes,
      currentFinalPrompt,
      characterInputs,
      locationInputs,
      elementInputs,
      styleInputs,
      videoInputs,
      audioInputs,
      referenceVideoMode,
      referenceVideoAnalysis,
      referenceVideoAnalysisSource,
      referenceVideoBlueprint,
      shotCount,
      durationSeconds,
      videoModel,
      resolution,
      aspectRatio,
      audioMode,
      approach
    });
    const allImageInputs = [...characterInputs, ...locationInputs, ...elementInputs, ...styleInputs];
    const billedImageInputs = action === "revise" ? [] : allImageInputs;
    const cost = estimateTextProcessingCost({ provider: result.provider, usage: result.usage, helperUsages: result.helperUsages, imageInputs: billedImageInputs, videoInputs });
    const usageRecord = result.usage || result.helperUsages?.length ? { request: result.usage || null, helpers: result.helperUsages || [] } : null;

    await appendHistory({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "text",
      provider: result.provider,
      modelName: result.model,
      endpoint: result.endpoint,
      mode: "Director",
      prompt: sceneOverview || sceneName,
      submittedPrompt: result.submittedPrompt || sceneOverview,
      project: projectFromBody(req.body),
      node: nodeFromBody(req.body),
      settings: {
        action,
        model: result.model,
        provider: result.provider,
        shotCount: result.shotCount || shotCount,
        resolvedShotCount: result.resolvedShotCount,
        durationSeconds: result.durationSeconds || durationSeconds,
        videoModel: result.videoModel || videoModel,
        resolution: result.resolution || resolution,
        aspectRatio: result.aspectRatio || aspectRatio,
        audioMode: result.audioMode || audioMode,
        approach: result.approach || approach,
        actualShotCount: result.actualShotCount,
        referenceSetup: result.referenceSetup,
        shotListNotes: result.shotListNotes,
        revisionNotes,
        revisionSummary: result.revisionSummary || "",
        sceneName: result.sceneName || sceneName,
        characterInputCount: characterInputs.length,
        locationInputCount: locationInputs.length,
        elementInputCount: elementInputs.length,
        styleInputCount: styleInputs.length,
        musicInputCount: filmDirectorSupportsMusic(result.approach || approach) ? audioInputs.length : 0,
        imageInputCount: allImageInputs.length,
        videoInputCount: videoInputs.length,
        referenceVideoMode: result.referenceVideoMode || referenceVideoMode,
        referenceVideoShotCount: result.referenceVideoBlueprint?.shotCount || 0,
        referenceVideoDurationSeconds: result.referenceVideoBlueprint?.sourceDurationSeconds || 0
      },
      cost,
      text: result.text,
      usage: usageRecord
    });

    res.json({
      action,
      text: result.text,
      model: result.model,
      provider: result.provider,
      shotCount: result.shotCount,
      resolvedShotCount: result.resolvedShotCount,
      durationSeconds: result.durationSeconds,
      videoModel: result.videoModel || videoModel,
      resolution: result.resolution || resolution,
      aspectRatio: result.aspectRatio || aspectRatio,
      audioMode: result.audioMode || audioMode,
      approach: result.approach || approach,
      actualShotCount: result.actualShotCount,
      referenceSetup: result.referenceSetup,
      referenceTags: Array.isArray(result.referenceTags) ? result.referenceTags : undefined,
      styleDirection: result.styleDirection,
      motionDirection: result.motionDirection,
      shotList: result.shotList,
      shotListNotes: result.shotListNotes,
      sceneOverview: result.sceneOverview || sceneOverview,
      sceneName: Object.prototype.hasOwnProperty.call(result, "sceneName") ? result.sceneName : sceneName,
      revisionSummary: result.revisionSummary || "",
      referenceVideoMode: result.referenceVideoMode || referenceVideoMode,
      referenceVideoAnalysis: result.referenceVideoAnalysis || referenceVideoAnalysis,
      referenceVideoAnalysisSource: result.referenceVideoAnalysisSource || referenceVideoAnalysisSource,
      referenceVideoBlueprint: result.referenceVideoBlueprint || referenceVideoBlueprint,
      cost,
      usage: usageRecord
    });
  } catch (error) {
    console.error(error);
    if (error.llmResult) {
      await recordStoryboardLlmUsage({ result: error.llmResult, cost: error.cost }, req.body, "Director (invalid response)")
        .catch((historyError) => console.error("Could not record failed Director usage.", historyError));
    }
    res.status(errorStatusCode(error)).json({ error: publicErrorMessage(error, "Director failed."), cost: error.cost || null });
  }
});

async function handleTransferCollageUpload(req, res) {
  if (!req.file) {
    return res.status(400).json({ error: "No mood board collage uploaded." });
  }

  try {
    const nodeId = safePathSegment(req.body.nodeId || "mood-board");
    const target = await createManagedAssetTarget(req, `${nodeId}-${moodBoardOutputFileName}`, "", workflowPackageDependencyDirName);
    await moveUploadedFile(req.file.path, target.filePath);

    res.json({
      asset: {
        localUrl: target.publicPath,
        fileName: moodBoardOutputFileName,
        storedFileName: target.relativePath,
        mimeType: "image/png",
        size: req.file.size,
        mediaType: "image"
      }
    });
  } catch (error) {
    if (req.file?.path) await rm(req.file.path, { force: true }).catch(() => {});
    throw error;
  }
}

app.post("/api/node/generate-image", imageGenerationRequestLimiter, async (req, res) => {
  try {
    const prompt = String(req.body.prompt || "").trim();
    if (!prompt) {
      return res.status(400).json({ error: "Prompt is required." });
    }

    const selectedModel = resolveImageModel(req.body.model);
    if (isNanoBanana3Model(selectedModel.displayName)) req.body.model = selectedModel.displayName;
    if (isNanoBanana3Model(selectedModel.displayName)) {
      const refs = req.body.imagePromptUrls === undefined ? [] : req.body.imagePromptUrls;
      validateNanoBanana3Request({ prompt, images: refs, resolution: req.body.resolution,
        aspectRatio: isAutoImageAspectRatio(req.body.aspectRatio) ? "auto" : req.body.aspectRatio,
        provider: process.env.FAL_KEY ? "fal" : process.env.KREA_API_KEY ? "krea" : "atlas", background: req.body.background, thinkingLevel: req.body.thinkingLevel });
      if (req.body.editMaskDataUrl) throw httpError(400, "Use Advanced Edit for Nano Banana 3 selection-mask edits.");
      if (refs.some(url => !isLocalAssetUrl(url))) throw httpError(400, "Nano Banana 3 references must be connected local images. No references were submitted.");
    }
    if (isSeedream55Model(selectedModel.displayName)) {
      const refs = req.body.imagePromptUrls === undefined ? [] : req.body.imagePromptUrls;
      validateSeedream55Request({ prompt, images: refs, resolution: req.body.resolution,
        aspectRatio: isAutoImageAspectRatio(req.body.aspectRatio) ? "16:9" : req.body.aspectRatio,
        provider: atlasMediaEnabled() ? "atlas" : process.env.FAL_KEY ? "fal" : "krea",
        maskUrl: req.body.editMaskDataUrl, background: req.body.background });
      if (refs.some(url => !isLocalAssetUrl(url))) throw httpError(400, "Seedream 5.5 references must be connected local images. No references were submitted.");
    }
    req.body = normalizeCharacterWardrobeRequest(req.body);
    const imagePromptUrls = Array.isArray(req.body.imagePromptUrls) ? req.body.imagePromptUrls.filter(isLocalAssetUrl) : [];
    const imagePromptLabels = Array.isArray(req.body.imagePromptLabels) ? req.body.imagePromptLabels : [];
    const cleanReferenceLabels = imagePromptUrls.map((_, index) => cleanImagePromptLabel(imagePromptLabels[index])).filter(Boolean);

    if (selectedModel.provider === "disabled") {
      return res.status(400).json({ error: `${selectedModel.displayName} is temporarily disabled.` });
    }

    if (atlasMediaEnabled() && !supportsAtlasImageModel(selectedModel.displayName)) {
      throw httpError(400, `${selectedModel.displayName} is not supported by NewtNode's Atlas Cloud integration. Enable its existing provider or choose a supported image model.`);
    }

    if (selectedModel.provider === "fal-sam3-image") {
      return runSam3ImageSegmentation(req, res, {
        prompt,
        imagePromptUrls,
        imagePromptLabels
      });
    }

    const requestedAspectRatio = req.body.requestedAspectRatio || req.body.aspectRatio;
    const aspectRatio = await resolveImageGenerationAspectRatio({
      value: req.body.aspectRatio,
      imagePromptUrls,
      provider: selectedModel.provider
    });

    if (atlasMediaEnabled()) {
      return await runAtlasImageModel(req, res, { prompt, selectedModel, imagePromptUrls, imagePromptLabels,
        cleanReferenceLabels, aspectRatio, requestedAspectRatio });
    }

    if (
      !process.env.FAL_KEY &&
      process.env.KREA_API_KEY &&
      selectedModel.provider.startsWith("fal-") &&
      supportsKreaModel("image", selectedModel.displayName)
    ) {
      return await runKreaImageModel(req, res, {
        prompt,
        selectedModel,
        imagePromptUrls,
        imagePromptLabels,
        cleanReferenceLabels,
        aspectRatio,
        requestedAspectRatio
      });
    }

    if (["fal-openai-image-2", "fal-openai-image-26"].includes(selectedModel.provider)) {
      if (!process.env.FAL_KEY) {
        return res.status(400).json({ error: `${selectedModel.displayName} needs an enabled Fal or Krea API key in Settings.` });
      }

      const openAiImage = await generateFalOpenAiImage2({
        model: selectedModel.displayName,
        background: req.body.background,
        prompt,
        imagePromptUrls,
        imagePromptLabels,
        aspectRatio,
        resolution: req.body.resolution,
        quality: req.body.quality,
        planningEffort: req.body.planningEffort,
        editMaskDataUrl: req.body.editMaskDataUrl
      });
      const output = await downloadImage(req, openAiImage.remoteImage.url, isOpenAiImage26Model(selectedModel.displayName) ? `openai-image-2.6-${openAiImage26Variant(selectedModel.displayName)}` : "openai-image-2", openAiImage.remoteImage.content_type || openAiImage.remoteImage.mimeType, openAiImage.maskedEdit);

      const cost = isOpenAiImage26Model(selectedModel.displayName) ? openAiImage26Cost({ model: selectedModel.displayName, provider: "fal.ai", endpoint: openAiImage.endpoint, resolution: req.body.resolution, size: openAiImage.size, quality: openAiImage.quality }) : estimateOpenAiImage2Cost({
        resolution: req.body.resolution,
        size: openAiImage.size,
        quality: openAiImage.quality,
        endpoint: openAiImage.endpoint
      });
      await appendHistory({
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        mediaType: "image",
        provider: "fal.ai",
        modelName: selectedModel.displayName,
        endpoint: openAiImage.endpoint,
        mode: imagePromptUrls.length ? "Image edit with references" : "Image generation",
        prompt,
        submittedPrompt: openAiImage.submittedPrompt,
        project: projectFromBody(req.body),
        node: nodeFromBody(req.body),
        settings: {
          model: req.body.model || selectedModel.displayName,
          aspectRatio,
          requestedAspectRatio: requestedAspectRatio || aspectRatio,
          resolution: req.body.resolution || "2K",
          imageSize: openAiImage.size,
          quality: openAiImage.quality,
          ...(isOpenAiImage26Model(selectedModel.displayName) ? { background: req.body.background || "auto", planningEffort: openAiImage.planningEffort } : {}),
          imagePromptCount: imagePromptUrls.length,
          imagePromptLabels: cleanReferenceLabels,
          maskedEdit: Boolean(req.body.editMaskDataUrl),
          protectedPixelsRestored: Boolean(openAiImage.maskedEdit),
          ...(req.body.characterWardrobeEdit ? { wardrobeEditMode: "full-sheet" } : {})
        },
        cost,
        remoteImage: openAiImage.remoteImage,
        localImage: output.publicPath,
        localThumbnail: output.thumbnailPublicPath,
        outputFileName: output.fileName,
        outputBytes: output.bytes,
        text: openAiImage.resultText || ""
      });

      return res.json({
        text: openAiImage.resultText || "",
        cost,
        image: {
          ...openAiImage.remoteImage,
          localUrl: output.publicPath,
          thumbnailUrl: output.thumbnailPublicPath,
          fileName: output.fileName,
          mimeType: output.mimeType
        }
      });
    }

    if (["fal-nano-banana-3", "fal-seedream-5-5"].includes(selectedModel.provider)) {
      if (!process.env.FAL_KEY) {
        return res.status(400).json({ error: "Missing FAL_KEY in .env." });
      }

      const seedream = isSeedream55Model(selectedModel.displayName);
      const nano3 = isNanoBanana3Model(selectedModel.displayName);
      const createGenerator = seedream ? createSeedream55Generator : createNanoBanana3Generator;
      const generate = createGenerator({ readLocalAsset, uploadImageInputToFal, promptWithReferenceLabels, subscribeFal, firstFalImageResult });
      const falImage = await generate({
        prompt,
        imagePromptUrls,
        imagePromptLabels,
        aspectRatio,
        resolution: req.body.resolution,
        editMaskDataUrl: req.body.editMaskDataUrl,
        thinkingLevel: req.body.thinkingLevel,
        background: req.body.background
      }, process.env.FAL_KEY);
      const output = await downloadImage(req, falImage.remoteImage.url, seedream ? "seedream-5.5" : "nano-banana-3", falImage.remoteImage.content_type || falImage.remoteImage.mimeType);
      const cost = nano3 ? nanoBanana3Cost({ resolution: falImage.resolution, referenceCount: imagePromptUrls.length, thinkingLevel: falImage.thinkingLevel }) : seedream55Cost({ resolution: falImage.resolution, aspectRatio, referenceCount: imagePromptUrls.length });

      await appendHistory({
        id: falImage.requestId || randomUUID(),
        createdAt: new Date().toISOString(),
        mediaType: "image",
        provider: "fal.ai",
        modelName: selectedModel.displayName,
        endpoint: falImage.endpoint,
        mode: imagePromptUrls.length ? "Image edit with references" : "Image generation",
        prompt,
        submittedPrompt: falImage.submittedPrompt,
        project: projectFromBody(req.body),
        node: nodeFromBody(req.body),
        settings: {
          model: req.body.model || selectedModel.displayName,
          aspectRatio,
          requestedAspectRatio: requestedAspectRatio || aspectRatio,
          resolution: falImage.resolution,
          ...(seedream ? { imageSize: falImage.size, background: req.body.background || "auto" } : {}),
          ...(nano3 ? { background: req.body.background || "auto" } : {}),
          thinkingLevel: falImage.thinkingLevel,
          imagePromptCount: imagePromptUrls.length,
          imagePromptLabels: cleanReferenceLabels
        },
        cost,
        remoteImage: falImage.remoteImage,
        localImage: output.publicPath,
        localThumbnail: output.thumbnailPublicPath,
        outputFileName: output.fileName,
        outputBytes: output.bytes,
        text: falImage.description || ""
      });

      return res.json({
        text: falImage.description || "",
        cost,
        image: {
          ...falImage.remoteImage,
          localUrl: output.publicPath,
          thumbnailUrl: output.thumbnailPublicPath,
          fileName: output.fileName,
          mimeType: output.mimeType
        }
      });
    }

    if (selectedModel.provider === "fal-nano-banana-pro") {
      if (!process.env.FAL_KEY) {
        return res.status(400).json({ error: "Missing FAL_KEY in .env." });
      }

      const falImage = await generateFalNanoBananaPro({
        prompt,
        imagePromptUrls,
        imagePromptLabels,
        aspectRatio,
        resolution: req.body.resolution
      });
      const output = await downloadImage(req, falImage.remoteImage.url, "nano-banana-pro", falImage.remoteImage.content_type || falImage.remoteImage.mimeType);
      const cost = estimateImageCost({ resolution: req.body.resolution });

      await appendHistory({
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        mediaType: "image",
        provider: "fal.ai",
        modelName: selectedModel.displayName,
        endpoint: falImage.endpoint,
        mode: imagePromptUrls.length ? "Image edit with references" : "Image generation",
        prompt,
        submittedPrompt: falImage.submittedPrompt,
        project: projectFromBody(req.body),
        node: nodeFromBody(req.body),
        settings: {
          model: req.body.model || selectedModel.displayName,
          aspectRatio,
          requestedAspectRatio: requestedAspectRatio || aspectRatio,
          resolution: falImage.resolution,
          thinkingLevel: falImage.thinkingLevel,
          imagePromptCount: imagePromptUrls.length,
          imagePromptLabels: cleanReferenceLabels
        },
        cost,
        remoteImage: falImage.remoteImage,
        localImage: output.publicPath,
        localThumbnail: output.thumbnailPublicPath,
        outputFileName: output.fileName,
        outputBytes: output.bytes,
        text: falImage.description || ""
      });

      return res.json({
        text: falImage.description || "",
        cost,
        image: {
          ...falImage.remoteImage,
          localUrl: output.publicPath,
          thumbnailUrl: output.thumbnailPublicPath,
          fileName: output.fileName,
          mimeType: output.mimeType
        }
      });
    }

    if (!process.env.GOOGLE_API_KEY) {
      return res.status(400).json({ error: "Missing GOOGLE_API_KEY in .env." });
    }

    const model = selectedModel.id;
    const imageConfig = {
      aspectRatio: normalizeGeminiImageAspectRatio(aspectRatio),
      imageSize: normalizeGeminiImageSize(req.body.resolution)
    };
    const parts = [{ text: prompt }];

    for (const [index, imagePromptUrl] of imagePromptUrls.entries()) {
      const asset = await readLocalAsset(imagePromptUrl);
      if (!asset.mimeType.startsWith("image/")) continue;
      const label = cleanImagePromptLabel(imagePromptLabels[index]);
      if (label) {
        parts.push({ text: imageReferenceLabelPrompt(label) });
      }
      parts.push({
        inlineData: {
          mimeType: asset.mimeType,
          data: asset.buffer.toString("base64")
        }
      });
    }

    const { text, inlineData, attempts } = await generateGeminiImageWithRetries({
      model,
      parts,
      imageConfig
    });

    const mimeType = inlineData.mimeType || inlineData.mime_type || "image/png";
    const extension = extensionForMime(mimeType);
    const output = await createManagedAssetTarget(req, "nano-banana-pro", extension, workflowPackageOutputDirName);
    const imageBytes = Buffer.from(inlineData.data, "base64");
    await writeFile(output.filePath, imageBytes);
    const thumbnail = await createImagePreview(req, output, "nano-banana-pro");

    const cost = estimateImageCost({ resolution: req.body.resolution });
    await appendHistory({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "image",
      provider: "Google",
      modelName: selectedModel.displayName,
      endpoint: model,
      mode: imagePromptUrls.length ? "Image generation with references" : "Image generation",
      prompt,
      submittedPrompt: prompt,
      project: projectFromBody(req.body),
      node: nodeFromBody(req.body),
      settings: {
        model: req.body.model || selectedModel.displayName,
        aspectRatio,
        requestedAspectRatio: requestedAspectRatio || aspectRatio,
        resolution: req.body.resolution || "2K",
        imageConfig,
        thinkingLevel: nanoBananaProThinkingConfig.thinkingLevel,
        attempts,
        imagePromptCount: imagePromptUrls.length,
        imagePromptLabels: cleanReferenceLabels
      },
      cost,
      localImage: output.publicPath,
      localThumbnail: thumbnail?.publicPath || "",
      outputFileName: output.fileName,
      outputBytes: imageBytes.length,
      text
    });

    res.json({
      text,
      cost,
      image: {
        localUrl: output.publicPath,
        thumbnailUrl: thumbnail?.publicPath || "",
        fileName: output.fileName,
        mimeType
      }
    });
  } catch (error) {
    sendApiError(res, error, "Image generation failed.");
  }
});

async function runAtlasImageModel(req, res, { prompt, selectedModel, imagePromptUrls, imagePromptLabels, cleanReferenceLabels, aspectRatio, requestedAspectRatio }) {
  const key = String(process.env.ATLAS_API_KEY || "").trim();
  const imageInputs = [];
  for (const [index, url] of imagePromptUrls.entries()) {
    const asset = await readLocalAsset(url);
    if (!asset.mimeType.startsWith("image/")) throw httpError(400, "Every image reference must be an image.");
    imageInputs.push({ ...asset, label: cleanImagePromptLabel(imagePromptLabels[index]) });
  }
  const result = await atlasMedia.image({ model: selectedModel.displayName, prompt, imageInputs, aspectRatio,
    resolution: req.body.resolution, quality: req.body.quality, background: req.body.background, planningEffort: req.body.planningEffort,
    editMaskInput: req.body.editMaskDataUrl ? imageDataUrlAsset(req.body.editMaskDataUrl) : null }, key);
  const output = await downloadImage(req, result.remoteImage.url, safePathSegment(selectedModel.displayName), "image/png", result.maskedEdit);
  await appendHistory({ id: result.requestId, createdAt: new Date().toISOString(), mediaType: "image",
    provider: "Atlas Cloud", modelName: selectedModel.displayName, endpoint: result.endpoint,
    mode: imageInputs.length ? "Image edit with references" : "Image generation", prompt, submittedPrompt: result.submittedPrompt,
    project: projectFromBody(req.body), node: nodeFromBody(req.body),
    settings: { model: selectedModel.displayName, aspectRatio, requestedAspectRatio, resolution: result.resolution,
      quality: result.quality, background: req.body.background, size: result.size,
      ...(result.planningEffort ? { planningEffort: result.planningEffort } : {}),
      imagePromptCount: imageInputs.length, imagePromptLabels: cleanReferenceLabels, runtimeProvider: "atlas",
      maskedEdit: Boolean(result.maskedEdit), protectedPixelsRestored: Boolean(result.maskedEdit),
      ...(req.body.characterWardrobeEdit ? { wardrobeEditMode: "full-sheet" } : {}) },
    cost: result.cost, remoteImage: result.remoteImage, localImage: output.publicPath,
    localThumbnail: output.thumbnailPublicPath, outputFileName: output.fileName, outputBytes: output.bytes, text: "" });
  return res.json({ requestId: result.requestId, endpoint: result.endpoint, provider: "Atlas Cloud", text: "", cost: result.cost,
    image: { ...result.remoteImage, localUrl: output.publicPath, thumbnailUrl: output.thumbnailPublicPath,
      fileName: output.fileName, mimeType: output.mimeType } });
}

async function runKreaImageModel(
  req,
  res,
  {
    prompt,
    selectedModel,
    imagePromptUrls,
    imagePromptLabels,
    cleanReferenceLabels,
    aspectRatio,
    requestedAspectRatio
  }
) {
  const kreaApiKey = String(process.env.KREA_API_KEY || "").trim();
  if (!kreaApiKey) {
    return res.status(400).json({ error: "Krea is disabled or its API key is missing in Settings." });
  }

  const endpoint = kreaEndpointForModel("image", selectedModel.displayName);
  if (!endpoint) {
    return res.status(400).json({ error: `${selectedModel.displayName} is not available through Krea.` });
  }

  if (isOpenAiImage26Model(selectedModel.displayName)) {
    if (String(requestedAspectRatio || "").toLowerCase() === "auto") {
      aspectRatio = openAiImage26KreaSelection({ aspectRatio }).aspectRatio;
    }
    validateOpenAiImage26KreaRequest({ model: selectedModel.displayName, resolution: req.body.resolution,
      aspectRatio, referenceCount: imagePromptUrls.length, background: req.body.background, editMaskDataUrl: req.body.editMaskDataUrl });
  }
  const submittedPrompt = promptWithReferenceLabels(
    prompt,
    imagePromptUrls.map((url, index) => ({
      url,
      label: cleanImagePromptLabel(imagePromptLabels[index])
    }))
  );
  if (isNanoBanana3Model(selectedModel.displayName)) {
    if (isAutoImageAspectRatio(requestedAspectRatio)) aspectRatio = closestAspectRatio(Number(aspectRatio.split(":")[0]) / Number(aspectRatio.split(":")[1]), nanoBanana3Ratios("krea"));
    validateNanoBanana3Request({ prompt: submittedPrompt, images: imagePromptUrls, resolution: req.body.resolution, aspectRatio,
      provider: "krea", background: req.body.background, thinkingLevel: req.body.thinkingLevel });
    for (const url of imagePromptUrls) {
      const asset = await readLocalAsset(url);
      if (!asset.mimeType?.startsWith("image/")) throw httpError(400, "Nano Banana 3 references must be images.");
    }
  }
  const referenceUrls = await Promise.all(imagePromptUrls.map((url) => uploadLocalOutputToKrea(url, kreaApiKey)));
  const resolution = normalizeKreaImageResolution(selectedModel.displayName, req.body.resolution);
  const input = buildKreaImageInput({
    modelName: selectedModel.displayName,
    prompt: submittedPrompt,
    referenceUrls,
    aspectRatio,
    resolution,
    quality: req.body.quality,
    background: req.body.background,
    thinkingLevel: req.body.thinkingLevel
  });
  const result = await runKreaGeneration({
    endpoint,
    input,
    label: selectedModel.displayName,
    apiKey: kreaApiKey
  });
  const remoteUrl = extractKreaJobResultUrl(result.job);
  if (!remoteUrl) {
    throw httpError(502, `Krea completed ${selectedModel.displayName} but returned no image URL.`, { body: result.job });
  }

  const remoteImage = {
    url: remoteUrl,
    content_type: "image/png",
    file_name: `${safePathSegment(selectedModel.displayName)}.png`
  };
  const output = await downloadImage(
    req,
    remoteUrl,
    safePathSegment(selectedModel.displayName).toLowerCase(),
    remoteImage.content_type
  );
  const cost = isOpenAiImage26Model(selectedModel.displayName) ? openAiImage26Cost({ model: selectedModel.displayName, provider: "Krea", endpoint, resolution, quality: input.quality }) : estimateKreaImageCost({
    modelName: selectedModel.displayName,
    resolution,
    aspectRatio,
    referenceCount: referenceUrls.length,
    thinkingLevel: input.thinking_level
  });
  const mode = referenceUrls.length
    ? `${selectedModel.displayName} generation with references`
    : `${selectedModel.displayName} generation`;

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "image",
    provider: "Krea",
    modelName: selectedModel.displayName,
    endpoint,
    mode,
    prompt,
    submittedPrompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: req.body.model || selectedModel.displayName,
      aspectRatio,
      requestedAspectRatio: requestedAspectRatio || aspectRatio,
      resolution,
      quality: isOpenAiImage26Model(selectedModel.displayName) ? input.quality : selectedModel.displayName === imageModelNames.openAiImage2
        ? normalizeOpenAiImage2Quality(req.body.quality)
        : undefined,
      ...(isOpenAiImage26Model(selectedModel.displayName) || isNanoBanana3Model(selectedModel.displayName) ? { background: input.background || "auto" } : {}),
      imagePromptCount: referenceUrls.length,
      imagePromptLabels: cleanReferenceLabels,
      runtimeProvider: "krea",
      ...(isNanoBanana3Model(selectedModel.displayName) ? { thinkingLevel: input.thinking_level } : {})
    },
    cost,
    remoteImage,
    localImage: output.publicPath,
    localThumbnail: output.thumbnailPublicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes,
    text: ""
  });

  return res.json({
    text: "",
    cost,
    provider: "Krea",
    image: {
      ...remoteImage,
      localUrl: output.publicPath,
      thumbnailUrl: output.thumbnailPublicPath,
      fileName: output.fileName,
      mimeType: output.mimeType
    }
  });
}

app.post("/api/node/storyboard-plan", async (req, res) => {
  try {
    const sceneDescription = String(req.body.sceneDescription || req.body.prompt || "").trim();
    if (!sceneDescription) {
      return res.status(400).json({ error: "Scene description is required." });
    }

    const directorShotList = String(req.body.directorShotList || "").trim();
    const directorFramePlan = storyboardDirectorFramePlan(directorShotList, 35);
    const requestedFrameCount = directorFramePlan.frameCount || normalizeStoryboardFrameCount(req.body.frameCount);
    requireActiveLlmProvider();
    const planned = await generateStoryboardPlanWithOpenAi({
        sceneDescription,
        frameCount: requestedFrameCount,
        useStoryboardStyle: req.body.useStoryboardStyle !== false,
        characters: Array.isArray(req.body.characters) ? req.body.characters : [],
        locations: Array.isArray(req.body.locations)
          ? req.body.locations
          : Array.isArray(req.body.sceneReferences) ? req.body.sceneReferences : [],
        props: Array.isArray(req.body.props) ? req.body.props : [],
        notes: String(req.body.notes || "").trim(),
        directorShotList
      });

    await recordStoryboardLlmUsage(planned, req.body, "Storyboard planning");
    res.json({ plan: normalizeStoryboardPlan(planned.plan, sceneDescription, requestedFrameCount), cost: planned.cost });
  } catch (error) {
    console.error(error);
    if (error.llmResult) await recordStoryboardLlmUsage({ result: error.llmResult, cost: error.cost }, req.body, "Storyboard planning (invalid response)");
    res.status(500).json({
      error: storyboardPlannerErrorMessage(error),
      cost: error.cost || null
    });
  }
});

const reviewStoryboardQc = createStoryboardQc({ readLocalAsset, review: reviewStoryboardFrameWithOpenAi });
app.post("/api/node/storyboard-qc", async (req, res) => {
  try {
    const sourceUrl = String(req.body.sourceUrl || req.body.resultUrl || "").trim();
    if (!sourceUrl) {
      return res.status(400).json({ error: "Storyboard frame URL is required." });
    }

    const qcProvider = activeLlmProvider();
    const qcInput = {
        sourceUrl,
        qcMode: req.body.qcMode === "deep" ? "deep" : "balanced",
        previousFrameUrl: String(req.body.previousFrameUrl || "").trim(),
        spatialAnchorUrl: String(req.body.spatialAnchorUrl || "").trim(),
        sceneDescription: String(req.body.sceneDescription || "").trim(),
        framePrompt: String(req.body.framePrompt || req.body.prompt || "").trim(),
        useStoryboardStyle: req.body.useStoryboardStyle !== false,
        frameNumber: req.body.frameNumber,
        shot: String(req.body.shot || "").trim(),
        angle: String(req.body.angle || "").trim(),
        notes: String(req.body.notes || "").trim(),
        characterReferences: req.body.characterReferences || []
      };
    const reviewed = qcProvider
      ? await reviewStoryboardQc(qcInput, {
          connection: { provider: qcProvider, key: activeLlmCredential(qcProvider) },
          model: `${storyboardVisionOpenAiModel}|${storyboardVisionFalModel}`,
          policy: storyboardQcReviewPrompt({ adaptiveQc: true, qcMode: qcInput.qcMode }),
          recordUsage: (value, tier) => recordStoryboardLlmUsage(value, req.body, `Storyboard QC (${tier})`)
        })
      : { qc: storyboardQcUnavailable(llmProviderUnavailableMessage({ kreaKey: process.env.KREA_API_KEY })), cost: { amountUsd: 0, currency: "USD", source: "Local fallback" } };

    res.json({ qc: reviewed.qc, cost: reviewed.cost });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: error.message || "Storyboard frame QC failed.",
      cost: error.cost || null,
      qc: storyboardQcUnavailable(error.message)
    });
  }
});

app.post("/api/node/storyboard-export-frame", async (req, res) => {
  try {
    const sourceUrl = String(req.body.sourceUrl || "").trim();
    if (!sourceUrl) {
      return res.status(400).json({ error: "Source frame URL is required." });
    }

    const source = await resolveLocalAssetPath(sourceUrl);
    const sceneName = safePathSegment(req.body.sceneName || "Scene 1");
    const frameNumber = Math.max(1, Number.parseInt(req.body.frameNumber, 10) || 1);
    const extension = path.extname(source.fileName || "") || ".png";
    const fileName = `Frame_${String(frameNumber).padStart(3, "0")}_${randomUUID()}${extension}`;
    const workflowContext = workflowPackageContextFromBody(req.body);
    let targetPath;
    let publicPath;

    if (workflowContext?.packagePath) {
      await ensureWorkflowPackageDirs(workflowContext.packagePath);
      const relativePath = path.join(workflowPackageStoryboardDirName, sceneName, fileName);
      targetPath = path.join(workflowContext.packagePath, relativePath);
      publicPath = workflowPackagePublicPath(workflowContext.id, relativePath);
    } else {
      const projectName = safePathSegment(req.body.projectName || "Untitled-node-project");
      const relativePath = path.join(workflowPackageStoryboardDirName, projectName, sceneName, fileName);
      targetPath = path.join(outputsDir, relativePath);
      publicPath = `/outputs/${relativePath.split(path.sep).map(encodeURIComponent).join("/")}`;
    }

    await mkdir(path.dirname(targetPath), { recursive: true });
    await copyFile(source.filePath, targetPath);

    res.json({
      frame: {
        localUrl: publicPath,
        fileName,
        storedFileName: publicPath,
        mimeType: mimeTypeForExtension(extension),
        mediaType: "image"
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || "Storyboard frame export failed." });
  }
});

app.post("/api/node/storyboard-export-board", async (req, res) => {
  try {
    const rawFrames = Array.isArray(req.body.frames) ? req.body.frames : [];
    const frames = rawFrames
      .map((frame, index) => ({
        number: Math.max(1, Number.parseInt(frame.number, 10) || index + 1),
        sourceUrl: String(frame.sourceUrl || frame.exportUrl || frame.resultUrl || "").trim(),
        description: String(frame.description || frame.caption || "").trim(),
        prompt: String(frame.prompt || "").trim(),
        beat: String(frame.beat || "").trim(),
        notes: String(frame.notes || "").trim(),
        shot: String(frame.shot || "").trim(),
        lens: String(frame.lens || "").trim(),
        angle: String(frame.angle || "").trim()
      }))
      .filter((frame) => frame.sourceUrl);

    if (!frames.length) {
      return res.status(400).json({ error: "No completed storyboard frames to export." });
    }

    const sceneName = safePathSegment(req.body.sceneName || "Scene 1");
    let exportFolderName = `final_boards_${timestampForFileName()}`;
    const workflowContext = workflowPackageContextFromBody(req.body);
    const includePdf = req.body.includePdf !== false;
    const includeFrames = req.body.includeFrames !== false;
    const descriptions = !includePdf || req.body.generateDescriptions === false
      ? frames.map(storyboardFrameDescriptionFallback)
      : req.body.descriptionMode === "visual"
        ? await storyboardExportVisualDescriptions({
          sceneName,
          sceneDescription: String(req.body.sceneDescription || "").trim(),
          frames
        })
        : await storyboardExportDescriptions({
          sceneName,
          sceneDescription: String(req.body.sceneDescription || "").trim(),
          frames
        });
    let targetDir;
    let publicBasePath;
    let pdfTargetPath = "";
    const exportDestinationPath = normalizeWorkflowPackagePath(req.body.exportDestinationPath);
    const requestedFramesPath = includeFrames ? normalizeWorkflowPackagePath(req.body.exportFramesPath) : "";
    const requestedPdfPath = includePdf ? normalizeWorkflowPackagePath(req.body.exportFilePath) : "";

    if (requestedPdfPath) {
      pdfTargetPath = path.extname(requestedPdfPath).toLowerCase() === ".pdf" ? requestedPdfPath : `${requestedPdfPath}.pdf`;
      targetDir = path.dirname(pdfTargetPath);
      exportFolderName = path.basename(targetDir);
      publicBasePath = "";
    } else if (requestedFramesPath) {
      targetDir = requestedFramesPath;
      exportFolderName = path.basename(targetDir);
      publicBasePath = "";
    } else if (exportDestinationPath) {
      targetDir = path.join(exportDestinationPath, exportFolderName);
      publicBasePath = "";
    } else if (workflowContext?.packagePath) {
      await ensureWorkflowPackageDirs(workflowContext.packagePath);
      const relativePath = path.join(workflowPackageStoryboardDirName, sceneName, exportFolderName);
      targetDir = path.join(workflowContext.packagePath, relativePath);
      publicBasePath = workflowPackagePublicPath(workflowContext.id, relativePath);
    } else {
      const projectName = safePathSegment(req.body.projectName || "Untitled-node-project");
      const relativePath = path.join(workflowPackageStoryboardDirName, projectName, sceneName, exportFolderName);
      targetDir = path.join(outputsDir, relativePath);
      publicBasePath = `/outputs/${relativePath.split(path.sep).map(encodeURIComponent).join("/")}`;
    }

    await mkdir(targetDir, { recursive: true });

    const exportedFrames = [];
    for (const [index, frame] of frames.entries()) {
      const source = await resolveLocalAssetPath(frame.sourceUrl);
      const extension = storyboardExportFrameExtension(source.fileName);
      const fileName = `frame_${index + 1}${extension}`;
      const targetPath = includeFrames ? path.join(targetDir, fileName) : source.filePath;
      if (includeFrames) await copyFile(source.filePath, targetPath);
      exportedFrames.push({
        ...frame,
        number: index + 1,
        sourceNumber: frame.number,
        fileName: includeFrames ? fileName : source.fileName,
        filePath: targetPath,
        localPath: includeFrames ? targetPath : "",
        localUrl: includeFrames && publicBasePath ? `${publicBasePath}/${encodeURIComponent(fileName)}` : "",
        description: descriptions[index] || storyboardFrameDescriptionFallback(frame)
      });
    }

    let pdf = null;
    if (includePdf) {
      const pdfPath = pdfTargetPath || path.join(targetDir, "storyboard_boards.pdf");
      const pdfFileName = path.basename(pdfPath);
      await writeFile(pdfPath, await createStoryboardPdf({
        title: req.body.sceneName || "Storyboard",
        sceneDescription: String(req.body.sceneDescription || "").trim(),
        aspectRatio: normalizeStoryboardAspectRatio(req.body.aspectRatio),
        frames: exportedFrames
      }));
      pdf = {
        fileName: pdfFileName,
        localPath: pdfPath,
        localUrl: publicBasePath ? `${publicBasePath}/${encodeURIComponent(pdfFileName)}` : "",
        mimeType: "application/pdf"
      };
    }

    res.json({
      export: {
        folderName: exportFolderName,
        folderPath: targetDir,
        publicPath: publicBasePath,
        frameCount: exportedFrames.length,
        frames: includeFrames ? exportedFrames.map(({ filePath: _filePath, ...frame }) => frame) : [],
        pdf
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || "Storyboard board export failed." });
  }
});

async function runSam3ImageSegmentation(req, res, { prompt, imagePromptUrls, imagePromptLabels }) {
  if (!process.env.FAL_KEY) {
    return res.status(400).json({ error: "Missing FAL_KEY in .env." });
  }

  const imageUrl = firstLocalOutput(imagePromptUrls);
  if (!imageUrl) {
    return res.status(400).json({ error: "SAM 3 Image requires a connected image." });
  }

  const endpoint = "fal-ai/sam-3/image";
  const input = {
    image_url: await uploadLocalOutputToFal(imageUrl),
    prompt,
    apply_mask: true,
    output_format: "png",
    return_multiple_masks: true,
    max_masks: 3,
    include_scores: true,
    include_boxes: true
  };

  const result = await subscribeFal(endpoint, { input, logs: true });
  const remoteImage = firstFalImageResult(result?.data);

  if (!remoteImage?.url && Array.isArray(result?.data?.masks) && !result.data.masks.length) {
    return res.status(422).json({
      error: "SAM 3 Image did not find a matching segment. Try naming a visible object in the image, like helmet, face, person, or robot.",
      raw: result?.data
    });
  }

  if (!remoteImage?.url) {
    return res.status(502).json({ error: "Fal returned no segmentation image URL.", raw: result?.data });
  }

  const output = await downloadImage(req, remoteImage.url, "sam-3-image-segmentation", remoteImage.content_type || remoteImage.mimeType);
  const returnedMaskCount = Array.isArray(result?.data?.masks) ? result.data.masks.length : 0;
  const maskCount = returnedMaskCount || 1;
  const text = `Segmented ${maskCount} ${maskCount === 1 ? "mask" : "masks"}.`;
  const cost = estimateSam3ImageCost({ endpoint });

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "image",
    provider: "fal.ai",
    modelName: "SAM 3 Image",
    endpoint,
    mode: "SAM 3 image segmentation",
    prompt,
    submittedPrompt: prompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: req.body.model || "SAM 3 Image",
      imageCount: 1,
      imagePromptLabel: cleanImagePromptLabel(imagePromptLabels[0]),
      applyMask: input.apply_mask,
      outputFormat: input.output_format,
      includeScores: input.include_scores,
      includeBoxes: input.include_boxes,
      maskCount
    },
    cost,
    remoteImage,
    remoteMasks: result?.data?.masks || [],
    metadata: result?.data?.metadata || [],
    scores: result?.data?.scores || [],
    boxes: result?.data?.boxes || [],
    localImage: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes,
    text
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: "SAM 3 Image",
    text,
    cost,
    image: {
      ...remoteImage,
      label: "SAM 3 Image",
      localUrl: output.publicPath,
      fileName: output.fileName,
      mimeType: output.mimeType
    }
  });
}

app.post("/api/node/utility-image", async (req, res) => {
  try {
    const selectedModel = resolveUtilityImageModel(req.body.model);
    if (selectedModel.provider === "local-color-id-matte") {
      return res.status(400).json({ error: "Color ID Matte is generated locally from the picker." });
    }

    if (!process.env.FAL_KEY) {
      return res.status(400).json({
        error: `${selectedModel.displayName} is a Fal-only utility and needs an enabled Fal API key in Settings. Krea does not expose this utility model.`
      });
    }

    const imageUrl = firstLocalOutput(req.body.imageUrls);
    if (!imageUrl) {
      return res.status(400).json({ error: `${selectedModel.displayName} requires a connected image.` });
    }

    if (selectedModel.provider === "fal-dwpose") {
      return runDwposeUtilityImage(req, res, { imageUrl, selectedModel });
    }

    if (selectedModel.provider === "fal-depth-anything") {
      return runDepthAnythingUtilityImage(req, res, { imageUrl, selectedModel });
    }

    if (selectedModel.provider === "fal-patina") {
      return runPatinaUtilityImage(req, res, { imageUrl, selectedModel });
    }

    if (selectedModel.provider === "fal-birefnet-image") {
      return runBirefnetUtilityImage(req, res, { imageUrl, selectedModel });
    }

    if (selectedModel.provider === "fal-sam3-image") {
      const prompt = String(req.body.prompt || "").trim();
      if (!prompt) {
        return res.status(400).json({ error: "SAM 3 Image requires a segmentation prompt." });
      }

      return runSam3ImageSegmentation(req, res, {
        prompt,
        imagePromptUrls: [imageUrl],
        imagePromptLabels: ["Utility image"]
      });
    }

    return res.status(400).json({ error: "Unsupported Utility image model." });
  } catch (error) {
    console.error(error);
    sendApiError(res, error, "Utility image failed.");
  }
});

async function subscribeToFalWithTimeout(endpoint, input, label, timeoutMs = falUtilityImageTimeoutMs) {
  let timeoutId;
  try {
    return await Promise.race([
      subscribeFal(endpoint, { input, logs: true }),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          const error = new Error(`${label} timed out waiting for Fal. Try again in a moment.`);
          error.statusCode = 504;
          reject(error);
        }, timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function runDwposeUtilityImage(req, res, { imageUrl, selectedModel }) {
  const endpoint = selectedModel.id;
  const drawMode = normalizeChoice(req.body.dwposeDrawMode, ["full-pose", "body-pose", "face-pose", "hand-pose", "face-hand-mask", "face-mask", "hand-mask"], "body-pose");
  const input = {
    image_url: await uploadLocalOutputToFal(imageUrl),
    draw_mode: drawMode
  };

  const result = await subscribeToFalWithTimeout(endpoint, input, selectedModel.displayName);
  const remoteImage = firstFalImageResult(result?.data);

  if (!remoteImage?.url) {
    return res.status(502).json({ error: "Fal returned no DWPose image URL.", raw: result?.data });
  }

  const output = await downloadImage(req, remoteImage.url, "dwpose", remoteImage.content_type || remoteImage.mimeType);
  const cost = estimateFalImageUtilityCost({
    endpoint,
    mediaType: "image",
    amountUsd: costFromTiming(result, dwposeCostPerComputeSecond),
    unitRateUsd: dwposeCostPerComputeSecond,
    units: falTimingSeconds(result),
    unit: "compute second",
    pricingBasis: "DWPose fal.ai image utility estimate at $0.0006 per compute second"
  });
  const text = `DWPose ${drawMode.replace(/-/g, " ")} map.`;

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "image",
    provider: "fal.ai",
    modelName: selectedModel.displayName,
    endpoint,
    mode: "DWPose image pose preprocessor",
    prompt: text,
    submittedPrompt: text,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: selectedModel.displayName,
      drawMode,
      sourceImageCount: 1
    },
    cost,
    remoteImage,
    localImage: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes,
    text
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedModel.displayName,
    text,
    cost,
    image: {
      ...remoteImage,
      label: selectedModel.displayName,
      localUrl: output.publicPath,
      fileName: output.fileName,
      mimeType: output.mimeType
    },
    images: [
      {
        ...remoteImage,
        label: selectedModel.displayName,
        localUrl: output.publicPath,
        fileName: output.fileName,
        mimeType: output.mimeType
      }
    ]
  });
}

async function runDepthAnythingUtilityImage(req, res, { imageUrl, selectedModel }) {
  const endpoint = selectedModel.id;
  const input = {
    image_url: await uploadLocalOutputToFal(imageUrl)
  };

  const result = await subscribeToFalWithTimeout(endpoint, input, selectedModel.displayName);
  const remoteImage = firstFalImageResult(result?.data);

  if (!remoteImage?.url) {
    return res.status(502).json({ error: "Fal returned no Depth Anything image URL.", raw: result?.data });
  }

  const output = await downloadImage(req, remoteImage.url, "depth-anything", remoteImage.content_type || remoteImage.mimeType);
  const cost = estimateFalImageUtilityCost({
    endpoint,
    mediaType: "image",
    amountUsd: 0,
    unitRateUsd: 0,
    units: falTimingSeconds(result) || 0,
    unit: "compute second",
    pricingBasis: "Depth Anything v2 fal.ai image preprocessor listed at $0 per compute second"
  });
  const text = "Depth Anything v2 map.";

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "image",
    provider: "fal.ai",
    modelName: selectedModel.displayName,
    endpoint,
    mode: "Depth Anything image depth preprocessor",
    prompt: text,
    submittedPrompt: text,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: selectedModel.displayName,
      sourceImageCount: 1
    },
    cost,
    remoteImage,
    localImage: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes,
    text
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedModel.displayName,
    text,
    cost,
    image: {
      ...remoteImage,
      label: selectedModel.displayName,
      localUrl: output.publicPath,
      fileName: output.fileName,
      mimeType: output.mimeType
    },
    images: [
      {
        ...remoteImage,
        label: selectedModel.displayName,
        localUrl: output.publicPath,
        fileName: output.fileName,
        mimeType: output.mimeType
      }
    ]
  });
}

async function runPatinaUtilityImage(req, res, { imageUrl, selectedModel }) {
  const endpoint = selectedModel.id;
  const maps = normalizePatinaMaps(req.body.patinaMaps);
  const input = {
    image_url: await uploadLocalOutputToFal(imageUrl),
    maps,
    enable_safety_checker: true,
    output_format: normalizeChoice(req.body.patinaOutputFormat, ["jpeg", "png", "webp"], "png")
  };
  const seed = optionalInteger(req.body.patinaSeed);
  if (seed !== undefined) input.seed = seed;

  const result = await subscribeToFalWithTimeout(endpoint, input, selectedModel.displayName);
  const remoteImages = falImageResults(result?.data);

  if (!remoteImages.length) {
    return res.status(502).json({ error: "Fal returned no Patina map image URLs.", raw: result?.data });
  }

  const outputs = [];
  for (const [index, remoteImage] of remoteImages.entries()) {
    const mapType = normalizePatinaMapId(remoteImage.map_type || maps[index]) || `map-${index + 1}`;
    const output = await downloadImage(req, remoteImage.url, `patina-${mapType}`, remoteImage.content_type || remoteImage.mimeType);
    outputs.push({
      remoteImage,
      output,
      mapType,
      label: `Patina ${formatPatinaMapLabel(mapType)}`
    });
  }

  const cost = estimatePatinaCost({ endpoint, maps, image: remoteImages[0] });
  const text = `Patina ${outputs.map((item) => formatPatinaMapLabel(item.mapType)).join(", ")} maps.`;
  const outputBytes = outputs.reduce((sum, item) => sum + item.output.bytes, 0);

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "image",
    provider: "fal.ai",
    modelName: selectedModel.displayName,
    endpoint,
    mode: "Patina image PBR map preprocessor",
    prompt: text,
    submittedPrompt: text,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: selectedModel.displayName,
      maps,
      outputFormat: input.output_format,
      seed: result?.data?.seed ?? input.seed ?? null,
      sourceImageCount: 1
    },
    cost,
    remoteImage: remoteImages[0],
    remoteImages,
    localImage: outputs[0].output.publicPath,
    localImages: outputs.map((item) => item.output.publicPath),
    outputFileName: outputs[0].output.fileName,
    outputBytes,
    text
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedModel.displayName,
    text,
    seed: result?.data?.seed ?? input.seed,
    cost,
    image: {
      ...outputs[0].remoteImage,
      label: outputs[0].label,
      localUrl: outputs[0].output.publicPath,
      fileName: outputs[0].output.fileName,
      mimeType: outputs[0].output.mimeType
    },
    images: outputs.map(({ remoteImage, output, label, mapType }) => ({
      ...remoteImage,
      label,
      mapType,
      localUrl: output.publicPath,
      fileName: output.fileName,
      mimeType: output.mimeType
    }))
  });
}

async function runBirefnetUtilityImage(req, res, { imageUrl, selectedModel }) {
  const endpoint = selectedModel.id;
  const options = req.body.birefnet || {};
  const input = {
    image_url: await uploadLocalOutputToFal(imageUrl),
    model: normalizeChoice(options.model, birefnetModelOptions, "General Use (Light)"),
    operating_resolution: normalizeChoice(options.operatingResolution, birefnetResolutionOptions, "1024x1024"),
    output_mask: Boolean(options.outputMask),
    refine_foreground: options.refineForeground !== false,
    output_format: normalizeChoice(options.outputFormat, ["webp", "png", "gif"], "png"),
    mask_only: Boolean(options.maskOnly)
  };

  const result = await subscribeToFalWithTimeout(endpoint, input, selectedModel.displayName);
  const remoteImage = firstFalImageResult(result?.data);
  const remoteMask = normalizeFalFile(result?.data?.mask_image);

  if (!remoteImage?.url) {
    return res.status(502).json({ error: "Fal returned no BiRefNet image URL.", raw: result?.data });
  }

  const output = await downloadImage(req, remoteImage.url, "birefnet-image", remoteImage.content_type || remoteImage.mimeType);
  const images = [
    {
      remoteImage,
      output,
      label: input.mask_only ? "BiRefNet Mask" : "BiRefNet Image"
    }
  ];

  if (input.output_mask && remoteMask?.url && remoteMask.url !== remoteImage.url) {
    const maskOutput = await downloadImage(req, remoteMask.url, "birefnet-mask", remoteMask.content_type || remoteMask.mimeType);
    images.push({
      remoteImage: remoteMask,
      output: maskOutput,
      label: "BiRefNet Mask"
    });
  }

  const cost = estimateFalImageUtilityCost({
    endpoint,
    mediaType: "image",
    amountUsd: 0,
    unitRateUsd: 0,
    units: falTimingSeconds(result) || 0,
    unit: "compute second",
    pricingBasis: "BiRefNet v2 fal.ai image background removal listed at $0 per compute second"
  });
  const text = input.mask_only ? "BiRefNet segmentation mask." : "BiRefNet background removed image.";
  const outputBytes = images.reduce((sum, item) => sum + item.output.bytes, 0);

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "image",
    provider: "fal.ai",
    modelName: selectedModel.displayName,
    endpoint,
    mode: "BiRefNet image background removal",
    prompt: text,
    submittedPrompt: text,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: input.model,
      operatingResolution: input.operating_resolution,
      outputMask: input.output_mask,
      refineForeground: input.refine_foreground,
      outputFormat: input.output_format,
      maskOnly: input.mask_only,
      sourceImageCount: 1
    },
    cost,
    remoteImage,
    localImage: output.publicPath,
    outputFileName: output.fileName,
    outputBytes,
    text
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedModel.displayName,
    text,
    cost,
    image: {
      ...remoteImage,
      label: images[0].label,
      localUrl: output.publicPath,
      fileName: output.fileName,
      mimeType: output.mimeType
    },
    images: images.map(({ remoteImage, output, label }) => ({
      ...remoteImage,
      label,
      localUrl: output.publicPath,
      fileName: output.fileName,
      mimeType: output.mimeType
    }))
  });
}

app.post("/api/node/utility-video", async (req, res) => {
  try {
    if (req.body.model === "Video Outpaint") return await runVideoOutpaint(req, res);
    const selectedVideoModel = resolveUtilityVideoModel(req.body.model);
    const prompt = String(req.body.prompt || "").trim();
    const referenceImageUrls = Array.isArray(req.body.referenceImageUrls) ? req.body.referenceImageUrls.filter(isLocalAssetUrl) : [];
    const referenceVideoUrls = Array.isArray(req.body.referenceVideoUrls) ? req.body.referenceVideoUrls.filter(isLocalAssetUrl) : [];
    const maskVideoUrls = Array.isArray(req.body.maskVideoUrls) ? req.body.maskVideoUrls.filter(isLocalAssetUrl) : [];

    if (selectedVideoModel.provider === "local-extract-frame") {
      return runExtractFrameUtilityVideo(req, res, {
        referenceVideoUrls,
        selectedVideoModel
      });
    }

    if (selectedVideoModel.provider === "local-color-id-video-matte") {
      return runColorIdMatteUtilityVideo(req, res, {
        referenceVideoUrls,
        selectedVideoModel
      });
    }

    if (selectedVideoModel.provider === "local-composite-video") {
      return runCompositeUtilityVideo(req, res, {
        referenceVideoUrls,
        maskVideoUrls,
        selectedVideoModel
      });
    }

    const kreaUtilitySupported =
      selectedVideoModel.provider === "fal-topaz-video-upscaler" &&
      Boolean(process.env.KREA_API_KEY);
    if (!process.env.FAL_KEY && !kreaUtilitySupported) {
      return res.status(400).json({
        error: `${selectedVideoModel.displayName} is a Fal-only utility and needs an enabled Fal API key in Settings. Krea does not expose this utility model.`
      });
    }

    if (!prompt && selectedVideoModel.requiresPrompt) {
      return res.status(400).json({ error: `${selectedVideoModel.displayName} requires a prompt.` });
    }

    if (selectedVideoModel.provider === "fal-sam3-video") {
      return runSam3VideoSegmentation(req, res, {
        prompt,
        referenceVideoUrls
      });
    }

    if (selectedVideoModel.provider === "fal-void-video-inpainting") {
      return runVoidVideoInpaintingUtility(req, res, {
        prompt,
        referenceVideoUrls,
        maskVideoUrls,
        selectedVideoModel
      });
    }

    if (selectedVideoModel.provider === "fal-wan-vace-mask-to-video") {
      return runWanVaceMaskToVideoUtility(req, res, {
        prompt,
        referenceImageUrls,
        referenceVideoUrls,
        maskVideoUrls,
        selectedVideoModel
      });
    }

    if (selectedVideoModel.provider === "fal-wan-vace-inpainting") {
      return runWanVaceInpaintingUtility(req, res, {
        prompt,
        referenceImageUrls,
        referenceVideoUrls,
        maskVideoUrls,
        selectedVideoModel
      });
    }

    if (selectedVideoModel.provider === "fal-birefnet-video") {
      return runBirefnetUtilityVideo(req, res, {
        referenceVideoUrls,
        selectedVideoModel
      });
    }

    if (selectedVideoModel.provider === "fal-rife-video") {
      return runRifeVideoInterpolation(req, res, {
        referenceVideoUrls,
        selectedVideoModel
      });
    }

    if (selectedVideoModel.provider === "fal-bytedance-video-upscaler") {
      return runBytedanceVideoUpscaler(req, res, {
        referenceVideoUrls,
        selectedVideoModel
      });
    }

    if (selectedVideoModel.provider === "fal-topaz-video-upscaler") {
      return runTopazVideoUpscaler(req, res, {
        referenceVideoUrls,
        selectedVideoModel
      });
    }

    if (selectedVideoModel.provider === "fal-wan-fun-control") {
      return runWanFunControlVideo(req, res, {
        prompt,
        referenceImageUrls,
        referenceVideoUrls
      });
    }

    return res.status(400).json({ error: "Unsupported Utility video model." });
  } catch (error) {
    console.error(error);
    sendApiError(res, error, "Utility video failed.");
  }
});

app.post("/api/node/qwen-camera-edit", async (req, res) => {
  try {
    if (!process.env.FAL_KEY) {
      return res.status(400).json({ error: "Missing FAL_KEY in .env." });
    }

    const imageUrl = firstLocalOutput(req.body.imageUrls);
    if (!imageUrl) {
      return res.status(400).json({ error: "Qwen Camera Edit requires a connected image." });
    }

    const endpoint = "fal-ai/qwen-image-edit-2511-multiple-angles";
    const input = {
      image_urls: [await uploadLocalOutputToFal(imageUrl)],
      horizontal_angle: clampNumber(req.body.horizontalAngle, 0, 360, 90),
      vertical_angle: clampNumber(req.body.verticalAngle, -30, 90, 0),
      zoom: clampNumber(req.body.zoom, 0, 10, 5),
      additional_prompt: String(req.body.additionalPrompt || "").trim(),
      lora_scale: clampNumber(req.body.loraScale, 0, 2, 1),
      guidance_scale: clampNumber(req.body.guidanceScale, 1, 12, 4.5),
      num_inference_steps: clampInteger(req.body.numInferenceSteps, 1, 60, 28),
      acceleration: "regular",
      output_format: "png",
      num_images: 1,
      enable_safety_checker: true
    };

    const result = await subscribeFal(endpoint, { input, logs: true });
    const remoteImage = firstFalImageResult(result?.data);

    if (!remoteImage?.url) {
      return res.status(502).json({ error: "Fal returned no Qwen camera image URL.", raw: result?.data });
    }

    const output = await downloadImage(req, remoteImage.url, "qwen-camera-edit", remoteImage.content_type || remoteImage.mimeType);
    const prompt = result?.data?.prompt || qwenCameraPromptLabel(input);
    const cost = estimateQwenCameraEditCost({ endpoint, image: remoteImage });

    await appendHistory({
      id: result.requestId || randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "image",
      provider: "fal.ai",
      modelName: "Qwen Image Edit 2511 Multiple Angles",
      endpoint,
      mode: "3D camera angle image edit",
      prompt,
      submittedPrompt: prompt,
      project: projectFromBody(req.body),
      node: nodeFromBody(req.body),
      settings: {
        horizontalAngle: input.horizontal_angle,
        verticalAngle: input.vertical_angle,
        zoom: input.zoom,
        additionalPrompt: input.additional_prompt,
        loraScale: input.lora_scale,
        guidanceScale: input.guidance_scale,
        numInferenceSteps: input.num_inference_steps,
        acceleration: input.acceleration,
        outputFormat: input.output_format,
        sourceImageCount: 1,
        seed: result?.data?.seed ?? null
      },
      cost,
      remoteImage,
      localImage: output.publicPath,
      outputFileName: output.fileName,
      outputBytes: output.bytes,
      text: prompt
    });

    return res.json({
      requestId: result.requestId,
      endpoint,
      prompt,
      seed: result?.data?.seed,
      cost,
      image: {
        ...remoteImage,
        localUrl: output.publicPath,
        fileName: output.fileName,
        mimeType: output.mimeType
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || "Qwen camera edit failed." });
  }
});

async function runExtractFrameUtilityVideo(req, res, { referenceVideoUrls }) {
  const sourceVideoUrl = referenceVideoUrls.at(-1);
  if (!sourceVideoUrl) {
    return res.status(400).json({ error: "Extract Frame requires a connected video." });
  }

  return res.json(await createExtractFrameResult({ body: req.body, sourceVideoUrl }));
}

async function runColorIdMatteUtilityVideo(req, res, { referenceVideoUrls }) {
  const sourceVideoUrl = referenceVideoUrls.at(-1);
  if (!sourceVideoUrl) {
    return res.status(400).json({ error: "Color ID Matte requires a connected video." });
  }

  return res.json(await createColorIdMatteVideoResult({ body: req.body, sourceVideoUrl }));
}

async function runCompositeUtilityVideo(req, res, { referenceVideoUrls, maskVideoUrls }) {
  if (referenceVideoUrls.length < 2) {
    return res.status(400).json({ error: "Composite Video requires a base video and a layer video connected to Video." });
  }

  const maskVideoUrl = firstLocalOutput(maskVideoUrls);
  if (!maskVideoUrl) {
    return res.status(400).json({ error: "Composite Video requires a connected mask video." });
  }

  return res.json(
    await createCompositeVideoResult({
      body: req.body,
      baseVideoUrl: firstLocalOutput(referenceVideoUrls),
      layerVideoUrl: firstLocalOutput(referenceVideoUrls.slice(-1)),
      maskVideoUrl
    })
  );
}

const seedanceDrafts = createSeedanceDraftStore({
  directory: path.join(dataDir, "seedance-drafts"),
  getKey: provider => ({ atlas: process.env.ATLAS_API_KEY, krea: process.env.KREA_API_KEY, fal: process.env.FAL_KEY })[provider],
  createClient: (credentials, endpoint) => createSingleSubmissionFalClient({ credentials, endpoint, model: "Seedance 2.5 draft completion" }),
  atlasClient: createAtlasClient({ onProgress: job => console.info("Atlas Cloud draft completion", job) }),
  kreaClient: {
    submit: options => submitKreaGeneration({ ...options, label: "Seedance 2.5 draft completion" }),
    waitForResult: ({ requestId, apiKey }) => waitForKreaJob(requestId, "Seedance 2.5 draft completion", apiKey, { waitUntilTerminal: true })
  },
  download: (req, url, options) => downloadVideo(req, url, "draft-complete", options),
  history: item => appendHistory(item, { deduplicate: true })
});
registerSeedanceDraftRoutes(app, { store: seedanceDrafts, sendApiError });

const videoReferenceDependencies = {
  isLocalAssetUrl,
  inspectAsset: async (url, kind) => {
    const { filePath, fileName } = await resolveLocalAssetPath(url);
    const info = await stat(filePath);
    const metadata = kind === "image" ? await sharp(filePath).metadata() : await probeVideoFile(filePath);
    return { ...metadata, bytes: info.size, mimeType: mimeForExtension(path.extname(fileName).toLowerCase()) };
  },
  uploadToFal: uploadLocalOutputToFal,
  uploadToKrea: uploadLocalOutputToKrea,
  uploadToAtlas: async (url, key) => atlasClient.upload(await readLocalAsset(url), key),
  subscribeFal,
  runKreaGeneration,
  runAtlasGeneration: options => atlasClient.generate(options),
  quoteAtlasInput: (input, key) => providerPricing.atlasInput(input, key),
  readFalCharge: (requestId, endpoint, key) => providerPricing.falCharge(requestId, endpoint, key)
};
const generateKling4 = createKling4Generator(videoReferenceDependencies);
const generateHappyWan = createHappyWanGenerator(videoReferenceDependencies);

app.post("/api/node/generate-video", (req, res) => handleVideoGeneration(req, res));
async function handleVideoGeneration(req, res, outpaint = null) {
  try {
    const prompt = String(req.body.prompt || "").trim();
    if (!prompt) {
      return res.status(400).json({ error: "Prompt is required." });
    }

    const selectedVideoModel = resolveVideoModel(req.body.model);
    const draftRequested = req.body.seedanceDraft;
    const draftProvider = resolveSeedanceRuntimeProvider({ falKey: process.env.FAL_KEY, kreaKey: process.env.KREA_API_KEY }) || (atlasMediaEnabled() ? "atlas" : "");
    const draftKey = String(({ fal: process.env.FAL_KEY, atlas: process.env.ATLAS_API_KEY, krea: process.env.KREA_API_KEY })[draftProvider] || "").trim();
    const draftMode = draftRequested === undefined ? false : validateSeedanceDraft({ model: selectedVideoModel.displayName,
      seedanceDraft: draftRequested, provider: draftProvider });
    const draftStartedAt = Date.now();
    const editing = validateSeedance25Task({ model: selectedVideoModel.displayName, seedanceTask: req.body.seedanceTask,
      videos: req.body.referenceVideoUrls, startFrames: req.body.startFrameUrls, endFrames: req.body.endFrameUrls,
      filmDirector: req.body.filmDirector });
    if (editing && !isLocalAssetUrl(req.body.referenceVideoUrls[0])) throw httpError(400, "Edit Existing Video requires a managed local source video.");
    if (editing) {
      for (const [field, limit] of [["referenceImageUrls", seedance25ReferenceLimits.images], ["referenceAudioUrls", seedance25ReferenceLimits.audio]]) {
        const values = req.body[field] ?? [];
        if (!Array.isArray(values) || values.length > limit || values.some((url) => !isLocalAssetUrl(url))) {
          throw httpError(400, `Edit Existing Video requires valid local ${field} within the ${limit}-file limit. No references have been discarded.`);
        }
      }
    }

    if (filmDirectorUsesMusic(req.body.filmDirector?.approach, [req.body.filmDirector?.musicReference])) {
      const audioInputs = (Array.isArray(req.body.referenceAudioUrls) ? req.body.referenceAudioUrls : []).filter(isLocalAssetUrl).map((url) => ({ url }));
      const musicError = filmDirectorMusicVideoError({ approach: req.body.filmDirector.approach, audioInputs, videoModel: selectedVideoModel.displayName });
      if (musicError) return res.status(400).json({ error: musicError });
      if (!audioInputs.length) return res.status(400).json({ error: "The Director music track is missing from the video request. Reconnect the track before generating." });
      if (firstLocalOutput(req.body.startFrameUrls) || firstLocalOutput(req.body.endFrameUrls)) return res.status(400).json({ error: "Director music requires reference-to-video. Move start/end images to Reference Images so the music track is not ignored." });
      req.body.generateAudio = true;
    }

    if (selectedVideoModel.provider === "disabled") {
      return res.status(400).json({ error: `${selectedVideoModel.displayName} is temporarily disabled.` });
    }

    if (atlasMediaEnabled() && !supportsAtlasVideoModel(selectedVideoModel.displayName)) {
      throw httpError(400, `${selectedVideoModel.displayName} is not supported by NewtNode's Atlas Cloud integration. Enable Fal or Krea for this model.`);
    }

    if (
      selectedVideoModel.provider !== "fal-seedance" &&
      !process.env.FAL_KEY &&
      !atlasMediaEnabled() &&
      !(process.env.KREA_API_KEY && supportsKreaModel("video", selectedVideoModel.displayName))
    ) {
      return res.status(400).json({
        error: `${selectedVideoModel.displayName} is not available through Krea and needs an enabled Fal API key in Settings.`
      });
    }

    if (selectedVideoModel.provider === "fal-kling-4") {
      return await runKling4Video(req, res, { prompt });
    }
    if (selectedVideoModel.provider === "happywan") {
      return await runHappyWanVideo(req, res, { prompt });
    }

    if (selectedVideoModel.provider === "fal-kling-o3-pro") {
      return runKlingO3Video(req, res, { prompt, selectedVideoModel, variant: "pro" });
    }

    if (selectedVideoModel.provider === "fal-kling-o3-4k") {
      return runKlingO3Video(req, res, { prompt, selectedVideoModel, variant: "4k" });
    }

    if (selectedVideoModel.provider === "fal-minimax-h3") {
      return await runMiniMaxH3Video(req, res, { prompt, selectedVideoModel });
    }

    if (selectedVideoModel.provider === "fal-wan-fun-control") {
      return runWanFunControlVideo(req, res, {
        prompt,
        referenceImageUrls: Array.isArray(req.body.referenceImageUrls) ? req.body.referenceImageUrls.filter(isLocalAssetUrl) : [],
        referenceVideoUrls: Array.isArray(req.body.referenceVideoUrls) ? req.body.referenceVideoUrls.filter(isLocalAssetUrl) : []
      });
    }

    if (selectedVideoModel.provider === "fal-sam3-video") {
      return runSam3VideoSegmentation(req, res, {
        prompt,
        referenceVideoUrls: Array.isArray(req.body.referenceVideoUrls) ? req.body.referenceVideoUrls.filter(isLocalAssetUrl) : []
      });
    }

    const seedance25 = isSeedance25Model(selectedVideoModel.displayName);
    const imageReferenceLimit = seedance25 ? seedance25ImageReferenceLimit : seedanceImageReferenceLimit;
    const videoReferenceLimit = seedance25 ? seedance25ReferenceLimits.videos : 3;
    const audioReferenceLimit = seedance25 ? seedance25ReferenceLimits.audio : 3;
    const startFrameUrl = firstLocalOutput(req.body.startFrameUrls);
    const endFrameUrl = firstLocalOutput(req.body.endFrameUrls);
    const filmDirector = req.body.filmDirector && typeof req.body.filmDirector === "object" ? req.body.filmDirector : null;
    const directorReferences = filterFilmDirectorReferencesForOutput(
      filmDirector?.references,
      filmDirector?.finalPrompt || prompt
    );
    const mergedReferenceImages = mergeSeedanceDirectorReferences({
      directUrls: Array.isArray(req.body.referenceImageUrls) ? req.body.referenceImageUrls : [],
      directLabels: Array.isArray(req.body.referenceImageLabels) ? req.body.referenceImageLabels : [],
      directorReferences,
      limit: atlasMediaEnabled() ? Number.MAX_SAFE_INTEGER : imageReferenceLimit
    });
    const referenceImages = mergedReferenceImages.urls
      .map((url, index) => ({ url, label: mergedReferenceImages.labels[index] }))
      .filter(({ url }) => isLocalAssetUrl(url));
    const referenceImageUrls = referenceImages.map(({ url }) => url);
    const referenceImageNames = normalizeReferenceNames(referenceImages.map(({ label }) => label), referenceImageUrls.length);
    const rawReferenceVideoUrls = Array.isArray(req.body.referenceVideoUrls) ? req.body.referenceVideoUrls : [];
    const rawReferenceVideoLabels = Array.isArray(req.body.referenceVideoLabels) ? req.body.referenceVideoLabels : [];
    const referenceVideos = rawReferenceVideoUrls
      .map((url, index) => ({ url, label: rawReferenceVideoLabels[index] }))
      .filter(({ url }) => isLocalAssetUrl(url))
      .slice(0, atlasMediaEnabled() ? undefined : videoReferenceLimit);
    const referenceVideoUrls = referenceVideos.map(({ url }) => url);
    const referenceVideoNames = normalizeReferenceNames(referenceVideos.map(({ label }) => label), referenceVideoUrls.length, "Video");
    const referenceAudioUrls = Array.isArray(req.body.referenceAudioUrls)
      ? req.body.referenceAudioUrls.filter(isLocalAssetUrl).slice(0, atlasMediaEnabled() ? undefined : audioReferenceLimit)
      : [];
    const referenceAudioNames = normalizeReferenceNames(referenceAudioUrls.map((url) => req.body.referenceAudioLabels?.[req.body.referenceAudioUrls.indexOf(url)]), referenceAudioUrls.length, "Audio");
    const seedanceResolutionOptions = ["480p", "720p", "1080p", "4k"];
    const resolution = draftMode ? "480p" : seedance25
      ? normalizeSeedance25Resolution(req.body.resolution)
      : normalizeChoice(req.body.resolution, seedanceResolutionOptions, "720p");
    const duration = editing ? "auto" : seedance25 ? normalizeSeedance25Duration(req.body.duration) : normalizeDuration(req.body.duration);
    const aspectRatio = editing ? "auto" : seedance25 ? normalizeSeedance25AspectRatio(req.body.aspectRatio) : normalizeAspectRatio(req.body.aspectRatio);
    const generateAudio = normalizeVideoGenerateAudio(req.body.generateAudio);
    const runtimeProvider = outpaint?.provider || (draftMode ? draftProvider : resolveSeedanceRuntimeProvider({
      falKey: process.env.FAL_KEY,
      kreaKey: process.env.KREA_API_KEY
    }) || (atlasMediaEnabled() ? "atlas" : ""));
    if (!runtimeProvider) {
      return res.status(400).json({ error: "Seedance needs an enabled Fal, Krea, or Atlas Cloud API key in Settings." });
    }
    let sourceDurationSeconds = null;
    if (editing) {
      validateSeedance25Task({ model: selectedVideoModel.displayName, seedanceTask: "edit", provider: runtimeProvider, videos: referenceVideoUrls });
      const source = await resolveLocalAssetPath(referenceVideoUrls[0]);
      sourceDurationSeconds = validateSeedance25EditDuration((await probeVideoFile(source.filePath)).duration);
    }
    const kreaApiKey = runtimeProvider === "krea" ? draftMode ? draftKey : String(process.env.KREA_API_KEY || "").trim() : "";
    const atlasApiKey = runtimeProvider === "atlas" ? outpaint?.apiKey || (draftMode ? draftKey : String(process.env.ATLAS_API_KEY || "").trim()) : "";

    let routeKind = "text-to-video";
    if (startFrameUrl) {
      routeKind = "image-to-video";
    } else if (referenceImageUrls.length || referenceVideoUrls.length || referenceAudioUrls.length) {
      routeKind = "reference-to-video";
    }

    let submittedPrompt =
      routeKind === "reference-to-video"
        ? rewriteSeedanceReferenceMentions(prompt, {
            imageNames: referenceImageNames,
            videoNames: referenceVideoNames,
            audioNames: referenceAudioNames
          })
        : prompt;
    if (seedance25) validateSeedance25ReferenceTags(submittedPrompt, { images: referenceImageUrls.length, videos: referenceVideoUrls.length, audio: referenceAudioUrls.length });
    let endpoint;
    let requestId;
    let resultSeed = null;
    let remoteVideo;
    let cost;
    let providerName;
    let draftMetadata = null;
    let draftWarning = "";
    let providerDraftId;

    if (runtimeProvider === "atlas") {
      const result = await atlasMedia.video({ model: selectedVideoModel.displayName, prompt: submittedPrompt,
        startImage: startFrameUrl, endImage: endFrameUrl, images: referenceImageUrls,
        videos: referenceVideoUrls, audios: referenceAudioUrls, generateAudio,
        resolution: draftMode ? resolution : req.body.resolution || resolution, duration: editing ? duration : req.body.duration || duration,
        aspectRatio: editing ? aspectRatio : req.body.aspectRatio || aspectRatio, seed: optionalInteger(req.body.seed),
        seedanceTask: editing ? "edit" : "reference", ...(draftMode ? { seedanceDraft: true } : {}) }, atlasApiKey);
      endpoint = result.endpoint;
      requestId = result.requestId;
      remoteVideo = result.remoteVideo;
      submittedPrompt = result.input.prompt;
      providerName = "Atlas Cloud";
      providerDraftId = result.job?.draft_id;
      cost = { ...result.cost, aspectRatio: editing ? "source video" : result.sourceAspect ? "source frame" : aspectRatio, routeKind };
    } else if (runtimeProvider === "fal") {
      endpoint = seedance25 ? seedance25FalEndpoint(routeKind) : `bytedance/seedance-2.0/${routeKind}`;
      const draftClient = seedance25 || outpaint ? createSingleSubmissionFalClient({ credentials: outpaint?.apiKey || draftKey, endpoint, model: outpaint ? "Video Outpaint" : "Seedance 2.5" }) : undefined;
      const uploadReference = url => uploadLocalOutputToFal(url, draftClient);
      const input = {
        prompt: submittedPrompt,
        resolution,
        duration,
        aspect_ratio: aspectRatio,
        generate_audio: generateAudio
      };
      if (seedance25) input.end_user_id = seedanceEndUserId;
      if (draftMode) input.draft = true;
      if (editing) input.task = "editing";

      if (routeKind === "image-to-video") {
        input.image_url = await uploadReference(startFrameUrl);
        if (endFrameUrl) input.end_image_url = await uploadReference(endFrameUrl);
      }

      if (routeKind === "reference-to-video") {
        if (referenceImageUrls.length) input.image_urls = await Promise.all(referenceImageUrls.map(uploadReference));
        if (referenceVideoUrls.length) input.video_urls = await Promise.all(referenceVideoUrls.map(uploadReference));
        if (referenceAudioUrls.length) input.audio_urls = await Promise.all(referenceAudioUrls.map(uploadReference));
      }

      const result = await subscribeFal(endpoint, { input, logs: true }, {}, draftClient, outpaint?.apiKey || (seedance25 ? draftKey : undefined));
      requestId = result.requestId;
      resultSeed = result?.data?.seed ?? null;
      remoteVideo = result?.data?.video;
      providerName = "fal.ai";
      cost = seedance25
        ? estimateSeedance25FalCost({ duration, resolution, hasVideoReference: referenceVideoUrls.length > 0 })
        : estimateSeedanceCost({
            duration,
            resolution,
            aspectRatio,
            endpoint,
            routeKind,
            hasVideoReference: referenceVideoUrls.length > 0
          });
      cost.aspectRatio = aspectRatio;
      cost.routeKind = routeKind;
      if (editing) cost = { ...cost, amountUsd: null, unitRateUsd: null, units: sourceDurationSeconds,
        durationSeconds: sourceDurationSeconds, pricingStatus: "unavailable", pricingSource: "",
        pricingBasis: "Video editing charge is not verified; source duration is not a settled output charge." };

      if (!remoteVideo?.url) {
        return res.status(502).json({ error: "Fal returned no video URL.", raw: result?.data });
      }
      providerDraftId = result.data.draft_id;
    } else {
      endpoint = kreaSeedanceEndpoint(selectedVideoModel.displayName);
      const input = {
        prompt: submittedPrompt,
        resolution,
        duration: duration === "auto" ? "auto" : durationToSeconds(duration),
        aspect_ratio: aspectRatio,
        generate_audio: generateAudio
      };
      if (draftMode) input.draft = true;

      if (routeKind === "image-to-video") {
        input.start_image = await uploadLocalOutputToKrea(startFrameUrl, kreaApiKey);
        if (endFrameUrl) input.end_image = await uploadLocalOutputToKrea(endFrameUrl, kreaApiKey);
      }

      if (routeKind === "reference-to-video") {
        if (referenceImageUrls.length) input.reference_images = await Promise.all(referenceImageUrls.map((url) => uploadLocalOutputToKrea(url, kreaApiKey)));
        if (referenceVideoUrls.length) input.reference_videos = await Promise.all(referenceVideoUrls.map((url) => uploadLocalOutputToKrea(url, kreaApiKey)));
        if (referenceAudioUrls.length) input.reference_audios = await Promise.all(referenceAudioUrls.map((url) => uploadLocalOutputToKrea(url, kreaApiKey)));
      }

      const kreaResult = await runKreaSeedanceGeneration({ endpoint, input, apiKey: kreaApiKey });
      requestId = kreaResult.requestId;
      providerDraftId = kreaResult.requestId;
      remoteVideo = kreaResult.remoteVideo;
      providerName = "Krea";
      cost = estimateKreaSeedanceCost({
        modelName: selectedVideoModel.displayName,
        durationSeconds: durationToSeconds(duration),
        resolution,
        hasVideoReference: referenceVideoUrls.length > 0
      });
      cost.aspectRatio = aspectRatio;
      cost.routeKind = routeKind;
    }

    if (draftMode) {
      cost = { ...seedanceDraftCost("preview", runtimeProvider), aspectRatio: cost.aspectRatio, routeKind };
      draftMetadata = await seedanceDrafts.recordDraft({ draftId: providerDraftId, key: draftKey, provider: runtimeProvider, startedAt: draftStartedAt,
          original: { prompt, submittedPrompt, project: projectFromBody(req.body), node: nodeFromBody(req.body),
            settings: { resolution, duration, aspectRatio, generateAudio, seedanceTask: editing ? "edit" : "reference", runtimeProvider, seedanceDraft: true } } });
      if (!draftMetadata) draftWarning = `${providerName} returned a preview without a draft ID. It has been saved, but cannot be finished.`;
    }

    let output = await downloadVideo(req, remoteVideo.url, routeKind, { removeAudio: !generateAudio, dependency: Boolean(outpaint) });
    let outpaintFinished;
    if (outpaint) {
      outpaintFinished = await finishSeedanceOutpaint(req.body, outpaint.prepared, output, enrichVideoMetadata(remoteVideo, await probeVideoFile(output.filePath)), { finish: videoOutpaintService.finish, probeVideo: probeVideoFile });
      output = outpaintFinished.output;
      remoteVideo = outpaintFinished.video;
      if (req.body.outpaintPromptCompacted) outpaintFinished.warning = [outpaintFinished.warning, "The creative prompt was shortened to fit the provider limit; see the submitted prompt in History."].filter(Boolean).join(" ");
    }
    await appendHistory({
      id: requestId || randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "video",
      provider: providerName,
      modelName: outpaint ? "Video Outpaint" : selectedVideoModel.displayName,
      endpoint,
      mode: outpaint ? "Video outpainting" : routeKindLabel(routeKind),
      prompt: outpaint ? req.body.outpaintUserPrompt : prompt,
      submittedPrompt,
      project: projectFromBody(req.body),
      node: nodeFromBody(req.body),
      settings: {
        resolution,
        duration,
        aspectRatio: runtimeProvider === "atlas" ? cost.aspectRatio : aspectRatio,
        generateAudio,
        audioEnforcement: videoAudioEnforcementMode(generateAudio),
        startFrameCount: startFrameUrl ? 1 : 0,
        endFrameCount: endFrameUrl ? 1 : 0,
        referenceImageCount: referenceImageUrls.length,
        referenceImageNames,
        referenceVideoCount: referenceVideoUrls.length,
        referenceVideoNames,
        referenceAudioCount: referenceAudioUrls.length,
        referenceAudioNames,
        ...(seedance25 ? { seedanceTask: editing ? "edit" : "reference", sourceDurationSeconds,
          providerTask: editing ? runtimeProvider === "fal" ? "editing" : "edit" : "reference" } : {}),
        seed: resultSeed,
        runtimeProvider,
        ...(draftMode ? { seedanceDraft: true, draft: draftMetadata } : {}),
        ...(outpaintFinished ? { videoOutpaint: outpaintFinished.details } : {})
      },
      ...(outpaintFinished ? { videoOutpaint: outpaintFinished.details } : {}),
      cost,
      remoteVideo,
      localVideo: output.publicPath,
      outputFileName: output.fileName,
      outputBytes: output.bytes
    });

    res.json({
      requestId,
      seed: resultSeed,
      endpoint,
      provider: providerName,
      modelName: outpaint ? "Video Outpaint" : selectedVideoModel.displayName,
      submittedPrompt,
      cost,
      ...(draftMode ? { seedanceDraft: draftMetadata, warning: draftWarning } : {}),
      ...(outpaintFinished ? { videoOutpaint: outpaintFinished.details, warning: outpaintFinished.warning } : {}),
      video: {
        ...remoteVideo,
        localUrl: output.publicPath,
        fileName: output.fileName
      }
    });
  } catch (error) {
    console.error(error);
    sendApiError(res, error, "Video generation failed.");
  }
}

async function runHappyWanVideo(req, res, { prompt }) {
  const result = await generateHappyWan({ ...req.body, prompt,
    directorReferences: filterFilmDirectorReferencesForOutput(req.body.filmDirector?.references, req.body.filmDirector?.finalPrompt || prompt)
  }, { falKey: process.env.FAL_KEY, kreaKey: process.env.KREA_API_KEY, atlasKey: process.env.ATLAS_API_KEY });
  const output = await downloadVideo(req, result.remoteVideo.url, `happywan-${result.settings.routeKind}`);
  await appendHistory({ id: result.requestId || randomUUID(), createdAt: new Date().toISOString(), mediaType: "video",
    provider: result.provider, modelName: req.body.model, endpoint: result.endpoint,
    mode: `${req.body.model} ${result.settings.routeKind}-to-video${req.body.filmDirector ? " (Director narrative)" : ""}`,
    prompt, submittedPrompt: result.submittedPrompt, project: projectFromBody(req.body), node: nodeFromBody(req.body),
    settings: result.settings, cost: result.cost, remoteVideo: result.remoteVideo,
    localVideo: output.publicPath, outputFileName: output.fileName, outputBytes: output.bytes });
  return res.json({ requestId: result.requestId, endpoint: result.endpoint, modelName: req.body.model,
    submittedPrompt: result.submittedPrompt, cost: result.cost,
    video: { ...result.remoteVideo, localUrl: output.publicPath, fileName: output.fileName } });
}

async function runKling4Video(req, res, { prompt }) {
  const result = await generateKling4({
    ...req.body,
    prompt,
    directorReferences: filterFilmDirectorReferencesForOutput(req.body.filmDirector?.references, req.body.filmDirector?.finalPrompt || prompt)
  }, { falKey: process.env.FAL_KEY, kreaKey: process.env.KREA_API_KEY, atlasKey: process.env.ATLAS_API_KEY });
  const output = await downloadVideo(req, result.remoteVideo.url, `kling-4-${result.settings.routeKind}`);
  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: result.provider,
    modelName: kling4ModelName,
    endpoint: result.endpoint,
    mode: `Kling 4 ${result.settings.routeKind}-to-video${req.body.filmDirector ? " (Director narrative)" : ""}`,
    prompt,
    submittedPrompt: result.submittedPrompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: result.settings,
    cost: result.cost,
    remoteVideo: result.remoteVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });
  return res.json({
    requestId: result.requestId,
    endpoint: result.endpoint,
    modelName: kling4ModelName,
    submittedPrompt: result.submittedPrompt,
    cost: result.cost,
    video: { ...result.remoteVideo, localUrl: output.publicPath, fileName: output.fileName }
  });
}

async function runKlingO3Video(req, res, { prompt, selectedVideoModel, variant = "pro" }) {
  const is4k = variant === "4k";
  const durationSeconds = clampInteger(durationToSeconds(req.body.duration), 3, 15, 15);
  const duration = String(durationSeconds);
  const aspectRatio = normalizeChoice(normalizeAspectRatio(req.body.aspectRatio), ["16:9", "9:16", "1:1"], "16:9");
  const generateAudio = normalizeVideoGenerateAudio(req.body.generateAudio);
  const cfgScale = Math.min(1, Math.max(0, Number(req.body.klingCfgScale ?? 0.5)));
  const negativePrompt = String(req.body.negativePrompt || "blur, distort, and low quality").trim() || "blur, distort, and low quality";
  const startFrameUrl = firstLocalOutput(req.body.startFrameUrls);
  const endFrameUrl = firstLocalOutput(req.body.endFrameUrls);
  const filmDirector = req.body.filmDirector && typeof req.body.filmDirector === "object" ? req.body.filmDirector : null;
  const directorReferences = filterFilmDirectorReferencesForOutput(
    filmDirector?.references,
    filmDirector?.finalPrompt || prompt
  );
  const directorTagForUrl = new Map(
    directorReferences.filter((item) => item?.url && item?.tag).map((item) => [item.url, cleanReferenceName(item.tag)])
  );

  const characterReferences = uniqueKlingReferences([
    ...(Array.isArray(req.body.characterReferenceUrls) ? req.body.characterReferenceUrls : []).map((url, index) => ({
      url,
      label: req.body.characterReferenceLabels?.[index]
    })),
    ...directorReferences
      .filter((item) => item?.type === "character")
      .map((item) => ({ url: item.url, label: item.tag }))
  ]);
  const characterUrls = characterReferences.map((item) => item.url);
  const characterNames = normalizeReferenceNames(
    characterReferences.map((item) => directorTagForUrl.get(item.url) || item.label),
    characterUrls.length,
    "Character"
  );
  const characterUrlSet = new Set(characterUrls);
  const rawImageUrls = Array.isArray(req.body.referenceImageUrls) ? req.body.referenceImageUrls : [];
  const rawImageLabels = Array.isArray(req.body.referenceImageLabels) ? req.body.referenceImageLabels : [];
  const propReferences = uniqueKlingReferences(
    directorReferences
      .filter((item) => item?.type === "prop")
      .map((item) => ({ url: item.url, label: item.tag }))
  );
  const propUrlSet = new Set(propReferences.map((item) => item.url));
  const imageReferences = uniqueKlingReferences([
    ...rawImageUrls.map((url, index) => ({ url, label: rawImageLabels[index] })),
    ...directorReferences
      .filter((item) => item?.type === "location")
      .map((item) => ({ url: item.url, label: item.tag }))
  ]).filter(({ url }) => !characterUrlSet.has(url) && !propUrlSet.has(url));
  const rawVideoUrls = Array.isArray(req.body.referenceVideoUrls) ? req.body.referenceVideoUrls : [];
  const rawVideoLabels = Array.isArray(req.body.referenceVideoLabels) ? req.body.referenceVideoLabels : [];
  const videoReferences = uniqueKlingReferences(
    rawVideoUrls.map((url, index) => ({ url, label: rawVideoLabels[index] }))
  );

  const referenceLimit = is4k ? 7 : 4;
  const elementSources = [
    ...characterUrls.map((url, index) => ({ type: "image", url, name: characterNames[index] })),
    ...propReferences.map((item, index) => ({
      type: "image",
      url: item.url,
      name: cleanReferenceName(item.label) || `Prop${index + 1}`
    })),
    ...videoReferences.map((item, index) => ({
      type: "video",
      url: item.url,
      name: cleanReferenceName(item.label) || `Video${index + 1}`
    }))
  ].slice(0, referenceLimit);
  const remainingReferenceSlots = Math.max(0, referenceLimit - elementSources.length);
  const imageSources = imageReferences.slice(0, remainingReferenceSlots);
  const imageNames = normalizeReferenceNames(imageSources.map((item) => directorTagForUrl.get(item.url) || item.label), imageSources.length, "Image");
  const elementNames = normalizeReferenceNames(elementSources.map((item) => item.name), elementSources.length, "Element");
  const mentionMap = klingReferenceMentionMap(elementNames, imageNames);
  [
    ...characterNames,
    ...propReferences.map((item) => cleanReferenceName(item.label)),
    ...videoReferences.map((item) => cleanReferenceName(item.label)),
    ...imageReferences.map((item) => cleanReferenceName(directorTagForUrl.get(item.url) || item.label))
  ].filter(Boolean).forEach((name) => {
    if (!mentionMap.has(name.toLowerCase())) mentionMap.set(name.toLowerCase(), name);
  });
  const englishMultiPrompt = buildKlingFilmDirectorMultiPrompt({
    filmDirector,
    fullPrompt: prompt,
    durationSeconds,
    mentionMap
  });
  const klingDirectorOptimization = await optimizeKlingFilmDirectorMultiPrompt(englishMultiPrompt);
  const multiPrompt = klingDirectorOptimization.multiPrompt;
  const submittedPrompt = rewriteKlingReferenceMentions(prompt, mentionMap);
  const hasElementsOrReferences = Boolean(elementSources.length || imageSources.length);
  const hasReferences = Boolean(startFrameUrl || endFrameUrl || hasElementsOrReferences);
  const routeKind = is4k
    ? hasElementsOrReferences || endFrameUrl
      ? "reference"
      : startFrameUrl
        ? "image"
        : "text"
    : hasReferences
      ? "reference"
      : "text";
  if (!process.env.FAL_KEY && process.env.KREA_API_KEY) {
    if (hasElementsOrReferences) {
      throw httpError(
        400,
        "Krea Kling 3.0 supports prompts plus start/end frames, but its API does not expose Fal's character, prop, video-element, or extra image-reference inputs. Disconnect those references, use them as a start frame, or enable Fal for the full reference workflow."
      );
    }
    return runKreaKlingO3Video(req, res, {
      prompt,
      submittedPrompt,
      selectedVideoModel,
      variant,
      durationSeconds,
      aspectRatio,
      generateAudio,
      startFrameUrl,
      endFrameUrl,
      multiPrompt,
      klingDirectorOptimization
    });
  }
  const endpoint = is4k
    ? routeKind === "reference"
      ? falKlingO34kReferenceEndpoint
      : routeKind === "image"
        ? falKlingO34kImageEndpoint
        : falKlingO34kTextEndpoint
    : routeKind === "reference"
      ? falKlingO3ProReferenceEndpoint
      : falKlingO3ProTextEndpoint;
  const input = {
    generate_audio: generateAudio,
    shot_type: "customize"
  };
  if (routeKind !== "image") input.aspect_ratio = aspectRatio;
  if (!is4k) {
    input.negative_prompt = negativePrompt;
    input.cfg_scale = cfgScale;
  }

  if (multiPrompt.length) {
    input.multi_prompt = multiPrompt;
  } else {
    input.prompt = submittedPrompt;
    input.duration = duration;
  }

  if (hasReferences) {
    if (startFrameUrl) {
      const uploadedStartFrame = await uploadKlingReferenceImageToFal(startFrameUrl);
      if (routeKind === "image") input.image_url = uploadedStartFrame;
      else input.start_image_url = uploadedStartFrame;
    }
    if (endFrameUrl) input.end_image_url = await uploadKlingReferenceImageToFal(endFrameUrl);
    if (elementSources.length) {
      input.elements = await Promise.all(elementSources.map(async (source) => {
        const uploadedUrl = source.type === "video"
          ? await uploadLocalOutputToFal(source.url)
          : await uploadKlingReferenceImageToFal(source.url);
        return source.type === "video"
          ? { video_url: uploadedUrl }
          : { frontal_image_url: uploadedUrl, reference_image_urls: [uploadedUrl] };
      }));
    }
    if (imageSources.length) {
      input.image_urls = await Promise.all(imageSources.map((item) => uploadKlingReferenceImageToFal(item.url)));
    }
  }

  const result = await subscribeFal(endpoint, { input, logs: true }, { route: "generate-video", model: selectedVideoModel.displayName });
  const remoteVideo = result?.data?.video;
  if (!remoteVideo?.url) {
    throw httpError(502, `Fal returned no ${is4k ? "Kling O3 4K" : "Kling O3 Pro"} video URL.`);
  }

  const output = await downloadVideo(req, remoteVideo.url, is4k ? `kling-o3-4k-${routeKind}` : `kling-o3-${routeKind}`);
  const cost = estimateKlingO3Cost({ durationSeconds, generateAudio, endpoint, variant });
  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "fal.ai",
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: multiPrompt.length
      ? `${is4k ? "Kling O3 4K" : "Kling O3 Pro"} Director multi-shot`
      : `${is4k ? "Kling O3 4K" : "Kling O3 Pro"} ${routeKind}-to-video`,
    prompt,
    submittedPrompt: multiPrompt.length ? JSON.stringify(multiPrompt) : submittedPrompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      duration,
      aspectRatio,
      resolution: is4k ? "4K" : "1080p",
      generateAudio,
      cfgScale,
      negativePrompt,
      multiShotCount: multiPrompt.length,
      directorPromptLanguage: "en",
      directorPromptOptimized: klingDirectorOptimization.optimized,
      directorPromptOptimizationModel: klingDirectorOptimization.optimized ? klingDirectorPromptFalModel : "",
      elementCount: elementSources.length,
      elementNames,
      referenceImageCount: imageSources.length,
      referenceImageNames: imageNames,
      startFrameCount: startFrameUrl ? 1 : 0,
      endFrameCount: endFrameUrl ? 1 : 0
    },
    cost,
    remoteVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedVideoModel.displayName,
    submittedPrompt: multiPrompt.length ? multiPrompt : submittedPrompt,
    cost,
    video: {
      ...remoteVideo,
      localUrl: output.publicPath,
      fileName: output.fileName
    }
  });
}

async function runKreaKlingO3Video(
  req,
  res,
  {
    prompt,
    submittedPrompt,
    selectedVideoModel,
    variant,
    durationSeconds,
    aspectRatio,
    generateAudio,
    startFrameUrl,
    endFrameUrl,
    multiPrompt,
    klingDirectorOptimization
  }
) {
  const kreaApiKey = String(process.env.KREA_API_KEY || "").trim();
  if (!kreaApiKey) {
    return res.status(400).json({ error: "Krea is disabled or its API key is missing in Settings." });
  }
  const is4k = variant === "4k";
  const endpoint = kreaEndpointForModel("video", selectedVideoModel.displayName);
  const input = {
    prompt: String(submittedPrompt || "").slice(0, 2500),
    aspect_ratio: normalizeChoice(aspectRatio, ["16:9", "9:16"], "16:9"),
    duration: durationSeconds,
    generate_audio: generateAudio,
    mode: is4k ? "4k" : "pro",
    start_image: startFrameUrl ? await uploadLocalOutputToKrea(startFrameUrl, kreaApiKey) : undefined,
    end_image: endFrameUrl ? await uploadLocalOutputToKrea(endFrameUrl, kreaApiKey) : undefined,
    multi_prompt: multiPrompt.length
      ? multiPrompt.map((item) => ({
          prompt: String(item.prompt || "").slice(0, 512),
          duration: clampInteger(item.duration, 1, 15, 1)
        }))
      : undefined
  };
  const result = await runKreaGeneration({ endpoint, input, label: selectedVideoModel.displayName, apiKey: kreaApiKey, waitUntilTerminal: true });
  const videoUrl = extractKreaJobResultUrl(result.job);
  if (!videoUrl) {
    throw httpError(502, `Krea completed ${selectedVideoModel.displayName} but returned no video URL.`, { body: result.job });
  }
  const remoteVideo = {
    url: videoUrl,
    content_type: "video/mp4",
    file_name: `${safePathSegment(selectedVideoModel.displayName)}.mp4`
  };
  const output = await downloadVideo(req, videoUrl, is4k ? "krea-kling-o3-4k" : "krea-kling-o3-pro");
  const cost = estimateKreaKlingCost({ durationSeconds, generateAudio, mode: is4k ? "4k" : "pro" });

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "Krea",
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: multiPrompt.length
      ? `${selectedVideoModel.displayName} Director multi-shot`
      : `${selectedVideoModel.displayName} ${startFrameUrl ? "image" : "text"}-to-video`,
    prompt,
    submittedPrompt: multiPrompt.length ? JSON.stringify(input.multi_prompt) : input.prompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      duration: String(durationSeconds),
      aspectRatio: input.aspect_ratio,
      resolution: is4k ? "4K" : "1080p",
      generateAudio,
      multiShotCount: input.multi_prompt?.length || 0,
      directorPromptLanguage: "en",
      directorPromptOptimized: klingDirectorOptimization.optimized,
      startFrameCount: startFrameUrl ? 1 : 0,
      endFrameCount: endFrameUrl ? 1 : 0,
      runtimeProvider: "krea"
    },
    cost,
    remoteVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedVideoModel.displayName,
    provider: "Krea",
    submittedPrompt: input.multi_prompt || input.prompt,
    cost,
    video: {
      ...remoteVideo,
      localUrl: output.publicPath,
      fileName: output.fileName
    }
  });
}

function uniqueKlingReferences(items = []) {
  const seen = new Set();
  return items.filter((item) => {
    if (!isLocalAssetUrl(item?.url) || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

function klingReferenceMentionMap(elementNames = [], imageNames = []) {
  const map = new Map();
  elementNames.forEach((name, index) => map.set(name.toLowerCase(), `@Element${index + 1}`));
  imageNames.forEach((name, index) => map.set(name.toLowerCase(), `@Image${index + 1}`));
  return map;
}

function rewriteKlingReferenceMentions(text = "", mentionMap = new Map()) {
  return String(text || "").replace(/@([A-Za-z0-9_-]+)/g, (match, name) => mentionMap.get(name.toLowerCase()) || match);
}

function parseKlingFilmDirectorCuts(shotList = "") {
  return sanitizeSkillDirectorShotListFormatting(shotList)
    .split(/(?=\bCUT\s+\d{1,2}\s+—)/gi)
    .map((block) => {
      const match = block.match(/^CUT\s+(\d{1,2})\s+—\s+shot frame:\s*([^;\n]+);\s*camera movement:\s*([^;\n]+);\s*shot type:\s*([^:\n]+):\s*([\s\S]*)$/i);
      if (!match) return null;
      return {
        number: Number(match[1]),
        shotFrame: match[2].trim(),
        cameraMovement: match[3].trim(),
        shotType: match[4].trim(),
        description: match[5].replace(/\s+/g, " ").trim()
      };
    })
    .filter((cut) => cut?.description);
}

function groupKlingFilmDirectorCuts(cuts = [], maxGroups = 6) {
  if (cuts.length <= maxGroups) return cuts.map((cut) => [cut]);
  const groups = Array.from({ length: maxGroups }, () => []);
  cuts.forEach((cut, index) => {
    groups[Math.min(maxGroups - 1, Math.floor((index * maxGroups) / cuts.length))].push(cut);
  });
  return groups.filter((group) => group.length);
}

function distributeKlingShotDurations(totalSeconds, count) {
  const safeCount = Math.max(1, Math.min(count, totalSeconds));
  const base = Math.floor(totalSeconds / safeCount);
  let remainder = totalSeconds - base * safeCount;
  return Array.from({ length: safeCount }, () => {
    const value = base + (remainder > 0 ? 1 : 0);
    remainder = Math.max(0, remainder - 1);
    return String(Math.max(1, value));
  });
}

function buildKlingFilmDirectorMultiPrompt({ filmDirector, fullPrompt, durationSeconds, mentionMap }) {
  if (!filmDirector?.shotList) return [];
  const cuts = parseKlingFilmDirectorCuts(filmDirector.shotList);
  if (!cuts.length) return [];
  const maxShotCount = Math.max(1, Math.min(6, durationSeconds));
  const groups = groupKlingFilmDirectorCuts(cuts, maxShotCount);
  const durations = distributeKlingShotDurations(durationSeconds, groups.length);
  const additionalDirection = String(fullPrompt || "").replace(String(filmDirector.finalPrompt || ""), "").trim();
  const globalDirection = dedupeSkillDirectorInstructions([
    filmDirector.styleDirection,
    filmDirector.cameraDirection,
    skillDirectorContinuityNotesForFinal(filmDirector.shotListNotes),
    additionalDirection
  ].filter(Boolean).join(" "), new Set());

  return groups.map((group, index) => {
    const shotDirection = group.map((cut) => (
      `${cut.shotFrame}, ${cut.shotType}, ${cut.cameraMovement}: ${cut.description}`
    )).join(" Then ");
    return {
      prompt: rewriteKlingReferenceMentions(clipSkillDirectorText([shotDirection, globalDirection].filter(Boolean).join(" "), 2300), mentionMap),
      duration: durations[index]
    };
  });
}

async function optimizeKlingFilmDirectorMultiPrompt(multiPrompt = []) {
  if (!multiPrompt.length) return { multiPrompt, optimized: false };

  const protectedPrompts = multiPrompt.map((item) => protectKlingDirectorPrompt(item.prompt));
  try {
    const result = await runTextLlm({
      prompt: buildKlingDirectorOptimizationPrompt(protectedPrompts),
      systemPrompt: klingDirectorOptimizationSystemPrompt(),
      falModel: klingDirectorPromptFalModel,
      openAiModel: openAiTextModel,
      responseMimeType: "application/json",
      route: "kling-film-director-prompt-optimization"
    });
    const optimizedPrompts = parseKlingDirectorOptimizations(result.text, protectedPrompts);
    const optimizedMultiPrompt = multiPrompt.map((item, index) => ({
      ...item,
      prompt: clipKlingDirectorPrompt(
        restoreKlingDirectorPrompt(optimizedPrompts[index], protectedPrompts[index].literals)
      )
    }));
    const optimized = optimizedMultiPrompt.some((item, index) => item.prompt !== multiPrompt[index].prompt);
    return { multiPrompt: optimizedMultiPrompt, optimized };
  } catch (error) {
    console.warn("Kling Director prompt optimization failed; submitting a byte-safe compact prompt instead.", error);
    return {
      multiPrompt: multiPrompt.map((item) => ({ ...item, prompt: clipKlingDirectorPrompt(item.prompt) })),
      optimized: false
    };
  }
}

function estimateKlingO3Cost({ durationSeconds, generateAudio, endpoint, variant = "pro" }) {
  const is4k = variant === "4k";
  const unitRateUsd = is4k ? klingO34kCostPerSecond : generateAudio ? klingO3ProAudioCostPerSecond : klingO3ProCostPerSecond;
  return {
    amountUsd: roundCurrency(durationSeconds * unitRateUsd),
    currency: "USD",
    unitRateUsd,
    units: durationSeconds,
    unit: "second",
    mediaType: "video",
    durationSeconds,
    pricingBasis: is4k
      ? "Kling O3 4K fal.ai native-4K per-second estimate"
      : generateAudio
        ? "Kling O3 Pro fal.ai per-second estimate with audio"
        : "Kling O3 Pro fal.ai per-second estimate without audio",
    pricingSource: "fal-model-page-2026-07-11",
    endpoint
  };
}

app.post("/api/node/generate-3d", async (req, res) => {
  try {
    const runtimeProvider = resolveFalKreaProvider({
      falKey: process.env.FAL_KEY,
      kreaKey: process.env.KREA_API_KEY
    });
    if (!runtimeProvider) {
      return res.status(400).json({ error: "Hunyuan 3D needs an enabled Fal or Krea API key in Settings." });
    }

    const imageViewUrls = normalizeHunyuan3DImageViewUrls(req.body);
    if (!imageViewUrls.front) {
      return res.status(400).json({ error: "Connect a front image to the 3D node." });
    }

    const endpoint = runtimeProvider === "fal"
      ? "fal-ai/hunyuan-3d/v3.1/pro/image-to-3d"
      : kreaEndpointForModel("model3d", "Hunyuan 3D 3.1 Pro");
    const generateType = normalizeChoice(req.body.generateType, ["Normal", "Geometry"], "Normal");
    const enablePbr = Boolean(req.body.enablePbr) && generateType !== "Geometry";
    const faceCount = clampInteger(req.body.faceCount, 40000, 1500000, 500000);
    const uploadedViewUrls = Object.fromEntries(
      await Promise.all(Object.entries(imageViewUrls).map(async ([view, url]) => [
        view,
        runtimeProvider === "fal" ? await localAssetToFalUrl(url) : await uploadLocalOutputToKrea(url)
      ]))
    );
    const input = runtimeProvider === "fal"
      ? {
          input_image_url: uploadedViewUrls.front,
          generate_type: generateType,
          enable_pbr: enablePbr,
          face_count: faceCount
        }
      : {
          input_mode: "image",
          image_urls: [uploadedViewUrls.front],
          generate_texture: generateType !== "Geometry",
          enable_pbr: enablePbr,
          face_count: faceCount
        };
    const viewFields = {
      back: "back_image_url",
      left: "left_image_url",
      right: "right_image_url",
      top: "top_image_url",
      bottom: "bottom_image_url",
      leftFront: "left_front_image_url",
      rightFront: "right_front_image_url"
    };

    Object.entries(viewFields).forEach(([view, field]) => {
      if (uploadedViewUrls[view]) input[field] = uploadedViewUrls[view];
    });

    const result = runtimeProvider === "fal"
      ? await subscribeFal(endpoint, { input, logs: true }, { route: "generate-3d", node: req.body.nodeId })
      : await runKreaGeneration({ endpoint, input, label: "Hunyuan 3D 3.1 Pro" });
    const data = runtimeProvider === "fal" ? result?.data || {} : result.job || {};
    const kreaModelUrl = runtimeProvider === "krea" ? extractKreaJobResultUrl(result.job) : "";
    const remoteModel = runtimeProvider === "fal"
      ? normalizeFalFile(data.model_glb) ||
        normalizeFalFile(data.model_urls?.glb) ||
        findFalMediaFile(data, "model/")
      : kreaModelUrl
        ? { url: kreaModelUrl, content_type: "model/gltf-binary", file_name: "hunyuan-3d.glb" }
        : null;

    if (!remoteModel?.url) {
      return res.status(502).json({ error: "Hunyuan 3D returned no GLB model.", raw: data });
    }

    const output = await downloadModelFile(req, remoteModel.url, "hunyuan-3d-pro", remoteModel.content_type || remoteModel.mimeType || remoteModel.mime_type);
    const remoteThumbnail = runtimeProvider === "fal"
      ? normalizeFalFile(data.thumbnail) || normalizeFalFile(data.thumbnail_url) || firstFalImageResult(data)
      : null;
    let thumbnailOutput = null;
    if (remoteThumbnail?.url) {
      try {
        thumbnailOutput = await downloadImage(req, remoteThumbnail.url, "hunyuan-3d-thumbnail", remoteThumbnail.content_type || remoteThumbnail.mimeType || remoteThumbnail.mime_type);
      } catch (error) {
        console.warn("Could not download 3D thumbnail:", error.message);
      }
    }

    const estimatedCost = estimateHunyuan3DProCost({
      generateType,
      enablePbr,
      faceCount,
      inputImageCount: Object.keys(imageViewUrls).length,
      endpoint
    });
    const cost = runtimeProvider === "fal"
      ? estimatedCost
      : {
          ...estimatedCost,
          amountUsd: null,
          unitRateUsd: null,
          pricingBasis: "Hunyuan 3D 3.1 Pro generation through Krea; current public API documentation does not list a fixed local estimate",
          pricingSource: "krea-api-docs-2026-07-30"
        };

    await appendHistory({
      id: result.requestId || randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "model3d",
      provider: runtimeProvider === "fal" ? "fal.ai" : "Krea",
      modelName: "Hunyuan 3D 3.1 Pro",
      endpoint,
      mode: "Image to 3D",
      prompt: "Image to 3D",
      submittedPrompt: "Image to 3D",
      project: projectFromBody(req.body),
      node: nodeFromBody(req.body),
      settings: {
        model: req.body.model || "Hunyuan 3D 3.1 Pro",
        generateType,
        enablePbr,
        faceCount,
        imageViews: Object.keys(imageViewUrls),
        inputImageCount: Object.keys(imageViewUrls).length
      },
      cost,
      remoteModel,
      remoteThumbnail,
      modelUrls: data.model_urls || null,
      seed: data.seed ?? null,
      localModel: output.publicPath,
      localImage: thumbnailOutput?.publicPath || "",
      outputFileName: output.fileName,
      outputBytes: output.bytes
    });

    res.json({
      requestId: result.requestId,
      endpoint,
      modelName: "Hunyuan 3D 3.1 Pro",
      seed: data.seed,
      text: "Hunyuan 3D model generated.",
      cost,
      model: {
        ...remoteModel,
        label: "Hunyuan 3D model",
        localUrl: output.publicPath,
        fileName: output.fileName,
        mimeType: output.mimeType
      },
      thumbnail: thumbnailOutput
        ? {
            ...remoteThumbnail,
            localUrl: thumbnailOutput.publicPath,
            fileName: thumbnailOutput.fileName,
            mimeType: thumbnailOutput.mimeType
          }
        : null
    });
  } catch (error) {
    console.error(error);
    sendApiError(res, error, "3D generation failed.");
  }
});

async function runSam3VideoSegmentation(req, res, { prompt, referenceVideoUrls }) {
  const videoUrl = firstLocalOutput(referenceVideoUrls);
  if (!videoUrl) {
    return res.status(400).json({ error: "SAM 3 Video requires a connected video." });
  }

  const endpoint = "fal-ai/sam-3/video";
  const options = req.body.sam3Video || {};
  const input = {
    video_url: await uploadLocalOutputToFal(videoUrl),
    prompt,
    apply_mask: false,
    video_output_type: "X264 (.mp4)",
    detection_threshold: clampNumber(options.detectionThreshold, 0, 1, 0.5)
  };

  const result = await subscribeFal(endpoint, { input, logs: true });
  const remoteVideo = normalizeFalFile(result?.data?.video);

  if (!remoteVideo?.url) {
    return res.status(502).json({ error: "Fal returned no segmentation video URL.", raw: result?.data });
  }

  const output = await downloadVideo(req, remoteVideo.url, "sam-3-video-mask");
  const cost = estimateSam3VideoCost({ endpoint, frames: videoFrameCount(remoteVideo, result?.data) });

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "fal.ai",
    modelName: "SAM 3 Video",
    endpoint,
    mode: "SAM 3 video mask",
    prompt,
    submittedPrompt: prompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: req.body.model || "SAM 3 Video",
      videoCount: 1,
      applyMask: input.apply_mask,
      outputType: input.video_output_type,
      detectionThreshold: input.detection_threshold
    },
    cost,
    remoteVideo,
    boundingboxFramesZip: normalizeFalFile(result?.data?.boundingbox_frames_zip),
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: "SAM 3 Video",
    cost,
    video: {
      ...remoteVideo,
      localUrl: output.publicPath,
      fileName: output.fileName
    }
  });
}

async function runMiniMaxH3Video(req, res, { prompt, selectedVideoModel }) {
  const useAtlas = atlasMediaEnabled();
  const atlasApiKey = useAtlas ? String(process.env.ATLAS_API_KEY || "").trim() : "";
  const startFrameUrl = firstLocalOutput(req.body.startFrameUrls);
  const endFrameUrl = firstLocalOutput(req.body.endFrameUrls);
  const filmDirector = req.body.filmDirector && typeof req.body.filmDirector === "object" ? req.body.filmDirector : null;
  const directorReferences = filterFilmDirectorReferencesForOutput(
    filmDirector?.references,
    filmDirector?.finalPrompt || prompt
  );
  const mergedImages = mergeSeedanceDirectorReferences({
    directUrls: Array.isArray(req.body.referenceImageUrls) ? req.body.referenceImageUrls : [],
    directLabels: Array.isArray(req.body.referenceImageLabels) ? req.body.referenceImageLabels : [],
    directorReferences,
    limit: useAtlas ? Number.MAX_SAFE_INTEGER : minimaxH3ReferenceLimits.images
  });
  const images = mergedImages.urls
    .map((url, index) => ({ url, label: mergedImages.labels[index], type: "image" }))
    .filter((item) => isLocalAssetUrl(item.url))
    .slice(0, useAtlas ? undefined : minimaxH3ReferenceLimits.images);
  const videos = (Array.isArray(req.body.referenceVideoUrls) ? req.body.referenceVideoUrls : [])
    .map((url, index) => ({ url, label: req.body.referenceVideoLabels?.[index], type: "video" }))
    .filter((item) => isLocalAssetUrl(item.url))
    .slice(0, useAtlas ? undefined : minimaxH3ReferenceLimits.videos);
  const audio = (Array.isArray(req.body.referenceAudioUrls) ? req.body.referenceAudioUrls : [])
    .map((url, index) => ({ url, label: req.body.referenceAudioLabels?.[index], type: "audio" }))
    .filter((item) => isLocalAssetUrl(item.url))
    .slice(0, useAtlas ? undefined : minimaxH3ReferenceLimits.audio);

  const references = [...images, ...videos, ...audio].slice(0, useAtlas ? undefined : minimaxH3ReferenceLimits.total);
  const referenceImages = references.filter((item) => item.type === "image");
  const referenceVideos = references.filter((item) => item.type === "video");
  const referenceAudio = references.filter((item) => item.type === "audio");
  const hasReferences = references.length > 0;
  if (!startFrameUrl && referenceAudio.length && !referenceImages.length && !referenceVideos.length) {
    return res.status(400).json({ error: "MiniMax H3 audio references require at least one connected reference image or video." });
  }

  const routeKind = startFrameUrl ? "image-to-video" : hasReferences ? "reference-to-video" : "text-to-video";
  const duration = normalizeMiniMaxH3Duration(req.body.duration);
  const resolution = normalizeMiniMaxH3Resolution(req.body.resolution);
  const aspectRatio = normalizeMiniMaxH3AspectRatio(req.body.aspectRatio);
  let submittedPrompt = hasReferences
    ? rewriteMiniMaxH3ReferenceMentions(prompt, references)
    : prompt;
  const runtimeProvider = resolveFalKreaProvider({
    falKey: process.env.FAL_KEY,
    kreaKey: process.env.KREA_API_KEY
  }) || (useAtlas ? "atlas" : "");
  if (!runtimeProvider) {
    return res.status(400).json({ error: "MiniMax H3 needs an enabled Fal, Krea, or Atlas Cloud API key in Settings." });
  }

  let endpoint;
  let requestId;
  let resultSeed = null;
  let remoteVideo;
  let cost;
  let providerName;
  let input;

  if (runtimeProvider === "atlas") {
    const result = await atlasMedia.video({ model: selectedVideoModel.displayName, prompt: submittedPrompt,
      startImage: startFrameUrl, endImage: endFrameUrl, images: referenceImages.map((item) => item.url),
      videos: referenceVideos.map((item) => item.url), audios: referenceAudio.map((item) => item.url),
      duration: req.body.duration || duration, resolution: req.body.resolution || resolution,
      aspectRatio: req.body.aspectRatio || aspectRatio, generateAudio: normalizeVideoGenerateAudio(req.body.generateAudio),
      seed: optionalInteger(req.body.seed) }, atlasApiKey);
    ({ endpoint, requestId, remoteVideo, cost, input } = result);
    submittedPrompt = input.prompt;
    providerName = "Atlas Cloud";
  } else if (runtimeProvider === "fal") {
    endpoint = miniMaxH3FalEndpoint({ startFrame: Boolean(startFrameUrl), references: hasReferences });
    input = {
      prompt: submittedPrompt,
      duration,
      resolution,
      prompt_expansion_mode: "balanced",
      enable_safety_checker: req.body.enableSafetyChecker !== false
    };
    const seed = optionalInteger(req.body.seed);
    if (seed !== undefined) input.seed = seed;

    if (routeKind === "image-to-video") {
      input.image_url = await uploadLocalOutputToFal(startFrameUrl);
      if (endFrameUrl) input.end_image_url = await uploadLocalOutputToFal(endFrameUrl);
    } else {
      input.aspect_ratio = aspectRatio;
    }

    if (routeKind === "reference-to-video") {
      if (referenceImages.length) input.reference_image_urls = await Promise.all(referenceImages.map((item) => uploadLocalOutputToFal(item.url)));
      if (referenceVideos.length) input.reference_video_urls = await Promise.all(referenceVideos.map((item) => uploadLocalOutputToFal(item.url)));
      if (referenceAudio.length) input.reference_audio_urls = await Promise.all(referenceAudio.map((item) => uploadLocalOutputToFal(item.url)));
    }

    const result = await subscribeFal(endpoint, { input, logs: true });
    requestId = result.requestId;
    resultSeed = result?.data?.seed ?? input.seed ?? null;
    remoteVideo = normalizeFalFile(result?.data?.video);
    if (!remoteVideo?.url) {
      return res.status(502).json({ error: "Fal returned no MiniMax H3 video URL.", raw: result?.data });
    }
    providerName = "fal.ai";
    cost = estimateMiniMaxH3FalCost({
      duration,
      resolution,
      referenceImageCount: routeKind === "reference-to-video" ? referenceImages.length : 0,
      endpoint
    });
  } else {
    const kreaApiKey = String(process.env.KREA_API_KEY || "").trim();
    endpoint = kreaEndpointForModel("video", selectedVideoModel.displayName);
    const [startImage, endImage, uploadedImages, uploadedVideos, uploadedAudios] = await Promise.all([
      startFrameUrl ? uploadLocalOutputToKrea(startFrameUrl, kreaApiKey) : "",
      endFrameUrl ? uploadLocalOutputToKrea(endFrameUrl, kreaApiKey) : "",
      Promise.all(referenceImages.map((item) => uploadLocalOutputToKrea(item.url, kreaApiKey))),
      Promise.all(referenceVideos.map((item) => uploadLocalOutputToKrea(item.url, kreaApiKey))),
      Promise.all(referenceAudio.map((item) => uploadLocalOutputToKrea(item.url, kreaApiKey)))
    ]);
    input = buildKreaMiniMaxH3Input({
      prompt: submittedPrompt,
      startImage,
      endImage,
      referenceImages: uploadedImages,
      referenceVideos: uploadedVideos,
      referenceAudios: uploadedAudios,
      aspectRatio,
      duration
    });
    const result = await runKreaGeneration({ endpoint, input, label: "MiniMax H3", apiKey: kreaApiKey, waitUntilTerminal: true });
    requestId = result.requestId;
    const videoUrl = extractKreaJobResultUrl(result.job);
    if (!videoUrl) {
      return res.status(502).json({ error: "Krea completed MiniMax H3 but returned no video URL.", raw: result.job });
    }
    remoteVideo = { url: videoUrl, content_type: "video/mp4", file_name: "minimax-h3.mp4" };
    providerName = "Krea";
    cost = estimateKreaMiniMaxH3Cost({ durationSeconds: duration, referenceImageCount: referenceImages.length });
  }

  const output = await downloadVideo(req, remoteVideo.url, "minimax-h3", useAtlas ? { removeAudio: !normalizeVideoGenerateAudio(req.body.generateAudio) } : {});
  await appendHistory({
    id: requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: providerName,
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: `MiniMax H3 ${routeKind}`,
    prompt,
    submittedPrompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: selectedVideoModel.displayName,
      routeKind,
      duration,
      resolution: runtimeProvider !== "krea" ? resolution : "Krea provider default",
      aspectRatio: runtimeProvider !== "krea" && routeKind === "image-to-video" ? "source frame" : aspectRatio,
      startFrameCount: startFrameUrl ? 1 : 0,
      endFrameCount: endFrameUrl ? 1 : 0,
      referenceImageCount: referenceImages.length,
      referenceVideoCount: referenceVideos.length,
      referenceAudioCount: referenceAudio.length,
      promptExpansionMode: input.prompt_expansion_mode || null,
      enableSafetyChecker: input.enable_safety_checker ?? null,
      seed: resultSeed,
      runtimeProvider
    },
    cost,
    remoteVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId,
    seed: resultSeed,
    endpoint,
    modelName: selectedVideoModel.displayName,
    cost,
    video: {
      ...remoteVideo,
      localUrl: output.publicPath,
      fileName: output.fileName
    }
  });
}

async function runWanFunControlVideo(req, res, { prompt, referenceImageUrls, referenceVideoUrls }) {
  const controlVideoUrl = firstLocalOutput(referenceVideoUrls);
  if (!controlVideoUrl) {
    return res.status(400).json({ error: "Wan Fun Control requires a connected control video." });
  }

  const options = req.body.wanFunControl || {};
  const endpoint = "fal-ai/wan-fun-control";
  const matchInputNumFrames = options.matchInputNumFrames !== false;
  const matchInputFps = options.matchInputFps !== false;
  const preprocessVideo = options.preprocessVideo !== false;
  const input = {
    prompt,
    control_video_url: await uploadLocalOutputToFal(controlVideoUrl),
    preprocess_video: preprocessVideo,
    preprocess_type: normalizeChoice(options.preprocessType, ["depth", "pose"], "depth"),
    match_input_num_frames: matchInputNumFrames,
    match_input_fps: matchInputFps,
    num_inference_steps: clampInteger(options.numInferenceSteps, 1, 60, 27),
    guidance_scale: clampNumber(options.guidanceScale, 0, 20, 6),
    shift: clampNumber(options.shift, 0, 20, 5)
  };
  const seed = optionalInteger(options.seed);
  const referenceImageUrl = firstLocalOutput(referenceImageUrls);

  if (!matchInputNumFrames) input.num_frames = clampInteger(options.numFrames, 1, 241, 81);
  if (!matchInputFps) input.fps = clampInteger(options.fps, 1, 60, 16);
  if (seed !== undefined) input.seed = seed;
  if (referenceImageUrl) input.reference_image_url = await uploadLocalOutputToFal(referenceImageUrl);

  const result = await subscribeFal(endpoint, { input, logs: true });
  const remoteVideo = result?.data?.video;

  if (!remoteVideo?.url) {
    return res.status(502).json({ error: "Fal returned no video URL.", raw: result?.data });
  }

  const output = await downloadVideo(req, remoteVideo.url, "wan-fun-control");
  const cost = estimateWanFunControlCost({
    endpoint,
    matchInputNumFrames,
    numFrames: input.num_frames,
    matchInputFps,
    fps: input.fps
  });
  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "fal.ai",
    modelName: "Wan Fun Control",
    endpoint,
    mode: "Wan Fun Control video to video",
    prompt,
    submittedPrompt: prompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      preprocessVideo,
      preprocessType: input.preprocess_type,
      matchInputNumFrames,
      numFrames: input.num_frames || null,
      matchInputFps,
      fps: input.fps || null,
      numInferenceSteps: input.num_inference_steps,
      guidanceScale: input.guidance_scale,
      shift: input.shift,
      controlVideoCount: 1,
      referenceImageCount: referenceImageUrl ? 1 : 0,
      seed: result?.data?.seed ?? input.seed ?? null
    },
    cost,
    remoteVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    seed: result?.data?.seed ?? input.seed,
    endpoint,
    modelName: "Wan Fun Control",
    cost,
    video: {
      ...remoteVideo,
      localUrl: output.publicPath,
      fileName: output.fileName
    }
  });
}

async function runVoidVideoInpaintingUtility(req, res, { prompt, referenceVideoUrls, maskVideoUrls, selectedVideoModel }) {
  const videoUrl = firstLocalOutput(referenceVideoUrls);
  if (!videoUrl) {
    return res.status(400).json({ error: "VOID Video Inpainting requires a connected source video." });
  }

  const options = req.body.voidVideoInpainting || {};
  const maskPrompt = String(options.maskPrompt || "").trim();
  const maskVideoUrl = firstLocalOutput(maskVideoUrls);
  if (!maskVideoUrl && !maskPrompt) {
    return res.status(400).json({ error: "VOID Video Inpainting requires either a Mask Prompt or a connected mask video." });
  }

  const endpoint = selectedVideoModel.id;
  const input = {
    video_url: await uploadLocalOutputToFal(videoUrl),
    prompt,
    mask_prompt: maskPrompt,
    enable_pass2_refinement: Boolean(options.enablePass2Refinement),
    negative_prompt: String(options.negativePrompt || ""),
    num_inference_steps: clampInteger(options.numInferenceSteps, 1, 80, 30),
    guidance_scale: clampNumber(options.guidanceScale, 0, 20, 1),
    strength: clampNumber(options.strength, 0, 1, 1),
    num_frames: normalizeVoidVideoFrameCount(options.numFrames),
    enable_safety_checker: options.enableSafetyChecker !== false
  };
  const seed = optionalInteger(options.seed);
  if (seed !== undefined) input.seed = seed;
  if (maskVideoUrl) input.quad_mask_video_url = await uploadLocalOutputToFal(maskVideoUrl);

  const result = await subscribeFal(endpoint, { input, logs: true });
  const remoteVideo = normalizeFalFile(result?.data?.video);

  if (!remoteVideo?.url) {
    return res.status(502).json({ error: "Fal returned no VOID video URL.", raw: result?.data });
  }

  const output = await downloadVideo(req, remoteVideo.url, "void-video-inpainting");
  const cost = estimateVoidVideoInpaintingCost({
    endpoint,
    enablePass2Refinement: input.enable_pass2_refinement,
    hasMaskVideo: Boolean(maskVideoUrl)
  });

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "fal.ai",
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: "VOID video inpainting",
    prompt,
    submittedPrompt: prompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: selectedVideoModel.displayName,
      maskPrompt: input.mask_prompt,
      maskVideoCount: maskVideoUrl ? 1 : 0,
      enablePass2Refinement: input.enable_pass2_refinement,
      numInferenceSteps: input.num_inference_steps,
      guidanceScale: input.guidance_scale,
      strength: input.strength,
      numFrames: input.num_frames,
      enableSafetyChecker: input.enable_safety_checker,
      seed: result?.data?.seed ?? input.seed ?? null,
      sourceVideoCount: 1
    },
    cost,
    remoteVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedVideoModel.displayName,
    seed: result?.data?.seed ?? input.seed,
    cost,
    video: {
      ...remoteVideo,
      label: "SAM 3 Mask",
      localUrl: output.publicPath,
      fileName: output.fileName
    },
    videos: [
      {
        ...remoteVideo,
        label: "SAM 3 Mask",
        localUrl: output.publicPath,
        fileName: output.fileName
      }
    ]
  });
}

async function runWanVaceMaskToVideoUtility(req, res, { prompt, referenceImageUrls, referenceVideoUrls, maskVideoUrls, selectedVideoModel }) {
  const maskVideoUrl = firstLocalOutput(maskVideoUrls);
  if (!maskVideoUrl) {
    return res.status(400).json({ error: "Wan VACE Mask-to-Video requires a connected mask video." });
  }

  if (!referenceImageUrls.length) {
    return res.status(400).json({ error: "Wan VACE Mask-to-Video requires a connected reference image." });
  }

  const endpoint = selectedVideoModel.id;
  const options = req.body.wanVaceMaskToVideo || req.body.wanVaceInpainting || {};
  const resolution = normalizeChoice(options.resolution, ["480p", "580p", "720p"], "720p");
  const videoUrl = firstLocalOutput(referenceVideoUrls);
  const aspectRatio = await resolveWanVaceMaskToVideoAspectRatio({
    value: options.aspectRatio,
    videoUrl,
    maskVideoUrl
  });
  const preparedMedia = await prepareWanVaceMaskToVideoMedia({
    body: req.body,
    videoUrl,
    maskVideoUrl,
    referenceImageUrls: referenceImageUrls.slice(0, 4),
    aspectRatio
  });
  const refImageUrls = await Promise.all(preparedMedia.referenceImageUrls.map((url) => uploadLocalOutputToFal(url)));
  const input = {
    prompt,
    negative_prompt: String(options.negativePrompt || ""),
    task: "inpainting",
    num_frames: clampInteger(options.numFrames, 81, 100, 81),
    frames_per_second: clampInteger(options.fps, 5, 24, 16),
    shift: clampNumber(options.shift, 0, 20, 5),
    resolution,
    aspect_ratio: aspectRatio,
    num_inference_steps: clampInteger(options.numInferenceSteps, 1, 60, 30),
    mask_video_url: await uploadLocalOutputToFal(preparedMedia.maskVideoUrl),
    ref_image_urls: refImageUrls,
    enable_safety_checker: options.enableSafetyChecker !== false,
    enable_prompt_expansion: Boolean(options.enablePromptExpansion),
    preprocess: Boolean(options.preprocess)
  };
  const seed = optionalInteger(options.seed);
  if (preparedMedia.videoUrl) input.video_url = await uploadLocalOutputToFal(preparedMedia.videoUrl);
  if (seed !== undefined) input.seed = seed;

  const result = await subscribeFal(endpoint, { input, logs: true });
  const remoteVideo = normalizeFalFile(result?.data?.video);
  if (!remoteVideo?.url) {
    return res.status(502).json({ error: "Fal returned no Wan VACE Mask-to-Video URL.", raw: result?.data });
  }

  const output = await downloadVideo(req, remoteVideo.url, "wan-vace-mask-to-video");
  const outputVideo = enrichVideoMetadata(remoteVideo, await probeVideoFile(output.filePath));
  const cost = estimateWanVaceInpaintingCost({
    endpoint,
    resolution,
    outputVideo,
    matchInputNumFrames: true,
    numFrames: input.num_frames,
    matchInputFps: true,
    fps: input.frames_per_second
  });

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "fal.ai",
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: "Wan VACE mask-to-video",
    prompt,
    submittedPrompt: prompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      task: input.task,
      resolution,
      aspectRatio,
      numFrames: input.num_frames,
      fps: input.frames_per_second,
      numInferenceSteps: input.num_inference_steps,
      shift: input.shift,
      sourceVideoCount: preparedMedia.videoUrl ? 1 : 0,
      maskVideoCount: 1,
      referenceImageCount: refImageUrls.length,
      paddedMedia: preparedMedia.paddedMedia,
      enableSafetyChecker: input.enable_safety_checker,
      enablePromptExpansion: input.enable_prompt_expansion,
      preprocess: input.preprocess,
      seed: result?.data?.seed ?? input.seed ?? null
    },
    cost,
    remoteVideo: outputVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedVideoModel.displayName,
    seed: result?.data?.seed ?? input.seed,
    cost,
    video: {
      ...outputVideo,
      label: "Wan VACE Mask-to-Video",
      localUrl: output.publicPath,
      fileName: output.fileName
    }
  });
}

async function runWanVaceInpaintingUtility(req, res, { prompt, referenceImageUrls, referenceVideoUrls, maskVideoUrls, selectedVideoModel, outpaintContext = null, outpaintKey = "" }) {
  const videoUrl = firstLocalOutput(referenceVideoUrls);
  if (!videoUrl) {
    return res.status(400).json({ error: "Wan VACE Inpainting requires a connected source video." });
  }

  const maskVideoUrl = firstLocalOutput(maskVideoUrls);
  if (!maskVideoUrl) {
    return res.status(400).json({ error: "Wan VACE Inpainting requires a connected mask video." });
  }

  const endpoint = selectedVideoModel.id;
  const options = req.body.wanVaceInpainting || {};
  const outpaintClient = outpaintContext ? createSingleSubmissionFalClient({ credentials: outpaintKey, endpoint, model: "Video Outpaint" }) : undefined;
  const upload = url => uploadLocalOutputToFal(url, outpaintClient);
  const matchInputNumFrames = options.matchInputNumFrames !== false;
  const matchInputFps = options.matchInputFps !== false;
  const resolution = normalizeChoice(options.resolution, ["auto", "240p", "360p", "480p", "580p", "720p"], "auto");
  const aspectRatio = normalizeChoice(options.aspectRatio, ["auto", "16:9", "1:1", "9:16"], "auto");
  const refImageUrls = await Promise.all(referenceImageUrls.slice(0, 4).map(upload));
  const input = {
    prompt: outpaintContext ? wanOutpaintPrompt(prompt, outpaintContext.plan) : prompt,
    negative_prompt: outpaintContext ? wanOutpaintNegativePrompt(options.negativePrompt) : String(options.negativePrompt || ""),
    match_input_num_frames: matchInputNumFrames,
    match_input_frames_per_second: matchInputFps,
    resolution,
    aspect_ratio: aspectRatio,
    num_inference_steps: clampInteger(options.numInferenceSteps, 1, 60, 30),
    guidance_scale: clampNumber(options.guidanceScale, 0, 20, 5),
    sampler: normalizeChoice(options.sampler, ["unipc", "dpm++", "euler"], "unipc"),
    shift: clampNumber(options.shift, 0, 20, 5),
    video_url: await upload(videoUrl),
    mask_video_url: await upload(maskVideoUrl),
    enable_safety_checker: options.enableSafetyChecker !== false,
    enable_prompt_expansion: Boolean(options.enablePromptExpansion),
    preprocess: Boolean(options.preprocess),
    acceleration: normalizeChoice(options.acceleration, ["none", "low", "regular"], "regular"),
    video_quality: normalizeChoice(options.videoQuality, ["low", "medium", "high", "maximum"], "high"),
    video_write_mode: normalizeChoice(options.videoWriteMode, ["fast", "balanced", "small"], "balanced"),
    num_interpolated_frames: Math.max(0, Math.round(Number(options.numInterpolatedFrames || 0))),
    sync_mode: false,
    return_frames_zip: false
  };
  if (refImageUrls.length) input.ref_image_urls = refImageUrls;
  const seed = optionalInteger(options.seed);
  if (!matchInputNumFrames) input.num_frames = clampInteger(options.numFrames, 81, 241, 81);
  if (!matchInputFps) input.frames_per_second = clampInteger(options.fps, 5, 30, 16);
  if (seed !== undefined) input.seed = seed;

  const result = await subscribeFal(endpoint, { input, logs: true }, {}, outpaintClient, outpaintContext ? outpaintKey : undefined);
  const remoteVideo = normalizeFalFile(result?.data?.video);
  if (!remoteVideo?.url) {
    return res.status(502).json({ error: "Fal returned no Wan VACE video URL.", raw: result?.data });
  }

  let output = await downloadVideo(req, remoteVideo.url, "wan-vace-inpainting", { dependency: Boolean(outpaintContext) });
  let outputVideo = enrichVideoMetadata(remoteVideo, await probeVideoFile(output.filePath));
  const cost = estimateWanVaceInpaintingCost({
    endpoint,
    resolution,
    outputVideo,
    matchInputNumFrames,
    numFrames: input.num_frames,
    matchInputFps,
    fps: input.frames_per_second
  });

  let outpaintFinished;
  if (outpaintContext) {
    outpaintFinished = await finishSeedanceOutpaint(req.body, outpaintContext, output, outputVideo, { finish: videoOutpaintService.finish, probeVideo: probeVideoFile });
    output = outpaintFinished.output;
    outputVideo = outpaintFinished.video;
  }

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "fal.ai",
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: outpaintContext ? "Video outpainting" : "Wan VACE inpainting",
    prompt,
    submittedPrompt: input.prompt,
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      matchInputNumFrames,
      numFrames: input.num_frames || null,
      matchInputFps,
      fps: input.frames_per_second || null,
      resolution,
      aspectRatio,
      numInferenceSteps: input.num_inference_steps,
      guidanceScale: input.guidance_scale,
      sampler: input.sampler,
      shift: input.shift,
      referenceImageCount: refImageUrls.length,
      maskVideoCount: 1,
      enableSafetyChecker: input.enable_safety_checker,
      enablePromptExpansion: input.enable_prompt_expansion,
      preprocess: input.preprocess,
      acceleration: input.acceleration,
      videoQuality: input.video_quality,
      videoWriteMode: input.video_write_mode,
      numInterpolatedFrames: input.num_interpolated_frames,
      seed: result?.data?.seed ?? input.seed ?? null,
      ...(outpaintFinished ? { videoOutpaint: outpaintFinished.details } : {})
    },
    ...(outpaintFinished ? { videoOutpaint: outpaintFinished.details } : {}),
    cost,
    remoteVideo: outputVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedVideoModel.displayName,
    seed: result?.data?.seed ?? input.seed,
    cost,
    video: {
      ...outputVideo,
      label: outpaintContext ? "Video Outpaint" : "Wan VACE",
      localUrl: output.publicPath,
      fileName: output.fileName
    },
    ...(outpaintFinished ? { videoOutpaint: outpaintFinished.details, warning: outpaintFinished.warning } : {})
  });
}

async function runBirefnetUtilityVideo(req, res, { referenceVideoUrls, selectedVideoModel }) {
  const videoUrl = firstLocalOutput(referenceVideoUrls);
  if (!videoUrl) {
    return res.status(400).json({ error: "BiRefNet Video requires a connected video." });
  }

  const endpoint = selectedVideoModel.id;
  const options = req.body.birefnet || {};
  const input = {
    video_url: await uploadLocalOutputToFal(videoUrl),
    model: normalizeChoice(options.model, birefnetModelOptions, "General Use (Light)"),
    operating_resolution: normalizeChoice(options.operatingResolution, birefnetResolutionOptions, "1024x1024"),
    output_mask: Boolean(options.outputMask),
    refine_foreground: options.refineForeground !== false,
    video_output_type: normalizeChoice(options.videoOutputType, ["X264 (.mp4)", "VP9 (.webm)", "PRORES4444 (.mov)", "GIF (.gif)"], "X264 (.mp4)"),
    video_quality: normalizeChoice(options.videoQuality, ["low", "medium", "high", "maximum"], "high"),
    video_write_mode: normalizeChoice(options.videoWriteMode, ["fast", "balanced", "small"], "balanced")
  };
  if (input.operating_resolution === "2304x2304" && input.model !== "General Use (Dynamic)") {
    input.operating_resolution = "2048x2048";
  }

  const result = await subscribeFal(endpoint, { input, logs: true });
  const remoteVideo = normalizeFalFile(result?.data?.video) || findFalMediaFile(result?.data, "video/");
  const remoteMaskVideo = normalizeFalFile(result?.data?.mask_video);

  if (!remoteVideo?.url) {
    return res.status(502).json({ error: "Fal returned no BiRefNet video URL.", raw: result?.data });
  }

  const output = await downloadVideo(req, remoteVideo.url, "birefnet-video");
  const videos = [
    {
      remoteVideo,
      output,
      label: "BiRefNet RGB"
    }
  ];

  if (input.output_mask && remoteMaskVideo?.url && remoteMaskVideo.url !== remoteVideo.url) {
    const maskOutput = await downloadVideo(req, remoteMaskVideo.url, "birefnet-mask-video");
    videos.push({
      remoteVideo: remoteMaskVideo,
      output: maskOutput,
      label: "BiRefNet Mask"
    });
  }

  const cost = estimateFalVideoUtilityCost({
    endpoint,
    amountUsd: 0,
    unitRateUsd: 0,
    units: falTimingSeconds(result) || 0,
    unit: "compute second",
    pricingBasis: "BiRefNet v2 fal.ai video background removal listed at $0 per compute second"
  });
  const outputBytes = videos.reduce((sum, item) => sum + item.output.bytes, 0);

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "fal.ai",
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: "BiRefNet video background removal",
    prompt: "BiRefNet video background removal.",
    submittedPrompt: "BiRefNet video background removal.",
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: input.model,
      operatingResolution: input.operating_resolution,
      outputMask: input.output_mask,
      refineForeground: input.refine_foreground,
      videoOutputType: input.video_output_type,
      videoQuality: input.video_quality,
      videoWriteMode: input.video_write_mode,
      sourceVideoCount: 1
    },
    cost,
    remoteVideo,
    remoteMaskVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedVideoModel.displayName,
    cost,
    video: {
      ...remoteVideo,
      label: videos[0].label,
      localUrl: output.publicPath,
      fileName: output.fileName
    },
    videos: videos.map(({ remoteVideo, output, label }) => ({
      ...remoteVideo,
      label,
      localUrl: output.publicPath,
      fileName: output.fileName
    }))
  });
}

async function runRifeVideoInterpolation(req, res, { referenceVideoUrls, selectedVideoModel }) {
  const videoUrl = firstLocalOutput(referenceVideoUrls);
  if (!videoUrl) {
    return res.status(400).json({ error: "RIFE Video requires a connected video." });
  }

  const endpoint = selectedVideoModel.id;
  const options = req.body.rifeVideo || {};
  const useCalculatedFps = options.useCalculatedFps !== false;
  const input = {
    video_url: await uploadLocalOutputToFal(videoUrl),
    num_frames: clampInteger(options.numFrames, 1, 8, 1),
    use_scene_detection: options.useSceneDetection !== false,
    use_calculated_fps: useCalculatedFps,
    loop: Boolean(options.loop)
  };
  if (!useCalculatedFps) input.fps = clampInteger(options.fps, 1, 120, 24);

  const result = await subscribeFal(endpoint, { input, logs: true });
  const remoteVideo = normalizeFalFile(result?.data?.video);

  if (!remoteVideo?.url) {
    return res.status(502).json({ error: "Fal returned no RIFE video URL.", raw: result?.data });
  }

  const output = await downloadVideo(req, remoteVideo.url, "rife-video-interpolation");
  const cost = estimateFalVideoUtilityCost({
    endpoint,
    pricingBasis: "RIFE video interpolation fal.ai request; local price estimate not configured"
  });

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "fal.ai",
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: "RIFE video frame interpolation",
    prompt: `RIFE interpolation: ${input.num_frames} in-between frame${input.num_frames === 1 ? "" : "s"}.`,
    submittedPrompt: "",
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: selectedVideoModel.displayName,
      numFrames: input.num_frames,
      useSceneDetection: input.use_scene_detection,
      useCalculatedFps: input.use_calculated_fps,
      fps: input.fps || null,
      loop: input.loop,
      sourceVideoCount: 1
    },
    cost,
    remoteVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedVideoModel.displayName,
    cost,
    video: {
      ...remoteVideo,
      label: selectedVideoModel.displayName,
      localUrl: output.publicPath,
      fileName: output.fileName
    }
  });
}

async function runBytedanceVideoUpscaler(req, res, { referenceVideoUrls, selectedVideoModel }) {
  const videoUrl = firstLocalOutput(referenceVideoUrls);
  if (!videoUrl) {
    return res.status(400).json({ error: "Bytedance Video Upscaler requires a connected video." });
  }

  const endpoint = selectedVideoModel.id;
  const options = req.body.bytedanceVideoUpscaler || {};
  const scaleRatio = optionalNumber(options.scaleRatio);
  const input = {
    video_url: await uploadLocalOutputToFal(videoUrl),
    target_resolution: normalizeChoice(options.targetResolution, bytedanceUpscalerResolutionOptions, "1080p"),
    target_fps: normalizeChoice(options.targetFps, bytedanceUpscalerFpsOptions, "30fps"),
    enhancement_preset: normalizeChoice(options.enhancementPreset, bytedanceUpscalerPresetOptions, "general"),
    enhancement_tier: normalizeChoice(options.enhancementTier, bytedanceUpscalerTierOptions, "standard"),
    fidelity: normalizeChoice(options.fidelity, bytedanceUpscalerFidelityOptions, "high")
  };
  if (scaleRatio !== undefined) input.scale_ratio = Math.min(10, Math.max(1.1, scaleRatio));

  const result = await subscribeFal(endpoint, { input, logs: true });
  const remoteVideo = normalizeFalFile(result?.data?.video);

  if (!remoteVideo?.url) {
    return res.status(502).json({ error: "Fal returned no Bytedance upscaled video URL.", raw: result?.data });
  }

  const output = await downloadVideo(req, remoteVideo.url, "bytedance-video-upscaler");
  const outputVideo = enrichVideoMetadata(remoteVideo, await probeVideoFile(output.filePath));
  const cost = estimateBytedanceVideoUpscalerCost({
    endpoint,
    targetResolution: input.target_resolution,
    targetFps: input.target_fps,
    enhancementTier: input.enhancement_tier,
    duration: result?.data?.duration ?? outputVideo.duration
  });

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: "fal.ai",
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: "Bytedance video upscale",
    prompt: bytedanceUpscalerPromptLabel(input),
    submittedPrompt: "",
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: selectedVideoModel.displayName,
      targetResolution: input.target_resolution,
      targetFps: input.target_fps,
      enhancementPreset: input.enhancement_preset,
      enhancementTier: input.enhancement_tier,
      fidelity: input.fidelity,
      scaleRatio: input.scale_ratio || null,
      durationSeconds: cost.durationSeconds || null,
      sourceVideoCount: 1
    },
    cost,
    remoteVideo: outputVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedVideoModel.displayName,
    cost,
    video: {
      ...outputVideo,
      label: selectedVideoModel.displayName,
      localUrl: output.publicPath,
      fileName: output.fileName
    }
  });
}

async function runTopazVideoUpscaler(req, res, { referenceVideoUrls, selectedVideoModel }) {
  const videoUrl = firstLocalOutput(referenceVideoUrls);
  if (!videoUrl) {
    return res.status(400).json({ error: "Topaz Video Upscale requires a connected video." });
  }

  const runtimeProvider = resolveFalKreaProvider({
    falKey: process.env.FAL_KEY,
    kreaKey: process.env.KREA_API_KEY
  });
  if (!runtimeProvider) {
    return res.status(400).json({ error: "Topaz Video Upscale needs an enabled Fal or Krea API key in Settings." });
  }
  const endpoint = runtimeProvider === "fal"
    ? selectedVideoModel.id
    : kreaEndpointForModel("videoEnhance", selectedVideoModel.displayName);
  const options = req.body.topazVideoUpscaler || {};
  const targetFps = optionalInteger(options.targetFps);
  const selectedModelName = normalizeChoice(options.model, topazUpscalerModelOptions, "Proteus");
  let input;
  let result;
  let remoteVideo;
  if (runtimeProvider === "fal") {
    input = {
      video_url: await uploadLocalOutputToFal(videoUrl),
      model: selectedModelName,
      upscale_factor: clampNumber(options.upscaleFactor, 1, 8, 2),
      H264_output: Boolean(options.h264Output)
    };
    if (targetFps !== undefined) input.target_fps = Math.min(120, Math.max(16, targetFps));
    addOptionalRangeInput(input, "compression", options.compression, 0, 1);
    addOptionalRangeInput(input, "noise", options.noise, 0, 1);
    addOptionalRangeInput(input, "halo", options.halo, 0, 1);
    addOptionalRangeInput(input, "grain", options.grain, 0, 0.1);
    addOptionalRangeInput(input, "recover_detail", options.recoverDetail, 0, 1);
    result = await subscribeFal(endpoint, { input, logs: true });
    remoteVideo = normalizeFalFile(result?.data?.video);
  } else {
    const source = await resolveLocalAssetPath(videoUrl);
    const metadata = await probeVideoFile(source.filePath);
    const scale = clampNumber(options.upscaleFactor, 1, 8, 2);
    const modelMap = {
      "Proteus": "prob-4",
      "Artemis HQ": "ahq-12",
      "Artemis MQ": "amq-13",
      "Artemis LQ": "alq-13",
      "Nyx": "nyx-3",
      "Gaia HQ": "ghq-5",
      "Gaia CG": "gcg-5"
    };
    input = {
      video_url: await uploadLocalOutputToKrea(videoUrl),
      target_width: metadata.width ? Math.min(8000, Math.round(metadata.width * scale)) : undefined,
      target_height: metadata.height ? Math.min(8000, Math.round(metadata.height * scale)) : undefined,
      enhancement: true,
      enhancement_video_type: "Progressive",
      enhancement_model: modelMap[selectedModelName] || "prob-4",
      enhancement_parameters: "Manual",
      enhancement_compression: options.compression ?? 0.1,
      enhancement_recover_details: options.recoverDetail ?? 0.7,
      enhancement_reduce_noise: options.noise ?? 0.3,
      enhancement_reduce_halo: options.halo ?? 0.4,
      frame_interpolation: targetFps !== undefined,
      frame_interpolation_fps: targetFps !== undefined ? Math.min(240, Math.max(15, targetFps)) : undefined,
      grain: Number(options.grain || 0) > 0,
      grain_strength: Number(options.grain || 0) > 0 ? clampNumber(options.grain, 0, 0.1, 0.02) : undefined,
      video_output_preset: Boolean(options.h264Output) ? "h264-high" : "h265-main"
    };
    result = await runKreaGeneration({ endpoint, input, label: "Topaz Video Upscale", waitUntilTerminal: true });
    const remoteUrl = extractKreaJobResultUrl(result.job);
    remoteVideo = remoteUrl
      ? { url: remoteUrl, content_type: "video/mp4", file_name: "topaz-video-upscale.mp4" }
      : null;
  }

  if (!remoteVideo?.url) {
    return res.status(502).json({
      error: `${runtimeProvider === "fal" ? "Fal" : "Krea"} returned no Topaz upscaled video URL.`,
      raw: runtimeProvider === "fal" ? result?.data : result?.job
    });
  }

  const output = await downloadVideo(req, remoteVideo.url, "topaz-video-upscale");
  const outputVideo = enrichVideoMetadata(remoteVideo, await probeVideoFile(output.filePath));
  const billingTier = normalizeChoice(options.billingResolutionTier, topazUpscalerBillingTierOptions, "auto");
  const estimatedCost = estimateTopazVideoUpscalerCost({
    endpoint,
    model: runtimeProvider === "fal" ? input.model : selectedModelName,
    targetFps: runtimeProvider === "fal" ? input.target_fps : input.frame_interpolation_fps,
    billingResolutionTier: billingTier,
    remoteVideo: outputVideo,
    duration: runtimeProvider === "fal" ? result?.data?.duration ?? outputVideo.duration : outputVideo.duration
  });
  const cost = runtimeProvider === "fal"
    ? estimatedCost
    : {
        ...estimatedCost,
        amountUsd: null,
        unitRateUsd: null,
        pricingBasis: "Topaz video enhancement through Krea; current public API documentation does not list a fixed local estimate",
        pricingSource: "krea-api-docs-2026-07-30"
      };

  await appendHistory({
    id: result.requestId || randomUUID(),
    createdAt: new Date().toISOString(),
    mediaType: "video",
    provider: runtimeProvider === "fal" ? "fal.ai" : "Krea",
    modelName: selectedVideoModel.displayName,
    endpoint,
    mode: "Topaz video upscale",
    prompt: topazUpscalerPromptLabel(input, billingTier),
    submittedPrompt: "",
    project: projectFromBody(req.body),
    node: nodeFromBody(req.body),
    settings: {
      model: runtimeProvider === "fal" ? input.model : selectedModelName,
      upscaleFactor: runtimeProvider === "fal" ? input.upscale_factor : clampNumber(options.upscaleFactor, 1, 8, 2),
      targetFps: runtimeProvider === "fal" ? input.target_fps || "source" : input.frame_interpolation_fps || "source",
      h264Output: runtimeProvider === "fal" ? input.H264_output : input.video_output_preset === "h264-high",
      billingResolutionTier: cost.billingResolutionTier || billingTier,
      compression: runtimeProvider === "fal" ? input.compression ?? null : input.enhancement_compression,
      noise: runtimeProvider === "fal" ? input.noise ?? null : input.enhancement_reduce_noise,
      halo: runtimeProvider === "fal" ? input.halo ?? null : input.enhancement_reduce_halo,
      grain: runtimeProvider === "fal" ? input.grain ?? null : input.grain_strength ?? null,
      recoverDetail: runtimeProvider === "fal" ? input.recover_detail ?? null : input.enhancement_recover_details,
      runtimeProvider,
      durationSeconds: cost.durationSeconds || null,
      sourceVideoCount: 1
    },
    cost,
    remoteVideo: outputVideo,
    localVideo: output.publicPath,
    outputFileName: output.fileName,
    outputBytes: output.bytes
  });

  return res.json({
    requestId: result.requestId,
    endpoint,
    modelName: selectedVideoModel.displayName,
    cost,
    video: {
      ...outputVideo,
      label: selectedVideoModel.displayName,
      localUrl: output.publicPath,
      fileName: output.fileName
    }
  });
}

app.post(
  "/api/generate",
  upload.fields([
    { name: "startFrame", maxCount: 1 },
    { name: "endFrame", maxCount: 1 },
    { name: "references", maxCount: 30 }
  ]),
  async (req, res) => {
    try {
      const prompt = String(req.body.prompt || "").trim();
      if (!prompt) {
        return res.status(400).json({ error: "Prompt is required." });
      }
      const selectedVideoModel = resolveVideoModel(req.body.model);
      const seedance25 = isSeedance25Model(selectedVideoModel.displayName);

      const runtimeProvider = resolveSeedanceRuntimeProvider({
        falKey: process.env.FAL_KEY,
        kreaKey: process.env.KREA_API_KEY
      }) || (atlasMediaEnabled() ? "atlas" : "");
      if (!runtimeProvider) {
        return res.status(400).json({ error: "Seedance needs an enabled Fal, Krea, or Atlas Cloud API key in Settings." });
      }
      const atlasApiKey = runtimeProvider === "atlas" ? String(process.env.ATLAS_API_KEY || "").trim() : "";

      const startFrame = req.files?.startFrame?.[0];
      const endFrame = req.files?.endFrame?.[0];
      const references = (req.files?.references || []).slice(0, runtimeProvider === "atlas" ? undefined : seedance25 ? seedance25ReferenceLimits.images : seedanceImageReferenceLimit);
      const referenceNames = parseReferenceNames(req.body.referenceNames, references.length);

      if (endFrame && !startFrame) {
        return res.status(400).json({ error: "End frame requires a start frame." });
      }

      const seedanceResolutionOptions = ["480p", "720p", "1080p", "4k"];
      const resolution = seedance25
        ? normalizeSeedance25Resolution(req.body.resolution)
        : normalizeChoice(req.body.resolution, seedanceResolutionOptions, "720p");
      const duration = seedance25
        ? normalizeSeedance25Duration(req.body.duration)
        : normalizeChoice(req.body.duration, ["auto", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"], "15");
      const aspectRatio = seedance25
        ? normalizeSeedance25AspectRatio(req.body.aspectRatio)
        : normalizeChoice(req.body.aspectRatio, ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"], "21:9");
      const generateAudio = normalizeVideoGenerateAudio(req.body.generateAudio);
      const seed = req.body.seed ? Number(req.body.seed) : undefined;

      const route = resolveRoute({ startFrame, references, modelName: selectedVideoModel.displayName });
      let promptForFal = route.kind === "reference-to-video"
        ? rewriteSeedanceReferenceMentions(prompt, referenceNames, { bracketed: seedance25 })
        : prompt;
      const uploadedFiles = [];
      let endpoint;
      let requestId;
      let resultSeed = seed ?? null;
      let remoteVideo;
      let providerName;
      let cost;

      if (runtimeProvider === "atlas") {
        const asset = async (file) => file ? { buffer: await readFile(file.path), mimeType: file.mimetype, fileName: file.originalname, filePath: file.path } : "";
        const imageAssets = [];
        for (const file of references) imageAssets.push(await asset(file));
        const result = await atlasMedia.video({ model: selectedVideoModel.displayName, prompt: promptForFal,
          startImage: await asset(startFrame), endImage: await asset(endFrame), images: imageAssets,
          duration: req.body.duration || duration, resolution: req.body.resolution || resolution,
          aspectRatio: req.body.aspectRatio || aspectRatio, generateAudio, seed }, atlasApiKey);
        ({ endpoint, requestId, remoteVideo, cost } = result);
        promptForFal = result.input.prompt;
        cost = { ...cost, aspectRatio: result.sourceAspect ? "source frame" : aspectRatio };
        providerName = "Atlas Cloud";
      } else if (runtimeProvider === "fal") {
        const input = {
          prompt: promptForFal,
          resolution,
          duration,
          aspect_ratio: aspectRatio,
          generate_audio: generateAudio
        };
        if (seedance25) input.end_user_id = seedanceEndUserId;
        if (Number.isInteger(seed)) input.seed = seed;

        if (route.kind === "image-to-video") {
          const imageUrl = await uploadToFal(startFrame);
          uploadedFiles.push({ role: "startFrame", local: startFrame.filename, url: imageUrl });
          input.image_url = imageUrl;
          if (endFrame) {
            const endImageUrl = await uploadToFal(endFrame);
            uploadedFiles.push({ role: "endFrame", local: endFrame.filename, url: endImageUrl });
            input.end_image_url = endImageUrl;
          }
        }

        if (route.kind === "reference-to-video") {
          const imageUrls = [];
          for (const reference of references) {
            const referenceUrl = await uploadToFal(reference);
            imageUrls.push(referenceUrl);
            uploadedFiles.push({ role: "reference", name: referenceNames[imageUrls.length - 1], local: reference.filename, url: referenceUrl });
          }
          input.image_urls = imageUrls;
        }

        endpoint = route.endpoint;
        const result = await subscribeFal(endpoint, {
          input,
          logs: true,
          onQueueUpdate: (update) => {
            if (update.status === "IN_PROGRESS") {
              for (const log of update.logs || []) console.log(`[fal] ${log.message}`);
            }
          }
        });
        requestId = result.requestId;
        resultSeed = result?.data?.seed ?? resultSeed;
        remoteVideo = result?.data?.video;
        providerName = "fal.ai";
        cost = seedance25
          ? estimateSeedance25FalCost({ duration, resolution, hasVideoReference: false })
          : estimateSeedanceCost({ duration, resolution, aspectRatio, endpoint, routeKind: route.kind });
        cost.aspectRatio = aspectRatio;
        cost.routeKind = route.kind;
        if (!remoteVideo?.url) {
          return res.status(502).json({ error: "Fal returned no video URL.", raw: result?.data });
        }
      } else {
        const input = {
          prompt: promptForFal,
          resolution,
          duration: duration === "auto" ? "auto" : durationToSeconds(duration),
          aspect_ratio: aspectRatio,
          generate_audio: generateAudio
        };
        if (Number.isInteger(seed)) input.seed = seed;

        if (route.kind === "image-to-video") {
          const imageUrl = await uploadToKrea(startFrame);
          uploadedFiles.push({ role: "startFrame", local: startFrame.filename, url: imageUrl });
          input.start_image = imageUrl;
          if (endFrame) {
            const endImageUrl = await uploadToKrea(endFrame);
            uploadedFiles.push({ role: "endFrame", local: endFrame.filename, url: endImageUrl });
            input.end_image = endImageUrl;
          }
        }

        if (route.kind === "reference-to-video") {
          const imageUrls = [];
          for (const reference of references) {
            const referenceUrl = await uploadToKrea(reference);
            imageUrls.push(referenceUrl);
            uploadedFiles.push({ role: "reference", name: referenceNames[imageUrls.length - 1], local: reference.filename, url: referenceUrl });
          }
          input.reference_images = imageUrls;
        }

        endpoint = kreaSeedanceEndpoint(selectedVideoModel.displayName);
        const result = await runKreaSeedanceGeneration({ endpoint, input });
        requestId = result.requestId;
        remoteVideo = result.remoteVideo;
        providerName = "Krea";
        cost = estimateKreaSeedanceCost({
          modelName: selectedVideoModel.displayName,
          durationSeconds: durationToSeconds(duration),
          resolution,
          hasVideoReference: false
        });
        cost.aspectRatio = aspectRatio;
        cost.routeKind = route.kind;
      }

      const output = await downloadVideo(req, remoteVideo.url, route.kind, { removeAudio: !generateAudio });
      const historyItem = {
        id: requestId || randomUUID(),
        createdAt: new Date().toISOString(),
        mediaType: "video",
        provider: providerName,
        modelName: selectedVideoModel.displayName,
        prompt,
        submittedPrompt: promptForFal,
        endpoint,
        mode: route.label,
        project: {
          id: "video",
          name: "Video"
        },
        referenceNames,
        settings: {
          resolution,
          duration,
          aspectRatio,
          generateAudio,
          audioEnforcement: videoAudioEnforcementMode(generateAudio),
          seed: resultSeed,
          runtimeProvider
        },
        cost,
        uploadedFiles,
        remoteVideo,
        localVideo: output.publicPath,
        outputFileName: output.fileName,
        outputBytes: output.bytes
      };

      await appendHistory(historyItem);

      res.json({
        requestId,
        seed: resultSeed,
        endpoint,
        provider: providerName,
        modelName: selectedVideoModel.displayName,
        mode: route.label,
        cost,
        video: {
          ...remoteVideo,
          localUrl: output.publicPath,
          fileName: output.fileName
        }
      });
    } catch (error) {
      console.error(error);
      sendApiError(res, error, "Generation failed.");
    }
  }
);

app.use("/api", (error, _req, res, _next) => {
  console.error(error);
  sendApiError(res, error, "API request failed.");
});

const httpServer = app.listen(port, "127.0.0.1", () => {
  console.log(`NewtNode server running on http://127.0.0.1:${port}`);
  pricingRefresh.start();
});
httpServer.on("close", () => pricingRefresh.stop());

httpServer.on("error", (error) => {
  console.error("NewtNode server failed to start.", error);
});

function resolveRoute({ startFrame, references, modelName = "Seedance 2.0" }) {
  const seedance25 = isSeedance25Model(modelName);
  if (startFrame) {
    return {
      kind: "image-to-video",
      label: "Image to video",
      endpoint: seedance25 ? seedance25FalEndpoint("image-to-video") : "bytedance/seedance-2.0/image-to-video"
    };
  }

  if (references?.length) {
    return {
      kind: "reference-to-video",
      label: "Reference to video",
      endpoint: seedance25 ? seedance25FalEndpoint("reference-to-video") : "bytedance/seedance-2.0/reference-to-video"
    };
  }

  return {
    kind: "text-to-video",
    label: "Text to video",
    endpoint: seedance25 ? seedance25FalEndpoint("text-to-video") : "bytedance/seedance-2.0/text-to-video"
  };
}

function normalizeChoice(value, choices, fallback) {
  const normalized = String(value || fallback);
  return choices.includes(normalized) ? normalized : fallback;
}


function normalizeHunyuan3DImageViewUrls(body = {}) {
  const viewOrder = ["front", "back", "left", "right", "top", "bottom", "leftFront", "rightFront"];
  const viewUrls = body.imageViewUrls && typeof body.imageViewUrls === "object" && !Array.isArray(body.imageViewUrls) ? body.imageViewUrls : {};
  const normalized = {};

  viewOrder.forEach((view) => {
    const url = String(viewUrls[view] || "").trim();
    if (isLocalAssetUrl(url)) normalized[view] = url;
  });

  const legacyUrls = Array.isArray(body.imageUrls) ? body.imageUrls.filter(isLocalAssetUrl).slice(0, viewOrder.length) : [];
  legacyUrls.forEach((url, index) => {
    const view = viewOrder[index];
    if (!normalized[view]) normalized[view] = url;
  });

  return normalized;
}

function parseReferenceNames(rawValue, count) {
  let names = [];

  try {
    names = JSON.parse(rawValue || "[]");
  } catch {
    names = [];
  }

  return normalizeReferenceNames(names, count);
}

function normalizeReferenceNames(names, count, fallbackPrefix = "Image") {
  const usedNames = new Set();
  return Array.from({ length: count }, (_value, index) => {
    const fallback = `${fallbackPrefix}${index + 1}`;
    const baseName = cleanReferenceName(Array.isArray(names) ? names[index] : "") || fallback;
    return uniqueReferenceName(baseName, usedNames);
  });
}

function rewriteReferenceMentions(prompt, referenceNames) {
  if (Array.isArray(referenceNames)) {
    return rewriteReferenceMentions(prompt, { imageNames: referenceNames });
  }

  const mentionMap = new Map();
  const imageNames = referenceNames?.imageNames || [];
  const videoNames = referenceNames?.videoNames || [];
  const audioNames = referenceNames?.audioNames || [];

  imageNames.forEach((name, index) => {
    mentionMap.set(name.toLowerCase(), `@Image${index + 1}`);
  });
  videoNames.forEach((name, index) => {
    mentionMap.set(name.toLowerCase(), `@Video${index + 1}`);
  });
  audioNames.forEach((name, index) => {
    mentionMap.set(name.toLowerCase(), `@Audio${index + 1}`);
  });

  return prompt.replace(/@([A-Za-z0-9_-]+)/g, (fullMatch, name) => mentionMap.get(name.toLowerCase()) || fullMatch);
}

function rewriteSeedanceReferenceMentions(prompt, referenceNames, { bracketed = false } = {}) {
  const rewritten = rewriteReferenceMentions(prompt, referenceNames);
  if (!bracketed) return rewritten;
  return rewritten.replace(/@(Image|Video)(\d+)/g, "[$1$2]");
}

function cleanReferenceName(value) {
  return String(value || "")
    .replace(/^@+/, "")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 28);
}

function cleanImagePromptLabel(value) {
  return String(value || "")
    .replace(/[^@A-Za-z0-9_. -]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function imageReferenceLabelPrompt(label) {
  const cleanLabel = cleanImagePromptLabel(label);
  if (!cleanLabel) return "";
  if (/composer/i.test(cleanLabel)) {
    return `Reference image label: ${cleanLabel}. This is a Composer frame for composition and blocking control. Use its camera angle, framing, horizon, subject silhouette, pose direction, object placement, scale relationships, and negative space as the layout guide. Do not copy viewport guide lines, grid lines, blue material, or primitive geometry as final image details.`;
  }

  return `Reference image label: ${cleanLabel}`;
}

function safePathSegment(value) {
  return String(value || "mood-board")
    .replace(/[^A-Za-z0-9_-]/g, "-")
    .slice(0, 80) || "mood-board";
}

function timestampForFileName(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, "-");
}

function safeWorkflowFileName(value) {
  const fileName = path.basename(String(value || ""));
  if (!fileName.toLowerCase().endsWith(".json")) return "";
  return fileName.replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 120);
}

function workflowFileNameForName(name) {
  return `${safePathSegment(name || "workflow")}.json`;
}

function uniqueWorkflowFileName(name, workflows) {
  const usedNames = new Set(workflows.map((workflow) => workflow.fileName.toLowerCase()));
  const baseName = safePathSegment(name || "workflow") || "workflow";
  let fileName = workflowFileNameForName(baseName);
  let suffix = 2;

  while (usedNames.has(fileName.toLowerCase())) {
    fileName = `${baseName}-${suffix}.json`;
    suffix += 1;
  }

  return fileName;
}

function safeRelativeAssetPath(value) {
  const normalized = path.normalize(String(value || "").replace(/^[/\\]+/, ""));
  if (!normalized || path.isAbsolute(normalized) || normalized.startsWith("..")) return "";
  return normalized;
}

function safePackageFileName(value, fallback = "asset") {
  const extension = path.extname(String(value || ""));
  const base = path
    .basename(String(value || fallback), extension)
    .replace(/[^A-Za-z0-9_.-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70) || fallback;
  const safeExtension = extension.replace(/[^A-Za-z0-9.]+/g, "").slice(0, 16);
  return `${base}${safeExtension || ""}`;
}

function workflowPackagePublicPath(workflowId, relativePath) {
  return `${workflowAssetsPrefix}/${encodeURIComponent(workflowId)}/${relativePath.split(path.sep).map(encodeURIComponent).join("/")}`;
}

function workflowPackagePathFromSaveRequest(body, existing, name) {
  const explicitPackagePath = normalizeWorkflowPackagePath(body.packagePath || body.workflowPackagePath);
  if (explicitPackagePath) return explicitPackagePath;

  const existingPackagePath = normalizeWorkflowPackagePath(existing?.packagePath || existing?.package?.rootPath);
  if (existingPackagePath && !body.packageParentPath) return existingPackagePath;

  const parentPath = normalizeWorkflowPackagePath(body.packageParentPath);
  if (!parentPath) return "";
  return path.join(parentPath, safePathSegment(name || "workflow"));
}

function normalizeWorkflowPackagePath(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return path.resolve(raw);
}

function workflowPackageContextFromBody(body = {}) {
  const packagePath = normalizeWorkflowPackagePath(body.workflowPackagePath || body.packagePath);
  if (!packagePath) return null;

  return {
    id: String(body.workflowPackageId || body.projectId || body.id || randomUUID()).trim(),
    packagePath
  };
}

async function ensureWorkflowPackageDirs(packagePath) {
  const metadataDir = path.join(packagePath, workflowPackageMetadataDirName);
  await Promise.all([
    mkdir(packagePath, { recursive: true }),
    mkdir(path.join(packagePath, workflowPackageInputDirName), { recursive: true }),
    mkdir(path.join(packagePath, workflowPackageOutputDirName), { recursive: true }),
    mkdir(path.join(packagePath, workflowPackageDependencyDirName), { recursive: true }),
    mkdir(path.join(packagePath, workflowPackageThumbnailDirName), { recursive: true }),
    mkdir(metadataDir, { recursive: true })
  ]);
  await hideWorkflowPackageMetadataDir(metadataDir);
}

async function hideWorkflowPackageMetadataDir(metadataDir) {
  if (process.platform !== "win32") return;
  try {
    await execFile("attrib.exe", ["+h", metadataDir], { windowsHide: true, timeout: 5000 });
  } catch {
    // Hiding package metadata is cosmetic; package loading should not depend on it.
  }
}

async function createManagedAssetTarget(requestLike, kind, extension = "", assetGroup = workflowPackageOutputDirName, options = {}) {
  const body = requestLike?.body || {};
  const packageContext = workflowPackageContextFromBody(body);
  const inputExtension = extension || path.extname(String(kind || ""));
  const preferredBaseName = safeOutputFileBaseName(options.fileNameBase || body.outputFileNameBase);

  if (packageContext?.packagePath) {
    await ensureWorkflowPackageDirs(packageContext.packagePath);
    const assetDir = path.join(packageContext.packagePath, assetGroup);
    await mkdir(assetDir, { recursive: true });
    const fileName = inputExtension
      ? await uniqueManagedFileName(assetDir, preferredBaseName, kind, inputExtension)
      : safePackageFileName(kind || "asset");
    const relativePath = path.join(assetGroup, fileName);
    return {
      fileName,
      relativePath: relativePath.split(path.sep).join("/"),
      filePath: path.join(packageContext.packagePath, relativePath),
      publicPath: workflowPackagePublicPath(packageContext.id, relativePath)
    };
  }

  const workflowDir = localWorkflowAssetDirName(body);
  const root = assetGroup === workflowPackageInputDirName ? uploadsDir : outputsDir;
  const relativeRoot = assetGroup === workflowPackageInputDirName ? workflowDir : path.join(workflowDir, assetGroup === workflowPackageOutputDirName ? "" : assetGroup);
  const targetDir = path.join(root, relativeRoot);
  await mkdir(targetDir, { recursive: true });

  const fileName = inputExtension
    ? await uniqueManagedFileName(targetDir, preferredBaseName, kind, inputExtension)
    : safePackageFileName(kind || "asset");
  const relativePath = path.join(relativeRoot, fileName);
  return {
    fileName,
    relativePath: relativePath.split(path.sep).join("/"),
    filePath: path.join(root, relativePath),
    publicPath: `/${assetGroup === workflowPackageInputDirName ? "uploads" : "outputs"}/${relativePath.split(path.sep).map(encodeURIComponent).join("/")}`
  };
}

function localWorkflowAssetDirName(body = {}) {
  return safePathSegment(body.workflowName || body.projectName || body.workflowFileName || body.projectId || "Untitled-node-project");
}

async function moveUploadedFile(sourcePath, targetPath) {
  await mkdir(path.dirname(targetPath), { recursive: true });
  await rm(targetPath, { force: true }).catch(() => {});
  try {
    await rename(sourcePath, targetPath);
  } catch (error) {
    if (error?.code !== "EXDEV") throw error;
    await copyFile(sourcePath, targetPath);
    await rm(sourcePath, { force: true });
  }
}

async function hydrateWorkflowPackage(workflow) {
  const packagePath = normalizeWorkflowPackagePath(workflow.packagePath || workflow.package?.rootPath);
  if (!packagePath) return workflow;

  const workflowFileName = safeWorkflowFileName(workflow.package?.workflowFileName || workflow.fileName) || workflowFileNameForName(workflow.name || "workflow");
  const packageWorkflowPath = path.join(packagePath, workflowFileName);
  try {
    const packagedWorkflow = JSON.parse(await readFile(packageWorkflowPath, "utf8"));
    const workflowId = workflow.id || packagedWorkflow.id;
    return {
      ...workflow,
      ...packagedWorkflow,
      id: workflowId,
      updatedAt: workflow.updatedAt || packagedWorkflow.updatedAt,
      packagePath,
      fileName: workflow.fileName || packagedWorkflow.fileName || workflowFileName,
      package: {
        ...(packagedWorkflow.package || {}),
        ...(workflow.package || {}),
        rootPath: packagePath,
        workflowFileName
      },
      graph: rewriteWorkflowPackageAssetReferences(packagedWorkflow.graph || workflow.graph, workflowId, packagePath)
    };
  } catch {
    return { ...workflow, packagePath };
  }
}

async function findRegisteredWorkflowPackage(workflowId) {
  const workflows = await readSavedWorkflows({ includeAll: true });
  return workflows.find((workflow) => String(workflow.id || "") === String(workflowId || "") && workflow.packagePath);
}

function normalizeWorkflowPackageRegistration(value) {
  const id = String(value?.id || randomUUID()).trim();
  const name = String(value?.name || "Untitled node project").trim() || "Untitled node project";
  const packagePath = normalizeWorkflowPackagePath(value?.packagePath || value?.package?.rootPath);
  if (!packagePath) throw new Error("Workflow package is missing its package path.");
  if (!existsSync(packagePath)) throw new Error(`Workflow package path is not accessible: ${packagePath}`);
  const fileName = safeWorkflowFileName(value?.fileName || value?.package?.workflowFileName) || workflowFileNameForName(name);
  const now = new Date().toISOString();

  return {
    ...value,
    id,
    name,
    fileName,
    createdAt: value?.createdAt || now,
    updatedAt: now,
    packagePath,
    package: {
      ...(value.package || {}),
      rootPath: packagePath,
      workflowFileName: fileName,
      assetBaseUrl: `${workflowAssetsPrefix}/${encodeURIComponent(id)}`
    },
    graph: projectGraphForStorage(value?.graph)
  };
}

async function writeWorkflowPackage(workflow, packagePath) {
  await ensureWorkflowPackageDirs(packagePath);
  const workflowFileName = workflowFileNameForName(workflow.name || "workflow");
  const assets = await copyWorkflowAssetsToPackage(workflow.graph, workflow.id, packagePath);
  const graph = rewriteWorkflowAssetUrls(workflow.graph, assets.urlMap);
  const updatedAt = new Date().toISOString();
  const packagedWorkflow = {
    ...workflow,
    fileName: workflow.fileName || workflowFileName,
    updatedAt,
    packagePath,
    package: {
      id: workflow.id,
      name: workflow.name,
      rootPath: packagePath,
      workflowFileName,
      assetBaseUrl: `${workflowAssetsPrefix}/${encodeURIComponent(workflow.id)}`,
      savedAt: updatedAt
    },
    graph
  };
  const manifest = {
    app: "NewtNode",
    version: 1,
    workflowId: workflow.id,
    workflowName: workflow.name,
    workflowFileName,
    updatedAt,
    assets: assets.manifest
  };

  await writeJsonAtomic(path.join(packagePath, workflowFileName), packagedWorkflow);
  await writeJsonAtomic(workflowPackageManifestPath(packagePath), manifest);
  await rm(legacyWorkflowPackageManifestPath(packagePath), { force: true }).catch(() => {});
  return packagedWorkflow;
}

function workflowPackageManifestPath(packagePath) {
  return path.join(packagePath, workflowPackageMetadataDirName, workflowPackageManifestFileName);
}

function legacyWorkflowPackageManifestPath(packagePath) {
  return path.join(packagePath, workflowPackageManifestFileName);
}

async function copyWorkflowAssetsToPackage(graph, workflowId, packagePath) {
  const urls = collectWorkflowAssetUrls(graph);
  const urlMap = new Map();
  const manifest = [];
  const usedTargets = new Set();
  const previousManifest = await readJsonFile(workflowPackageManifestPath(packagePath), null);
  const previousAssetsBySource = new Map(
    (Array.isArray(previousManifest?.assets) ? previousManifest.assets : [])
      .filter((asset) => asset?.source && asset?.relativePath && !asset?.missing)
      .map((asset) => [asset.source, asset])
  );

  for (const publicPath of urls) {
    try {
      const source = await resolveLocalAssetPath(publicPath);
      const assetGroup = workflowPackageAssetGroup(publicPath);
      const existingPackagePath = workflowPackageRelativePath(publicPath, workflowId);
      if (existingPackagePath && path.resolve(source.filePath) === path.resolve(packagePath, existingPackagePath)) {
        urlMap.set(publicPath, publicPath);
        manifest.push({
          source: publicPath,
          url: publicPath,
          relativePath: existingPackagePath.split(path.sep).join("/"),
          group: assetGroup,
          fileName: path.basename(existingPackagePath)
        });
        continue;
      }

      const sourceMetadata = await stat(source.filePath);
      const previousAsset = previousAssetsBySource.get(publicPath);
      const reusableRelativePath = safeRelativeAssetPath(previousAsset?.relativePath);
      const reusableTargetPath = reusableRelativePath ? path.join(packagePath, reusableRelativePath) : "";
      const reusableTargetMetadata = reusableTargetPath ? await stat(reusableTargetPath).catch(() => null) : null;
      const previousSourceMetadataMatches =
        Number(previousAsset?.sourceSize) === sourceMetadata.size &&
        Number(previousAsset?.sourceMtimeMs) === sourceMetadata.mtimeMs;
      const legacyManifestAssetMatches =
        previousAsset?.sourceSize == null &&
        previousAsset?.sourceMtimeMs == null &&
        reusableTargetMetadata?.size === sourceMetadata.size;
      const canReusePreviousAsset = Boolean(
        reusableTargetMetadata &&
        (previousSourceMetadataMatches || legacyManifestAssetMatches)
      );
      const targetName = canReusePreviousAsset
        ? path.basename(reusableRelativePath)
        : uniquePackageAssetName(source.fileName, usedTargets);
      const relativePath = canReusePreviousAsset ? reusableRelativePath : path.join(assetGroup, targetName);
      const targetPath = path.join(packagePath, relativePath);
      usedTargets.add(targetName.toLowerCase());
      await mkdir(path.dirname(targetPath), { recursive: true });
      if (!canReusePreviousAsset && path.resolve(source.filePath) !== path.resolve(targetPath)) await copyFile(source.filePath, targetPath);
      const packagedUrl = workflowPackagePublicPath(workflowId, relativePath);
      urlMap.set(publicPath, packagedUrl);
      manifest.push({
        source: publicPath,
        url: packagedUrl,
        relativePath: relativePath.split(path.sep).join("/"),
        group: assetGroup,
        fileName: targetName,
        sourceSize: sourceMetadata.size,
        sourceMtimeMs: sourceMetadata.mtimeMs
      });
    } catch (error) {
      manifest.push({
        source: publicPath,
        missing: true,
        error: error.message || "Asset could not be copied."
      });
    }
  }

  return { urlMap, manifest };
}

function collectWorkflowAssetUrls(value, urls = new Set()) {
  if (typeof value === "string") {
    const publicPath = tryLocalPublicPath(value);
    if (publicPath) urls.add(publicPath);
    return urls;
  }

  if (Array.isArray(value)) {
    value.forEach((item) => collectWorkflowAssetUrls(item, urls));
    return urls;
  }

  if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectWorkflowAssetUrls(item, urls));
  }

  return urls;
}

function rewriteWorkflowAssetUrls(value, urlMap) {
  if (typeof value === "string") {
    const publicPath = tryLocalPublicPath(value);
    return publicPath && urlMap.has(publicPath) ? urlMap.get(publicPath) : value;
  }

  if (Array.isArray(value)) return value.map((item) => rewriteWorkflowAssetUrls(item, urlMap));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewriteWorkflowAssetUrls(item, urlMap)]));
  }

  return value;
}

function rewriteWorkflowPackageAssetReferences(value, workflowId, packagePath) {
  if (typeof value === "string") {
    return workflowPackageAssetReferenceForOpenedPath(value, workflowId, packagePath);
  }

  if (Array.isArray(value)) return value.map((item) => rewriteWorkflowPackageAssetReferences(item, workflowId, packagePath));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewriteWorkflowPackageAssetReferences(item, workflowId, packagePath)]));
  }

  return value;
}

function workflowPackageAssetReferenceForOpenedPath(value, workflowId, packagePath) {
  const publicPath = tryLocalPublicPath(value);
  if (!publicPath || !workflowId || !packagePath) return value;

  if (publicPath.startsWith(`${workflowAssetsPrefix}/`)) {
    const relativePath = workflowPackageRelativePath(publicPath);
    if (relativePath && existsSync(path.join(packagePath, relativePath))) {
      return workflowPackagePublicPath(workflowId, relativePath);
    }
    return value;
  }

  const candidatePaths = workflowPackageAssetCandidatesForLocalPath(publicPath);
  const matchingPath = candidatePaths.find((relativePath) => existsSync(path.join(packagePath, relativePath)));
  return matchingPath ? workflowPackagePublicPath(workflowId, matchingPath) : value;
}

function workflowPackageAssetCandidatesForLocalPath(publicPath) {
  const decodedPath = decodeURIComponent(String(publicPath || ""));
  const isUpload = decodedPath.startsWith("/uploads/");
  const prefix = isUpload ? "/uploads/" : "/outputs/";
  if (!decodedPath.startsWith(prefix)) return [];

  const relativePath = safeRelativeAssetPath(decodedPath.slice(prefix.length));
  if (!relativePath) return [];

  const fileName = path.basename(relativePath);
  const group = isUpload ? workflowPackageInputDirName : workflowPackageOutputDirName;
  return [
    path.join(group, relativePath),
    path.join(group, fileName),
    ...(isUpload ? [] : [
      path.join(workflowPackageDependencyDirName, relativePath),
      path.join(workflowPackageDependencyDirName, fileName),
      path.join(workflowPackageThumbnailDirName, relativePath),
      path.join(workflowPackageThumbnailDirName, fileName)
    ])
  ];
}

function tryLocalPublicPath(value) {
  try {
    return localPublicPathFromUrl(value);
  } catch {
    return "";
  }
}

function workflowPackageAssetGroup(publicPath) {
  if (String(publicPath || "").startsWith("/uploads/")) return workflowPackageInputDirName;
  if (/(?:^|\/)thumbnails\//i.test(String(publicPath || ""))) return workflowPackageThumbnailDirName;
  const packagePath = workflowPackageRelativePath(publicPath);
  const firstSegment = packagePath ? packagePath.split(/[\\/]/)[0] : "";
  if ([workflowPackageInputDirName, workflowPackageOutputDirName, workflowPackageDependencyDirName, workflowPackageThumbnailDirName].includes(firstSegment)) return firstSegment;
  return workflowPackageOutputDirName;
}

function workflowPackageRelativePath(publicPath, workflowId = "") {
  const match = String(publicPath || "").match(/^\/workflow-assets\/([^/]+)\/(.+)$/);
  if (!match) return "";
  if (workflowId && decodeURIComponent(match[1]) !== String(workflowId)) return "";
  return safeRelativeAssetPath(decodeURIComponent(match[2] || ""));
}

function uniquePackageAssetName(fileName, usedTargets) {
  const safeName = safePackageFileName(fileName || "asset");
  const extension = path.extname(safeName);
  const base = path.basename(safeName, extension);
  let nextName = safeName;
  let index = 2;

  while (usedTargets.has(nextName.toLowerCase())) {
    nextName = `${base}-${index}${extension}`;
    index += 1;
  }

  usedTargets.add(nextName.toLowerCase());
  return nextName;
}

async function selectFolderWithDialog({ title = "Choose folder", defaultPath = "" } = {}) {
  if (process.platform === "win32") {
    return selectFolderWithWindowsDialog({ title, defaultPath });
  }

  if (process.platform === "darwin") {
    return selectFolderWithMacDialog({ title, defaultPath });
  }

  return selectFolderWithLinuxDialog({ title, defaultPath });
}

async function selectSavePathWithDialog({ title = "Save export", defaultPath = "", defaultName = "export", extension = "" } = {}) {
  if (process.platform === "win32") {
    return selectSavePathWithWindowsDialog({ title, defaultPath, defaultName, extension });
  }

  if (process.platform === "darwin") {
    return selectSavePathWithMacDialog({ title, defaultPath, defaultName });
  }

  return selectSavePathWithLinuxDialog({ title, defaultPath, defaultName, extension });
}

async function selectWorkflowFileWithDialog({ title = "Open NewtNode workflow", defaultPath = "" } = {}) {
  if (process.platform === "win32") {
    return selectWorkflowFileWithWindowsDialog({ title, defaultPath });
  }

  if (process.platform === "darwin") {
    return selectWorkflowFileWithMacDialog({ title, defaultPath });
  }

  return selectWorkflowFileWithLinuxDialog({ title, defaultPath });
}

async function readWorkflowFromFilePath(filePath) {
  const workflowFilePath = normalizeWorkflowPackagePath(filePath);
  if (!workflowFilePath || !existsSync(workflowFilePath)) {
    throw new Error("Workflow file is not accessible.");
  }

  const workflow = JSON.parse(await readFile(workflowFilePath, "utf8"));
  if (!workflow?.graph || !Array.isArray(workflow.graph.nodes) || !Array.isArray(workflow.graph.edges)) {
    throw new Error("That JSON file is not a NewtNode workflow.");
  }

  const workflowFileName = path.basename(workflowFilePath);
  const packagePath = path.dirname(workflowFilePath);
  const openedWorkflow = {
    ...workflow,
    id: workflow.id || null,
    name: workflow.name || path.basename(workflowFileName, ".json") || "Untitled node project",
    fileName: workflowFileName,
    filePath: workflowFilePath
  };

  if (!workflowShouldRegisterOpenedPackage(openedWorkflow, packagePath)) {
    return openedWorkflow;
  }

  const registeredWorkflowId = openedWorkflow.id || randomUUID();
  return writeWorkflowFile(
    normalizeWorkflowPackageRegistration({
      ...openedWorkflow,
      id: registeredWorkflowId,
      packagePath,
      package: {
        ...(openedWorkflow.package || {}),
        rootPath: packagePath,
        workflowFileName
      },
      graph: rewriteWorkflowPackageAssetReferences(openedWorkflow.graph, registeredWorkflowId, packagePath)
    })
  );
}

async function readWorkflowFromPath(selectedPath) {
  const normalizedPath = normalizeWorkflowPackagePath(selectedPath);
  if (!normalizedPath || !existsSync(normalizedPath)) {
    throw new Error("Workflow path is not accessible.");
  }

  const metadata = await stat(normalizedPath);
  return metadata.isDirectory()
    ? readWorkflowFromPackagePath(normalizedPath)
    : readWorkflowFromFilePath(normalizedPath);
}

async function readWorkflowFromPackagePath(packagePath) {
  const normalizedPath = normalizeWorkflowPackagePath(packagePath);
  if (!normalizedPath || !existsSync(normalizedPath) || !statSync(normalizedPath).isDirectory()) {
    throw new Error("Workflow package folder is not accessible.");
  }

  const workflowFileName = await workflowFileNameFromPackageManifest(normalizedPath) || await findWorkflowJsonFileName(normalizedPath);
  if (!workflowFileName) {
    throw new Error("That folder does not contain a NewtNode workflow JSON.");
  }

  return readWorkflowFromFilePath(path.join(normalizedPath, workflowFileName));
}

async function workflowFileNameFromPackageManifest(packagePath) {
  const manifestPaths = [workflowPackageManifestPath(packagePath), legacyWorkflowPackageManifestPath(packagePath)];

  for (const manifestPath of manifestPaths) {
    try {
      const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
      const workflowFileName = safeWorkflowFileName(manifest.workflowFileName);
      if (workflowFileName && existsSync(path.join(packagePath, workflowFileName))) return workflowFileName;
    } catch {
      // Ignore missing or invalid package metadata and fall back to scanning.
    }
  }

  return "";
}

async function findWorkflowJsonFileName(packagePath) {
  const entries = await readdir(packagePath, { withFileTypes: true });
  const jsonFiles = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".json"))
    .map((entry) => entry.name);

  for (const fileName of jsonFiles) {
    try {
      const workflow = JSON.parse(await readFile(path.join(packagePath, fileName), "utf8"));
      if (workflow?.graph && Array.isArray(workflow.graph.nodes) && Array.isArray(workflow.graph.edges)) {
        return fileName;
      }
    } catch {
      // Keep scanning for a valid workflow JSON.
    }
  }

  return "";
}

function workflowShouldRegisterOpenedPackage(workflow, packagePath) {
  if (!packagePath) return false;
  if (workflow.packagePath || workflow.package?.rootPath || workflow.package?.workflowFileName) return true;
  if ([...collectWorkflowAssetUrls(workflow.graph)].some((url) => String(url || "").startsWith(`${workflowAssetsPrefix}/`))) return true;
  if (existsSync(workflowPackageManifestPath(packagePath)) || existsSync(legacyWorkflowPackageManifestPath(packagePath))) return true;
  return [workflowPackageInputDirName, workflowPackageOutputDirName, workflowPackageDependencyDirName, workflowPackageThumbnailDirName].some((directoryName) =>
    existsSync(path.join(packagePath, directoryName))
  );
}

async function selectFolderWithWindowsDialog({ title, defaultPath }) {
  const selectedPath = normalizeWorkflowPackagePath(defaultPath);
  const script = `
$ErrorActionPreference = 'Stop'
$typeDefinition = @"
using System;
using System.Runtime.InteropServices;

[ComImport]
[Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7")]
internal class FileOpenDialogRCW
{
}

[ComImport]
[Guid("d57c7288-d4ad-4768-be02-9d969532d960")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IFileOpenDialog
{
  [PreserveSig]
  int Show(IntPtr parent);
  void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
  void SetFileTypeIndex(uint iFileType);
  void GetFileTypeIndex(out uint piFileType);
  void Advise(IntPtr pfde, out uint pdwCookie);
  void Unadvise(uint dwCookie);
  void SetOptions(uint fos);
  void GetOptions(out uint pfos);
  void SetDefaultFolder(IShellItem psi);
  void SetFolder(IShellItem psi);
  void GetFolder(out IShellItem ppsi);
  void GetCurrentSelection(out IShellItem ppsi);
  void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
  void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
  void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
  void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
  void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
  void GetResult(out IShellItem ppsi);
  void AddPlace(IShellItem psi, int fdap);
  void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string pszDefaultExtension);
  void Close(int hr);
  void SetClientGuid(ref Guid guid);
  void ClearClientData();
  void SetFilter(IntPtr pFilter);
  void GetResults(out IntPtr ppenum);
  void GetSelectedItems(out IntPtr ppsai);
}

[ComImport]
[Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IShellItem
{
  void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
  void GetParent(out IShellItem ppsi);
  void GetDisplayName(uint sigdnName, out IntPtr ppszName);
  void GetAttributes(uint sfgaoMask, out uint psfgaoAttribs);
  void Compare(IShellItem psi, uint hint, out int piOrder);
}

public static class NativeFolderPicker
{
  private const uint FOS_PICKFOLDERS = 0x00000020;
  private const uint FOS_FORCEFILESYSTEM = 0x00000040;
  private const uint FOS_PATHMUSTEXIST = 0x00000800;
  private const uint SIGDN_FILESYSPATH = 0x80058000;
  private const int ERROR_CANCELLED = unchecked((int)0x800704C7);

  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = true)]
  private static extern int SHCreateItemFromParsingName(
    [MarshalAs(UnmanagedType.LPWStr)] string pszPath,
    IntPtr pbc,
    ref Guid riid,
    [MarshalAs(UnmanagedType.Interface)] out IShellItem ppv);

  [DllImport("ole32.dll")]
  private static extern void CoTaskMemFree(IntPtr pv);

  public static string PickFolder(string title, string defaultPath)
  {
    object dialogObject = new FileOpenDialogRCW();
    IFileOpenDialog dialog = (IFileOpenDialog)dialogObject;
    IShellItem defaultFolder = null;
    IShellItem result = null;

    try
    {
      uint options;
      dialog.GetOptions(out options);
      dialog.SetOptions(options | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST);
      if (!String.IsNullOrWhiteSpace(title))
      {
        dialog.SetTitle(title);
      }
      dialog.SetOkButtonLabel("Select Folder");

      if (!String.IsNullOrWhiteSpace(defaultPath) && System.IO.Directory.Exists(defaultPath))
      {
        Guid shellItemGuid = new Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE");
        if (SHCreateItemFromParsingName(defaultPath, IntPtr.Zero, ref shellItemGuid, out defaultFolder) == 0)
        {
          dialog.SetFolder(defaultFolder);
        }
      }

      int hr = dialog.Show(IntPtr.Zero);
      if (hr == ERROR_CANCELLED)
      {
        return null;
      }
      if (hr != 0)
      {
        Marshal.ThrowExceptionForHR(hr);
      }

      dialog.GetResult(out result);
      IntPtr pathPointer;
      result.GetDisplayName(SIGDN_FILESYSPATH, out pathPointer);
      try
      {
        return Marshal.PtrToStringUni(pathPointer);
      }
      finally
      {
        CoTaskMemFree(pathPointer);
      }
    }
    finally
    {
      if (result != null) Marshal.ReleaseComObject(result);
      if (defaultFolder != null) Marshal.ReleaseComObject(defaultFolder);
      Marshal.ReleaseComObject(dialogObject);
    }
  }
}
"@

$selectedPath = ${powershellStringLiteral(selectedPath)}
$title = ${powershellStringLiteral(title)}

try {
  Add-Type -TypeDefinition $typeDefinition
  $path = [NativeFolderPicker]::PickFolder($title, $selectedPath)
  if ($path) {
    [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
    Write-Output $path
    exit 0
  }
  exit 2
} catch {
  Add-Type -AssemblyName System.Windows.Forms
  $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
  $dialog.Description = $title
  $dialog.ShowNewFolderButton = $true
  if ($selectedPath -and (Test-Path -LiteralPath $selectedPath)) {
    $dialog.SelectedPath = $selectedPath
  }
  $result = $dialog.ShowDialog()
  if ($result -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
    Write-Output $dialog.SelectedPath
    exit 0
  }
  exit 2
}
`;

  return runFolderDialogCommand("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", script]);
}

async function selectWorkflowFileWithWindowsDialog({ title, defaultPath }) {
  const selectedPath = normalizeWorkflowPackagePath(defaultPath);
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.OpenFileDialog
$dialog.Title = ${powershellStringLiteral(title)}
$dialog.Filter = 'NewtNode workflow JSON (*.json)|*.json|JSON files (*.json)|*.json|All files (*.*)|*.*'
$dialog.CheckFileExists = $true
$dialog.Multiselect = $false
$selectedPath = ${powershellStringLiteral(selectedPath)}

if ($selectedPath) {
  if (Test-Path -LiteralPath $selectedPath -PathType Leaf) {
    $dialog.InitialDirectory = [System.IO.Path]::GetDirectoryName($selectedPath)
    $dialog.FileName = [System.IO.Path]::GetFileName($selectedPath)
  } elseif (Test-Path -LiteralPath $selectedPath -PathType Container) {
    $dialog.InitialDirectory = $selectedPath
  }
}

$result = $dialog.ShowDialog()
if ($result -eq [System.Windows.Forms.DialogResult]::OK) {
  [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
  Write-Output $dialog.FileName
  exit 0
}
exit 2
`;

  return runFileDialogCommand("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", script]);
}

async function selectSavePathWithWindowsDialog({ title, defaultPath, defaultName, extension }) {
  const selectedPath = existingDirectoryPath(defaultPath) || rootDir;
  const normalizedExtension = String(extension || "").replace(/^\.+/, "").replace(/[^A-Za-z0-9]+/g, "");
  const safeDefaultName = path.basename(String(defaultName || "export"));
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.SaveFileDialog
$dialog.Title = ${powershellStringLiteral(title)}
$dialog.InitialDirectory = ${powershellStringLiteral(selectedPath)}
$dialog.FileName = ${powershellStringLiteral(safeDefaultName)}
$dialog.OverwritePrompt = $true
$dialog.AddExtension = ${normalizedExtension ? "$true" : "$false"}
$dialog.DefaultExt = ${powershellStringLiteral(normalizedExtension)}
$dialog.Filter = ${powershellStringLiteral(normalizedExtension ? `${normalizedExtension.toUpperCase()} files (*.${normalizedExtension})|*.${normalizedExtension}|All files (*.*)|*.*` : "All files (*.*)|*.*")}
$result = $dialog.ShowDialog()
if ($result -eq [System.Windows.Forms.DialogResult]::OK) {
  [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
  Write-Output $dialog.FileName
  exit 0
}
exit 2
`;

  return runFileDialogCommand("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", script]);
}

function powershellStringLiteral(value) {
  return `'${String(value || "").replace(/'/g, "''")}'`;
}

async function selectFolderWithMacDialog({ title, defaultPath }) {
  const selectedPath = existingDirectoryPath(defaultPath);
  const script = selectedPath
    ? `POSIX path of (choose folder with prompt ${JSON.stringify(title)} default location POSIX file ${JSON.stringify(selectedPath)})`
    : `POSIX path of (choose folder with prompt ${JSON.stringify(title)})`;
  return runFolderDialogCommand("osascript", ["-e", script]);
}

async function selectFolderWithLinuxDialog({ title, defaultPath }) {
  const selectedPath = existingDirectoryPath(defaultPath);
  try {
    const args = ["--file-selection", "--directory", `--title=${title}`];
    if (selectedPath) args.push(`--filename=${selectedPath}${path.sep}`);
    return await runFolderDialogCommand("zenity", args);
  } catch (error) {
    if (error.code === "DIALOG_CANCELED") throw error;
    return runFolderDialogCommand("kdialog", ["--getexistingdirectory", selectedPath || rootDir]);
  }
}

async function selectSavePathWithMacDialog({ title, defaultPath, defaultName }) {
  const selectedDirectory = existingDirectoryPath(defaultPath) || rootDir;
  const safeDefaultName = path.basename(String(defaultName || "export"));
  const script = `POSIX path of (choose file name with prompt ${JSON.stringify(title)} default name ${JSON.stringify(safeDefaultName)} default location POSIX file ${JSON.stringify(selectedDirectory)})`;
  return runFileDialogCommand("osascript", ["-e", script]);
}

async function selectSavePathWithLinuxDialog({ title, defaultPath, defaultName, extension }) {
  const selectedDirectory = existingDirectoryPath(defaultPath) || rootDir;
  const normalizedExtension = String(extension || "").replace(/^\.+/, "").replace(/[^A-Za-z0-9]+/g, "");
  const safeDefaultName = path.basename(String(defaultName || "export"));
  try {
    const args = ["--file-selection", "--save", "--confirm-overwrite", `--title=${title}`, `--filename=${path.join(selectedDirectory, safeDefaultName)}`];
    if (normalizedExtension) args.push(`--file-filter=${normalizedExtension.toUpperCase()} files | *.${normalizedExtension}`);
    return await runFileDialogCommand("zenity", args);
  } catch (error) {
    if (error.code === "DIALOG_CANCELED") throw error;
    return runFileDialogCommand("kdialog", ["--getsavefilename", path.join(selectedDirectory, safeDefaultName), normalizedExtension ? `*.${normalizedExtension}|${normalizedExtension.toUpperCase()} files` : "*|All files"]);
  }
}

async function selectWorkflowFileWithMacDialog({ title, defaultPath }) {
  const selectedFile = existingFilePath(defaultPath);
  const selectedDirectory = selectedFile ? path.dirname(selectedFile) : existingDirectoryPath(defaultPath);
  // Let NewtNode validate the selected JSON after the dialog. AppleScript's
  // file type filter can gray out valid .json files depending on the Mac's UTI metadata.
  const script = selectedDirectory
    ? `POSIX path of (choose file with prompt ${JSON.stringify(title)} default location POSIX file ${JSON.stringify(selectedDirectory)})`
    : `POSIX path of (choose file with prompt ${JSON.stringify(title)})`;
  return runFileDialogCommand("osascript", ["-e", script]);
}

async function selectWorkflowFileWithLinuxDialog({ title, defaultPath }) {
  const selectedFile = existingFilePath(defaultPath);
  const selectedDirectory = selectedFile ? path.dirname(selectedFile) : existingDirectoryPath(defaultPath);
  try {
    const args = ["--file-selection", `--title=${title}`, "--file-filter=NewtNode workflows | *.json", "--file-filter=All files | *"];
    if (selectedFile) {
      args.push(`--filename=${selectedFile}`);
    } else if (selectedDirectory) {
      args.push(`--filename=${selectedDirectory}${path.sep}`);
    }
    return await runFileDialogCommand("zenity", args);
  } catch (error) {
    if (error.code === "DIALOG_CANCELED") throw error;
    return runFileDialogCommand("kdialog", ["--getopenfilename", selectedDirectory || rootDir, "*.json|JSON files"]);
  }
}

function existingFilePath(value) {
  const selectedPath = normalizeWorkflowPackagePath(value);
  if (!selectedPath || !existsSync(selectedPath)) return "";
  try {
    return statSync(selectedPath).isFile() ? selectedPath : "";
  } catch {
    return "";
  }
}

function existingDirectoryPath(value) {
  const selectedPath = normalizeWorkflowPackagePath(value);
  if (!selectedPath || !existsSync(selectedPath)) return "";
  try {
    return statSync(selectedPath).isDirectory() ? selectedPath : "";
  } catch {
    return "";
  }
}

async function runFolderDialogCommand(command, args) {
  try {
    const { stdout } = await execFile(command, args, { windowsHide: false, timeout: 120000 });
    const selectedPath = String(stdout || "").trim();
    if (!selectedPath) {
      const error = new Error("Folder selection canceled.");
      error.code = "DIALOG_CANCELED";
      throw error;
    }
    return selectedPath;
  } catch (error) {
    if (isDialogCancellation(error, command)) {
      const canceled = new Error("Folder selection canceled.");
      canceled.code = "DIALOG_CANCELED";
      throw canceled;
    }
    throw error;
  }
}

async function runFileDialogCommand(command, args) {
  try {
    // Save/open dialogs wait for the user's decision, not a process deadline.
    const { stdout } = await execFile(command, args, { windowsHide: false, timeout: 0 });
    const selectedPath = String(stdout || "").trim();
    if (!selectedPath) {
      const error = new Error("File selection canceled.");
      error.code = "DIALOG_CANCELED";
      throw error;
    }
    return selectedPath;
  } catch (error) {
    if (isDialogCancellation(error, command)) {
      const canceled = new Error("File selection canceled.");
      canceled.code = "DIALOG_CANCELED";
      throw canceled;
    }
    throw error;
  }
}

function safeComposerPoseFileName(value) {
  const fileName = path.basename(String(value || ""));
  if (!fileName.toLowerCase().endsWith(".json")) return "";
  return fileName.replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 120);
}

function uniqueComposerPoseFileName(name, poses) {
  const usedNames = new Set(poses.map((pose) => String(pose.fileName || "").toLowerCase()).filter(Boolean));
  const baseName = safePathSegment(name || "pose") || "pose";
  let fileName = `${baseName}.json`;
  let suffix = 2;

  while (usedNames.has(fileName.toLowerCase())) {
    fileName = `${baseName}-${suffix}.json`;
    suffix += 1;
  }

  return fileName;
}

function normalizeComposerPose(pose, index = 0) {
  if (!pose || typeof pose !== "object") return null;
  const fallbackId = `pose-${index + 1}`;
  const id = String(pose.id || pose.fileName || fallbackId).replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 96) || fallbackId;
  const name = String(pose.name || `Pose ${index + 1}`).trim() || `Pose ${index + 1}`;
  const normalized = {
    id,
    name,
    fileName: safeComposerPoseFileName(pose.fileName),
    pose: String(pose.pose || id)
  };

  composerPoseFieldKeys.forEach((key) => {
    const value = Number(pose[key]);
    normalized[key] = Number.isFinite(value) ? value : 0;
  });

  return normalized;
}

async function readComposerPoses() {
  await mkdir(composerPosesDir, { recursive: true });
  const entries = await readdir(composerPosesDir, { withFileTypes: true });
  const poses = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".json")) continue;

    try {
      const pose = JSON.parse(await readFile(path.join(composerPosesDir, entry.name), "utf8"));
      const normalized = normalizeComposerPose({ ...pose, fileName: entry.name }, poses.length);
      if (normalized) poses.push(normalized);
    } catch (error) {
      console.warn(`Skipping unreadable Composer pose ${entry.name}:`, error.message);
    }
  }

  return poses.sort((first, second) => first.name.localeCompare(second.name));
}

async function readSavedWorkflows({ includeAll = false } = {}) {
  await mkdir(savedWorkflowsDir, { recursive: true });
  await migrateLegacyNodeProjectsToSavedWorkflows();
  const workflowFileNames = includeAll ? null : await readRecentWorkflowFileNames();
  const workflows = await readSavedWorkflowFiles({ fileNames: workflowFileNames });
  return includeAll ? workflows.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))) : workflows;
}

async function migrateLegacyNodeProjectsToSavedWorkflows() {
  const legacyProjects = await readNodeProjects();
  if (!legacyProjects.length) return false;

  const workflows = await readSavedWorkflowSummaryFiles();
  const existingIds = new Set(workflows.map((workflow) => String(workflow.id || "")));
  let migratedLegacyProject = false;

  for (const project of legacyProjects) {
    if (!project?.id || existingIds.has(String(project.id))) continue;

    const workflow = {
      id: project.id,
      name: project.name || "Untitled node project",
      fileName: uniqueWorkflowFileName(project.name || "legacy-workflow", workflows),
      createdAt: project.createdAt || project.updatedAt || new Date().toISOString(),
      updatedAt: project.updatedAt || project.createdAt || new Date().toISOString(),
      app: "NewtNode",
      version: 1,
      migratedFrom: "server/data/node-projects.json",
      graph: projectGraphForStorage(project.graph)
    };

    workflows.push(workflow);
    existingIds.add(String(workflow.id));
    migratedLegacyProject = true;
    await writeWorkflowFile(workflow);
  }

  return migratedLegacyProject;
}

async function readSavedWorkflowSummaries() {
  await mkdir(savedWorkflowsDir, { recursive: true });
  await migrateLegacyNodeProjectsToSavedWorkflows();

  const source = await workflowIndexSource();
  const cached = await readJsonFile(workflowIndexPath, null);
  if (cached?.version === 1 && workflowIndexSourceMatches(cached.source, source) && Array.isArray(cached.items)) {
    return cached.items;
  }

  return rebuildWorkflowIndex(source);
}

async function rebuildWorkflowIndex(_source = null) {
  const items = await readRecentWorkflowSummaries();
  const nextSource = await workflowIndexSource();
  const index = {
    version: 1,
    generatedAt: new Date().toISOString(),
    source: nextSource,
    items
  };
  await writeJsonAtomic(workflowIndexPath, index);
  return items;
}

async function readRecentWorkflowSummaries() {
  const recentFileNames = await readRecentWorkflowFileNames();
  const summaries = await readSavedWorkflowSummaryFiles({ fileNames: recentFileNames });
  const foundKeys = new Set(summaries.map((summary) => workflowFileKey(summary.registryFileName || summary.fileName)));
  const prunedFileNames = recentFileNames.filter((fileName) => foundKeys.has(workflowFileKey(fileName)));

  if (prunedFileNames.length !== recentFileNames.length) {
    await writeRecentWorkflowFileNames(prunedFileNames);
  }

  return summaries;
}

async function readSavedWorkflowSummaryFiles({ fileNames = null } = {}) {
  await mkdir(savedWorkflowsDir, { recursive: true });
  const registryFileNames = Array.isArray(fileNames) ? normalizeWorkflowFileNameList(fileNames) : await savedWorkflowRegistryFileNames();
  const summaries = [];

  for (const registryFileName of registryFileNames) {
    const filePath = path.join(savedWorkflowsDir, registryFileName);
    try {
      const [registryWorkflow, metadata] = await Promise.all([
        readJsonFile(filePath, null),
        fileMetadata(filePath)
      ]);
      if (!registryWorkflow) continue;
      summaries.push(workflowMetadataSummary(registryWorkflow, registryFileName, metadata));
    } catch {
      // Ignore malformed workflow files instead of blocking the whole loader.
    }
  }

  return Array.isArray(fileNames) ? summaries : summaries.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
}

async function readSavedWorkflowFiles({ fileNames = null } = {}) {
  await mkdir(savedWorkflowsDir, { recursive: true });
  const registryFileNames = Array.isArray(fileNames) ? normalizeWorkflowFileNameList(fileNames) : await savedWorkflowRegistryFileNames();
  const workflows = [];

  for (const registryFileName of registryFileNames) {
    try {
      const registryWorkflowPath = path.join(savedWorkflowsDir, registryFileName);
      const registryWorkflow = JSON.parse(await readFile(registryWorkflowPath, "utf8"));
      const workflow = await hydrateWorkflowPackage(registryWorkflow);
      workflows.push({
        ...workflow,
        id: workflow.id || registryFileName,
        name: workflow.name || path.basename(registryFileName, ".json"),
        fileName: registryWorkflow.fileName || registryFileName,
        filePath: workflowFilePathForDisplay(workflow, registryFileName),
        registryFileName,
        graph: projectGraphForStorage(workflow.graph)
      });
    } catch {
      // Ignore malformed workflow files instead of blocking the whole loader.
    }
  }

  return workflows;
}

async function savedWorkflowRegistryFileNames() {
  const entries = await readdir(savedWorkflowsDir, { withFileTypes: true }).catch(() => []);
  return entries.filter((entry) => entry.isFile()).map((entry) => entry.name).filter((name) => safeWorkflowFileName(name));
}

async function readRecentWorkflowFileNames() {
  const recent = await readJsonFile(recentWorkflowsPath, null);
  const recentFileNames = normalizeWorkflowFileNameList(Array.isArray(recent) ? recent : recent?.fileNames);
  if (recent || recentFileNames.length) return recentFileNames;

  const legacyHiddenKeys = await readLegacyHiddenWorkflowFileKeys();
  const summaries = await readSavedWorkflowSummaryFiles();
  const initialFileNames = summaries
    .map((summary) => summary.registryFileName || summary.fileName)
    .filter((fileName) => !legacyHiddenKeys.has(workflowFileKey(fileName)));
  await writeRecentWorkflowFileNames(initialFileNames);
  return initialFileNames;
}

async function writeRecentWorkflowFileNames(fileNames) {
  await writeJsonAtomic(recentWorkflowsPath, {
    version: 1,
    updatedAt: new Date().toISOString(),
    fileNames: normalizeWorkflowFileNameList(fileNames).slice(0, 100)
  });
}

async function addRecentWorkflowFileName(fileName) {
  const safeFileName = safeWorkflowFileName(fileName);
  if (!safeFileName) return;
  const currentFileNames = await readRecentWorkflowFileNames();
  const key = workflowFileKey(safeFileName);
  await writeRecentWorkflowFileNames([safeFileName, ...currentFileNames.filter((item) => workflowFileKey(item) !== key)]);
}

async function removeRecentWorkflowFileName(fileName) {
  const key = workflowFileKey(fileName);
  if (!key) return;
  const currentFileNames = await readRecentWorkflowFileNames();
  await writeRecentWorkflowFileNames(currentFileNames.filter((item) => workflowFileKey(item) !== key));
}

async function readLegacyHiddenWorkflowFileKeys() {
  const hidden = await readJsonFile(legacyHiddenWorkflowsPath, null);
  const fileNames = Array.isArray(hidden) ? hidden : Array.isArray(hidden?.fileNames) ? hidden.fileNames : [];
  return new Set(fileNames.map(workflowFileKey).filter(Boolean));
}

function normalizeWorkflowFileNameList(fileNames = []) {
  const seen = new Set();
  const normalized = [];

  for (const value of Array.isArray(fileNames) ? fileNames : []) {
    const fileName = safeWorkflowFileName(value);
    const key = workflowFileKey(fileName);
    if (!fileName || seen.has(key)) continue;
    seen.add(key);
    normalized.push(fileName);
  }

  return normalized;
}

function workflowFileKey(fileName) {
  return safeWorkflowFileName(fileName).toLowerCase();
}

async function writeWorkflowFile(workflow) {
  await mkdir(savedWorkflowsDir, { recursive: true });
  const workflowData = { ...workflow };
  delete workflowData.filePath;
  delete workflowData.workflowFilePath;
  delete workflowData.fullPath;
  delete workflowData.path;
  const registryWorkflow = {
    ...workflowData,
    fileName: safeWorkflowFileName(workflowData.fileName) || workflowFileNameForName(workflowData.name || "workflow")
  };
  await writeJsonAtomic(path.join(savedWorkflowsDir, registryWorkflow.fileName), registryWorkflow);
  await addRecentWorkflowFileName(registryWorkflow.fileName);
  await rebuildWorkflowIndex().catch(() => {});
  return {
    ...registryWorkflow,
    filePath: workflowFilePathForDisplay(registryWorkflow, registryWorkflow.fileName)
  };
}

async function workflowIndexSource() {
  const recentFileNames = await readRecentWorkflowFileNames();
  const recentMetadata = await fileMetadata(recentWorkflowsPath);
  const files = [];

  for (const fileName of recentFileNames) {
    const filePath = path.join(savedWorkflowsDir, fileName);
    const metadata = await fileMetadata(filePath);
    files.push({
      fileName,
      exists: metadata.exists,
      size: metadata.size,
      mtimeMs: metadata.mtimeMs
    });
  }

  return {
    directory: savedWorkflowsDir,
    recentWorkflows: {
      exists: recentMetadata.exists,
      size: recentMetadata.size,
      mtimeMs: recentMetadata.mtimeMs
    },
    files
  };
}

function workflowIndexSourceMatches(cachedSource, currentSource) {
  if (!cachedSource || !currentSource) return false;
  const cachedRecent = cachedSource.recentWorkflows || {};
  const currentRecent = currentSource.recentWorkflows || {};
  if (
    Boolean(cachedRecent.exists) !== Boolean(currentRecent.exists) ||
    (cachedRecent.size || 0) !== (currentRecent.size || 0) ||
    (cachedRecent.mtimeMs || 0) !== (currentRecent.mtimeMs || 0)
  ) {
    return false;
  }

  const cachedFiles = Array.isArray(cachedSource.files) ? cachedSource.files : [];
  const currentFiles = Array.isArray(currentSource.files) ? currentSource.files : [];
  if (cachedFiles.length !== currentFiles.length) return false;

  return currentFiles.every((file, index) => {
    const cached = cachedFiles[index];
    return cached?.fileName === file.fileName && Boolean(cached.exists) === Boolean(file.exists) && cached.size === file.size && cached.mtimeMs === file.mtimeMs;
  });
}

function workflowMetadataSummary(workflow, registryFileName, metadata = {}) {
  const graph = workflow.graph || {};
  const nodes = Array.isArray(graph.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph.edges) ? graph.edges : [];
  const groups = Array.isArray(graph.groups) ? graph.groups : [];
  const fileName = safeWorkflowFileName(workflow.fileName) || registryFileName;

  return {
    id: workflow.id || registryFileName,
    name: workflow.name || path.basename(registryFileName, ".json"),
    fileName,
    filePath: workflowFilePathForDisplay(workflow, registryFileName),
    registryFileName,
    createdAt: workflow.createdAt || "",
    updatedAt: workflow.updatedAt || "",
    app: workflow.app || "NewtNode",
    version: workflow.version || 1,
    packagePath: workflow.packagePath || workflow.package?.rootPath || "",
    package: workflow.package
      ? {
          id: workflow.package.id || workflow.id || "",
          name: workflow.package.name || workflow.name || "",
          rootPath: workflow.package.rootPath || workflow.packagePath || "",
          workflowFileName: workflow.package.workflowFileName || fileName,
          assetBaseUrl: workflow.package.assetBaseUrl || "",
          savedAt: workflow.package.savedAt || workflow.updatedAt || ""
        }
      : null,
    graphStats: {
      nodes: nodes.length,
      edges: edges.length,
      groups: groups.length
    },
    file: {
      size: metadata.size || 0,
      mtimeMs: metadata.mtimeMs || 0
    }
  };
}

function workflowFilePathForDisplay(workflow = {}, registryFileName = "") {
  const packageRoot = normalizeWorkflowPackagePath(workflow.packagePath || workflow.package?.rootPath);
  const workflowFileName =
    safeWorkflowFileName(workflow.package?.workflowFileName || workflow.fileName) ||
    safeWorkflowFileName(registryFileName) ||
    workflowFileNameForName(workflow.name || "workflow");
  if (packageRoot) return path.join(packageRoot, workflowFileName);

  const registryName = safeWorkflowFileName(registryFileName || workflow.fileName) || workflowFileName;
  return path.join(savedWorkflowsDir, registryName);
}

function uniqueReferenceName(value, usedNames) {
  const fallback = cleanReferenceName(value) || "Image";
  let name = fallback;
  let suffix = 2;

  while (usedNames.has(name.toLowerCase())) {
    name = `${fallback}${suffix}`;
    suffix += 1;
  }

  usedNames.add(name.toLowerCase());
  return name;
}

async function uploadToFal(file) {
  const buffer = await readFile(file.path);
  const falFile = new File([buffer], file.originalname, {
    type: file.mimetype || "application/octet-stream"
  });

  return fal.storage.upload(falFile);
}

async function downloadVideo(req, url, kind, { removeAudio = false, dependency = false } = {}) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not download generated video: ${response.status} ${response.statusText}`);
  }

  const extension = path.extname(new URL(url).pathname) || ".mp4";
  const output = await createManagedAssetTarget(req, kind, extension, dependency ? workflowPackageDependencyDirName : workflowPackageOutputDirName);
  const bytes = Buffer.from(await response.arrayBuffer());
  await writeFile(output.filePath, bytes);

  if (removeAudio) {
    await removeVideoAudioTrack(output.filePath);
  }

  const outputStats = await stat(output.filePath);

  return {
    fileName: output.fileName,
    publicPath: output.publicPath,
    filePath: output.filePath,
    bytes: outputStats.size
  };
}

async function removeVideoAudioTrack(filePath) {
  const extension = path.extname(filePath) || ".mp4";
  const temporaryPath = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath, extension)}-${randomUUID()}-silent${extension}`
  );

  try {
    await runFfmpeg([
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      filePath,
      "-map",
      "0:v:0",
      "-c:v",
      "copy",
      "-an",
      temporaryPath
    ], "Remove generated audio", 600000);
    await copyFile(temporaryPath, filePath);
  } finally {
    await rm(temporaryPath, { force: true }).catch(() => {});
  }
}

async function probeVideoFile(filePath) {
  if (!filePath) return {};

  try {
    const { stdout } = await execFile(
      ffprobeBinaryPath,
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height,avg_frame_rate,r_frame_rate,duration,nb_frames:format=duration",
        "-of",
        "json",
        filePath
      ],
      { windowsHide: true, timeout: 10000 }
    );
    const data = JSON.parse(stdout || "{}");
    const stream = Array.isArray(data.streams) ? data.streams[0] || {} : {};
    const metadata = {
      width: positiveNumber(stream.width),
      height: positiveNumber(stream.height),
      duration: positiveNumber(stream.duration) || positiveNumber(data.format?.duration),
      fps: frameRateFromRatio(stream.avg_frame_rate || stream.r_frame_rate),
      num_frames: positiveNumber(stream.nb_frames)
    };
    return Object.fromEntries(Object.entries(metadata).filter(([, value]) => value !== null));
  } catch {
    return {};
  }
}

async function localVideoDurations(urls = []) {
  const durations = [];
  for (const url of urls) {
    try {
      const source = await resolveLocalAssetPathFromUrl(url);
      const metadata = await probeVideoFile(source.filePath);
      durations.push(positiveNumber(metadata.duration) || 0);
    } catch {
      durations.push(0);
    }
  }

  return durations;
}

async function resolveWanVaceMaskToVideoAspectRatio({ value, videoUrl, maskVideoUrl }) {
  const requested = normalizeChoice(value, ["auto", "16:9", "9:16"], "auto");
  if (requested !== "auto") return requested;

  for (const sourceUrl of [videoUrl, maskVideoUrl]) {
    if (!sourceUrl) continue;
    try {
      const source = await resolveLocalAssetPathFromUrl(sourceUrl);
      const metadata = await probeVideoFile(source.filePath);
      const width = positiveNumber(metadata.width);
      const height = positiveNumber(metadata.height);
      if (width && height) return wanVaceAspectRatioFromDimensions(width, height);
    } catch {
      // Try the next source, then fall back to landscape.
    }
  }

  return "16:9";
}

function wanVaceAspectRatioFromDimensions(width, height) {
  const w = Number(width || 0);
  const h = Number(height || 0);
  if (w <= 0 || h <= 0) return "16:9";
  if (Math.abs(w - h) / Math.max(w, h) <= 0.04) return "16:9";
  return w > h ? "16:9" : "9:16";
}

async function prepareWanVaceMaskToVideoMedia({ body, videoUrl, maskVideoUrl, referenceImageUrls = [], aspectRatio }) {
  const paddedMedia = [];
  const preparedMask = await prepareLocalMediaForWanVaceAspect({
    body,
    publicPath: maskVideoUrl,
    aspectRatio,
    kind: "wan-vace-mask-video",
    mediaType: "video"
  });
  const preparedSource = videoUrl
    ? await prepareLocalMediaForWanVaceAspect({
        body,
        publicPath: videoUrl,
        aspectRatio,
        kind: "wan-vace-source-video",
        mediaType: "video"
      })
    : null;
  const preparedReferences = [];

  for (const referenceImageUrl of referenceImageUrls) {
    preparedReferences.push(
      await prepareLocalMediaForWanVaceAspect({
        body,
        publicPath: referenceImageUrl,
        aspectRatio,
        kind: "wan-vace-reference-image",
        mediaType: "image"
      })
    );
  }

  for (const item of [preparedMask, preparedSource, ...preparedReferences]) {
    if (item?.wasPadded) paddedMedia.push(item.summary);
  }

  return {
    maskVideoUrl: preparedMask.publicPath,
    videoUrl: preparedSource?.publicPath || "",
    referenceImageUrls: preparedReferences.map((item) => item.publicPath),
    paddedMedia
  };
}

async function prepareLocalMediaForWanVaceAspect({ body, publicPath, aspectRatio, kind, mediaType }) {
  const asset = await resolveLocalAssetPathFromUrl(publicPath);
  const metadata = mediaType === "video" ? await probeVideoFile(asset.filePath) : await probeLocalImageFile(asset.filePath, asset.fileName);
  const width = positiveNumber(metadata.width);
  const height = positiveNumber(metadata.height);

  if (!width || !height) {
    return {
      publicPath,
      wasPadded: false,
      summary: null
    };
  }

  const target = paddedDimensionsForAspect({ width, height, aspectRatio });
  if (!target.needsPadding) {
    return {
      publicPath,
      wasPadded: false,
      summary: null
    };
  }

  const extension = mediaType === "video" ? ".mp4" : ".png";
  const output = await createManagedAssetTarget({ body }, `${kind}-padded-${aspectRatio.replace(":", "x")}`, extension, workflowPackageDependencyDirName);

  if (mediaType === "video") {
    await padVideoWithFfmpeg({
      sourcePath: asset.filePath,
      outputPath: output.filePath,
      targetWidth: target.width,
      targetHeight: target.height
    });
  } else {
    await padImageWithFfmpeg({
      sourcePath: asset.filePath,
      outputPath: output.filePath,
      targetWidth: target.width,
      targetHeight: target.height
    });
  }

  return {
    publicPath: output.publicPath,
    wasPadded: true,
    summary: {
      kind,
      sourceUrl: localPublicPathFromUrl(publicPath),
      paddedUrl: output.publicPath,
      originalWidth: width,
      originalHeight: height,
      paddedWidth: target.width,
      paddedHeight: target.height,
      aspectRatio
    }
  };
}

async function probeLocalImageFile(filePath, fileName = "") {
  try {
    const buffer = await readFile(filePath);
    return imageDimensionsFromBuffer(buffer, mimeForExtension(path.extname(fileName).toLowerCase())) || {};
  } catch {
    return {};
  }
}

function paddedDimensionsForAspect({ width, height, aspectRatio }) {
  const sourceWidth = Math.max(1, Math.round(Number(width || 0)));
  const sourceHeight = Math.max(1, Math.round(Number(height || 0)));
  const targetRatio = aspectRatioNumber(aspectRatio === "9:16" ? "9:16" : "16:9");
  const currentRatio = sourceWidth / sourceHeight;
  const tolerance = Math.log(1.04);

  if (Math.abs(Math.log(currentRatio / targetRatio)) <= tolerance) {
    return {
      width: ensureEven(sourceWidth),
      height: ensureEven(sourceHeight),
      needsPadding: false
    };
  }

  if (currentRatio < targetRatio) {
    return {
      width: ensureEven(Math.ceil(sourceHeight * targetRatio)),
      height: ensureEven(sourceHeight),
      needsPadding: true
    };
  }

  return {
    width: ensureEven(sourceWidth),
    height: ensureEven(Math.ceil(sourceWidth / targetRatio)),
    needsPadding: true
  };
}

function ensureEven(value) {
  const number = Math.max(2, Math.ceil(Number(value || 2)));
  return number % 2 === 0 ? number : number + 1;
}

async function createExtractFrameResult({ body, sourceVideoUrl }) {
  let outputPath = "";
  try {
    const sourceVideo = await resolveLocalAssetPathFromUrl(sourceVideoUrl);
    const metadata = await probeVideoFile(sourceVideo.filePath);
    const options = body.extractFrame && typeof body.extractFrame === "object" ? body.extractFrame : body;
    const format = normalizeExtractFrameFormat(options.format);
    const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";
    const extension = format === "jpeg" ? ".jpg" : ".png";
    const frameTime = extractFrameTime(options.frameTime, metadata.duration);
    const output = await createManagedAssetTarget({ body }, "video-frame", extension, workflowPackageOutputDirName);
    outputPath = output.filePath;

    await extractVideoFrameWithFfmpeg({
      sourcePath: sourceVideo.filePath,
      outputPath,
      frameTime,
      format
    });

    const outputStats = await stat(outputPath);
    const localUrl = output.publicPath;
    const text = `Video frame at ${formatFrameTimeLabel(frameTime)}.`;
    const cost = {
      amountUsd: 0,
      currency: "USD",
      unitRateUsd: 0,
      units: 1,
      unit: "local frame",
      mediaType: "image",
      pricingBasis: "Local ffmpeg frame extraction",
      pricingSource: "local-ffmpeg"
    };

    await appendHistory({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "image",
      provider: "local",
      modelName: "Extract Frame",
      endpoint: "local/extract-video-frame",
      mode: "Video frame extraction",
      prompt: text,
      submittedPrompt: text,
      project: projectFromBody(body),
      node: nodeFromBody(body),
      settings: {
        model: "Extract Frame",
        sourceVideoUrl,
        frameTime,
        requestedFrameTime: Number(options.frameTime || 0),
        duration: metadata.duration || null,
        width: metadata.width || null,
        height: metadata.height || null,
        fps: metadata.fps || null,
        format,
        ffmpeg: path.basename(ffmpegBinaryPath)
      },
      cost,
      localImage: localUrl,
      outputFileName: output.fileName,
      outputBytes: outputStats.size,
      text
    });

    return {
      modelName: "Extract Frame",
      text,
      cost,
      image: {
        label: "Video Frame",
        localUrl,
        fileName: output.fileName,
        mimeType
      }
    };
  } catch (error) {
    if (outputPath) await rm(outputPath, { force: true }).catch(() => {});
    throw error;
  }
}

async function createColorIdMatteVideoResult({ body, sourceVideoUrl }) {
  const outputPaths = [];
  try {
    const sourceVideo = await resolveLocalAssetPathFromUrl(sourceVideoUrl);
    const metadata = await probeVideoFile(sourceVideo.filePath);
    const options = body.colorIdMatte && typeof body.colorIdMatte === "object" ? body.colorIdMatte : body;
    const mattes = normalizedColorIdVideoMattes(options);
    if (!mattes.length) {
      const error = new Error("Pick a color in the Utility node.");
      error.status = 400;
      throw error;
    }

    const tolerance = clampInteger(options.tolerance, 0, 96, 0);
    const sampleRadius = clampInteger(options.sampleRadius, 0, 3, 0);
    const invert = Boolean(options.invert);
    const blur = clampNumber(options.blur, 0, 24, 0);
    const expand = clampInteger(options.expand, -12, 12, 0);
    const startTime = optionalNumber(options.startTime);
    const endTime = optionalNumber(options.endTime);
    const outputFormat = normalizeVideoOutputFormat(options.outputFormat);
    const text = mattes.length === 1 ? `Color ID video matte for ${mattes[0].color}.` : `${mattes.length} Color ID video mattes.`;
    const cost = {
      amountUsd: 0,
      currency: "USD",
      unitRateUsd: 0,
      units: mattes.length,
      unit: "local video mask",
      mediaType: "video",
      pricingBasis: "Local ffmpeg Color ID video matte generation",
      pricingSource: "local-color-id-video-matte"
    };
    const videos = [];

    for (const matte of mattes) {
      const extension = videoOutputExtension(outputFormat);
      const output = await createManagedAssetTarget({ body }, safeOutputKind(`color-id-video-matte-${matte.name}`), extension, workflowPackageOutputDirName);
      const outputPath = output.filePath;
      outputPaths.push(outputPath);

      await createColorIdMatteVideoWithFfmpeg({
        sourcePath: sourceVideo.filePath,
        outputPath,
        selectedColor: matte.color,
        tolerance,
        invert,
        blur,
        expand,
        startTime,
        endTime,
        outputFormat
      });

      const outputStats = await stat(outputPath);
      const outputMetadata = await probeVideoFile(outputPath);
      videos.push({
        label: matte.name,
        localUrl: output.publicPath,
        fileName: output.fileName,
        mimeType: videoOutputMimeType(outputFormat),
        bytes: outputStats.size,
        metadata: outputMetadata,
        color: matte.color
      });
    }
    const outputBytes = videos.reduce((sum, item) => sum + item.bytes, 0);

    await appendHistory({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "video",
      provider: "local",
      modelName: "Color ID Matte",
      endpoint: "local/color-id-video-matte",
      mode: "Color ID video matte",
      prompt: text,
      submittedPrompt: text,
      project: projectFromBody(body),
      node: nodeFromBody(body),
      settings: {
        model: "Color ID Matte",
        sourceVideoUrl,
        mattes: mattes.map((matte) => ({ name: matte.name, selectedColor: matte.color })),
        tolerance,
        sampleRadius,
        invert,
        blur,
        expand,
        startTime: startTime ?? null,
        endTime: endTime ?? null,
        outputFormat,
        width: metadata.width || null,
        height: metadata.height || null,
        fps: metadata.fps || null,
        duration: metadata.duration || null,
        frames: metadata.num_frames || null,
        ffmpeg: path.basename(ffmpegBinaryPath)
      },
      cost,
      localVideo: videos[0]?.localUrl,
      outputFileName: videos[0]?.fileName,
      outputBytes,
      text
    });

    return {
      modelName: "Color ID Matte",
      text,
      cost,
      video: enrichVideoMetadata(videos[0], videos[0]?.metadata),
      videos: videos.map((video) => enrichVideoMetadata(video, video.metadata))
    };
  } catch (error) {
    await Promise.all(outputPaths.map((outputPath) => rm(outputPath, { force: true }).catch(() => {})));
    throw error;
  }
}

async function createCompositeVideoResult({ body, baseVideoUrl, layerVideoUrl, maskVideoUrl }) {
  let outputPath = "";
  try {
    const baseVideo = await resolveLocalAssetPathFromUrl(baseVideoUrl);
    const layerVideo = await resolveLocalAssetPathFromUrl(layerVideoUrl);
    const maskVideo = await resolveLocalAssetPathFromUrl(maskVideoUrl);
    const baseMetadata = await probeVideoFile(baseVideo.filePath);
    const options = body.compositeVideo && typeof body.compositeVideo === "object" ? body.compositeVideo : {};
    const outputFormat = normalizeVideoOutputFormat(options.outputFormat);
    const output = await createManagedAssetTarget({ body }, "composite-video", videoOutputExtension(outputFormat), workflowPackageOutputDirName);
    outputPath = output.filePath;
    const invertMask = Boolean(options.invertMask);
    const maskBlur = clampNumber(options.maskBlur, 0, 24, 0);
    const maskExpand = clampInteger(options.maskExpand, -12, 12, 0);

    await compositeVideoWithFfmpeg({
      basePath: baseVideo.filePath,
      layerPath: layerVideo.filePath,
      maskPath: maskVideo.filePath,
      outputPath,
      baseMetadata,
      invertMask,
      maskBlur,
      maskExpand,
      outputFormat
    });

    const outputStats = await stat(outputPath);
    const outputMetadata = await probeVideoFile(outputPath);
    const localUrl = output.publicPath;
    const text = "Composite video.";
    const cost = {
      amountUsd: 0,
      currency: "USD",
      unitRateUsd: 0,
      units: 1,
      unit: "local composite",
      mediaType: "video",
      pricingBasis: "Local ffmpeg masked video composite",
      pricingSource: "local-composite-video"
    };

    await appendHistory({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      mediaType: "video",
      provider: "local",
      modelName: "Composite Video",
      endpoint: "local/composite-video",
      mode: "Masked video composite",
      prompt: text,
      submittedPrompt: text,
      project: projectFromBody(body),
      node: nodeFromBody(body),
      settings: {
        model: "Composite Video",
        baseVideoUrl,
        layerVideoUrl,
        maskVideoUrl,
        invertMask,
        maskBlur,
        maskExpand,
        outputFormat,
        width: outputMetadata.width || baseMetadata.width || null,
        height: outputMetadata.height || baseMetadata.height || null,
        fps: outputMetadata.fps || baseMetadata.fps || null,
        duration: outputMetadata.duration || null,
        ffmpeg: path.basename(ffmpegBinaryPath)
      },
      cost,
      localVideo: localUrl,
      outputFileName: output.fileName,
      outputBytes: outputStats.size,
      text
    });

    return {
      modelName: "Composite Video",
      text,
      cost,
      video: enrichVideoMetadata(
        {
          label: "Composite Video",
          localUrl,
          fileName: output.fileName,
          mimeType: videoOutputMimeType(outputFormat)
        },
        outputMetadata
      )
    };
  } catch (error) {
    if (outputPath) await rm(outputPath, { force: true }).catch(() => {});
    throw error;
  }
}

async function extractVideoFrameWithFfmpeg({ sourcePath, outputPath, frameTime, format }) {
  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-ss",
    formatFfmpegSeconds(frameTime),
    "-i",
    sourcePath,
    "-frames:v",
    "1",
    "-an"
  ];

  if (format === "jpeg") {
    args.push("-q:v", "2");
  } else {
    args.push("-compression_level", "3");
  }

  args.push(outputPath);
  await runFfmpeg(args, "Extract frame");
}

async function createColorIdMatteVideoWithFfmpeg({ sourcePath, outputPath, selectedColor, tolerance, invert, blur, expand, startTime, endTime, outputFormat }) {
  const filter = colorIdVideoMatteFilter({ selectedColor, tolerance, invert, blur, expand, startTime, endTime });
  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    sourcePath,
    "-map",
    "0:v:0",
    "-vf",
    filter,
    "-an"
  ];

  addVideoEncoderArgs(args, outputFormat);
  args.push(outputPath);
  await runFfmpeg(args, "Color ID video matte", 600000);
}

async function compositeVideoWithFfmpeg({ basePath, layerPath, maskPath, outputPath, baseMetadata, invertMask, maskBlur, maskExpand, outputFormat }) {
  const width = Math.max(2, Math.round(Number(baseMetadata.width || 0)) || 1280);
  const height = Math.max(2, Math.round(Number(baseMetadata.height || 0)) || 720);
  const maskFilters = ["setpts=PTS-STARTPTS", `scale=${width}:${height}:flags=bicubic`, "format=gray"];
  if (invertMask) maskFilters.push("negate");
  maskFilters.push(...matteCleanupFilterParts({ blur: maskBlur, expand: maskExpand }));

  const filter = [
    `[0:v]setpts=PTS-STARTPTS,format=rgba[base]`,
    `[1:v]setpts=PTS-STARTPTS,scale=${width}:${height}:flags=bicubic,format=rgb24[layer]`,
    `[2:v]${maskFilters.join(",")}[mask]`,
    "[layer][mask]alphamerge[layer_alpha]",
    "[base][layer_alpha]overlay=shortest=1:format=auto,format=yuv420p[out]"
  ].join(";");
  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    basePath,
    "-i",
    layerPath,
    "-i",
    maskPath,
    "-filter_complex",
    filter,
    "-map",
    "[out]",
    "-map",
    "0:a?",
    "-shortest"
  ];

  addVideoEncoderArgs(args, outputFormat);
  args.push("-c:a", "aac", outputPath);
  await runFfmpeg(args, "Composite video", 600000);
}

async function padVideoWithFfmpeg({ sourcePath, outputPath, targetWidth, targetHeight }) {
  const filter = `pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p`;
  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    sourcePath,
    "-map",
    "0:v:0",
    "-vf",
    filter,
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "14",
    "-pix_fmt",
    "yuv420p",
    outputPath
  ];

  await runFfmpeg(args, "Pad video", 600000);
}

async function padImageWithFfmpeg({ sourcePath, outputPath, targetWidth, targetHeight }) {
  const filter = `pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:color=black,format=rgb24`;
  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    sourcePath,
    "-vf",
    filter,
    "-frames:v",
    "1",
    outputPath
  ];

  await runFfmpeg(args, "Pad image");
}

function colorIdVideoMatteFilter({ selectedColor, tolerance, invert, blur, expand, startTime, endTime }) {
  const color = selectedColor.replace("#", "0x");
  const similarity = colorIdVideoSimilarity(tolerance);
  const filters = ["format=rgba", `colorkey=${color}:${similarity.toFixed(4)}:0.0`, "alphaextract"];
  if (!invert) filters.push("negate");
  filters.push(...matteCleanupFilterParts({ blur, expand }));
  const trim = videoTrimFilterPart(startTime, endTime);
  if (trim) filters.push(trim, "setpts=PTS-STARTPTS");
  filters.push("format=yuv420p");
  return filters.join(",");
}

function matteCleanupFilterParts({ blur = 0, expand = 0 } = {}) {
  const filters = [];
  const expandCount = clampInteger(expand, -12, 12, 0);
  for (let index = 0; index < Math.abs(expandCount); index += 1) {
    filters.push(expandCount > 0 ? "dilation" : "erosion");
  }
  const blurRadius = clampNumber(blur, 0, 24, 0);
  if (blurRadius > 0) filters.push(`boxblur=${blurRadius}:1`);
  return filters;
}

function videoTrimFilterPart(startTime, endTime) {
  const start = optionalNumber(startTime);
  const end = optionalNumber(endTime);
  const parts = [];
  if (start !== undefined && start >= 0) parts.push(`start=${formatFfmpegSeconds(start)}`);
  if (end !== undefined && end > 0 && (start === undefined || end > start)) parts.push(`end=${formatFfmpegSeconds(end)}`);
  return parts.length ? `trim=${parts.join(":")}` : "";
}

function colorIdVideoSimilarity(tolerance) {
  const normalizedTolerance = clampInteger(tolerance, 0, 96, 0);
  return Math.min(1, Math.max(0.01, normalizedTolerance / 255));
}

function normalizedColorIdVideoMattes(options = {}) {
  const rawMattes = Array.isArray(options.mattes) ? options.mattes : [];
  const mattes = rawMattes
    .map((item, index) => {
      const color = normalizeColorIdHex(item?.selectedColor || item?.color);
      if (!color) return null;
      const name = String(item?.name || `Matte ${index + 1}`).trim() || `Matte ${index + 1}`;
      return { name, color };
    })
    .filter(Boolean)
    .slice(0, 16);

  if (mattes.length) return mattes;

  const selectedColor = normalizeColorIdHex(options.selectedColor || options.colorIdMatteColor || options.selected_color);
  if (!selectedColor) return [];
  return [
    {
      name: String(options.matteName || "Color ID Matte").trim() || "Color ID Matte",
      color: selectedColor
    }
  ];
}

function normalizeVideoOutputFormat(value) {
  const normalized = String(value || "mp4").toLowerCase();
  if (normalized === "webm") return "webm";
  if (normalized === "mov" || normalized.includes("prores")) return "mov";
  return "mp4";
}

function videoOutputExtension(format) {
  const normalized = normalizeVideoOutputFormat(format);
  if (normalized === "webm") return ".webm";
  if (normalized === "mov") return ".mov";
  return ".mp4";
}

function videoOutputMimeType(format) {
  const normalized = normalizeVideoOutputFormat(format);
  if (normalized === "webm") return "video/webm";
  if (normalized === "mov") return "video/quicktime";
  return "video/mp4";
}

function safeOutputKind(value) {
  return String(value || "output").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "") || "output";
}

function addVideoEncoderArgs(args, outputFormat) {
  const format = normalizeVideoOutputFormat(outputFormat);
  if (format === "webm") {
    args.push("-c:v", "libvpx-vp9", "-crf", "18", "-b:v", "0", "-pix_fmt", "yuv420p");
    return;
  }
  if (format === "mov") {
    args.push("-c:v", "prores_ks", "-profile:v", "3", "-pix_fmt", "yuv422p10le");
    return;
  }
  args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p");
}

async function runFfmpeg(args, label, timeoutMs = 120000) {
  if (!ffmpegBinaryPath) {
    const error = new Error("Bundled ffmpeg is not available for this platform.");
    error.status = 503;
    throw error;
  }

  try {
    return await execFile(ffmpegBinaryPath, args, { windowsHide: true, timeout: timeoutMs });
  } catch (error) {
    const detail = String(error.stderr || error.message || "").trim();
    const message = detail ? `${label} failed: ${tailText(detail, 900)}` : `${label} failed.`;
    const nextError = new Error(message);
    nextError.status = 500;
    nextError.cause = error;
    throw nextError;
  }
}

function tailText(value, maxLength) {
  const text = String(value || "");
  return text.length > maxLength ? text.slice(text.length - maxLength) : text;
}

function extractFrameTime(value, duration) {
  const requested = Math.max(0, Number(value) || 0);
  const safeDuration = positiveNumber(duration);
  if (!safeDuration) return requested;
  return Math.min(requested, Math.max(0, safeDuration - 0.001));
}

function normalizeExtractFrameFormat(value) {
  return String(value || "").toLowerCase() === "jpeg" ? "jpeg" : "png";
}

function formatFfmpegSeconds(value) {
  return Math.max(0, Number(value) || 0).toFixed(3);
}

function formatFrameTimeLabel(value) {
  const seconds = Math.max(0, Number(value) || 0);
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds - minutes * 60;
  if (minutes > 0) return `${minutes}:${remainder.toFixed(2).padStart(5, "0")}`;
  return `${remainder.toFixed(2)}s`;
}

function enrichVideoMetadata(video, metadata = {}) {
  const next = { ...(video || {}) };
  for (const [key, value] of Object.entries(metadata)) {
    if (value !== null && value !== undefined && (next[key] === undefined || next[key] === null || next[key] === "")) {
      next[key] = value;
    }
  }
  return next;
}

async function downloadImage(req, url, kind, mimeTypeHint = "", maskedEdit = null) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not download generated image: ${response.status} ${response.statusText}`);
  }

  const mimeType = maskedEdit ? "image/png" : normalizeMimeType(mimeTypeHint || response.headers.get("content-type") || "image/png");
  const extension = maskedEdit ? ".png" : imageExtensionForUrl(url, mimeType);
  const output = await createManagedAssetTarget(req, kind, extension, workflowPackageOutputDirName);
  if (!response.body) throw new Error("Generated image download returned no data.");

  try {
    await pipeline(Readable.fromWeb(response.body), createWriteStream(output.filePath));
    if (maskedEdit) {
      const completed = await finishOpenAiMaskedEdit(maskedEdit, await readFile(output.filePath));
      await writeFile(output.filePath, completed);
    }
  } catch (error) {
    await rm(output.filePath, { force: true }).catch(() => {});
    throw error;
  }

  const outputStats = await stat(output.filePath);
  const thumbnail = await createImagePreview(req, output, kind);

  return {
    fileName: output.fileName,
    publicPath: output.publicPath,
    bytes: outputStats.size,
    mimeType,
    thumbnailPublicPath: thumbnail?.publicPath || "",
    thumbnailFileName: thumbnail?.fileName || ""
  };
}

async function createImagePreview(requestLike, source, kind = "image") {
  if (!source?.filePath) return null;
  const sourceBaseName = path.basename(source.fileName || kind, path.extname(source.fileName || ""));
  const target = await createManagedAssetTarget(requestLike, `${kind}-preview`, ".webp", workflowPackageThumbnailDirName, {
    fileNameBase: `${sourceBaseName}-preview`
  });

  try {
    await writeImageThumbnail(source.filePath, target.filePath);
    return target;
  } catch (error) {
    await rm(target.filePath, { force: true }).catch(() => {});
    console.warn("Image preview generation skipped:", error.message);
    return null;
  }
}

async function ensureRuntimeImageThumbnail(value) {
  const publicPath = localPublicPathFromUrl(value);
  const cleanPath = publicPath.split("?")[0].split("#")[0];
  if (/\/(?:thumbnails)\//i.test(cleanPath) || /-preview(?:-\d+)?\.(?:jpe?g|webp)$/i.test(cleanPath)) {
    return cleanPath;
  }
  if (!/\.(?:png|jpe?g|webp|gif)$/i.test(cleanPath)) {
    throw httpError(400, "Only local image assets can be previewed.");
  }

  const source = await resolveLocalAssetPath(cleanPath);
  return runtimeImageThumbnail(cleanPath, source.filePath);
}

async function downloadModelFile(req, url, kind, mimeTypeHint = "") {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not download generated 3D model: ${response.status} ${response.statusText}`);
  }

  const mimeType = normalizeMimeType(mimeTypeHint || response.headers.get("content-type") || "model/gltf-binary", "model/gltf-binary");
  const extension = modelExtensionForUrl(url, mimeType);
  const output = await createManagedAssetTarget(req, kind, extension, workflowPackageOutputDirName);
  const bytes = Buffer.from(await response.arrayBuffer());
  await writeFile(output.filePath, bytes);

  return {
    fileName: output.fileName,
    publicPath: output.publicPath,
    bytes: bytes.length,
    mimeType
  };
}

function uniqueOutputFileName(kind, extension) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const safeKind = String(kind || "output").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "") || "output";
  const safeExtension = String(extension || "").startsWith(".") ? extension : `.${extension || "bin"}`;
  return `${timestamp}-${safeKind}-${randomUUID().slice(0, 8)}${safeExtension}`;
}

async function uniqueManagedFileName(targetDir, preferredBaseName, kind, extension) {
  const safeExtension = String(extension || "").startsWith(".") ? extension : `.${extension || "bin"}`;
  if (!preferredBaseName) return uniqueOutputFileName(kind, safeExtension);

  for (let index = 0; index < 500; index += 1) {
    const suffix = index === 0 ? "" : `-${index + 1}`;
    const candidate = `${preferredBaseName}${suffix}${safeExtension}`;
    try {
      await stat(path.join(targetDir, candidate));
    } catch (error) {
      if (error?.code === "ENOENT") return candidate;
      throw error;
    }
  }

  return `${preferredBaseName}-${randomUUID().slice(0, 8)}${safeExtension}`;
}

function safeOutputFileBaseName(value) {
  return String(value || "")
    .trim()
    .replace(/\.[A-Za-z0-9]{1,8}$/g, "")
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 96);
}

function imageExtensionForUrl(url, mimeType) {
  const extension = path.extname(new URL(url).pathname).toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".webp"].includes(extension)) return extension;
  return extensionForMime(mimeType);
}

function modelExtensionForUrl(url, mimeType) {
  const extension = path.extname(new URL(url).pathname).toLowerCase();
  if ([".glb", ".gltf", ".obj"].includes(extension)) return extension;
  const normalizedMime = normalizeMimeType(mimeType, "model/gltf-binary");
  if (normalizedMime === "application/octet-stream") return ".glb";
  const inferred = extensionForMime(normalizedMime);
  return inferred === ".png" ? ".glb" : inferred;
}

function normalizeMimeType(value, fallback = "image/png") {
  return String(value || fallback).split(";")[0].trim().toLowerCase() || fallback;
}

function normalizeFalFile(value) {
  if (!value) return null;
  if (typeof value === "string") return { url: value };
  if (typeof value.url === "string") return value;
  if (typeof value.file_url === "string") return { ...value, url: value.file_url };
  if (typeof value.image_url === "string") return { ...value, url: value.image_url };
  if (typeof value.download_url === "string") return { ...value, url: value.download_url };
  if (typeof value.public_url === "string") return { ...value, url: value.public_url };
  return null;
}

function firstFalImageResult(data) {
  const knownResult =
    normalizeFalFile(data?.image) ||
    normalizeFalFile(data?.output_image) ||
    normalizeFalFile(data?.segmented_image) ||
    normalizeFalFile(data?.masked_image) ||
    normalizeFalFile(data?.mask_image) ||
    normalizeFalFile(data?.masks?.[0]) ||
    normalizeFalFile(data?.mask) ||
    normalizeFalFile(data?.images?.[0]) ||
    normalizeFalFile(data?.outputs?.[0]) ||
    normalizeFalFile(data?.result);

  return knownResult || findFalMediaFile(data, "image/");
}

function falImageResults(data) {
  const candidates = [];
  if (Array.isArray(data?.images)) candidates.push(...data.images);
  if (Array.isArray(data?.outputs)) candidates.push(...data.outputs);
  if (data?.image) candidates.push(data.image);
  if (data?.output_image) candidates.push(data.output_image);

  const normalized = candidates.map(normalizeFalFile).filter((file) => file?.url);
  if (normalized.length) return normalized;

  const fallback = firstFalImageResult(data);
  return fallback?.url ? [fallback] : [];
}

function findFalMediaFile(value, mimePrefix, seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return null;
  seen.add(value);

  const file = normalizeFalFile(value);
  if (file && falFileMatchesMedia(file, mimePrefix)) return file;

  for (const child of Object.values(value)) {
    const found = findFalMediaFile(child, mimePrefix, seen);
    if (found) return found;
  }

  return null;
}

function falFileMatchesMedia(file, mimePrefix) {
  const contentType = String(file.content_type || file.mimeType || file.mime_type || "").toLowerCase();
  if (contentType.startsWith(mimePrefix)) return true;

  if (mimePrefix === "image/") {
    const fileName = String(file.file_name || file.fileName || file.name || file.url || "").toLowerCase();
    return [".jpg", ".jpeg", ".png", ".webp"].some((extension) => fileName.includes(extension));
  }

  if (mimePrefix === "video/") {
    const fileName = String(file.file_name || file.fileName || file.name || file.url || "").toLowerCase();
    return [".mp4", ".mov", ".webm", ".gif"].some((extension) => fileName.includes(extension));
  }

  if (mimePrefix === "model/") {
    const fileName = String(file.file_name || file.fileName || file.name || file.url || "").toLowerCase();
    return [".glb", ".gltf", ".obj"].some((extension) => fileName.includes(extension));
  }

  return false;
}

async function readHistory() {
  if (!existsSync(historyPath)) {
    return [];
  }

  try {
    return JSON.parse(await readFile(historyPath, "utf8"));
  } catch {
    await rm(historyPath, { force: true });
    await rm(historyIndexPath, { force: true }).catch(() => {});
    return [];
  }
}

async function readHistorySummaries() {
  const source = await fileMetadata(historyPath);
  if (!source.exists) return [];

  const cached = await readJsonFile(historyIndexPath, null);
  if (
    cached?.version === 1 &&
    cached.source?.size === source.size &&
    cached.source?.mtimeMs === source.mtimeMs &&
    Array.isArray(cached.items)
  ) {
    return cached.items;
  }

  const history = await readHistory();
  const items = summarizeHistoryItems(history);
  await writeHistoryIndex(items, source);
  return items;
}

async function writeHistoryIndex(items, source = null) {
  const nextSource = source || await fileMetadata(historyPath);
  await writeJsonAtomic(historyIndexPath, {
    version: 1,
    generatedAt: new Date().toISOString(),
    source: nextSource,
    items
  });
}

function summarizeHistoryItems(history = []) {
  return history.map(historyMetadataSummary);
}

function historyMetadataSummary(item = {}) {
  return {
    id: item.id || "",
    createdAt: item.createdAt || "",
    updatedAt: item.updatedAt || "",
    mediaType: item.mediaType || "",
    prompt: item.prompt || item.text || "",
    mode: item.mode || "",
    modelName: item.modelName || "",
    routeKind: item.routeKind || "",
    project: item.project || null,
    node: item.node ? { id: item.node.id || "", title: item.node.title || "", type: item.node.type || "" } : null,
    localImage: item.localImage || "",
    localImages: Array.isArray(item.localImages) ? item.localImages : [],
    localThumbnail: item.localThumbnail || "",
    localThumbnails: Array.isArray(item.localThumbnails) ? item.localThumbnails : [],
    localVideo: item.localVideo || "",
    localVideos: Array.isArray(item.localVideos) ? item.localVideos : [],
    localAudio: item.localAudio || "",
    localAudios: Array.isArray(item.localAudios) ? item.localAudios : [],
    localModel: item.localModel || "",
    localModels: Array.isArray(item.localModels) ? item.localModels : [],
    outputFileName: item.outputFileName || "",
    cost: item.cost || null,
    duration: item.duration || item.durationSeconds || "",
    seed: item.seed || ""
  };
}

function pageHistorySummaries(items, req) {
  let paged = Array.isArray(items) ? items : [];
  const cursor = String(req.query.cursor || "").trim();
  const limit = boundedInteger(req.query.limit, 50, 1, maxHistoryItems);

  if (cursor) {
    const cursorIndex = paged.findIndex((item) => item.id === cursor);
    if (cursorIndex >= 0) {
      paged = paged.slice(cursorIndex + 1);
    } else {
      const cursorTime = Date.parse(cursor);
      if (Number.isFinite(cursorTime)) {
        paged = paged.filter((item) => {
          const itemTime = Date.parse(item.createdAt || item.updatedAt || "");
          return Number.isFinite(itemTime) && itemTime < cursorTime;
        });
      }
    }
  }

  return paged.slice(0, limit);
}

async function subscribeFal(endpoint, options = {}, context = {}, client = fal, billingKey = process.env.FAL_KEY) {
  const startedAt = Date.now();
  const inputSummary = summarizeFalValue(options.input, "input");
  const originalOnEnqueue = options.onEnqueue;
  const originalOnQueueUpdate = options.onQueueUpdate;
  const seenLogKeys = new Set();
  let requestId = "";
  let lastStatus = "";
  let lastQueuePosition = "";

  writeFalDebugLog({
    event: "submit",
    endpoint,
    context,
    input: inputSummary
  });

  try {
    const result = await client.subscribe(endpoint, {
      ...options,
      logs: options.logs ?? true,
      onEnqueue: (nextRequestId) => {
        requestId = nextRequestId || requestId;
        writeFalDebugLog({
          event: "enqueued",
          endpoint,
          requestId,
          context
        });
        originalOnEnqueue?.(nextRequestId);
      },
      onQueueUpdate: (update) => {
        requestId = update?.request_id || requestId;
        const status = update?.status || "UNKNOWN";
        const queuePosition = update?.queue_position ?? update?.position ?? null;
        const positionKey = queuePosition === null || queuePosition === undefined ? "" : String(queuePosition);

        if (status !== lastStatus || positionKey !== lastQueuePosition) {
          lastStatus = status;
          lastQueuePosition = positionKey;
          writeFalDebugLog({
            event: "queue",
            endpoint,
            requestId,
            status,
            queuePosition,
            elapsedMs: Date.now() - startedAt,
            context
          });
        }

        for (const log of update?.logs || []) {
          const message = String(log?.message || "").trim();
          if (!message) continue;
          const logKey = `${log?.timestamp || ""}:${log?.level || ""}:${message}`;
          if (seenLogKeys.has(logKey)) continue;
          seenLogKeys.add(logKey);
          writeFalDebugLog({
            event: "log",
            endpoint,
            requestId,
            level: log?.level || "",
            source: log?.source || "",
            timestamp: log?.timestamp || "",
            message: truncateString(message, 1000),
            elapsedMs: Date.now() - startedAt,
            context
          });
        }

        originalOnQueueUpdate?.(update);
      }
    });

    writeFalDebugLog({
      event: "completed",
      endpoint,
      requestId: result?.requestId || requestId,
      elapsedMs: Date.now() - startedAt,
      output: summarizeFalValue(result?.data, "output"),
      context
    });
    const billing = generationBillingScope.getStore();
    if (billing && billingKey && billingKey === process.env.FAL_KEY) {
      const id = result?.requestId || result?.request_id || requestId;
      const charge = await providerPricing.falCharge(id, endpoint, billingKey);
      if (charge) billing.push({ id, endpoint, charge });
    }
    return result;
  } catch (error) {
    writeFalDebugLog({
      event: "failed",
      endpoint,
      requestId,
      elapsedMs: Date.now() - startedAt,
      error: summarizeFalError(error),
      context
    });
    throw error;
  }
}

function writeFalDebugLog(entry) {
  const line = JSON.stringify({
    createdAt: new Date().toISOString(),
    ...entry
  });
  const consoleMessage = formatFalDebugConsoleLine(entry);
  if (consoleMessage) console.log(consoleMessage);

  falDebugWriteQueue = falDebugWriteQueue
    .then(async () => {
      await mkdir(dataDir, { recursive: true });
      const metadata = await stat(falDebugLogPath).catch(() => null);
      if (metadata?.size > 2 * 1024 * 1024) {
        const rotatedPath = `${falDebugLogPath}.1`;
        await rm(rotatedPath, { force: true }).catch(() => {});
        await rename(falDebugLogPath, rotatedPath).catch(() => {});
      }
      await appendFile(falDebugLogPath, `${line}\n`);
    })
    .catch((error) => console.warn("Fal debug log write failed:", error.message));
}

function formatFalDebugConsoleLine(entry) {
  const request = entry.requestId ? ` ${entry.requestId}` : "";
  if (entry.event === "log") return `[fal:${entry.endpoint}${request}] ${entry.message}`;
  if (entry.event === "queue") {
    const position = entry.queuePosition === null || entry.queuePosition === undefined ? "" : ` position=${entry.queuePosition}`;
    return `[fal:${entry.endpoint}${request}] ${entry.status}${position}`;
  }
  if (entry.event === "failed") return `[fal:${entry.endpoint}${request}] failed: ${entry.error?.message || "unknown error"}`;
  if (entry.event === "completed") return `[fal:${entry.endpoint}${request}] completed in ${Math.round((entry.elapsedMs || 0) / 1000)}s`;
  if (entry.event === "enqueued") return `[fal:${entry.endpoint}${request}] enqueued`;
  if (entry.event === "submit") return `[fal:${entry.endpoint}] submit`;
  return "";
}

function summarizeFalError(error) {
  return {
    name: error?.name || "",
    message: truncateString(publicErrorMessage(error, error?.message || "Fal request failed."), 1000),
    status: errorStatusCode(error),
    requestId: error?.requestId || error?.body?.request_id || error?.data?.request_id || "",
    body: summarizeFalValue(error?.body || error?.data || error?.response?.data || null, "error")
  };
}

function summarizeFalValue(value, key = "", depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value === "number" || typeof value === "boolean") return value;

  const normalizedKey = String(key || "").toLowerCase();
  if (typeof value === "string") {
    if (normalizedKey.includes("key") || normalizedKey.includes("token") || normalizedKey.includes("authorization")) {
      return "[redacted]";
    }
    if (normalizedKey.includes("url") || /^https?:\/\//i.test(value) || isLocalAssetUrl(value)) {
      return summarizeFalUrl(value);
    }
    if (normalizedKey.includes("prompt") || normalizedKey.includes("text") || value.length > 160) {
      return {
        type: "string",
        length: value.length,
        preview: truncateString(value.replace(/\s+/g, " ").trim(), 180)
      };
    }
    return value;
  }

  if (Array.isArray(value)) {
    const items = value.slice(0, 8).map((item, index) => summarizeFalValue(item, `${key}[${index}]`, depth + 1));
    if (value.length > items.length) items.push({ omitted: value.length - items.length });
    return items;
  }

  if (typeof value === "object") {
    if (depth >= 4) {
      return {
        type: "object",
        keys: Object.keys(value).slice(0, 20)
      };
    }
    return Object.fromEntries(
      Object.entries(value).map(([nextKey, nextValue]) => [nextKey, summarizeFalValue(nextValue, nextKey, depth + 1)])
    );
  }

  return String(value);
}

function summarizeFalUrl(value) {
  if (isLocalAssetUrl(value)) {
    return {
      type: "local-url",
      path: value.replace(/^\/(outputs|uploads|workflow-assets)\//, "/$1/.../")
    };
  }

  try {
    const parsed = new URL(value);
    return {
      type: "remote-url",
      host: parsed.hostname,
      file: path.basename(parsed.pathname) || ""
    };
  } catch {
    return {
      type: "url",
      length: value.length,
      preview: truncateString(value, 120)
    };
  }
}

function truncateString(value, maxLength) {
  const text = String(value || "");
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

async function appendHistory(item, { deduplicate = false, replaceExisting = false } = {}) {
  if (item.provider === "fal.ai" && ["image", "video"].includes(item.mediaType) && item.cost) {
    const billing = generationBillingScope.getStore() || [];
    const matches = billing.filter(row => !row.used && row.endpoint === item.endpoint);
    const settled = matches.find(row => row.id === item.id) || (matches.length === 1 ? matches[0] : null);
    if (settled) {
      Object.assign(item.cost, settled.charge, { unitRateUsd: item.cost.units > 0 ? settled.charge.amountUsd / item.cost.units : null });
      settled.used = true;
    }
  }
  const write = historyWriteQueue.then(async () => {
    const history = await readHistory();
    const existing = history.findIndex(entry => entry.id === item.id && entry.endpoint === item.endpoint);
    if (deduplicate && existing >= 0) {
      if (!replaceExisting) return;
      history[existing] = item;
    } else history.unshift(item);
    await writeHistory(history.slice(0, maxHistoryItems));
  });
  historyWriteQueue = write.catch(() => {});
  return write;
}

async function writeHistory(history) {
  await writeJsonAtomic(historyPath, history);
  await writeHistoryIndex(summarizeHistoryItems(history)).catch(() => {});
}

function errorStatusCode(error) {
  const status = Number(error?.statusCode || error?.status || error?.response?.status);
  return Number.isInteger(status) && status >= 400 && status <= 599 ? status : 500;
}

function sendApiError(res, error, fallback) {
  const status = errorStatusCode(error);
  let message = fallback;
  try {
    message = publicErrorMessage(error, fallback) || fallback;
  } catch (formatError) {
    console.error("Failed to format API error.", formatError);
    message = error?.message || fallback;
  }

  if (!res.headersSent) {
    res.status(status).json({
      error: message,
      status,
      ...(error?.noSubmission === true ? { noSubmission: true } : {})
    });
  }
}

function publicErrorMessage(error, fallback) {
  const validationMessage = validationErrorMessage(error);
  if (validationMessage) return validationMessage;

  const candidates = [
    error?.body?.detail,
    error?.body?.message,
    error?.body?.error,
    error?.data?.detail,
    error?.data?.message,
    error?.data?.error,
    error?.response?.data?.detail,
    error?.response?.data?.message,
    error?.response?.data?.error,
    error?.message,
    error?.cause?.message,
    typeof error === "string" ? error : ""
  ];

  for (const candidate of candidates) {
    const message = publicErrorDetail(candidate);
    if (message) return message;
  }

  return fallback;
}

function validationErrorMessage(error) {
  const status = errorStatusCode(error);
  if (status !== 422 && error?.name !== "ValidationError") return "";
  return publicErrorDetail(safeValidationFieldErrors(error) || error?.body?.detail || error?.data?.detail || error?.response?.data?.detail);
}

function safeValidationFieldErrors(error) {
  try {
    return error?.fieldErrors;
  } catch {
    return null;
  }
}

function publicErrorDetail(value) {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return value.map(publicErrorDetail).filter(Boolean).join(" ");
  if (typeof value === "object") {
    if (value.msg || value.message) {
      const location = Array.isArray(value.loc) ? value.loc.filter((item) => item !== "body").join(".") : "";
      const message = publicErrorDetail(value.msg || value.message);
      return location ? `${location}: ${message}` : message;
    }

    const direct = publicErrorDetail(value.msg || value.message || value.detail || value.error);
    if (direct) return direct;

    try {
      return JSON.stringify(value).slice(0, 700);
    } catch {
      return "";
    }
  }

  return String(value).trim();
}

function normalizeVoidVideoFrameCount(value) {
  const numeric = optionalInteger(value) ?? 85;
  return voidVideoFrameOptions.reduce((nearest, option) => (Math.abs(option - numeric) < Math.abs(nearest - numeric) ? option : nearest), 85);
}

const seedanceResolutionDimensions = {
  "480p": {
    "21:9": [992, 432],
    "16:9": [864, 496],
    "4:3": [752, 560],
    "1:1": [640, 640],
    "3:4": [560, 752],
    "9:16": [496, 864]
  },
  "720p": {
    "21:9": [1470, 630],
    "16:9": [1280, 720],
    "4:3": [1112, 834],
    "1:1": [960, 960],
    "3:4": [834, 1112],
    "9:16": [720, 1280]
  },
  "1080p": {
    // Fal's usage ledger bills 1080p Seedance close to 2K token dimensions,
    // even when the downloaded MP4 is 1920x1080 or 1080x1920.
    "21:9": [2352, 1008],
    "16:9": [2048, 1152],
    "4:3": [1792, 1344],
    "1:1": [1536, 1536],
    "3:4": [1344, 1792],
    "9:16": [1152, 2048]
  },
  "4k": {
    "21:9": [3840, 1648],
    "16:9": [3840, 2160],
    "4:3": [2880, 2160],
    "1:1": [2160, 2160],
    "3:4": [2160, 2880],
    "9:16": [2160, 3840]
  }
};

function estimateSeedanceCost({ duration, resolution, aspectRatio, endpoint, routeKind, hasVideoReference = false }) {
  const seconds = durationToSeconds(duration);
  const unitRateUsd = resolution === "4k"
    ? seedance4KCostPerThousandTokens
    : seedanceStandardCostPerThousandTokens;
  const dimensions = seedanceBillingDimensions(resolution, aspectRatio);
  const billableUnits = (dimensions.width * dimensions.height * seconds * seedanceBillingFps) / 1024 / 1000;
  const videoReferenceMultiplier = hasVideoReference ? 0.6 : 1;
  const amountUsd = roundCurrency(billableUnits * unitRateUsd * videoReferenceMultiplier);

  return {
    amountUsd,
    currency: "USD",
    unitRateUsd,
    units: roundUsageUnits(billableUnits),
    unit: "1K Seedance tokens",
    mediaType: "video",
    resolution,
    aspectRatio,
    billingWidth: dimensions.width,
    billingHeight: dimensions.height,
    durationSeconds: seconds,
    billingFps: seedanceBillingFps,
    pricingBasis: `Seedance 2.0 fal.ai token estimate: width * height * duration * 24 / 1024, billed per 1K tokens${hasVideoReference ? " with the published video-reference multiplier" : ""}`,
    pricingSource: "fal-model-page-2026-07-10",
    routeKind
  };
}

function seedanceBillingDimensions(resolution, aspectRatio) {
  const normalizedResolution = normalizeChoice(resolution, ["480p", "720p", "1080p", "4k"], "720p");
  const normalizedAspectRatio = normalizeAspectRatio(aspectRatio);
  const [width, height] =
    seedanceResolutionDimensions[normalizedResolution]?.[normalizedAspectRatio] ||
    seedanceResolutionDimensions[normalizedResolution]?.["16:9"] ||
    seedanceResolutionDimensions["720p"]["16:9"];
  return { width, height };
}

function roundUsageUnits(value) {
  return Math.round(Number(value || 0) * 1000) / 1000;
}

function estimateWanFunControlCost({ endpoint, matchInputNumFrames, numFrames, matchInputFps, fps }) {
  const billingFrames = matchInputNumFrames ? 81 : numFrames;
  const seconds = billingFrames / 16;
  const unitRateUsd = wanFunControlCostPerSecond;

  return {
    amountUsd: roundCurrency(seconds * unitRateUsd),
    currency: "USD",
    unitRateUsd,
    units: seconds,
    unit: "video second",
    mediaType: "video",
    pricingBasis: "fal.ai Wan Fun Control per-video-second pricing estimate at 16 fps",
    pricingSource: "fal-model-page-2026-05-11",
    endpoint,
    matchInputNumFrames,
    billingFrames,
    numFrames: numFrames || null,
    matchInputFps,
    fps: fps || null
  };
}

function estimateWanVaceInpaintingCost({ endpoint, resolution, outputVideo, matchInputNumFrames, numFrames, matchInputFps, fps }) {
  const billingResolution = resolveWanVaceBillingResolution(resolution, outputVideo);
  const unitRateUsd = wanVaceCostPerSecond[billingResolution] || wanVaceCostPerSecond["480p"];
  const frameCount = wanVaceBillingFrames(outputVideo, numFrames);
  const billingFps = 16;
  const seconds = frameCount ? frameCount / billingFps : positiveNumber(outputVideo?.duration);

  return {
    amountUsd: seconds ? roundCurrency(seconds * unitRateUsd) : null,
    currency: "USD",
    unitRateUsd,
    units: seconds ? roundUsageUnits(seconds) : null,
    unit: "video second",
    mediaType: "video",
    resolution,
    billingResolution,
    durationSeconds: positiveNumber(outputVideo?.duration),
    billingFrames: frameCount || null,
    billingFps,
    matchInputNumFrames,
    numFrames: numFrames || null,
    matchInputFps,
    fps: fps || null,
    pricingBasis: seconds
      ? "Wan VACE fal.ai per-video-second estimate; video seconds are calculated at 16 frames per second"
      : "Wan VACE fal.ai per-video-second estimate; local duration/frame count unavailable",
    pricingSource: "fal-model-page-2026-05-25",
    endpoint
  };
}

function resolveWanVaceBillingResolution(resolution, outputVideo = {}) {
  const configured = normalizeChoice(resolution, ["auto", "240p", "360p", "480p", "580p", "720p"], "auto");
  if (wanVaceCostPerSecond[configured]) return configured;

  const width = Number(outputVideo.width || outputVideo.metadata?.width || 0);
  const height = Number(outputVideo.height || outputVideo.metadata?.height || 0);
  const shortSide = width > 0 && height > 0 ? Math.min(width, height) : 0;
  if (shortSide >= 700) return "720p";
  if (shortSide >= 560) return "580p";
  return "480p";
}

function wanVaceBillingFrames(outputVideo = {}, fallbackFrames) {
  const metadataFrames = positiveNumber(outputVideo.num_frames || outputVideo.frames || outputVideo.frame_count || outputVideo.frameCount);
  if (metadataFrames) return Math.round(metadataFrames);
  const configuredFrames = positiveNumber(fallbackFrames);
  if (configuredFrames) return Math.round(configuredFrames);
  const duration = positiveNumber(outputVideo.duration);
  const fps = positiveNumber(outputVideo.fps);
  if (duration && fps) return Math.round(duration * fps);
  return null;
}

function estimateSam3ImageCost({ endpoint }) {
  return {
    amountUsd: sam3ImageCostPerRequest,
    currency: "USD",
    unitRateUsd: sam3ImageCostPerRequest,
    units: 1,
    unit: "request",
    mediaType: "image",
    pricingBasis: "SAM 3 image segmentation fal.ai per-request pricing estimate",
    pricingSource: "fal-model-page-2026-05-12",
    endpoint
  };
}

function estimateSam3VideoCost({ endpoint, frames }) {
  const frameCount = Number(frames || 0);
  const billedUnits = frameCount > 0 ? Math.ceil(frameCount / 16) : null;

  return {
    amountUsd: billedUnits ? roundCurrency(billedUnits * sam3VideoCostPer16Frames) : null,
    currency: "USD",
    unitRateUsd: sam3VideoCostPer16Frames,
    units: billedUnits,
    unit: "16 frames",
    mediaType: "video",
    pricingBasis: billedUnits
      ? "SAM 3 video segmentation fal.ai pricing estimate at $0.005 per 16 frames"
      : "SAM 3 video segmentation fal.ai pricing estimate at $0.005 per 16 frames; local frame count unavailable",
    pricingSource: "fal-model-page-2026-05-12",
    endpoint,
    frames: frameCount || null
  };
}

function estimateFalImageUtilityCost({ endpoint, mediaType, pricingBasis, amountUsd = null, unitRateUsd = null, units = 1, unit = "request", pricingSource = "fal-model-page-2026-05-13" }) {
  return {
    amountUsd,
    currency: "USD",
    unitRateUsd,
    units,
    unit,
    mediaType,
    pricingBasis,
    pricingSource,
    endpoint
  };
}

function estimateFalVideoUtilityCost({ endpoint, pricingBasis, amountUsd = null, unitRateUsd = null, units = 1, unit = "request", pricingSource = "fal-model-page-2026-05-15" }) {
  return {
    amountUsd,
    currency: "USD",
    unitRateUsd,
    units,
    unit,
    mediaType: "video",
    pricingBasis,
    pricingSource,
    endpoint
  };
}

function estimateBytedanceVideoUpscalerCost({ endpoint, targetResolution, targetFps, enhancementTier, duration }) {
  const resolution = normalizeChoice(targetResolution, bytedanceUpscalerResolutionOptions, "1080p");
  const seconds = positiveNumber(duration);
  const baseRate = bytedanceUpscalerCostPerSecond[resolution] || bytedanceUpscalerCostPerSecond["1080p"];
  const fpsMultiplier = targetFps === "60fps" ? 2 : 1;
  const tierMultiplier = enhancementTier === "pro" ? 10 : 1;
  const unitRateUsd = baseRate * fpsMultiplier * tierMultiplier;

  return {
    amountUsd: seconds ? roundCurrency(seconds * unitRateUsd) : null,
    currency: "USD",
    unitRateUsd,
    units: seconds,
    unit: "video second",
    mediaType: "video",
    targetResolution: resolution,
    targetFps,
    enhancementTier,
    durationSeconds: seconds,
    pricingBasis: seconds
      ? "Bytedance Video Upscaler fal.ai per-second estimate by output resolution, FPS, and tier"
      : "Bytedance Video Upscaler fal.ai per-second estimate; duration unavailable",
    pricingSource: "fal-model-page-2026-05-18",
    endpoint
  };
}

function estimateTopazVideoUpscalerCost({ endpoint, model, targetFps, billingResolutionTier, remoteVideo, duration }) {
  const resolvedTier = resolveTopazBillingTier(billingResolutionTier, remoteVideo);
  const seconds = positiveNumber(duration || remoteVideo?.duration);
  const baseRate = topazUpscalerCostPerSecond[resolvedTier] || topazUpscalerCostPerSecond["above-1080p"];
  const fpsMultiplier = Number(targetFps || 0) >= 60 ? 2 : 1;
  const modelMultiplier = model === "Gaia 2" ? 0.5 : 1;
  const unitRateUsd = baseRate * fpsMultiplier * modelMultiplier;

  return {
    amountUsd: seconds ? roundCurrency(seconds * unitRateUsd) : null,
    currency: "USD",
    unitRateUsd,
    units: seconds,
    unit: "video second",
    mediaType: "video",
    billingResolutionTier: resolvedTier,
    model,
    targetFps: targetFps || null,
    durationSeconds: seconds,
    pricingBasis: seconds
      ? "Topaz Video Upscale fal.ai per-second estimate by output resolution tier and FPS"
      : "Topaz Video Upscale fal.ai per-second estimate; duration unavailable",
    pricingSource: "fal-model-page-2026-05-18",
    endpoint
  };
}

function resolveTopazBillingTier(billingResolutionTier, remoteVideo) {
  const configuredTier = normalizeChoice(billingResolutionTier, topazUpscalerBillingTierOptions, "auto");
  if (configuredTier !== "auto") return configuredTier;

  const width = Number(remoteVideo?.width || remoteVideo?.metadata?.width || 0);
  const height = Number(remoteVideo?.height || remoteVideo?.metadata?.height || 0);
  const longSide = Math.max(width, height);
  const shortSide = Math.min(width, height);
  if (longSide > 0 && shortSide > 0) {
    if (longSide <= 1280 && shortSide <= 720) return "up-to-720p";
    if (longSide <= 1920 && shortSide <= 1080) return "720p-1080p";
  }

  return "above-1080p";
}

function estimatePatinaCost({ endpoint, maps, image }) {
  const width = Number(image?.width || 0);
  const height = Number(image?.height || 0);
  const mapCount = Math.max(1, Array.isArray(maps) ? maps.length : 1);
  const megapixels = width > 0 && height > 0 ? (width * height) / 1000000 : null;
  const amountUsd = megapixels ? roundCurrency(patinaBaseCost + megapixels * mapCount * patinaMapCostPerMegapixel) : null;

  return estimateFalImageUtilityCost({
    endpoint,
    mediaType: "image",
    amountUsd,
    unitRateUsd: patinaMapCostPerMegapixel,
    units: megapixels ? roundCurrency(megapixels * mapCount) : null,
    unit: "map megapixel",
    pricingBasis: "Patina fal.ai estimate at $0.01 base plus $0.01 per megapixel per output map",
    pricingSource: "fal-model-page-2026-05-15"
  });
}

function estimateVoidVideoInpaintingCost({ endpoint, enablePass2Refinement, hasMaskVideo }) {
  const operationCount = 1 + (enablePass2Refinement ? 1 : 0) + (hasMaskVideo ? 0 : 1);
  return estimateFalVideoUtilityCost({
    endpoint,
    amountUsd: roundCurrency(operationCount * voidVideoInpaintingBaseCost),
    unitRateUsd: voidVideoInpaintingBaseCost,
    units: operationCount,
    unit: "video operation",
    pricingBasis: "VOID fal.ai estimate at $0.05 per video, +$0.05 for Pass2, +$0.05 when SAM 3 quad mask generation is needed",
    pricingSource: "fal-model-page-2026-05-15"
  });
}

function estimateQwenCameraEditCost({ endpoint, image }) {
  const width = Number(image?.width || 0);
  const height = Number(image?.height || 0);
  const megapixels = width > 0 && height > 0 ? (width * height) / 1000000 : null;
  const unitRateUsd = 0.035;

  return {
    amountUsd: megapixels ? roundCurrency(megapixels * unitRateUsd) : null,
    currency: "USD",
    unitRateUsd,
    units: megapixels ? roundCurrency(megapixels) : null,
    unit: "megapixel",
    mediaType: "image",
    pricingBasis: "Qwen Image Edit 2511 Multiple Angles fal.ai per-megapixel estimate",
    pricingSource: "fal-model-page-2026-05-12",
    endpoint
  };
}

function estimateImageCost({ resolution }) {
  const normalized = String(resolution || "2K").toUpperCase();
  const amountUsd = normalized.includes("4K") ? nanoBananaCost4K : nanoBananaCost1K2K;

  return {
    amountUsd: roundCurrency(amountUsd),
    currency: "USD",
    unitRateUsd: amountUsd,
    units: 1,
    unit: "image",
    mediaType: "image",
    resolution,
    pricingBasis: "Nano Banana Pro fal.ai per-image estimate",
    pricingSource: "fal-model-page-2026-05-15"
  };
}

function estimateHunyuan3DProCost({ generateType, enablePbr, faceCount, inputImageCount = 1, endpoint }) {
  const customFaceCount = Number(faceCount) !== 500000;
  const multiView = Number(inputImageCount) > 1;
  const addOnCount = (enablePbr && generateType !== "Geometry" ? 1 : 0) + (customFaceCount ? 1 : 0) + (multiView ? 1 : 0);
  const amountUsd = hunyuan3DProBaseCost + addOnCount * hunyuan3DProAddOnCost;

  return {
    amountUsd: roundCurrency(amountUsd),
    currency: "USD",
    unitRateUsd: hunyuan3DProBaseCost,
    units: 1,
    unit: "3D generation",
    mediaType: "model3d",
    generateType,
    enablePbr,
    faceCount,
    inputImageCount,
    pricingBasis: "Hunyuan 3D Pro fal.ai estimate: base generation plus PBR, multi-view, and custom face-count add-ons",
    pricingSource: "fal-model-page-2026-05-23",
    endpoint
  };
}

function estimateOpenAiImage2Cost({ resolution, size, quality, endpoint }) {
  const edit = String(endpoint || "").includes("/edit");
  const amountUsd = estimateOpenAiImage2OutputCost({ resolution, size, quality, edit });
  return {
    amountUsd: roundCurrency(amountUsd),
    currency: "USD",
    unitRateUsd: amountUsd,
    units: 1,
    unit: "image",
    mediaType: "image",
    resolution,
    size,
    quality,
    pricingBasis: `OpenAI GPT Image 2 ${quality} image output estimate`,
    pricingSource: "fal-model-page-2026-07-11"
  };
}

function estimateTextProcessingCost({ provider, usage = null, helperUsages = [], imageInputs = [], videoInputs = [], hasMainRequest = true, mainMediaType = "text" }) {
  const normalizedProvider = String(provider || "").toLowerCase();
  const mainRequestRate = mainMediaType === "image" ? falVisionTextUnitCost : falTextRequestCost;
  if (normalizedProvider === "local") return { amountUsd: 0, currency: "USD", units: 1, unit: "local assembly", mediaType: "text", pricingSource: "local" };
  const requestUsageCost = usageCost(usage);
  const helperUsageCosts = (Array.isArray(helperUsages) ? helperUsages : []).map(usageCost).filter((amount) => amount !== null);
  if (normalizedProvider === "atlas" && ((hasMainRequest && requestUsageCost === null)
    || helperUsageCosts.length !== (Array.isArray(helperUsages) ? helperUsages.length : 0))) {
    return { amountUsd: null, currency: "USD", mediaType: "text", pricingSource: "usage-no-local-pricing", pricingBasis: "Atlas did not report enough usage to price every request." };
  }

  if ((requestUsageCost !== null || helperUsageCosts.length) && ["fal", "openai", "atlas"].includes(normalizedProvider)) {
    const fallbackRequestCost = hasMainRequest && requestUsageCost === null && normalizedProvider === "fal" ? mainRequestRate : 0;
    const amountUsd = roundCurrency((requestUsageCost || 0) + fallbackRequestCost + helperUsageCosts.reduce((sum, amount) => sum + amount, 0));

    return {
      amountUsd,
      currency: "USD",
      unitRateUsd: null,
      units: 1 + helperUsageCosts.length,
      unit: "reported request",
      mediaType: "text",
      pricingBasis: normalizedProvider === "fal" ? "fal.ai reported OpenRouter token usage plus base request fallback when needed" : normalizedProvider === "atlas" ? "Atlas reported cost or published standard token-rate estimate" : "OpenAI token usage at Standard API rates",
      pricingSource: normalizedProvider === "fal" ? "fal-usage-response" : normalizedProvider === "atlas" ? "https://api.atlascloud.ai/api/v1/pricing/models" : "openai-api-pricing-2026-09-04"
    };
  }

  if (normalizedProvider !== "fal") {
    return {
      amountUsd: null,
      currency: "USD",
      unitRateUsd: null,
      units: 1,
      unit: "request",
      mediaType: "text",
      pricingBasis: `${provider || "Direct LLM"} text usage recorded, but a local token-to-price estimate is not configured`,
      pricingSource: "usage-no-local-pricing"
    };
  }

  const textRequestCost = mainRequestRate;
  const imageHelperCost = imageInputs.length ? falVisionTextUnitCost : 0;
  const videoHelperCost = videoInputs.length ? falVideoTextUnitCost : 0;
  const amountUsd = roundCurrency(textRequestCost + imageHelperCost + videoHelperCost);

  return {
    amountUsd,
    currency: "USD",
    unitRateUsd: textRequestCost,
    units: 1,
    unit: "request",
    mediaType: "text",
    pricingBasis: mainMediaType === "image" ? "fal.ai OpenRouter single image-aware request estimate" : "fal.ai OpenRouter request estimate plus media helper calls",
    pricingSource: "configured-pricing-v1"
  };
}

function usageCost(usage) {
  if (!usage) return null;

  if (Array.isArray(usage)) {
    const amounts = usage.map(usageCost).filter((amount) => amount !== null);
    return amounts.length ? amounts.reduce((sum, amount) => sum + amount, 0) : null;
  }

  if (typeof usage === "object") {
    const nestedAmounts = [usage.request, ...(Array.isArray(usage.helpers) ? usage.helpers : [])].map(usageCost).filter((amount) => amount !== null);
    if (nestedAmounts.length) return nestedAmounts.reduce((sum, amount) => sum + amount, 0);

    for (const key of ["cost", "amountUsd", "amount_usd", "totalCost", "total_cost"]) {
      const amount = Number(usage[key]);
      if (usage[key] !== null && usage[key] !== undefined && Number.isFinite(amount)) return amount;
    }
  }

  return null;
}

function falTimingSeconds(result) {
  const timings = result?.data?.timings || result?.timings;
  if (!timings || typeof timings !== "object") return null;

  for (const key of ["total", "inference", "compute", "execution"]) {
    const amount = Number(timings[key]);
    if (Number.isFinite(amount) && amount > 0) return amount;
  }

  const values = Object.values(timings).map(Number).filter((value) => Number.isFinite(value) && value > 0);
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
}

function costFromTiming(result, unitRateUsd) {
  const seconds = falTimingSeconds(result);
  return seconds ? roundCurrency(seconds * unitRateUsd) : null;
}

function videoFrameCount(...candidates) {
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    for (const key of ["num_frames", "numFrames", "frames", "frame_count", "frameCount"]) {
      const frames = Number(candidate[key]);
      if (Number.isFinite(frames) && frames > 0) return frames;
    }
  }

  return null;
}

function durationToSeconds(duration) {
  if (duration === "auto") return 15;
  const match = String(duration || "15").match(/\d+/);
  return Math.max(1, Number(match?.[0] || 15));
}

function positiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function frameRateFromRatio(value) {
  const [numerator, denominator = "1"] = String(value || "").split("/").map(Number);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  const fps = numerator / denominator;
  return Number.isFinite(fps) && fps > 0 ? Math.round(fps * 1000) / 1000 : null;
}

function roundCurrency(value) {
  return Math.round(Number(value || 0) * 10000) / 10000;
}

function projectFromBody(body) {
  const id = String(body.projectId || "").trim();
  const name = String(body.projectName || body.workflowName || "").trim();
  return {
    id: id || "node-workspace",
    name: name || "Node workspace"
  };
}

function nodeFromBody(body) {
  const id = String(body.nodeId || "").trim();
  const title = String(body.nodeTitle || "").trim();
  if (!id && !title) return undefined;
  return { id, title };
}

function normalizedTextInputs(items) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => ({
      label: String(item?.label || "Text input").trim(),
      text: String(item?.text || "").trim()
    }))
    .filter((item) => item.text)
    .slice(0, 8);
}

function normalizedMediaInputs(items, mediaType) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => ({
      label: String(item?.label || `${mediaType} input`).trim(),
      url: String(item?.url || "").trim(),
      tag: normalizeSkillDirectorReferenceTag(item?.tag || item?.label),
      description: String(item?.description || "").trim(),
      type: mediaType
    }))
    .filter((item) => isLocalAssetUrl(item.url))
    .slice(0, 6);
}

function normalizeSkillDirectorReferenceTag(value) {
  const cleaned = String(value || "Reference")
    .replace(/^@+/, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .trim();
  const compact = cleaned
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join("");
  return `@${compact || "Reference"}`;
}

function normalizeSkillDirectorShotCount(value) {
  const text = String(value || "Auto").trim();
  if (/^auto$/i.test(text)) return "Auto";
  const count = Number.parseInt(text, 10);
  return Number.isInteger(count) && count >= 1 && count <= 25 ? String(count) : "Auto";
}

function normalizeSkillDirectorDurationSeconds(value) {
  return normalizeFilmDirectorDuration(value);
}

function skillDirectorDurationLabel(durationSeconds = "15") {
  return `${normalizeSkillDirectorDurationSeconds(durationSeconds)}-second`;
}

function activeLlmProvider(preferredProvider = preferredTextLlmProvider) {
  return resolveLlmProvider({
    preferredProvider,
    falKey: process.env.FAL_KEY,
    openAiKey: openAiTextApiKey,
    atlasKey: process.env.ATLAS_API_KEY
  });
}

function requireActiveLlmProvider(preferredProvider = preferredTextLlmProvider) {
  const provider = activeLlmProvider(preferredProvider);
  if (provider) return provider;
  throw httpError(400, llmProviderUnavailableMessage({ kreaKey: process.env.KREA_API_KEY }));
}

function activeLlmCredential(provider) {
  return provider === "fal" ? process.env.FAL_KEY : provider === "atlas" ? process.env.ATLAS_API_KEY : openAiTextApiKey;
}

function newtLlmConnection() {
  // Keep existing direct-OpenAI agent projects on their original route when enabled.
  const provider = requireActiveLlmProvider("openai");
  return { provider, key: activeLlmCredential(provider), endpoint: llmResponseEndpoints[provider],
    ...(provider === "atlas" ? { rates: currentAtlasLlmRates() } : {}) };
}

async function runTextLlm({
  prompt,
  systemPrompt = "",
  preferredProvider = preferredTextLlmProvider,
  falModel = falTextModel,
  openAiModel = openAiTextModel,
  responseMimeType = "text/plain",
  reasoningEffort = "low",
  route = "text-llm"
}) {
  const provider = requireActiveLlmProvider(preferredProvider);
  const key = activeLlmCredential(provider);
  const rates = provider === "atlas" ? currentAtlasLlmRates() : undefined;

  if (provider === "fal") {
    const data = await subscribeFal(skillDirectorLlmEndpoint, {
      input: falLlmInput({ model: falModel, prompt, systemPrompt, route }),
      logs: true
    }, { route, model: falModel }, route.startsWith("storyboard-")
      ? createStoryboardFalClient({ credentials: key, endpoint: skillDirectorLlmEndpoint, model: falModel })
      : ["smart-text", "assistant-chat"].includes(route) ? createSingleSubmissionFalClient({ credentials: key, endpoint: skillDirectorLlmEndpoint, model: falModel })
      : createFalClient({ credentials: key }));
    const text = extractFalText(data).trim();
    return checkedCreativeLlmResult({
      text,
      model: falModel,
      provider: "fal",
      endpoint: skillDirectorLlmEndpoint,
      usage: falResultUsage(data)
    }, data, route);
  }

  if (provider === "openai" || provider === "atlas") {
    const data = await requestLlmResponse(openAiLlmBody({ model: openAiModel, prompt, systemPrompt, reasoningEffort, responseMimeType, route }), { provider, key });
    const text = extractOpenAiResponseText(data).trim();
    return checkedCreativeLlmResult({
      text,
      model: llmResponseModel(provider, openAiModel),
      provider: provider === "openai" ? "OpenAI" : "atlas",
      endpoint: provider === "openai" ? openAiModel : llmResponseEndpoints[provider],
      usage: data.usage ? { ...data.usage, cost: llmUsageCost(provider, openAiModel, data.usage, rates) } : null
    }, data, route);
  }

  throw httpError(500, `Unsupported LLM provider: ${provider}`);
}

function checkedCreativeLlmResult(result, data, route) {
  if (/^(film-director|storyboard|explore|vector|look|assistant)-/.test(route) && result.provider === "fal") {
    result = { ...result, text: creativeFinalOutputText(result.text) };
  }
  creativeUsageContext.getStore()?.push(result);
  try {
    const payload = data?.data || data;
    if (payload?.error || (payload?.status && payload.status !== "completed") || payload?.partial) {
      throw new Error(`${result.provider} returned an incomplete or failed response. Existing work has been preserved.`);
    }
    const validated = validateCreativeResponse(data, { ...result, route });
    if (["explore-plan", "vector-layer-names", "look-style-analysis", "look-create-analysis"].includes(route)) result.text = JSON.stringify(validated);
    if (!result.text) throw new Error(`${result.provider} returned no text.`);
    return result;
  } catch (error) {
    error.llmResult = result;
    error.cost = estimateTextProcessingCost({ provider: result.provider, usage: result.usage, helperUsages: result.usages, hasMainRequest: Object.hasOwn(result, "usage") });
    throw error;
  }
}

async function runMediaDescriptionLlm({
  inputs = [],
  mediaType = "image",
  prompt,
  systemPrompt = "Return only useful prompt context. Do not use markdown.",
  preferredProvider = preferredTextLlmProvider,
  falModel = falVisionTextModel,
  openAiModel = openAiTextModel,
  responseMimeType = "text/plain",
  reasoningEffort = "low",
  route = "media-description",
  connection = null
}) {
  if (!inputs.length) return { text: "", usages: [], provider: "", model: "", endpoint: "" };
  const provider = connection?.provider || requireActiveLlmProvider(preferredProvider);
  const key = connection?.key || activeLlmCredential(provider);
  const rates = provider === "atlas" ? currentAtlasLlmRates() : undefined;

  if (provider === "fal") {
    const mediaUrls = await Promise.all(inputs.map((item) => item.asset
      ? createFalClient({ credentials: key }).storage.upload(new File([item.asset.buffer], item.asset.fileName, { type: item.asset.mimeType }))
      : localAssetToFalUrl(item.url)));
    const endpoint = mediaType === "video" ? "openrouter/router/video" : "openrouter/router/vision";
    const inputKey = mediaType === "video" ? "video_urls" : "image_urls";
    const data = await subscribeFal(endpoint, {
      input: {
        [inputKey]: mediaUrls,
        ...falLlmInput({ model: falModel, prompt, systemPrompt, route })
      },
      logs: true
    }, { route, model: falModel }, route.startsWith("storyboard-")
      ? createStoryboardFalClient({ credentials: key, endpoint, model: falModel })
      : ["smart-text", "assistant-chat", "look-style-analysis", "look-create-analysis"].includes(route) ? createSingleSubmissionFalClient({ credentials: key, endpoint, model: falModel })
      : createFalClient({ credentials: key }));
    return checkedCreativeLlmResult({
      text: extractFalText(data).trim(),
      usages: [falResultUsage(data)].filter(Boolean),
      provider: "fal",
      model: falModel,
      endpoint
    }, data, route);
  }

  if (provider === "openai" || provider === "atlas") {
    const content = [{ type: "input_text", text: prompt }];
    for (const item of inputs) {
      if (mediaType !== "image") {
        content.push({ type: "input_text", text: `${item.label || "Video reference"}: ${item.url}` });
        continue;
      }
      const asset = item.asset || await readLocalAsset(item.url);
      if (item.label) content.push({ type: "input_text", text: item.label });
      content.push({
        type: "input_image",
        image_url: `data:${asset.mimeType || "image/png"};base64,${asset.buffer.toString("base64")}`
      });
    }
    const data = await requestLlmResponse(openAiLlmBody({ model: openAiModel, input: [{ role: "user", content }], systemPrompt, reasoningEffort, responseMimeType, route }), { provider, key });
    return checkedCreativeLlmResult({
      text: extractOpenAiResponseText(data).trim(),
      usages: data.usage ? [{ ...data.usage, cost: llmUsageCost(provider, openAiModel, data.usage, rates) }] : [],
      provider: provider === "openai" ? "OpenAI" : "atlas",
      model: llmResponseModel(provider, openAiModel),
      endpoint: provider === "openai" ? openAiModel : llmResponseEndpoints[provider]
    }, data, route);
  }

  throw httpError(500, `Unsupported LLM provider: ${provider}`);
}

async function processTextWithLlm(request) {
  return processSmartText(request, { runTextLlm, runMediaDescriptionLlm, falTextModel: smartTextFalModel, openAiTextModel: smartTextOpenAiModel, sampleVideos: sampleSmartTextVideos });
}

const skillDirectorFinalPromptMaxChars = 7000;

function skillDirectorSystemPrompt() {
  return `You are NewtNode's Director: a professional director and cinematographer planning production-ready scenes for an AI video generator. Preserve connected @tags and the user's story intent. Return only the requested output contract without commentary.\n\n${directorReasoningSkill}`;
}

function skillDirectorSceneReferenceLines({ characterInputs = [], locationInputs = [], elementInputs = [] } = {}) {
  return [...characterInputs, ...locationInputs, ...elementInputs]
    .filter((item) => item?.tag)
    .map((item) => {
      const label = item.label && item.label !== item.tag ? ` (${item.label})` : "";
      const typeLabel = item.type === "character" ? "Character" : item.type === "location" ? "Location" : "Prop";
      const description = item.description || `${typeLabel} reference${label}.`;
      return `${item.tag} = ${description}`;
    });
}

function skillDirectorStyleReferenceLines(styleInputs = []) {
  return styleInputs
    .filter((item) => item?.tag)
    .map((_item, index) => `Visual style reference ${index + 1} is available for abstract tone, pacing, color, texture, and cinematic atmosphere.`);
}

function skillDirectorReferenceSetupFromLines(referenceLines = []) {
  return referenceLines.length ? `Reference setup:\n${referenceLines.join("\n")}` : "";
}

function skillDirectorShotCountDirective(shotCount = "Auto", durationSeconds = "15") {
  const durationLabel = skillDirectorDurationLabel(durationSeconds);
  if (shotCount === "Auto") {
    const cutLimit = filmDirectorCutLimit(durationSeconds);
    return [
      `Shot count: Auto. Before writing any CUT sections, analyze the entire provided ${durationLabel} scene context, including the Scene Overview, required actions, dialogue beats, Style Direction, Camera Direction, continuity needs, and connected references.`,
      `Choose between 1 and ${cutLimit} cuts. Use the fewest cuts that tell the scene clearly while preserving readable pacing; do not add coverage that has no editorial purpose.`,
      "Return the chosen number as recommendedShotCount and return exactly that many cut objects."
    ].join(" ");
  }
  const label = shotCount === "1" ? "shot" : "shots";
  return `Shot count: exactly ${shotCount} ${label}. Return exactly ${shotCount} cut object${shotCount === "1" ? "" : "s"} inside one ${durationLabel} scene.`;
}

function skillDirectorContinuityMapDirective(durationLabel = "15 seconds", approach = "cinematic") {
  if (["montage", "music-video"].includes(normalizeFilmDirectorApproach(approach))) {
    return `Before writing SHOT_LIST, plan a compact continuity ledger for the ${durationLabel} sequence. Keep character identity, wardrobe and prop identity coherent throughout. Preserve geography, eyelines, movement and physical state inside each continuous vignette, but explicitly identify intentional location/time jumps and matched transitions between separate vignettes. Do not force every vignette into one continuous room or action. Establish only locations, subjects and actions supplied by the brief. Each clip needs a readable editorial purpose, not filler.`;
  }
  return [
    "Before writing SHOT_LIST, silently build a Continuity Map for the scene.",
    "The hidden Continuity Map must track: location geography, character starting and ending positions, screen direction and 180-degree line, prop states, lighting/time of day, wardrobe/physical continuity, emotional progression, and action state changes.",
    "Do not print a CONTINUITY_MAP section. Use the hidden map to write one compact Continuity ledger line and to keep every CUT spatially and emotionally consistent.",
    `For insert shots, close-ups, cutaways, or object details, preserve the hidden scene geography from surrounding shots instead of letting the insert redefine the ${durationLabel} scene.`
  ].join(" ");
}

function skillDirectorShotLogicDirective(durationLabel = "15 seconds", characterCount = 0, approach = "cinematic") {
  if (["montage", "music-video"].includes(normalizeFilmDirectorApproach(approach))) {
    return `Check every CUT for a clear editorial purpose and playable timing within the ${durationLabel} total. Use varied scales and angles while allowing deliberately matched compositions across different vignettes. Maintain the 180-degree line and action continuity inside each continuous vignette, not across intentional location jumps. Respect the explicit shot count; Auto should choose enough clips to communicate the brief without rushed unreadable filler. For Music Video, align candidate accents with the connected audio context and leave visible vocal performances readable for synchronization.`;
  }
  const coverageDirection = characterCount > 1
    ? "For multi-character dialogue or reactions, matching shot sizes are welcome when the cut clearly changes subjects, such as a CU of one character followed by a CU of another. If the same character remains the subject, create a more meaningful scale or angle change."
    : "For a continuous single-character scene, avoid neighboring cuts that are too close in scale, such as ECU to CU or CU to MCU. Favor a meaningful contrast such as ECU to MS or WS, unless a closely matched cut has a clear story purpose.";
  return [
    "Run a Shot Logic Pass before finalizing SHOT_LIST.",
    "Check that each CUT has a clear editorial purpose, a distinct enough shot size or angle from neighboring cuts, and a logical action handoff into the next CUT.",
    coverageDirection,
    "Maintain the 180-degree line, eyelines, screen direction, character side-of-frame, prop state continuity, wardrobe continuity, lighting direction, and emotional progression.",
    "Avoid near-duplicate consecutive setups unless the scene specifically needs a locked-off repeat.",
    `Keep the whole plan playable inside one ${durationLabel} video generation.`
  ].join(" ");
}

function normalizeSkillDirectorAction(action = "build") {
  const normalized = String(action || "").trim().toLowerCase();
  if (normalized === "style") return "style";
  if (normalized === "motion") return "motion";
  if (normalized === "shotlist" || normalized === "shot-list" || normalized === "shot_list") return "shotList";
  if (normalized === "revise" || normalized === "revision" || normalized === "notes") return "revise";
  return "build";
}

function requestedSkillDirectorShotCount(shotCount = "Auto") {
  const count = Number.parseInt(String(shotCount || ""), 10);
  return Number.isInteger(count) && count >= 1 && count <= 25 ? count : null;
}

function largestSkillDirectorCutNumber(text) {
  return [...String(text || "").matchAll(/\bCUT\s+(\d{1,2})\b/gi)]
    .map((match) => Number.parseInt(match[1], 10))
    .filter((count) => Number.isInteger(count))
    .reduce((largest, count) => Math.max(largest, count), 0);
}

function extractSkillDirectorBlock(text, marker) {
  const source = String(text || "");
  const pattern = new RegExp(`${marker}:\\s*([\\s\\S]*?)(?=\\n[A-Z_ ]{3,}:|$)`, "i");
  return source.match(pattern)?.[1]?.trim() || "";
}

function stripSkillDirectorFences(text) {
  return String(text || "")
    .replace(/^```(?:text|markdown)?/i, "")
    .replace(/```$/i, "")
    .trim();
}

function composeSkillDirectorFinalPrompt({ referenceLines = [], sceneOverview = "", styleDirection = "", motionDirection = "", shotList = "", shotListNotes = "", audioMode = "production", approach = "cinematic", referenceVideoMode = "", connectedMusic = false } = {}) {
  const audioPolicy = filmDirectorAudioPolicyPrompt(audioMode, approach, connectedMusic);
  const visualSceneRules = filmDirectorSceneRules(approach);
  const referenceVideoInstruction = referenceVideoMode === "extend"
    ? filmDirectorExtendInstructionForApproach(approach)
    : referenceVideoMode === "camera"
      ? filmDirectorCameraInstruction
      : referenceVideoMode === "reference"
        ? filmDirectorReferenceInstruction
        : "";
  const seenInstructions = new Set(
    skillDirectorInstructionUnits(`${visualSceneRules}\n${audioPolicy}`).map(skillDirectorInstructionKey)
  );
  const continuityNotes = skillDirectorContinuityNotesForFinal(shotListNotes);
  const cameraDirection = skillDirectorCameraDirectionForFinal(motionDirection);
  const cleanStyle = dedupeSkillDirectorInstructions(
    compactFilmDirectorStyleDirection(cleanSkillDirectorMoodBoardReferences(styleDirection)),
    seenInstructions
  );
  const cleanCamera = dedupeSkillDirectorInstructions(cameraDirection, seenInstructions);
  const cleanContinuity = dedupeSkillDirectorInstructions(continuityNotes, seenInstructions);
  const cleanOverview = cleanSkillDirectorMoodBoardReferences(sceneOverview).trim();
  const finalShotCount = largestSkillDirectorCutNumber(shotList);
  const maxCharsPerCut = filmDirectorShotMaxCharsPerCut(finalShotCount || "Auto");
  const cleanShotList = compactSkillDirectorShotList(shotList, maxCharsPerCut);
  let finalPrompt = [
    dedupeSkillDirectorLines(referenceLines).join("\n"),
    visualSceneRules,
    audioPolicy,
    referenceVideoInstruction,
    cleanOverview ? `Scene Overview:\n${cleanOverview}` : "",
    cleanStyle ? `Style Direction:\n${cleanStyle}` : "",
    cleanCamera ? `Camera Direction:\n${cleanCamera}` : "",
    cleanContinuity ? `Scene Continuity:\n${cleanContinuity}` : "",
    cleanShotList ? `Shot List:\n${cleanShotList}` : ""
  ]
    .filter(Boolean)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (finalPrompt.length > skillDirectorFinalPromptMaxChars) {
    finalPrompt = [
      clipSkillDirectorText(dedupeSkillDirectorLines(referenceLines).join("\n"), 1400),
      visualSceneRules,
      audioPolicy,
      referenceVideoInstruction,
      cleanOverview ? `Scene Overview:\n${clipSkillDirectorText(cleanOverview, 1200)}` : "",
      cleanStyle ? `Style Direction:\n${clipSkillDirectorText(cleanStyle, 700)}` : "",
      cleanCamera ? `Camera Direction:\n${clipSkillDirectorText(cleanCamera, 500)}` : "",
      cleanContinuity ? `Scene Continuity:\n${clipSkillDirectorText(cleanContinuity, 500)}` : "",
      cleanShotList ? `Shot List:\n${compactSkillDirectorShotList(cleanShotList, 280)}` : ""
    ].filter(Boolean).join("\n\n");
  }

  return clipSkillDirectorText(finalPrompt, skillDirectorFinalPromptMaxChars);
}

function dedupeSkillDirectorLines(lines = []) {
  const seen = new Set();
  return lines.filter((line) => {
    const key = String(line || "").toLowerCase().replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function skillDirectorInstructionUnits(text = "") {
  return String(text || "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((unit) => unit.trim())
    .filter(Boolean);
}

function skillDirectorInstructionKey(text = "") {
  return String(text || "").toLowerCase().replace(/[^a-z0-9@]+/g, " ").trim();
}

function dedupeSkillDirectorInstructions(text = "", seen = new Set()) {
  return skillDirectorInstructionUnits(text)
    .filter((unit) => {
      const key = skillDirectorInstructionKey(unit);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(" ")
    .trim();
}

function clipSkillDirectorText(text = "", maxChars = 7000) {
  const source = String(text || "").trim();
  if (source.length <= maxChars) return source;
  const clipped = source.slice(0, Math.max(0, maxChars - 1));
  const boundary = Math.max(clipped.lastIndexOf(". "), clipped.lastIndexOf("\n"), clipped.lastIndexOf(" "));
  return `${clipped.slice(0, boundary > maxChars * 0.72 ? boundary + 1 : clipped.length).trim()}`;
}

function compactSkillDirectorShotList(text = "", maxCharsPerCut = 420) {
  const source = cleanSkillDirectorMoodBoardReferences(sanitizeSkillDirectorShotListFormatting(text));
  if (!source) return "";
  return source
    .split(/(?=\bCUT\s+\d{1,2}\s+—)/gi)
    .map((cut) => clipSkillDirectorText(cut.trim(), maxCharsPerCut))
    .filter(Boolean)
    .join("\n\n");
}

function sanitizeSkillDirectorShotListFormatting(text = "") {
  return String(text || "")
    .replace(/\[/g, "")
    .replace(/\]/g, "")
    .replace(/\s+(?=\bCUT\s+\d{1,2}\b)/gi, "\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitSkillDirectorShotListNotes(text = "") {
  const source = sanitizeSkillDirectorShotListFormatting(text).replace(/^SHOT_LIST:\s*/i, "").trim();
  if (!source) return { shotList: "", shotListNotes: "" };

  const cutMatch = source.match(/\bCUT\s+\d{1,2}\b/i);
  if (cutMatch && cutMatch.index > 0) {
    const prefix = source.slice(0, cutMatch.index).trim();
    const body = source.slice(cutMatch.index).trim();
    if (/(continuity\s+(?:rules|map|ledger)|must[-\s]*have\s+shots|must[-\s]*have\s+actions)/i.test(prefix)) {
      return {
        shotList: body,
        shotListNotes: normalizeSkillDirectorShotListNotes(prefix)
      };
    }
  }

  const lines = source.split(/\n+/);
  const noteLines = [];
  const bodyLines = [];
  let collectingBody = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (!collectingBody && /^(continuity\s+(?:rules|map|ledger)|must[-\s]*have\s+shots|must[-\s]*have\s+actions)\s*:/i.test(trimmed)) {
      noteLines.push(trimmed);
      continue;
    }
    collectingBody = true;
    bodyLines.push(trimmed);
  }

  return {
    shotList: bodyLines.join("\n\n").trim() || source,
    shotListNotes: normalizeSkillDirectorShotListNotes(noteLines.join("\n"))
  };
}

function normalizeSkillDirectorShotListNotes(text = "") {
  return String(text || "")
    .replace(/^SHOT_LIST:\s*/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function skillDirectorContinuityNotesForFinal(text = "") {
  const source = cleanSkillDirectorMoodBoardReferences(normalizeSkillDirectorShotListNotes(text));
  if (!source) return "";

  const continuityMatch = source.match(/continuity\s+(?:rules|map|ledger)\s*:\s*([\s\S]*?)(?=\s*must[-\s]*have\s+(?:shots?\s+or\s+actions|shots?|actions)\s*:|$)/i);
  const continuityOnly = continuityMatch
    ? continuityMatch[1]
    : source
        .replace(/must[-\s]*have\s+(?:shots?\s+or\s+actions|shots?|actions)\s*:[\s\S]*$/i, "")
        .replace(/continuity\s+(?:rules|map|ledger)\s*:/i, "");

  return continuityOnly
    .replace(/\[/g, "")
    .replace(/\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function skillDirectorCameraDirectionForFinal(text = "") {
  const source = cleanSkillDirectorMoodBoardReferences(text);
  if (!source) return "";

  return source
    .replace(/^MOTION_DIRECTION:\s*/i, "")
    .replace(/^Camera Direction:\s*/i, "")
    .replace(/\s*\bCUT\s+\d{1,2}\b[\s\S]*$/i, "")
    .replace(/\s*\bShot\s+List\s*:[\s\S]*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanSkillDirectorMoodBoardReferences(text = "") {
  return String(text || "")
    .replace(/@MoodBoard\b/gi, "the established visual style")
    .replace(/\bMoodBoard\b/gi, "the established visual style")
    .replace(/\bMOOD_BOARD\.png\b/gi, "the established visual style")
    .replace(/\bTRANSFER\.png\b/gi, "the established visual style")
    .replace(/\bStyle\s+Board\s*\/\s*Mood\s+Board\b/gi, "the established visual style")
    .replace(/\b(?:the\s+)?(?:connected\s+)?(?:style\s+board|mood\s+board)\b/gi, "the established visual style")
    .replace(/\bvisual style reference-inspired\b/gi, "visually inspired")
    .replace(/\bestablished visual style-inspired\b/gi, "visually inspired")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function skillDirectorStructuredObject(text = "") {
  try {
    const parsed = parseStoryboardPlanJson(stripSkillDirectorFences(text));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function skillDirectorStructuredValue(object, keys = []) {
  for (const key of keys) {
    const value = object?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function skillDirectorStructuredNumber(object, keys = []) {
  for (const key of keys) {
    const value = Number.parseInt(String(object?.[key] ?? ""), 10);
    if (Number.isInteger(value)) return value;
  }
  return 0;
}

function cleanSkillDirectorCutField(value, fallback) {
  return String(value || fallback || "")
    .replace(/[\[\]\n\r]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function skillDirectorShotPlanFromOutput(outputText = "") {
  const parsed = skillDirectorStructuredObject(outputText);
  const rawCuts = Array.isArray(parsed?.cuts) ? parsed.cuts : Array.isArray(parsed?.shotList) ? parsed.shotList : [];
  if (rawCuts.length) {
    const cuts = rawCuts
      .map((cut, index) => {
        if (!cut || typeof cut !== "object") return null;
        const description = cleanSkillDirectorCutField(cut.description || cut.action || cut.prompt, "");
        if (!description) return null;
        return {
          number: index + 1,
          shotFrame: cleanSkillDirectorCutField(cut.shotFrame || cut.shot_frame || cut.frame, "MS"),
          cameraMovement: cleanSkillDirectorCutField(cut.cameraMovement || cut.camera_movement || cut.movement, "Static"),
          shotType: cleanSkillDirectorCutField(cut.shotType || cut.shot_type || cut.type, "Coverage"),
          description
        };
      })
      .filter(Boolean);
    const continuityLedger = cleanSkillDirectorCutField(
      skillDirectorStructuredValue(parsed, ["continuityLedger", "continuity_ledger", "continuity"]),
      ""
    );
    const mustHaveActions = cleanSkillDirectorCutField(
      skillDirectorStructuredValue(parsed, ["mustHaveActions", "must_have_actions", "mustHaveShots", "must_have_shots"]),
      ""
    );
    const declaredShotCount = skillDirectorStructuredNumber(parsed, ["recommendedShotCount", "recommended_shot_count", "shotCount", "shot_count"]);
    return {
      shotList: cuts
        .map((cut) => `CUT ${cut.number} — shot frame: ${cut.shotFrame}; camera movement: ${cut.cameraMovement}; shot type: ${cut.shotType}:\n${cut.description}`)
        .join("\n\n"),
      shotListNotes: [
        continuityLedger ? `Continuity ledger: ${continuityLedger}` : "",
        mustHaveActions ? `Must-have shots or actions: ${mustHaveActions}` : ""
      ].filter(Boolean).join("\n"),
      cuts,
      recommendedShotCount: declaredShotCount || cuts.length
    };
  }

  const rawShotList = cleanSkillDirectorMoodBoardReferences(
    sanitizeSkillDirectorShotListFormatting(extractSkillDirectorBlock(outputText, "SHOT_LIST") || outputText)
  );
  const split = splitSkillDirectorShotListNotes(rawShotList);
  return {
    shotList: split.shotList,
    shotListNotes: split.shotListNotes,
    cuts: [],
    recommendedShotCount: largestSkillDirectorCutNumber(split.shotList)
  };
}

function skillDirectorShotPlanIssues(plan, shotCount, durationSeconds = "15", characterTags = []) {
  const issues = [];
  const requestedCount = requestedSkillDirectorShotCount(shotCount);
  const actualCount = largestSkillDirectorCutNumber(plan.shotList);
  const cutLimit = filmDirectorCutLimit(durationSeconds);
  if (requestedCount && actualCount !== requestedCount) {
    issues.push(`Return exactly ${requestedCount} CUT sections; the draft contains ${actualCount || "none"}.`);
  }
  if (actualCount > cutLimit) {
    issues.push(`Use no more than ${cutLimit} cuts at a one-second minimum for a ${normalizeSkillDirectorDurationSeconds(durationSeconds)}-second scene.`);
  }
  if (!requestedCount && (actualCount < 1 || actualCount > cutLimit)) {
    issues.push(`Auto shot planning must choose between 1 and ${cutLimit} cuts for this scene; the draft contains ${actualCount || "none"}.`);
  }
  if (!requestedCount && plan.recommendedShotCount !== actualCount) {
    issues.push(`recommendedShotCount must match the number of returned CUT sections (${actualCount || "none"}).`);
  }
  if (!/continuity\s+(?:ledger|rules|map)\s*:/i.test(plan.shotListNotes || "")) {
    issues.push("Include one compact Continuity ledger value.");
  }
  if (!/must[-\s]*have\s+(?:shots?\s+or\s+actions|shots?|actions)\s*:/i.test(plan.shotListNotes || "")) {
    issues.push("Include one compact Must-have shots or actions value.");
  }
  const detailCount = requestedCount || actualCount;
  const minimumDescriptionWords = filmDirectorShotMinimumWords(detailCount, durationSeconds);
  if (minimumDescriptionWords && Array.isArray(plan.cuts)) {
    const thinCut = plan.cuts.find((cut) => {
      const wordCount = String(cut?.description || "").trim().split(/\s+/).filter(Boolean).length;
      return wordCount < minimumDescriptionWords;
    });
    if (thinCut) {
      issues.push(
        `CUT ${thinCut.number || 1} is too thin for a ${detailCount}-shot scene. Give it at least ${minimumDescriptionWords} words of playable blocking, performance, camera progression, and ending state.`
      );
    }
  }
  const setupMatches = [...String(plan.shotList || "").matchAll(/CUT\s+(\d+)\s+—\s+shot frame:\s*([^;\n]+);\s*camera movement:\s*([^;\n]+);\s*shot type:\s*([^:\n]+):/gi)];
  for (let index = 1; index < setupMatches.length; index += 1) {
    const previous = setupMatches[index - 1];
    const current = setupMatches[index];
    const previousDescription = String(plan.shotList || "").slice(previous.index + previous[0].length, current.index).trim();
    const nextMatch = setupMatches[index + 1];
    const currentDescription = String(plan.shotList || "").slice(current.index + current[0].length, nextMatch?.index ?? String(plan.shotList || "").length).trim();
    const coverageIssue = filmDirectorAdjacentCoverageIssue(
      { shotFrame: previous[2], description: previousDescription },
      { shotFrame: current[2], description: currentDescription },
      characterTags
    );
    if (coverageIssue) {
      issues.push(`CUT ${previous[1]} and CUT ${current[1]} are too close in framing; ${coverageIssue}.`);
      break;
    }
  }
  return issues;
}

async function repairSkillDirectorShotPlan({ outputText, shotCount, durationSeconds, prompt, model, issues, activeReferenceTags = null }) {
  const repairShotCount = requestedSkillDirectorShotCount(shotCount) || largestSkillDirectorCutNumber(outputText) || "Auto";
  const repairPrompt = [
    `Repair this ${skillDirectorDurationLabel(durationSeconds)} Director shot plan.`,
    "Return strict JSON only with this exact shape:",
    `{"recommendedShotCount":3,"continuityLedger":"one compact line","mustHaveActions":"one compact line","cuts":[{"number":1,"shotFrame":"WS","cameraMovement":"Static","shotType":"Over-the-Shoulder","description":"${filmDirectorShotDescriptionExample(repairShotCount, durationSeconds)}"}]}`,
    skillDirectorShotCountDirective(shotCount, durationSeconds),
    filmDirectorShotDetailDirective(repairShotCount, durationSeconds),
    "Fix these validation failures:",
    issues.map((issue) => `- ${issue}`).join("\n"),
    Array.isArray(activeReferenceTags)
      ? activeReferenceTags.length
        ? `Only these reference tags remain active: ${activeReferenceTags.join(", ")}. Remove every other @tag and its asset-specific direction from the repaired plan.`
        : "No connected reference assets remain active. Remove every @tag and its asset-specific direction from the repaired plan."
      : "",
    "Preserve the story, connected @tags, major actions, spatial geography, screen direction, prop states, lighting, wardrobe, and emotional progression.",
    "Give neighboring shots distinct editorial purposes. Do not use markdown or add keys outside the schema.",
    "Original planning context:",
    prompt,
    "Draft to repair:",
    outputText
  ].filter(Boolean).join("\n\n");
  const result = await runTextLlm({
    prompt: repairPrompt,
    systemPrompt: skillDirectorSystemPrompt(),
    falModel: model || skillDirectorFalModel,
    openAiModel: skillDirectorOpenAiModel,
    responseMimeType: "application/json",
    reasoningEffort: "high",
    route: "film-director-shot-repair"
  });
  return {
    text: stripSkillDirectorFences(result.text) || outputText,
    usage: result.usage
  };
}

async function validateAndRepairSkillDirectorShotPlan({
  outputText,
  shotCount,
  durationSeconds,
  prompt,
  model,
  characterTags = [],
  activeReferenceTags = null
}) {
  let nextText = outputText;
  const usages = [];
  for (let attempt = 0; attempt <= 1; attempt += 1) {
    const plan = skillDirectorShotPlanFromOutput(nextText);
    // Editorial preferences stay soft; structural/content failures cannot silently pass after repair.
    const issues = skillDirectorShotPlanIssues(plan, shotCount, durationSeconds, characterTags)
      .filter((issue) => !issue.includes("too close in framing"));
    if (Array.isArray(activeReferenceTags)) {
      const allowed = new Set(activeReferenceTags.map((tag) => String(tag).replace(/^@+/, "").toLowerCase()));
      const unknown = [...new Set([...`${plan.shotList}\n${plan.shotListNotes}`.matchAll(/@([A-Za-z0-9][A-Za-z0-9_-]*)/g)]
        .map((match) => match[1]).filter((tag) => !allowed.has(tag.toLowerCase())))];
      if (unknown.length) issues.push(`Remove inactive or unknown reference tags: ${unknown.map((tag) => `@${tag}`).join(", ")}.`);
    }
    if (!issues.length) return { text: nextText, plan, usages };
    if (attempt === 1) throw new Error(`Director could not validate the shot plan after one repair. ${issues.join(" ")} Existing work has been preserved.`);
    const repaired = await repairSkillDirectorShotPlan({
      outputText: nextText,
      shotCount,
      durationSeconds,
      prompt,
      model,
      issues,
      activeReferenceTags
    });
    nextText = repaired.text || nextText;
    if (repaired.usage) usages.push(repaired.usage);
  }

}

function buildSkillDirectorPrompt({
  action = "build",
  sceneName,
  sceneOverview,
  motionBrief,
  styleDirection,
  motionDirection,
  shotList,
  shotListNotes,
  characterInputs = [],
  locationInputs = [],
  elementInputs = [],
  styleInputs = [],
  shotCount = "3",
  durationSeconds = "15",
  approach = "cinematic",
  referenceVideoMode = "",
  referenceVideoAnalysis = "",
  musicContext = "",
  imageDescriptions = []
}) {
  const durationLabel = skillDirectorDurationLabel(durationSeconds);
  const sceneTreatment = filmDirectorSceneTreatment(approach);
  const referenceLines = skillDirectorSceneReferenceLines({ characterInputs, locationInputs, elementInputs });
  const promptImageDescriptions = imageDescriptions.map(cleanSkillDirectorMoodBoardReferences).filter(Boolean);
  const referenceVideoAnalysisLabel = referenceVideoMode === "extend"
    ? "Authoritative reference-video continuity analysis"
    : referenceVideoMode === "camera"
      ? "Authoritative camera and edit blueprint"
      : referenceVideoMode === "reference"
        ? "Authoritative performance, composition, edit, and sound blueprint"
        : "";
  const commonContext = [
    filmDirectorApproachDirective(approach),
    musicContext ? `Connected music timing context:\n${musicContext}\n${filmDirectorAudioPolicyPrompt("full", approach, true)}` : "",
    sceneName ? `Scene name:\n${sceneName}` : "",
    referenceLines.length ? `Tagged scene assets:\n${referenceLines.join("\n")}` : "",
    referenceLines.length
      ? "Use the @tags naturally inside the planning blocks whenever the asset appears in the scene. Do not rename or drop these tags."
      : "",
    sceneOverview ? `Scene Overview:\n${sceneOverview}` : "",
    referenceVideoAnalysisLabel && referenceVideoAnalysis && !(["camera", "reference"].includes(referenceVideoMode) && action === "style")
      ? `${referenceVideoAnalysisLabel}:\n${referenceVideoAnalysis}`
      : "",
    promptImageDescriptions.length ? `Connected visual analysis:\n${promptImageDescriptions.join("\n\n")}` : ""
  ].filter(Boolean);

  if (action === "style") {
    return [
      "Generate the Director Style Direction.",
      'Return strict JSON only: {"styleDirection":"one concise literal visual brief"}',
      filmDirectorStyleDirectionDirective(approach),
      referenceVideoMode === "extend"
        ? normalizeFilmDirectorApproach(approach) === "cinematic"
          ? "Derive the visual style from the attached reference video. Preserve its image texture, lighting, color behavior, atmosphere, production design, character appearance, and performance tone. The user's other style inputs are supplemental only."
          : "Preserve the reference video's ending state, asset identities, geography and performance continuity, but adapt its capture medium and rendering finish to the selected approach. The selected approach overrides conflicting source-video visual treatment."
        : "",
      "If a visual style reference is connected, use it only to infer abstract visual qualities.",
      "Do not mention or name the style reference. Do not describe, name, or reuse any objects, elements, locations, subjects, people, props, compositions, or story content found inside that reference.",
      styleDirection ? `Existing editable Style Direction. Preserve useful user edits and revise only where the current scene context requires:\n${styleDirection}` : "",
      ...commonContext,
      "Do not use markdown or add keys outside the schema."
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  if (action === "motion") {
    return [
      `Generate the Camera Direction for one ${sceneTreatment} ${durationLabel} video scene.`,
      'Return strict JSON only: {"cameraDirection":"one production-ready paragraph"}',
      "Translate the user's camera intent into clear coverage, framing, lens feel, blocking, and movement instructions.",
      referenceVideoMode === "extend"
        ? "Begin from the reference video's exact ending camera position, movement, lens behavior, screen direction, blocking, and subject momentum. Describe a seamless handoff before introducing any new camera move."
        : referenceVideoMode === "camera"
          ? "Translate the attached camera blueprint literally into this scene. Preserve its shot order, cut timing, framing progression, camera positions, movement paths, movement speed, and transitions. Use the Scene Overview and connected assets for all subjects, action, location, lighting, and style."
          : referenceVideoMode === "reference"
            ? "Translate the attached reference blueprint literally into this scene. Preserve its shot order, cut timing, framing, camera choreography, blocking, body movement, gestures, expressions, eyelines, interactions, and performance cadence. Replace all source identities and visual details with the Scene Overview and connected assets."
        : "",
      "Do not create the shot list yet.",
      ...commonContext,
      styleDirection ? `Locked Style Direction:\n${styleDirection}` : "",
      motionDirection || motionBrief ? `User Camera Direction:\n${motionDirection || motionBrief}` : "",
      "Do not use markdown or add keys outside the schema."
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  if (action === "shotList") {
    return [
      `Create the Shot List for one ${sceneTreatment} ${durationLabel} AI video scene.`,
      "The current Scene Overview is the sole story authority for this pass and fully replaces every earlier version. Do not carry forward any prior event, action, prop, dialogue, evidence detail, or story beat that is absent from the current Scene Overview and connected asset descriptions. Do not turn an abstract beat into a newly invented concrete prop.",
      referenceVideoMode === "extend"
        ? "This is a continuation, not a remake. CUT 1 must begin at the exact final state of the attached reference video, carry forward ongoing motion and performance naturally, and introduce only the requested additional action. Do not spend any cut recreating or summarizing earlier footage."
        : referenceVideoMode === "camera"
          ? "Use exactly the shot count, shot order, cut timing, framing progression, and camera choreography in the attached camera blueprint. Map the user's Scene Overview across those shots without borrowing any subject, action, location, lighting, color, or style from the reference video."
          : referenceVideoMode === "reference"
            ? "Use exactly the shot count, shot order, cut timing, performance progression, blocking, gestures, expressions, interactions, dialogue timing, composition, and camera choreography in the attached reference blueprint. Re-stage those beats with only the user's connected characters, props, location, and visual style."
        : "",
      "Return strict JSON only with this exact shape:",
      `{"recommendedShotCount":3,"continuityLedger":"one compact line","mustHaveActions":"one compact line","cuts":[{"number":1,"shotFrame":"WS","cameraMovement":"Static","shotType":"Over-the-Shoulder","description":"${filmDirectorShotDescriptionExample(shotCount, durationSeconds)}"}]}`,
      skillDirectorContinuityMapDirective(durationLabel, approach),
      skillDirectorShotLogicDirective(durationLabel, characterInputs.length, approach),
      filmDirectorShotDetailDirective(shotCount, durationSeconds),
      "Preserve every connected @tag exactly when that asset appears.",
      skillDirectorShotCountDirective(shotCount, durationSeconds),
      ...commonContext,
      styleDirection ? `Locked Style Direction:\n${styleDirection}` : "",
      motionDirection ? `Locked Camera Direction:\n${motionDirection}` : "",
      shotList ? `Existing editable Shot List. Improve only if needed and preserve useful user edits:\n${shotList}` : "",
      "Do not invent major characters, props, locations, or story turns. Do not use markdown or add keys outside the schema."
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  return [
    `NewtNode Director task: create ${sceneTreatment} video planning blocks for a ${durationLabel} AI video generation prompt.`,
    filmDirectorApproachDirective(approach),
    musicContext ? `Connected music timing context:\n${musicContext}` : "",
    referenceVideoMode === "extend"
      ? filmDirectorExtendInstructionForApproach(approach)
      : referenceVideoMode === "camera"
        ? filmDirectorCameraInstruction
        : referenceVideoMode === "reference"
          ? filmDirectorReferenceInstruction
          : "",
    "Return exactly these section markers, in this order, with no markdown fences and no extra commentary:",
    "STYLE_DIRECTION:",
    "MOTION_DIRECTION:",
    "SHOT_LIST:",
    "",
    `STYLE_DIRECTION: ${filmDirectorStyleDirectionDirective(approach)} If a visual style reference is connected, use it only to infer abstract visual qualities, not literal scene content.`,
    "MOTION_DIRECTION is the Camera Direction block and should translate the user's camera brief into clear coverage, framing, lens feel, blocking, and movement instructions.",
    "SHOT_LIST must include Continuity ledger, Must-have shots or actions, and then the exact requested number of CUT sections.",
    "Keep Continuity ledger and Must-have shots to one compact line each.",
    "Keep a great focus on overall pacing and continuity across all shots with professional blocking and continuity rules.",
    skillDirectorContinuityMapDirective(durationLabel, approach),
    skillDirectorShotLogicDirective(durationLabel, characterInputs.length, approach),
    filmDirectorShotDetailDirective(shotCount, durationSeconds),
    "Each CUT must follow this format exactly:",
    "CUT 1 — shot frame: WS; camera movement: Static; shot type: Over-the-Shoulder:",
    "the generated shot description",
    "Do not use square brackets anywhere in SHOT_LIST.",
    "",
    skillDirectorShotCountDirective(shotCount, durationSeconds),
    sceneName ? `Scene name:\n${sceneName}` : "",
    referenceLines.length ? `Tagged scene assets:\n${referenceLines.join("\n")}` : "",
    referenceLines.length
      ? "Use the @tags naturally inside the planning blocks whenever the asset appears in the scene. Do not rename or drop these tags."
      : "",
    styleDirection ? `Existing editable Style Direction. Improve only if needed:\n${styleDirection}` : "",
    motionBrief ? `User Camera Direction Brief:\n${motionBrief}` : "",
    motionDirection ? `Existing editable Camera Direction. Improve only if needed:\n${motionDirection}` : "",
    sceneOverview ? `Scene Overview:\n${sceneOverview}` : "",
    shotList ? `Existing editable Shot List. Improve only if needed and preserve useful user edits:\n${shotList}` : "",
    promptImageDescriptions.length ? `Connected visual analysis:\n${promptImageDescriptions.join("\n\n")}` : "",
    `Do not invent major characters, props, locations, or story turns not implied by the scene overview or connected references. Prioritize continuity, blocking, eyeline, screen direction, motivated lighting, and usable ${durationLabel} pacing.`
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function runFilmDirector(input) {
  return creativeUsageContext.run([], async () => {
    try { return await runFilmDirectorDraft(input); }
    catch (error) {
      const results = creativeUsageContext.getStore();
      if (results.length) {
        const last = results.at(-1);
        const usages = results.flatMap((result) => [result.usage, ...(result.usages || [])].filter(Boolean));
        error.llmResult = { ...last, usage: null, usages, text: "" };
        error.cost = estimateTextProcessingCost({ provider: last.provider, helperUsages: usages, hasMainRequest: false });
      }
      throw error;
    }
  });
}

async function runFilmDirectorDraft({
  action = "build",
  sceneName,
  sceneOverview,
  motionBrief,
  styleDirection,
  motionDirection,
  shotList,
  shotListNotes = "",
  revisionNotes = "",
  currentFinalPrompt = "",
  characterInputs = [],
  locationInputs = [],
  elementInputs = [],
  styleInputs = [],
  videoInputs = [],
  audioInputs = [],
  referenceVideoMode = "",
  referenceVideoAnalysis = "",
  referenceVideoAnalysisSource = "",
  referenceVideoBlueprint = {},
  shotCount = "3",
  durationSeconds = "15",
  videoModel = "",
  resolution = "720p",
  aspectRatio = "16:9",
  audioMode = "production",
  approach = "cinematic"
}) {
  const model = skillDirectorFalModel;
  audioInputs = filmDirectorSupportsMusic(approach) ? audioInputs : [];
  const musicError = filmDirectorMusicVideoError({ approach, audioInputs, videoModel });
  if (musicError) throw new Error(musicError);
  const usesMusic = filmDirectorUsesMusic(approach, audioInputs);
  if (usesMusic) audioMode = "full";
  const anonymizedStyleInputs = styleInputs.map((item, index) => ({
    ...item,
    label: `Visual style reference ${index + 1}`,
    tag: `StyleReference${index + 1}`,
    description: ""
  }));
  const visualInputs = action === "style"
    ? [...characterInputs, ...locationInputs, ...elementInputs, ...anonymizedStyleInputs]
    : [...characterInputs, ...locationInputs, ...elementInputs];
  const referenceLines = skillDirectorSceneReferenceLines({ characterInputs, locationInputs, elementInputs });
  const referenceVideoUrl = ["extend", "camera", "reference"].includes(referenceVideoMode) ? String(videoInputs.at(-1)?.url || "") : "";
  const analysisMaxDuration = isHappyWanModel(videoModel) ? 45 : 30;
  const referenceVideoSource = filmDirectorReferenceVideoCacheKey(referenceVideoMode, referenceVideoUrl, analysisMaxDuration);
  const legacyExtendCacheMatches = referenceVideoMode === "extend" && referenceVideoAnalysisSource === referenceVideoUrl;
  const referenceVideoCacheMatches = referenceVideoAnalysisSource === referenceVideoSource || legacyExtendCacheMatches;
  let resolvedReferenceVideoAnalysis = referenceVideoCacheMatches
    ? referenceVideoAnalysis
    : "";
  let resolvedReferenceVideoBlueprint = referenceVideoCacheMatches
    ? normalizeFilmDirectorReferenceVideoBlueprint(referenceVideoBlueprint)
    : normalizeFilmDirectorReferenceVideoBlueprint();
  let referenceVideoContext = { usages: [] };
  const timedBlueprintMode = ["camera", "reference"].includes(referenceVideoMode);
  const timedBlueprintMissing = timedBlueprintMode && resolvedReferenceVideoBlueprint.mode !== referenceVideoMode;
  if (["extend", "camera", "reference"].includes(referenceVideoMode) && referenceVideoUrl && action !== "build" && (!resolvedReferenceVideoAnalysis || timedBlueprintMissing)) {
    referenceVideoContext = await describeFilmDirectorReferenceVideo(videoInputs.at(-1), referenceVideoMode, videoModel);
    resolvedReferenceVideoAnalysis = referenceVideoContext.description;
    resolvedReferenceVideoBlueprint = normalizeFilmDirectorReferenceVideoBlueprint(referenceVideoContext.blueprint);
  }
  const effectiveDurationSeconds = timedBlueprintMode && resolvedReferenceVideoBlueprint.durationSeconds
    ? resolvedReferenceVideoBlueprint.durationSeconds
    : durationSeconds;
  const effectiveShotCount = timedBlueprintMode && resolvedReferenceVideoBlueprint.shotCount > 0
    ? String(resolvedReferenceVideoBlueprint.shotCount)
    : shotCount;
  const musicContext = usesMusic && audioInputs.length && action !== "build"
    ? await analyzeDirectorMusic(audioInputs.at(-1), action === "revise" ? analysisMaxDuration : effectiveDurationSeconds)
    : "";

  if (action === "build") {
    const finalPrompt = composeSkillDirectorFinalPrompt({
      referenceLines,
      sceneOverview,
      styleDirection,
      motionDirection,
      shotList,
      shotListNotes,
      audioMode,
      approach,
      referenceVideoMode,
      connectedMusic: usesMusic
    });
    if (!finalPrompt) {
      throw new Error("Lock generated Director sections before building the scene.");
    }
    return {
      action,
      text: finalPrompt,
      model: "NewtNode Director",
      provider: "local",
      endpoint: "local/skill-director-build",
      submittedPrompt: finalPrompt,
      usage: null,
      helperUsages: [],
      shotCount: effectiveShotCount,
      durationSeconds: effectiveDurationSeconds,
      videoModel,
      resolution,
      aspectRatio,
      audioMode,
      approach,
      referenceVideoMode,
      referenceVideoAnalysis: resolvedReferenceVideoAnalysis,
      referenceVideoAnalysisSource: referenceVideoSource,
      referenceVideoBlueprint: resolvedReferenceVideoBlueprint,
      actualShotCount: largestSkillDirectorCutNumber(shotList || finalPrompt),
      resolvedShotCount: largestSkillDirectorCutNumber(shotList || finalPrompt) || requestedSkillDirectorShotCount(effectiveShotCount) || 0,
      referenceSetup: skillDirectorReferenceSetupFromLines(referenceLines),
      styleDirection,
      motionDirection,
      shotList,
      shotListNotes
    };
  }

  if (action === "revise") {
    const currentCutCount = largestSkillDirectorCutNumber(shotList || currentFinalPrompt);
    const referenceStructureRevisionRequested = timedBlueprintMode
      && /\b(?:camera|framing|lens|shot\s*count|cuts?|timing|duration|pacing|movement|blocking|gesture|expression|performance|dialogue|audio|sound|angle|transition)\b/i.test(revisionNotes);
    const baseRevisionPrompt = buildFilmDirectorRevisionPrompt({
      revisionNotes,
      durationLabel: skillDirectorDurationLabel(effectiveDurationSeconds),
      durationSeconds: effectiveDurationSeconds,
      videoModel,
      resolution,
      aspectRatio,
      audioMode,
      approach,
      currentCutCount,
      sceneName,
      referenceSetup: skillDirectorReferenceSetupFromLines(referenceLines),
      styleDirection,
      cameraDirection: motionDirection,
      sceneOverview,
      shotListNotes,
      shotList,
      finalPrompt: currentFinalPrompt,
      shotLogic: [
        skillDirectorContinuityMapDirective(skillDirectorDurationLabel(effectiveDurationSeconds), approach),
        skillDirectorShotLogicDirective(skillDirectorDurationLabel(effectiveDurationSeconds), characterInputs.length, approach)
      ].join(" ")
    });
    const revisionPrompt = [
      musicContext ? `Connected music is available (apply only for Music Video or Montage):\n${musicContext}\n${filmDirectorAudioPolicyPrompt("full", approach, true)}` : "No active music file is connected. Do not switch to Music Video; a connected audio file is required. Montage may remain without music.",
      referenceVideoMode === "extend"
        ? filmDirectorExtendInstructionForApproach(approach)
        : referenceVideoMode === "camera"
          ? filmDirectorCameraInstruction
          : referenceVideoMode === "reference"
            ? filmDirectorReferenceInstruction
            : "",
      ["extend", "camera", "reference"].includes(referenceVideoMode) && resolvedReferenceVideoAnalysis
        ? `${referenceVideoMode === "camera" ? "Authoritative camera and edit blueprint" : referenceVideoMode === "reference" ? "Authoritative performance, composition, edit, and sound blueprint" : "Authoritative reference-video continuity analysis"}:\n${resolvedReferenceVideoAnalysis}`
        : "",
      timedBlueprintMode && !referenceStructureRevisionRequested
        ? `The revision does not request a ${referenceVideoMode === "reference" ? "performance, camera, sound, or timing" : "camera or timing"} change. Preserve the reference blueprint's duration, shot count, cut positions, shot order, framing, movement${referenceVideoMode === "reference" ? ", blocking, performance, and dialogue timing" : ""} exactly.`
        : "",
      baseRevisionPrompt
    ].filter(Boolean).join("\n\n");
    if (!revisionPrompt) {
      throw new Error("Add revision notes before updating the Director output.");
    }

    const llmResult = await runTextLlm({
      prompt: revisionPrompt,
      systemPrompt: skillDirectorSystemPrompt(),
      falModel: model,
      openAiModel: skillDirectorOpenAiModel,
      responseMimeType: "application/json",
      reasoningEffort: "high",
      route: "film-director-revision"
    });
    const outputText = stripSkillDirectorFences(llmResult.text);
    if (!outputText) throw new Error("Director returned no revision.");

    const structuredOutput = skillDirectorStructuredObject(outputText);
    const revisedSceneName = skillDirectorStructuredValue(
      structuredOutput,
      ["sceneName", "scene_name", "title"]
    ) || sceneName;
    const requestedRevisedDuration = String(
      skillDirectorStructuredNumber(structuredOutput, ["durationSeconds", "duration_seconds", "duration"])
    );
    const requestedDurationSeconds = normalizeFilmDirectorDuration(requestedRevisedDuration, effectiveDurationSeconds);
    const revisedDurationSeconds = timedBlueprintMode && !referenceStructureRevisionRequested
      ? effectiveDurationSeconds
      : requestedDurationSeconds;
    const revisedVideoModel = normalizeFilmDirectorVideoModel(
      skillDirectorStructuredValue(structuredOutput, ["videoModel", "video_model", "model"]),
      videoModel
    );
    const revisedResolution = normalizeFilmDirectorResolution(
      skillDirectorStructuredValue(structuredOutput, ["resolution", "videoResolution", "video_resolution"]),
      resolution
    );
    validateFilmDirectorModelSettings({ videoModel: revisedVideoModel, durationSeconds: revisedDurationSeconds, resolution: revisedResolution });
    const revisedAspectRatio = normalizeFilmDirectorAspectRatio(
      skillDirectorStructuredValue(structuredOutput, ["aspectRatio", "aspect_ratio", "ratio"]),
      aspectRatio
    );
    let revisedAudioMode = normalizeFilmDirectorAudioMode(
      skillDirectorStructuredValue(structuredOutput, ["audioMode", "audio_mode", "audio"]),
      audioMode
    );
    const revisedApproach = normalizeFilmDirectorApproach(structuredOutput?.approach, normalizeFilmDirectorApproach(approach));
    const revisedMusicError = filmDirectorMusicVideoError({ approach: revisedApproach, audioInputs, videoModel: revisedVideoModel });
    if (revisedMusicError) throw new Error(revisedMusicError);
    const revisedUsesMusic = filmDirectorUsesMusic(revisedApproach, audioInputs);
    if (revisedUsesMusic) revisedAudioMode = "full";
    const revisedStyleDirection = compactFilmDirectorStyleDirection(cleanSkillDirectorMoodBoardReferences(
      skillDirectorStructuredValue(structuredOutput, ["styleDirection", "style_direction", "style"]) || styleDirection
    ));
    const revisedMotionDirection = cleanSkillDirectorMoodBoardReferences(
      skillDirectorStructuredValue(structuredOutput, ["cameraDirection", "camera_direction", "motionDirection", "motion_direction"]) || motionDirection
    );
    const revisedSceneOverview = cleanSkillDirectorMoodBoardReferences(
      skillDirectorStructuredValue(structuredOutput, ["sceneOverview", "scene_overview", "overview"]) || sceneOverview
    );
    const availableReferenceInputs = [...characterInputs, ...locationInputs, ...elementInputs];
    const revisedReferenceTags = filmDirectorRevisionActiveReferenceTags(
      structuredOutput || {},
      availableReferenceInputs.map((item) => item.tag).filter(Boolean),
      [
        revisedStyleDirection,
        revisedMotionDirection,
        revisedSceneOverview,
        JSON.stringify(structuredOutput?.cuts || []),
        skillDirectorStructuredValue(structuredOutput, ["continuityLedger", "continuity_ledger", "continuity"]),
        skillDirectorStructuredValue(structuredOutput, ["mustHaveActions", "must_have_actions", "mustHaveShots", "must_have_shots"])
      ].filter(Boolean).join("\n")
    );
    const revisedReferenceTagKeys = new Set(
      revisedReferenceTags.map((tag) => String(tag).replace(/^@+/, "").toLowerCase())
    );
    const referenceRemainsActive = (item) => revisedReferenceTagKeys.has(
      String(item?.tag || "").replace(/^@+/, "").toLowerCase()
    );
    const revisedCharacterInputs = characterInputs.filter(referenceRemainsActive);
    const revisedLocationInputs = locationInputs.filter(referenceRemainsActive);
    const revisedElementInputs = elementInputs.filter(referenceRemainsActive);
    const revisedReferenceLines = skillDirectorSceneReferenceLines({
      characterInputs: revisedCharacterInputs,
      locationInputs: revisedLocationInputs,
      elementInputs: revisedElementInputs
    });
    const validatedOutput = await validateAndRepairSkillDirectorShotPlan({
      outputText,
      shotCount: timedBlueprintMode && !referenceStructureRevisionRequested ? effectiveShotCount : "Auto",
      durationSeconds: revisedDurationSeconds,
      prompt: revisionPrompt,
      model,
      characterTags: revisedCharacterInputs.map((item) => item.tag).filter(Boolean),
      activeReferenceTags: revisedReferenceTags
    });
    const revisedPlan = validatedOutput.plan || skillDirectorShotPlanFromOutput(outputText);
    const revisedShotList = revisedPlan.shotList || shotList;
    const revisedShotListNotes = revisedPlan.shotListNotes || shotListNotes;
    const finalPrompt = composeSkillDirectorFinalPrompt({
      referenceLines: revisedReferenceLines,
      sceneOverview: revisedSceneOverview,
      styleDirection: revisedStyleDirection,
      motionDirection: revisedMotionDirection,
      shotList: revisedShotList,
      shotListNotes: revisedShotListNotes,
      audioMode: revisedAudioMode,
      approach: revisedApproach,
      referenceVideoMode,
      connectedMusic: revisedUsesMusic
    });
    const actualShotCount = largestSkillDirectorCutNumber(revisedShotList);

    return {
      action,
      text: finalPrompt,
      model: llmResult.model,
      provider: llmResult.provider,
      endpoint: llmResult.endpoint,
      submittedPrompt: revisionPrompt,
      usage: llmResult.usage,
      helperUsages: [...referenceVideoContext.usages, ...(validatedOutput.usages || [])],
      shotCount: actualShotCount ? String(actualShotCount) : effectiveShotCount,
      durationSeconds: revisedDurationSeconds,
      videoModel: revisedVideoModel,
      resolution: revisedResolution,
      aspectRatio: revisedAspectRatio,
      audioMode: revisedAudioMode,
      approach: revisedApproach,
      referenceVideoMode,
      referenceVideoAnalysis: resolvedReferenceVideoAnalysis,
      referenceVideoAnalysisSource: referenceVideoSource,
      referenceVideoBlueprint: resolvedReferenceVideoBlueprint,
      actualShotCount,
      resolvedShotCount: actualShotCount,
      sceneName: revisedSceneName,
      referenceSetup: skillDirectorReferenceSetupFromLines(revisedReferenceLines),
      referenceTags: revisedReferenceTags,
      styleDirection: revisedStyleDirection,
      motionDirection: revisedMotionDirection,
      sceneOverview: revisedSceneOverview,
      shotList: revisedShotList,
      shotListNotes: revisedShotListNotes,
      revisionSummary: skillDirectorStructuredValue(structuredOutput, ["changeSummary", "change_summary", "summary"]) || "Applied the requested Director revisions."
    };
  }

  const imageContext = await describeFilmDirectorImageInputs(visualInputs);
  const prompt = buildSkillDirectorPrompt({
    action,
    sceneName,
    sceneOverview,
    motionBrief,
    styleDirection,
    motionDirection,
    shotList,
    shotListNotes,
    characterInputs,
    locationInputs,
    elementInputs,
    styleInputs: anonymizedStyleInputs,
    musicContext,
    shotCount: effectiveShotCount,
    durationSeconds: effectiveDurationSeconds,
    videoModel,
    resolution,
    aspectRatio,
    audioMode,
    approach,
    referenceVideoMode,
    referenceVideoAnalysis: resolvedReferenceVideoAnalysis,
    imageDescriptions: imageContext.descriptions
  });
  const llmResult = await runTextLlm({
    prompt,
    systemPrompt: skillDirectorSystemPrompt(),
    falModel: model,
    openAiModel: skillDirectorOpenAiModel,
    responseMimeType: action === "style" || action === "motion" || action === "shotList" ? "application/json" : "text/plain",
    reasoningEffort: "high",
    route: `film-director-${String(action || "build").toLowerCase()}`
  });
  const initialOutputText = stripSkillDirectorFences(llmResult.text);
  let outputText = initialOutputText;
  const helperUsages = [];
  let validatedShotPlan = null;
  if (action === "shotList") {
    const validatedOutput = await validateAndRepairSkillDirectorShotPlan({
      outputText,
      shotCount: effectiveShotCount,
      durationSeconds: effectiveDurationSeconds,
      prompt,
      model,
      characterTags: characterInputs.map((item) => item.tag).filter(Boolean),
      activeReferenceTags: [...characterInputs, ...locationInputs, ...elementInputs].map((item) => item.tag).filter(Boolean)
    });
    outputText = validatedOutput.text;
    validatedShotPlan = validatedOutput.plan;
    helperUsages.push(...validatedOutput.usages);
  }

  if (!outputText) {
    throw new Error("Director returned no text.");
  }

  const structuredOutput = skillDirectorStructuredObject(outputText);
  const generatedStyleDirection = compactFilmDirectorStyleDirection(cleanSkillDirectorMoodBoardReferences(
    action === "style"
      ? skillDirectorStructuredValue(structuredOutput, ["styleDirection", "style_direction", "style"]) || extractSkillDirectorBlock(outputText, "STYLE_DIRECTION") || outputText || styleDirection || ""
      : styleDirection || ""
  ));
  const generatedMotionDirection = cleanSkillDirectorMoodBoardReferences(
    action === "motion"
      ? skillDirectorStructuredValue(structuredOutput, ["cameraDirection", "camera_direction", "motionDirection", "motion_direction"]) || extractSkillDirectorBlock(outputText, "MOTION_DIRECTION") || outputText || motionDirection || ""
      : motionDirection || ""
  );
  const parsedShotPlan = action === "shotList"
    ? validatedShotPlan || skillDirectorShotPlanFromOutput(outputText)
    : {
        shotList: cleanSkillDirectorMoodBoardReferences(sanitizeSkillDirectorShotListFormatting(shotList || "")),
        shotListNotes: shotListNotes || ""
      };
  const splitShotList = {
    shotList: parsedShotPlan.shotList || "",
    shotListNotes: parsedShotPlan.shotListNotes || shotListNotes || ""
  };
  const generatedShotList = splitShotList.shotList;
  const generatedShotListNotes = splitShotList.shotListNotes || shotListNotes || "";
  const actualShotCount = largestSkillDirectorCutNumber(generatedShotList);
  const resolvedShotCount = timedBlueprintMode
    ? requestedSkillDirectorShotCount(effectiveShotCount) || actualShotCount
    : action === "shotList"
      ? parsedShotPlan.recommendedShotCount || actualShotCount
      : requestedSkillDirectorShotCount(effectiveShotCount) || actualShotCount;

  return {
    action,
    text:
      action === "style"
        ? generatedStyleDirection
        : action === "motion"
          ? generatedMotionDirection
          : action === "shotList"
            ? generatedShotList
            : "",
    model: llmResult.model,
    provider: llmResult.provider,
    endpoint: llmResult.endpoint,
    submittedPrompt: prompt,
    usage: llmResult.usage,
    helperUsages: [...imageContext.usages, ...referenceVideoContext.usages, ...helperUsages].filter(Boolean),
    shotCount: effectiveShotCount,
    durationSeconds: effectiveDurationSeconds,
    resolution,
    aspectRatio,
    audioMode,
    approach,
    referenceVideoMode,
    referenceVideoAnalysis: resolvedReferenceVideoAnalysis,
    referenceVideoAnalysisSource: referenceVideoSource,
    referenceVideoBlueprint: resolvedReferenceVideoBlueprint,
    actualShotCount,
    resolvedShotCount,
    referenceSetup: skillDirectorReferenceSetupFromLines(referenceLines),
    styleDirection: generatedStyleDirection,
    motionDirection: generatedMotionDirection,
    shotList: generatedShotList,
    shotListNotes: generatedShotListNotes
  };
}

async function describeFilmDirectorImageInputs(imageInputs) {
  if (!imageInputs.length) return { descriptions: [], usages: [] };

  const referenceLabels = imageInputs
    .map((item, index) => `Image ${index + 1}: ${item.tag || item.label || `@Reference${index + 1}`} | type: ${item.type || "image"}`)
    .join("\n");
  const typeInstructions = [
    ...new Set(imageInputs.map((item) => skillDirectorVisionInstructionForType(item.type)).filter(Boolean)),
    'Return strict JSON only: {"assets":[{"tag":"@ExactTag","description":"concise production-useful visual description"}]}.',
    "Return one asset object for every image, in the same order. Preserve each supplied @tag exactly. Do not blend details between assets. Do not use markdown or add keys outside the schema."
  ].join("\n");
  const provider = requireActiveLlmProvider();
  const credential = activeLlmCredential(provider);
  const assets = [];
  for (const item of imageInputs) assets.push({ ...item, ...await readLocalAsset(item.url) });
  const key = creativeAnalysisKey({
    provider,
    model: provider === "fal" ? skillDirectorVisionFalModel : skillDirectorOpenAiModel,
    credential,
    instructions: `${referenceLabels}\n${typeInstructions}`,
    assets
  });
  return reuseDirectorVisualAnalysis(key, async () => {
    const result = await runMediaDescriptionLlm({
      inputs: imageInputs,
      mediaType: "image",
      prompt: [
        `Use these image labels while describing the connected references:\n${referenceLabels}`,
        typeInstructions
      ].join("\n\n"),
      falModel: skillDirectorVisionFalModel,
      openAiModel: skillDirectorOpenAiModel,
      responseMimeType: "application/json",
      reasoningEffort: "high",
      route: "film-director-visual-analysis",
      connection: { provider, key: credential }
    });
    const rawText = result.text;
    const parsed = skillDirectorStructuredObject(rawText);
    const parsedAssets = Array.isArray(parsed?.assets) ? parsed.assets : [];
    const tagKeyFor = (tag) => String(tag || "").replace(/^@/, "").toLowerCase();
    const returnedTags = new Set(parsedAssets.map((asset) => tagKeyFor(asset.tag)));
    if (parsedAssets.length !== imageInputs.length || returnedTags.size !== imageInputs.length
      || imageInputs.some((item, index) => !returnedTags.has(tagKeyFor(item.tag || `@Reference${index + 1}`)))) {
      throw new Error("Director reference analysis did not match the supplied asset tags. Existing work has been preserved.");
    }
    const descriptions = imageInputs.map((item, index) => {
      const tag = item.tag || `@Reference${index + 1}`;
      const tagKey = tagKeyFor(tag);
      const match = parsedAssets.find((asset) => tagKeyFor(asset.tag) === tagKey);
      const description = String(match?.description || "").replace(/\s+/g, " ").trim();
      if (!description) return "";
      return `${tag} (${item.type || "image"}): ${description}`;
    }).filter(Boolean);

    return { descriptions, usages: result.usages };
  });
}

async function describeFilmDirectorReferenceVideo(videoInput, mode = "extend", videoModel = "") {
  if (!videoInput?.url) return { description: "", usages: [], blueprint: normalizeFilmDirectorReferenceVideoBlueprint() };

  const source = await resolveLocalAssetPathFromUrl(videoInput.url);
  const metadata = await probeVideoFile(source.filePath);
  const duration = positiveNumber(metadata.duration) || 0;
  const analysisId = `.director-video-analysis-${randomUUID()}`;
  const analysisDir = path.join(outputsDir, analysisId);
  await mkdir(analysisDir, { recursive: true });

  try {
    if (["camera", "reference"].includes(mode)) {
      const performanceMode = mode === "reference";
      const maxDuration = isHappyWanModel(videoModel) ? 45 : 30;
      const minDuration = isHappyWanModel(videoModel) ? 2 : 4;
      const analysisDuration = Math.min(duration || maxDuration, maxDuration);
      const outputDuration = String(Math.max(minDuration, Math.min(maxDuration, Math.round(analysisDuration || 15))));
      const maxShotCount = filmDirectorCutLimit(outputDuration);
      const detectedCuts = await detectFilmDirectorSceneCuts(source.filePath, analysisDuration);
      const cutTimes = selectFilmDirectorCameraCuts(detectedCuts, maxShotCount - 1);
      const shotRanges = filmDirectorCameraShotRanges(analysisDuration, cutTimes);
      const audioContext = performanceMode
        ? await describeFilmDirectorReferenceAudio(source.filePath, analysisDir, analysisDuration)
        : { detected: false, transcript: "", summary: "", usages: [] };
      const frameInputs = [];
      for (const shot of shotRanges) {
        const fileName = `shot-${String(shot.number).padStart(2, "0")}.jpg`;
        const filePath = path.join(analysisDir, fileName);
        if (performanceMode) {
          await createFilmDirectorPerformanceStrip(source.filePath, filePath, shot);
        } else {
          await createFilmDirectorCameraStrip(source.filePath, filePath, shot);
        }
        frameInputs.push({
          url: `/outputs/${analysisId}/${fileName}`,
          label: performanceMode
            ? `Shot ${shot.number}, ${shot.startSeconds.toFixed(2)}-${shot.endSeconds.toFixed(2)} seconds. Six chronological moments read left-to-right across the top row, then the bottom row.`
            : `Shot ${shot.number}, ${shot.startSeconds.toFixed(2)}-${shot.endSeconds.toFixed(2)} seconds. Left is shot start, center is midpoint, right is shot end.`,
          type: "image"
        });
      }

      const deterministicTiming = shotRanges
        .map((shot) => `Shot ${shot.number}: ${shot.startSeconds.toFixed(2)}-${shot.endSeconds.toFixed(2)}s (${shot.durationSeconds.toFixed(2)}s)`)
        .join("\n");
      const result = await runMediaDescriptionLlm({
        inputs: frameInputs,
        mediaType: "image",
        prompt: (performanceMode ? [
          "Analyze these chronological six-frame shot strips as a temporal performance, blocking, composition, camera, and edit blueprint for re-staging with different characters and a different visual look.",
          "Do not describe physical identity, ethnicity, age, wardrobe appearance, logos, location appearance, lighting, color grade, rendering style, or other source-video visual identity. Refer to visible people generically as Performer A, Performer B, and so on.",
          "For every numbered shot, identify the framing, camera angle and movement, performer blocking and movement paths, body poses, gestures, facial-performance beats, eyelines, interactions, object-use timing, dialogue or reaction timing, and transition. Preserve the deterministic shot boundaries exactly; do not add, remove, combine, or reorder shots.",
          audioContext.transcript ? `Timed audio transcript and cadence context:\n${audioContext.transcript}` : audioContext.detected ? "The reference contains audio, but no transcript is available. Preserve visible speech timing, reactions, pauses, and performance cadence from the frames and embedded video." : "No reference audio track was detected.",
          `Deterministic shot timing:\n${deterministicTiming}`,
          'Return strict JSON only: {"performanceSummary":"concise overall performance, blocking, camera, and edit grammar","audioSummary":"dialogue, vocal cadence, pauses, reactions, and useful natural sound timing without music","shots":[{"number":1,"shotFrame":"MS","cameraAngle":"eye-level three-quarter","lensBehavior":"normal perspective","cameraMovement":"slow left-to-right dolly","movementSpeed":"slow and steady","blocking":"Performer A crosses left to right and stops","performance":"small hand gesture, brief smile, then attentive pause","eyeline":"looks toward Performer B off right","interaction":"none","dialogueTiming":"speaks during the middle third, pauses at the end","transitionIn":"start"}]}. Do not add keys outside this schema.'
        ] : [
          "Analyze these chronological three-frame strips solely as a camera and editing reference. Ignore and do not describe the people, wardrobe, objects, location, action, story, lighting, color grade, or visual style.",
          "For every numbered shot, identify only the framing/shot size, camera height and angle, approximate lens behavior, camera movement path and speed, subject-relative blocking needed to reproduce that camera move, and the transition into the shot. Use the deterministic shot boundaries below exactly; do not add, remove, combine, or reorder shots.",
          `Deterministic shot timing:\n${deterministicTiming}`,
          'Return strict JSON only: {"cameraSummary":"concise overall camera grammar","shots":[{"number":1,"shotFrame":"MS","cameraAngle":"eye-level three-quarter","lensBehavior":"normal perspective","cameraMovement":"slow left-to-right dolly","movementSpeed":"slow and steady","transitionIn":"start"}]}. Do not add keys outside this schema.'
        ]).join("\n\n"),
        falModel: skillDirectorVisionFalModel,
        openAiModel: skillDirectorOpenAiModel,
        responseMimeType: "application/json",
        reasoningEffort: "high",
        route: performanceMode ? "film-director-performance-video-analysis" : "film-director-camera-video-analysis"
      });
      const parsed = skillDirectorStructuredObject(result.text) || {};
      const parsedShots = Array.isArray(parsed.shots) ? parsed.shots : [];
      const blueprintShots = shotRanges.map((shot) => {
        const interpreted = parsedShots.find((item) => Number(item?.number) === shot.number) || parsedShots[shot.number - 1] || {};
        const cameraParts = [
          interpreted.shotFrame || interpreted.shot_frame,
          interpreted.cameraAngle || interpreted.camera_angle,
          interpreted.lensBehavior || interpreted.lens_behavior,
          interpreted.cameraMovement || interpreted.camera_movement,
          interpreted.movementSpeed || interpreted.movement_speed,
          performanceMode ? interpreted.blocking : "",
          performanceMode ? interpreted.performance : "",
          performanceMode ? interpreted.eyeline : "",
          performanceMode ? interpreted.interaction : "",
          performanceMode ? interpreted.dialogueTiming || interpreted.dialogue_timing : "",
          interpreted.transitionIn || interpreted.transition_in
        ].map((value) => String(value || "").replace(/\s+/g, " ").trim()).filter(Boolean);
        return {
          ...shot,
          description: cameraParts.join("; ") || (performanceMode
            ? "Preserve the reference shot's performance, blocking, composition, and camera movement."
            : "Preserve the reference shot's framing and camera movement.")
        };
      });
      const cameraSummary = String(parsed.cameraSummary || parsed.camera_summary || "")
        .replace(/\s+/g, " ")
        .trim();
      const performanceSummary = String(parsed.performanceSummary || parsed.performance_summary || "")
        .replace(/\s+/g, " ")
        .trim();
      const audioSummary = String(parsed.audioSummary || parsed.audio_summary || audioContext.summary || "")
        .replace(/\s+/g, " ")
        .trim();
      const description = [
        `Reference runtime: ${duration.toFixed(2)}s. ${performanceMode ? "Performance" : "Camera"} blueprint runtime: ${outputDuration}s. Shot count: ${blueprintShots.length}.`,
        cutTimes.length ? `Detected cut points: ${cutTimes.map((time) => `${time.toFixed(2)}s`).join(", ")}.` : "No internal cut detected; preserve one continuous shot.",
        performanceMode && performanceSummary ? `Performance grammar: ${performanceSummary}` : "",
        !performanceMode && cameraSummary ? `Camera grammar: ${cameraSummary}` : "",
        performanceMode && audioContext.detected ? `Reference audio: detected.${audioSummary ? ` ${audioSummary}` : ""}` : "",
        performanceMode && audioContext.transcript ? `Timed transcript:\n${audioContext.transcript}` : "",
        ...blueprintShots.map((shot) => `Shot ${shot.number} [${shot.startSeconds.toFixed(2)}-${shot.endSeconds.toFixed(2)}s]: ${shot.description}`),
        performanceMode
          ? "Transfer temporal performance, blocking, composition, camera, edit structure, and available sound timing. Replace all source visual identity with the current Scene Overview, connected assets, and Style Direction."
          : "Transfer camera and edit structure only. The current Scene Overview and connected assets remain authoritative for all content and visual style."
      ].filter(Boolean).join("\n");

      return {
        description,
        usages: [...(result.usages || []), ...(audioContext.usages || [])],
        blueprint: normalizeFilmDirectorReferenceVideoBlueprint({
          mode,
          sourceDurationSeconds: duration,
          durationSeconds: outputDuration,
          shotCount: blueprintShots.length,
          cutTimes,
          shots: blueprintShots,
          audioDetected: audioContext.detected,
          audioTranscript: audioContext.transcript,
          audioSummary
        })
      };
    }

    const times = filmDirectorVideoSampleTimes(duration);
    const frameInputs = await Promise.all(times.map(async (time, index) => {
      const fileName = `frame-${String(index + 1).padStart(2, "0")}.jpg`;
      const filePath = path.join(analysisDir, fileName);
      await runFfmpeg([
        "-hide_banner",
        "-loglevel", "error",
        "-y",
        "-ss", formatFfmpegSeconds(time),
        "-i", source.filePath,
        "-frames:v", "1",
        "-an",
        "-vf", "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease",
        "-q:v", "3",
        filePath
      ], "Director reference-video frame extraction");
      return {
        url: `/outputs/${analysisId}/${fileName}`,
        label: `Chronological reference-video frame ${index + 1} at ${time.toFixed(2)} seconds`,
        type: "image"
      };
    }));

    const result = await runMediaDescriptionLlm({
      inputs: frameInputs,
      mediaType: "image",
      prompt: [
        "Analyze these chronological frames from one reference video for a seamless scene extension. The labels contain timestamps and the final frames are sampled more densely.",
        "Identify the literal visual style, lighting and color behavior, characters and wardrobe, location and geography, action progression, performance, camera framing and movement, screen direction, and the exact final state that a continuation must inherit.",
        "Do not invent unseen events or identify real people.",
        'Return strict JSON only: {"style":"concise visual style and lighting continuity","camera":"camera position, framing, lens behavior, movement, and screen direction","characters":"visible character identity and wardrobe continuity","location":"location and spatial geography","action":"action and performance progression","endingState":"exact final pose, eyeline, object state, camera state, and ongoing motion to continue"}.'
      ].join("\n\n"),
      falModel: skillDirectorVisionFalModel,
      openAiModel: skillDirectorOpenAiModel,
      responseMimeType: "application/json",
      reasoningEffort: "high",
      route: "film-director-reference-video-analysis"
    });
    const parsed = skillDirectorStructuredObject(result.text) || {};
    const sections = [
      ["Visual style", parsed.style],
      ["Camera continuity", parsed.camera],
      ["Characters and wardrobe", parsed.characters],
      ["Location and geography", parsed.location],
      ["Action progression", parsed.action],
      ["Exact ending state", parsed.endingState || parsed.ending_state]
    ]
      .filter(([, value]) => String(value || "").trim())
      .map(([label, value]) => `${label}: ${String(value).replace(/\s+/g, " ").trim()}`);
    const description = sections.length
      ? sections.join("\n")
      : clipSkillDirectorText(String(result.text || "").trim(), 2400);

    return {
      description,
      usages: result.usages || [],
      blueprint: normalizeFilmDirectorReferenceVideoBlueprint({
        mode: "extend",
        sourceDurationSeconds: duration
      })
    };
  } finally {
    await rm(analysisDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function detectFilmDirectorSceneCuts(filePath, duration = 0) {
  if (!filePath || !duration) return [];
  const result = await runFfmpeg([
    "-hide_banner",
    "-i", filePath,
    "-vf", "select='gt(scene,0.32)',showinfo",
    "-an",
    "-f", "null",
    "-"
  ], "Director camera cut detection");
  const timestamps = [...String(result.stderr || "").matchAll(/pts_time:([0-9]+(?:\.[0-9]+)?)/g)]
    .map((match) => Number(match[1]))
    .filter((time) => Number.isFinite(time) && time >= 0.25 && time <= duration - 0.25)
    .sort((a, b) => a - b);
  return timestamps.filter((time, index) => index === 0 || time - timestamps[index - 1] >= 0.35);
}

function selectFilmDirectorCameraCuts(cutTimes = [], maxCuts = 24) {
  const cuts = [...new Set(cutTimes.map((time) => Number(Number(time).toFixed(3))))]
    .filter((time) => Number.isFinite(time) && time > 0)
    .sort((a, b) => a - b);
  const limit = Math.max(0, Math.min(24, Number(maxCuts) || 0));
  if (cuts.length <= limit) return cuts;
  if (!limit) return [];
  return Array.from({ length: limit }, (_value, index) => cuts[Math.round(index * (cuts.length - 1) / Math.max(1, limit - 1))]);
}

function filmDirectorCameraShotRanges(duration = 0, cutTimes = []) {
  const safeDuration = Math.max(0.1, Number(duration) || 0.1);
  const boundaries = [0, ...cutTimes.filter((time) => time > 0 && time < safeDuration), safeDuration];
  return boundaries.slice(0, -1).map((startSeconds, index) => {
    const endSeconds = boundaries[index + 1];
    return {
      number: index + 1,
      startSeconds,
      endSeconds,
      durationSeconds: Math.max(0, endSeconds - startSeconds)
    };
  });
}

async function createFilmDirectorCameraStrip(sourcePath, outputPath, shot = {}) {
  const start = Math.max(0, Number(shot.startSeconds) || 0);
  const end = Math.max(start + 0.03, Number(shot.endSeconds) || start + 0.03);
  const inset = Math.min(0.08, Math.max(0.01, (end - start) * 0.12));
  const times = [start + inset, start + (end - start) / 2, Math.max(start + inset, end - inset)];
  await runFfmpeg([
    "-hide_banner",
    "-loglevel", "error",
    "-y",
    "-ss", formatFfmpegSeconds(times[0]), "-i", sourcePath,
    "-ss", formatFfmpegSeconds(times[1]), "-i", sourcePath,
    "-ss", formatFfmpegSeconds(times[2]), "-i", sourcePath,
    "-filter_complex",
    "[0:v]scale=420:420:force_original_aspect_ratio=decrease,pad=420:420:(ow-iw)/2:(oh-ih)/2:black,setsar=1[a];[1:v]scale=420:420:force_original_aspect_ratio=decrease,pad=420:420:(ow-iw)/2:(oh-ih)/2:black,setsar=1[b];[2:v]scale=420:420:force_original_aspect_ratio=decrease,pad=420:420:(ow-iw)/2:(oh-ih)/2:black,setsar=1[c];[a][b][c]hstack=inputs=3[out]",
    "-map", "[out]",
    "-frames:v", "1",
    "-q:v", "3",
    outputPath
  ], `Director camera strip ${shot.number || ""}`.trim());
}

async function createFilmDirectorPerformanceStrip(sourcePath, outputPath, shot = {}) {
  const start = Math.max(0, Number(shot.startSeconds) || 0);
  const end = Math.max(start + 0.06, Number(shot.endSeconds) || start + 0.06);
  const inset = Math.min(0.06, Math.max(0.005, (end - start) * 0.06));
  const span = Math.max(0.01, end - start - inset * 2);
  const times = Array.from({ length: 6 }, (_value, index) => start + inset + span * (index / 5));
  const inputArgs = times.flatMap((time) => ["-ss", formatFfmpegSeconds(time), "-i", sourcePath]);
  const filters = times.map((_time, index) => (
    `[${index}:v]scale=360:300:force_original_aspect_ratio=decrease,pad=360:300:(ow-iw)/2:(oh-ih)/2:black,setsar=1[f${index}]`
  ));
  filters.push("[f0][f1][f2]hstack=inputs=3[top]");
  filters.push("[f3][f4][f5]hstack=inputs=3[bottom]");
  filters.push("[top][bottom]vstack=inputs=2[out]");
  await runFfmpeg([
    "-hide_banner",
    "-loglevel", "error",
    "-y",
    ...inputArgs,
    "-filter_complex", filters.join(";"),
    "-map", "[out]",
    "-frames:v", "1",
    "-q:v", "3",
    outputPath
  ], `Director performance strip ${shot.number || ""}`.trim());
}

async function probeFilmDirectorAudioTrack(filePath) {
  if (!filePath) return {};
  try {
    const { stdout } = await execFile(
      ffprobeBinaryPath,
      [
        "-v", "error",
        "-select_streams", "a:0",
        "-show_entries", "stream=codec_name,channels,sample_rate,duration",
        "-of", "json",
        filePath
      ],
      { windowsHide: true, timeout: 10000 }
    );
    const stream = JSON.parse(stdout || "{}")?.streams?.[0] || null;
    return stream ? {
      detected: true,
      codec: String(stream.codec_name || ""),
      channels: positiveNumber(stream.channels) || 0,
      sampleRate: positiveNumber(stream.sample_rate) || 0,
      duration: positiveNumber(stream.duration) || 0
    } : { detected: false };
  } catch {
    return { detected: false };
  }
}

async function describeFilmDirectorReferenceAudio(sourcePath, analysisDir, duration = 0) {
  const metadata = await probeFilmDirectorAudioTrack(sourcePath);
  if (!metadata.detected) return { detected: false, transcript: "", summary: "", usages: [] };
  if (!openAiTextApiKey) {
    return { detected: true, transcript: "", summary: "Audio track present; timed transcription requires an enabled OpenAI key.", usages: [] };
  }

  const audioPath = path.join(analysisDir, "reference-audio.mp3");
  try {
    await runFfmpeg([
      "-hide_banner",
      "-loglevel", "error",
      "-y",
      "-i", sourcePath,
      "-t", formatFfmpegSeconds(Math.min(45, Math.max(0.1, Number(duration) || 30))),
      "-vn",
      "-ac", "1",
      "-ar", "16000",
      "-c:a", "libmp3lame",
      "-b:a", "96k",
      audioPath
    ], "Director reference-audio extraction");
    const audioBuffer = await readFile(audioPath);
    const form = new FormData();
    form.append("file", new File([audioBuffer], "director-reference.mp3", { type: "audio/mpeg" }));
    form.append("model", "gpt-4o-transcribe-diarize");
    form.append("response_format", "diarized_json");
    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openAiTextApiKey}` },
      body: form
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { detected: true, transcript: "", summary: "Audio track present; timed transcription was unavailable.", usages: [] };
    }
    const segments = Array.isArray(data.segments) ? data.segments : [];
    const transcript = segments.length
      ? segments.map((segment) => {
          const text = String(segment.text || "").replace(/\s+/g, " ").trim();
          if (!text) return "";
          const start = Math.max(0, Number(segment.start) || 0).toFixed(2);
          const end = Math.max(0, Number(segment.end) || Number(segment.start) || 0).toFixed(2);
          const speaker = String(segment.speaker || "Performer").replace(/\s+/g, " ").trim();
          return `[${start}-${end}s] ${speaker}: ${text}`;
        }).filter(Boolean).join("\n")
      : String(data.text || "").replace(/\s+/g, " ").trim();
    return {
      detected: true,
      transcript: transcript.slice(0, 8000),
      summary: transcript ? "Timed speech transcription available." : "Audio track present without intelligible speech.",
      usages: [data.usage].filter(Boolean)
    };
  } catch {
    return { detected: true, transcript: "", summary: "Audio track present; timed transcription was unavailable.", usages: [] };
  }
}

function filmDirectorVideoSampleTimes(duration = 0) {
  const safeDuration = Math.max(0, Number(duration) || 0);
  if (!safeDuration) return [0];
  const end = Math.max(0, safeDuration - 0.08);
  const candidates = [
    Math.min(0.08, end),
    safeDuration * 0.2,
    safeDuration * 0.4,
    safeDuration * 0.6,
    safeDuration * 0.8,
    Math.max(0, safeDuration - 2),
    Math.max(0, safeDuration - 1),
    end
  ];
  const unique = [];
  candidates.forEach((time) => {
    const normalized = Math.max(0, Math.min(end, Number(time) || 0));
    if (!unique.some((existing) => Math.abs(existing - normalized) < 0.05)) unique.push(normalized);
  });
  return unique.sort((a, b) => a - b);
}

function skillDirectorVisionInstructionForType(type) {
  if (type === "character") {
    return "For Character assets: Describe these images as concise visual prompt context for the subject characteristics.";
  }
  if (type === "location") {
    return "For Location assets: Describe these images as concise visual prompt context. Focus on setting, composition, lighting, palette, mood, materials, and any important details.";
  }
  if (type === "element") {
    return "For Props assets: Describe these images as concise visual prompt context. Focus on object, materials, and any important object details.";
  }
  if (type === "style") {
    return "For Mood Board assets: Describe these images as concise visual prompt context for abstract cinematic style only. Focus on cinematic look, tone, pacing, lighting mood, color behavior, texture, atmosphere, image quality, and color grade. Do not describe, name, or reuse literal objects, subjects, locations, people, props, compositions, or story content.";
  }
  return "Describe these images as concise visual prompt context. Focus on subject, setting, composition, camera, lighting, palette, mood, materials, and any important details.";
}

async function localAssetToFalUrl(publicPath) {
  const asset = await readLocalAsset(publicPath);
  return fal.storage.upload(
    new File([asset.buffer], asset.fileName, {
      type: asset.mimeType || "application/octet-stream"
    })
  );
}

function extractOpenAiResponseText(response) {
  if (typeof response?.output_text === "string") return response.output_text;

  return (response?.output || [])
    .flatMap((item) => item?.content || [])
    .map((content) => content?.text || "")
    .filter(Boolean)
    .join("\n");
}

function extractFalText(data) {
  if (typeof data === "string") return data;
  if (typeof data?.data?.output === "string") return data.data.output;
  if (typeof data?.data?.text === "string") return data.data.text;
  if (typeof data?.data?.response === "string") return data.data.response;
  if (typeof data?.data?.content === "string") return data.data.content;
  if (typeof data?.data?.message?.content === "string") return data.data.message.content;
  if (typeof data?.data?.choices?.[0]?.message?.content === "string") return data.data.choices[0].message.content;
  if (typeof data?.data?.choices?.[0]?.text === "string") return data.data.choices[0].text;
  if (typeof data?.output === "string") return data.output;
  if (typeof data?.text === "string") return data.text;
  if (typeof data?.response === "string") return data.response;
  if (typeof data?.content === "string") return data.content;
  if (typeof data?.message?.content === "string") return data.message.content;
  if (typeof data?.choices?.[0]?.message?.content === "string") return data.choices[0].message.content;
  if (typeof data?.choices?.[0]?.text === "string") return data.choices[0].text;

  const content = data?.output?.[0]?.content?.[0];
  if (typeof content?.text === "string") return content.text;

  const nestedContent = data?.data?.output?.[0]?.content?.[0];
  if (typeof nestedContent?.text === "string") return nestedContent.text;

  return "";
}

function falResultUsage(result) {
  return result?.data?.usage || result?.usage || result?.data?.metrics || result?.metrics || null;
}

function routeKindLabel(routeKind) {
  if (routeKind === "image-to-video") return "image to video";
  if (routeKind === "reference-to-video") return "reference to video";
  return "text to video";
}

function wantsSummary(req) {
  return ["1", "true", "yes"].includes(String(req.query.summary || "").toLowerCase());
}

function boundedInteger(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

async function timedApi(operation, callback) {
  const startedAt = Date.now();
  try {
    const result = await callback();
    console.log(JSON.stringify({
      event: "api_timing",
      operation,
      ok: true,
      elapsedMs: Date.now() - startedAt
    }));
    return result;
  } catch (error) {
    console.log(JSON.stringify({
      event: "api_timing",
      operation,
      ok: false,
      elapsedMs: Date.now() - startedAt,
      error: error?.message || "unknown error"
    }));
    throw error;
  }
}

async function buildStorageDiagnostics() {
  const [historySource, workflowSource, historySummaries, workflowSummaries, uploads, outputs, savedWorkflows] = await Promise.all([
    fileMetadata(historyPath),
    workflowIndexSource(),
    readHistorySummaries(),
    readSavedWorkflowSummaries(),
    directoryStats(uploadsDir),
    directoryStats(outputsDir),
    directoryStats(savedWorkflowsDir)
  ]);
  const [historyIndex, workflowIndex] = await Promise.all([
    readJsonFile(historyIndexPath, null),
    readJsonFile(workflowIndexPath, null)
  ]);
  const historyIndexFresh = Boolean(
    historyIndex?.version === 1 &&
    historyIndex.source?.size === historySource.size &&
    historyIndex.source?.mtimeMs === historySource.mtimeMs
  );
  const workflowIndexFresh = Boolean(workflowIndex?.version === 1 && workflowIndexSourceMatches(workflowIndex.source, workflowSource));

  return {
    generatedAt: new Date().toISOString(),
    history: {
      items: historySummaries.length,
      file: historySource,
      index: {
        path: historyIndexPath,
        fresh: historyIndexFresh,
        generatedAt: historyIndex?.generatedAt || ""
      }
    },
    workflows: {
      items: workflowSummaries.length,
      directory: savedWorkflows,
      index: {
        path: workflowIndexPath,
        fresh: workflowIndexFresh,
        generatedAt: workflowIndex?.generatedAt || ""
      }
    },
    assets: {
      uploads,
      outputs
    },
    warnings: [
      historySummaries.length >= maxHistoryItems ? `History is at the ${maxHistoryItems} item retention limit.` : "",
      savedWorkflows.bytes > 50 * 1024 * 1024 ? "Saved workflow registry is larger than 50 MB." : "",
      outputs.bytes > 2 * 1024 * 1024 * 1024 ? "Outputs folder is larger than 2 GB." : ""
    ].filter(Boolean)
  };
}

async function readNodeProjects() {
  if (!existsSync(nodeProjectsPath)) {
    return [];
  }

  try {
    return JSON.parse(await readFile(nodeProjectsPath, "utf8"));
  } catch {
    await rm(nodeProjectsPath, { force: true });
    return [];
  }
}

async function writeNodeProjects(projects) {
  await writeJsonAtomic(nodeProjectsPath, projects);
}

async function removeLegacyNodeProject(projectId) {
  const projects = await readNodeProjects();
  const nextProjects = projects.filter((project) => project.id !== projectId);
  if (nextProjects.length !== projects.length) {
    await writeNodeProjects(nextProjects);
  }
}

function resolveImageModel(model) {
  if (isRetiredNanoBanana2Model(model)) throw httpError(400, "Nano Banana 2 has been retired. Choose Nano Banana 3 with Fal or Krea, or Nano Banana Pro.");
  model = migrateNanoBananaModel(migrateSeedreamModel(migrateOpenAiImageModel(model)));
  if (isNanoBanana3Model(model)) return { provider: "fal-nano-banana-3", displayName: nanoBanana3ModelName, id: nanoBanana3FalTextEndpoint };
  if (/ideogram/i.test(String(model || ""))) throw httpError(400, "Ideogram 4.5 is available only in Image Edit. Open an image preview and choose the pencil to edit it, or select another generation model.");
  if (isSeedream55Model(model)) return { provider: "fal-seedream-5-5", displayName: seedream55ModelName, id: seedream55FalEndpoint() };
  const normalized = String(model || "").toLowerCase();
  if (normalized.includes("sam") && normalized.includes("image")) {
    if (!sam3SegmentationModelsEnabled) {
      return {
        provider: "disabled",
        displayName: "SAM 3 Image",
        id: "fal-ai/sam-3/image"
      };
    }

    return {
      provider: "fal-sam3-image",
      displayName: "SAM 3 Image",
      id: "fal-ai/sam-3/image"
    };
  }

  if (isOpenAiImage26Model(model)) {
    const variant = openAiImage26Variant(model);
    return { provider: "fal-openai-image-26", displayName: openAiImage26Models[variant], id: `openai/gpt-image-2.6/${variant}/text-to-image` };
  }
  if (/image[ -]2\.[56]/.test(normalized)) {
    throw httpError(400, "Choose OpenAI Image 2.6 Sunburst or Flare.");
  }
  if (normalized.includes("openai") || normalized.includes("gpt-image-2") || normalized.includes("image 2")) {
    return {
      provider: "fal-openai-image-2",
      displayName: "OpenAI Image 2",
      id: "openai/gpt-image-2"
    };
  }

  if (normalized && !normalized.includes("nano") && !normalized.includes("gemini")) {
    throw httpError(400, "Unsupported image model. Choose a supported image model before generating.");
  }

  const useGoogleDirect = Boolean(process.env.GOOGLE_API_KEY);
  return {
    provider: useGoogleDirect ? "google" : "fal-nano-banana-pro",
    displayName: "Nano Banana Pro",
    id: useGoogleDirect ? "gemini-3-pro-image-preview" : falNanoBananaProEndpoint
  };
}

function resolveUtilityImageModel(model) {
  const normalized = String(model || "").toLowerCase();
  if (normalized.includes("color") && normalized.includes("matte")) {
    return {
      provider: "local-color-id-matte",
      displayName: "Color ID Matte",
      id: "local/color-id-matte"
    };
  }

  if (normalized.includes("sam") && normalized.includes("image")) {
    return {
      provider: "fal-sam3-image",
      displayName: "SAM 3 Image",
      id: "fal-ai/sam-3/image"
    };
  }

  if (normalized.includes("depth") || normalized.includes("anything")) {
    return {
      provider: "fal-depth-anything",
      displayName: "Depth Anything",
      id: "fal-ai/image-preprocessors/depth-anything/v2"
    };
  }

  if (normalized.includes("patina")) {
    return {
      provider: "fal-patina",
      displayName: "Patina",
      id: "fal-ai/patina"
    };
  }

  if (normalized.includes("birefnet")) {
    return {
      provider: "fal-birefnet-image",
      displayName: "BiRefNet Image",
      id: "fal-ai/birefnet/v2"
    };
  }

  return {
    provider: "fal-dwpose",
    displayName: "DWPose",
    id: "fal-ai/dwpose"
  };
}

function resolveUtilityVideoModel(model) {
  const normalized = String(model || "").toLowerCase();
  if (normalized.includes("color") && normalized.includes("matte")) {
    return {
      provider: "local-color-id-video-matte",
      displayName: "Color ID Matte",
      id: "local/color-id-video-matte",
      requiresPrompt: false
    };
  }

  if (normalized.includes("composite")) {
    return {
      provider: "local-composite-video",
      displayName: "Composite Video",
      id: "local/composite-video",
      requiresPrompt: false
    };
  }

  if (normalized.includes("extract") || normalized.includes("current frame") || normalized.includes("video frame")) {
    return {
      provider: "local-extract-frame",
      displayName: "Extract Frame",
      id: "local/extract-video-frame",
      requiresPrompt: false
    };
  }

  if (normalized.includes("sam") && normalized.includes("video")) {
    return {
      provider: "fal-sam3-video",
      displayName: "SAM 3 Video",
      id: "fal-ai/sam-3/video",
      requiresPrompt: true
    };
  }

  if (normalized.includes("birefnet")) {
    return {
      provider: "fal-birefnet-video",
      displayName: "BiRefNet Video",
      id: "fal-ai/birefnet/v2/video",
      requiresPrompt: false
    };
  }

  if (normalized.includes("rife")) {
    return {
      provider: "fal-rife-video",
      displayName: "RIFE Video",
      id: "fal-ai/rife/video",
      requiresPrompt: false
    };
  }

  if (normalized.includes("bytedance") && normalized.includes("upscal")) {
    return {
      provider: "fal-bytedance-video-upscaler",
      displayName: "Bytedance Video Upscaler",
      id: "fal-ai/bytedance-upscaler/upscale/video",
      requiresPrompt: false
    };
  }

  if (normalized.includes("topaz") || (normalized.includes("video") && normalized.includes("upscale"))) {
    return {
      provider: "fal-topaz-video-upscaler",
      displayName: "Topaz Video Upscale",
      id: "fal-ai/topaz/upscale/video",
      requiresPrompt: false
    };
  }

  if (normalized.includes("vace") && normalized.includes("inpainting") && !normalized.includes("mask")) {
    return {
      provider: "fal-wan-vace-inpainting",
      displayName: "Wan VACE 14B Inpainting",
      id: "fal-ai/wan-vace-14b/inpainting",
      requiresPrompt: true
    };
  }

  if (normalized.includes("vace") || (normalized.includes("wan") && (normalized.includes("mask") || normalized.includes("inpaint")))) {
    return {
      provider: "fal-wan-vace-mask-to-video",
      displayName: "Wan VACE Mask-to-Video",
      id: "fal-ai/wan-vace",
      requiresPrompt: true
    };
  }

  if (normalized.includes("void") || normalized.includes("inpaint")) {
    return {
      provider: "fal-void-video-inpainting",
      displayName: "VOID Video Inpainting",
      id: "fal-ai/void-video-inpainting",
      requiresPrompt: true
    };
  }

  return {
    provider: "fal-wan-fun-control",
    displayName: "Wan Fun Control",
    id: "fal-ai/wan-fun-control",
    speed: "wan",
    requiresPrompt: true
  };
}

function resolveVideoModel(model) {
  const normalized = String(model || "").toLowerCase();
  if (isKling4Model(model)) {
    return { provider: "fal-kling-4", displayName: kling4ModelName, id: kling4FalEndpoints.text, speed: "kling-4" };
  }
  if (isHappyWanModel(model)) {
    return { provider: "happywan", displayName: model, id: happyWanEndpoint(model), speed: "happywan" };
  }
  if (isSeedance25Model(normalized)) {
    return {
      provider: "fal-seedance",
      displayName: seedance25ModelName,
      id: "bytedance/seedance-2.5/",
      speed: "seedance-2.5"
    };
  }
  if (isMiniMaxH3Model(model)) {
    return {
      provider: "fal-minimax-h3",
      displayName: minimaxH3ModelName,
      id: miniMaxH3FalEndpoint(),
      speed: "minimax-h3"
    };
  }
  if (normalized.includes("kling") && (normalized.includes("o3") || normalized.includes("03")) && normalized.includes("4k")) {
    return {
      provider: "fal-kling-o3-4k",
      displayName: videoModelNames.klingO34k,
      id: falKlingO34kTextEndpoint,
      speed: "kling-o3-4k"
    };
  }
  if (normalized.includes("kling") && (normalized.includes("o3") || normalized.includes("03"))) {
    return {
      provider: "fal-kling-o3-pro",
      displayName: videoModelNames.klingO3Pro,
      id: falKlingO3ProTextEndpoint,
      speed: "kling-o3-pro"
    };
  }
  if (normalized.includes("sam") && normalized.includes("video")) {
    if (!sam3SegmentationModelsEnabled) {
      return {
        provider: "disabled",
        displayName: "SAM 3 Video",
        id: "fal-ai/sam-3/video",
        speed: "sam3"
      };
    }

    return {
      provider: "fal-sam3-video",
      displayName: "SAM 3 Video",
      id: "fal-ai/sam-3/video",
      speed: "sam3"
    };
  }

  if (normalized.includes("wan")) {
    return {
      provider: "fal-wan-fun-control",
      displayName: "Wan Fun Control",
      id: "fal-ai/wan-fun-control",
      speed: "wan"
    };
  }

  return {
    provider: "fal-seedance",
    displayName: "Seedance 2.0",
    id: "bytedance/seedance-2.0/",
    speed: "standard"
  };
}

async function resolveImageGenerationAspectRatio({ value, imagePromptUrls, provider }) {
  if (!isAutoImageAspectRatio(value)) {
    return normalizeImageAspectRatioForProvider(value, provider);
  }

  const dimensions = await firstImageDimensions(imagePromptUrls);
  if (!dimensions) {
    throw httpError(400, "Auto aspect ratio needs a connected image.");
  }

  return closestAspectRatio(dimensions.width / Math.max(1, dimensions.height), imageAspectRatiosForProvider(provider));
}

function normalizeImageAspectRatioForProvider(value, provider) {
  const ratio = String(value || "16:9").match(/\d+(?:\.\d+)?:\d+(?:\.\d+)?/)?.[0] || "16:9";
  return normalizeChoice(ratio, imageAspectRatiosForProvider(provider), "16:9");
}

function imageAspectRatiosForProvider(provider) {
  if (provider === "fal-nano-banana-3") return nanoBanana3AspectRatios;
  if (provider === "fal-seedream-5-5") return seedream55Ratios(atlasMediaEnabled() ? "atlas" : "fal");
  return ["fal-openai-image-2", "fal-openai-image-26"].includes(provider) ? openAiImageAspectRatios : nanoImageAspectRatios;
}

function isAutoImageAspectRatio(value) {
  return String(value || "").toLowerCase() === "auto";
}

async function firstImageDimensions(imagePromptUrls = []) {
  for (const imagePromptUrl of imagePromptUrls) {
    try {
      const asset = await readLocalAsset(imagePromptUrl);
      if (!asset.mimeType.startsWith("image/")) continue;
      const dimensions = imageDimensionsFromBuffer(asset.buffer, asset.mimeType);
      if (dimensions) return dimensions;
    } catch {
      // Try the next reference; the caller reports a clear Auto failure if none work.
    }
  }

  return null;
}

function imageDimensionsFromBuffer(buffer, mimeType = "") {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) return null;
  const normalizedMime = String(mimeType || "").toLowerCase();

  if (normalizedMime.includes("png") || buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return {
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20)
    };
  }

  if (normalizedMime.includes("jpeg") || normalizedMime.includes("jpg") || (buffer[0] === 0xff && buffer[1] === 0xd8)) {
    return jpegDimensionsFromBuffer(buffer);
  }

  if (normalizedMime.includes("webp") || (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP")) {
    return webpDimensionsFromBuffer(buffer);
  }

  return null;
}

function jpegDimensionsFromBuffer(buffer) {
  let offset = 2;

  while (offset < buffer.length - 9) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }

    while (buffer[offset] === 0xff) offset += 1;
    const marker = buffer[offset];
    offset += 1;

    if (marker === 0xd8 || marker === 0x01) continue;
    if (marker === 0xd9 || marker === 0xda) break;
    if (offset + 2 > buffer.length) break;

    const length = buffer.readUInt16BE(offset);
    const isStartOfFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker);

    if (isStartOfFrame && offset + 7 <= buffer.length) {
      return {
        height: buffer.readUInt16BE(offset + 3),
        width: buffer.readUInt16BE(offset + 5)
      };
    }

    if (length < 2) break;
    offset += length;
  }

  return null;
}

function webpDimensionsFromBuffer(buffer) {
  const chunkType = buffer.toString("ascii", 12, 16);

  if (chunkType === "VP8X" && buffer.length >= 30) {
    return {
      width: 1 + buffer.readUIntLE(24, 3),
      height: 1 + buffer.readUIntLE(27, 3)
    };
  }

  if (chunkType === "VP8L" && buffer.length >= 25) {
    const b0 = buffer[21];
    const b1 = buffer[22];
    const b2 = buffer[23];
    const b3 = buffer[24];
    return {
      width: 1 + (((b1 & 0x3f) << 8) | b0),
      height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6))
    };
  }

  if (chunkType === "VP8 " && buffer.length >= 30) {
    return {
      width: buffer.readUInt16LE(26) & 0x3fff,
      height: buffer.readUInt16LE(28) & 0x3fff
    };
  }

  return null;
}

function closestAspectRatio(ratio, options = []) {
  const normalizedRatio = Number(ratio);
  const fallback = options.includes("16:9") ? "16:9" : options[0] || "16:9";
  if (!Number.isFinite(normalizedRatio) || normalizedRatio <= 0) return fallback;

  return options.reduce((closest, option) => {
    const optionRatio = aspectRatioNumber(option);
    const closestRatio = aspectRatioNumber(closest);
    return Math.abs(Math.log(optionRatio / normalizedRatio)) < Math.abs(Math.log(closestRatio / normalizedRatio)) ? option : closest;
  }, fallback);
}

function aspectRatioNumber(value) {
  const [width = 16, height = 9] = String(value || "").match(/\d+(?:\.\d+)?:\d+(?:\.\d+)?/)?.[0]?.split(":").map(Number) || [];
  return width > 0 && height > 0 ? width / height : 16 / 9;
}

function normalizeGeminiImageAspectRatio(value) {
  const normalized = String(value || "16:9").match(/\d+:\d+/)?.[0] || "16:9";
  return normalizeChoice(normalized, ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"], "16:9");
}

function normalizeGeminiImageSize(value) {
  const normalized = String(value || "2K").toUpperCase();
  return normalizeChoice(normalized, ["1K", "2K", "4K"], "2K");
}

function normalizeStoryboardFrameCount(value) {
  const normalized = String(value || "Auto").trim();
  if (/^auto$/i.test(normalized)) return 6;
  const parsed = Number.parseInt(normalized, 10);
  return Math.min(35, Math.max(1, Number.isFinite(parsed) ? parsed : 6));
}

async function generateStoryboardPlanWithOpenAi({ sceneDescription, frameCount, characters = [], locations = [], props = [], notes = "", directorShotList = "", useStoryboardStyle = true }) {
  assertStoryboardCharacterTags(characters);
  const directorExpansionInstruction = storyboardDirectorExpansionInstruction(directorShotList, 35);
  const characterSummary = characters
    .map((character, index) => `Character ${index + 1}: ${character.name || character.tag || "Unnamed"}${character.tag ? ` (@${character.tag})` : ""}`)
    .join("\n") || "No character references supplied.";
  const locationSummary = locations
    .map((reference, index) => {
      const tag = cleanReferenceName(reference.tag || reference.label || `Location${index + 1}`) || `Location${index + 1}`;
      const label = cleanImagePromptLabel(reference.label || tag) || tag;
      return `Location ${index + 1}: ${label} (@${tag})`;
    })
    .join("\n") || "No location references supplied.";
  const propSummary = props
    .map((reference, index) => {
      const tag = cleanReferenceName(reference.tag || reference.label || `Prop${index + 1}`) || `Prop${index + 1}`;
      const label = cleanImagePromptLabel(reference.label || tag) || tag;
      return `Prop ${index + 1}: ${label} (@${tag})`;
    })
    .join("\n") || "No prop references supplied.";
  const prompt = `You are not an image prompt writer first. You are a professional storyboard artist and director's visual planner.

Create a film storyboard shot plan as strict JSON only. Do not include markdown fences.

Scene brief:
${sceneDescription}

Known characters:
${characterSummary}

Known locations:
${locationSummary}

Known props:
${propSummary}

Additional notes:
${notes || "None"}

${directorExpansionInstruction ? `${directorExpansionInstruction}\n` : ""}
Rules:
1. Follow industry standard film storyboard practices.
2. Maintain screen direction and follow the 180 degree rule.
3. Characters should never look at camera unless specifically stated.
4. Over-the-Shoulder shots must follow the 180 degree rule.
5. Use inserts only when they reveal new story information.
6. Prioritize blocking, eyeline, silhouette, and continuity.
7. Do not invent props, characters, locations, or action not in the scene brief.
8. Generate prompts that describe one frame only, not the whole scene.
9. Follow editorial sequencing principles where each frame builds on the previous frame.
10. When a known character appears or is implied in a frame prompt, refer to them with their exact @tag from Known characters. Do not replace @tags with generic character descriptions.
11. Maintain a compact continuity bible for the scene: fixed environment, lighting direction, key recurring objects, action/state changes, and screen geography. Known character sheets define identity and baseline wardrobe; do not repeat their appearance in prose.
12. Include only the relevant non-appearance continuity facts inside each frame prompt so image generations preserve the same world while changing the shot, action, or discovery. Keep explicit clothing interactions/state changes without an outfit catalogue.
13. If the scene brief includes multiple @tagged characters, keep those identities separate in the shot plan and include each relevant @tag in every frame where that character appears.
14. When a known location appears in a frame, preserve its exact @tag from Known locations. Use its reference for environment layout, architecture, geography, lighting direction and recurring set details, interpreted through the rendering mode below.
15. Keep different named locations separate, do not force locations into unrelated frames, and follow the selected rendering mode rather than copying an asset's rendering style.
16. Maintain physical side-of-room logic unless action explicitly moves a character. Screen-left/right is camera-relative and can change on an intentional reverse angle; do not swap identities to preserve old screen coordinates.
17. Between CUTS, vary shot scale and composition with purpose for repeated coverage of the same subject. Matching shot scales of different speakers are valid. Within one continuous CUT, maintain its intended camera movement or locked framing rather than forcing a new angle.
18. Do not rely on the same background view for every cut. Keep the environment consistent, but change camera distance, angle, foreground/background emphasis, or subject scale so the sequence edits like a real storyboard.
19. In every frame with two or more visible characters, explicitly state each visible character's exact @tag and basic blocking relationship, such as screen-left, screen-right, foreground, background, facing, or eyeline. Do not rely on pronouns alone.
20. A storyboard frame is a key visual state, not automatically a whole shot. When one continuous shot includes multiple important action or camera stages, create multiple sequential frames for that same CUT.
21. Inside a multi-frame CUT, preserve continuous action, camera trajectory, screen direction, and environment geography. Each frame must show a distinct start, transition, or endpoint rather than duplicate the same composition.
22. When a known prop appears in a frame, preserve its exact @tag from Known props. Use that reference only for the named object, product, wardrobe item, tool, or set dressing, and do not force unrelated props into other frames.

Cast contract:
${storyboardCastPlanningRules}

Prompt and rendering policy:
${storyboardPromptPolicy(useStoryboardStyle)}
Apply this policy to every generated text field: prompt, beat, notes, analysis, and cast position/action/eyeline. Before returning JSON, remove redundant appearance/outfit descriptions of referenced characters from all of these fields while preserving exact @tags, visible/offscreen assignments, actions and blocking. Do not move unwanted descriptions from the prompt into cast metadata or notes.

Return this exact JSON shape:
{
  "sceneTitle": "short title",
  "analysis": "one concise sentence about screen direction and visual continuity",
  "frames": [
    {
      "number": 1,
      "shot": "CU, MS, WS, ECU, or EWS",
      "lens": "None, 8mm, 18mm, 35mm, 50mm, 85mm, or 120mm",
      "angle": "None, Macro, Low Angle, High Angle, Extreme High, Bird's Eye View, Extreme Low, Portrait, Profile, or Selfie",
      "beat": "story beat in one sentence",
      "prompt": "concise single-frame direction: exact character @tags, action/expression, blocking/depth, eyelines, framing and necessary setting/prop state; character references supply appearance and baseline wardrobe",
      "notes": "continuity note in one short phrase; for Director plans begin with CUT N and the keyframe phase",
      "cast": [{ "tag": "exact Known character tag without @", "visibility": "visible or offscreen", "position": "screen-left foreground, or outside frame", "action": "this character's action or pose", "eyeline": "direction and target tag, or empty if not relevant" }]
    }
  ]
}

${directorExpansionInstruction
    ? `Create at least the per-CUT keyframes listed above, targeting ${frameCount} storyboard frames. You may add a frame only when the visual logic clearly requires another distinct state, but do not reduce a listed multi-frame CUT to one frame. Preserve every CUT, keep multi-frame CUTS contiguous, and never exceed 35 frames.`
    : `Create ${frameCount} frames unless the scene absolutely requires fewer or more, with a hard limit of 35 frames.`}`;

  const result = await runTextLlm({
    prompt,
    systemPrompt: `You are NewtNode's senior storyboard director. Return only valid JSON.\n\n${storyboardReasoningSkill}`,
    falModel: storyboardFalModel,
    openAiModel: storyboardOpenAiModel,
    responseMimeType: "application/json",
    reasoningEffort: "high",
    route: "storyboard-plan"
  });

  const cost = estimateTextProcessingCost({ provider: result.provider, usage: result.usage });
  try {
    const plan = parseStoryboardPlanJson(result.text);
    const issues = [...storyboardPlanIssues(plan, directorShotList), ...storyboardCastPlanIssues(plan.frames, characters)];
    if (issues.length) throw new Error(`Storyboard plan needs correction: ${issues.join(" ")} Existing frames have been preserved.`);
    return { plan, cost, result };
  }
  catch (error) { error.cost = cost; error.llmResult = result; throw error; }
}

async function recordStoryboardLlmUsage({ result, cost }, body, mode) {
  if (!result) return;
  await appendHistory({
    id: randomUUID(), createdAt: new Date().toISOString(), mediaType: "text", modelName: result.model,
    provider: result.provider, endpoint: result.endpoint, mode, cost,
    usage: result.usage || result.usages, node: { id: body.nodeId, title: body.nodeTitle || "Storyboard" },
    project: { id: body.projectId, name: body.projectName || "Node workspace" },
    text: result.text
  });
}

function parseStoryboardPlanJson(text) {
  const raw = String(text || "").trim();
  if (!raw) throw new Error("Storyboard planner returned no text.");
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidate = fenced || raw;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  const jsonText = firstBrace >= 0 && lastBrace > firstBrace ? candidate.slice(firstBrace, lastBrace + 1) : candidate;
  try {
    return JSON.parse(jsonText);
  } catch (error) {
    return JSON.parse(repairStoryboardJsonText(jsonText));
  }
}

function repairStoryboardJsonText(text = "") {
  return String(text || "")
    .replace(/^\uFEFF/, "")
    .replace(/[“”]/g, "\"")
    .replace(/[‘’]/g, "'")
    .replace(/,\s*([}\]])/g, "$1")
    .replace(/[\u0000-\u0019]+/g, (match) => {
      if (/^[\n\r\t]+$/.test(match)) return match;
      return " ";
    });
}

function storyboardPlannerErrorMessage(error) {
  const message = String(error?.message || "");
  if (error instanceof SyntaxError || /JSON|double-quoted property|position \d+/i.test(message)) {
    return "Storyboard planner returned invalid planning data. Existing frames have been preserved; please try planning again.";
  }
  return message || "Storyboard planning failed.";
}

function normalizeStoryboardPlan(plan = {}, sceneDescription = "", requestedFrameCount = 6) {
  const fallback = fallbackStoryboardPlan(sceneDescription, requestedFrameCount);
  const frames = Array.isArray(plan.frames) ? plan.frames : [];
  const normalizedFrames = frames
    .slice(0, 35)
    .map((frame, index) => normalizeStoryboardPlanFrame(frame, index))
    .filter((frame) => frame.prompt);

  return {
    sceneTitle: String(plan.sceneTitle || fallback.sceneTitle || "Scene 1").trim().slice(0, 80),
    analysis: String(plan.analysis || fallback.analysis || "").trim().slice(0, 240),
    frames: normalizedFrames.length ? normalizedFrames : fallback.frames
  };
}

function normalizeStoryboardPlanFrame(frame = {}, index = 0) {
  return {
    number: Math.max(1, Number.parseInt(frame.number, 10) || index + 1),
    shot: normalizeChoice(String(frame.shot || "None"), ["None", "CU", "MS", "WS", "ECU", "EWS"], "None"),
    lens: normalizeChoice(String(frame.lens || "None"), ["None", "8mm", "18mm", "35mm", "50mm", "85mm", "120mm"], "None"),
    angle: normalizeChoice(String(frame.angle || "None"), ["None", "Macro", "Low Angle", "High Angle", "Dutch Angle", "Extreme High", "Bird's Eye View", "Extreme Low", "Portrait", "Profile", "Selfie"], "None"),
    beat: String(frame.beat || "").trim().slice(0, 240),
    prompt: String(frame.prompt || "").trim().slice(0, 1400),
    notes: String(frame.notes || "").trim().slice(0, 240),
    ...(Array.isArray(frame.cast) ? { cast: frame.cast } : {})
  };
}

function normalizeStoryboardQcResult(result = {}) {
  const issues = Array.isArray(result.issues)
    ? result.issues.map((issue) => String(issue || "").trim()).filter(Boolean).slice(0, 6)
    : [];
  const severity = normalizeChoice(String(result.severity || "").toLowerCase(), ["ok", "minor", "major"], issues.length ? "major" : "ok");
  const pass = result.pass !== false && severity !== "major";
  const correctionPrompt = String(result.correctionPrompt || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);

  return {
    pass,
    shouldRetry: !pass && severity === "major" && result.shouldRetry === true,
    severity,
    summary: String(result.summary || (pass ? "Frame passed storyboard QC." : "Frame needs correction.")).replace(/\s+/g, " ").trim().slice(0, 220),
    issues,
    correctionPrompt: correctionPrompt || (issues.length ? `Correct these storyboard problems: ${issues.join("; ")}.` : ""),
    ...(result.confidence ? { confidence: result.confidence, needsDetail: result.needsDetail, failureType: result.failureType } : {})
  };
}

function storyboardQcReviewPrompt({
  sceneDescription = "",
  framePrompt = "",
  frameNumber = 1,
  shot = "",
  angle = "",
  notes = "",
  useStoryboardStyle = true,
  adaptiveQc = false,
  qcMode = "deep",
  imageLabels = []
} = {}) {
  return `You are a professional storyboard supervisor reviewing one generated storyboard frame before it becomes a continuity reference.

Return strict JSON only. Do not include markdown fences.

Review goal:
- Pass the image if it is broadly usable and physically coherent.
- Fail only for clear storyboard-breaking problems or a missing explicitly required story beat.
- Do not fail for small style differences, minor line-art imperfections, or harmless model variation.
- ${qcMode === "balanced" ? "BALANCED PERFORMANCE REVIEW: Judge whether the intended story beat reads, not literal execution of every acting adjective. A readable smile, laugh or emotional beat need not have a particular intensity, exact eyebrow angle, gaze nuance, finger pose or micro-expression. Subtle performance, stronger aesthetic preferences or speculative left/right-hand anatomy are polish, not grounds to regenerate. Do not fail a single still for motion/timing that cannot be depicted in it. A clearly missing or opposite story action, or an unmistakably wrong hand/object assignment essential to the story, remains a real action/continuity failure. This tolerance also applies during higher-detail confirmation." : "DEEP PERFORMANCE REVIEW: Check explicit acting direction closely, including readable emotional nuance, gesture, gaze, expression intensity and specified hand/prop choreography. A clearly contradictory or omitted requested performance beat can be an action failure even when the broader story remains understandable. Use visible evidence; never invent requirements or claim certainty about an expression or movement a single still cannot establish."} Never invent requirements from reference images.
- ${useStoryboardStyle !== false ? "Fail obvious colored output, realistic black-and-white photographs, photorealistic grayscale renders, dense tonal realism or cluttered fully rendered backgrounds. Request a cleaner minimal black ink line drawing with simple gray blocking. Never fail a monochrome board for not matching the colors of its references or source prose, and never request those colors in a correction." : "Evaluate against the user's chosen custom style. Color and photographic rendering are allowed when that style calls for them; do not demand black-and-white line art."}

Current frame:
Frame ${frameNumber || 1}
Shot: ${shot || "Not specified"}
Angle/type: ${angle || "Not specified"}
Frame prompt:
${framePrompt || "No frame prompt provided."}

Scene continuity:
${sceneDescription || "No scene description provided."}

Frame notes:
${notes || "None"}

Prompt and rendering policy:
${storyboardPromptPolicy(useStoryboardStyle)}
In issues and correctionPrompt, identify referenced characters by exact @tags and their assigned sheets, not new physical descriptions or wardrobe/color catalogues. Request a match to the correct named sheet and fix only the failed action, blocking, identity assignment or rendering. Do not undo an explicit clothing interaction or story-state change just to restore the reference's baseline outfit.

Uploaded image order:
${imageLabels.length ? imageLabels.map((label, index) => `${index + 1}. ${label}`).join("\n") : "1. Generated frame to review"}
Use this uploaded order for review. Generation-reference numbers quoted inside the frame prompt describe the generator's original inputs, not the review images. Match original identities by their @tag labels.

Check for these problems:
1. Physical logic errors: floating objects, impossible contact points, impossible object placement, broken perspective, major anatomy failures.
Intentional camera expression is not broken perspective: honor requested Dutch roll, wide-angle enlargement, foreshortening, converging lines, long-lens compression, off-center framing, negative space and deliberate cropping. Camera roll tilts the whole scene coherently; it does not mean people are falling or the room has changed. Judge contact, anatomy and identity within that intended projection. Genuine impossible contact, duplicated limbs or displaced occupants remain failures. Never straighten a requested tilted horizon, recenter a deliberate composition, flatten perspective or widen a legitimate crop in a correction. Minimal line art does not require conventional eye-level framing. Missing aesthetic flair alone is optional polish, not a paid retry, in either Balanced or Deep QC.
2. Character orientation and side-of-room continuity: characters should remain on the correct side of the environment, preserve screen direction and eyelines, and not face the wrong way unless the prompt asks for it.
3. Spatial consistency: kitchen drawers, counters, doors, props, walls, and other environment details should belong to the room and not float or jump to impossible places.
4. Shot progression: judge the requested frame, not an invented camera move. Within a continuous CUT, the same scale/composition is valid when the action state changes or the camera remains locked. Between cuts, check a requested scale change is visible; matching close-ups of different speakers are valid. Do not force a tighter frame or new angle that contradicts the current prompt.
5. Background variety with continuity: different shots may share the same environment, but should not keep showing the exact same background from the exact same camera unless the prompt calls for a locked-off repeat.
6. Required story content: the visible action should match the frame prompt and should not omit required named characters or key props.
7. Rendering: apply the explicit rendering policy above, even if an old prompt or source reference describes a different look.
8. Cast audit: compare each visible tagged character against that tag's original identity sheet. Multiple views in a sheet are ONE person. Check for a duplicated person replacing another, blended faces or wardrobe, extra people, missing visible cast, and an offscreen person incorrectly shown. Compare the exact tag-to-position, foreground/background depth, action, prop ownership and eyeline assignments in FRAME CAST AND BLOCKING. A clearly wrong identity or swapped assignment is a major failure, not harmless variation. Do not require an offscreen person's face, or a visible face on a back view/foreground shoulder. Judge stylized line-art likeness by available distinctive features, not photographic detail. Original identity sheets outrank earlier frames; the current frame's camera-relative blocking outranks a prior shot's screen coordinates. Never require every character mentioned in the full scene to appear in this frame. A correction must name the affected @tags and their correct positions, without swapping their reference bindings.
9. Occupancy audit: use PHYSICAL STAGING, the previous image and spatial anchor to check the actual field of view, not only the declared visible cast. A listening partner must not vanish while their established seat/area remains visible. In a two-person table scene, a broad view of the same table cannot have an empty half where the other person still sits. An offscreen label alone does not excuse this. Pass a genuine tighter crop, reverse, insert, motivated opaque occlusion or explicit exit; a partial shoulder/hand/body is visible and need not show a face. A lens label alone is not evidence of reframing. Fail unexplained disappearing occupants as major continuity errors; preserve the intended camera and restore missing in-view people, rather than inventing an exit or forcing all scene characters into a legitimate single.
10. World-space and prop audit: independently compare occupied chairs, table edges and fixed landmarks with the establishing spatial anchor, not just screen-left/right or a previous frame that may have drifted. Compare the display face versus lid back, keyboard reach, hand-entry directions and near/far shoulders with the current before/after state. A claim of "same side" or a populated cast list is not proof of a physically possible camera view. The anchor wins for unchanged geography; explicit current movements and prop changes win over its older state. Inspect incidental visible props too, without requiring cropped-out props. Missing or ambiguous visual evidence warrants uncertainty, not an invented violation.
${framePrompt.includes(storyboardContinuityRules) ? "" : storyboardContinuityRules}

Return this exact JSON shape:
{
  "pass": true,
  "severity": "ok",
  "summary": "short reviewer note",
  "issues": [],
  "shouldRetry": false,
  "correctionPrompt": "short direct prompt addon for regeneration if failed"${adaptiveQc ? `,
  "confidence": "high",
  "needsDetail": false,
  "failureType": "none"` : ""}
}

Use severity "minor", pass true and shouldRetry false for optional polish; do not pay to regenerate it. A major failure must cite visible evidence that contradicts required staging, identity, story action, physical logic or the requested rendering. Only then set pass false, shouldRetry true and write correctionPrompt as direct image-generation instructions under 80 words.${adaptiveQc ? `
Choose failureType from none, polish, identity, missing_cast, spatial, action, prop, physical, rendering. Use none for a clean pass, polish for minor optional improvements, or the essential category for a major failure. confidence describes certainty in this verdict, not image quality. Set confidence to uncertain and needsDetail true when size, occlusion or ambiguity prevents verifying identities, anatomy or required action. Never guess a pass or fail from unreadable evidence. Keep summary and issues concise; no extended critique or restatement of the scene.` : ""}`;
}

async function reviewStoryboardFrameWithOpenAi({
  sourceUrl,
  previousFrameUrl = "",
  spatialAnchorUrl = "",
  sceneDescription = "",
  framePrompt = "",
  frameNumber = 1,
  shot = "",
  angle = "",
  notes = "",
  useStoryboardStyle = true,
  characterReferences = [],
  preparedInputs = null,
  adaptiveQc = false,
  qcMode = "deep",
  connection = null,
  reasoningEffort = "high"
} = {}) {
  const inputs = preparedInputs || [
    sourceUrl ? { url: sourceUrl, label: "Generated frame to review" } : null,
    ...storyboardQcCharacterInputs(characterReferences),
    previousFrameUrl ? { url: previousFrameUrl, label: "Previous approved frame for continuity" } : null,
    spatialAnchorUrl ? { url: spatialAnchorUrl, label: "Spatial anchor frame for room geography" } : null
  ].filter(Boolean);
  if (!inputs.length) return { qc: storyboardQcUnavailable("No readable image was available for QC."), cost: { amountUsd: 0, currency: "USD" } };
  const prompt = storyboardQcReviewPrompt({
    sceneDescription,
    framePrompt,
    frameNumber,
    shot,
    angle,
    notes,
    useStoryboardStyle,
    adaptiveQc,
    qcMode,
    imageLabels: inputs.map((item) => item.label)
  });
  const result = await runMediaDescriptionLlm({
    inputs,
    mediaType: "image",
    prompt,
    systemPrompt: "Return only valid JSON for storyboard quality control. Do not use markdown.",
    falModel: storyboardVisionFalModel,
    openAiModel: storyboardVisionOpenAiModel,
    responseMimeType: "application/json",
    reasoningEffort,
    connection,
    route: adaptiveQc ? "storyboard-qc-adaptive" : "storyboard-qc"
  });
  const cost = estimateTextProcessingCost({ provider: result.provider, helperUsages: result.usages, hasMainRequest: false });
  try { return { qc: normalizeStoryboardQcResult(parseStoryboardPlanJson(result.text)), cost, result }; }
  catch (error) { error.cost = cost; error.llmResult = result; throw error; }
}

function fallbackStoryboardPlan(sceneDescription = "", frameCount = 6) {
  const cleanScene = String(sceneDescription || "A clear cinematic scene").trim();
  const shots = ["WS", "MS", "CU", "MS", "CU", "WS", "OTS", "ECU", "EWS"];
  const beats = [
    "Establish the location, subjects, and screen direction.",
    "Move closer to show the main action and blocking.",
    "Isolate the key emotional or story detail.",
    "Show the response or next action while preserving eyelines.",
    "Use an insert only if it reveals new information.",
    "Resolve the moment with a wider contextual frame."
  ];
  return {
    sceneTitle: "Scene 1",
    analysis: "A simple continuity-safe sequence with clear screen direction and escalating visual information.",
    frames: Array.from({ length: Math.max(1, frameCount) }, (_item, index) => ({
      number: index + 1,
      shot: shots[index % shots.length] === "OTS" ? "MS" : shots[index % shots.length],
      lens: index === 0 ? "35mm" : "None",
      angle: "None",
      beat: beats[index % beats.length],
      prompt: `${beats[index % beats.length]} Single storyboard frame for: ${cleanScene}. Keep characters off-camera gaze unless explicitly described. Preserve screen direction, blocking, silhouette, eyeline, and continuity.`,
      notes: "Continuity-safe fallback frame"
    }))
  };
}

function storyboardExportFrameExtension(fileName = "") {
  const extension = path.extname(fileName).toLowerCase();
  if ([".png", ".jpg", ".jpeg"].includes(extension)) return extension === ".jpeg" ? ".jpg" : extension;
  return extension || ".png";
}

async function storyboardExportDescriptions({ sceneName = "Storyboard", sceneDescription = "", frames = [] } = {}) {
  const fallback = frames.map(storyboardFrameDescriptionFallback);
  if (!activeLlmProvider()) return fallback;

  try {
    const frameText = frames.map((frame, index) => [
      `Frame ${index + 1}`,
      frame.description ? `Description: ${frame.description}` : "",
      frame.beat ? `Beat: ${frame.beat}` : "",
      frame.prompt ? `Prompt: ${frame.prompt}` : "",
      frame.notes ? `Continuity note: ${frame.notes}` : "",
      [frame.shot, frame.lens, frame.angle].filter(Boolean).join(", ")
    ].filter(Boolean).join("\n")).join("\n\n");
    const result = await runTextLlm({
      falModel: storyboardFalModel,
      openAiModel: storyboardOpenAiModel,
      responseMimeType: "application/json",
      reasoningEffort: "high",
      route: "storyboard-export-captions",
      prompt: `Create concise production-board descriptions as strict JSON only. Do not include markdown fences.

Scene: ${sceneName}
Scene brief: ${sceneDescription || "None"}

Frames:
${frameText}

Return this exact JSON shape:
{
  "descriptions": [
    "one complete production-board caption for frame 1, 6 to 10 words"
  ]
}

Descriptions must be in the same order as the frames. Keep each caption short, complete, readable, and useful below a storyboard panel. Each caption must be a finished sentence or finished noun phrase. Never end with an article, preposition, conjunction, adjective, or unfinished phrase.`
    });
    const parsed = parseStoryboardPlanJson(result.text);
    const descriptions = Array.isArray(parsed.descriptions) ? parsed.descriptions : [];
    return frames.map((frame, index) => {
      const rawGenerated = String(descriptions[index] || "").trim();
      const generated = cleanStoryboardDescription(rawGenerated);
      if (generated && !storyboardCaptionLooksIncomplete(rawGenerated) && !storyboardCaptionLooksIncomplete(generated)) return generated;
      return fallback[index] || storyboardFrameDescriptionFallback(frame);
    });
  } catch (error) {
    console.warn("Storyboard PDF descriptions used fallback:", error.message);
    return fallback;
  }
}

async function storyboardExportVisualDescriptions({ sceneName = "Storyboard", sceneDescription = "", frames = [] } = {}) {
  const fallback = frames.map(storyboardFrameDescriptionFallback);
  if (!activeLlmProvider()) return fallback;

  const descriptions = [...fallback];
  const batchSize = 4;

  for (let batchStart = 0; batchStart < frames.length; batchStart += batchSize) {
    const batch = frames.slice(batchStart, batchStart + batchSize);
    const prompt = `Write concise storyboard PDF captions from the attached frame images as strict JSON only. Do not include markdown fences.

Scene: ${sceneName}
Scene brief: ${sceneDescription || "None"}

Return this exact JSON shape:
{
  "descriptions": [
    "one complete caption for the first attached frame, 6 to 12 words"
  ]
}

Rules:
- Descriptions must be in the same order as the attached frames.
- Describe the visible action, subject, or story beat in each image.
- Keep each caption short, complete, readable, and useful below a storyboard panel.
- Do not mention file names, model names, image IDs, generated images, placeholders, or frame numbers.
- Never end with an article, preposition, conjunction, adjective, or unfinished phrase.`;
    const readableFrames = [];

    for (const [offset, frame] of batch.entries()) {
      try {
        const asset = await readLocalAsset(frame.sourceUrl);
        if (!String(asset.mimeType || "").startsWith("image/")) continue;
        readableFrames.push({
          frame,
          index: batchStart + offset,
          url: frame.sourceUrl,
          label: `Frame ${batchStart + offset + 1}`
        });
      } catch (error) {
        console.warn(`Storyboard visual caption skipped frame ${batchStart + offset + 1}:`, error.message);
      }
    }

    if (!readableFrames.length) continue;

    try {
      const result = await runMediaDescriptionLlm({
        inputs: readableFrames,
        mediaType: "image",
        prompt,
        systemPrompt: "Return only valid JSON with concise production-board captions in the supplied frame order.",
        falModel: storyboardVisionFalModel,
        openAiModel: storyboardVisionOpenAiModel,
        responseMimeType: "application/json",
        reasoningEffort: "high",
        route: "storyboard-export-visual-captions"
      });
      const parsed = parseStoryboardPlanJson(result.text);
      const generatedDescriptions = Array.isArray(parsed.descriptions) ? parsed.descriptions : [];
      readableFrames.forEach(({ index }, localIndex) => {
        const rawGenerated = String(generatedDescriptions[localIndex] || "").trim();
        const generated = cleanStoryboardDescription(rawGenerated);
        if (generated && !storyboardCaptionLooksIncomplete(rawGenerated) && !storyboardCaptionLooksIncomplete(generated)) {
          descriptions[index] = generated;
        }
      });
    } catch (error) {
      console.warn("Storyboard visual PDF descriptions used fallback:", error.message);
    }
  }

  return descriptions;
}

function storyboardFrameDescriptionFallback(frame = {}) {
  return cleanStoryboardDescription(frame.description || frame.beat || frame.prompt || frame.notes || "Storyboard frame.");
}

function cleanStoryboardDescription(value = "") {
  const text = String(value || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  return conciseStoryboardCaption(text);
}

function conciseStoryboardCaption(value = "", { maxWords = 20, maxChars = 145 } = {}) {
  const words = String(value || "").split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const truncatedByWords = words.length > maxWords;
  let caption = words.slice(0, maxWords).join(" ");
  const truncatedByChars = caption.length > maxChars;
  if (truncatedByChars) {
    const clipped = caption.slice(0, maxChars).trim();
    caption = clipped.includes(" ") ? clipped.slice(0, clipped.lastIndexOf(" ")).trim() : clipped;
  }
  if (truncatedByWords || truncatedByChars) {
    caption = removeDanglingCaptionEnding(caption);
    return caption ? `${caption}...` : "";
  }
  caption = removeDanglingCaptionEnding(caption);
  if (!caption) return "";
  return /[.!?…]$/.test(caption) ? caption : `${caption}.`;
}

function removeDanglingCaptionEnding(value = "") {
  let caption = String(value || "").trim().replace(/[,:;–-]+$/g, "").trim();
  const dangling = new Set([
    "a",
    "an",
    "and",
    "as",
    "at",
    "by",
    "for",
    "from",
    "in",
    "into",
    "of",
    "on",
    "or",
    "the",
    "to",
    "with",
    "within",
    "upcoming",
    "developing",
    "intended",
    "energetic",
    "complex",
    "minimalist",
    "overall"
  ]);
  let words = caption.split(/\s+/).filter(Boolean);
  while (words.length > 1 && dangling.has(words[words.length - 1].toLowerCase().replace(/[^\w]+$/g, ""))) {
    words = words.slice(0, -1);
  }
  caption = words.join(" ").trim();
  return caption.replace(/[,:;–-]+$/g, "").trim();
}

function storyboardCaptionLooksIncomplete(value = "") {
  const caption = String(value || "").trim();
  if (!caption) return true;
  if (/[.!?…]$/.test(caption)) return false;
  const lower = caption.toLowerCase().replace(/[^\w\s-]+$/g, "");
  const words = lower.split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] || "";
  if (/\b(generated\s+(image|video)|unique\s+id|file\s*name|filename|placeholder)\b/.test(lower)) return true;
  if (/^frame\s+\d+$/.test(lower)) return true;
  const weakEndings = new Set([
    "a",
    "an",
    "and",
    "as",
    "at",
    "by",
    "for",
    "from",
    "in",
    "into",
    "of",
    "on",
    "or",
    "the",
    "to",
    "with",
    "within",
    "upcoming",
    "developing",
    "intended",
    "energetic",
    "complex",
    "minimalist",
    "overall"
  ]);
  if (weakEndings.has(last)) return true;
  if (/\b(awaiting|pending|requiring|needing)\s+[\w-]+$/.test(lower)) return true;
  if (/\b(ready|soon|yet)\s+(for|to|be)\s+[\w-]*$/.test(lower)) return true;
  if (/\b(to\s+be|will\s+be|can\s+be|should\s+be)\s+[\w-]*$/.test(lower)) return true;
  return /\b(featuring|showcasing|suggesting|offering|highlighting|presented as|focusing on|designed to|conveying|revealing|capturing|illustrating)\s+(a|an|the)?\s*\w{0,16}$/.test(lower);
}

async function createStoryboardPdf({ title = "Storyboard", sceneDescription = "", aspectRatio = "16:9", frames = [] } = {}) {
  const pdf = new SimplePdfDocument();
  const normalizedAspectRatio = normalizeStoryboardAspectRatio(aspectRatio);
  const layout = storyboardPdfLayoutForAspect(normalizedAspectRatio);
  const pageWidth = 1152;
  const pageHeight = 648;
  const marginX = 30;
  const contentTop = pageHeight - 30;
  const contentBottom = 30;
  const panelLayout = storyboardPdfPanelLayout({
    pageWidth,
    pageHeight,
    marginX,
    contentTop,
    contentBottom,
    aspectRatio: normalizedAspectRatio,
    layout
  });
  const framesPerPage = layout.rows * layout.cols;
  const pdfImages = await Promise.all(frames.map(async (frame) => {
    try {
      return await readPdfImage(frame.filePath);
    } catch (error) {
      console.warn(`Storyboard PDF skipped image ${frame.fileName}:`, error.message);
      return null;
    }
  }));

  for (let pageStart = 0; pageStart < frames.length; pageStart += framesPerPage) {
    const pageFrames = frames.slice(pageStart, pageStart + framesPerPage);
    const pageImages = pdfImages.slice(pageStart, pageStart + framesPerPage);
    const ops = [];
    const xobjects = {};
    const pageNumber = Math.floor(pageStart / framesPerPage) + 1;
    addPdfRect(ops, 0, 0, pageWidth, pageHeight, { fill: [0.949, 0.949, 0.949] });

    pageFrames.forEach((frame, index) => {
      const row = Math.floor(index / layout.cols);
      const col = index % layout.cols;
      const x = panelLayout.startX + col * (panelLayout.panelWidth + layout.gapX);
      const imageTop = panelLayout.startTop - row * (panelLayout.panelHeight + layout.captionHeight + layout.rowGap);
      const imageY = imageTop - panelLayout.panelHeight;
      const image = pageImages[index];

      if (image) {
        const imageName = `Im${pageStart + index + 1}`;
        const imageObjectId = pdf.addImage(image);
        xobjects[imageName] = imageObjectId;
        const fit = fitPdfRect(image.width, image.height, panelLayout.panelWidth, panelLayout.panelHeight);
        const drawX = x + (panelLayout.panelWidth - fit.width) / 2;
        const drawY = imageY + (panelLayout.panelHeight - fit.height) / 2;
        addPdfRect(ops, x, imageY, panelLayout.panelWidth, panelLayout.panelHeight, { fill: [1, 1, 1] });
        ops.push(`q ${formatPdfNumber(fit.width)} 0 0 ${formatPdfNumber(fit.height)} ${formatPdfNumber(drawX)} ${formatPdfNumber(drawY)} cm /${imageName} Do Q`);
      } else {
        addPdfRect(ops, x, imageY, panelLayout.panelWidth, panelLayout.panelHeight, { fill: [1, 1, 1] });
        addPdfText(ops, x + 16, imageY + panelLayout.panelHeight / 2, "Image unavailable", 10);
      }

      addPdfRect(ops, x, imageY, panelLayout.panelWidth, panelLayout.panelHeight, { stroke: [0.02, 0.02, 0.02], width: 1.8 });
      const numberColumnWidth = Math.min(28, Math.max(21, panelLayout.panelWidth * 0.08));
      addPdfText(ops, x + 1, imageY - 16, String(pageStart + index + 1).padStart(2, "0"), 10.8, true, [0.06, 0.06, 0.06]);
      addPdfLine(ops, x + numberColumnWidth - 5, imageY - 19, x + numberColumnWidth - 5, imageY - layout.captionHeight + 6, { width: 0.45, color: [0.68, 0.68, 0.68] });

      const caption = String(frame.description || storyboardFrameDescriptionFallback(frame)).replace(/@([A-Za-z][\w-]*)/g, "$1");
      addWrappedPdfText(ops, x + numberColumnWidth, imageY - 16, caption, {
        width: panelLayout.panelWidth - numberColumnWidth - 8,
        height: layout.captionHeight - 10,
        fontSize: 10.2,
        minFontSize: 7.2,
        lineHeightRatio: 1.08
      });
    });

    addPdfText(ops, pageWidth - marginX - 8, 12, String(pageNumber), 9, false, [0.36, 0.36, 0.36]);
    pdf.addPage({ width: pageWidth, height: pageHeight, content: ops.join("\n"), xobjects });
  }

  return pdf.render();
}

function normalizeStoryboardAspectRatio(value) {
  const ratio = String(value || "16:9").match(/\d+:\d+/)?.[0] || "16:9";
  return normalizeChoice(ratio, storyboardAspectRatioOptions, "16:9");
}

function storyboardPdfLayoutForAspect(aspectRatio) {
  return storyboardBoardGridForAspect(normalizeStoryboardAspectRatio(aspectRatio));
}

function storyboardPdfPanelLayout({ pageWidth, pageHeight, marginX, contentTop, contentBottom, aspectRatio, layout }) {
  const availableWidth = pageWidth - marginX * 2;
  const availableHeight = contentTop - contentBottom;
  const ratio = aspectRatioNumber(aspectRatio);
  const widthByColumns = (availableWidth - layout.gapX * (layout.cols - 1)) / layout.cols;
  const heightByRows = (availableHeight - layout.rowGap * (layout.rows - 1) - layout.captionHeight * layout.rows) / layout.rows;
  const panelWidth = Math.max(1, Math.min(widthByColumns, heightByRows * ratio));
  const panelHeight = Math.max(1, panelWidth / ratio);
  const gridWidth = panelWidth * layout.cols + layout.gapX * (layout.cols - 1);
  const gridHeight = panelHeight * layout.rows + layout.captionHeight * layout.rows + layout.rowGap * (layout.rows - 1);

  return {
    panelWidth,
    panelHeight,
    startX: marginX + Math.max(0, (availableWidth - gridWidth) / 2),
    startTop: contentTop - Math.max(0, (availableHeight - gridHeight) / 2)
  };
}

function fitPdfRect(width, height, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / Math.max(1, width), maxHeight / Math.max(1, height));
  return {
    width: width * scale,
    height: height * scale
  };
}

function addPdfText(ops, x, y, text, size = 10, bold = false, color = [0, 0, 0]) {
  addPdfTextColor(ops, x, y, text, size, bold, color);
}

function addWrappedPdfText(ops, x, y, text, { width, height, fontSize = 10, minFontSize = 8, lineHeightRatio = 1.15, bold = false, color = [0, 0, 0] } = {}) {
  const normalizedText = String(text || "").trim();
  if (!normalizedText) return;

  const fontSteps = [];
  for (let size = fontSize; size >= minFontSize; size -= 0.35) {
    fontSteps.push(Number(size.toFixed(2)));
  }
  if (!fontSteps.includes(minFontSize)) fontSteps.push(minFontSize);

  let selected = null;
  for (const size of fontSteps) {
    const lineHeight = Math.max(8, size * lineHeightRatio);
    const maxLines = Math.max(1, Math.floor(height / lineHeight));
    const lines = wrapPdfText(normalizedText, pdfTextMaxCharsForWidth(width, size));
    selected = { size, lineHeight, maxLines, lines };
    if (lines.length <= maxLines) break;
  }

  const visibleLines = selected.lines.slice(0, selected.maxLines);
  if (selected.lines.length > selected.maxLines && visibleLines.length) {
    visibleLines[visibleLines.length - 1] = ellipsizePdfText(visibleLines[visibleLines.length - 1], pdfTextMaxCharsForWidth(width, selected.size));
  }

  visibleLines.forEach((line, lineIndex) => {
    addPdfText(ops, x, y - lineIndex * selected.lineHeight, line, selected.size, bold, color);
  });
}

function addPdfTextColor(ops, x, y, text, size = 10, bold = false, color = [0, 0, 0]) {
  const font = bold ? "/F2" : "/F1";
  ops.push(`${formatPdfColor(color)} rg`);
  ops.push(`BT ${font} ${formatPdfNumber(size)} Tf ${formatPdfNumber(x)} ${formatPdfNumber(y)} Td (${escapePdfText(text)}) Tj ET`);
}

function addPdfRect(ops, x, y, width, height, { fill = null, stroke = null, lineWidth = 1, width: strokeWidth = null } = {}) {
  if (fill) ops.push(`${formatPdfColor(fill)} rg`);
  if (stroke) ops.push(`${formatPdfColor(stroke)} RG ${formatPdfNumber(strokeWidth || lineWidth)} w`);
  ops.push(`${formatPdfNumber(x)} ${formatPdfNumber(y)} ${formatPdfNumber(width)} ${formatPdfNumber(height)} re ${fill && stroke ? "B" : fill ? "f" : "S"}`);
}

function addPdfLine(ops, x1, y1, x2, y2, { color = [0, 0, 0], width = 1 } = {}) {
  ops.push(`${formatPdfColor(color)} RG ${formatPdfNumber(width)} w`);
  ops.push(`${formatPdfNumber(x1)} ${formatPdfNumber(y1)} m ${formatPdfNumber(x2)} ${formatPdfNumber(y2)} l S`);
}

function wrapPdfText(text = "", maxChars = 64) {
  const safeMaxChars = Math.max(8, Math.floor(maxChars));
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const wordParts = splitLongPdfWord(word, safeMaxChars);
    for (const part of wordParts) {
      const next = line ? `${line} ${part}` : part;
      if (next.length > safeMaxChars && line) {
        lines.push(line);
        line = part;
      } else {
        line = next;
      }
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function splitLongPdfWord(word, maxChars) {
  const value = String(word || "");
  if (value.length <= maxChars) return [value];
  const chunks = [];
  for (let index = 0; index < value.length; index += maxChars) {
    chunks.push(value.slice(index, index + maxChars));
  }
  return chunks;
}

function pdfTextMaxCharsForWidth(width, fontSize) {
  return Math.max(8, Math.floor(Number(width || 0) / Math.max(4.2, Number(fontSize || 10) * 0.52)));
}

function ellipsizePdfText(text, maxChars) {
  const value = String(text || "");
  if (value.length <= maxChars || maxChars <= 3) return value;
  return `${value.slice(0, maxChars - 3).trimEnd()}...`;
}

function escapePdfText(value = "") {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function formatPdfNumber(value) {
  return Number(value).toFixed(2).replace(/\.?0+$/, "");
}

function formatPdfColor(color = [0, 0, 0]) {
  return color.map((channel) => formatPdfNumber(Math.max(0, Math.min(1, Number(channel) || 0)))).join(" ");
}

class SimplePdfDocument {
  constructor() {
    this.objects = [];
    this.catalogId = this.reserveObject();
    this.pagesId = this.reserveObject();
    this.fontId = this.addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    this.boldFontId = this.addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
    this.pageIds = [];
  }

  reserveObject() {
    this.objects.push(null);
    return this.objects.length;
  }

  addObject(content) {
    this.objects.push(Buffer.isBuffer(content) ? content : Buffer.from(String(content)));
    return this.objects.length;
  }

  setObject(id, content) {
    this.objects[id - 1] = Buffer.isBuffer(content) ? content : Buffer.from(String(content));
  }

  addImage(image) {
    const stream = Buffer.concat([
      Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${image.filter} /Length ${image.data.length} >>\nstream\n`),
      image.data,
      Buffer.from("\nendstream")
    ]);
    return this.addObject(stream);
  }

  addPage({ width, height, content, xobjects = {} }) {
    const contentBuffer = Buffer.from(content);
    const contentId = this.addObject(Buffer.concat([
      Buffer.from(`<< /Length ${contentBuffer.length} >>\nstream\n`),
      contentBuffer,
      Buffer.from("\nendstream")
    ]));
    const xobjectEntries = Object.entries(xobjects).map(([name, id]) => `/${name} ${id} 0 R`).join(" ");
    const pageId = this.addObject(`<< /Type /Page /Parent ${this.pagesId} 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 ${this.fontId} 0 R /F2 ${this.boldFontId} 0 R >> ${xobjectEntries ? `/XObject << ${xobjectEntries} >>` : ""} >> /Contents ${contentId} 0 R >>`);
    this.pageIds.push(pageId);
    return pageId;
  }

  render() {
    this.setObject(this.pagesId, `<< /Type /Pages /Kids [${this.pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${this.pageIds.length} >>`);
    this.setObject(this.catalogId, `<< /Type /Catalog /Pages ${this.pagesId} 0 R >>`);
    const chunks = [Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "binary")];
    const offsets = [0];
    this.objects.forEach((content, index) => {
      offsets.push(Buffer.concat(chunks).length);
      chunks.push(Buffer.from(`${index + 1} 0 obj\n`));
      chunks.push(content || Buffer.from(""));
      chunks.push(Buffer.from("\nendobj\n"));
    });
    const xrefOffset = Buffer.concat(chunks).length;
    chunks.push(Buffer.from(`xref\n0 ${this.objects.length + 1}\n0000000000 65535 f \n`));
    offsets.slice(1).forEach((offset) => {
      chunks.push(Buffer.from(`${String(offset).padStart(10, "0")} 00000 n \n`));
    });
    chunks.push(Buffer.from(`trailer\n<< /Size ${this.objects.length + 1} /Root ${this.catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));
    return Buffer.concat(chunks);
  }
}

async function readPdfImage(filePath) {
  const buffer = await readFile(filePath);
  if (isJpegBuffer(buffer)) {
    const size = jpegSize(buffer);
    return {
      width: size.width,
      height: size.height,
      filter: "DCTDecode",
      data: buffer
    };
  }

  if (isPngBuffer(buffer)) {
    const image = pngToRgb(buffer);
    return {
      width: image.width,
      height: image.height,
      filter: "FlateDecode",
      data: deflateSync(image.rgb)
    };
  }

  throw new Error("Only PNG and JPEG frames are supported in the PDF export.");
}

function isJpegBuffer(buffer) {
  return buffer[0] === 0xff && buffer[1] === 0xd8;
}

function jpegSize(buffer) {
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) break;
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7)
      };
    }
    offset += 2 + length;
  }
  throw new Error("Could not read JPEG size.");
}

function isPngBuffer(buffer) {
  return buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}

function pngToRgb(buffer) {
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let palette = null;
  const idat = [];

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.slice(offset + 4, offset + 8).toString("ascii");
    const data = buffer.slice(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "PLTE") {
      palette = data;
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }

  if (bitDepth !== 8) throw new Error("Only 8-bit PNG frames are supported in the PDF export.");
  const channels = pngChannelsForColorType(colorType);
  const inflated = inflateSync(Buffer.concat(idat));
  const rows = unfilterPngRows(inflated, width, height, channels);
  const rgb = Buffer.alloc(width * height * 3);
  let target = 0;

  for (let i = 0; i < rows.length; i += channels) {
    if (colorType === 0) {
      const gray = rows[i];
      rgb[target++] = gray;
      rgb[target++] = gray;
      rgb[target++] = gray;
    } else if (colorType === 2) {
      rgb[target++] = rows[i];
      rgb[target++] = rows[i + 1];
      rgb[target++] = rows[i + 2];
    } else if (colorType === 3) {
      if (!palette) throw new Error("Indexed PNG frame is missing a palette.");
      const paletteIndex = rows[i] * 3;
      rgb[target++] = palette[paletteIndex] ?? 255;
      rgb[target++] = palette[paletteIndex + 1] ?? 255;
      rgb[target++] = palette[paletteIndex + 2] ?? 255;
    } else if (colorType === 4) {
      const alpha = rows[i + 1] / 255;
      const gray = Math.round(rows[i] * alpha + 255 * (1 - alpha));
      rgb[target++] = gray;
      rgb[target++] = gray;
      rgb[target++] = gray;
    } else if (colorType === 6) {
      const alpha = rows[i + 3] / 255;
      rgb[target++] = Math.round(rows[i] * alpha + 255 * (1 - alpha));
      rgb[target++] = Math.round(rows[i + 1] * alpha + 255 * (1 - alpha));
      rgb[target++] = Math.round(rows[i + 2] * alpha + 255 * (1 - alpha));
    }
  }

  return { width, height, rgb };
}

function pngChannelsForColorType(colorType) {
  if (colorType === 0) return 1;
  if (colorType === 2) return 3;
  if (colorType === 3) return 1;
  if (colorType === 4) return 2;
  if (colorType === 6) return 4;
  throw new Error("Unsupported PNG color type.");
}

function unfilterPngRows(data, width, height, channels) {
  const rowLength = width * channels;
  const output = Buffer.alloc(rowLength * height);
  let inputOffset = 0;

  for (let row = 0; row < height; row += 1) {
    const filter = data[inputOffset++];
    const rowStart = row * rowLength;
    for (let col = 0; col < rowLength; col += 1) {
      const raw = data[inputOffset++];
      const left = col >= channels ? output[rowStart + col - channels] : 0;
      const up = row > 0 ? output[rowStart - rowLength + col] : 0;
      const upLeft = row > 0 && col >= channels ? output[rowStart - rowLength + col - channels] : 0;
      let value = raw;
      if (filter === 1) value = raw + left;
      else if (filter === 2) value = raw + up;
      else if (filter === 3) value = raw + Math.floor((left + up) / 2);
      else if (filter === 4) value = raw + paethPredictor(left, up, upLeft);
      else if (filter !== 0) throw new Error("Unsupported PNG filter.");
      output[rowStart + col] = value & 0xff;
    }
  }

  return output;
}

function paethPredictor(left, up, upLeft) {
  const p = left + up - upLeft;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - up);
  const pc = Math.abs(p - upLeft);
  if (pa <= pb && pa <= pc) return left;
  if (pb <= pc) return up;
  return upLeft;
}

async function generateGeminiImageWithRetries({ model, parts, imageConfig }) {
  const maxAttempts = 3;
  let lastText = "";
  let lastRaw = null;
  let lastFinishReason = "";

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GOOGLE_API_KEY
      },
      body: JSON.stringify({
        contents: [
          {
            parts
          }
        ],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig,
          thinkingConfig: nanoBananaProThinkingConfig
        }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw httpError(response.status, data?.error?.message || "Image generation failed.", { raw: data });
    }

    const parsed = extractGeminiImageData(data);
    if (parsed.inlineData?.data) {
      return {
        ...parsed,
        attempts: attempt
      };
    }

    lastText = parsed.text;
    lastRaw = data;
    lastFinishReason = parsed.finishReason;

    if (attempt < maxAttempts) {
      await delay(900 * attempt);
    }
  }

  const finishReason = lastFinishReason ? ` Finish reason: ${lastFinishReason}.` : "";
  throw httpError(502, `Gemini returned no image data after ${maxAttempts} attempts.${finishReason}`, {
    text: lastText,
    raw: lastRaw
  });
}

function extractGeminiImageData(data) {
  const candidate = data?.candidates?.[0] || {};
  const responseParts = candidate?.content?.parts || [];
  const text = responseParts.find((part) => part.text)?.text || "";
  const imagePart = responseParts.find((part) => part.inlineData?.data || part.inline_data?.data);
  const inlineData = imagePart?.inlineData || imagePart?.inline_data;

  return {
    text,
    inlineData,
    finishReason: candidate.finishReason || candidate.finish_reason || "",
    raw: data
  };
}

async function generateFalNanoBananaPro({ prompt, imagePromptUrls, imagePromptLabels, aspectRatio, resolution }) {
  const imageInputs = [];

  for (const [index, imagePromptUrl] of imagePromptUrls.entries()) {
    const asset = await readLocalAsset(imagePromptUrl);
    if (!asset.mimeType.startsWith("image/")) continue;
    imageInputs.push({
      ...asset,
      label: cleanImagePromptLabel(imagePromptLabels[index])
    });
  }

  const baseEndpoint = falNanoBananaProEndpoint.replace(/\/edit$/i, "");
  const endpoint = imageInputs.length ? `${baseEndpoint}/edit` : baseEndpoint;
  const normalizedResolution = normalizeGeminiImageSize(resolution);
  const input = {
    prompt: promptWithReferenceLabels(prompt, imageInputs),
    num_images: 1,
    aspect_ratio: normalizeImageAspectRatioForProvider(aspectRatio, "fal-nano-banana-pro"),
    output_format: "png",
    resolution: normalizedResolution,
    sync_mode: false
  };

  if (imageInputs.length) {
    input.image_urls = await Promise.all(imageInputs.slice(0, 14).map((image, index) => uploadImageInputToFal(image, index)));
  }

  const result = await subscribeFal(endpoint, { input, logs: true });
  const remoteImage = firstFalImageResult(result?.data);

  if (!remoteImage?.url) {
    throw new Error("Fal returned no Nano Banana Pro image URL.");
  }

  return {
    endpoint,
    remoteImage,
    resolution: normalizedResolution,
    thinkingLevel: nanoBananaProFalThinkingMode,
    submittedPrompt: input.prompt,
    description: result?.data?.description || result?.data?.text || ""
  };
}

function httpError(status, message, extra = {}) {
  return Object.assign(new Error(publicErrorDetail(message) || "Request failed."), {
    status,
    ...extra
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateFalOpenAiImage2({ model, background, prompt, imagePromptUrls, imagePromptLabels, aspectRatio, resolution, quality, planningEffort, editMaskDataUrl }) {
  const imageInputs = [];

  for (const [index, imagePromptUrl] of imagePromptUrls.entries()) {
    const asset = await readLocalAsset(imagePromptUrl);
    if (!asset.mimeType.startsWith("image/")) continue;
    imageInputs.push({
      ...asset,
      label: cleanImagePromptLabel(imagePromptLabels[index])
    });
  }

  const editMaskInput = editMaskDataUrl ? imageDataUrlAsset(editMaskDataUrl, "character-wardrobe-mask.png") : null;
  return generateFalOpenAiImage2FromInputs({ model, background, prompt, imageInputs, aspectRatio, resolution, quality, planningEffort, editMaskInput });
}

async function generateOpenAiImage2FromInputs(options) {
  if (atlasMediaEnabled()) return atlasMedia.image({ model: imageModelNames.openAiImage2, ...options }, String(process.env.ATLAS_API_KEY || "").trim());
  const provider = resolveFalKreaProvider({
    falKey: process.env.FAL_KEY,
    kreaKey: process.env.KREA_API_KEY
  });
  if (provider === "fal") return generateFalOpenAiImage2FromInputs(options);
  if (provider === "krea") return generateKreaOpenAiImage2FromInputs(options);
  throw httpError(400, "OpenAI Image 2 needs an enabled Fal or Krea API key in Settings.");
}

async function generateKreaOpenAiImage2FromInputs({
  prompt,
  imageInputs = [],
  aspectRatio,
  resolution,
  quality: requestedQuality
}) {
  const kreaApiKey = String(process.env.KREA_API_KEY || "").trim();
  if (!kreaApiKey) {
    throw httpError(400, "Krea is disabled or its API key is missing in Settings.");
  }
  const modelName = imageModelNames.openAiImage2;
  const endpoint = kreaEndpointForModel("image", modelName);
  const quality = normalizeOpenAiImage2Quality(requestedQuality);
  const submittedPrompt = promptWithReferenceLabels(prompt, imageInputs);
  const referenceUrls = await Promise.all(imageInputs.slice(0, 10).map((image, index) => {
    const extension = extensionForMime(image.mimeType);
    return uploadAssetBufferToKrea({
      fileName: image.fileName || `reference-${index + 1}${extension}`,
      buffer: image.buffer,
      mimeType: image.mimeType
    }, kreaApiKey);
  }));
  const normalizedResolution = normalizeKreaImageResolution(modelName, resolution);
  const input = buildKreaImageInput({
    modelName,
    prompt: submittedPrompt,
    referenceUrls,
    aspectRatio,
    resolution: normalizedResolution,
    quality
  });
  const result = await runKreaGeneration({ endpoint, input, label: modelName, apiKey: kreaApiKey });
  const remoteUrl = extractKreaJobResultUrl(result.job);
  if (!remoteUrl) {
    throw httpError(502, "Krea completed OpenAI Image 2 but returned no image URL.", { body: result.job });
  }

  return {
    endpoint,
    remoteImage: {
      url: remoteUrl,
      content_type: "image/png",
      file_name: "openai-image-2.png"
    },
    size: normalizeOpenAiImageSize({ aspectRatio, resolution: normalizedResolution }),
    quality,
    submittedPrompt,
    resultText: "",
    provider: "Krea"
  };
}

async function generateFalOpenAiImage2FromInputs({ model = imageModelNames.openAiImage2, background, prompt, imageInputs = [], aspectRatio, resolution, quality: requestedQuality, planningEffort = "high", editMaskInput = null }) {
  const size = normalizeOpenAiImageSize({ aspectRatio, resolution });
  const isImage26 = isOpenAiImage26Model(model);
  if (editMaskInput && !imageInputs.length) throw httpError(400, "An edit mask needs a reference image.");
  if (editMaskInput) editMaskInput = await normalizeOpenAiEditMask(editMaskInput, imageInputs[0]);
  const quality = isImage26 ? normalizeOpenAiImage26Quality(requestedQuality, "fal") : normalizeOpenAiImage2Quality(requestedQuality);
  const submittedPrompt = promptWithReferenceLabels(prompt, imageInputs);
  if (isImage26) buildOpenAiImage26FalRequest({ model, prompt: submittedPrompt, size, quality, background, planningEffort,
    imageUrls: imageInputs.map(() => "reference"), maskUrl: editMaskInput ? "mask" : undefined });
  let endpoint = imageInputs.length ? "openai/gpt-image-2/edit" : "openai/gpt-image-2";
  let input = {
    prompt: submittedPrompt,
    image_size: openAiSizeToFalImageSize(size),
    quality,
    num_images: 1,
    output_format: "png",
    sync_mode: false
  };

  if (imageInputs.length) {
    input.image_urls = await Promise.all(imageInputs.slice(0, 16).map((image, index) => uploadImageInputToFal(image, index)));
    if (editMaskInput) input.mask_url = await uploadImageInputToFal(isImage26 ? await openAiImage26Mask(editMaskInput) : editMaskInput, imageInputs.length);
  }

  if (isImage26) {
    ({ endpoint, input } = buildOpenAiImage26FalRequest({ model, prompt: submittedPrompt, size, quality,
      imageUrls: input.image_urls || [], maskUrl: input.mask_url, background, planningEffort }));
  }
  const result = await subscribeFal(endpoint, { input, logs: true }, { route: "generate-image", model });
  const remoteImage = firstFalImageResult(result?.data);

  if (!remoteImage?.url) {
    throw new Error(`Fal returned no ${model} image URL.`);
  }

  return {
    endpoint,
    remoteImage,
    size,
    quality,
    submittedPrompt,
    maskedEdit: editMaskInput ? { source: imageInputs[0].buffer, mask: editMaskInput.buffer } : null,
    ...(isImage26 ? { planningEffort } : {}),
    resultText: result?.data?.revised_prompt || result?.data?.prompt || "",
    provider: "fal.ai"
  };
}

function imageDataUrlAsset(dataUrl, fileName = "image.png") {
  const match = String(dataUrl || "").match(/^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    const error = new Error("Mask must be a PNG, JPEG, or WebP data URL.");
    error.status = 400;
    throw error;
  }
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > 24 * 1024 * 1024) {
    const error = new Error("Mask image is empty or too large.");
    error.status = 413;
    throw error;
  }
  return {
    fileName,
    buffer,
    mimeType: normalizeMimeType(match[1], "image/png")
  };
}

function openAiSizeToFalImageSize(size) {
  const [width, height] = String(size || "").split("x").map((value) => Number(value));
  if (!width || !height) return "landscape_16_9";
  return { width, height };
}

// Pass image/index explicitly in array callbacks; map's third argument is not a client.
function uploadImageInputToFal(image, index, client = fal) {
  const extension = extensionForMime(image.mimeType);
  const fallbackName = path.basename(image.fileName || "", path.extname(image.fileName || "")) || `reference-${index + 1}`;
  const safeName = String(image.label || fallbackName)
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || `reference-${index + 1}`;
  return client.storage.upload(new File([image.buffer], `${safeName}${extension}`, { type: image.mimeType }));
}

function promptWithReferenceLabels(prompt, imageInputs) {
  const labels = imageInputs.map((image, index) => image.label || `Reference ${index + 1}`).filter(Boolean);
  if (!labels.length) return prompt;
  return `${prompt}\n\nReference image labels: ${labels.join(", ")}`;
}

function normalizeOpenAiImageSize({ aspectRatio, resolution }) {
  const ratio = String(aspectRatio || "16:9").match(/\d+:\d+/)?.[0] || "16:9";
  const normalizedResolution = String(resolution || "2K").toUpperCase();
  const sizeMap = {
    "1K": {
      "21:9": "1344x576",
      "16:9": "1280x720",
      "1:1": "1024x1024",
      "9:16": "720x1280"
    },
    "2K": {
      "21:9": "2048x880",
      "16:9": "2048x1152",
      "1:1": "2048x2048",
      "9:16": "1152x2048"
    },
    "4K": {
      "21:9": "3840x1648",
      "16:9": "3840x2160",
      "1:1": "2880x2880",
      "9:16": "2160x3840"
    }
  };

  return sizeMap[normalizedResolution]?.[ratio] || openAiImageSizeForAspectRatio(ratio, normalizedResolution);
}

function openAiImageSizeForAspectRatio(aspectRatio, resolution) {
  const ratio = aspectRatioNumber(aspectRatio);
  const normalizedResolution = ["1K", "2K", "4K"].includes(resolution) ? resolution : "2K";
  const longSideMap = { "1K": 1280, "2K": 2048, "4K": 3840 };
  const squareSideMap = { "1K": 1024, "2K": 2048, "4K": 2880 };
  const maxPixelsMap = { "1K": 1024 * 1024, "2K": 2048 * 2048, "4K": 3840 * 2160 };

  if (Math.abs(ratio - 1) < 0.01) {
    const side = squareSideMap[normalizedResolution];
    return `${side}x${side}`;
  }

  const longSide = longSideMap[normalizedResolution];
  let width = ratio >= 1 ? longSide : longSide * ratio;
  let height = ratio >= 1 ? longSide / ratio : longSide;
  const maxPixels = maxPixelsMap[normalizedResolution];

  if (width * height > maxPixels) {
    const scale = Math.sqrt(maxPixels / (width * height));
    width *= scale;
    height *= scale;
  }

  return `${roundOpenAiImageDimension(width)}x${roundOpenAiImageDimension(height)}`;
}

function imageSizeForResolutionAndAspectRatio({ resolution, aspectRatio }) {
  const ratioText = String(aspectRatio || "16:9").match(/\d+:\d+/)?.[0] || "16:9";
  const [ratioWidth = 16, ratioHeight = 9] = ratioText.split(":").map(Number);
  const ratio = ratioWidth > 0 && ratioHeight > 0 ? ratioWidth / ratioHeight : 16 / 9;
  const normalizedResolution = ["1K", "2K", "4K"].includes(resolution) ? resolution : "2K";
  const longSideMap = { "1K": 1280, "2K": 2048, "4K": 3840 };
  const maxPixelsMap = { "1K": 1280 * 1280, "2K": 2048 * 2048, "4K": 3840 * 2160 };
  const longSide = longSideMap[normalizedResolution];
  let width = ratio >= 1 ? longSide : longSide * ratio;
  let height = ratio >= 1 ? longSide / ratio : longSide;
  const maxPixels = maxPixelsMap[normalizedResolution];

  if (width * height > maxPixels) {
    const scale = Math.sqrt(maxPixels / (width * height));
    width *= scale;
    height *= scale;
  }

  return {
    width: roundOpenAiImageDimension(width),
    height: roundOpenAiImageDimension(height)
  };
}

function roundOpenAiImageDimension(value) {
  return Math.max(256, Math.floor(Number(value || 0) / 16) * 16);
}

function extensionForMime(mimeType) {
  if (mimeType === "image/jpeg") return ".jpg";
  if (mimeType === "image/webp") return ".webp";
  if (mimeType === "model/gltf-binary") return ".glb";
  if (mimeType === "model/gltf+json") return ".gltf";
  if (mimeType === "model/obj") return ".obj";
  return ".png";
}

function mimeTypeForExtension(extension) {
  const normalized = String(extension || "").toLowerCase();
  if (normalized === ".jpg" || normalized === ".jpeg") return "image/jpeg";
  if (normalized === ".webp") return "image/webp";
  if (normalized === ".gif") return "image/gif";
  if (normalized === ".mp4") return "video/mp4";
  if (normalized === ".webm") return "video/webm";
  if (normalized === ".mov") return "video/quicktime";
  return "image/png";
}

function normalizeDuration(value) {
  const match = String(value || "15").match(/\d+/);
  return normalizeChoice(match?.[0], ["4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"], "15");
}

function normalizeAspectRatio(value) {
  const normalized = String(value || "16:9").match(/\d+:\d+/)?.[0] || "16:9";
  return normalizeChoice(normalized, ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"], "16:9");
}

function qwenCameraPromptLabel(input) {
  return [
    `azimuth ${Math.round(input.horizontal_angle)} degrees`,
    `elevation ${Math.round(input.vertical_angle)} degrees`,
    `zoom ${Math.round(input.zoom * 10) / 10}`,
    input.additional_prompt
  ]
    .filter(Boolean)
    .join(", ");
}

function bytedanceUpscalerPromptLabel(input) {
  return [
    "Bytedance video upscale",
    input.target_resolution,
    input.target_fps,
    input.enhancement_preset,
    input.enhancement_tier,
    input.fidelity,
    input.scale_ratio ? `${input.scale_ratio}x scale` : ""
  ]
    .filter(Boolean)
    .join(", ");
}

function topazUpscalerPromptLabel(input, billingTier) {
  return [
    "Topaz video upscale",
    input.model,
    `${input.upscale_factor}x`,
    input.target_fps ? `${input.target_fps}fps` : "source fps",
    input.H264_output ? "H264" : "H265/default",
    billingTier && billingTier !== "auto" ? `billing ${billingTier}` : "auto billing tier"
  ]
    .filter(Boolean)
    .join(", ");
}

function clampInteger(value, min, max, fallback) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function normalizeColorIdHex(value) {
  const match = String(value || "").trim().match(/^#?([0-9a-f]{6})$/i);
  return match ? `#${match[1].toLowerCase()}` : "";
}

function optionalNumber(value) {
  if (value === "" || value === null || value === undefined) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function optionalInteger(value) {
  if (value === "" || value === null || value === undefined) return undefined;
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? number : undefined;
}

function addOptionalRangeInput(target, key, value, min, max) {
  const number = optionalNumber(value);
  if (number === undefined) return;
  target[key] = Math.min(max, Math.max(min, number));
}

function normalizePatinaMaps(value) {
  const values = Array.isArray(value) ? value : [];
  const maps = [...new Set(values.map(normalizePatinaMapId).filter(Boolean))];
  return maps.length ? maps : ["basecolor", "normal", "roughness", "metalness", "height"];
}

function normalizePatinaMapId(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return ["basecolor", "normal", "roughness", "metalness", "height"].includes(normalized) ? normalized : "";
}

function formatPatinaMapLabel(value) {
  if (value === "basecolor") return "Basecolor";
  return String(value || "Map").replace(/^\w/, (letter) => letter.toUpperCase());
}

function firstLocalOutput(value) {
  const values = Array.isArray(value) ? value : [value];
  return values.find(isLocalAssetUrl);
}

function isLocalOutputUrl(value) {
  return typeof value === "string" && (value.startsWith("/outputs/") || value.startsWith(`${workflowAssetsPrefix}/`));
}

function isLocalAssetUrl(value) {
  return typeof value === "string" && (
    value.startsWith("/outputs/") ||
    value.startsWith("/uploads/") ||
    value.startsWith("/storyboard/") ||
    value.startsWith(`${workflowAssetsPrefix}/`)
  );
}

async function uploadLocalOutputToFal(publicPath, client = fal) {
  const { fileName, buffer } = await readLocalAsset(publicPath);
  const falFile = new File([buffer], fileName, {
    type: mimeForExtension(path.extname(fileName))
  });

  return (client?.storage ? client : fal).storage.upload(falFile);
}

async function uploadLocalOutputToKrea(publicPath, apiKey = process.env.KREA_API_KEY) {
  const { fileName, buffer, mimeType } = await readLocalAsset(publicPath);
  return uploadAssetBufferToKrea({ fileName, buffer, mimeType }, apiKey);
}

async function uploadToKrea(file, apiKey = process.env.KREA_API_KEY) {
  return uploadAssetBufferToKrea({
    fileName: file.originalname,
    buffer: await readFile(file.path),
    mimeType: file.mimetype || "application/octet-stream"
  }, apiKey);
}

async function uploadAssetBufferToKrea({ fileName, buffer, mimeType }, apiKey = process.env.KREA_API_KEY) {
  const requestApiKey = String(apiKey || "").trim();
  if (!requestApiKey) {
    throw httpError(400, "Krea is disabled or its API key is missing in Settings.");
  }

  const form = new FormData();
  form.append("file", new File([buffer], fileName, { type: mimeType }));
  form.append("description", "NewtNode generation reference");
  const response = await fetch(`${kreaApiBaseUrl}/assets`, {
    method: "POST",
    headers: kreaAuthorizationHeaders(requestApiKey),
    body: form
  });
  const data = await responseJson(response);
  if (!response.ok) {
    throw httpError(response.status, kreaErrorMessage(data, "Krea could not upload a reference asset."), { body: data });
  }
  if (!data?.image_url) {
    throw httpError(502, "Krea uploaded the reference but returned no asset URL.", { body: data });
  }

  return data.image_url;
}

async function runKreaSeedanceGeneration({ endpoint, input, apiKey }) {
  // Krea retired this field for 2.5. Silent delivery is still enforced locally.
  if (endpoint === kreaSeedanceEndpoint(seedance25ModelName)) {
    input = { ...input };
    delete input.generate_audio;
  }
  const result = await runKreaGeneration({ endpoint, input, label: "Seedance", apiKey, waitUntilTerminal: true });
  const videoUrl = extractKreaJobResultUrl(result.job);
  if (!videoUrl) {
    throw httpError(502, "Krea completed the Seedance job but returned no video URL.", { body: result.job });
  }

  return {
    requestId: result.requestId,
    remoteVideo: {
      url: videoUrl,
      content_type: "video/mp4",
      file_name: "video.mp4"
    }
  };
}

async function runKreaGeneration({ endpoint, input, label = "generation", apiKey = process.env.KREA_API_KEY, waitUntilTerminal = false }) {
  const requestApiKey = String(apiKey || "").trim();
  const submitted = await submitKreaGeneration({ endpoint, input, label, apiKey: requestApiKey });
  return { requestId: submitted.requestId,
    job: await waitForKreaJob(submitted.requestId, label, requestApiKey, { waitUntilTerminal }) };
}

async function submitKreaGeneration({ endpoint, input, label = "generation", apiKey = process.env.KREA_API_KEY }) {
  const requestApiKey = String(apiKey || "").trim();
  if (!requestApiKey) {
    throw httpError(400, "Krea is disabled or its API key is missing in Settings.");
  }
  const response = await fetch(`${kreaApiBaseUrl}${endpoint}`, {
    method: "POST",
    headers: {
      ...kreaAuthorizationHeaders(requestApiKey),
      "Content-Type": "application/json"
    },
    body: JSON.stringify(input)
  });
  const submittedJob = await responseJson(response);
  if (!response.ok) {
    const accessHint = endpoint === kreaSeedanceEndpoint(seedance25ModelName) && input.resolution === "4k" && [400, 403, 422].includes(response.status)
      ? ` ${seedance25Krea4kHint}` : "";
    throw httpError(response.status, `${kreaErrorMessage(submittedJob, `Krea could not start the ${label} generation.`)}${accessHint}`, { body: submittedJob });
  }

  const jobId = String(submittedJob?.job_id || "").trim();
  if (!jobId) {
    throw httpError(502, "Krea accepted the request but returned no job ID.", { body: submittedJob });
  }

  return { requestId: jobId };
}

async function waitForKreaJob(jobId, label = "generation", apiKey = process.env.KREA_API_KEY, { waitUntilTerminal = false } = {}) {
  const requestApiKey = String(apiKey || "").trim();
  const maxAttempts = waitUntilTerminal ? Infinity : 600;
  let transientFailures = 0;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (attempt > 0) await delay(waitUntilTerminal ? Math.min(30000, 2000 * 2 ** Math.min(transientFailures, 4)) : 2000);
    let response;
    let job;
    try {
      response = await fetch(`${kreaApiBaseUrl}/jobs/${encodeURIComponent(jobId)}`, {
        headers: kreaAuthorizationHeaders(requestApiKey),
        // Only the read-only status lookup expires, never the video job itself.
        ...(waitUntilTerminal ? { signal: AbortSignal.timeout(60000) } : {})
      });
      job = await responseJson(response);
    } catch (error) {
      transientFailures += 1;
      if (waitUntilTerminal || transientFailures <= 5) continue;
      throw httpError(502, `Krea temporarily lost the connection while checking the ${label} job. The job may still be processing in Krea. Please check Krea history before retrying.`, {
        cause: error
      });
    }
    if (!response.ok) {
      transientFailures += 1;
      if (waitUntilTerminal && ([408, 425, 429].includes(response.status) || response.status >= 500)) continue;
      if (shouldRetryKreaJobLookup({ status: response.status, attempt, transientAttempt: transientFailures - 1 })) continue;
      if (response.status === 404) {
        throw httpError(
          502,
          `Krea could not retrieve the ${label} job with the API key that submitted it. The key may have been revoked or the job may have expired. Check Krea history before running again; NewtNode did not cancel or resubmit this job.`,
          { body: job }
        );
      }
      throw httpError(response.status, `${kreaErrorMessage(job, `Krea could not read the ${label} job status.`)} Check Krea history before running again; NewtNode did not cancel or resubmit this job.`, { body: job });
    }
    if (waitUntilTerminal && !job?.status) {
      transientFailures += 1;
      continue;
    }
    transientFailures = 0;

    if (job?.status === "completed") return job;
    if (job?.status === "failed" || job?.status === "cancelled") {
      throw httpError(502, kreaErrorMessage(job, `Krea ${label} job ${job.status}.`), { body: job });
    }
  }

  throw httpError(504, `Krea ${label} generation timed out after 20 minutes.`);
}

function kreaAuthorizationHeaders(apiKey = process.env.KREA_API_KEY) {
  return { Authorization: `Bearer ${String(apiKey || "").trim()}` };
}

async function responseJson(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {
      _httpStatus: Number(response.status) || 0,
      error: text.slice(0, 4000)
    };
  }
}

async function uploadKlingReferenceImageToFal(publicPath) {
  const { fileName, filePath } = await resolveLocalAssetPath(publicPath);
  const metadata = await stat(filePath);
  if (metadata.size <= klingReferenceMaximumBytes) {
    return uploadLocalOutputToFal(publicPath);
  }

  const cacheKey = createHash("sha256")
    .update(`${filePath}:${metadata.size}:${metadata.mtimeMs}`)
    .digest("hex");
  const optimizedPath = path.join(klingReferenceCacheDir, `${cacheKey}.jpg`);
  if (!existsSync(optimizedPath)) {
    await runFfmpeg([
      "-y",
      "-i", filePath,
      "-vf", "scale='min(3072,iw)':'min(3072,ih)':force_original_aspect_ratio=decrease",
      "-frames:v", "1",
      "-pix_fmt", "yuvj420p",
      "-q:v", "3",
      "-update", "1",
      optimizedPath
    ], "Kling reference optimization");

    const optimizedMetadata = await stat(optimizedPath);
    if (optimizedMetadata.size > klingReferenceMaximumBytes) {
      await runFfmpeg([
        "-y",
        "-i", filePath,
        "-vf", "scale='min(2048,iw)':'min(2048,ih)':force_original_aspect_ratio=decrease",
        "-frames:v", "1",
        "-pix_fmt", "yuvj420p",
        "-q:v", "5",
        "-update", "1",
        optimizedPath
      ], "Kling reference fallback optimization");
    }
  }

  const buffer = await readFile(optimizedPath);
  const optimizedFile = new File([buffer], `${path.parse(fileName).name}-kling.jpg`, {
    type: "image/jpeg"
  });
  return fal.storage.upload(optimizedFile);
}

async function readLocalAsset(publicPath) {
  const { fileName, filePath } = await resolveLocalAssetPath(publicPath);
  const buffer = await readFile(filePath);

  return {
    fileName,
    buffer,
    mimeType: mimeForExtension(path.extname(fileName).toLowerCase())
  };
}

async function resolveLocalAssetPathFromUrl(value) {
  return resolveLocalAssetPath(localPublicPathFromUrl(value));
}

function localPublicPathFromUrl(value) {
  const raw = String(value || "").trim();
  if (isLocalAssetUrl(raw) && !/[?#]/.test(raw)) return raw;

  try {
    const parsed = new URL(raw, "http://localhost");
    const publicPath = decodeURIComponent(parsed.pathname || "");
    if (isLocalAssetUrl(publicPath)) return publicPath;
  } catch {
    // Fall through to the clear validation error below.
  }

  throw new Error("This action can only read local NewtNode assets from uploads, outputs, bundled storyboard assets, or workflow packages.");
}

async function resolveLocalAssetPath(publicPath) {
  const packageMatch = String(publicPath || "").match(/^\/workflow-assets\/([^/]+)\/(.+)$/);
  if (packageMatch) {
    const workflowId = decodeURIComponent(packageMatch[1] || "");
    const relativePath = safeRelativeAssetPath(decodeURIComponent(packageMatch[2] || ""));
    const workflow = await findRegisteredWorkflowPackage(workflowId);
    if (!relativePath) throw new Error("Workflow package asset is not registered.");

    const packageFilePath = workflow?.packagePath ? path.join(workflow.packagePath, relativePath) : "";
    if (packageFilePath && existsSync(packageFilePath)) {
      return {
        fileName: path.basename(relativePath),
        filePath: packageFilePath
      };
    }

    const fallbackFilePath = await workflowAssetFallbackFilePath(relativePath);
    if (fallbackFilePath) {
      return {
        fileName: path.basename(fallbackFilePath),
        filePath: fallbackFilePath
      };
    }

    throw new Error("Workflow package asset is not registered.");
  }

  const localPath = localAssetFilePath(publicPath);
  if (!localPath) {
    throw new Error("Invalid local asset path.");
  }

  if (!existsSync(localPath) && String(publicPath || "").startsWith("/outputs/")) {
    await restoreGeneratedOutputFromHistory(publicPath, localPath);
  }

  if (!existsSync(localPath)) {
    throw httpError(400, `The referenced file is no longer available: ${path.basename(localPath)}. Reconnect or re-upload the source asset.`);
  }

  return {
    fileName: path.basename(localPath),
    filePath: localPath
  };
}

async function restoreGeneratedOutputFromHistory(publicPath, filePath) {
  const recoveryKey = path.resolve(filePath);
  if (localAssetRecoveryJobs.has(recoveryKey)) {
    return localAssetRecoveryJobs.get(recoveryKey);
  }

  const recovery = (async () => {
    let temporaryPath = "";
    try {
      const history = await readHistory();
      const sourceUrl = findRemoteHistoryAssetUrl(history, publicPath);
      if (!sourceUrl) return false;

      const response = await fetch(sourceUrl);
      if (!response.ok || !response.body) return false;

      await mkdir(path.dirname(filePath), { recursive: true });
      temporaryPath = `${filePath}.recovering-${randomUUID()}`;
      await pipeline(Readable.fromWeb(response.body), createWriteStream(temporaryPath));
      await rename(temporaryPath, filePath);
      console.info(`Restored missing generated asset from history: ${publicPath}`);
      return true;
    } catch (error) {
      if (temporaryPath) await rm(temporaryPath, { force: true }).catch(() => {});
      console.warn(`Could not restore generated asset ${publicPath}:`, error.message);
      return false;
    }
  })().finally(() => {
    localAssetRecoveryJobs.delete(recoveryKey);
  });

  localAssetRecoveryJobs.set(recoveryKey, recovery);
  return recovery;
}

function localAssetFilePath(publicPath) {
  const isUpload = String(publicPath || "").startsWith("/uploads/");
  const isOutput = String(publicPath || "").startsWith("/outputs/");
  const isStoryboardAsset = String(publicPath || "").startsWith("/storyboard/");
  if (!isUpload && !isOutput && !isStoryboardAsset) return "";

  const prefix = isUpload ? "/uploads/" : isOutput ? "/outputs/" : "/storyboard/";
  const root = isUpload ? uploadsDir : isOutput ? outputsDir : storyboardAssetsDir;
  const relativePath = safeRelativeAssetPath(decodeURIComponent(String(publicPath || "").slice(prefix.length)));
  return relativePath ? path.join(root, relativePath) : "";
}

async function workflowAssetFallbackFilePath(relativePath) {
  const cleanPath = safeRelativeAssetPath(relativePath);
  if (!cleanPath) return "";

  const normalized = cleanPath.split(path.sep).join("/");
  const [assetGroup, ...restParts] = normalized.split("/");
  const rest = safeRelativeAssetPath(restParts.join("/"));
  const fileName = path.basename(rest || normalized);
  const root = assetGroup === workflowPackageInputDirName ? uploadsDir : outputsDir;
  const candidates = [
    rest ? path.join(root, rest) : "",
    fileName ? path.join(root, fileName) : ""
  ].filter(Boolean);

  const directMatch = candidates.find((candidate) => existsSync(candidate));
  if (directMatch || !fileName) return directMatch || "";

  return findLocalAssetByFileName(root, fileName);
}

async function findLocalAssetByFileName(root, fileName, depth = 3) {
  if (!root || !fileName || depth < 0) return "";

  let entries = [];
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return "";
  }

  const expectedName = fileName.toLowerCase();
  for (const entry of entries) {
    const entryPath = path.join(root, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === expectedName) return entryPath;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const nestedMatch = await findLocalAssetByFileName(path.join(root, entry.name), fileName, depth - 1);
    if (nestedMatch) return nestedMatch;
  }

  return "";
}

function mimeForExtension(extension) {
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".webp") return "image/webp";
  if (extension === ".glb") return "model/gltf-binary";
  if (extension === ".gltf") return "model/gltf+json";
  if (extension === ".obj") return "model/obj";
  if (extension === ".mp4") return "video/mp4";
  if (extension === ".mov" || extension === ".qt") return "video/quicktime";
  if (extension === ".webm") return "video/webm";
  if (extension === ".mp3") return "audio/mpeg";
  if (extension === ".wav") return "audio/wav";
  if (extension === ".m4a") return "audio/mp4";
  return "image/png";
}

function mediaTypeForMime(mimeType = "") {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (mimeType.startsWith("model/")) return "model3d";
  return "file";
}
