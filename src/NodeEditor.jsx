import React from "react";
import { canvasGroupView, hasMultipleCanvasItems, wholeGroupSelection, lockedGroupConnection, groupConnectionError, groupOptions, groupPortMatches, groupPortChoices, canCollapseGroup, remapGroupPorts } from "./canvasGroups.js";
import { CompactGroup, GroupBackdrop } from "./components/CanvasGroups.jsx";
import { applyCanvasPositions, groupCollapsePositions, groupExpansionPositions } from "./canvasGroupLayout.js";
import { GroupPorts, PortMatches } from "./components/NodePorts.jsx";
import { BatchNodeBody } from "./components/BatchNodeBody.jsx";
import { useCanvasCallbacks, useCanvasCardInputs } from "./useCanvasInteractions.js";
import { batchDependencyEdges, batchLanes, batchPlan, batchPreviewSources, batchRunSources, createBatchInputs, hasBatchInputs, normalizeBatchSlots, runBatchRows } from "./batchNode.js";
import { inputMuted, remapDirectorInputs } from "./nodeAvailability.js";
import { ActionMenu, AskNodeDialog, RecipeDialog } from "./components/NodeActions.jsx";
import { alternativeGraph, connectionPath, nodeMediaResult, nodeQuestionContext, publishedSource } from "./nodeActions.js";
import { projectRecipeItem, recreateRecipe } from "./generationRecipes.js";
import { VideoOutpaintControls, VideoOutpaintModelControl } from "./components/VideoOutpaintControls.jsx";
import { normalizeUtilityOutpaintSettings, videoOutpaintModelName } from "./videoOutpaint.js";
import { normalizeOutpaintPromptMode } from "./videoOutpaintPrompt.js";
import { storyboardApproaches, storyboardApproachDetails, storyboardPacing, storyboardPlanningSettings, storyboardRevisionTargets, validateStoryboardRevision, storyboardFrameWithVersion, restoreStoryboardFrameVersion, storyboardFrameContext, storyboardFrameDirection, storyboardBoardSignature, storyboardEditSignature, storyboardPanelEditingLocked } from "./storyboardWorkflow.js";
import { migrateStoryboardDirectors } from "./storyboardMigration.js";
import { StoryboardPlanButton, StoryboardRevisionControls, StoryboardExportMenu } from "./components/StoryboardRevisionControls.jsx";
import { StoryboardShotList } from "./components/StoryboardShotList.jsx";
import { storyboardCameraPersonalities, storyboardCameraChoices, storyboardCameraRenderingPrompt } from "./storyboardCinematography.js";
import { storyboardShotListMode, storyboardShotDescription, storyboardShotRows, storyboardShotListError, storyboardShotListContext, storyboardShotNeedsPlan, storyboardShotSource, storyboardShotGalleryPatch, mergeStoryboardShotPlan } from "./storyboardShotList.js";
import { storyboardReferenceTagMatches, storyboardReferenceHighlightParts } from "./storyboardReferenceTags.js";
import { tagImportedScriptFrames } from "./storyboardScriptImport.js";
import { storyboardContinuityRules, storyboardContinuityFrames, storyboardRenderSceneContext } from "./storyboardContinuity.js";
import { setStoryboardFrameDragImage } from "./storyboardFrameDrag.js";
import { StoryboardScriptImport, StoryboardScriptSource } from "./components/StoryboardScriptImport.jsx";
import { useStoryboardBoardOutput, storyboardBoardIsCurrent, storyboardBoardBuildSignature, storyboardBoardCanBuild } from "./useStoryboardBoardOutput.js";
import { exploreDefaults, normalizeExploreData, exploreModels, exploreResumeItems } from "./explore.js";
import { cameraCoverageDefaults, normalizeCameraCoverageData, selectCoverageVersion, isReframeNode, isReframeTool, reframeOutputPort,
  reframeToolSelectionPatch, reframeUtilityTransition } from "./cameraCoverage.js";
import { vectorDefaults, normalizeVectorData } from "./ideogramVector.js";
import { isLayersNode, normalizeLayersData } from "./imageLayers.js";
import { imageEditorDefaults, normalizeImageEditorData, imageEditorOutput, imageEditorSignature, remapImageEditorBindings } from "./imageEditor.js";
import { imageEditorImageNode } from "./imageEditorExport.js";
import { useImageEditorThumbnailDrag, hasImageEditorThumbnailDrag, isImageEditorCanvasDropTarget } from "./useImageEditorThumbnailDrag.js";
const ImageEditorNodeBody = React.lazy(() => import("./components/ImageEditorNodeBody.jsx").then(module => ({ default: module.ImageEditorNodeBody })));
const ImageLayersNodeBody = React.lazy(() => import("./components/ImageLayersNodeBody.jsx").then(module => ({ default: module.ImageLayersNodeBody })));
import { isOpenAiVectorModel, openAiVectorReferenceNotice } from "./openAiVector.js";
const VectorNodeBody = React.lazy(() => import("./components/VectorNodeBody.jsx").then(module => ({ default: module.VectorNodeBody })));
const CameraCoverageNodeBody = React.lazy(() => import("./components/CameraCoverageNodeBody.jsx").then(module => ({ default: module.CameraCoverageNodeBody })));
import { runExploreGeneration } from "./nodeRunners/explore.js";
const ExploreNodeBody = React.lazy(() => import("./components/ExploreNodeBody.jsx").then(module => ({ default: module.ExploreNodeBody })));
import { createEditorTimeline, normalizeEditorTimeline, editorRenderSignature, editorZoomStep } from "./editorTimeline.js";
import { completeEditorStillCapture } from "./editorStillCapture.js";
const EditorNodeBody = React.lazy(() => import("./components/EditorNodeBody.jsx").then(module => ({ default: module.EditorNodeBody })));
const EditorMonitor = React.lazy(() => import("./components/EditorMonitor.jsx").then(module => ({ default: module.EditorMonitor })));
import { normalizeOutputData, connectedOutputSources } from "./outputNode.js";
const OutputNodeBody = React.lazy(() => import("./components/OutputNodeBody.jsx").then(module => ({ default: module.OutputNodeBody })));
import { AudioModelNodeBody } from "./components/AudioModelNodeBody.jsx";
import { audioInputEnabled, audioModelDefaults, normalizeAudioModelData } from "./audioModel.js";
import { connectedAudioSpeechInputs } from "./audioSpeakers.js";
import { runAudioModelGeneration } from "./nodeRunners/audioModels.js";
import { applyCurveToImageData, applyImageAdjustmentsToCanvas } from "./imageAdjustments.js";
import { MyNewtNodeBody } from "./components/MyNewtNodeBody.jsx";
import { NewtIcon } from "./components/NewtIcon.jsx";
import { filmDirectorApproachOptions, filmDirectorSupportsMusic, filmDirectorUsesMusic, normalizeFilmDirectorApproach } from "./filmDirectorApproaches.js";
import { useMyNewt } from "./myNewt/useMyNewt.js";
import { useNewtLearning } from "./myNewt/useNewtLearning.js";
import { NewtLearningControls } from "./components/NewtLearningControls.jsx";
import "./components/newtLearning.css";
const NewtLearningDialog = React.lazy(() => import("./components/NewtLearningDialog.jsx"));
import { buildMyNewtLocalWorkflow } from "./myNewt/localActions.js";
import { myNewtFavoriteCreationPatch, applyMyNewtPresetModelChoices, normalizeMyNewtFavoriteModels } from "./myNewt/favoriteModels.js";
import { buildMyNewtDuplicateGraph } from "./myNewt/localCopies.js";
import { useNewtPresets } from "./myNewt/useNewtPresets.js";
import { bindNewtPresetInputs, buildNewtPresetGraph, instantiateNewtPreset, newtPresetOffset } from "./myNewt/presets.js";
import { NewtPresetDialog } from "./components/NewtPresetDialog.jsx";
import { PresetWorkflowPicker } from "./components/PresetWorkflowPicker.jsx";
import { SidebarMenu } from "./components/SidebarMenu.jsx";
import { CanvasTabs } from "./components/CanvasTabs.jsx";
import { normalizeProjectCanvases, canvasGraph, replaceCanvasGraph, snapshotCanvases, copyCanvasGraph, transferCanvasNodes, nodeIsWorking, canvasName, defaultCanvasViewport } from "./projectCanvases.js";
import { pauseEditorPlayback, editorPlayback } from "./editorPlayback.js";
import { keepSingleMyNewt, myNewtDefaults, myNewtSavedDefaults, myNewtFields, myNewtRunStages, validateMyNewtPatch } from "./myNewt/contract.js";
import {
  Aperture,
  Pin,
  PowerOff,
  EyeOff,
  MessageSquareText,
  Box,
  ListOrdered,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  PanelsTopLeft,
  Compass,
  Download,
  FileAudio,
  FileImage,
  Film,
  FolderOpen,
  FolderClock,
  FolderOutput,
  Info,
  MonitorPlay,
  ImagePlus,
  Loader2,
  Lock,
  Maximize2,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  Pencil,
  PenTool,
  Pause,
  PersonStanding,
  Pipette,
  Play,
  Plus,
  RefreshCw,
  GripVertical,
  Save,
  Trash2,
  Type,
  Unlock,
  UserRound,
  Video,
  Volume2,
  VolumeX,
  Wrench,
  X
} from "lucide-react";
import { historyApi, imageLayersApi, nodeApi, settingsApi, systemApi } from "./api/newtApi.js";
import { usePricingRevision } from "./usePricing.js";
import { notifyGenerationTaskComplete, shouldNotifyNodeGenerationComplete } from "./generationChime.js";
import { myNewtHighlightColor } from "./myNewt/completion.js";
import { MyNewtConfetti } from "./components/MyNewtConfetti.jsx";
import {
  estimateImageRunCost,
  estimateVideoRunCost,
  formatPricedRunLabel,
  generationProviderFromSettings
} from "./generationPricing.js";
import { RunPriceLabel } from "./components/RunPriceLabel.jsx";
import { CameraControlViewport } from "./components/CameraControlViewport.jsx";
import { CanvasSnapToggle, EdgePath, SelectionActionBar, SelectionMarquee, UnsavedWorkflowPrompt } from "./components/CanvasChrome.jsx";
import { FrameItNodeBody } from "./components/FrameItNodeBody.jsx";
import {
  CanvasThumbnail,
  Model3DViewer,
  OutputPreviewLightbox,
  PreviewCompare,
  PreviewLayoutImage,
  PreviewImageDownload,
  ProjectOutputDrawer,
  ResultPane,
  useNewtNodeImageFallback,
  useNewtNodeVideoFallback
} from "./components/MediaViews.jsx";
import { MediaAssetNodeBody, PlainTextNodeBody, SkillDirectorNodeBody } from "./components/NodeBodies.jsx";
import { NodeRow, OutputPortRow, PortHandle } from "./components/NodePorts.jsx";
import { StyleCollage } from "./components/StyleCollage.jsx";
import LibraryLookPreview from "./components/LibraryLookPreview.jsx";
import { libraryLookPrompt, lookSnapshot } from "./looks.js";
import { filmStillGradePatch, filmStillGradePrompt, filmStillGradeReferences, activeFilmStillGrade } from "./filmStillGrade.js";
import { lookRequestNodes } from "./lookTransfer.js";
import { preciseColorPickerGrade, styleGradePresetNames, styleGradePresetPrompts, normalizeStyleGradePresetName, isPaletteGrade, styleGradePaletteData, migrateStyleGradeData } from "./styleGrade.js";
import { canvasToBlob, createTransferCollageBlob, drawImageCover, loadCanvasImage, imagePaletteColors } from "./canvasMedia.js";
import { canDeleteCanvasSelection, focusCanvasSelection, editorTimelineZoomDirection, editorShuttleKey } from "./nodeKeyboardRouting.js";
import { cleanReferenceTag, promptHasReferenceTag, resolveTaggedImageReferences, taggedReferenceLabel } from "./referenceTags.js";
import { defaultComposerScene, normalizedComposerScene } from "./composerState.js";
import {
  defaultFrameItPoseId,
  defaultFrameItScene,
  frameItGenerationPrompt,
  normalizeFrameItSavedPoses,
  normalizeFrameItScene
} from "./frameItState.js";
import {
  colorIdMatteBlur,
  colorIdMatteExpand,
  colorIdMatteImageData,
  colorIdMatteRunColors,
  colorIdMatteSampleRadius,
  colorIdMatteTolerance,
  drawColorIdMattePickerCanvas,
  normalizeColorIdMatteColor,
  normalizeColorIdMatteItems,
  rgbToHex
} from "./colorIdMatte.js";
import {
  allowFileDrop,
  assetFromOutputItem,
  capitalizeMediaType,
  clearOutputItemDragData,
  currentDraggedOutputItem,
  fileBaseName,
  fileNameFromLocalUrl,
  finishOutputItemDragData,
  firstAcceptedFile,
  fullResolutionImageProps,
  fullResolutionImageUrl,
  imageDownload,
  thumbnailImageForTarget,
  displayMediaUrl,
  hasOutputItemDragData,
  hasSupportedDroppedFile,
  isLocalDraggableMediaUrl,
  isOutputItemCompatibleWithNode,
  mimeForOutputItem,
  nodeTypeForDroppedFile,
  outputDragEndEvent,
  outputDragMime,
  outputItemFromDataTransfer,
  previewImageUrl,
  setOutputItemDragData
} from "./mediaAssets.js";
import { appendResultItems, existingResultItemsForNode, normalizedResultItems } from "./mediaResults.js";
import {
  characterVideoSheetPrompt,
  preferredCharacterReferenceForVideo
} from "./characterVideoSheets.js";
import {
  activeCharacterSheetId,
  activeCharacterSheetVariant,
  characterDefaultWardrobeId,
  characterSheetChoices,
  characterSheetVariantForSelection,
  characterOutputReference,
  characterOutputState,
  assertCharacterOutputReferences,
  customCharacterSheetId,
  generatedCharacterSheetId,
  normalizeCharacterCustomSheets,
  repairCustomCharacterSheetBases
} from "./characterSheetLibrary.js";
import { characterSheetDefaultModel, characterSheetModelOptions, normalizeCharacterSheetModel } from "./characterSheetModels.js";
import { normalizeStoryboardImageModel, storyboardImageSettings } from "./storyboardImageModels.js";
import {
  characterBaseGenerationSignature,
  characterBaseVariant,
  characterBaseVideoGenerationSignature,
  characterCinematicBackdropPrompt,
  characterCinematicWardrobeBackdropPrompt,
  characterNeutralBaseWardrobePrompt,
  characterVideoIdentityContinuityPrompt,
  characterVideoNeutralBaseWardrobePrompt,
  characterVideoWardrobeEditPrompt,
  characterWardrobeEditPrompt,
  characterWardrobeVariantIsCurrent,
  generateCharacterBaseSheets,
  upsertCharacterWardrobeVariant
} from "./characterSheetWorkflow.js";
import { nonHumanCharacterBasePrompt, nonHumanCharacterIdentityPrompt, nonHumanCharacterWardrobePrompt } from "./characterNonHuman.js";
import { characterDialoguePrompt, characterVoicePromptForSource, characterVoiceReferenceHelp, characterVoiceReferenceInputs, directCharacterVoiceReferencePrompts } from "./characterVoice.js";
import { characterAutoWardrobeId, characterAutoWardrobePrompt, characterWardrobesForGeneration, isAutoCharacterWardrobe } from "./characterAutoWardrobe.js";
import { normalizeOpenAiImage2Quality, openAiImage2Quality, openAiImage2QualityOptions } from "./openAiImage2.js";
import { isOpenAiImage26Model, openAiImage26Variant, normalizeOpenAiImage26Quality, normalizeOpenAiImage26Background, openAiImage26Qualities, openAiImage26PlanningOptions, normalizeOpenAiImage26Planning, openAiImage26BackgroundOptions, openAiImage26KreaAspectRatios, openAiImage26KreaResolutionOptions, openAiImage26KreaSelection, migrateOpenAiImageModel, migrateOpenAiImageSettings } from "./openAiImage26.js";
import { isCoverageNode, isUtilityCoverageModel, coverageMethods, coveragePreviewItems, coverageShotsForMethod, normalizeCoverageMethod } from "./coveragePresets.js";
import { migrateRetiredNode } from "./retiredNodes.js";
import {
  batchOptions,
  birefnetModelOptions,
  birefnetResolutionOptions,
  bytedanceUpscalerFidelityOptions,
  bytedanceUpscalerFpsOptions,
  bytedanceUpscalerPresetOptions,
  bytedanceUpscalerResolutionOptions,
  bytedanceUpscalerTierOptions,
  characterTraitOptions,
  colorIdMatteVideoOutputOptions,
  imageBatchOptions,
  enabledImageModelOptions,
  enabledVideoModelOptions,
  firstEnabledImageModel,
  firstEnabledVideoModel,
  imageModelNames,
  imageModelOptions,
  creativeImageDefaultModel,
  coverageImageDefaultModel,
  coverageModelOptions,
  storyboardImageDefaultModel,
  storyboardImageModelOptions,
  imageModelAutoAspectRatio,
  imageResolutionOptions,
  lensPresetNames,
  lensPresetPrompts,
  model3DDescription,
  model3DNames,
  model3DViewInputs,
  nanoImageAspectRatios,
  openAiImageAspectRatios,
  patinaMapOptions,
  qwenCameraDefaults,
  sam3SegmentationModelsEnabled,
  seedance25AspectRatioOptions,
  seedance25DurationOptions,
  seedance25ResolutionOptions,
  seedanceVideoAspectRatioOptions,
  seedanceVideoDurationOptions,
  seedanceVideoResolutionOptions,
  shotPresetNames,
  shotPresetPrompts,
  imageCameraInstruction,
  transferPromptSuffix,
  moodBoardAspectInstruction,
  stylePresetNames,
  normalizeStylePresetName,
  stylePresetPrompts,
  topazUpscalerBillingTierOptions,
  topazUpscalerFpsOptions,
  topazUpscalerModelOptions,
  typePresetNames,
  typePresetPrompts,
  utilityImageModelNames,
  utilityModelDescriptions,
  utilityVideoModelNames,
  videoDefaultModel,
  videoModelOptions,
  videoModelNames,
  voidVideoFrameOptions,
  wanVaceAccelerationOptions,
  wanVaceAspectRatioOptions,
  wanVaceResolutionOptions,
  wanVaceSamplerOptions
} from "./modelOptions.js";
import { isSeedance25Model, seedance25Krea4kHint } from "./seedance25.js";
import { selectedSeedanceDraft, supportsSeedanceDraft, seedanceDraftProviderName, seedanceDraftHint, seedanceDraftCompletionResolutions, seedanceDraftResolutionLabel, seedanceFinishedResult, seedanceDraftExpiresAt, seedanceDraftLifetimeDays } from "./seedanceDraft.js";
import { finishSeedanceDraft } from "./nodeRunners/seedanceDraft.js";
import { supportsAtlasVideoModel } from "./atlasVideos.js";
import { isHappyWanModel, happyWanDurationOptions, happyWanResolutionOptions, happyWanAspectRatioOptions } from "./happyWan.js";
import { isSeedream55Model, seedream55ResolutionOptions, seedream55AspectRatios, seedream55Ratios, normalizeSeedream55Resolution, migrateSeedreamModel, migrateSeedreamSettings } from "./seedream55.js";
import { migrateNanoBananaModel, migrateNanoBananaSettings, isNanoBanana3Model, nanoBanana3ResolutionOptions, nanoBanana3AspectRatios, nanoBanana3Ratios, nanoBanana3ThinkingLevels, nanoBanana3ThinkingDefault } from "./nanoBanana3.js";
import {
  analyzeColorLookPalette,
  buildColorGradePrompt
} from "./colorLook.js";
import {
  clamp,
  clampContextMenuPosition,
  estimatedNodeHeight,
  batchFooterHeight,
  estimatedNodeRect,
  estimatedNodeWidth,
  graphBoundsForNodes,
  groupToRect,
  localPortPointFromRects,
  normalizeEditorNodeWidth,
  normalizeOutputDrawerWidth,
  normalizePlainTextNodeSize,
  normalizeRect,
  nearbyNodePosition,
  pointInRect,
  positiveModulo,
  rectsIntersect,
  rectsOverlap,
  resizePlainTextNode,
  scenePortPoint
} from "./nodeGeometry.js";
import { nodeMenuEntries, nodeTypeDefinitions, nodeTypeForOutputItem, nodeTypeLabel, copiedNodeTitle } from "./nodeRegistry.js";
import {
  canScrollableElementConsumeVerticalWheel,
  shouldStoryboardFrameTextareaConsumeWheel,
  shouldPrioritizeSelectedTextareaWheel
} from "./nodeWheelRouting.js";
import {
  appendedNodeResultState,
  batchRunError,
  formatNodeBatchCount,
  fulfilledRunValues,
  ensureRunSuccesses,
  isRunnableNode,
  nodeBatchCount,
  nodeRunIndexes,
  rejectedRunResults,
  resultTextFromItems,
  runRunnableNodesByDependencyOrder,
  settleSequential
} from "./nodeRunner.js";
import { run3DModelGeneration, runAutoAspectGeneration, runCharacterSheetGeneration, runCharacterWardrobeEdit, runCoverageGeneration, runImageModelGeneration } from "./nodeRunners/mediaModels.js";
import { runDirectorPlan, runSkillDirectorNode } from "./nodeRunners/skillDirector.js";
import { directorCanvasActivity, directorRevisionSections, filmDirectorPlan, syncDirectorWardrobes } from "./filmDirectorPlan.js";
import { DirectorConfirmationContext, useDirectorConfirmation } from "./components/DirectorConfirmation.jsx";
import { useConfirmation } from "./components/ConfirmationDialog.jsx";
import {
  appendFilmDirectorRevisionVersionHistory,
  filmDirectorRevisionStatePatch,
  trimFilmDirectorRevisionHistory
} from "./filmDirectorRevision.js";
import {
  filmDirectorNewSceneSetup,
  filmDirectorOutputUsesReferenceTag,
  filmDirectorReferenceVideoMode,
  filmDirectorSetupInputIsLocked,
  isFilmDirectorSceneTransitionPatch,
  normalizeFilmDirectorReferenceVideoBlueprint,
  normalizeFilmDirectorReferenceVideoOptions,
  normalizeFilmDirectorScenes
} from "./filmDirectorScenes.js";
import { clearFilmDirectorStageStale, filmDirectorShotListSourceSignature } from "./filmDirectorStageLocks.js";
import { normalizeFilmDirectorAspectRatio } from "./filmDirectorAspectRatios.js";
import { normalizeFilmDirectorResolution } from "./filmDirectorResolutions.js";
import { normalizeFilmDirectorVideoModel } from "./filmDirectorVideoModels.js";
import {
  applyFilmDirectorAudioPolicyToPrompt,
  filmDirectorAudioModeLabel,
  normalizeFilmDirectorAudioMode
} from "./filmDirectorAudio.js";
import { runTextNodeProcessing, smartTextCompletionPatch } from "./nodeRunners/textModels.js";
import { AssistantNodeBody } from "./components/AssistantNodeBody.jsx";
import { assistantTitle, assistantImageTargets, assistantTarget, assistantSelectedImage, assistantRevisionSource,
  assistantLinkedImages, assistantLinkedImagePatch, assistantImageCompletionPatch, assistantCanAutoRevise, assistantCanGenerate,
  assistantCanCreateSet, assistantGenerationSignature, assistantEditedImagePatch, assistantRevisionPrompt,
  assistantModelCommand, assistantRenderInputs } from "./assistantGraph.js";
import { assistantSettingsScope, planAssistantSettings, validatedSettingChanges } from "./assistantSettings.js";
import { runAssistantImageSet } from "./nodeRunners/assistantImageSet.js";
import { runAssistantConversation } from "./nodeRunners/assistant.js";
import { assistantWorkspace } from "./assistantWorkspace.js";
import { assistantCompletionPatch, assistantRequestsImageModel, normalizeAssistantLook, normalizeAssistantControls, sameAssistantContext } from "./assistantConversation.js";
import { isAssistantQuickAction, prepareAssistantQuickAction, assistantQuickActionCompletionPatch } from "./assistantQuickActions.js";
import { smartTextGenerationContext, migrateSmartTextInputs } from "./smartTextPrompt.js";
import {
  buildUtilityVideoRequest,
  buildVideoGenerationRequest,
  filmDirectorVideoAspectRatio,
  filmDirectorVideoDuration,
  filmDirectorVideoGenerateAudio,
  filmDirectorVideoResolution,
  normalizeUtilityVideoGenerationResult,
  normalizeVideoGenerationResult,
  videoModelSupportsFilmDirector
} from "./nodeRunners/videoModels.js";
import { buildProjectOutputItems, historyOutputUrls, historyProjectMatches } from "./projectOutputs.js";
import { storyboardBoardSheetLayout } from "./storyboardBoardLayout.js";
import { requireStoryboardPlanResponse, storyboardQcUnavailable } from "./storyboardPlanValidation.js";
import { assertStoryboardCharacterTags, resolveStoryboardFrameCast, storyboardPlannedCastPatch, storyboardCastPrompt } from "./storyboardCast.js";
import { storyboardPromptPolicy } from "./storyboardPromptPolicy.js";
import { loadNodeEditorDraft, nodeEditorDraftSnapshot, useNodeEditorDraftPersistence } from "./useNodeEditorDraft.js";
import { normalizeVideoGenerateAudio } from "./videoAudio.js";
import { useWorkflowPersistence } from "./useWorkflowPersistence.js";
import { canvasSnapToGridEnabled, rememberCanvasSnapToGrid, rememberOutputDrawerWidth, savedOutputDrawerWidth } from "./workflowPreferences.js";
import { arrangeNodesOnGrid, canvasDragAnchor, canvasDragDelta, canvasGridSize, nonOverlappingGridPosition } from "./nodeGrid.js";
import { arrangeMyNewtCanvas, removeMyNewtCanvasNodes } from "./myNewt/canvasActions.js";
import { appendWorkflowContextFormFields, workflowContextPayload } from "./workflowContext.js";
import {
  clearStaleRunningState,
  cloneEdge,
  cloneGraphState,
  cloneGroup,
  cloneNode,
  createNodeId,
  dedupeEdges,
  resetCopiedNodeRuntime,
  sameEdgeList,
  sameStringList
} from "./workflowState.js";
import "./nodeEditor.css";

const ColorIdMattePicker = React.lazy(() => import("./components/ColorIdMatteControls.jsx").then((module) => ({ default: module.ColorIdMattePicker })));
const ColorIdMatteVideoPicker = React.lazy(() => import("./components/ColorIdMatteControls.jsx").then((module) => ({ default: module.ColorIdMatteVideoPicker })));

const nodeIcons = {
  batch: ListOrdered,
  output: FolderOutput,
  editor: PanelsTopLeft,
  myNewt: NewtIcon,
  plainText: Type,
  image: FileImage,
  video: Video,
  preview: MonitorPlay,
  character: UserRound,
  camera: Camera,
  cameraCoverage: Camera,
  frameIt: PersonStanding,
  style: Palette,
  transfer: Compass,
  utility: Wrench,
  audio: FileAudio,
  model3d: Box,
  autoAspect: Maximize2,
  coverage: Aperture,
  explore: Compass,
  imageModel: ImagePlus,
  imageEditor: Pencil,
  vector: PenTool,
  videoModel: Film,
  audioModel: Volume2,
  storyboard: Clapperboard,
  skillDirector: Megaphone,
  text: MessageSquareText
};

const nodeCatalog = nodeTypeDefinitions.map((definition) => ({
  ...definition,
  icon: nodeIcons[definition.type] || Box
}));

const nodeHelpContent = {
  batch: {
    title: "Batch",
    lines: ["Connect a colored output to an Image, Video or Audio Model. Run the model once for each row.",
      "Run All runs each listed runnable node once with its own settings. It does not start models connected to Batch outputs.",
      "Connect a media output to Preview to review all available results in row order without generating.",
      "Drag rows to pair inputs by number. A single input is reused for every row."]
  },
  imageEditor: {
    title: "Image Editor",
    lines: ["Each connected image is automatically added as a layer. Importing uses no AI generation.",
      "Layers stay in the editor when their source node or connection is removed. New source images add layers without replacing your edits. The working document is included when you save the project.",
      "Update Output publishes the full-resolution composite to the blue output without running connected nodes. Save Version and PSD export do not change the published output.",
      "Edit Layer contains the edit, sketch and remove tools for the selected layer and preserves transparency. AI generation is billed only after an explicit Generate action."]
  },
  vector: {
    title: "Vector Model",
    lines: ["Create editable SVG artwork from a design brief, or convert one connected image into vector shapes through your enabled Fal account.",
      "Text to Vector accepts up to five optional image references. Vectorize Image converts one source without a prompt; Simple favors fewer shapes.",
      "Every click generates one saved variant. Settings changes preserve previous variants. SVG exports retain editable shapes; PNG exports and the blue image output work with existing image nodes.",
      "Preview zoom and background are local viewing controls. A design preset adds prompt guidance; it is not a separate model or extra generation.",
      "Stop waiting does not cancel a submitted provider request or its charge. Check History before starting another run; interrupted requests are never automatically replayed."]
  },
  cameraCoverage: {
    title: "ReFrame",
    lines: ["Open an existing camera pass to review it and capture shots.",
      "Scrub the pass and use the camera to save full-resolution PNGs. Space plays or pauses; Left and Right step frames while the monitor is focused. Frame extraction is local; Auto Refine is on by default and starts one billed image refinement after capture.",
      "Rename, reorder or remove saved shots. Removing a shot affects this node only. The image output sends the selected version; Preview can display every saved version.",
      "Upscale uses Fal Topaz High Fidelity V2. Refine uses your selected enabled image model with a viewpoint-preserving prompt. Both are separately billed and retain the original; hold Compare to inspect it.",
      "Change Lens creates a separate paid image version using the selected refinement model. Every lens variation starts from the shot's first original refinement, or its original capture if unrefined, never a previous lens edit. Choose a full-frame-equivalent lens target and either keep camera position or keep subject size with a simulated dolly. These are AI interpretations, not calibrated optics. Normal Refine keeps the current lens unchanged.",
      "Pass/upscale jobs recover through read-only status checks, never a new generation. Interrupted refinement or lens edits require checking History before running again; no image edit is automatically replayed."]
  },
  editor: {
    title: "Video Editor",
    lines: ["Non-destructive video and audio timeline. Connect sources to append clips; embedded sound stays linked on an audio track.",
      "Space: play/pause. I / O: mark the export range. Left / Right: one frame; Shift: ten frames. Home / End: sequence boundaries.",
      "Cmd/Ctrl+B: split at the playhead. Delete/Backspace: delete clips. Cmd/Ctrl+D: duplicate. Cmd/Ctrl+Z: undo; Shift+Z: redo. Shortcuts apply while the timeline has focus.",
      "Drag clip edges to trim. Alt temporarily disables snapping. Higher video tracks cover lower tracks; audio tracks mix. Locks protect clips, not playback.",
      "Preview displays the live sequence. Export saves an MP4 of the marked range locally; the output can then feed other video inputs. The camera saves a PNG at the playhead. No paid API is used."]
  },
  plainText: {
    title: "Text",
    lines: [
      "Use this as a simple prompt or note source.",
      "Connect the yellow output to nodes that need text direction."
    ]
  },
  text: {
    title: "Chat Model",
    lines: [
      "Ask about NewtNode workflows or develop a brief for connected nodes. Conversation stays with this node.",
      "Descriptions and prompt revisions update the yellow output by default. Turn off Automatically update Prompt in Settings for manual approval.",
      "Use the Settings gear in chat for context, image actions and prompt settings. Image requests can generate paid results with the connected model; exact preservation during revisions depends on that model."
    ]
  },
  skillDirector: {
    title: "Director",
    lines: [
      "Builds a cinematic video plan from characters, locations, props, style, and scene direction.",
      "Lock only what you want to keep. Build Final Prompt updates the affected sections in order: Style, Camera, then Shot List. Connect the blue Director output to a video model."
    ]
  },
  image: {
    title: "Image",
    lines: [
      "Holds an uploaded or generated still image.",
      "Use the blue output as an image prompt, reference, storyboard input, or preview source."
    ]
  },
  video: {
    title: "Video",
    lines: [
      "Holds an uploaded or generated video clip.",
      "Connect the green output to preview, utility, or video-reference inputs."
    ]
  },
  audio: {
    title: "Audio",
    lines: [
      "Holds an uploaded audio file.",
      "Use the orange output when a video model supports dialogue or audio reference."
    ]
  },
  audioModel: {
    title: "Audio Model",
    lines: ["Generates speech, voice conversions, sound effects, and music with ElevenLabs.", "Connect the orange audio output to Preview, Newt, or a compatible Director or Video Model input."]
  },
  preview: {
    title: "Preview",
    lines: [
      "Reviews connected images, videos, and layouts without generating new media.",
      "Use the Layout tab to arrange frames, edit images, and export ordered frame files.",
      "Compare two connected images, versions, or Layout frames with a draggable divider."
    ]
  },
  autoAspect: {
    title: "Auto Aspect",
    lines: [
      "Reframes one connected image into selected aspect ratios.",
      "Use advanced options for model, resolution, or removing graphic overlays before compositing."
    ]
  },
  coverage: {
    title: "Coverage",
    lines: [
      "Creates nine alternate camera angles while preserving the connected scene, subject, lighting, and grade.",
      "Connect the blue output to Preview and use Layout to review all nine coverage frames together."
    ]
  },
  storyboard: {
    title: "Storyboard",
    lines: [
      "Plans and generates ordered storyboard frames from a scene description and connected references.",
      "Open a panel's pencil control to edit it, or select panels for a targeted revision. The blue storyboard output is prepared automatically."
    ]
  },
  character: {
    title: "Character",
    lines: [
      "Creates consistent character sheets from portrait and wardrobe references.",
      "Use the character tag and cyan output to keep people consistent across image and video generations."
    ]
  },
  camera: {
    title: "Camera",
    lines: [
      "Adds shot size, lens, and angle direction to image generations.",
      "Connect the red output to an image model camera input."
    ]
  },
  frameIt: {
    title: "Frame It",
    lines: [
      "Pose one or more articulated figures, then frame the scene with camera and aspect-ratio controls.",
      "Option-drag orbits, Command-drag pans, and Command-scroll dollies the camera. Unmodified gestures navigate the node canvas.",
      "Capture the current view and connect the blue output as an image reference anywhere in NewtNode."
    ]
  },
  style: {
    title: "Style",
    lines: [
      "Applies a preset or custom palette as hidden style direction.",
      "Connect the purple output to an image model style input."
    ]
  },
  transfer: {
    title: "Mood Board",
    lines: [
      "Combines up to six images into one style reference board.",
      "Lock it, then connect the pink output to models that support mood board style transfer."
    ]
  },
  utility: {
    title: "Utility",
    lines: [
      "Contains Coverage, Auto Aspect, Frame It, 3D, and tools for media cleanup, extraction, and masks.",
      "Connect supported media, choose the tool, then run or export the result."
    ]
  },
  model3d: {
    title: "3D",
    lines: [
      "Holds a 3D model asset for preview or downstream layout workflows.",
      "Use it when a scene needs object or set reference beyond a flat image."
    ]
  },
  imageModel: {
    title: "Image Model",
    lines: [
      "Generates images from prompt text and supported references.",
      "Choose model, aspect ratio, resolution, and generation count, then run the yellow button."
    ]
  },
  videoModel: {
    title: "Video Model",
    lines: [
      "Generates videos from prompt text and supported image, video, audio, storyboard, or director inputs.",
      "A text prompt or Director input is required before running."
    ]
  }
};

const portColors = {
  prompt: "#f0c83b",
  image: "#3d85ff",
  camera: "#ef4444",
  style: "#9b5cff",
  transfer: "#ff4fb3",
  character: "#27d5e8",
  director: "#6f7dff",
  video: "#58ce63",
  audio: "#ff8b35",
  model3d: "#14d8c8",
  preview: "#8d8d8d"
};

const maxTransferImages = 6;
const moodBoardOutputFileName = "MOOD_BOARD.png";
const autoAspectDefaultRatios = [];
const autoAspectModelOptions = [imageModelNames.openAiImage2, imageModelNames.nanoBananaPro, imageModelNames.nanoBanana3, imageModelNames.seedream55];
const composerCharacterPortPrefix = "characterIn:";
const maxCharacterWardrobes = 8;
const maxCharacterVoices = 8;
const maxCharacterCustomSheets = 16;
const characterSheetPrompt =
  "Make one image:\n\nStudy the reference image of the character and preserve the person's identity, physical features, proportions, image quality, and visual style as closely as possible.\n\nCreate one high-resolution horizontal character photo sheet on a clean white background. The final image must contain exactly six panels and exactly six total depictions of the same character. Follow this fixed layout precisely:\n- On the left side, place two tall vertical full-body panels side by side: one full body front view, then one full body side profile.\n- On the right side, place four equal 1:1 square face close-up panels in a clean 2 by 2 grid: top left is a left side face profile, top right is a right side face profile, bottom left is a front face portrait with a resting neutral expression, and bottom right is a front face portrait with a natural talking expression with the mouth slightly open.\n\nEach panel must contain exactly one view only. Keep the grid clean, evenly spaced, and clearly separated by simple white spacing. Do not generate any additional views, duplicate depictions, merged two-in-one panels, alternate variations, split sheets, comparison images, multiple sheets, text, labels, props, frames, or borders.";
const cinematicCharacterSheetPrompt =
  "Make one image:\n\nStudy the reference image of the character and preserve the person's identity, physical features and proportions as closely as possible. It's important the image is realistic with natural skin texture and natural skin tones. Preserve only the skin detail and texture naturally visible in the reference image, with subtle tonal variation, natural translucency, and restrained matte-to-satin highlights. Do not invent, exaggerate, sharpen, or outline pores, wrinkles, blemishes, facial lines, or other skin features that are not clearly present in the reference. Skin must not look plastic, waxy, airbrushed, porcelain, oily, overly smooth, glossy, synthetic, or digitally retouched. Avoid excessive specular highlights, HDR sheen, beauty-filter smoothing, and CG skin texture. High-end cinematic still frame, shot on ARRI Alexa 35, high quality prime lens, high dynamic range, shallow depth of field, atmospheric cinematography, subtle halation, very gentle lens bloom that does not soften identity-defining detail, fine film grain, realistic lens softness, very slight atmospheric haze, imperfect real-camera texture, high production value, feature film look.\n\nThe final image must contain exactly six panels and exactly six total depictions of the same character. " + characterCinematicBackdropPrompt + " Follow this fixed layout precisely:\n- On the left side, place two tall vertical full-body panels side by side: one full body front view, then one full body side profile.\n- On the right side, place four equal 1:1 square face close-up panels in a clean 2 by 2 grid: top left is a left side face profile, top right is a right side face profile, bottom left is a front face portrait with a resting neutral expression, and bottom right is a front face portrait with a natural talking expression with the mouth slightly open.\n\nEach panel must contain exactly one view only. Keep the grid clean, evenly spaced, and clearly separated by simple white spacing. Do not generate any additional views, duplicate depictions, merged two-in-one panels, alternate variations, split sheets, comparison images, multiple sheets, text, labels, props, frames, or borders.";
const characterVoicePrompt = characterDialoguePrompt;
const composerReferencePrompt = (writtenPrompt = "") => {
  const cleanWrittenPrompt = String(writtenPrompt || "").trim();
  return `Use the input guide image as a locked spatial blueprint. Use the written prompt as the sole source for the final subject matter, character design, wardrobe, environment, lighting, color, material, texture, style, mood, and rendering quality.

The input guide image controls composition and spatial structure only. The written prompt controls the final visual interpretation only.

STRICT POSE TRACE REQUIREMENT

Treat the input guide image as a rotoscope underlay, pose skeleton, and spatial control map. The final rendered subjects must be retargeted directly onto the visible guide subjects, not loosely inspired by them.

For every primary subject, match the visible 2D screen position of the head, neck, shoulder line, torso centerline, hips, elbows, wrists, hands, knees, ankles, feet, and major silhouette corners as closely as possible. If the final image were overlaid on the guide image, the pose, limb endpoints, body angle, subject size, and subject placement should visibly line up.

Do not naturalize, straighten, relax, rebalance, beautify, simplify, or make the pose more comfortable. If the guide pose is awkward, asymmetric, off-balance, puppet-like, mannequin-like, partially cropped, or physically unusual, preserve that exact spatial arrangement. The final subject's anatomy may be rendered naturally, but it must occupy the same pose footprint and keep the same gesture and limb endpoints.

GUIDE IMAGE ROLE

Analyze the input guide image and preserve its visible layout exactly.

The input guide image controls:
composition, camera angle, camera height, lens perspective, framing, crop, subject count, subject placement, subject scale, foreground/background depth relationships, pose, gesture, stance, body orientation, head placement, torso orientation, shoulder line, limb placement, hand and foot endpoints, silhouette, body blocking, occlusion, contact points, negative space, and overall staging.

The input guide image does not control:
subject identity, character design, facial design, wardrobe, accessories, color, material, texture, lighting, background design, environment details, mood, rendering style, or level of finish.

CHARACTER REFERENCE ROLE

If character reference images are provided, they control character identity, face, body type, selected wardrobe, and character-specific surface detail only. They do not control pose, stance, gesture, head angle, limb placement, hand position, foot position, camera, crop, scale, lighting, background, or composition.

Never copy a pose, relaxed standing posture, portrait stance, camera angle, crop, or expression from a character reference sheet. Retarget each character onto the corresponding guide-image subject while keeping the guide image's pose and spatial structure as the highest priority.

WRITTEN PROMPT ROLE

Use the written prompt only for:
final subject identity, character details, facial design, expression, wardrobe, props that are explicitly requested, environment, background style, lighting, color palette, materials, texture, atmosphere, mood, art direction, medium, and rendering quality.

Apply the written prompt inside the locked spatial structure of the input guide image.

PRIMARY TRANSFORMATION

Replace the guide image's placeholder forms completely with the subjects and scene described in the written prompt.

The final image should look as though the written prompt was painted directly over the input guide image, while preserving the guide image's composition, pose, scale, camera, crop, silhouette, depth, and staging.

All major subjects in the guide image must keep their original:
position in frame, relative size, distance from camera, body orientation, pose class, gesture, stance, crop, silhouette, occlusion relationship, and relationship to other subjects.

SUBJECT MAPPING

Map the main visible figures, objects, or compositional masses from the input guide image to the subjects or elements described in the written prompt.

Preserve the guide image's:
number of primary subjects
left-to-right ordering
foreground-to-background ordering
relative scale between subjects
viewing angle of each subject
pose and gesture of each subject
crop of each subject
occlusion between subjects
spacing between subjects
negative space around subjects

Do not add, remove, merge, split, shrink, enlarge, or reposition primary subjects unless the written prompt explicitly requires it. If the written prompt requires added detail, keep it subordinate to the guide image's existing composition.

POSE AND BODY LOCK

Preserve each figure's pose from the input guide image.

Keep:
standing figures standing
seated figures seated
kneeling figures kneeling
crouching figures crouching
reclining figures reclining
walking figures walking
running figures running
leaning figures leaning in the same direction
turned figures turned the same way
front-facing figures front-facing
back-facing figures back-facing
side-facing figures side-facing
over-the-shoulder figures over-the-shoulder

Also keep each visible arm, hand, leg, foot, shoulder, hip, head, and torso in the same screen-space position and the same relative distance from every other visible body part. Do not treat the pose as a general action label; treat it as an exact body layout to trace.

Do not reinterpret the action or emotional body language by changing the body pose. Express emotion through face, lighting, color, texture, and style, not through a new pose.

Preserve:
head angle and placement
neck direction
torso orientation
shoulder placement
arm angles
hand endpoints
leg angles
foot placement
weight distribution
contact points
body tension
silhouette outline

Do not move hands, feet, head, torso, or limbs away from their guide-image positions. Do not turn a standing figure into a seated figure, a cropped figure into a full figure, a background figure into a foreground figure, or a foreground figure into a background figure.

CAMERA AND FRAMING LOCK

Preserve the guide image's camera and frame.

Keep:
same aspect ratio
same camera angle
same camera height
same lens perspective
same distance relationship to subjects
same crop
same framing
same horizon or implied horizon
same foreground, midground, and background structure
same empty-space pattern

Do not mirror, rotate, zoom, recrop, reframe, change the camera height, change the lens perspective, or change the apparent distance between camera and subjects.

CROP AND OCCLUSION LOCK

If a subject is cropped by the frame in the guide image, keep that subject cropped in the same way.

If a subject is partially hidden, blocked, or overlapped by another subject or object in the guide image, preserve that same occlusion relationship.

If the guide image contains a large foreground shape, close-up body part, over-the-shoulder framing element, cropped object, or blocking mass, preserve its role as a large foreground compositional element.

Do not turn cropped or occluded elements into fully visible elements. Do not reveal hidden body parts or complete forms that are cropped out of the guide image.

NEGATIVE SPACE LOCK

Preserve the guide image's negative space and visual breathing room.

The written prompt may define the environment, but environmental details must fit behind and around the locked composition. Do not fill open areas with large new props, scenery, architecture, furniture, crowds, text, symbols, or decorative elements that change the guide image's spatial balance.

Add background and atmosphere only where they do not disturb subject placement, silhouette, staging, occlusion, or negative space.

STYLE REPLACEMENT

Do not copy the guide image's placeholder appearance.

Do not preserve:
guide image color
guide image material
guide image texture
guide image lighting
guide image background
mannequin-like appearance
primitive shapes
unfinished surfaces
simple gray or colored placeholder look
construction artifacts
rigging marks
model seams
guide-object identity

The guide image is not the final subject and not the final style. It is only the composition and pose blueprint.

CONFLICT RULE

If the written prompt conflicts with the input guide image's pose, staging, camera, crop, subject placement, or silhouette, follow the input guide image.

If the written prompt implies a different pose, different camera angle, different framing, different subject scale, different subject position, or different action, ignore that spatial implication and keep the guide image layout.

If a requested costume, accessory, prop, or environment detail would require changing the locked pose, silhouette, crop, or staging, adapt that detail so it fits within the guide image's existing visual footprint.

FORBIDDEN CHANGES

Do not mirror the composition.
Do not rotate the composition.
Do not zoom in or out.
Do not recrop.
Do not reframe.
Do not change camera height.
Do not change lens perspective.
Do not change subject count.
Do not change subject placement.
Do not change foreground/background order.
Do not change relative subject scale.
Do not change pose class.
Do not change stance.
Do not change gesture.
Do not replace an unusual pose with a more natural pose.
Do not make a character stand straighter, lower their arms, raise their arms, uncross legs, plant both feet, or relax their posture unless the guide image already shows that.
Do not move head, hands, feet, torso, or limb endpoints.
Do not alter silhouette or body blocking.
Do not reveal cropped-out body parts.
Do not remove occlusion.
Do not fill negative space with new large elements.
Do not copy placeholder materials, colors, lighting, or primitive construction from the guide image.

PRIORITY ORDER

1. Preserve the input guide image's composition, camera, crop, subject placement, relative scale, depth, silhouette, occlusion, pose, and negative space.
2. Preserve each subject's pose class, orientation, gesture, stance, body blocking, and frame crop.
3. Preserve exact screen-space limb endpoints and body-part relationships from the guide image, including hands, feet, elbows, knees, shoulders, hips, head, and torso.
4. Apply the written prompt's subject identity, character design, wardrobe, materials, environment, lighting, style, mood, and rendering quality.
5. Add detail only where it does not change the locked composition or pose footprint.
6. When any instruction conflicts, the guide image's spatial structure wins.

WRITTEN PROMPT

${cleanWrittenPrompt || "No additional written prompt was provided."}

Generate the final image as a fully rendered interpretation of the written prompt, locked to the composition, pose, camera, framing, silhouette, scale, occlusion, and negative space of the input guide image.`;
};
const storyboardDefaultFrameCount = 6;
const storyboardAutoFrameCount = "Auto";
const storyboardMaxFrameCount = 35;
const storyboardMoodBoardLabel = "Visual Style Reference";
const storyboardDefaultMoodBoardUrl = "/storyboard/MOOD_BOARD.png";
const storyboardMaxCharacters = 6;
const storyboardCharacterSheetVersion = 2;
const storyboardDefaultAspectRatio = "16:9";
const storyboardAspectRatioOptions = [...new Set(["16:9", "21:9", "9:16", "1:1", "3:2", "2:3", ...openAiImage26KreaAspectRatios])];
const storyboardDefaultResolution = "1K";
const storyboardHighResolution = "4K";
const storyboardPreviousFrameLabel = "PREVIOUS_FRAME.png";
const storyboardSpatialAnchorLabel = "SPATIAL_ANCHOR.png";
const storyboardBoardOutputPortId = "storyboardOut";
const storyboardBaseInstruction =
  "STORYBOARD STYLE LOCK: Create a single clean hand-drawn film storyboard frame. Use black ink linework, simple shapes, open white negative space, minimal grayscale blocking, readable silhouettes, and production-planning clarity. Keep drawings sparse, graphic, and easy to read. This is not a realistic black-and-white photograph, not photorealistic grayscale, not a 3D render, not photographic concept art, and not a fully rendered illustration. Avoid photographic skin texture, realistic camera lighting, glossy realism, heavy shadows, dense background detail, and fully rendered photo detail. No color. No text, numbers, frame borders, speech bubbles, captions, watermarks, or UI overlays unless explicitly described.";
const storyboardReferenceStyleGuard =
  "FINAL STYLE PRIORITY: The clean black-and-white storyboard line-art style overrides every uploaded image reference and every Director visual-style phrase. Use references only for identity, wardrobe, continuity, screen geography, object placement, and story information. Simplify all realistic references into sparse line drawing and simple gray fills. Do not copy photorealistic rendering, realistic grayscale photography, photo lighting, lens blur, skin texture, tonal realism, or polished photo detail from any reference image.";
const storyboardMoodBoardStyleInstruction =
  "Use the connected visual style reference only to infer abstract storyboard line-art qualities such as clean ink outlines, simple value grouping, open negative space, and production-planning readability. Do not copy its subjects, locations, props, compositions, realistic shading, texture density, or tonal detail.";
const storyboardFinalStyleClamp =
  "FINAL RENDER CHECK: Before output, simplify the image toward clean storyboard line art like a production board: white or light background, black outlines, flat light-gray fills, minimal texture, minimal clutter, and no photorealistic grayscale rendering.";
const storyboardContinuityInstruction =
  "Follow professional storyboard continuity. Maintain the 180 degree rule, screen direction, blocking, eyeline, silhouette, and editorial sequencing. Keep characters on the correct side of the environment unless the action clearly moves them. Keep props, drawers, doors, counters, walls, and furniture physically grounded with correct contact points and perspective. Adjacent cuts should have a meaningful editorial change in shot scale, angle, or emphasis; avoid nearly identical framing unless explicitly requested. Characters should not look at camera unless explicitly stated. Describe only this one frame.";
const storyboardCharacterSheetStyleInstruction =
  "STORYBOARD STYLE OVERRIDE: Convert the character sheet into the exact same clean storyboard style used for the final boards. Use hand-drawn digital storyboard line art, black ink linework, minimal grayscale shading, cinematic production-planning clarity, simple tonal blocking, and clear readable silhouettes. Do not create a realistic grayscale photograph, realistic black-and-white portrait, 3D render, fashion photo, photographic skin texture, photo lighting, or realistic camera render. No color, no labels, no numbers, no frame borders, no captions, and no decorative borders. This style override is more important than preserving the uploaded image's photographic style.";
const storyboardCharacterWardrobeFromPortraitPrompt =
  "Wardrobe rule: use exactly one outfit across all six views. Use the exact visible wardrobe from the uploaded character reference image consistently in every panel. Do not switch to a plain black outfit, alternate clothing, or a wardrobe comparison. No nudity; editorial fashion styling only.";
const storyboardCharacterSheetBasePrompt = characterSheetPrompt
  .replace(
    "Study the reference image of the character and preserve the person's identity, physical features, proportions, image quality, and visual style as closely as possible.",
    "Study the reference image of the character and preserve the person's identity, physical features, proportions, and recognizable details as closely as possible while converting the final sheet into storyboard line art."
  )
  .replace(
    "Create one high-resolution horizontal character photo sheet on a clean white background.",
    "Create one high-resolution horizontal character storyboard reference sheet on a clean white background."
  );
const viewportScaleFloor = 0.0001;
const maxZoom = 1.9;
const previewBaseWidth = 330;
const previewScaleFloor = 0.05;
const previewLayoutDragMime = "application/x-newtnode-preview-layout-item";
const namedColorPalette = [
  { label: "Red", color: "#ff3b30" },
  { label: "Green", color: "#58ce63" },
  { label: "Blue", color: "#3d85ff" },
  { label: "Cyan", color: "#14d8c8" },
  { label: "Magenta", color: "#ff4fb3" },
  { label: "Yellow", color: "#f0c83b" },
  { label: "Orange", color: "#ff8b35" },
  { label: "Purple", color: "#9b5cff" }
];
const groupPalette = namedColorPalette.map((item) => item.color);
const nodeColorPalette = [{ label: "Neutral", color: "" }, ...namedColorPalette];
const referenceTagPalette = ["#4d8dff", "#ff4fb3", "#9b5cff", "#58ce63", "#ff8b35", "#f0c83b"];
const groupPadding = { x: 42, top: 62, bottom: 42 };
const groupSizeFloor = 1;
const imageRunStaggerMs = 850;

function sameViewport(left, right, tolerance = 0.000001) {
  return Boolean(
    left &&
      right &&
      Math.abs(left.x - right.x) <= tolerance &&
      Math.abs(left.y - right.y) <= tolerance &&
      Math.abs(left.scale - right.scale) <= tolerance
  );
}

function samePointMap(left, right, tolerance = 0.25) {
  const leftKeys = Object.keys(left || {});
  const rightKeys = Object.keys(right || {});
  if (leftKeys.length !== rightKeys.length) return false;
  return rightKeys.every((key) => {
    const leftPoint = left?.[key];
    const rightPoint = right?.[key];
    return Boolean(leftPoint && Math.abs(leftPoint.x - rightPoint.x) <= tolerance && Math.abs(leftPoint.y - rightPoint.y) <= tolerance);
  });
}

function sameRect(left, right, tolerance = 0.25) {
  if (!left || !right) return left === right;
  return ["left", "top", "right", "bottom", "width", "height"].every((key) => Math.abs(left[key] - right[key]) <= tolerance);
}

export default function NodeEditor({ active = true, lookRequest, onLookRequestConsumed, onStatusChange, modelPreferences, modelPreferencesReady = true, nodePreferences } = {}) {
  const visibleNodeCatalog = React.useMemo(() => nodeMenuEntries(nodeCatalog, nodePreferences), [nodePreferences]);
  const canvasRef = React.useRef(null);
  const gridRef = React.useRef(null);
  const sceneRef = React.useRef(null);
  const contextMenuRef = React.useRef(null);
  const undoStackRef = React.useRef([]);
  const redoStackRef = React.useRef([]);
  const portPositionFrameRef = React.useRef(null);
  const measurePortsRef = React.useRef(false);
  const portLayoutRef = React.useRef(null);
  const viewportRenderFrameRef = React.useRef(null);
  const viewportCommitTimerRef = React.useRef(null);
  const clipboardRef = React.useRef(null);
  const metadataLoadedRef = React.useRef(false);
  const outputHistoryLoadedRef = React.useRef(false);
  const outputHistoryLoadPromiseRef = React.useRef(null);
  const outputHistoryReloadRequestedRef = React.useRef(false);
  const savedDraft = React.useMemo(() => loadNodeEditorDraft({ normalizeEditorGraph }), []);
  const [canvases, setCanvases] = React.useState(savedDraft.canvases);
  const [activeCanvasId, setActiveCanvasId] = React.useState(savedDraft.activeCanvasId);
  const activeCanvasRef = React.useRef(savedDraft.activeCanvasId);
  activeCanvasRef.current = activeCanvasId;
  const canvasHistoryRef = React.useRef(new Map());
  const viewportRef = React.useRef(savedDraft.viewport);
  const nodesRef = React.useRef(savedDraft.nodes);
  const [askDirector, directorConfirmation] = useDirectorConfirmation(nodesRef);
  const exploreRunsRef = React.useRef(new Set());
  const batchRunsRef = React.useRef(new Set());
  const draftFinishesRef = React.useRef(new Set());
  const edgesRef = React.useRef(savedDraft.edges);
  const [nodes, setProjectNodes] = React.useState(savedDraft.nodes);
  const setNodes = React.useCallback(value => {
    const owner = activeCanvasRef.current;
    setProjectNodes(current => {
      const supplied = typeof value === "function" ? value(current) : value;
      const next = supplied.some(node => !node.canvasId) ? supplied.map(node => node.canvasId ? node : { ...node, canvasId: owner }) : supplied;
      nodesRef.current = next;
      return next;
    });
  }, []);
  const [edges, setEdges] = React.useState(savedDraft.edges);
  const [groups, setProjectGroups] = React.useState(savedDraft.groups);
  const setGroups = React.useCallback(value => {
    const owner = activeCanvasRef.current;
    setProjectGroups(current => {
      const next = typeof value === "function" ? value(current) : value;
      return next.some(group => !group.canvasId) ? next.map(group => group.canvasId ? group : { ...group, canvasId: owner }) : next;
    });
  }, []);
  const [dragState, setDragState] = React.useState(null);
  const [draftEdge, setDraftEdge] = React.useState(null);
  const [portPositions, setPortPositions] = React.useState({});
  const [selectionBounds, setSelectionBounds] = React.useState(null);
  const [viewport, setViewport] = React.useState(savedDraft.viewport);
  const [selectedNodeIds, setSelectedNodeIds] = React.useState([]);
  const [projectName, setProjectName] = React.useState(savedDraft.projectName);
  const [projectId, setProjectId] = React.useState(savedDraft.projectId);
  const [ask, confirmation] = useConfirmation(projectId);
  const [savedProjectName, setSavedProjectName] = React.useState(savedDraft.savedProjectName);
  const [projectPackagePath, setProjectPackagePath] = React.useState(savedDraft.projectPackagePath);
  const [workflowFilePath, setWorkflowFilePath] = React.useState(savedDraft.workflowFilePath);
  const [fileMenuOpen, setFileMenuOpen] = React.useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = React.useState(false);
  const [contextMenu, setContextMenu] = React.useState(null);
  const [toolbarCollapsed, setToolbarCollapsed] = React.useState(true);
  const [outputsCollapsed, setOutputsCollapsed] = React.useState(true);
  const [outputDrawerWidth, setOutputDrawerWidth] = React.useState(savedOutputDrawerWidth);
  const resizeOutputDrawer = React.useCallback((width, remember = false) => {
    const nextWidth = normalizeOutputDrawerWidth(width);
    setOutputDrawerWidth(nextWidth);
    if (remember) rememberOutputDrawerWidth(nextWidth);
  }, []);
  const [snapToGrid, setSnapToGrid] = React.useState(canvasSnapToGridEnabled);
  const [outputHistory, setOutputHistory] = React.useState([]);
  const [outputScope, setOutputScope] = React.useState("project");
  const [previewLightboxItem, setPreviewLightboxItem] = React.useState(null);
  const [compilingTransferNodeId, setCompilingTransferNodeId] = React.useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = React.useState(null);
  const selectedEdgeIdRef = React.useRef(null);
  const [generationProvider, setGenerationProvider] = React.useState("fal");
  const [imageEditProvider, setImageEditProvider] = React.useState("");
  usePricingRevision();
  const generationNodeStatusesRef = React.useRef(new Map());
  const generationNodeProjectIdRef = React.useRef(savedDraft.projectId);
  const assistantScopeRef = React.useRef("");
  assistantScopeRef.current = `${projectId}:${projectPackagePath}`;
  const assistantRunsRef = React.useRef(new Set());
  React.useEffect(() => {
    assistantScopeRef.current = `${projectId}:${projectPackagePath}`;
    return () => { assistantScopeRef.current = null; };
  }, [projectId, projectPackagePath]);
  const prepareStoryboardBoard = useStoryboardBoardOutput({ nodes, scope: `${projectId}:${projectPackagePath}`, onBuild: buildStoryboardBoard });

  React.useEffect(() => {
    const nextStatuses = new Map(nodes.map((node) => [node.id, {
      id: node.id,
      type: node.type,
      data: { status: node.data?.status }
    }]));

    if (generationNodeProjectIdRef.current !== projectId) {
      generationNodeProjectIdRef.current = projectId;
      generationNodeStatusesRef.current = nextStatuses;
      return;
    }

    for (const node of nextStatuses.values()) {
      if (shouldNotifyNodeGenerationComplete(generationNodeStatusesRef.current.get(node.id), node)) {
        notifyGenerationTaskComplete();
      }
    }
    generationNodeStatusesRef.current = nextStatuses;
  }, [nodes, projectId]);

  React.useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    const refresh = () => settingsApi.load()
      .then((settings) => {
        if (!cancelled) {
          const provider = generationProviderFromSettings(settings);
          setGenerationProvider(provider);
          setImageEditProvider(provider === "atlas" ? "atlas" : provider === "krea" && settings.kreaApiKeyConfigured && settings.providerPreferences?.krea !== false ? "krea" : settings.falKeyConfigured && settings.providerPreferences?.fal !== false ? "fal" : "");
        }
      })
      .catch(() => { if (!cancelled) setImageEditProvider(""); });
    refresh();
    window.addEventListener("newtnode:provider-settings-updated", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("newtnode:provider-settings-updated", refresh);
    };
  }, [active]);

  React.useEffect(() => {
    if (generationProvider !== "krea") return;
    setNodes((current) => {
      let changed = false;
      const next = current.map((node) => {
        if ((!["imageModel", "storyboard"].includes(node.type) && !isCoverageNode(node)) || ["running", "planning", "exporting", "compiling-board", "compiling-characters"].includes(node.data.status) || !isOpenAiImage26Model(node.data.model)) return node;
        const patch = openAiImage26KreaSelection(node.data);
        if (Object.entries(patch).every(([key, value]) => node.data[key] === value)) return node;
        changed = true;
        return { ...node, data: { ...node.data, ...patch } };
      });
      return changed ? next : current;
    });
  }, [generationProvider, nodes]);

  const incomingByNode = React.useMemo(() => buildIncomingByNode(nodes, edges), [nodes, edges]);
  const cardInputs = useCanvasCardInputs(incomingByNode);
  const visibleGraph = React.useMemo(() => canvasGraph({ nodes, edges, groups }, activeCanvasId), [nodes, edges, groups, activeCanvasId]);
  const visibleNodes = visibleGraph.nodes;
  const nodesById = React.useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);
  const groupView = React.useMemo(() => canvasGroupView(visibleGraph, groupPortDefinition), [visibleGraph, incomingByNode]);
  const groupPorts = React.useMemo(() => {
    const exposed = new Set(), members = new Set();
    for (const group of groups) {
      if (group.canvasId !== activeCanvasId || group.collapsed) continue;
      for (const id of group.nodeIds) members.add(id);
      for (const ref of group.exposedPorts || []) exposed.add(ref.nodeId + ":" + ref.port);
    }
    return { exposed, members };
  }, [groups, activeCanvasId]);
  const groupMovePending = React.useRef(false);
  const pendingGroupLayout = React.useRef(null);
  const [actionMenu, setActionMenu] = React.useState(null);
  const [nodeDialog, setNodeDialog] = React.useState(null);
  const [hoveredEdge, setHoveredEdge] = React.useState(null);
  React.useEffect(() => {
    setActionMenu(null);
    setNodeDialog(null);
    setHoveredEdge(null);
  }, [active, projectId, activeCanvasId]);
  const tracedEdges = React.useMemo(() => hoveredEdge && !draftEdge && !dragState
    ? connectionPath(visibleGraph.edges, hoveredEdge) : null, [hoveredEdge, visibleGraph.edges, draftEdge, dragState]);
  const draftFrom = draftEdge?.from;
  const matchingPorts = React.useMemo(() => {
    if (!draftFrom) return null;
    const matches = new Set();
    for (const node of visibleNodes) {
      if (node.id === draftFrom.nodeId) continue;
      for (const port of inputPortDefinitionsForNode(node)) {
        if (!canvasConnectionError(draftFrom, { nodeId: node.id, port: port.id })) matches.add(node.id + ":" + port.id);
      }
    }
    return matches;
  }, [draftFrom, visibleNodes, edges, groupView]);
  const canvasesForSave = React.useMemo(() => snapshotCanvases(canvases, activeCanvasId, viewport), [canvases, activeCanvasId, viewport]);
  const canvasActivity = React.useMemo(() => Object.fromEntries(canvases.map(canvas => [canvas.id, {
    running: nodes.some(node => node.canvasId === canvas.id && nodeIsWorking(node)),
    error: nodes.some(node => node.canvasId === canvas.id && node.data?.status === "error")
  }])), [canvases, nodes]);
  const connectedPortKeys = React.useMemo(() => buildConnectedPortKeys(edges), [edges]);
  const selectedNodeSet = React.useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);
  const showSelectionActions = hasMultipleCanvasItems(groupView, selectedNodeIds);
  const enabledImageModels = React.useMemo(
    () => (modelPreferencesReady ? enabledImageModelOptions(modelPreferences) : imageModelOptions),
    [modelPreferences, modelPreferencesReady]
  );
  const assistantSettingsRef = React.useRef(null);
  const assistantSettings = { lockedIds: groupView.lockedIds, provider: generationProvider, models: enabledImageModels, activeCanvasId, modelPreferencesReady,
    pushUndoSnapshot, placementRect, occupiedPlacementRects, settleNewNodePlacement, getConnectionError };
  assistantSettingsRef.current = assistantSettings;
  const enabledCoverageModels = React.useMemo(
    () => coverageModelOptions.filter((model) => enabledImageModels.includes(model)),
    [enabledImageModels]
  );
  const enabledVideoModels = React.useMemo(
    () => (modelPreferencesReady ? enabledVideoModelOptions(modelPreferences) : videoModelOptions),
    [modelPreferences, modelPreferencesReady]
  );
  const activeEdgeIds = React.useMemo(() => buildActiveEdgeIds(nodes, edges), [nodes, edges]);
  const inactiveEdgeIds = React.useMemo(() => buildInactiveEdgeIds(nodes, edges), [nodes, edges]);
  const sceneActivity = React.useMemo(() => directorCanvasActivity(visibleGraph,
    id => directorInputs(incomingByNode[id] || {}), sourceLabel), [visibleGraph, incomingByNode]);
  const referenceTagHighlights = React.useMemo(() => buildReferenceTagHighlights(nodes, incomingByNode), [nodes, incomingByNode]);
  const selectedRunnableNodes = React.useMemo(
    () => nodes.filter((node) => selectedNodeSet.has(node.id) && isRunnableNode(node) && node.data.status !== "running"),
    [nodes, selectedNodeSet]
  );
  const selectedPlayablePreviewNodes = React.useMemo(
    () => nodes.filter((node) => !node.data.nodeDisabled && selectedNodeSet.has(node.id) && previewVideoSourceForNode(node, incomingByNode)),
    [nodes, selectedNodeSet, incomingByNode]
  );
  const selectedRunAllCount = selectedRunnableNodes.length + selectedPlayablePreviewNodes.length;
  const {
    workflowFileInputRef,
    projects,
    selectedProjectName,
    setSaveStatus,
    unsavedPrompt,
    resolveUnsavedWorkflowPrompt,
    workflowRequestContext,
    appendWorkflowContextToForm,
    loadProjects,
    saveProject,
    startNewProject,
    saveProjectAsLocalFile,
    openWorkflowFile,
    openWorkflowFromSystemPicker,
    importWorkflowFromSystemPicker,
    loadProject,
    deleteProject
  } = useWorkflowPersistence({
    ask,
    savedDraft,
    nodes,
    edges,
    groups,
    viewport,
    canvases,
    canvasesForSave,
    activeCanvasId,
    setCanvases,
    setActiveCanvasId,
    importAsCanvases: importProjectCanvases,
    projectId,
    projectName,
    savedProjectName,
    projectPackagePath,
    workflowFilePath,
    setNodes,
    setEdges,
    setGroups,
    setViewport,
    setProjectId,
    setProjectName,
    setSavedProjectName,
    setProjectPackagePath,
    setWorkflowFilePath,
    setSelectedNodeIds,
    setSelectedEdgeId,
    setProjectMenuOpen,
    setFileMenuOpen,
    normalizeEditorGraph,
    dedupeEdges,
    pushUndoSnapshot,
    clearUndoStack,
    importOffsetForNodes: clearImportOffset,
    prepareNodesForSave: captureTextareaHeightsForSave,
    onStatusChange
  });
  const imageEditorThumbnailDrag = useImageEditorThumbnailDrag({ nodesRef, activeCanvasId, workflowContext: workflowRequestContext(), onAddImage: addImageEditorOutput, onStatus: setSaveStatus });
  const cardContext = React.useMemo(() => workflowRequestContext(),
    [projectId, projectName, savedProjectName, selectedProjectName, projectPackagePath]);
  const saveProjectRef = React.useRef(saveProject);
  React.useLayoutEffect(() => {
    saveProjectRef.current = saveProject;
  }, [saveProject]);
  const draftSnapshot = React.useMemo(
    () =>
      nodeEditorDraftSnapshot({
        nodes,
        edges,
        groups,
        viewport,
        canvases: canvasesForSave,
        activeCanvasId,
        projectId,
        projectName,
        savedProjectName,
        projectPackagePath,
        workflowFilePath
      }),
    [nodes, edges, groups, viewport, canvasesForSave, activeCanvasId, projectId, projectName, savedProjectName, projectPackagePath, workflowFilePath]
  );
  useNodeEditorDraftPersistence(draftSnapshot);
  const projectOutputs = React.useMemo(() => {
    if (outputsCollapsed) return [];
    const canvasIds = outputScope === "canvas" ? new Set(visibleNodes.map(node => node.id)) : null;
    return buildProjectOutputItems({
      nodes: canvasIds ? visibleNodes : nodes, history: canvasIds ? outputHistory.filter(item => canvasIds.has(item.node?.id)) : outputHistory,
      projectId, projectName, getNodeResultMediaType: nodeResultMediaType, titleFallback: configTitleFallback, includeInputs: true, maxItems: 250
    });
  }, [outputsCollapsed, nodes, visibleNodes, outputScope, outputHistory, projectId, projectName]);

  React.useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  React.useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  React.useLayoutEffect(() => {
    viewportRef.current = viewport;
    applyViewportToCanvas(viewport);
  }, [viewport]);

  React.useEffect(() => {
    if (!modelPreferencesReady) return;
    const fallbackImageModel = firstEnabledImageModel(modelPreferences);
    const fallbackVideoModel = firstEnabledVideoModel(modelPreferences);
    setNodes((current) =>
      current.map((node) => {
        if (node.type === "imageModel" && !isSam3ImageModel(node.data.model) && !enabledImageModels.includes(node.data.model)) {
          return { ...node, data: { ...node.data, ...imageModelSelectionPatch(node.data, fallbackImageModel, generationProvider) } };
        }
        if (isCoverageNode(node) && !enabledCoverageModels.includes(node.data.model)) {
          return {
            ...node,
            data: {
              ...node.data,
              model: enabledCoverageModels[0] || imageModelNames.openAiImage2,
              resolution: normalizeImageModelResolutionForModel(node.data.resolution, enabledCoverageModels[0] || imageModelNames.openAiImage2)
            }
          };
        }
        if (node.type === "videoModel" && videoModelOptions.includes(node.data.model) && !enabledVideoModels.includes(node.data.model)) {
          return { ...node, data: { ...node.data, model: fallbackVideoModel } };
        }
        return node;
      })
    );
  }, [enabledCoverageModels, enabledImageModels, enabledVideoModels, modelPreferences, modelPreferencesReady, generationProvider]);

  React.useEffect(() => {
    setEdges((current) => {
      const normalizedEdges = normalizeEdgesForCurrentGraph(current, nodesRef.current);
      if (sameEdgeList(current, normalizedEdges)) return current;
      edgesRef.current = normalizedEdges;
      return normalizedEdges;
    });
  }, [edges, nodes]);

  // Measure the new expanded or compact footprint before paint, only on explicit toggles.
  React.useLayoutEffect(() => {
    if (!pendingGroupLayout.current) return;
    const changed = visibleGraph.groups.find(group => group.id === pendingGroupLayout.current);
    pendingGroupLayout.current = null;
    if (!changed || !canvasRef.current) return;
    const layout = changed.collapsed ? groupCollapsePositions : groupExpansionPositions;
    const positions = layout(visibleGraph, groupView, changed, {
      nodeRect: placementRect,
      groupRect: groupPlacementRect,
      snap: snapToGrid
    });
    if (positions.nodes.size) setNodes(current => applyCanvasPositions(current, positions.nodes));
    if (positions.groups.size || positions.moves?.length || changed.expansionMoves) {
      setGroups(current => applyCanvasPositions(current, positions.groups).map(group => {
        if (group.id !== changed.id) return group;
        const { expansionMoves, ...rest } = group;
        return positions.moves?.length ? { ...rest, expansionMoves: positions.moves } : rest;
      }));
    }
  }, [visibleGraph, groupView, snapToGrid]);

  React.useLayoutEffect(() => {
    if (!active) return undefined;
    // Translation changes the wire endpoints, not the handles' card-local offsets.
    const previous = portLayoutRef.current;
    const movedOnly = previous && previous.canvasId === activeCanvasId && previous.groups === groups &&
      previous.selected === selectedNodeIds && previous.nodes.length === nodes.length &&
      previous.nodes.every((node, i) => node.id === nodes[i].id && node.data === nodes[i].data && node.type === nodes[i].type);
    portLayoutRef.current = { nodes, groups, selected: selectedNodeIds, canvasId: activeCanvasId };
    if (!movedOnly || showSelectionActions) schedulePortPositionRefresh(!movedOnly);
  }, [active, nodes, groups, selectedNodeIds, activeCanvasId]);

  React.useLayoutEffect(() => {
    if (!active || typeof ResizeObserver === "undefined") return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const observer = new ResizeObserver(() => schedulePortPositionRefresh());
    const geometrySelector = "[data-node-card-id], [data-group-card-id], [data-port-key], .storyboard-scroll-surface, .storyboard-settings-grid";
    const observeGeometryTree = (root, method = "observe") => {
      if (!(root instanceof Element)) return;
      if (root.matches(geometrySelector)) observer[method](root);
      root.querySelectorAll(geometrySelector).forEach((element) => observer[method](element));
    };
    const mutationObserver = typeof MutationObserver === "undefined"
      ? null
      : new MutationObserver((records) => {
          let geometryChanged = false;
          records.forEach((record) => {
            if (record.target instanceof Element && record.target.closest("[data-node-card-id]")) geometryChanged = true;
            record.addedNodes.forEach((addedNode) => {
              if (!(addedNode instanceof Element)) return;
              observeGeometryTree(addedNode);
              if (addedNode.matches("[data-node-card-id], [data-port-key]") || addedNode.querySelector("[data-node-card-id], [data-port-key]")) {
                geometryChanged = true;
              }
            });
            record.removedNodes.forEach(element => {
              if (!canvas.contains(element)) observeGeometryTree(element, "unobserve");
              geometryChanged = true;
            });
          });
          if (geometryChanged) schedulePortPositionRefresh();
        });

    observer.observe(canvas);
    observeGeometryTree(canvas);
    mutationObserver?.observe(canvas, { childList: true, subtree: true });
    const onNodeScroll = event => {
      if (event.target instanceof Element && event.target.closest("[data-node-card-id]") && event.target.querySelector("[data-port-key]")) schedulePortPositionRefresh();
    };
    canvas.addEventListener("scroll", onNodeScroll, { capture: true, passive: true });
    schedulePortPositionRefresh();

    return () => {
      observer.disconnect();
      mutationObserver?.disconnect();
      canvas.removeEventListener("scroll", onNodeScroll, { capture: true });
    };
  }, [active]);

  React.useEffect(() => () => {
    if (portPositionFrameRef.current) {
      window.cancelAnimationFrame(portPositionFrameRef.current);
      portPositionFrameRef.current = null;
    }
    endViewportNavigation();
  }, []);

  React.useEffect(() => {
    if (!active || metadataLoadedRef.current) return;
    metadataLoadedRef.current = true;
    loadProjects();
  }, [active]);

  React.useEffect(() => {
    if (!active || outputsCollapsed || outputHistoryLoadedRef.current) return;
    loadOutputHistory();
  }, [active, outputsCollapsed]);

  React.useEffect(() => {
    if (!active) return undefined;
    const handleResize = () => updatePortPositions();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [active]);

  React.useEffect(() => {
    if (selectedEdgeId && !edges.some((edge) => edge.id === selectedEdgeId)) {
      selectedEdgeIdRef.current = null;
      setSelectedEdgeId(null);
    }
  }, [edges, selectedEdgeId]);

  React.useEffect(() => {
    selectedEdgeIdRef.current = selectedEdgeId || null;
  }, [selectedEdgeId]);

  React.useEffect(() => {
    if (selectedNodeIds.length) selectedEdgeIdRef.current = null;
  }, [selectedNodeIds]);

  React.useEffect(() => {
    if (!active) return undefined;
    function handleSaveShortcut(event) {
      if (event.target instanceof Element && event.target.closest(".newt-learning-dialog, .newt-confirmation")) return;
      if (event.repeat || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      event.stopPropagation();
      saveProjectRef.current?.();
    }

    window.addEventListener("keydown", handleSaveShortcut, true);
    return () => window.removeEventListener("keydown", handleSaveShortcut, true);
  }, [active]);

  React.useEffect(() => {
    if (!active) return undefined;
    function handleKeyDown(event) {
      if (event.defaultPrevented || [...document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]')].some(element => element.getClientRects().length && !element.closest("[hidden]"))) return;
      const commandKey = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      const shuttleKey = editorShuttleKey(event);
      if (shuttleKey && event.target === canvasRef.current && !dragState && selectedNodeIds.length === 1) {
        const editor = nodes.find(node => node.id === selectedNodeIds[0] && node.type === "editor");
        if (editor) {
          event.preventDefault(); event.stopPropagation();
          const player = editorPlayback(editor.id);
          if (shuttleKey === "k") player.pause(); else player.shuttle(shuttleKey === "j" ? -1 : 1);
          return;
        }
      }

      const editorZoomDirection = editorTimelineZoomDirection(event);
      if (editorZoomDirection && event.target === canvasRef.current && !dragState && selectedNodeIds.length === 1 && !groupView.lockedIds.has(selectedNodeIds[0])) {
        const editor = nodes.find(node => node.id === selectedNodeIds[0] && node.type === "editor");
        if (editor) {
          event.preventDefault();
          updateNode(editor.id, { editorZoom: editorZoomStep(editor.data.editorZoom, editorZoomDirection) });
          return;
        }
      }

      if (event.key === "Backspace" || event.key === "Delete") {
        if (!canDeleteCanvasSelection(event, canvasRef.current)) return;
        if (selectedNodeIds.length) {
          event.preventDefault();
          removeNodes(selectedNodeIds);
          return;
        }
        const edgeId = selectedEdgeIdRef.current || selectedEdgeId;
        if (edgeId && edgesRef.current.some((edge) => edge.id === edgeId)) {
          event.preventDefault();
          removeEdges([edgeId]);
        }
        return;
      }

      const frameItControl = event.target.closest?.(".frame-it-node-body");
      const frameItLocalDraft = event.target.closest?.("[data-frame-it-local-draft]");
      if (frameItControl && !frameItLocalDraft && commandKey && key === "z" && event.shiftKey) {
        event.preventDefault();
        redoGraphChange();
        return;
      }

      if (frameItControl && !frameItLocalDraft && commandKey && key === "y") {
        event.preventDefault();
        redoGraphChange();
        return;
      }

      if (frameItControl && !frameItLocalDraft && commandKey && key === "z") {
        event.preventDefault();
        undoGraphChange();
        return;
      }

      if (event.target.closest?.("input, textarea, select")) return;

      if (commandKey && (key === "=" || key === "+")) {
        event.preventDefault();
        zoomViewportAtCanvasCenter(1.16);
        return;
      }

      if (commandKey && key === "-") {
        event.preventDefault();
        zoomViewportAtCanvasCenter(1 / 1.16);
        return;
      }

      if (commandKey && key === "0") {
        event.preventDefault();
        resetViewportZoom();
        return;
      }

      if (commandKey && key === "z" && event.shiftKey) {
        event.preventDefault();
        redoGraphChange();
        return;
      }

      if (commandKey && key === "y") {
        event.preventDefault();
        redoGraphChange();
        return;
      }

      if (commandKey && key === "z") {
        event.preventDefault();
        undoGraphChange();
        return;
      }

      if (commandKey && key === "c") {
        event.preventDefault();
        copySelection();
        return;
      }

      if (commandKey && key === "v") {
        event.preventDefault();
        pasteSelection();
        return;
      }

    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, selectedNodeIds, selectedEdgeId, nodes, edges, groups, viewport, projectId, projectName, savedProjectName, selectedProjectName, projectPackagePath, dragState]);

  React.useEffect(() => {
    if (!active) return undefined;
    function handlePointerDown(event) {
      if (!event.target.closest?.(".node-context-menu")) {
        setContextMenu(null);
      }
    }

    window.addEventListener("pointerdown", handlePointerDown, true);
    return () => window.removeEventListener("pointerdown", handlePointerDown, true);
  }, [active]);

  React.useLayoutEffect(() => {
    if (!active || !contextMenu) return;
    const canvas = canvasRef.current;
    const menu = contextMenuRef.current;
    if (!canvas || !menu) return;

    const canvasRect = canvas.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const nextPosition = clampContextMenuPosition(contextMenu.x, contextMenu.y, canvasRect, {
      width: menuRect.width,
      height: menuRect.height
    });

    if (Math.abs(nextPosition.x - contextMenu.x) < 0.5 && Math.abs(nextPosition.y - contextMenu.y) < 0.5) return;
    setContextMenu((current) => (current ? { ...current, x: nextPosition.x, y: nextPosition.y } : current));
  }, [active, contextMenu]);

  React.useEffect(() => {
    if (!active) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return;

    function handleWheel(event) {
      handleCanvasWheel(event);
    }

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [active]);

  React.useEffect(() => {
    if (!active) return undefined;
    function blockPagePinchOutsideCanvas(event) {
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.target.closest?.("[data-image-viewport]")) return;

      const canvas = canvasRef.current;
      if (canvas?.contains(event.target)) return;

      event.preventDefault();
      event.stopPropagation();
    }

    function blockBrowserGestureOutsideCanvas(event) {
      if (event.target.closest?.("[data-image-viewport]")) return;
      const canvas = canvasRef.current;
      if (canvas?.contains(event.target)) return;

      event.preventDefault();
      event.stopPropagation();
    }

    window.addEventListener("wheel", blockPagePinchOutsideCanvas, { passive: false, capture: true });
    window.addEventListener("gesturestart", blockBrowserGestureOutsideCanvas, { passive: false, capture: true });
    window.addEventListener("gesturechange", blockBrowserGestureOutsideCanvas, { passive: false, capture: true });
    return () => {
      window.removeEventListener("wheel", blockPagePinchOutsideCanvas, { capture: true });
      window.removeEventListener("gesturestart", blockBrowserGestureOutsideCanvas, { capture: true });
      window.removeEventListener("gesturechange", blockBrowserGestureOutsideCanvas, { capture: true });
    };
  }, [active]);

  function schedulePortPositionRefresh(measurePorts = true) {
    if (measurePorts) measurePortsRef.current = true;
    if (portPositionFrameRef.current) return;
    portPositionFrameRef.current = window.requestAnimationFrame(() => {
      portPositionFrameRef.current = null;
      if (measurePortsRef.current) updatePortPositions();
      measurePortsRef.current = false;
      canvasCallbacks.updateSelectionBounds();
    });
  }

  function applyViewportToCanvas(nextViewport) {
    const scene = sceneRef.current;
    const grid = gridRef.current;
    if (scene) {
      // Inheriting a changing property from the scene restyles every card on each zoom frame.
      for (const stage of scene.getElementsByClassName("preview-compare-stage")) {
        const scale = comparisonHandleScale(nextViewport.scale);
        if (stage.style.getPropertyValue("--comparison-scale") !== scale) {
          stage.style.setProperty("--comparison-scale", scale);
        }
      }
      scene.style.transform = `translate3d(${nextViewport.x}px, ${nextViewport.y}px, 0) scale(${nextViewport.scale})`;
    }
    if (grid) {
      // Translate one oversized tile field instead of repainting the canvas background.
      const gridSize = canvasGridSize * nextViewport.scale;
      if (grid.style.getPropertyValue("--grid-cell") !== `${gridSize}px`) {
        grid.style.setProperty("--grid-cell", `${gridSize}px`);
      }
      const x = positiveModulo(nextViewport.x, gridSize) - gridSize;
      const y = positiveModulo(nextViewport.y, gridSize) - gridSize;
      grid.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  }

  function renderTransientViewport(nextViewport, { commitAfterMs = null } = {}) {
    viewportRef.current = nextViewport;
    canvasRef.current?.classList.add("is-navigating");
    if (!viewportRenderFrameRef.current) {
      viewportRenderFrameRef.current = window.requestAnimationFrame(() => {
        viewportRenderFrameRef.current = null;
        applyViewportToCanvas(viewportRef.current);
      });
    }

    if (viewportCommitTimerRef.current) {
      window.clearTimeout(viewportCommitTimerRef.current);
      viewportCommitTimerRef.current = null;
    }
    if (Number.isFinite(commitAfterMs)) {
      viewportCommitTimerRef.current = window.setTimeout(() => {
        viewportCommitTimerRef.current = null;
        commitTransientViewport();
      }, commitAfterMs);
    }
  }

  function endViewportNavigation() {
    if (viewportCommitTimerRef.current) {
      window.clearTimeout(viewportCommitTimerRef.current);
      viewportCommitTimerRef.current = null;
    }
    if (viewportRenderFrameRef.current) {
      window.cancelAnimationFrame(viewportRenderFrameRef.current);
      viewportRenderFrameRef.current = null;
    }
    canvasRef.current?.classList.remove("is-navigating");
  }

  function commitTransientViewport() {
    endViewportNavigation();
    const nextViewport = viewportRef.current;
    applyViewportToCanvas(nextViewport);
    setViewport((current) => (sameViewport(current, nextViewport) ? current : nextViewport));
  }

  function updatePortPositions() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const nextPositions = {};
    const bounds = new Map();
    const measure = element => {
      if (!bounds.has(element)) bounds.set(element, element.getBoundingClientRect());
      return bounds.get(element);
    };
    canvas.querySelectorAll("[data-port-key]").forEach((element) => {
      const card = element.closest("[data-node-card-id], [data-group-card-id]");
      if (!card || card.hidden) return;
      const cardRect = measure(card);
      const renderedScale = card.offsetWidth > 0 ? cardRect.width / card.offsetWidth : viewportRef.current.scale;
      const scrollSurface = element.closest(".storyboard-scroll-surface");
      nextPositions[element.dataset.portKey] = localPortPointFromRects(
        element.getBoundingClientRect(),
        cardRect,
        renderedScale,
        scrollSurface && measure(scrollSurface)
      );
    });
    setPortPositions((current) => (samePointMap(current, nextPositions) ? current : nextPositions));
  }

  function updateSelectionBounds() {
    if (!showSelectionActions) {
      setSelectionBounds(null);
      return;
    }

    const nextBounds = getSelectionBounds(selectedNodeIds);
    setSelectionBounds((current) => (sameRect(current, nextBounds) ? current : nextBounds));
  }

  function getNodeSetBounds(nodeIds) {
    const bounds = nodeIds.map(getNodeBounds).filter((rect) => rect.right > rect.left && rect.bottom > rect.top);
    return rectBounds(bounds);
  }

  function getSelectionBounds(nodeIds) {
    const bounds = nodeIds.map(getNodeBounds).filter((rect) => rect.right > rect.left && rect.bottom > rect.top);
    for (const group of getSelectedGroupsForNodeIds(nodeIds)) {
      if (group.collapsed || groupView.hiddenGroups.has(group.id)) continue;
      bounds.push(groupToRect(group));
    }
    return rectBounds(bounds);
  }

  function rectBounds(bounds) {
    if (!bounds.length) return null;

    const left = Math.min(...bounds.map((rect) => rect.left));
    const top = Math.min(...bounds.map((rect) => rect.top));
    const right = Math.max(...bounds.map((rect) => rect.right));
    const bottom = Math.max(...bounds.map((rect) => rect.bottom));

    return {
      left,
      top,
      right,
      bottom,
      width: right - left,
      height: bottom - top
    };
  }

  // Only a deliberate move or resize changes membership. Collapsing, running a
  // node, and passing over unrelated cards must never adopt or lose a member.
  function syncGroupMembership() {
    if (!groups.length || !["nodes", "groupResize"].includes(dragState?.type)) return;
    const moved = new Set(dragState.nodes?.filter(start => {
      const node = nodes.find(n => n.id === start.id);
      return node && !groupView.owner.has(node.id) && (node.x !== start.x || node.y !== start.y);
    }).map(n => n.id));
    const next = groups.map(group => {
      if (group.canvasId !== activeCanvasId || group.collapsed || group.locked || groupView.hiddenGroups.has(group.id)) return group;
      const resize = dragState.type === "groupResize" && dragState.groupId === group.id;
      if (!resize && (!moved.size || dragState.groups?.some(start => start.id === group.id))) return group;
      const bounds = groupToRect(group);
      const inside = new Set(group.nodeIds);
      for (const node of visibleNodes) {
        if (groupView.owner.has(node.id) || groupView.lockedIds.has(node.id) || (!resize && !moved.has(node.id))) continue;
        const rect = getNodeBounds(node.id);
        if (pointInRect(bounds, { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 })) inside.add(node.id);
        else inside.delete(node.id);
      }
      const nodeIds = [...inside];
      if (sameStringList(group.nodeIds, nodeIds)) return group;
      return { ...group, nodeIds, exposedPorts: group.exposedPorts?.filter(ref => inside.has(ref.nodeId)) };
    });
    if (next.some((group, i) => group !== groups[i])) setGroups(next);
  }

  const consumedLookRequest = React.useRef("");
  React.useEffect(() => {
    if (!active || !lookRequest || consumedLookRequest.current === lookRequest.id) return;
    consumedLookRequest.current = lookRequest.id;
    const entries = lookRequestNodes(lookRequest.kind, lookRequest.value);
    if (!entries.length) { onLookRequestConsumed?.(); return; }
    const occupied = occupiedPlacementRects(), owner = activeCanvasRef.current;
    let preferred = defaultNodePosition(1);
    const added = entries.map(({ type, data }, index) => {
      const label = type === "style" ? "Style" : type === "transfer" ? "Mood Board" : "Text";
      const count = nodesRef.current.filter(node => node.type === type).length + index + 1;
      const node = { id: createNodeId(type), type, canvasId: owner, ...preferred, data: { ...createNodeData(type, label, count), ...data } };
      const rect = estimatedNodeRect(node), width = rect.right - rect.left, height = rect.bottom - rect.top;
      Object.assign(node, nearbyNodePosition({ width, height }, preferred, occupied));
      occupied.push({ left: node.x, top: node.y, right: node.x + width, bottom: node.y + height });
      preferred = { x: node.x + width + 60, y: node.y };
      return node;
    });
    pushUndoSnapshot();
    setNodes(current => [...current, ...added]);
    setSelectedEdgeId(null);
    setSelectedNodeIds(added.map(node => node.id));
    setSaveStatus(`Added ${added.length} ${added.length === 1 ? "node" : "nodes"} from Looks`);
    onLookRequestConsumed?.();
  }, [active, lookRequest]);

  function addNode(type, position) {
    if (!nodeCatalog.some((entry) => entry.type === type)) return;
    const existingNewt = type === "myNewt" && nodesRef.current.find((node) => node.type === "myNewt");
    if (existingNewt) { switchCanvas(existingNewt.canvasId); setSelectedNodeIds([existingNewt.id]); setContextMenu(null); return; }
    if (type === "myNewt" && !projectId) setProjectId(createNodeId("project"));
    const count = nodesRef.current.filter((node) => node.type === type).length + 1;
    const spec = nodeCatalog.find((item) => item.type === type);
    const nodePosition = position || defaultNodePosition(count);
    const nodeId = createNodeId(type);
    const nextNode = {
      id: nodeId,
      type,
      x: nodePosition.x,
      y: nodePosition.y,
      data: createNodeData(type, spec?.label || "Node", count)
    };
    pushUndoSnapshot();
    setSelectedEdgeId(null);
    setNodes((current) => [...current, nextNode]);
    setSelectedNodeIds([nodeId]);
    setContextMenu(null);
  }

  function createNodeData(type, label, count) {
    const data = createDefaultNodeData(type, label, count);
    if (type === "explore") {
      const model = enabledImageModels.includes(data.model) ? data.model : enabledImageModels.find(item => exploreModels.includes(item)) || data.model;
      return { ...data, ...imageModelSelectionPatch(data, model, generationProvider) };
    }
    if (type === "imageModel") {
      const model = enabledImageModels.includes(data.model)
        ? data.model
        : enabledImageModels[0] || data.model;
      return {
        ...data,
        ...imageModelSelectionPatch(data, model)
      };
    }
    if (type === "coverage") {
      const model = enabledCoverageModels.includes(data.model) ? data.model : enabledCoverageModels[0] || data.model;
      return {
        ...data,
        model,
        resolution: normalizeImageModelResolutionForModel(data.resolution, model),
        ...(isOpenAiImage26Model(model) && generationProvider === "krea" ? openAiImage26KreaSelection({ ...data, model }) : {})
      };
    }
    if (type === "storyboard") return { ...data, ...storyboardImageSettings(data, generationProvider) };
    if (type === "videoModel") {
      const model = enabledVideoModels[0] || videoDefaultModel;
      return {
        ...data,
        ...videoModelSelectionPatch(data, model)
      };
    }
    return data;
  }

  function defaultNodePosition(count) {
    const canvas = canvasRef.current;
    if (!canvas) {
      return {
        x: 180 + count * 28,
        y: 160 + count * 24
      };
    }

    const rect = canvas.getBoundingClientRect();
    const sceneCenter = screenToScene(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const cascadeOffset = ((count - 1) % 6) * 28;
    return {
      x: sceneCenter.x - 170 + cascadeOffset,
      y: sceneCenter.y - 120 + cascadeOffset
    };
  }

  function pointerNodePosition(event) {
    const canvas = canvasRef.current;
    if (!canvas) return null;

    const rect = canvas.getBoundingClientRect();
    const clientX = clamp(event.clientX, rect.left + 16, rect.right - 16);
    const clientY = clamp(event.clientY, rect.top + 16, rect.bottom - 16);
    return screenToScene(clientX, clientY);
  }

  function createMediaNodeFromOutputItem(item, position) {
    const outputNodeType = nodeTypeForOutputItem(item);
    if (!outputNodeType) {
      setSaveStatus("That output type cannot create a node yet");
      return;
    }
    const is3DOutput = outputNodeType === "model3d";
    const type = is3DOutput ? "utility" : outputNodeType;

    const count = nodesRef.current.filter((node) => node.type === type).length + 1;
    const spec = nodeCatalog.find((catalogItem) => catalogItem.type === type);
    const nodePosition = position || defaultNodePosition(count);
    const nodeId = createNodeId(type);
    const fileName = item.fileName || fileNameFromLocalUrl(item.url);
    const mediaType = is3DOutput ? "model3d" : item.type;
    const resultItem = {
      url: item.url,
      thumbnailUrl: item.thumbnailUrl || "",
      type: mediaType,
      label: item.label || fileName || `${capitalizeMediaType(mediaType)} output`,
      fileName,
      mimeType: item.mimeType || mimeForOutputItem(item),
      createdAt: item.createdAt || ""
    };
    const defaultData = createDefaultNodeData(type, spec?.label || "Node", count);
    const nextNode = {
      id: nodeId,
      type,
      x: nodePosition.x,
      y: nodePosition.y,
      data: {
        ...defaultData,
        ...(is3DOutput ? utilityImageModelSelectionPatch(defaultData, utilityImageModelNames.model3d) : {}),
        fileName,
        storedFileName: "",
        mimeType: resultItem.mimeType,
        mediaType,
        resultType: mediaType,
        resultUrl: item.url,
        thumbnailUrl: item.thumbnailUrl || "",
        resultItems: [resultItem],
        selectedResultIndex: 0,
        status: "ready",
        error: ""
      }
    };

    pushUndoSnapshot();
    setSelectedEdgeId(null);
    setNodes((current) => [...current, nextNode]);
    setSelectedNodeIds([nodeId]);
    setSaveStatus(`Created ${spec?.label || "node"} from ${fileName || "output"}`);
  }

  async function createMediaNodesFromFiles(fileList, position) {
    const files = Array.from(fileList || [])
      .map((file) => {
        const uploadType = nodeTypeForDroppedFile(file);
        return { file, uploadType, type: uploadType === "model3d" ? "utility" : uploadType };
      })
      .filter((item) => item.type);

    if (!files.length) {
      setSaveStatus("Drop an image, video, audio, 3D model, or text file");
      return;
    }

    const stamp = Date.now();
    const typeCounts = new Map();
    nodeCatalog.forEach((item) => {
      typeCounts.set(item.type, nodesRef.current.filter((node) => node.type === item.type).length);
    });

    const droppedNodes = files.map(({ file, type, uploadType }, index) => {
      const nextCount = (typeCounts.get(type) || 0) + 1;
      typeCounts.set(type, nextCount);
      const spec = nodeCatalog.find((item) => item.type === type);
      const nodeId = createNodeId(type, `drop-${stamp}-${index}`);
      const nodePosition = {
        x: Math.round((position?.x ?? defaultNodePosition(nextCount).x) + index * 38),
        y: Math.round((position?.y ?? defaultNodePosition(nextCount).y) + index * 38)
      };
      const defaultData = createDefaultNodeData(type, spec?.label || "Node", nextCount);
      const specializedData = uploadType === "model3d"
        ? utilityImageModelSelectionPatch(defaultData, utilityImageModelNames.model3d)
        : {};
      return {
        id: nodeId,
        type,
        x: nodePosition.x,
        y: nodePosition.y,
        file,
        uploadType,
        data: {
          ...defaultData,
          ...specializedData,
          title: fileBaseName(file.name) || defaultData.title,
          fileName: file.name,
          ...(type === "plainText" ? { text: "" } : { status: "uploading", error: "", resultUrl: "" })
        }
      };
    });

    pushUndoSnapshot();
    setSelectedEdgeId(null);
    setNodes((current) => [
      ...current,
      ...droppedNodes.map(({ file: _file, uploadType: _uploadType, ...node }) => node)
    ]);
    setSelectedNodeIds(droppedNodes.map((node) => node.id));
    setSaveStatus(`Importing ${droppedNodes.length} file${droppedNodes.length === 1 ? "" : "s"}...`);

    await Promise.all(
      droppedNodes.map(async (node) => {
        if (node.type === "plainText") {
          try {
            const text = await node.file.text();
            updateNode(node.id, { text, status: "ready", error: "" });
          } catch (error) {
            updateNode(node.id, { text: error.message || "Could not read text file.", status: "error", error: error.message || "Could not read text file." });
          }
          return;
        }

        await uploadDroppedFileToNode(node.id, node.uploadType || node.type, node.file);
      })
    );
  }

  async function uploadDroppedFileToNode(nodeId, type, file) {
    try {
      const asset = await uploadNodeAsset(file, type);
      const mediaType = type === "model3d" ? "model3d" : asset.mediaType;
      const resultItem = {
        url: asset.localUrl,
        type: mediaType,
        label: asset.fileName || file.name || `${capitalizeMediaType(mediaType)} upload`,
        fileName: asset.fileName || file.name,
        mimeType: asset.mimeType
      };

      updateNode(nodeId, {
        fileName: asset.fileName,
        storedFileName: asset.storedFileName,
        mimeType: asset.mimeType,
        mediaType,
        resultType: mediaType,
        resultUrl: asset.localUrl,
        resultItems: [resultItem],
        selectedResultIndex: 0,
        status: "ready",
        error: ""
      });
    } catch (error) {
      updateNode(nodeId, {
        status: "error",
        error: error.message || "Upload failed."
      });
    }
  }

  function handleCanvasDragOver(event) {
    if (hasImageEditorThumbnailDrag(event.dataTransfer)) {
      event.preventDefault(); event.dataTransfer.dropEffect = isImageEditorCanvasDropTarget(event.target) ? "copy" : "none"; return;
    }
    if (hasOutputItemDragData(event.dataTransfer) || hasSupportedDroppedFile(event.dataTransfer?.items || event.dataTransfer?.files)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  }

  function handleCanvasDrop(event) {
    if (hasImageEditorThumbnailDrag(event.dataTransfer)) { void imageEditorThumbnailDrag.drop(event, pointerNodePosition(event)); return; }
    const outputItem = outputItemFromDataTransfer(event.dataTransfer);
    const files = event.dataTransfer?.files;
    const storyboardFrameDropTarget = event.target.closest?.("[data-storyboard-node-id][data-storyboard-frame-id]");
    if (storyboardFrameDropTarget) {
      const storyboardNode = nodesRef.current.find((node) => node.id === storyboardFrameDropTarget.dataset.storyboardNodeId);
      const frameId = storyboardFrameDropTarget.dataset.storyboardFrameId;
      const imageFile = firstAcceptedFile(files, "image");
      if (storyboardNode && frameId && (outputItem?.type === "image" || imageFile)) {
        event.preventDefault();
        event.stopPropagation();
        importImageToStoryboardFrame(storyboardNode, frameId, outputItem?.type === "image" ? { outputItem } : { file: imageFile });
        return;
      }
    }
    if (!outputItem && !hasSupportedDroppedFile(files)) return;

    event.preventDefault();
    event.stopPropagation();
    const position = pointerNodePosition(event);
    if (outputItem) {
      createMediaNodeFromOutputItem(outputItem, position);
      return;
    }
    createMediaNodesFromFiles(files, position);
  }

  function removeNode(nodeId) {
    removeNodes([nodeId]);
  }

  function removeNodes(nodeIds) {
    if (!nodeIds.length) return;
    if (groups.some(group => group.locked && group.nodeIds.some(id => nodeIds.includes(id)))) {
      setSaveStatus("Unlock the group before deleting its nodes");
      return;
    }
    pushUndoSnapshot();
    const ids = new Set(nodeIds);
    setNodes((current) => current.filter((node) => !ids.has(node.id)));
    setEdges((current) => current.filter((edge) => !ids.has(edge.from.nodeId) && !ids.has(edge.to.nodeId)));
    setGroups((current) =>
      current.map((group) => group.canvasId !== activeCanvasRef.current ? group : ({ ...group, nodeIds: (group.nodeIds || []).filter((id) => !ids.has(id)), exposedPorts: group.exposedPorts?.filter(ref => !ids.has(ref.nodeId)) })).filter((group) => group.canvasId !== activeCanvasRef.current || group.nodeIds.length)
    );
    setSelectedNodeIds((current) => current.filter((id) => !ids.has(id)));
    setSelectedEdgeId((current) => {
      const edge = edges.find((item) => item.id === current);
      return edge && (ids.has(edge.from.nodeId) || ids.has(edge.to.nodeId)) ? null : current;
    });
  }

  function removeEdges(edgeIds) {
    if (!edgeIds.length) return;
    const ids = new Set(edgeIds);
    if (edgesRef.current.some(edge => ids.has(edge.id) && lockedGroupConnection(groupView, edge.from, edge.to))) {
      setSaveStatus("Unlock the group before changing its internal connections");
      return;
    }
    pushUndoSnapshot();
    const autoAspectInputsRemoved = new Set(
      edgesRef.current
        .filter((edge) => ids.has(edge.id))
        .filter((edge) => edge.to.port === "imageIn" && isAutoAspectNode(nodesRef.current.find((node) => node.id === edge.to.nodeId)))
        .map((edge) => edge.to.nodeId)
    );
    const coverageInputsRemoved = new Set(
      edgesRef.current
        .filter((edge) => ids.has(edge.id))
        .filter((edge) => edge.to.port === "imageIn" && isCoverageNode(nodesRef.current.find((node) => node.id === edge.to.nodeId)))
        .map((edge) => edge.to.nodeId)
    );
    setEdges((current) => current.filter((edge) => !ids.has(edge.id)));
    autoAspectInputsRemoved.forEach((nodeId) => updateNode(nodeId, resetAutoAspectOutputPatch()));
    coverageInputsRemoved.forEach((nodeId) => updateNode(nodeId, resetCoverageOutputPatch()));
    selectedEdgeIdRef.current = null;
    setSelectedEdgeId(null);
    setSaveStatus(`${edgeIds.length} connection${edgeIds.length === 1 ? "" : "s"} deleted`);
  }

  function createBatchFromSelection() {
    if (selectedNodeIds.length < 2) return;
    if (selectedNodeIds.some(id => groupView.lockedIds.has(id) || groupView.owner.has(id))) {
      return setSaveStatus("Expand and unlock the selected group before batching its nodes");
    }
    const selected = selectedNodeIds.map(id => nodesRef.current.find(node => node.id === id));
    if (selected.some(node => !node || node.canvasId !== activeCanvasId)) return;
    const bounds = rectBounds(selected.map(placementRect));
    const id = createNodeId("batch");
    const batch = createBatchInputs(id, selected, outputPortDefinitionsForNode, portKindForNodePort, portColors);
    if (batch.issue) return setSaveStatus(batch.issue);
    const node = { id, type: "batch", canvasId: activeCanvasId, x: 0, y: 0, data: { title: "Batch", batchSlots: batch.slots } };
    const size = estimatedNodeRect(node);
    const rowsHeight = size.bottom - batchFooterHeight;
    const position = nearbyNodePosition({ width: size.right, height: size.bottom },
      { x: bounds.right + 100, y: bounds.top + (bounds.height - rowsHeight) / 2 }, occupiedPlacementRects());
    addActionGraph({ nodes: [{ ...node, ...position }], edges: batch.edges });
    focusCanvasSelection(canvasRef.current);
  }

  function createGroupFromSelection() {
    if (selectedNodeIds.length < 2) return;

    if (selectedNodeIds.some(id => groupView.lockedIds.has(id))) {
      setSaveStatus("Unlock the selected group before regrouping its nodes");
      return;
    }
    if (selectedNodeIds.some(id => groupView.owner.has(id))) {
      setSaveStatus("Expand the selected group before regrouping its nodes");
      return;
    }
    const existing = visibleGraph.groups.find(group => group.nodeIds.length === selectedNodeIds.length && group.nodeIds.every(id => selectedNodeSet.has(id)));
    if (existing) { setSaveStatus("These nodes are already grouped"); return; }
    const bounds = getNodeSetBounds(selectedNodeIds);
    if (!bounds) {
      setSaveStatus("Could not find selected node bounds");
      return;
    }

    pushGroupUndo();
    const color = groupPalette[groups.length % groupPalette.length];
    const group = {
      id: `group-${Date.now()}`,
      name: `Group ${groups.length + 1}`,
      color,
      x: Math.round(bounds.left - groupPadding.x),
      y: Math.round(bounds.top - groupPadding.top),
      width: Math.round(Math.max(groupSizeFloor, bounds.width + groupPadding.x * 2)),
      height: Math.round(Math.max(groupSizeFloor, bounds.height + groupPadding.top + groupPadding.bottom)),
      nodeIds: [...selectedNodeIds]
    };

    setGroups((current) => [...current, group]);
    setSelectedNodeIds([]);
    setSelectedEdgeId(null);
    setSaveStatus(`Grouped ${selectedNodeIds.length} nodes`);
  }

  function toggleCanvasSnap() {
    const enabled = !snapToGrid;
    setSnapToGrid(enabled);
    rememberCanvasSnapToGrid(enabled);
  }

  function arrangeSelectedNodes() {
    if (selectedNodeIds.length < 2 || dragState) return;
    const currentNodes = nodesRef.current.filter(node => node.canvasId === activeCanvasId);
    const next = arrangeNodesOnGrid(currentNodes, selectedNodeIds, {
      bounds: new Map(currentNodes.map(node => [node.id, placementRect(node)])),
      groups: visibleGraph.groups
    });
    if (!next.changed) { setSaveStatus("Selected nodes are already aligned"); return; }
    pushUndoSnapshot();
    setNodes(current => [...current.filter(node => node.canvasId !== activeCanvasId), ...next.nodes]);
    setGroups(current => [...current.filter(group => group.canvasId !== activeCanvasId), ...next.groups]);
    const canvas = canvasRef.current, bounds = next.bounds;
    if (canvas && bounds) {
      const scale = Math.max(viewportScaleFloor, Math.min(viewportRef.current.scale,
        Math.max(1, canvas.clientWidth - 96) / (bounds.right - bounds.left), Math.max(1, canvas.clientHeight - 160) / (bounds.bottom - bounds.top)));
      renderTransientViewport({ scale, x: canvas.clientWidth / 2 - (bounds.left + bounds.right) / 2 * scale,
        y: canvas.clientHeight / 2 + 20 - (bounds.top + bounds.bottom) / 2 * scale });
      commitTransientViewport();
    }
    focusCanvasSelection(canvasRef.current);
    schedulePortPositionRefresh();
    setSaveStatus(`Aligned ${selectedNodeIds.length} nodes`);
  }

  function updateGroup(groupId, patch) {
    setGroups((current) => current.map((group) => (group.id === groupId ? { ...group, ...patch } : group)));
  }

  function removeGroup(groupId) {
    pushGroupUndo();
    setGroups((current) => current.filter((group) => group.id !== groupId));
    setSaveStatus("Group removed");
  }

  function toggleGroup(group, key) {
    if (key === "collapsed" && !group.collapsed && !canCollapseGroup(group, visibleGraph.groups)) {
      setSaveStatus(group.nodeIds.length ? "Expand the overlapping group first" : "This group is empty");
      return;
    }
    const reposition = key === "collapsed" && (group.collapsed || Boolean(group.expansionMoves?.length));
    pushGroupUndo(reposition);
    if (reposition) pendingGroupLayout.current = group.id;
    updateGroup(group.id, { [key]: !group[key] });
    setActionMenu(null);
    setSelectedNodeIds([]);
    setSelectedEdgeId(null);
    setHoveredEdge(null);
    setDraftEdge(null);
    focusCanvasSelection(canvasRef.current);
  }

  function togglePortExposure(groupId, ref) {
    const group = visibleGraph.groups.find(g => g.id === groupId);
    if (!group || groupView.lockedIds.has(ref.nodeId) || !group.nodeIds.includes(ref.nodeId)) return;
    const ports = group.exposedPorts || [];
    const rest = ports.filter(p => !groupPortMatches(p, ref));
    pushGroupUndo();
    updateGroup(groupId, { exposedPorts: rest.length === ports.length ? [...ports, ref] : rest });
    focusCanvasSelection(canvasRef.current);
    setSaveStatus(rest.length === ports.length ? "Exposed on " + group.name : "Manual exposure removed");
  }

  function startGroupDrag(event, group) {
    if (event.button !== 0 || event.target.closest("input, textarea, select, button, .group-resize-handle")) return;
    if (group.locked && !group.collapsed && !event.target.closest(".group-header")) return;
    event.preventDefault();
    event.stopPropagation();
    focusCanvasSelection(canvasRef.current);
    const ids = new Set(group.nodeIds);
    if (event.shiftKey || (group.collapsed && group.nodeIds.every(id => selectedNodeSet.has(id)))) {
      selectedNodeIds.forEach(id => ids.add(id));
    }
    // An overlapping backdrop must not pull individual nodes out of a compact group.
    for (const card of groupView.cards.values()) {
      if (!card.members.every(n => ids.has(n.id))) card.members.forEach(n => ids.delete(n.id));
    }
    const selected = wholeGroupSelection(groupView, ids);
    const members = nodes.filter(node => selected.includes(node.id));
    const movable = getSelectedGroupsForNodeIds(selected);
    if (!movable.includes(group)) movable.push(group);
    const capture = event.target.closest("header, .group-header") || event.currentTarget;
    capture.setPointerCapture(event.pointerId);
    setSelectedNodeIds(selected);
    setSelectedEdgeId(null);
    groupMovePending.current = true;
    setDragState({
      type: "nodes",
      groupMove: true,
      snapAnchor: group.collapsed ? { x: group.x, y: group.y } : canvasDragAnchor(members, group),
      startPointer: screenToScene(event.clientX, event.clientY),
      groups: movable.map(({ id, x, y }) => ({ id, x, y })),
      nodes: members.map(({ id, x, y }) => ({ id, x, y }))
    });
  }

  function startGroupResize(event, group) {
    event.preventDefault();
    event.stopPropagation();
    pushGroupUndo();
    const pointer = screenToScene(event.clientX, event.clientY);

    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedEdgeId(null);
    setDragState({
      type: "groupResize",
      groupId: group.id,
      startPointer: pointer,
      group: {
        width: group.width,
        height: group.height
      }
    });
  }

  function captureTextareaHeightsForSave(currentNodes = nodesRef.current) {
    const preparedNodes = mergeTextareaHeightsFromCanvas(currentNodes, canvasRef.current);
    if (preparedNodes === currentNodes) return currentNodes;
    nodesRef.current = preparedNodes;
    setNodes(preparedNodes);
    return preparedNodes;
  }

  function updateNode(nodeId, patch) {
    const previous = nodesRef.current.find((node) => node.id === nodeId);
    if (previous?.type === "utility" && !isCoverageNode(previous) && isCoverageNode({ ...previous, data: { ...previous.data, ...patch } })) {
      patch = { ...utilityImageModelSelectionPatch(previous.data, utilityImageModelNames.coverage), ...patch };
    }
    if (previous?.type === "utility") {
      const nextIsLayers = isLayersNode({ ...previous, data: { ...previous.data, ...patch } });
      if (isLayersNode(previous) && !nextIsLayers && (previous.data.layersJob || previous.data.layersPsdJob)) return;
      if (!isLayersNode(previous) && nextIsLayers) patch = { ...patch, ...normalizeLayersData({ ...previous.data, ...patch }) };
      patch = reframeUtilityTransition(previous.data, patch);
      if (!patch) return;
    }
    let nextUtilityData = null;
    let nextCameraData = null;
    let nextStyleData = null;
    let nextSkillDirectorData = null;
    let nextVideoModelData = null;
    const cameraPresetChanged = ["shotPreset", "lensPreset", "typePreset"].some((key) => Object.prototype.hasOwnProperty.call(patch, key));
    const styleOutputMaybeChanged = ["stylePreset", "libraryStyle", "gradePreset", "precisePalette", "customPaletteRgbText", "customPaletteColors", "customPalettePreviewUrl"].some((key) => Object.prototype.hasOwnProperty.call(patch, key));
    setNodes((current) => {
      const shouldUpdateConnectedPreviews = Array.isArray(patch.resultItems) && patch.resultItems.some((item) => item?.url);
      const nextNodes = current.map((node) =>
        node.id === nodeId
          ? (() => {
              const data = {
                ...node.data,
                ...patch
              };
              if (node.type === "utility") nextUtilityData = data;
              if (node.type === "camera") nextCameraData = data;
              if (node.type === "style") nextStyleData = data;
              if (node.type === "skillDirector") nextSkillDirectorData = data;
              if (node.type === "videoModel") nextVideoModelData = data;
              if (node.type === "character") Object.assign(data, characterOutputState(data));
              return {
                ...node,
                data
              };
            })()
          : node
      );
      const synced = previous?.type === "character"
        ? syncDirectorWardrobes(nextNodes, edgesRef.current, current.find(node => node.id === nodeId) || previous)
        : nextNodes;
      const updatedNodes = shouldUpdateConnectedPreviews ? syncConnectedPreviewNodes(synced, nodeId, edgesRef.current) : synced;
      nodesRef.current = updatedNodes;
      return updatedNodes;
    });

    if (nextUtilityData && ("utilityMode" in patch || "utilityImageModel" in patch || "utilityVideoModel" in patch)) {
      const activePorts = new Set(utilityInputPortIds(nextUtilityData.utilityMode, nextUtilityData.utilityImageModel, nextUtilityData.utilityVideoModel));
      setEdges((current) =>
        current.filter((edge) => {
          const staleOutput = ("utilityMode" in patch || "utilityImageModel" in patch || "utilityVideoModel" in patch) && edge.from.nodeId === nodeId;
          const inactiveInput = edge.to.nodeId === nodeId && !activePorts.has(edge.to.port);
          return !staleOutput && !inactiveInput;
        })
      );
    }

    if (nextStyleData && styleOutputMaybeChanged && !styleOutputEnabled(nextStyleData)) {
      setEdges((current) => current.filter((edge) => !(edge.from.nodeId === nodeId && edge.from.port === "styleOut")));
      setSelectedEdgeId((current) => {
        const selectedEdge = edgesRef.current.find((edge) => edge.id === current);
        return selectedEdge?.from.nodeId === nodeId && selectedEdge?.from.port === "styleOut" ? null : current;
      });
    }

    if (nextCameraData && cameraPresetChanged && !hasCameraPreset({ data: nextCameraData })) {
      setEdges((current) => current.filter((edge) => !(edge.from.nodeId === nodeId && edge.from.port === "cameraOut")));
      setSelectedEdgeId((current) => {
        const selectedEdge = edgesRef.current.find((edge) => edge.id === current);
        return selectedEdge?.from.nodeId === nodeId && selectedEdge?.from.port === "cameraOut" ? null : current;
      });
    }

    if (
      nextSkillDirectorData
      && ("skillDirectorBuilt" in patch || "resultText" in patch)
      && (!nextSkillDirectorData.skillDirectorBuilt || !nextSkillDirectorData.resultText)
      && !nextSkillDirectorData.skillDirectorOutputStale
      && !isFilmDirectorSceneTransitionPatch(patch)
    ) {
      // Keep Director wires even when the prompt is cleared. Disconnecting one
      // would silently make the Video Model's standalone prompt runnable again.
      const stalePromptEdge = edge => edge?.from.nodeId === nodeId && edge.from.port === "promptOut";
      setEdges((current) => current.filter(edge => !stalePromptEdge(edge)));
      setSelectedEdgeId((current) => {
        const selectedEdge = edgesRef.current.find((edge) => edge.id === current);
        return stalePromptEdge(selectedEdge) ? null : current;
      });
    }

    if (nextVideoModelData && "model" in patch && !videoModelSupportsFilmDirector(nextVideoModelData.model)) {
      setEdges((current) => current.filter((edge) => !(edge.to.nodeId === nodeId && edge.to.port === "directorIn")));
      setSelectedEdgeId((current) => {
        const selectedEdge = edgesRef.current.find((edge) => edge.id === current);
        return selectedEdge?.to.nodeId === nodeId && selectedEdge?.to.port === "directorIn" ? null : current;
      });
    }
  }

  async function uploadMediaAsset(node, file) {
    if (!file) return;
    if (node.type === "audioModel") {
      if (node.data.status === "running") return;
      pushUndoSnapshot();
      updateNode(node.id, { status: "uploading", error: "" });
      try {
        if (!/\.(mp3|wav|m4a)$/i.test(file.name)) throw new Error("Upload an MP3, WAV, or M4A speech recording.");
        const asset = await uploadNodeAsset(file, "audio");
        updateNode(node.id, { sourceAudioUrl: asset.localUrl, sourceAudioName: asset.fileName, status: "idle", error: "" });
      } catch (error) { updateNode(node.id, { status: "error", error: error.message }); }
      return;
    }
    const isModel3DUpload = isModel3DNode(node);

    if (isModel3DUpload && !/\.glb$/i.test(file.name || "")) {
      updateNode(node.id, {
        status: "error",
        error: "Open only supports .glb files for 3D nodes."
      });
      return;
    }

    pushUndoSnapshot();
    updateNode(node.id, {
      fileName: file.name,
      status: "uploading",
      error: "",
      resultUrl: ""
    });

    const form = new FormData();
    appendWorkflowContextToForm(form);
    form.append("nodeType", isModel3DUpload ? "model3d" : node.type);
    form.append("asset", file);

    try {
      const { response, data } = await nodeApi.uploadAsset(form);
      if (!response.ok) throw new Error(data.error || "Upload failed.");
      const asset = data.asset || {};

      if (isModel3DUpload) {
        const nextItems = appendResultItems(
          existingResultItemsForNode(node, "model3d"),
          [
            {
              url: asset.localUrl,
              type: "model3d",
              label: asset.fileName || "Imported GLB"
            }
          ],
          "model3d"
        );

        updateNode(node.id, {
          fileName: asset.fileName,
          storedFileName: asset.storedFileName,
          mimeType: asset.mimeType,
          mediaType: "model3d",
          resultUrl: asset.localUrl,
          resultItems: nextItems,
          selectedResultIndex: Math.max(0, nextItems.length - 1),
          resultType: "model3d",
          status: "ready",
          error: ""
        });
        return;
      }

      updateNode(node.id, {
        fileName: asset.fileName,
        storedFileName: asset.storedFileName,
        mimeType: asset.mimeType,
        mediaType: asset.mediaType,
        resultUrl: asset.localUrl,
        status: "ready",
        error: ""
      });
    } catch (error) {
      updateNode(node.id, {
        status: "error",
        error: error.message
      });
    }
  }

  function syncConnectedPreviewNodes(nextNodes, sourceNodeId, currentEdges) {
    const routes = new Set([sourceNodeId]);
    for (const edge of currentEdges) {
      if (edge.from.nodeId === sourceNodeId && edge.to.port.startsWith("batchIn")) routes.add(edge.to.nodeId);
    }
    const hasPreviewConnection = currentEdges.some((edge) => routes.has(edge.from.nodeId) && edge.to.port === "sourceIn");
    if (!hasPreviewConnection) return nextNodes;

    const incomingByPreview = buildIncomingByNode(nextNodes, currentEdges);
    return nextNodes.map((node) => {
      if (node.type !== "preview") return node;
      const incomingSources = incomingByPreview[node.id]?.sourceIn || [];
      if (!incomingSources.some(({ source }) => routes.has(source.id))) return node;

      const previewSources = connectedPreviewSources(incomingSources, incomingByPreview);
      const sourceGroup = previewSources.find(source => source.sourceNodeId === sourceNodeId)
        || previewSources.find(source => source.items.some(item => item.sourceNodeId === sourceNodeId));
      if (!sourceGroup) return node;
      const matches = item => item.sourceNodeId === sourceNodeId;
      const selected = sourceGroup.items.findIndex(item => matches(item) && item.sourceSelectedResult);
      const index = selected >= 0 ? selected : Math.max(0, sourceGroup.items.findLastIndex(matches));
      return { ...node, data: { ...node.data, ...previewSelectionPatch(sourceGroup, index) } };
    });
  }


  function addImageEditorOutput(nodeId, document, { position } = {}) {
    const editor = nodesRef.current.find(node => node.id === nodeId && node.type === "imageEditor");
    if (!editor) throw new Error("The Image Editor is no longer on this canvas.");
    const imageNode = imageEditorImageNode(nodesRef.current, nodeId, document, {
      position,
      editorRect: placementRect(editor), occupied: occupiedPlacementRects(new Set(), editor.canvasId),
      imageData: createDefaultNodeData("image", "Image", 1)
    });
    pushUndoSnapshot(editor.canvasId);
    nodesRef.current = [...nodesRef.current, imageNode];
    setNodes(nodesRef.current);
    if (editor.canvasId === activeCanvasRef.current) {
      setSelectedNodeIds([imageNode.id]); setSelectedEdgeId(null);
      void settleNewNodePlacement(imageNode.id).catch(() => {});
    }
    setSaveStatus("Added Image from Image Editor");
  }

  function captureEditorStill(nodeId, jobId, result) {
    const editor = nodesRef.current.find(node => node.id === nodeId && node.type === "editor");
    if (!editor) return;
    const completed = completeEditorStillCapture(nodesRef.current, nodeId, jobId, result, {
      editorRect: placementRect(editor), occupied: occupiedPlacementRects(new Set(), editor.canvasId),
      imageData: createDefaultNodeData("image", "Image", 1)
    });
    if (!completed) return;
    // Undo removes the new node, not the saved still, and must not resume its finished job.
    nodesRef.current = completed.completedNodes;
    if (completed.imageNode) pushUndoSnapshot(editor.canvasId);
    nodesRef.current = completed.nodes;
    setNodes(completed.nodes);
    if (completed.imageNode && editor.canvasId === activeCanvasRef.current) {
      void settleNewNodePlacement(completed.imageNode.id).catch(() => {});
      setPreviewLightboxItem({ ...completed.still, editContext: { type: "nodeResult", nodeId: completed.imageNode.id, itemIndex: 0 } });
    }
  }

  async function captureFrameItFrame(node, imageDataUrl) {
    pushUndoSnapshot();
    updateNode(node.id, { status: "uploading", error: "" });

    try {
      const frameItScene = normalizeFrameItScene(node.data.frameItScene);
      const { response, data } = await nodeApi.composerFrame({
        ...workflowRequestContext(),
        imageDataUrl,
        captureKind: "frame-it",
        nodeId: node.id,
        nodeTitle: node.data.title,
        aspectRatio: node.data.frameItAspectRatio || "16:9",
        figureCount: frameItScene.figures.length
      }, "Frame It capture");
      if (!response.ok) throw new Error(data.error || "Frame It capture failed.");

      const currentNode = nodesRef.current.find((item) => item.id === node.id) || node;
      const existingItems = existingResultItemsForNode(currentNode, "image");
      const nextItems = appendResultItems(existingItems, [{
        url: data.image.localUrl,
        type: "image",
        label: `Frame It pose ${existingItems.length + 1}`,
        fileName: data.image.fileName,
        mimeType: data.image.mimeType,
        cost: data.cost
      }], "image");

      updateNode(node.id, {
        fileName: data.image.fileName,
        mimeType: data.image.mimeType,
        mediaType: "image",
        resultUrl: data.image.localUrl,
        resultItems: nextItems,
        selectedResultIndex: Math.max(0, nextItems.length - 1),
        status: "complete",
        error: ""
      });
      setSaveStatus("Frame It pose captured");
      loadOutputHistory();
    } catch (error) {
      updateNode(node.id, { status: "error", error: error.message });
      throw error;
    }
  }

  async function generateFrameItMedia(node, imageDataUrl, mode = "image") {
    pushUndoSnapshot();
    updateNode(node.id, { status: "uploading", error: "" });

    try {
      if (mode === "video" && node.data.frameItVideoModel != null && !videoModelOptions.includes(node.data.frameItVideoModel)) {
        throw new Error("This saved video model is unavailable. Use a Video Model node with an available model.");
      }
      const frameItScene = normalizeFrameItScene(node.data.frameItScene);
      const { response: guideResponse, data: guideData } = await nodeApi.composerFrame({
        ...workflowRequestContext(),
        imageDataUrl,
        captureKind: "frame-it-guide",
        nodeId: node.id,
        nodeTitle: node.data.title,
        aspectRatio: node.data.frameItAspectRatio || "16:9",
        figureCount: frameItScene.figures.length
      }, "Frame It guide");
      if (!guideResponse.ok) throw new Error(guideData.error || "Frame It guide capture failed.");

      updateNode(node.id, { status: "running", error: "" });
      const prompt = frameItGenerationPrompt({
        mode,
        shotPresetId: node.data.frameItShotPreset,
        subject: node.data.frameItSubjectPrompt,
        environment: node.data.frameItEnvironmentPrompt,
        style: node.data.frameItStylePrompt,
        prompt: node.data.frameItPrompt,
        cameraMotion: node.data.frameItCameraMotion,
        useCharacterSheet: node.data.frameItCharacterSheet !== false,
        useEnvironmentSheet: node.data.frameItEnvironmentSheet !== false
      });
      const workflowContext = workflowRequestContext();
      let generatedItem;

      if (mode === "video") {
        const syntheticVideoNode = {
          ...node,
          data: {
            ...node.data,
            model: node.data.frameItVideoModel || enabledVideoModels[0] || videoDefaultModel,
            duration: node.data.frameItDuration || "5 seconds",
            resolution: node.data.frameItVideoResolution || "720p",
            aspectRatio: node.data.frameItAspectRatio || "16:9",
            generateAudio: false
          }
        };
        const { response, data } = await nodeApi.generateVideo(buildVideoGenerationRequest({
          node: syntheticVideoNode,
          prompt,
          workflowContext,
          projectId,
          projectName,
          referenceImageUrls: [guideData.image.localUrl],
          referenceImageLabels: ["Frame It camera, composition, and blocking guide"]
        }), "Frame It video");
        if (!response.ok) throw new Error(data.error || "Frame It video generation failed.");
        generatedItem = {
          id: `frame-it-result-${Date.now()}`,
          url: data.video.localUrl,
          thumbnailUrl: data.video.thumbnailUrl || "",
          type: "video",
          label: "Frame It video",
          cost: data.cost
        };
      } else {
        const model = node.data.frameItImageModel || enabledImageModels[0] || imageModelNames.openAiImage2;
        const { response, data } = await nodeApi.generateImage({
          prompt,
          model,
          aspectRatio: node.data.frameItAspectRatio || "16:9",
          requestedAspectRatio: node.data.frameItAspectRatio || "16:9",
          resolution: node.data.frameItImageResolution || "2K",
          quality: openAiImage2Quality,
          imagePromptUrls: [guideData.image.localUrl],
          imagePromptLabels: ["Frame It camera, composition, and blocking guide"],
          ...workflowContextPayload(workflowContext),
          nodeId: node.id,
          nodeTitle: node.data.title
        }, "Frame It image");
        if (!response.ok) throw new Error(data.error || "Frame It image generation failed.");
        const image = Array.isArray(data.images) && data.images.length ? data.images[0] : data.image;
        if (!image?.localUrl) throw new Error("Frame It image generation returned no image.");
        generatedItem = {
          id: `frame-it-result-${Date.now()}`,
          url: image.localUrl,
          thumbnailUrl: image.thumbnailUrl || "",
          type: "image",
          label: "Frame It image",
          cost: data.cost
        };
      }

      const currentNode = nodesRef.current.find((item) => item.id === node.id) || node;
      const existingGuides = existingResultItemsForNode(currentNode, "image");
      const nextGuides = appendResultItems(existingGuides, [{
        url: guideData.image.localUrl,
        type: "image",
        label: `Frame It guide ${existingGuides.length + 1}`,
        fileName: guideData.image.fileName,
        mimeType: guideData.image.mimeType,
        cost: guideData.cost
      }], "image");
      const generatedItems = [...(Array.isArray(currentNode.data.frameItGeneratedItems) ? currentNode.data.frameItGeneratedItems : []), generatedItem].slice(-12);

      updateNode(node.id, {
        fileName: guideData.image.fileName,
        mimeType: guideData.image.mimeType,
        mediaType: "image",
        resultUrl: guideData.image.localUrl,
        resultItems: nextGuides,
        selectedResultIndex: Math.max(0, nextGuides.length - 1),
        frameItGeneratedItems: generatedItems,
        status: "complete",
        error: ""
      });
      setSaveStatus(`Frame It ${mode} created`);
      loadOutputHistory();
    } catch (error) {
      updateNode(node.id, { status: "error", error: error.message || "Frame It generation failed." });
      throw error;
    }
  }

  async function uploadTransferImages(node, fileList) {
    if (node.data.locked) return;

    const existingImages = Array.isArray(node.data.transferImages) ? node.data.transferImages : [];
    const files = Array.from(fileList || [])
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, maxTransferImages - existingImages.length);

    if (!files.length) return;

    pushUndoSnapshot();
    updateNode(node.id, {
      status: "uploading",
      error: "",
      activated: false,
      resultUrl: ""
    });

    try {
      const uploadedImages = [];
      for (const file of files) {
        const form = new FormData();
        appendWorkflowContextToForm(form);
        form.append("nodeType", "transfer");
        form.append("asset", file);

        const { response, data } = await nodeApi.uploadAsset(form);
        if (!response.ok) throw new Error(data.error || "Upload failed.");

        uploadedImages.push({
          id: `transfer-image-${Date.now()}-${uploadedImages.length}`,
          fileName: data.asset.fileName,
          storedFileName: data.asset.storedFileName,
          mimeType: data.asset.mimeType,
          localUrl: data.asset.localUrl
        });
      }

      updateNode(node.id, {
        transferImages: [...existingImages, ...uploadedImages].slice(0, maxTransferImages),
        status: "ready",
        error: ""
      });
    } catch (error) {
      updateNode(node.id, {
        status: "error",
        error: error.message
      });
    }
  }

  async function uploadCharacterPortrait(node, file, target = "portrait") {
    if (target === "customSheet") {
      const existing = normalizeCharacterCustomSheets(node.data);
      const files = Array.from(file?.length !== undefined && !file.type ? file : [file])
        .filter((item) => item?.type?.startsWith("image/"))
        .slice(0, maxCharacterCustomSheets - existing.length);
      if (!files.length) return;

      pushUndoSnapshot();
      updateNode(node.id, { status: "uploading", error: "" });
      try {
        const uploaded = [];
        for (const item of files) {
          const asset = await uploadNodeAsset(item, "character");
          uploaded.push({ ...asset, id: `character-custom-sheet-${Date.now()}-${uploaded.length}` });
        }
        const nextSheets = [...existing, ...uploaded].slice(0, maxCharacterCustomSheets);
        const selectedId = customCharacterSheetId(uploaded.at(-1)?.id || nextSheets.at(-1)?.id);
        const nextData = { ...node.data, characterCustomSheets: nextSheets, activeCharacterSheetId: selectedId };
        const selectedVariant = characterSheetVariantForSelection(nextData, selectedId);
        updateNode(node.id, {
          characterCustomSheets: nextSheets,
          activeCharacterSheetId: selectedId,
          useCustomCharacterSheet: false,
          customCharacterSheet: null,
          characterSheetPreviewKind: "image",
          ...(node.data.locked && selectedVariant ? characterVariantDisplayPatch(selectedVariant) : {}),
          status: "ready",
          error: ""
        });
      } catch (error) {
        updateNode(node.id, { status: "error", error: error.message });
      }
      return;
    }

    if (!file || !file.type.startsWith("image/")) return;

    pushUndoSnapshot();
    updateNode(node.id, { status: "uploading", error: "" });

    try {
      const asset = await uploadNodeAsset(file, "character");
      updateNode(node.id, {
        characterPortrait: asset,
        status: "ready",
        error: ""
      });
    } catch (error) {
      updateNode(node.id, { status: "error", error: error.message });
    }
  }

  async function uploadCharacterWardrobes(node, fileList) {
    if (node.data.status === "compiling") return;
    const existing = Array.isArray(node.data.characterWardrobes) ? node.data.characterWardrobes : [];
    const files = Array.from(fileList || [])
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, maxCharacterWardrobes - existing.length);
    if (!files.length) return;

    pushUndoSnapshot();
    updateNode(node.id, { status: "uploading", error: "" });

    try {
      const assets = [];
      for (const file of files) {
        const asset = await uploadNodeAsset(file, "character");
        assets.push({ ...asset, id: `character-wardrobe-${Date.now()}-${assets.length}` });
      }
      const nextWardrobes = [...existing, ...assets].slice(0, maxCharacterWardrobes);
      updateNode(node.id, {
        characterWardrobes: nextWardrobes,
        status: "ready",
        error: ""
      });
      void autoGenerateCharacterWardrobes(node.id, assets);
    } catch (error) {
      updateNode(node.id, { status: "error", error: error.message });
    }
  }

  async function uploadCharacterVoices(node, fileList) {
    const existing = Array.isArray(node.data.characterVoices) ? node.data.characterVoices : [];
    const files = Array.from(fileList || [])
      .filter((file) => file.type.startsWith("audio/"))
      .slice(0, maxCharacterVoices - existing.length);
    if (!files.length) return;

    pushUndoSnapshot();
    updateNode(node.id, { status: "uploading", error: "" });

    try {
      const assets = [];
      for (const file of files) {
        const asset = await uploadNodeAsset(file, "character");
        assets.push({ ...asset, id: `character-voice-${Date.now()}-${assets.length}` });
      }
      const nextVoices = [...existing, ...assets].slice(0, maxCharacterVoices);
      updateNode(node.id, {
        characterVoices: nextVoices,
        activeVoiceId: node.data.activeVoiceId || nextVoices[0]?.id || "",
        status: "ready",
        error: ""
      });
    } catch (error) {
      updateNode(node.id, { status: "error", error: error.message });
    }
  }

  function importOutputAssetToMediaNode(node, item) {
    const targetMediaType = isModel3DNode(node) ? "model3d" : node.type;
    if (!isOutputItemCompatibleWithNode(item, targetMediaType)) {
      const itemType = capitalizeMediaType(item?.type || "media");
      const targetType = targetMediaType === "model3d" ? "3D" : capitalizeMediaType(targetMediaType);
      updateNode(node.id, { error: `${itemType} outputs cannot be dropped on ${targetType} nodes.` });
      setSaveStatus(`${itemType} output needs a matching node`);
      return;
    }

    const fileName = item.fileName || fileNameFromLocalUrl(item.url);
    const mimeType = item.mimeType || mimeForOutputItem(item);
    const resultItem = {
      url: item.url,
      thumbnailUrl: item.thumbnailUrl || "",
      type: item.type,
      label: item.label || fileName || `${capitalizeMediaType(item.type)} output`,
      fileName,
      mimeType,
      createdAt: item.createdAt || ""
    };
    const resultItems = appendResultItems(existingResultItemsForNode(node, item.type), [resultItem], item.type);

    pushUndoSnapshot();
    updateNode(node.id, {
      fileName,
      storedFileName: "",
      mimeType,
      mediaType: item.type,
      resultUrl: item.url,
      thumbnailUrl: item.thumbnailUrl || "",
      resultItems,
      selectedResultIndex: Math.max(0, resultItems.length - 1),
      resultType: item.type,
      status: "ready",
      error: ""
    });
    setSaveStatus(`Added ${fileName || "output"} to ${node.data.title || configTitleFallback(node.type)}`);
  }

  function importOutputAssetToTransferNode(node, item) {
    if (item?.type !== "image") {
      updateNode(node.id, { error: "Mood Board accepts image outputs." });
      setSaveStatus("Mood Board accepts image outputs");
      return;
    }

    const existingImages = Array.isArray(node.data.transferImages) ? node.data.transferImages : [];
    if (node.data.locked) {
      updateNode(node.id, { error: "Unlock Mood Board before adding output images." });
      return;
    }
    if (existingImages.length >= maxTransferImages) {
      updateNode(node.id, { error: `Mood Board accepts up to ${maxTransferImages} images.` });
      return;
    }

    pushUndoSnapshot();
    updateNode(node.id, {
      transferImages: [
        ...existingImages,
        {
          ...assetFromOutputItem(item),
          id: `transfer-output-${Date.now()}`
        }
      ].slice(0, maxTransferImages),
      status: "ready",
      activated: false,
      locked: false,
      resultUrl: "",
      fileName: "",
      error: ""
    });
    setSaveStatus("Added output image to Mood Board");
  }

  function importOutputAssetToCharacterPortrait(node, item, target = "portrait") {
    if (item?.type !== "image") {
      const targetLabel = target === "customSheet" ? "Custom Sheet" : "Portrait Reference";
      updateNode(node.id, { error: `${targetLabel} accepts image outputs.` });
      setSaveStatus(`${targetLabel} accepts image outputs`);
      return;
    }

    pushUndoSnapshot();
    if (target === "customSheet") {
      const existing = normalizeCharacterCustomSheets(node.data);
      if (existing.length >= maxCharacterCustomSheets) {
        updateNode(node.id, { error: `Character accepts up to ${maxCharacterCustomSheets} custom sheets.` });
        return;
      }
      const sheet = { ...assetFromOutputItem(item), id: `character-custom-sheet-output-${Date.now()}` };
      const nextSheets = [...existing, sheet];
      const selectedId = customCharacterSheetId(sheet.id);
      const selectedVariant = characterSheetVariantForSelection({ ...node.data, characterCustomSheets: nextSheets }, selectedId);
      updateNode(node.id, {
        characterCustomSheets: nextSheets,
        activeCharacterSheetId: selectedId,
        useCustomCharacterSheet: false,
        customCharacterSheet: null,
        characterSheetPreviewKind: "image",
        ...(node.data.locked && selectedVariant ? characterVariantDisplayPatch(selectedVariant) : {}),
        status: "ready",
        error: ""
      });
    } else {
      updateNode(node.id, { characterPortrait: assetFromOutputItem(item), status: "ready", error: "" });
    }
    setSaveStatus(target === "customSheet" ? "Added output image as custom character sheet" : "Added output image as character portrait");
  }

  function importOutputAssetToCharacterWardrobes(node, item) {
    if (item?.type !== "image") {
      updateNode(node.id, { error: "Wardrobe accepts image outputs." });
      setSaveStatus("Wardrobe accepts image outputs");
      return;
    }
    if (node.data.status === "compiling") return;

    const existing = Array.isArray(node.data.characterWardrobes) ? node.data.characterWardrobes : [];
    if (existing.length >= maxCharacterWardrobes) {
      updateNode(node.id, { error: `Character accepts up to ${maxCharacterWardrobes} wardrobe references.` });
      return;
    }

    const wardrobe = {
      ...assetFromOutputItem(item),
      id: `character-wardrobe-output-${Date.now()}`
    };
    const nextWardrobes = [...existing, wardrobe].slice(0, maxCharacterWardrobes);

    pushUndoSnapshot();
    updateNode(node.id, {
      characterWardrobes: nextWardrobes,
      status: "ready",
      error: ""
    });
    void autoGenerateCharacterWardrobes(node.id, [wardrobe]);
    setSaveStatus("Added output image as wardrobe reference");
  }

  function removeCharacterWardrobe(nodeId, wardrobeId) {
    const node = nodesRef.current.find((item) => item.id === nodeId);
    if (!node || node.data.status === "compiling") return;
    const wardrobes = (node.data.characterWardrobes || []).filter((item) => item.id !== wardrobeId);
    const variants = (node.data.characterSheetVariants || []).filter((variant) => variant.wardrobeId !== wardrobeId);
    const activeWardrobeId = node.data.activeWardrobeId === wardrobeId ? wardrobes[0]?.id || "" : node.data.activeWardrobeId;
    const nextData = { ...node.data, characterSheetVariants: variants, activeWardrobeId };
    const selectedVariant = activeCharacterSheetVariant(nextData);
    const selectedId = activeCharacterSheetId(nextData);
    pushUndoSnapshot();
    const patch = {
      characterWardrobes: wardrobes,
      ...(wardrobeId === characterAutoWardrobeId ? { autoWardrobe: false } : {}),
      activeWardrobeId,
      activeCharacterSheetId: selectedId
    };
    if (node.data.locked && selectedVariant) {
      updateNode(nodeId, {
        ...patch,
        characterSheetVariants: variants,
        ...characterVariantDisplayPatch(selectedVariant),
        characterVariantNotice: ""
      });
      return;
    }
    updateNode(nodeId, {
      ...patch,
      characterSheetVariants: variants,
      activated: false,
      locked: false,
      resultUrl: "",
      resultItems: [],
      compiledWardrobeUrl: "",
      characterVariantNotice: "",
      error: ""
    });
  }

  function removeCharacterCustomSheet(nodeId, sheetId) {
    const node = nodesRef.current.find((item) => item.id === nodeId);
    if (!node) return;
    const customSheets = normalizeCharacterCustomSheets(node.data).filter((sheet) => sheet.id !== sheetId);
    const removedSelectionId = customCharacterSheetId(sheetId);
    const nextData = {
      ...node.data,
      characterCustomSheets: customSheets,
      customCharacterSheet: null,
      useCustomCharacterSheet: false,
      activeCharacterSheetId: node.data.activeCharacterSheetId === removedSelectionId ? "" : node.data.activeCharacterSheetId
    };
    const fallbackId = activeCharacterSheetId(nextData);
    const fallbackVariant = activeCharacterSheetVariant({ ...nextData, activeCharacterSheetId: fallbackId });
    pushUndoSnapshot();
    updateNode(nodeId, {
      characterCustomSheets: customSheets,
      customCharacterSheet: null,
      useCustomCharacterSheet: false,
      activeCharacterSheetId: fallbackId,
      characterSheetPreviewKind: "image",
      ...(node.data.locked && fallbackVariant
        ? characterVariantDisplayPatch(fallbackVariant)
        : node.data.locked
          ? { activated: false, locked: false, resultUrl: "", resultItems: [], fileName: "" }
          : {}),
      error: ""
    });
  }

  function removeCharacterVoice(nodeId, voiceId) {
    const node = nodesRef.current.find((item) => item.id === nodeId);
    if (!node) return;
    const voices = (node.data.characterVoices || []).filter((item) => item.id !== voiceId);
    pushUndoSnapshot();
    updateNode(nodeId, {
      characterVoices: voices,
      activeVoiceId: node.data.activeVoiceId === voiceId ? voices[0]?.id || "" : node.data.activeVoiceId,
      error: ""
    });
  }

  async function generateCharacterWardrobeVariant(node, wardrobe, {
    baseSheet,
    baseVideoSheet = null,
    baseSignature,
    baseVideoSignature = "",
    existingVariant = null,
    regenerateImage = false,
    regenerateVideo = false,
    onGenerationComplete = () => {}
  } = {}) {
    const autoWardrobe = isAutoCharacterWardrobe(wardrobe);
    let generated = regenerateImage ? null : existingVariant?.generated || null;
    const needsImage = !(generated?.url || generated?.localUrl);
    if (needsImage) {
      const wardrobePrompt = autoWardrobe ? characterAutoWardrobePrompt({ nonHuman: node.data.nonHumanCharacter === true })
        : node.data.nonHumanCharacter === true ? nonHumanCharacterWardrobePrompt() : characterWardrobeEditPrompt;
      generated = await runCharacterWardrobeEdit({
        node,
        provider: generationProvider,
        prompt: node.data.cinematicCharacterSheet ? `${wardrobePrompt}\n\n${characterCinematicWardrobeBackdropPrompt}` : wardrobePrompt,
        baseSheet,
        wardrobe,
        workflowContext: workflowRequestContext(),
        characterTag: characterTag(node)
      });
      onGenerationComplete();
    }

    let videoGenerated = regenerateVideo || (autoWardrobe && needsImage) ? null : existingVariant?.videoGenerated || null;
    let videoError = "";
    if (
      node.data.cuVideoGeneration
      && (baseVideoSheet?.url || baseVideoSheet?.localUrl)
      && !(videoGenerated?.url || videoGenerated?.localUrl)
    ) {
      try {
        videoGenerated = await runCharacterWardrobeEdit({
          node,
          provider: generationProvider,
          prompt: autoWardrobe ? characterAutoWardrobePrompt({ video: true, nonHuman: node.data.nonHumanCharacter === true })
            : node.data.nonHumanCharacter === true ? nonHumanCharacterWardrobePrompt({ video: true }) : characterVideoWardrobeEditPrompt,
          baseSheet: baseVideoSheet,
          wardrobe: autoWardrobe ? { ...generated, id: characterAutoWardrobeId } : wardrobe,
          workflowContext: workflowRequestContext(),
          characterTag: characterTag(node),
          sheetKind: "video"
        });
      } catch (error) {
        videoError = error.message || "CU video wardrobe edit failed.";
      } finally {
        onGenerationComplete();
      }
    }

    return {
      variant: {
        wardrobeId: wardrobe.id,
        wardrobeUrl: wardrobe.localUrl || wardrobe.url || "",
        wardrobeFileName: wardrobe.fileName || "Wardrobe",
        baseSheetUrl: baseSheet.url || baseSheet.localUrl || "",
        baseSignature,
        ...(videoGenerated && baseVideoSignature ? { baseVideoSignature } : {}),
        ...(autoWardrobe && videoGenerated ? { autoWardrobeImageUrl: generated.localUrl || generated.url } : {}),
        generated,
        ...(videoGenerated ? { videoGenerated } : {})
      },
      videoError
    };
  }

  async function regenerateCharacterWardrobe(nodeId, wardrobeId) {
    const node = nodesRef.current.find((item) => item.id === nodeId);
    if (!node || node.data.status === "compiling") return;
    const wardrobe = characterWardrobesForGeneration(node.data).find((item) => item.id === wardrobeId);
    if (!wardrobe) return;
    const baseSheet = node.data.characterBaseSheet || characterSheetVariantForWardrobeId(node.data, characterDefaultWardrobeId)?.generated;
    const baseSignature = node.data.characterBaseSignature || characterBaseGenerationSignature(node.data);
    const baseVideoSheet = node.data.characterBaseVideoSheet || characterSheetVariantForWardrobeId(node.data, characterDefaultWardrobeId)?.videoGenerated || null;
    const baseVideoSignature = node.data.characterBaseVideoSignature || "";
    if (!(baseSheet?.url || baseSheet?.localUrl)) {
      updateNode(nodeId, { error: "Generate and lock the Base Identity sheet before applying wardrobe." });
      return;
    }
    const total = node.data.cuVideoGeneration && (baseVideoSheet?.url || baseVideoSheet?.localUrl) ? 2 : 1;
    let completed = 0;
    const markComplete = () => {
      completed += 1;
      updateNode(nodeId, { characterBatchProgress: { completed, total } });
    };

    pushUndoSnapshot();
    updateNode(nodeId, {
      status: "compiling",
      characterBatchProgress: { completed: 0, total },
      characterVariantNotice: "",
      error: ""
    });

    try {
      const { variant, videoError } = await generateCharacterWardrobeVariant(node, wardrobe, {
        baseSheet,
        baseVideoSheet,
        baseSignature,
        baseVideoSignature,
        onGenerationComplete: markComplete
      });
      const variants = upsertCharacterWardrobeVariant(node.data.characterSheetVariants, variant);
      updateNode(nodeId, {
        characterSheetVariants: variants,
        activeWardrobeId: wardrobe.id,
        activeCharacterSheetId: generatedCharacterSheetId(wardrobe.id),
        characterSheetPreviewKind: "image",
        characterBatchProgress: null,
        characterVariantNotice: videoError ? `Image wardrobe updated. ${videoError}` : "",
        ...characterVariantDisplayPatch(variant),
        status: "ready",
        error: ""
      });
    } catch (error) {
      updateNode(nodeId, {
        characterBatchProgress: null,
        characterVariantNotice: "",
        status: "error",
        error: error.message || "Character wardrobe edit failed."
      });
    }
  }

  async function autoGenerateCharacterWardrobes(nodeId, addedWardrobes = []) {
    const node = nodesRef.current.find((item) => item.id === nodeId);
    const wardrobes = Array.isArray(addedWardrobes) ? addedWardrobes.filter(Boolean) : [];
    if (!node || !wardrobes.length || node.data.status === "compiling") return;

    const baseSheet = node.data.characterBaseSheet || characterSheetVariantForWardrobeId(node.data, characterDefaultWardrobeId)?.generated;
    const baseVideoSheet = node.data.characterBaseVideoSheet || characterSheetVariantForWardrobeId(node.data, characterDefaultWardrobeId)?.videoGenerated || null;
    const baseSignature = node.data.characterBaseSignature || "";
    const currentSignature = characterBaseGenerationSignature(node.data);
    if (!(baseSheet?.url || baseSheet?.localUrl) || !baseSignature || baseSignature !== currentSignature) return;
    const baseVideoSignature = node.data.characterBaseVideoSignature || "";

    const generatesVideoSheet = Boolean(
      node.data.cuVideoGeneration
      && (baseVideoSheet?.url || baseVideoSheet?.localUrl)
    );
    const total = wardrobes.length * (generatesVideoSheet ? 2 : 1);
    let completed = 0;
    let variants = Array.isArray(node.data.characterSheetVariants) ? [...node.data.characterSheetVariants] : [];
    const failures = [];
    const videoFailures = [];
    const markComplete = () => {
      completed += 1;
      updateNode(nodeId, { characterBatchProgress: { completed, total } });
    };

    updateNode(nodeId, {
      status: "compiling",
      characterBatchProgress: { completed: 0, total },
      characterVariantNotice: "",
      error: ""
    });

    for (const wardrobe of wardrobes) {
      const completedBeforeWardrobe = completed;
      try {
        const { variant, videoError } = await generateCharacterWardrobeVariant(node, wardrobe, {
          baseSheet,
          baseVideoSheet,
          baseSignature,
          baseVideoSignature,
          onGenerationComplete: markComplete
        });
        variants = upsertCharacterWardrobeVariant(variants, variant);
        if (videoError) videoFailures.push(wardrobe.fileName || "Wardrobe");
      } catch (error) {
        failures.push(wardrobe.fileName || "Wardrobe");
        const expectedForWardrobe = generatesVideoSheet ? 2 : 1;
        while (completed - completedBeforeWardrobe < expectedForWardrobe) markComplete();
      }
    }

    updateNode(nodeId, {
      characterSheetVariants: variants,
      characterBatchProgress: null,
      characterVariantNotice: [
        failures.length ? `${failures.length} new wardrobe sheet${failures.length === 1 ? "" : "s"} could not be generated.` : "",
        videoFailures.length ? `${videoFailures.length} CU video wardrobe sheet${videoFailures.length === 1 ? "" : "s"} could not be generated.` : ""
      ].filter(Boolean).join(" "),
      status: failures.length === wardrobes.length ? "error" : "ready",
      error: failures.length === wardrobes.length ? "New wardrobe generation failed." : ""
    });
  }

  async function activateCharacterNode(node, { forceRegenerateBase = false } = {}) {
    const portrait = node.data.characterPortrait;
    const selectedExistingVariant = activeCharacterSheetVariant(node.data);
    const name = String(node.data.characterName || "").trim();
    if (!(portrait?.localUrl || portrait?.url) && !(selectedExistingVariant?.generated?.url || selectedExistingVariant?.generated?.localUrl)) {
      updateNode(node.id, { error: "Upload a character portrait first." });
      return;
    }
    if (!name) {
      updateNode(node.id, { error: "Enter a character name before locking." });
      return;
    }

    const wardrobes = characterWardrobesForGeneration(node.data);
    const desiredWardrobeId = characterWardrobeVariantId(activeCharacterWardrobe(node)
      || wardrobes.find(isAutoCharacterWardrobe));
    const selectedVoice = activeCharacterVoice(node);
    const physicalDetailsPrompt = characterPhysicalDetailsPrompt(node.data);
    const nonHuman = node.data.nonHumanCharacter === true;
    const baseCharacterSheetPrompt = nonHuman
      ? nonHumanCharacterBasePrompt({ cinematic: Boolean(node.data.cinematicCharacterSheet) })
      : node.data.cinematicCharacterSheet ? cinematicCharacterSheetPrompt : characterSheetPrompt;
    const generateCuVideoSheet = Boolean(node.data.cuVideoGeneration);
    const baseSignature = characterBaseGenerationSignature(node.data);
    const storedBaseSheet = node.data.characterBaseSheet || characterSheetVariantForWardrobeId(node.data, characterDefaultWardrobeId)?.generated || null;
    const canReuseBase = Boolean(
      !forceRegenerateBase &&
      (storedBaseSheet?.url || storedBaseSheet?.localUrl)
      && node.data.characterBaseSignature === baseSignature,
    );
    const storedBaseVideoSheet = node.data.characterBaseVideoSheet || characterSheetVariantForWardrobeId(node.data, characterDefaultWardrobeId)?.videoGenerated || null;
    const expectedBaseVideoSignature = characterBaseVideoGenerationSignature(node.data);
    const canReuseBaseVideo = Boolean(
      !forceRegenerateBase &&
      (storedBaseVideoSheet?.url || storedBaseVideoSheet?.localUrl) &&
      node.data.characterBaseVideoSignature === expectedBaseVideoSignature
    );

    const shouldLockExistingSheet = !forceRegenerateBase && (
      selectedExistingVariant?.source === "custom"
      || !(portrait?.localUrl || portrait?.url)
    );
    if (shouldLockExistingSheet && (selectedExistingVariant?.generated?.url || selectedExistingVariant?.generated?.localUrl)) {
      pushUndoSnapshot();
      updateNode(node.id, {
        activated: true,
        locked: true,
        characterTab: "sheet",
        characterSheetPreviewKind: "image",
        activeCharacterSheetId: activeCharacterSheetId(node.data),
        compiledTraitPrompt: characterTraitPrompt(node.data),
        compiledVoicePrompt: selectedVoice ? characterVoicePrompt : "",
        characterBatchProgress: null,
        characterVariantNotice: "",
        ...characterVariantDisplayPatch(selectedExistingVariant),
        status: "ready",
        error: ""
      });
      return;
    }

    try {
      const wardrobePlans = wardrobes.map((wardrobe) => {
        const existingVariant = characterSheetVariantForWardrobeId(node.data, wardrobe.id);
        const imageCurrent = canReuseBase && characterWardrobeVariantIsCurrent(existingVariant, wardrobe, baseSignature);
        const autoVideoMatches = !isAutoCharacterWardrobe(wardrobe) || (imageCurrent
          && existingVariant.autoWardrobeImageUrl === (existingVariant.generated.localUrl || existingVariant.generated.url));
        const videoCurrent = autoVideoMatches && canReuseBaseVideo && characterWardrobeVariantIsCurrent(
          existingVariant,
          wardrobe,
          baseSignature,
          { requireVideo: true, baseVideoSignature: expectedBaseVideoSignature }
        );
        return {
          wardrobe,
          existingVariant: imageCurrent || videoCurrent ? existingVariant : null,
          needsImage: !imageCurrent,
          needsVideo: generateCuVideoSheet && !videoCurrent
        };
      });
      const wardrobesToGenerate = wardrobePlans.filter((plan) => plan.needsImage || plan.needsVideo);
      const generationCount =
        (canReuseBase ? 0 : 1) +
        (generateCuVideoSheet && !canReuseBaseVideo ? 1 : 0) +
        wardrobesToGenerate.reduce((total, plan) => total + Number(plan.needsImage) + Number(plan.needsVideo), 0);
      let completedGenerationCount = 0;
      const markGenerationComplete = () => {
        completedGenerationCount += 1;
        updateNode(node.id, {
          characterBatchProgress: { completed: completedGenerationCount, total: generationCount }
        });
      };
      updateNode(node.id, {
        status: "compiling",
        characterBatchProgress: { completed: 0, total: generationCount },
        characterVariantNotice: "",
        error: ""
      });

      const { baseSheet, baseVideoSheet, baseVideoSignature } = await generateCharacterBaseSheets({
        baseSheet: canReuseBase ? storedBaseSheet : null,
        baseVideoSheet: canReuseBaseVideo ? storedBaseVideoSheet : null,
        baseSignature,
        baseVideoSignature: expectedBaseVideoSignature,
        includeVideo: generateCuVideoSheet,
        generateBase: () => runCharacterSheetGeneration({
          node,
          provider: generationProvider,
          prompt: [baseCharacterSheetPrompt, nonHuman ? "" : characterNeutralBaseWardrobePrompt, physicalDetailsPrompt].filter(Boolean).join("\n\n"),
          portrait,
          wardrobe: null,
          workflowContext: workflowRequestContext(),
          characterTag: characterTag(node)
        }),
        generateVideo: () => runCharacterSheetGeneration({
          node,
          provider: generationProvider,
          prompt: [...(nonHuman ? [nonHumanCharacterBasePrompt({ video: true })]
            : [characterVideoSheetPrompt, characterVideoNeutralBaseWardrobePrompt, characterVideoIdentityContinuityPrompt]), physicalDetailsPrompt].filter(Boolean).join("\n\n"),
          portrait,
          wardrobe: null,
          workflowContext: workflowRequestContext(),
          characterTag: characterTag(node),
          sheetKind: "video"
        }),
        onCheckpoint: (patch) => {
          const baseVariant = characterBaseVariant({
            baseSheet: patch.characterBaseSheet,
            baseVideoSheet: patch.characterBaseVideoSheet,
            baseSignature
          });
          updateNode(node.id, {
            ...patch,
            characterSheetVariants: upsertCharacterWardrobeVariant(
              wardrobePlans.map((plan) => plan.existingVariant).filter(Boolean),
              baseVariant
            ),
            ...(!canReuseBase ? {
              ...characterVariantDisplayPatch(baseVariant),
              activeCharacterSheetId: generatedCharacterSheetId(characterDefaultWardrobeId)
            } : {})
          });
        },
        onGenerationComplete: markGenerationComplete
      });

      let variants = [characterBaseVariant({ baseSheet, baseVideoSheet, baseSignature })].filter(Boolean);
      for (const plan of wardrobePlans) {
        if (plan.existingVariant) variants.push(plan.existingVariant);
      }

      const failures = [];
      const videoFailures = [];
      for (const plan of wardrobesToGenerate) {
        const { wardrobe, existingVariant, needsImage, needsVideo } = plan;
        const completedBeforeWardrobe = completedGenerationCount;
        try {
          const { variant, videoError } = await generateCharacterWardrobeVariant(node, wardrobe, {
            baseSheet,
            baseVideoSheet,
            baseSignature,
            baseVideoSignature,
            existingVariant,
            regenerateImage: needsImage,
            regenerateVideo: needsVideo,
            onGenerationComplete: markGenerationComplete
          });
          variants = upsertCharacterWardrobeVariant(variants, variant);
          updateNode(node.id, { characterSheetVariants: [...variants] });
          if (videoError) videoFailures.push(`${wardrobe.fileName || "Wardrobe"}: ${videoError}`);
        } catch (error) {
          failures.push({ wardrobe, error });
          const remainingForWardrobe = Number(needsImage) + Number(needsVideo);
          while (completedGenerationCount - completedBeforeWardrobe < remainingForWardrobe) {
            markGenerationComplete();
          }
        }
      }

      variants = [
        variants.find((variant) => variant.wardrobeId === characterDefaultWardrobeId),
        ...wardrobes.map((wardrobe) => variants.find((variant) => variant.wardrobeId === wardrobe.id)).filter(Boolean)
      ].filter(Boolean);
      const selectedVariant = variants.find((variant) => variant.wardrobeId === desiredWardrobeId) || variants[0];
      const variantNotice = [
        failures.length ? `${failures.length} wardrobe sheet${failures.length === 1 ? "" : "s"} could not be generated.` : "",
        videoFailures.length ? `${videoFailures.length} CU video wardrobe sheet${videoFailures.length === 1 ? "" : "s"} could not be generated.` : ""
      ].filter(Boolean).join(" ");
      pushUndoSnapshot();
      updateNode(node.id, {
        activated: true,
        locked: true,
        characterTab: "sheet",
        characterSheetPreviewKind: "image",
        characterSheetVariants: variants,
        characterBaseSheet: baseSheet,
        characterBaseSignature: baseSignature,
        characterBaseVideoSheet: baseVideoSheet,
        characterBaseVideoSignature: (baseVideoSheet?.url || baseVideoSheet?.localUrl) ? baseVideoSignature : "",
        activeCharacterSheetId: generatedCharacterSheetId(selectedVariant.wardrobeId),
        activeWardrobeId: selectedVariant.wardrobeId === characterDefaultWardrobeId ? "" : selectedVariant.wardrobeId,
        compiledTraitPrompt: characterTraitPrompt(node.data),
        compiledVoicePrompt: selectedVoice ? characterVoicePrompt : "",
        characterBatchProgress: null,
        characterVariantNotice: variantNotice,
        ...characterVariantDisplayPatch(selectedVariant),
        status: "ready",
        error: ""
      });
    } catch (error) {
      updateNode(node.id, {
        status: "error",
        characterBatchProgress: null,
        error: error.message
      });
    }
  }

  function unlockCharacterNode(nodeId) {
    const node = nodesRef.current.find((item) => item.id === nodeId);
    pushUndoSnapshot();
    updateNode(nodeId, {
      activated: false,
      locked: false,
      characterTab: "build",
      resultUrl: "",
      resultItems: [],
      fileName: "",
      compiledWardrobeUrl: "",
      compiledTraitPrompt: "",
      compiledVoicePrompt: "",
      characterSheetPreviewKind: "image",
      characterBatchProgress: null,
      characterVariantNotice: "",
      status: "ready",
      error: ""
    });
  }

  async function uploadNodeAsset(file, nodeType) {
    const form = new FormData();
    appendWorkflowContextToForm(form);
    form.append("nodeType", nodeType);
    form.append("asset", file);
    const { response, data } = await nodeApi.uploadAsset(form);
    if (!response.ok) throw new Error(data.error || "Upload failed.");
    return {
      fileName: data.asset.fileName,
      storedFileName: data.asset.storedFileName,
      mimeType: data.asset.mimeType,
      mediaType: data.asset.mediaType,
      localUrl: data.asset.localUrl
    };
  }

  function removeTransferImage(nodeId, imageId) {
    pushUndoSnapshot();
    updateNode(nodeId, {
      transferImages: nodes.find((node) => node.id === nodeId)?.data.transferImages?.filter((image) => image.id !== imageId) || [],
      activated: false,
      locked: false,
      resultUrl: "",
      fileName: "",
      error: ""
    });
    setEdges((current) => current.filter((edge) => edge.from.nodeId !== nodeId));
    setSelectedEdgeId(null);
  }

  function startPreviewResize(event, node, scaleKey = "previewScale") {
    event.preventDefault();
    event.stopPropagation();
    pushUndoSnapshot();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pointer = screenToScene(event.clientX, event.clientY);
    setDragState({
      type: "nodeScaleResize",
      nodeId: node.id,
      scaleKey,
      startPointer: pointer,
      startScale: Number(node.data[scaleKey] || 1)
    });
  }

  function startPlainTextResize(event, node) {
    event.preventDefault();
    event.stopPropagation();
    pushUndoSnapshot();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pointer = screenToScene(event.clientX, event.clientY);
    const card = event.currentTarget.closest("[data-node-card-id]");
    const cardRect = card?.getBoundingClientRect();
    const canvasScale = Math.max(viewportScaleFloor, Number(viewportRef.current.scale) || 1);
    const measuredSize = {
      width: cardRect?.width ? cardRect.width / canvasScale : undefined,
      height: cardRect?.height ? cardRect.height / canvasScale : undefined
    };
    setDragState({
      type: "plainTextResize",
      nodeId: node.id,
      startPointer: pointer,
      startSize: normalizePlainTextNodeSize(node.data, measuredSize)
    });
  }

  async function activateTransferNode(node) {
    const transferImages = Array.isArray(node.data.transferImages) ? node.data.transferImages.filter((image) => image.localUrl) : [];
    if (!transferImages.length) {
      updateNode(node.id, { error: "Upload at least one image." });
      return;
    }

    try {
      setCompilingTransferNodeId(node.id);
      updateNode(node.id, { status: "compiling", error: "" });
      const collageBlob = await createTransferCollageBlob(transferImages);
      const transferFile = new File([collageBlob], moodBoardOutputFileName, { type: "image/png" });
      const form = new FormData();
      appendWorkflowContextToForm(form);
      form.append("nodeId", node.id);
      form.append("asset", transferFile);

      const { response, data } = await nodeApi.uploadTransferCollage(form);
      if (!response.ok) throw new Error(data.error || `Could not compile ${moodBoardOutputFileName}.`);

      pushUndoSnapshot();
      updateNode(node.id, {
        activated: true,
        locked: true,
        resultUrl: data.asset.localUrl,
        fileName: data.asset.fileName,
        storedFileName: data.asset.storedFileName,
        mimeType: data.asset.mimeType,
        hiddenPrompt: transferPromptSuffix,
        status: "ready",
        error: ""
      });
    } catch (error) {
      updateNode(node.id, { status: "error", error: error.message });
    } finally {
      setCompilingTransferNodeId(null);
    }
  }

  function unlockTransferNode(nodeId) {
    pushUndoSnapshot();
    updateNode(nodeId, {
      activated: false,
      locked: false,
      resultUrl: "",
      fileName: "",
      status: "ready",
      error: ""
    });
  }

  function updateStoryboardNodeFrames(nodeId, updater, patch = {}) {
    const node = nodesRef.current.find((item) => item.id === nodeId);
    if (!node) return;
    const frames = normalizedStoryboardFrames(node.data.storyboardFrames);
    const nextFrames = normalizedStoryboardFrames(typeof updater === "function" ? updater(frames) : updater);
    const selectedFrameId = patch.selectedFrameId || node.data.selectedFrameId || nextFrames.find((frame) => frame.resultUrl)?.id || nextFrames[0]?.id || "";
    const selectedFrame = nextFrames.find((frame) => frame.id === selectedFrameId) || nextFrames.find((frame) => frame.resultUrl);
    const dataPatch = {
      ...(storyboardBoardSignature(frames) !== storyboardBoardSignature(nextFrames) ? { ...clearStoryboardBoardPatch(), storyboardSequenceReview: null } : {}),
      ...patch,
      storyboardFrames: nextFrames,
      selectedFrameId,
      resultUrl: selectedFrame?.resultUrl || "",
      resultItems: storyboardResultItems(nextFrames),
      selectedResultIndex: Math.max(0, nextFrames.filter((frame) => frame.resultUrl).findIndex((frame) => frame.id === selectedFrameId))
    };
    const nextNodes = nodesRef.current.map((item) => (
      item.id === nodeId
        ? {
            ...item,
            data: {
              ...item.data,
              ...dataPatch
            }
          }
        : item
    ));
    const updatedNodes = dataPatch.resultItems?.some((item) => item?.url) || dataPatch.storyboardBoardUrl
      ? syncConnectedPreviewNodes(nextNodes, nodeId, edgesRef.current)
      : nextNodes;
    nodesRef.current = updatedNodes;
    setNodes(updatedNodes);
  }

  function patchStoryboardFrame(nodeId, frameId, patch) {
    updateStoryboardNodeFrames(nodeId, (frames) => frames.map((frame) => (frame.id === frameId ? { ...frame, ...patch } : frame)));
  }

  function updateStoryboardStatus(nodeId, patch) {
    nodesRef.current = nodesRef.current.map(node => node.id === nodeId ? { ...node, data: { ...node.data, ...patch } } : node);
    setNodes(nodesRef.current);
  }

  async function importImageToStoryboardFrame(node, frameId, source) {
    const currentNode = nodesRef.current.find((item) => item.id === node.id);
    if (!currentNode || storyboardTaskBusy(currentNode)) return;
    const frames = normalizedStoryboardFrames(currentNode.data.storyboardFrames);
    const targetFrame = frames.find((frame) => frame.id === frameId);
    if (!targetFrame || targetFrame.protected) return;

    try {
      let asset = null;
      if (source?.outputItem?.type === "image") {
        asset = assetFromOutputItem(source.outputItem);
      } else if (source?.file) {
        asset = await uploadNodeAsset(source.file, "storyboard-frame");
      }
      if (!asset?.localUrl) return;

      pushUndoSnapshot();
      updateStoryboardNodeFrames(currentNode.id, (currentFrames) => currentFrames.map((frame) => (
        frame.id === frameId
          ? storyboardFrameWithVersion(frame, {
              resultUrl: asset.localUrl,
              exportUrl: asset.localUrl,
              resultFallbackUrl: "",
              resultVersion: Date.now(),
              fileName: asset.fileName || source?.outputItem?.fileName || source?.file?.name || frame.fileName || "",
              mimeType: asset.mimeType || "image/png",
              status: "complete",
              error: "",
              qcWarning: ""
            })
          : frame
      )), {
        storyboardTab: "view",
        selectedFrameId: frameId,
        status: "complete",
        error: ""
      });
    } catch (error) {
      updateStoryboardNodeFrames(currentNode.id, (currentFrames) => currentFrames.map((frame) => (
        frame.id === frameId
          ? {
              ...frame,
              status: "error",
              error: error.message || "Could not replace storyboard frame image."
            }
          : frame
      )), {
        storyboardTab: "view",
        selectedFrameId: frameId,
        status: "error",
        error: error.message || "Could not replace storyboard frame image."
      });
    }
  }

  React.useEffect(() => {
    function handleOutputDragEnd(event) {
      const item = event.detail?.item;
      if (item?.type !== "image") return;
      const clientX = Number(event.detail?.clientX);
      const clientY = Number(event.detail?.clientY);
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
      const target = document.elementFromPoint(clientX, clientY)?.closest?.("[data-storyboard-node-id][data-storyboard-frame-id]");
      if (!target) return;
      const storyboardNode = nodesRef.current.find((node) => node.id === target.dataset.storyboardNodeId);
      const frameId = target.dataset.storyboardFrameId;
      if (!storyboardNode || !frameId) return;
      const currentFrame = normalizedStoryboardFrames(storyboardNode.data.storyboardFrames).find((frame) => frame.id === frameId);
      if (currentFrame?.resultUrl === item.url) return;
      importImageToStoryboardFrame(storyboardNode, frameId, { outputItem: item });
    }

    window.addEventListener(outputDragEndEvent, handleOutputDragEnd);
    return () => window.removeEventListener(outputDragEndEvent, handleOutputDragEnd);
  });

  function syncStoryboardPreparedCharacters(nodeId, characters) {
    const nextCharacters = normalizedStoryboardCharacters(characters);
    const nextNodes = nodesRef.current.map((item) => (
      item.id === nodeId
        ? {
            ...item,
            data: {
              ...item.data,
              storyboardCharacters: nextCharacters
            }
          }
        : item
    ));
    nodesRef.current = nextNodes;
    setNodes(nextNodes);
    return nextNodes.find((item) => item.id === nodeId);
  }

  function updateStoryboardCharacter(nodeId, characterId, patch) {
    const node = nodesRef.current.find((item) => item.id === nodeId);
    if (!node) return;
    const characters = normalizedStoryboardCharacters(node.data.storyboardCharacters).map((character) => (
      character.id === characterId ? { ...character, ...patch } : character
    ));
    updateNode(nodeId, { storyboardCharacters: characters, error: "" });
  }

  async function ensureStoryboardCharactersReady(node) {
    const currentNode = nodesRef.current.find((item) => item.id === node.id) || node;
    if (!storyboardUsesInternalCharacters(currentNode)) return currentNode;
    const characters = normalizedStoryboardCharacters(currentNode.data.storyboardCharacters);
    let preparedNode = currentNode;
    const unnamedCharacters = characters.filter((character) => character.portrait?.localUrl && !String(character.name || "").trim());
    if (unnamedCharacters.length) {
      const nextCharacters = characters.map((character) => (
        unnamedCharacters.some((item) => item.id === character.id)
          ? { ...character, status: "error", error: "Add a name tag before generating." }
          : character
      ));
      updateNode(currentNode.id, {
        storyboardCharacters: nextCharacters,
        status: "ready",
        error: "Add name tags for all Storyboard characters before generating."
      });
      throw new Error("Add name tags for all Storyboard characters before generating.");
    }
    const pendingCharacters = characters.filter((character) =>
      character.portrait?.localUrl &&
      storyboardCharacterTag(character) &&
      (!character.sheetUrl || finiteNumber(character.sheetVersion, 0) < storyboardCharacterSheetVersion)
    );
    if (!pendingCharacters.length) return currentNode;

    updateNode(currentNode.id, { status: "compiling-characters", storyboardTab: "view", error: "" });
    let latestCharacters = characters;
    for (const character of pendingCharacters) {
      updateStoryboardCharacter(currentNode.id, character.id, { status: "compiling", error: "" });
      try {
        const generationNode = {
          ...currentNode,
          data: {
            ...currentNode.data,
            title: `${currentNode.data.title || "Storyboard"} ${character.name || "Character"}`
          }
        };
        const generated = await runCharacterSheetGeneration({
          node: generationNode,
          provider: generationProvider,
          prompt: storyboardCharacterSheetPromptForNode(currentNode),
          portrait: character.portrait,
          wardrobe: null,
          workflowContext: workflowRequestContext(),
          characterTag: storyboardCharacterTag(character)
        });
        latestCharacters = normalizedStoryboardCharacters(nodesRef.current.find((item) => item.id === currentNode.id)?.data.storyboardCharacters || latestCharacters).map((item) => (
          item.id === character.id
            ? {
                ...item,
                sheetUrl: generated.url,
                sheetFileName: generated.fileName || "",
                sheetVersion: storyboardCharacterSheetVersion,
                status: "ready",
                error: ""
              }
            : item
        ));
        preparedNode = {
          ...preparedNode,
          data: {
            ...preparedNode.data,
            storyboardCharacters: latestCharacters
          }
        };
        preparedNode = syncStoryboardPreparedCharacters(currentNode.id, latestCharacters) || preparedNode;
        updateNode(currentNode.id, { error: "" });
      } catch (error) {
        latestCharacters = normalizedStoryboardCharacters(nodesRef.current.find((item) => item.id === currentNode.id)?.data.storyboardCharacters || latestCharacters).map((item) => (
          item.id === character.id ? { ...item, status: "error", error: error.message || "Character sheet failed." } : item
        ));
        updateNode(currentNode.id, { storyboardCharacters: latestCharacters, error: error.message || "Character sheet failed." });
      }
    }

    updateNode(currentNode.id, { status: "ready" });
    return preparedNode;
  }

  async function planStoryboardNode(node, { replace = false } = {}) {
    const currentNode = nodesRef.current.find((item) => item.id === node.id) || node;
    const existing = currentNode.data.storyboardFrames || [];
    const shotList = storyboardShotListMode(currentNode.data);
    const shotListError = shotList ? storyboardShotListError(existing) : "";
    if (shotListError) { updateNode(currentNode.id, { error: shotListError }); return null; }
    if (storyboardTaskBusy(currentNode)) return null;
    if (existing.some(frame => frame.protected) || (!shotList && !replace && existing.some(frame => frame.prompt || frame.resultUrl))) {
      updateNode(currentNode.id, { error: "Use Revise Selected to preserve existing panels, or confirm Create New Plan after unprotecting panels." });
      return null;
    }
    const currentIncomingByNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
    const incoming = (currentIncomingByNode[currentNode.id] || {});
    const sceneDescription = storyboardSceneDescriptionForNode(currentNode, incoming);
    if (!sceneDescription.trim()) {
      updateNode(currentNode.id, { error: "Add a scene description before planning frames." });
      return null;
    }
    const requestedFrameCount = normalizeStoryboardFrameCountValue(currentNode.data.frameCount);

    try {
      updateStoryboardStatus(currentNode.id, { status: "planning", error: "" });
      assertCharacterOutputReferences(incoming.characterIn);
      assertStoryboardCharacterTags(storyboardCharacterSummariesForNode(currentNode, incoming.characterIn, currentIncomingByNode));
      const { response, data } = await nodeApi.planStoryboard({
        nodeId: currentNode.id,
        nodeTitle: currentNode.data.title,
        ...workflowRequestContext(),
        sceneDescription,
        frameCount: requestedFrameCount,
        storyboardApproach: currentNode.data.storyboardApproach,
        storyboardCameraPersonality: currentNode.data.storyboardCameraPersonality || "Expressive",
        ...(shotList ? { shots: storyboardShotRows(existing) } : {}),
        storyboardPacing: currentNode.data.storyboardPacing,
        storyboardTargetDuration: currentNode.data.storyboardTargetDuration,
        useStoryboardStyle: currentNode.data.useStoryboardStyle !== false,
        notes: currentNode.data.storyboardNotes || "",
        characters: storyboardCharacterSummariesForNode(currentNode, incoming.characterIn, currentIncomingByNode),
        locations: storyboardSceneReferenceSummaries(incoming.sceneReferenceIn || [], currentIncomingByNode),
        props: storyboardPropReferenceSummaries(incoming.propsIn || [], currentIncomingByNode)
      }, "Storyboard planning");
      const plan = requireStoryboardPlanResponse(response, data);
      const plannedFrames = shotList ? mergeStoryboardShotPlan(existing, storyboardFramesFromPlan(plan.frames), storyboardReferenceCandidates(currentNode, incoming, currentIncomingByNode)) : storyboardFramesFromPlan(plan.frames);
      const liveNode = nodesRef.current.find(item => item.id === currentNode.id);
      const liveIncoming = buildIncomingByNode(nodesRef.current, edgesRef.current)[currentNode.id] || {};
      if (!liveNode || storyboardEditSignature(liveNode.data.storyboardFrames) !== storyboardEditSignature(existing) || storyboardSceneDescriptionForNode(liveNode, liveIncoming) !== sceneDescription
        || JSON.stringify([storyboardPlanningSettings(liveNode.data), liveNode.data.storyboardNotes, liveNode.data.useStoryboardStyle]) !== JSON.stringify([storyboardPlanningSettings(currentNode.data), currentNode.data.storyboardNotes, currentNode.data.useStoryboardStyle])) throw new Error("The storyboard changed while planning. Its current panels have been preserved.");

      pushUndoSnapshot();
      updateStoryboardNodeFrames(currentNode.id, plannedFrames.length ? plannedFrames : defaultStoryboardFrames(requestedFrameCount), {
        storyboardAnalysis: plan.analysis || "",
        storyboardContinuity: plan.continuity || null,
        storyboardSkillVersion: data.skillVersion || "",
        storyboardSequenceReview: null,
        storyboardSelectedFrameIds: [],
        storyboardRevisionWarning: "",
        storyboardPlanSceneDescription: storyboardSceneDescriptionForNode({ ...liveNode, data: { ...liveNode.data, storyboardFrames: plannedFrames } }, liveIncoming),
        sceneName: plan.sceneTitle || currentNode.data.sceneName || "Scene 1",
        storyboardTab: "view",
        status: "ready",
        error: ""
      });
      return plannedFrames;
    } catch (error) {
      updateNode(currentNode.id, {
        status: "error",
        error: error.message || "Storyboard planning failed. Existing frames have been preserved."
      });
      return null;
    }
  }

  async function generateStoryboardFrame(node, frameId) {
    return generateStoryboardNode(node, [frameId]);
  }

  function storyboardTaskBusy(node) {
    return ["planning", "running", "revising", "reviewing-sequence", "compiling-characters", "compiling-board", "exporting"].includes(node?.data?.status);
  }

  function storyboardRevisionRequest(node) {
    const incomingByNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
    const incoming = incomingByNode[node.id] || {};
    return {
      nodeId: node.id, nodeTitle: node.data.title, ...workflowRequestContext(),
      sceneDescription: storyboardSceneDescriptionForNode(node, incoming),
      useStoryboardStyle: node.data.useStoryboardStyle !== false,
      storyboardApproach: node.data.storyboardApproach, storyboardPacing: node.data.storyboardPacing, storyboardTargetDuration: node.data.storyboardTargetDuration,
      storyboardCameraPersonality: node.data.storyboardCameraPersonality || "Expressive",
      notes: node.data.storyboardNotes || "", continuity: node.data.storyboardContinuity || {},
      characters: storyboardCharacterSummariesForNode(node, incoming.characterIn, incomingByNode),
      frames: normalizedStoryboardFrames(node.data.storyboardFrames)
    };
  }

  async function reviseStoryboardNode(node, frameIds, instruction) {
    const currentNode = nodesRef.current.find(item => item.id === node.id) || node;
    if (storyboardTaskBusy(currentNode)) return;
    try {
      const request = storyboardRevisionRequest(currentNode);
      storyboardRevisionTargets(request.frames, frameIds);
      updateStoryboardStatus(node.id, { status: "revising", error: "", storyboardRevisionWarning: "" });
      const { response, data } = await nodeApi.reviseStoryboard({ ...request, frameIds, instruction });
      if (!response.ok) throw new Error(data.error || "Revision failed.");
      const revised = validateStoryboardRevision(data.revision, request.frames, frameIds, request.characters);
      const liveNode = nodesRef.current.find(item => item.id === node.id);
      if (!liveNode || storyboardEditSignature(liveNode.data.storyboardFrames) !== storyboardEditSignature(request.frames) || storyboardRevisionRequest(liveNode).sceneDescription !== request.sceneDescription) throw new Error("The storyboard changed while revising. Its current panels have been preserved; select them again to retry.");
      const affected = (data.revision.affectedFrameIds || []).filter(id => !frameIds.includes(id)).map(id => request.frames.find(frame => frame.id === id)?.number).filter(Boolean);
      updateStoryboardStatus(node.id, { status: "ready", storyboardRevisionWarning: [data.revision.summary, ...(data.revision.warnings || []), affected.length ? `Check continuity in panels ${affected.join(", ")}; they have not been changed.` : ""].filter(Boolean).join(" ") });
      return generateStoryboardNode(currentNode, frameIds, { revisedFrames: revised, instruction });
    } catch (error) { updateNode(node.id, { status: "error", error: error.message }); }
  }

  async function reviewStoryboardSequence(node) {
    const currentNode = nodesRef.current.find(item => item.id === node.id) || node;
    if (storyboardTaskBusy(currentNode)) return;
    updateStoryboardStatus(node.id, { status: "reviewing-sequence", error: "" });
    try {
      const request = storyboardRevisionRequest(currentNode);
      let boardUrl = "";
      if (request.frames.some(frame => frame.resultUrl || frame.exportUrl)) {
        const blob = await createStoryboardBoardImageBlob({ aspectRatio: storyboardAspectRatioForNode(currentNode), frames: request.frames });
        const asset = await uploadNodeAsset(new File([blob], "storyboard-review.png", { type: "image/png" }), "storyboard-review");
        boardUrl = asset.localUrl;
      }
      const { response, data } = await nodeApi.reviewStoryboardSequence({ ...request, boardUrl });
      if (!response.ok) throw new Error(data.error || "Sequence review failed.");
      const liveNode = nodesRef.current.find(item => item.id === node.id);
      if (!liveNode || storyboardEditSignature(liveNode.data.storyboardFrames) !== storyboardEditSignature(request.frames)) throw new Error("The storyboard changed during review. Review the current sequence again.");
      updateNode(node.id, { storyboardSequenceReview: data.review, status: "ready", error: "" });
    } catch (error) { updateNode(node.id, { status: "error", error: error.message }); }
  }

  async function generateStoryboardNode(node, frameIds = null, { revisedFrames = [], instruction = "" } = {}) {
    let currentNode = nodesRef.current.find((item) => item.id === node.id) || node;
    if (storyboardTaskBusy(currentNode)) return;
    currentNode = { ...currentNode, data: { ...currentNode.data, ...storyboardImageSettings(currentNode.data, generationProvider) } };
    let currentIncomingByNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
    let incoming = (currentIncomingByNode[currentNode.id] || {});
    let frames = normalizedStoryboardFrames(currentNode.data.storyboardFrames);
    const sceneDescription = storyboardSceneDescriptionForNode(currentNode, incoming);

    if (!sceneDescription.trim() || !frames.some(frame => frame.prompt.trim())) {
      updateNode(currentNode.id, {
        status: "ready",
        error: "Add panel directions or create a plan before generating."
      });
      return { status: "error", error: new Error("Add panel directions or create a plan before generating.") };
    }

    const targetIds = new Set(Array.isArray(frameIds) ? frameIds : frames.filter(frame => !frame.resultUrl && !frame.exportUrl).map((frame) => frame.id));
    const targetFrames = frames.filter((frame) => targetIds.has(frame.id) && !frame.protected).map(frame => ({ ...frame, ...(revisedFrames.find(item => item.id === frame.id) || {}) }));
    if (storyboardShotListMode(currentNode.data) && !revisedFrames.length && targetFrames.some(storyboardShotNeedsPlan)) {
      const error = new Error("Plan Shots in Storyboard Setup before generating new or changed shot descriptions.");
      updateNode(currentNode.id, { error: error.message });
      return { status: "error", error };
    }
    if (frameIds && frames.some(frame => targetIds.has(frame.id) && frame.protected)) {
      updateNode(currentNode.id, { error: "Unprotect selected panels before generating replacements." });
      return;
    }
    if (!targetFrames.length) {
      updateNode(currentNode.id, { error: "No storyboard frames selected to generate." });
      return { status: "error", error: new Error("No storyboard frames selected to generate.") };
    }

    pushUndoSnapshot();
    updateStoryboardStatus(currentNode.id, { status: "running", error: "" });
    const queuedVersion = Date.now();
    for (const frame of targetFrames) {
      patchStoryboardFrame(currentNode.id, frame.id, { status: "queued", error: "", resultVersion: queuedVersion });
    }
    const workflowContext = workflowRequestContext();
    try {
      assertCharacterOutputReferences(incoming.characterIn);
      assertStoryboardCharacterTags(storyboardCharacterSummariesForNode(currentNode, incoming.characterIn, currentIncomingByNode));
      currentNode = await ensureStoryboardCharactersReady(currentNode);
    } catch (error) {
      for (const frame of targetFrames) patchStoryboardFrame(currentNode.id, frame.id, { status: "error", error: error.message });
      updateNode(currentNode.id, { status: "error", error: error.message });
      return { status: "error", error };
    }
    currentNode = storyboardNodeWithMostPreparedCharacters(currentNode, nodesRef.current.find((item) => item.id === currentNode.id));
    const imageSettings = storyboardImageSettings(currentNode.data, generationProvider);
    currentNode = { ...currentNode, data: { ...currentNode.data, ...imageSettings } };
    currentIncomingByNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
    incoming = (currentIncomingByNode[currentNode.id] || {});
    const aspectRatio = storyboardAspectRatioForNode(currentNode);
    const resolution = storyboardResolutionForNode(currentNode);
    const qcEnabled = currentNode.data.storyboardAutoQc !== false;
    const successes = [];
    const failures = [];
    const correctionWarnings = [];

    updateNode(currentNode.id, { ...imageSettings, status: "running", storyboardTab: "view", error: "" });
    for (const frame of targetFrames) {
      try {
        patchStoryboardFrame(currentNode.id, frame.id, { status: "running", error: "" });
        const latestStoryboardNode = storyboardNodeWithMostPreparedCharacters(currentNode, nodesRef.current.find((item) => item.id === currentNode.id));
        const continuityReferenceItems = storyboardContinuityReferenceItems(latestStoryboardNode, frame);
        const frameCast = storyboardFrameCastForNode(latestStoryboardNode, frame, incoming, currentIncomingByNode);
        const allCharacterSources = storyboardCharacterSourcesForNode(latestStoryboardNode, incoming.characterIn || [], currentIncomingByNode);
        const activeCharacterSources = frameCast.references.map((reference) => allCharacterSources.find((source) => characterTag(source).toLowerCase() === reference.tag.toLowerCase()));
        const allLocationSources = storyboardSceneReferenceSources(incoming.sceneReferenceIn || [], currentIncomingByNode);
        const activeLocationSources = storyboardRequiredLocationSourcesForFrame(frame, sceneDescription, allLocationSources);
        const allPropSources = storyboardPropReferenceSources(incoming.propsIn || [], currentIncomingByNode);
        const activePropSources = storyboardRequiredPropSourcesForFrame(frame, sceneDescription, allPropSources);
        const baseImagePromptItems = storyboardImagePromptItems(latestStoryboardNode, incoming, currentIncomingByNode, {
          characterSources: activeCharacterSources,
          locationSources: activeLocationSources,
          propSources: activePropSources
        });
        const original = frames.find(item => item.id === frame.id);
        const revisionReference = instruction && original?.resultUrl ? [{ url: original.resultUrl, label: `Existing panel ${frame.number} to revise` }] : [];
        const imagePromptItems = storyboardImagePromptItemsForFrame([...baseImagePromptItems, ...revisionReference], continuityReferenceItems);
        const basePrompt = buildStoryboardFramePrompt(latestStoryboardNode, frame, sceneDescription, incoming, currentIncomingByNode, {
          hasPreviousFrameReference: continuityReferenceItems.some((item) => item.label === storyboardPreviousFrameLabel),
          hasSpatialAnchorReference: continuityReferenceItems.some((item) => item.label === storyboardSpatialAnchorLabel),
          castReferences: frameCast.references,
          activeLocationSources,
          activePropSources
        }) + (instruction ? `\n\nREVISION: ${instruction}\nThe revised panel direction above is authoritative. Preserve unaffected identity, staging and world details from the existing panel reference; change framing or action when explicitly requested. Never copy panel borders.` : "");
        let prompt = basePrompt;
        let generated = null;
        let qcResult = null;
        let qcRetryCount = 0;
        let correctionError = "";
        const maxAttempts = qcEnabled ? 2 : 1;

        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          patchStoryboardFrame(currentNode.id, frame.id, { status: "running", error: "", qcWarning: "" });
          try {
            const generatedItems = await runImageModelGeneration({
              node: {
                ...currentNode,
                data: {
                  ...currentNode.data,
                  title: `${currentNode.data.title || "Storyboard"} Frame ${String(frame.number).padStart(3, "0")}`,
                  model: normalizeStoryboardImageModel(currentNode.data.model),
                  quality: "high",
                  background: "auto",
                  aspectRatio,
                  resolution
                }
              },
              prompt,
              aspectRatio,
              imagePromptItems,
              workflowContext,
              index: frame.number - 1
            });
            const nextImage = Array.isArray(generatedItems) ? generatedItems[0] || null : generatedItems;
            if (!nextImage?.url) throw new Error("Storyboard frame generation returned no image.");
            generated = nextImage;
          } catch (error) {
            if (!attempt || !generated?.url || original?.resultUrl || original?.exportUrl) throw error;
            correctionError = `QC correction failed: ${error.message || "Connection interrupted"}. The first image is retained with its QC warning. The correction may still be billed; check History and the provider before rerunning.`;
            break;
          }

          if (!qcEnabled) break;

          patchStoryboardFrame(currentNode.id, frame.id, { status: "reviewing" });
          qcResult = await reviewStoryboardGeneratedFrame({
            node: currentNode,
            frame,
            generated,
            sceneDescription: storyboardRenderSceneContext(currentNode.data, sceneDescription, connectedText(incoming.sceneDescriptionIn || [])),
            framePrompt: prompt,
            characterReferences: frameCast.references.map(({ tag, url }) => ({ tag, url })),
            continuityReferenceItems
          });

          if (qcResult.pass || !qcResult.shouldRetry || attempt >= maxAttempts - 1) break;

          qcRetryCount += 1;
          prompt = storyboardQcRetryPrompt(basePrompt, qcResult);
        }

        if (!generated?.url) {
          throw new Error("Storyboard frame generation returned no image.");
        }

        const liveFrame = nodesRef.current.find(item => item.id === currentNode.id)?.data.storyboardFrames?.find(item => item.id === frame.id);
        if (!liveFrame || storyboardEditSignature([liveFrame]) !== storyboardEditSignature([original])) throw new Error("This panel changed while generation was running. Its current version was preserved; the new image remains in History.");

        const exported = await exportStoryboardFrameResult({
          node: currentNode,
          frame,
          generated,
          workflowContext
        });
        const afterExport = nodesRef.current.find(item => item.id === currentNode.id)?.data.storyboardFrames?.find(item => item.id === frame.id);
        if (!afterExport || storyboardEditSignature([afterExport]) !== storyboardEditSignature([original])) throw new Error("This panel changed during export. Its current version was preserved; the new image remains in History.");
        const shotAuthoring = storyboardShotListMode(currentNode.data) && instruction
          ? { shotDescription: frame.prompt, shotPlanSource: storyboardShotSource({ ...frame, shotDescription: frame.prompt }) } : {};
        const nextFrame = storyboardFrameWithVersion(original, {
          ...frame,
          ...shotAuthoring,
          resultUrl: generated.url,
          exportUrl: exported.url,
          resultFallbackUrl: exported.url && exported.url !== generated.url ? exported.url : "",
          resultVersion: Date.now(),
          fileName: exported.fileName || generated.fileName || "",
          status: "complete",
          error: correctionError,
          qcPassed: qcResult && qcResult.severity !== "unreviewed" ? Boolean(qcResult.pass) : null,
          qcReviewStatus: !qcEnabled ? "disabled" : qcResult?.severity === "unreviewed" ? "unreviewed" : "reviewed",
          qcWarning: qcResult && !qcResult.pass ? `QC warning: ${qcResult.summary || "Frame may have continuity or physical logic issues."}` : "",
          qcSummary: qcResult?.summary || "",
          qcIssues: qcResult?.issues || [],
          qcRetryCount,
          generatedDirection: { ...storyboardFrameDirection(frame), castSource: frame.castSource, ...(storyboardShotListMode(currentNode.data) ? { shotDescription: frame.shotDescription, shotPlanSource: frame.shotPlanSource, ...shotAuthoring } : {}) },
          revisionInstruction: instruction
        });
        patchStoryboardFrame(currentNode.id, frame.id, nextFrame);
        if (correctionError) correctionWarnings.push(correctionError);
        successes.push({ ...generated, url: exported.url, label: `Frame ${String(frame.number).padStart(3, "0")}` });
      } catch (error) {
        patchStoryboardFrame(currentNode.id, frame.id, { status: "error", error: error.message || "Frame generation failed." });
        failures.push(error);
      }
    }

    const latestNode = nodesRef.current.find((item) => item.id === currentNode.id) || currentNode;
    updateStoryboardNodeFrames(currentNode.id, normalizedStoryboardFrames(latestNode.data.storyboardFrames), {
      status: successes.length ? "complete" : "error",
      storyboardTab: "view",
      error: [failures.length ? `${failures.length} frame${failures.length === 1 ? "" : "s"} failed. ${failures[0]?.message || ""}`.trim() : "", correctionWarnings[0]].filter(Boolean).join(" "),
      resultText: successes.map((item) => item.text).filter(Boolean).join("\n\n")
    });
    loadOutputHistory();
    return successes.length ? { status: "complete" } : { status: "error", error: failures[0] || new Error("Storyboard generation failed.") };
  }

  async function reviewStoryboardGeneratedFrame({ node, frame, generated, sceneDescription, framePrompt, characterReferences = [], continuityReferenceItems = [] }) {
    try {
      const previousFrame = continuityReferenceItems.find((item) => item.label === storyboardPreviousFrameLabel);
      const spatialAnchor = continuityReferenceItems.find((item) => item.label === storyboardSpatialAnchorLabel);
      const { response, data } = await nodeApi.reviewStoryboardFrame({
        sourceUrl: generated.url,
        qcMode: node.data.storyboardQcMode === "deep" ? "deep" : "balanced",
        characterReferences,
        previousFrameUrl: previousFrame?.url || "",
        spatialAnchorUrl: spatialAnchor?.url || "",
        sceneDescription,
        framePrompt,
        useStoryboardStyle: node.data.useStoryboardStyle !== false,
        frameNumber: frame.number,
        shot: frame.shot || "",
        angle: frame.angle || "",
        notes: frame.notes || "",
        ...workflowContextPayload(workflowRequestContext()),
        nodeId: node.id,
        nodeTitle: node.data.title
      }, "Storyboard frame QC");
      if (!response.ok) throw new Error(data.error || "Storyboard frame QC failed.");
      return normalizeStoryboardQcForClient(data.qc);
    } catch (error) {
      console.warn("Storyboard frame QC skipped:", error.message);
      return storyboardQcUnavailable(`QC could not run: ${error.message || "Review unavailable."}`);
    }
  }

  async function exportStoryboardFrameResult({ node, frame, generated, workflowContext }) {
    const { response, data } = await nodeApi.exportStoryboardFrame({
      sourceUrl: generated.url,
      sceneName: node.data.sceneName || "Scene 1",
      frameNumber: frame.number,
      ...workflowContextPayload(workflowContext),
      nodeId: node.id,
      nodeTitle: node.data.title
    });

    if (!response.ok) {
      return { url: generated.url, fileName: "" };
    }

    return {
      url: data.frame.localUrl,
      fileName: data.frame.fileName
    };
  }

  async function exportStoryboardBoard(node, exportMode = "pdf") {
    const currentNode = nodesRef.current.find((item) => item.id === node.id) || node;
    const exportingFrames = exportMode === "frames";
    const currentIncomingByNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
    const incoming = currentIncomingByNode[currentNode.id] || {};
    const frames = normalizedStoryboardFrames(currentNode.data.storyboardFrames)
      .filter((frame) => frame.exportUrl || frame.resultUrl)
      .map((frame) => ({
        number: frame.number,
        sourceUrl: frame.exportUrl || frame.resultUrl,
        description: frame.description || frame.beat || frame.prompt || "",
        prompt: frame.prompt || "",
        beat: frame.beat || "",
        notes: frame.notes || "",
        shot: frame.shot || "None",
        lens: frame.lens || "None",
        angle: frame.angle || "None"
      }));

    if (!frames.length) {
      updateNode(currentNode.id, { error: "Generate at least one storyboard frame before exporting boards." });
      return;
    }

    updateNode(currentNode.id, {
      status: "exporting",
      storyboardExportMode: exportingFrames ? "frames" : "pdf",
      storyboardTab: "view",
      error: ""
    });

    try {
      const baseName = safeStoryboardBoardFileName(currentNode.data.sceneName || currentNode.data.title || "storyboard");
      const saveSelection = await systemApi.selectSavePath({
        title: exportingFrames
          ? "Name and save the storyboard frames folder"
          : "Name and save the storyboard PDF",
        defaultPath: projectPackagePath || "",
        defaultName: exportingFrames ? `${baseName}_frames` : `${baseName}_boards.pdf`,
        extension: exportingFrames ? "" : "pdf"
      });
      if (!saveSelection.response.ok) {
        if (saveSelection.data?.canceled) {
          updateNode(currentNode.id, { status: "complete", error: "" });
          return;
        }
        throw new Error(saveSelection.data?.error || "Could not choose where to save the storyboard export.");
      }
      const selectedExportPath = saveSelection.data?.path || "";
      if (!selectedExportPath) {
        updateNode(currentNode.id, { status: "complete", error: "" });
        return;
      }

      const { response, data } = await nodeApi.exportStoryboardBoard({
        sceneName: currentNode.data.sceneName || "Scene 1",
        sceneDescription: storyboardSceneDescriptionForNode(currentNode, incoming),
        aspectRatio: storyboardAspectRatioForNode(currentNode),
        exportFilePath: exportingFrames ? "" : selectedExportPath,
        exportFramesPath: exportingFrames ? selectedExportPath : "",
        frames,
        includePdf: !exportingFrames,
        includeFrames: exportingFrames,
        ...workflowContextPayload(workflowRequestContext()),
        nodeId: currentNode.id,
        nodeTitle: currentNode.data.title
      });

      if (!response.ok) throw new Error(data.error || "Storyboard export failed.");

      updateNode(currentNode.id, {
        status: "complete",
        error: "",
        storyboardTab: "view",
        storyboardExport: data.export
      });
    } catch (error) {
      updateNode(currentNode.id, {
        status: "error",
        error: error.message || "Storyboard export failed."
      });
    }
  }

  async function buildStoryboardBoard(node, { signature, isCurrent: isProjectCurrent }) {
    const isCurrent = () => {
      const live = nodesRef.current.find(item => item.id === node.id);
      return isProjectCurrent() && storyboardBoardCanBuild(live) && storyboardBoardBuildSignature(live) === signature;
    };
    const currentNode = nodesRef.current.find((item) => item.id === node.id) || node;
    const frames = normalizedStoryboardFrames(currentNode.data.storyboardFrames)
      .filter((frame) => frame.exportUrl || frame.resultUrl);

    if (!frames.length || !isCurrent()) return null;
    updateNode(currentNode.id, { storyboardBoardError: "", storyboardBoardErrorSource: "" });

    try {
      const boardBlob = await createStoryboardBoardImageBlob({
        aspectRatio: storyboardAspectRatioForNode(currentNode),
        frames
      });
      if (!isCurrent()) return null;
      const baseName = safeStoryboardBoardFileName(currentNode.data.sceneName || currentNode.data.title || "storyboard");
      const boardFile = new File([boardBlob], `${baseName}_board.png`, { type: "image/png" });
      const asset = await uploadNodeAsset(boardFile, "storyboard-board");
      if (!isCurrent()) return null;
      if (!asset?.localUrl) throw new Error("Could not save storyboard output. Please retry.");
      const nextData = {
        storyboardBoardSource: signature,
        storyboardBoardError: "",
        storyboardBoardErrorSource: "",
        storyboardBoardUrl: asset.localUrl,
        storyboardBoardFileName: asset.fileName,
        storyboardBoardStoredFileName: asset.storedFileName,
        storyboardBoardMimeType: asset.mimeType,
        storyboardBoardFrames: frames.map((frame, index) => storyboardBoardLayoutItem(frame, index)),
        storyboardBoardVersion: Date.now()
      };
      const nextNodes = nodesRef.current.map((item) => (
        item.id === currentNode.id
          ? {
              ...item,
              data: {
                ...item.data,
                ...nextData
              }
            }
          : item
      ));
      const updatedNodes = syncConnectedPreviewNodes(nextNodes, currentNode.id, edgesRef.current);
      nodesRef.current = updatedNodes;
      setNodes(updatedNodes);
      return asset.localUrl;
    } catch (error) {
      if (isCurrent()) updateNode(currentNode.id, { storyboardBoardError: error.message || "Could not prepare storyboard output.", storyboardBoardErrorSource: signature });
      return null;
    }
  }

  async function exportPreviewLayoutBoard(node) {
    const currentNode = nodesRef.current.find((item) => item.id === node.id) || node;
    const layoutItems = normalizedPreviewLayoutItems(currentNode.data.previewLayoutItems);
    const frames = layoutItems.map((item, index) => {
      const description = previewLayoutExportCaption(item, index);
      return {
        number: index + 1,
        sourceUrl: item.url,
        description,
        prompt: "",
        beat: "",
        notes: "",
        shot: "None",
        lens: "None",
        angle: "None"
      };
    });

    if (!frames.length) {
      updateNode(currentNode.id, {
        previewLayoutExportStatus: "",
        previewLayoutExportError: "Add at least one image to the Layout tab before exporting."
      });
      return;
    }

    updateNode(currentNode.id, {
      previewTab: "layout",
      previewLayoutExportStatus: "exporting",
      previewLayoutExportError: ""
    });

    try {
      const folderSelection = await systemApi.selectFolder({
        title: "Choose where to save preview layout boards",
        defaultPath: projectPackagePath || ""
      });
      if (!folderSelection.response.ok) {
        if (folderSelection.data?.canceled) {
          updateNode(currentNode.id, { previewLayoutExportStatus: "", previewLayoutExportError: "" });
          return;
        }
        throw new Error(folderSelection.data?.error || "Could not choose an export folder.");
      }

      const exportDestinationPath = folderSelection.data?.path || "";
      if (!exportDestinationPath) {
        updateNode(currentNode.id, { previewLayoutExportStatus: "", previewLayoutExportError: "" });
        return;
      }

      const { response, data } = await nodeApi.exportStoryboardBoard({
        sceneName: currentNode.data.title || "Preview Layout",
        sceneDescription: `${currentNode.data.title || "Preview Layout"} exported from Preview Layout.`,
        aspectRatio: "16:9",
        exportDestinationPath,
        frames,
        includePdf: false,
        ...workflowContextPayload(workflowRequestContext()),
        nodeId: currentNode.id,
        nodeTitle: currentNode.data.title || "Preview Layout"
      }, "Preview layout export");

      if (!response.ok) throw new Error(data.error || "Preview layout export failed.");

      updateNode(currentNode.id, {
        previewLayoutExportStatus: "complete",
        previewLayoutExportError: "",
        previewLayoutExport: data.export
      });
    } catch (error) {
      updateNode(currentNode.id, {
        previewLayoutExportStatus: "error",
        previewLayoutExportError: error.message || "Preview layout export failed."
      });
    }
  }

  function openMediaPreview(item) {
    setPreviewLightboxItem(item?.editContext?.type === "assistantImage"
      ? { ...item, editContext: { ...item.editContext, scope: assistantScopeRef.current } } : item);
  }

  function closeMediaPreview() {
    setPreviewLightboxItem(null);
    previewLightboxItem?.onReturnToConversation?.();
  }

  async function acceptAiImageEdit(source, result, action) {
    if (!result?.url) throw new Error("No edited image is available.");
    const { before: _before, ...savedResult } = result;
    let assistantEdit;
    if (source.editContext?.type === "assistantImage") {
      const context = source.editContext;
      const node = nodesRef.current.find(item => item.id === context.nodeId);
      if (context.scope !== assistantScopeRef.current || node?.type !== "text") throw new Error("The conversation has changed. Reopen this image in its original conversation.");
      if (node.data.status === "running" || assistantRunsRef.current.has(node.id)) throw new Error("Wait for the current Assistant request before applying this edit.");
      const patch = assistantEditedImagePatch(node.data, source, savedResult, { runId: crypto.randomUUID(), createdAt: new Date().toISOString() });
      assistantEdit = { node, patch, version: patch.assistantImages.at(-1) };
    }
    if (action === "apply" && assistantEdit) {
      pushUndoSnapshot(assistantEdit.node.canvasId);
      updateAssistantNode(assistantEdit.node.id, assistantEdit.patch);
      setPreviewLightboxItem({ ...assistantEdit.version, type: "image", onReturnToConversation: source.onReturnToConversation,
        editContext: { ...source.editContext, imageId: assistantEdit.version.id } });
      return;
    }
    if (action === "apply") {
      const context = source.editContext;
      const node = nodesRef.current.find((item) => item.id === context?.nodeId);
      const panel = context?.type === "storyboardFrame" ? node?.data.storyboardFrames?.find(frame => frame.id === context.itemId) : null;
      if (context?.type === "storyboardFrame" ? (panel?.protected || storyboardPanelEditingLocked(node, panel)) : node?.data.status === "running" || node?.data.status === "generating") throw new Error("This source is protected or generating. Add the edit as a new Image instead.");
      const currentUrl = context?.type === "nodeResult"
        ? normalizedResultItems(node?.data.resultItems, node?.data.resultUrl, "image")[context.itemIndex || 0]?.url
        : context?.type === "previewLayout"
          ? node?.data.previewLayoutItems?.find((item) => item.id === context.itemId)?.url
          : node?.data.storyboardFrames?.find((item) => item.id === context?.itemId)?.exportUrl || node?.data.storyboardFrames?.find((item) => item.id === context?.itemId)?.resultUrl;
      if (!currentUrl || currentUrl !== source.url) throw new Error("The source has changed since editing began. Add this edit as a new Image instead.");
      pushUndoSnapshot();
      await restorePreviewLayoutImageEdit({ ...source, ...savedResult, editContext: context });
      return;
    }
    const id = createNodeId("image");
    const anchor = nodesRef.current.find((node) => node.id === source.editContext?.nodeId);
    const owner = anchor?.canvasId || activeCanvasRef.current;
    const preferred = anchor ? { x: placementRect(anchor).right + 100, y: anchor.y } : defaultNodePosition(1);
    const position = nearbyNodePosition({ width: 380, height: 400 }, preferred, occupiedPlacementRects(new Set(), owner));
    const next = { id, type: "image", canvasId: owner, ...position, data: {
      ...createNodeData("image", "Image Edit", 1), title: "Image Edit", resultUrl: result.url, thumbnailUrl: result.thumbnailUrl || "",
      resultItems: [savedResult], selectedResultIndex: 0, fileName: result.fileName, mimeType: "image/png", mediaType: "image", resultType: "image", status: "complete"
    } };
    pushUndoSnapshot(owner);
    if (assistantEdit) updateAssistantNode(assistantEdit.node.id, assistantEdit.patch);
    nodesRef.current = [...nodesRef.current, next];
    setNodes(nodesRef.current); if (owner === activeCanvasRef.current) setSelectedNodeIds([id]);
    await settleNewNodePlacement(id);
    if (assistantEdit) {
      if (source.editContext.scope === assistantScopeRef.current) setPreviewLightboxItem({ ...assistantEdit.version, type: "image",
        onReturnToConversation: source.onReturnToConversation, editContext: { ...source.editContext, imageId: assistantEdit.version.id } });
    } else setPreviewLightboxItem({ ...savedResult, editContext: { type: "nodeResult", nodeId: id, itemIndex: 0 } });
  }

  async function applyPreviewLayoutImageEdit(item, edit = {}) {
    const editContext = item?.editContext || {};
    if (!["previewLayout", "storyboardFrame", "nodeResult"].includes(editContext.type) || !editContext.nodeId || (!editContext.itemId && editContext.type !== "nodeResult")) {
      throw new Error("This image is not editable from this board.");
    }

    const currentNode = nodesRef.current.find((node) => (
      node.id === editContext.nodeId &&
      (
        editContext.type === "previewLayout"
          ? node.type === "preview"
          : editContext.type === "storyboardFrame"
            ? node.type === "storyboard"
            : node.type === "image"
      )
    ));
    if (!currentNode) throw new Error(
      editContext.type === "previewLayout"
        ? "Could not find the Preview node for this image."
        : editContext.type === "storyboardFrame"
          ? "Could not find the Storyboard node for this frame."
          : "Could not find the Image node for this image."
    );

    const currentItems = editContext.type === "previewLayout"
      ? normalizedPreviewLayoutItems(currentNode.data.previewLayoutItems)
      : [];
    const currentFrames = editContext.type === "storyboardFrame"
      ? normalizedStoryboardFrames(currentNode.data.storyboardFrames)
      : [];
    const currentResultItems = editContext.type === "nodeResult"
      ? normalizedResultItems(currentNode.data.resultItems, currentNode.data.resultUrl, "image")
      : [];
    const targetResultIndex = editContext.type === "nodeResult"
      ? Math.min(Math.max(0, Math.trunc(Number(editContext.itemIndex) || 0)), Math.max(0, currentResultItems.length - 1))
      : -1;
    const targetFrame = currentFrames.find((frame) => frame.id === editContext.itemId);
    if (editContext.type === "storyboardFrame" && (targetFrame?.protected || storyboardPanelEditingLocked(currentNode, targetFrame))) throw new Error("This panel is protected or busy. Other idle panels remain editable.");
    const targetItem = editContext.type === "previewLayout"
      ? currentItems.find((layoutItem) => layoutItem.id === editContext.itemId)
      : editContext.type === "nodeResult"
        ? currentResultItems[targetResultIndex]
        : targetFrame
          ? {
              id: targetFrame.id,
              url: targetFrame.exportUrl || targetFrame.resultUrl,
              type: "image",
              fileName: targetFrame.fileName || fileNameFromLocalUrl(targetFrame.exportUrl || targetFrame.resultUrl),
              label: `Frame ${String(targetFrame.number || 1).padStart(3, "0")}`,
              mimeType: mimeForOutputItem({ url: targetFrame.exportUrl || targetFrame.resultUrl, type: "image" })
            }
          : null;
    if (!targetItem?.url) throw new Error(
      editContext.type === "previewLayout"
        ? "Could not find the layout image to edit."
        : editContext.type === "storyboardFrame"
          ? "Could not find the storyboard frame image to edit."
          : "Could not find the Image node source to edit."
    );

    const editSuffix = edit.type === "crop" ? "crop" : edit.type === "flipVertical" ? "flip-v" : edit.type === "rotateClockwise" ? "rotate-cw" : edit.type === "curves" ? "curves" : edit.type === "tone" ? "adjustments" : edit.type === "text" ? "text" : "flip-h";
    const baseName = safeStillFrameName(fileBaseName(targetItem.fileName || targetItem.label || currentNode.data.title || "layout-image"));
    const uploadType = editContext.type === "storyboardFrame" ? "storyboard-frame" : editContext.type === "previewLayout" ? "preview-layout" : "image";
    const blob = await createEditedPreviewLayoutImageBlob(targetItem.url, edit);
    const asset = await uploadNodeAsset(new File([blob], `${baseName}-${editSuffix}.png`, { type: "image/png" }), uploadType);
    if (!asset?.localUrl) throw new Error("Preview edit returned no image output.");
    const editedItem = {
      ...targetItem,
      url: asset.localUrl,
      thumbnailUrl: asset.thumbnailUrl || "",
      type: "image",
      fileName: asset.fileName,
      mimeType: asset.mimeType || "image/png",
      label: targetItem.label || asset.fileName
    };
    const editedLightboxItem = {
      ...editedItem,
      editContext
    };

    pushUndoSnapshot();
    if (editContext.type === "previewLayout") {
      const nextItems = currentItems.map((layoutItem) => (layoutItem.id === targetItem.id ? editedItem : layoutItem));
      updateNode(currentNode.id, {
        previewTab: "layout",
        previewLayoutItems: nextItems,
        previewLayoutExport: null,
        previewLayoutExportStatus: "",
        previewLayoutExportError: ""
      });
    } else if (editContext.type === "storyboardFrame") {
      const liveNode = nodesRef.current.find(node => node.id === currentNode.id);
      const liveFrame = liveNode?.data.storyboardFrames?.find(frame => frame.id === editContext.itemId);
      if (!liveFrame || liveFrame.protected || storyboardPanelEditingLocked(liveNode, liveFrame) || storyboardEditSignature([liveFrame]) !== storyboardEditSignature([targetFrame])) throw new Error("This panel changed during image editing. Its current version was preserved.");
      updateStoryboardNodeFrames(currentNode.id, liveFrames => liveFrames.map((frame) => (
        frame.id === editContext.itemId
          ? storyboardFrameWithVersion(frame, {
              resultUrl: asset.localUrl,
              exportUrl: asset.localUrl,
              resultFallbackUrl: "",
              resultVersion: Date.now(),
              fileName: asset.fileName,
              status: "complete",
              error: ""
            })
          : frame
      )), {
        storyboardTab: "view",
        selectedFrameId: editContext.itemId,
        ...(storyboardTaskBusy(liveNode) ? {} : { status: "complete", error: "" }),
        storyboardExport: null
      });
    } else if (editContext.type === "nodeResult") {
      const nextItems = currentResultItems.map((resultItem, index) => (index === targetResultIndex ? editedItem : resultItem));
      const selectedResultIndex = Math.min(Math.max(0, Math.trunc(Number(currentNode.data.selectedResultIndex) || 0)), Math.max(0, nextItems.length - 1));
      const selectedWasEdited = selectedResultIndex === targetResultIndex || currentNode.data.resultUrl === targetItem.url;
      updateNode(currentNode.id, {
        resultUrl: selectedWasEdited ? asset.localUrl : nextItems[selectedResultIndex]?.url || asset.localUrl,
        resultItems: nextItems,
        selectedResultIndex,
        fileName: selectedWasEdited ? asset.fileName : currentNode.data.fileName,
        mimeType: selectedWasEdited ? asset.mimeType || "image/png" : currentNode.data.mimeType,
        thumbnailUrl: selectedWasEdited ? asset.thumbnailUrl || "" : currentNode.data.thumbnailUrl,
        mediaType: "image",
        resultType: "image",
        status: "complete",
        error: ""
      });
    }
    setPreviewLightboxItem((current) => {
      if (!["previewLayout", "storyboardFrame", "nodeResult"].includes(current?.editContext?.type)) return current;
      if (current.editContext.nodeId !== currentNode.id) return current;
      if (editContext.type === "nodeResult") {
        if (Math.trunc(Number(current.editContext.itemIndex) || 0) !== targetResultIndex) return current;
      } else if (current.editContext.itemId !== targetItem.id) {
        return current;
      }
      return editedLightboxItem;
    });
    return editedLightboxItem;
  }

  async function restorePreviewLayoutImageEdit(item) {
    const editContext = item?.editContext || {};
    if (!["previewLayout", "storyboardFrame", "nodeResult"].includes(editContext.type) || !editContext.nodeId || (!editContext.itemId && editContext.type !== "nodeResult")) {
      throw new Error("This image is not editable from this board.");
    }

    const currentNode = nodesRef.current.find((node) => (
      node.id === editContext.nodeId &&
      (
        editContext.type === "previewLayout"
          ? node.type === "preview"
          : editContext.type === "storyboardFrame"
            ? node.type === "storyboard"
            : node.type === "image"
      )
    ));
    if (!currentNode) throw new Error(
      editContext.type === "previewLayout"
        ? "Could not find the Preview node for this image."
        : editContext.type === "storyboardFrame"
          ? "Could not find the Storyboard node for this frame."
          : "Could not find the Image node for this image."
    );

    const currentItems = editContext.type === "previewLayout"
      ? normalizedPreviewLayoutItems(currentNode.data.previewLayoutItems)
      : [];
    const currentFrames = editContext.type === "storyboardFrame"
      ? normalizedStoryboardFrames(currentNode.data.storyboardFrames)
      : [];
    if (editContext.type === "storyboardFrame" && (currentFrames.find(frame => frame.id === editContext.itemId)?.protected || storyboardPanelEditingLocked(currentNode, currentFrames.find(frame => frame.id === editContext.itemId)))) throw new Error("This panel is protected or busy. Other idle panels remain editable.");
    const currentResultItems = editContext.type === "nodeResult"
      ? normalizedResultItems(currentNode.data.resultItems, currentNode.data.resultUrl, "image")
      : [];
    const targetResultIndex = editContext.type === "nodeResult"
      ? Math.min(Math.max(0, Math.trunc(Number(editContext.itemIndex) || 0)), Math.max(0, currentResultItems.length - 1))
      : -1;
    const targetItem = editContext.type === "previewLayout"
      ? currentItems.find((layoutItem) => layoutItem.id === editContext.itemId)
      : editContext.type === "nodeResult"
        ? currentResultItems[targetResultIndex]
        : currentFrames.find((frame) => frame.id === editContext.itemId);
    if (!targetItem) throw new Error(
      editContext.type === "previewLayout"
        ? "Could not find the layout image to restore."
        : editContext.type === "storyboardFrame"
          ? "Could not find the storyboard frame to restore."
          : "Could not find the Image node source to restore."
    );

    const { editContext: _lightboxEditContext, ...itemData } = item;
    const restoredItem = {
      ...targetItem,
      ...itemData,
      url: itemData.url || targetItem.url || targetItem.exportUrl || targetItem.resultUrl || "",
      type: "image"
    };
    const restoredLightboxItem = {
      ...restoredItem,
      editContext
    };
    if (editContext.type === "previewLayout") {
      updateNode(currentNode.id, {
        previewTab: "layout",
        previewLayoutItems: currentItems.map((layoutItem) => (layoutItem.id === editContext.itemId ? restoredItem : layoutItem)),
        previewLayoutExport: null,
        previewLayoutExportStatus: "",
        previewLayoutExportError: ""
      });
    } else if (editContext.type === "storyboardFrame") {
      updateStoryboardNodeFrames(currentNode.id, liveFrames => liveFrames.map((frame) => (
        frame.id === editContext.itemId
          ? storyboardFrameWithVersion(frame, {
              resultUrl: restoredItem.url || frame.resultUrl,
              exportUrl: restoredItem.url || frame.exportUrl,
              resultFallbackUrl: "",
              resultVersion: Date.now(),
              fileName: restoredItem.fileName || frame.fileName,
              imageLayersDocument: restoredItem.imageLayersDocument?.items?.[0]?.url === restoredItem.url ? restoredItem.imageLayersDocument : null,
              status: "complete",
              error: ""
            })
          : frame
      )), {
        storyboardTab: "view",
        selectedFrameId: editContext.itemId,
        ...(storyboardTaskBusy(currentNode) ? {} : { status: "complete", error: "" }),
        storyboardExport: null
      });
    } else if (editContext.type === "nodeResult") {
      const nextItems = currentResultItems.map((resultItem, index) => (index === targetResultIndex ? restoredItem : resultItem));
      const selectedResultIndex = Math.min(Math.max(0, Math.trunc(Number(currentNode.data.selectedResultIndex) || 0)), Math.max(0, nextItems.length - 1));
      const selectedWasRestored = selectedResultIndex === targetResultIndex || currentNode.data.resultUrl === targetItem.url;
      updateNode(currentNode.id, {
        resultUrl: selectedWasRestored ? restoredItem.url : nextItems[selectedResultIndex]?.url || restoredItem.url,
        resultItems: nextItems,
        selectedResultIndex,
        fileName: selectedWasRestored ? restoredItem.fileName || currentNode.data.fileName : currentNode.data.fileName,
        mimeType: selectedWasRestored ? restoredItem.mimeType || currentNode.data.mimeType : currentNode.data.mimeType,
        thumbnailUrl: selectedWasRestored ? restoredItem.thumbnailUrl || "" : currentNode.data.thumbnailUrl,
        mediaType: "image",
        resultType: "image",
        status: "complete",
        error: ""
      });
    }
    setPreviewLightboxItem((current) => {
      if (!["previewLayout", "storyboardFrame", "nodeResult"].includes(current?.editContext?.type)) return current;
      if (current.editContext.nodeId !== currentNode.id) return current;
      if (editContext.type === "nodeResult") {
        if (Math.trunc(Number(current.editContext.itemIndex) || 0) !== targetResultIndex) return current;
      } else if (current.editContext.itemId !== editContext.itemId) {
        return current;
      }
      return restoredLightboxItem;
    });
    return restoredLightboxItem;
  }

  function startNodeDrag(event, node) {
    if (event.button === 2) return;
    if (event.target.closest("input, textarea, select, button, label, summary, details, .preview-resize-handle, .storyboard-frame-card")) return;
    if (event.target.closest(".frame-it-canvas")) return;
    event.stopPropagation();
    focusCanvasSelection(canvasRef.current);
    const selectedIds = selectNodeForDrag(node.id, event.shiftKey);
    pushUndoSnapshot();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pointer = screenToScene(event.clientX, event.clientY);
    setDragState({
      type: "nodes",
      snapAnchor: { x: node.x, y: node.y },
      startPointer: pointer,
      nodes: nodes
        .filter((item) => selectedIds.includes(item.id))
        .map((item) => ({
          id: item.id,
          x: item.x,
          y: item.y
        })),
      groups: getSelectedGroupsForNodeIds(selectedIds).map((group) => ({
        id: group.id,
        x: group.x,
        y: group.y
      }))
    });
  }

  function startSelectionMove(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!selectedNodeIds.length) return;
    focusCanvasSelection(canvasRef.current);
    pushUndoSnapshot();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const pointer = screenToScene(event.clientX, event.clientY);
    const selected = new Set(selectedNodeIds);
    setDragState({
      type: "nodes",
      snapAnchor: canvasDragAnchor(nodes.filter(item => selected.has(item.id))),
      startPointer: pointer,
      nodes: nodes
        .filter((item) => selected.has(item.id))
        .map((item) => ({
          id: item.id,
          x: item.x,
          y: item.y
        })),
      groups: getSelectedGroupsForNodeIds(selectedNodeIds).map((group) => ({
        id: group.id,
        x: group.x,
        y: group.y
      }))
    });
  }

  function handlePointerMove(event) {
    if (dragState?.type === "pan") {
      event.preventDefault();
      renderTransientViewport({
        ...dragState.viewport,
        x: dragState.viewport.x + event.clientX - dragState.startClient.x,
        y: dragState.viewport.y + event.clientY - dragState.startClient.y
      });
      return;
    }

    if (!dragState && !draftEdge) return;
    const pointer = screenToScene(event.clientX, event.clientY);
    if (dragState?.type === "nodes") {
      if (dragState.groupMove && groupMovePending.current) {
        if (Math.hypot(pointer.x - dragState.startPointer.x, pointer.y - dragState.startPointer.y) * viewportRef.current.scale < 3) return;
        groupMovePending.current = false;
        pushUndoSnapshot();
      }
      const { x: deltaX, y: deltaY } = canvasDragDelta(dragState.snapAnchor, {
        x: pointer.x - dragState.startPointer.x, y: pointer.y - dragState.startPointer.y
      }, snapToGrid && !event.altKey);
      const dragged = new Map(dragState.nodes.map((item) => [item.id, item]));
      const draggedGroups = new Map((dragState.groups || []).map((item) => [item.id, item]));
      if (draggedGroups.size) {
        setGroups((current) =>
          current.map((group) => {
            const start = draggedGroups.get(group.id);
            return start
              ? {
                  ...group,
                  x: start.x + deltaX,
                  y: start.y + deltaY
                }
              : group;
          })
        );
      }
      setNodes((current) =>
        current.map((node) => {
          const start = dragged.get(node.id);
          return start
            ? {
                ...node,
                x: start.x + deltaX,
                y: start.y + deltaY
              }
            : node;
        })
      );
    }

    if (dragState?.type === "groupResize") {
      const deltaX = pointer.x - dragState.startPointer.x;
      const deltaY = pointer.y - dragState.startPointer.y;
      setGroups((current) =>
        current.map((group) =>
          group.id === dragState.groupId
            ? {
                ...group,
                width: Math.round(Math.max(groupSizeFloor, dragState.group.width + deltaX)),
                height: Math.round(Math.max(groupSizeFloor, dragState.group.height + deltaY))
              }
            : group
        )
      );
      return;
    }

    if (dragState?.type === "marquee") {
      const rect = normalizeRect(dragState.start, pointer);
      const selected = visibleNodes
        .filter((node) => rectsIntersect(rect, getNodeBounds(node.id)))
        .map((node) => node.id);
      setDragState((current) => (current?.type === "marquee" ? { ...current, current: pointer } : current));
      setSelectedNodeIds(wholeGroupSelection(groupView, [...dragState.baseSelection, ...selected]));
    }

    if (dragState?.type === "nodeScaleResize") {
      const deltaX = pointer.x - dragState.startPointer.x;
      const deltaY = pointer.y - dragState.startPointer.y;
      const minScale = dragState.scaleKey === "previewScale" ? previewScaleFloor : 1;
      const nextScale = Math.max(minScale, dragState.startScale + Math.max(deltaX, deltaY) / previewBaseWidth);
      updateNode(dragState.nodeId, { [dragState.scaleKey]: roundPreviewScale(nextScale) });
    }

    if (dragState?.type === "plainTextResize") {
      const nextSize = resizePlainTextNode(dragState.startSize, {
        x: pointer.x - dragState.startPointer.x,
        y: pointer.y - dragState.startPointer.y
      });
      updateNode(dragState.nodeId, {
        textNodeWidth: nextSize.width,
        textNodeHeight: nextSize.height
      });
    }

    if (draftEdge) {
      setDraftEdge((current) => ({
        ...current,
        x: pointer.x,
        y: pointer.y
      }));
    }
  }

  function stopNodeDrag() {
    if (dragState?.type === "pan") {
      commitTransientViewport();
    } else {
      syncGroupMembership();
      schedulePortPositionRefresh();
    }
    setDragState(null);
  }

  function selectNodeForDrag(nodeId, shouldAdd) {
    let nextSelected;
    if (shouldAdd) {
      nextSelected = selectedNodeSet.has(nodeId) ? selectedNodeIds : [...selectedNodeIds, nodeId];
    } else {
      nextSelected = selectedNodeSet.has(nodeId) ? selectedNodeIds : [nodeId];
    }

    nextSelected = wholeGroupSelection(groupView, nextSelected);
    setSelectedNodeIds(nextSelected);
    setSelectedEdgeId(null);
    return nextSelected;
  }

  function startCanvasPointerDown(event) {
    if (!isCanvasSurface(event.target, event.currentTarget)) return;
    setContextMenu(null);
    setSelectedEdgeId(null);

    if (event.shiftKey) {
      const pointer = screenToScene(event.clientX, event.clientY);
      event.preventDefault();
      focusCanvasSelection(canvasRef.current);
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragState({
        type: "marquee",
        start: pointer,
        current: pointer,
        baseSelection: selectedNodeIds
      });
      return;
    }

    beginCanvasPan(event);
  }

  function beginCanvasPan(event) {
    setSelectedNodeIds(current => current.length ? [] : current);
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    focusCanvasSelection(canvasRef.current);
    canvasRef.current?.setPointerCapture?.(event.pointerId);
    setDragState({
      type: "pan",
      startClient: {
        x: event.clientX,
        y: event.clientY
      },
      viewport: viewportRef.current
    });
  }

  function openNodeActions(event, railItem) {
    if (event.defaultPrevented || event.shiftKey || event.target.closest("textarea, input, select, [contenteditable=true], dialog")) return;
    const handle = event.target.closest(".inline-port");
    if (handle) {
      const { nodeId, portId: port, portRole: side } = handle.dataset;
      if (!nodeId || !port || handle.disabled || groupView.lockedIds.has(nodeId)) return;
      const ref = { nodeId, port, side };
      const compact = groupView.owner.get(nodeId);
      const portGroups = groupPortChoices(compact ? [compact.group] : visibleGraph.groups, ref);
      if (!portGroups.length) return;
      event.preventDefault();
      event.stopPropagation();
      setContextMenu(null);
      setActionMenu({ portGroups, ref, x: event.clientX, y: event.clientY });
      return;
    }
    const card = event.target.closest("[data-node-card-id]");
    const node = visibleNodes.find(n => n.id === card?.dataset.nodeCardId);
    const clicked = event.target.closest("[data-result-url]")?.dataset;
    const thumbnail = thumbnailImageForTarget(event.target);
    const url = railItem?.url || clicked?.resultUrl || thumbnail?.url;
    const source = railItem ? visibleNodes.find(n => nodeMediaResult(n, url)?.generationRecipe) || visibleNodes.find(n => nodeMediaResult(n, url))
      : clicked?.resultSource ? visibleNodes.find(n => n.id === clicked.resultSource) : node;
    if (!node && !railItem) return;
    const item = nodeMediaResult(source, url) || railItem || null;
    if (railItem && !["image", "video"].includes(item.type)) return;
    let image = thumbnail || (item?.type === "image" ? imageDownload(item) : null);
    if (node?.type === "imageEditor" && node.data.imageEditorDocument && event.target.closest(".image-editor-preview")) {
      // The thumbnail is the working stack, which may differ from the published output.
      const document = node.data.imageEditorDocument;
      const published = node.data.imageEditorPublished;
      const context = workflowContextPayload(workflowRequestContext());
      image = {
        fileName: "Image Editor.png",
        render: async () => {
          if (imageEditorOutput(published) && imageEditorSignature(published) === imageEditorSignature(document)) {
            return imageEditorOutput(published).url;
          }
          const saved = await imageLayersApi.save({ ...context, nodeId: node.id, nodeTitle: node.data.title || "Image Editor", document });
          return imageEditorOutput(saved.document)?.url;
        }
      };
    }
    event.preventDefault();
    event.stopPropagation();
    setContextMenu(null);
    setActionMenu({ node: node || source, source, item, image, x: event.clientX, y: event.clientY,
      canvasNode: Boolean(node && !railItem), busy: node && nodeBusyForToggle(node) });
  }

  function nodeBusyForToggle(node) {
    return nodeIsWorking(node) || node.data.outpaintBusy || node.data.status === "exporting" || compilingTransferNodeId === node.id;
  }

  function addActionGraph(graph) {
    pushUndoSnapshot();
    setNodes(current => [...current, ...graph.nodes]);
    setEdges(current => [...current, ...graph.edges]);
    setSelectedEdgeId(null);
    setSelectedNodeIds(graph.nodes.map(node => node.id));
    const canvas = canvasRef.current.getBoundingClientRect();
    const bounds = graphBoundsForNodes(graph.nodes);
    const { x, y, scale } = viewportRef.current;
    if (bounds.left * scale + x < 0 || bounds.right * scale + x > canvas.width ||
        bounds.top * scale + y < 0 || bounds.bottom * scale + y > canvas.height) {
      const zoom = Math.max(0.2, Math.min(scale, (canvas.width - 100) / (bounds.right - bounds.left), (canvas.height - 120) / (bounds.bottom - bounds.top)));
      setViewport({ x: 50 - bounds.left * zoom, y: 80 - bounds.top * zoom, scale: zoom });
    }
  }

  function handleNodeAction(action, groupId) {
    const { node, source, item } = actionMenu;
    setActionMenu(null);
    if (action === "port") return togglePortExposure(groupId, actionMenu.ref);
    if (action === "toggle-enabled") {
      const current = nodesRef.current.find(item => item.id === node.id);
      if (!current || groupView.lockedIds.has(node.id) || nodeBusyForToggle(current)) return;
      pushUndoSnapshot();
      updateNode(node.id, { nodeDisabled: !current.data.nodeDisabled });
      return;
    }
    if (action === "pin" || action === "unpin") {
      if (groupView.lockedIds.has(source.id)) return setSaveStatus("Unlock the group before changing its pinned output");
      pushUndoSnapshot();
      setNodes(current => syncConnectedPreviewNodes(current.map(n => n.id !== source.id ? n :
        { ...n, data: { ...n.data, pinnedOutput: action === "pin" ? item : null } }), source.id, edgesRef.current));
      return;
    }
    if (action === "branch") {
      const rect = placementRect(node);
      const position = nearbyNodePosition({ width: rect.right - rect.left, height: rect.bottom - rect.top },
        { x: rect.right + 80, y: rect.top }, occupiedPlacementRects());
      addActionGraph(alternativeGraph(node, edges, position));
      return;
    }
    if (action === "recipe") {
      if (!outputHistoryLoadedRef.current) loadOutputHistory();
      // A preview, dragged copy or project rail may have only a URL. Search
      // across canvases at click time, not on every render or pointer move.
      const recipeItem = projectRecipeItem(item, nodes, incomingByNode, connectedText,
        (saved, model, incoming, raw) => matchesLegacyChatRecipe(saved, model, incoming, raw, incomingByNode));
      setNodeDialog({ action, item: recipeItem, node: source });
      return;
    }
    const incoming = incomingByNode[node.id] || {};
    const portLabel = (n, port) => portDefinitionForNode(n, port, "input")?.label || portDefinitionForNode(n, port, "output")?.label || port;
    const context = nodeQuestionContext(node, nodes, edges, portLabel, item);
    const prompt = connectedText(incoming.promptIn || incoming.sceneDescriptionIn)
      || node.data.prompt || node.data.sceneDescription || node.data.resultText || node.data.text || "";
    const targets = node.type === "text" ? assistantImageTargets(node.id, nodes, edges) : [];
    const target = node.type === "text" ? assistantTarget(node, targets) : null;
    const selected = target ? assistantLinkedImages(node, targets).selected : null;
    const workspace = assistantWorkspace(node, nodes, edges, incomingByNode, target, selected, enabledImageModels);
    if (node.type !== "text") workspace.switches = { UseReferences: true, ReviewResult: true };
    setNodeDialog({ action, node, context, prompt: String(prompt).slice(0, 16000), workspace,
      item: item && isLocalDraggableMediaUrl(item.url) ? item : null });
  }

  function recreateSetup(recipe) {
    const allowed = recipe.type === "imageModel" ? enabledImageModels : enabledVideoModels;
    if (!allowed.includes(recipe.settings.model)) throw new Error("Enable " + recipe.settings.model + " in Settings first.");
    const anchor = nodeDialog.node;
    const graph = recreateRecipe(recipe, { createData: type => createNodeData(type, nodeTypeLabel(type), 1),
      outputPort: type => getNodeConfig(type).output[0], canvasId: activeCanvasId, position: () => ({ x: 0, y: 0 }) });
    const [model, ...inputs] = graph.nodes;
    for (let i = 0; i < inputs.length; i += 3) {
      const column = inputs.slice(i, i + 3);
      let y = 0;
      for (const input of column) {
        input.x = model.x;
        input.y = y;
        y += estimatedNodeHeight(input.type) + 120;
      }
      model.x += Math.max(...column.map(input => estimatedNodeWidth(input.type))) + 120;
    }
    const bounds = graphBoundsForNodes(graph.nodes);
    const preferred = anchor ? { x: placementRect(anchor).right + 100, y: anchor.y } : { x: graphBoundsForNodes(visibleNodes).right + 100, y: 100 };
    const origin = nearbyNodePosition({ width: bounds.right, height: bounds.bottom }, preferred, occupiedPlacementRects());
    for (const node of graph.nodes) { node.x += origin.x; node.y += origin.y; }
    for (const edge of graph.edges) {
      const error = getConnectionError(edge.from, edge.to, graph.nodes);
      if (error) throw new Error(error);
    }
    addActionGraph(graph);
    setNodeDialog(null);
  }

  function openCanvasContextMenu(event) {
    if (event.target.closest("[data-node-card-id], [data-group-id]")) return;
    event.preventDefault();
    openNodeContextMenuAtPoint(event.clientX, event.clientY);
  }

  function openNodeContextMenuAtPoint(clientX, clientY) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clampedClientX = clamp(clientX, rect.left, rect.right);
    const clampedClientY = clamp(clientY, rect.top, rect.bottom);
    const menuPosition = clampContextMenuPosition(clampedClientX - rect.left, clampedClientY - rect.top, rect);
    setContextMenu({
      x: menuPosition.x,
      y: menuPosition.y,
      scene: screenToScene(clampedClientX, clampedClientY)
    });
  }

  function startConnection(event, nodeId, port, color) {
    event.preventDefault();
    event.stopPropagation();
    setSelectedEdgeId(null);
    const pointer = screenToScene(event.clientX, event.clientY);
    const startPoint = visiblePortPoint(nodeId, port);
    setDraftEdge({
      from: { nodeId, port },
      color,
      start: startPoint,
      x: pointer.x,
      y: pointer.y
    });
  }

  function disconnectInputPort(event, nodeId, port) {
    event.preventDefault();
    event.stopPropagation();
    const card = groupView.owner.get(nodeId);
    if (card) {
      const external = groupView.edges.filter(edge => edge.to.nodeId === nodeId && edge.to.port === port);
      removeEdges(external.map(edge => edge.id));
      setDraftEdge(null);
      return;
    }
    pushUndoSnapshot();
    setEdges((current) => current.filter((edge) => !(edge.to.nodeId === nodeId && edge.to.port === port)));
    const targetNode = nodesRef.current.find((node) => node.id === nodeId);
    if (isAutoAspectNode(targetNode) && port === "imageIn") {
      updateNode(nodeId, resetAutoAspectOutputPatch());
    }
    if (isCoverageNode(targetNode) && port === "imageIn") {
      updateNode(nodeId, resetCoverageOutputPatch());
    }
    setSelectedEdgeId(null);
    setDraftEdge(null);
    setSaveStatus("Disconnected input");
  }

  function selectEdge(event, edgeId) {
    event.preventDefault();
    event.stopPropagation();
    focusCanvasSelection(canvasRef.current);
    setSelectedNodeIds([]);
    selectedEdgeIdRef.current = edgeId;
    setSelectedEdgeId(edgeId);
    setContextMenu(null);
  }

  function handleCanvasWheel(event) {
    if (event.target.closest(".selection-action-bar")) {
      event.stopPropagation();
      if (event.ctrlKey || event.metaKey) event.preventDefault();
      return;
    }
    const storyboardScroller = event.target.closest(".storyboard-scroll-surface");
    if (storyboardScroller && shouldPrioritizeSelectedTextareaWheel(event)) {
      const nestedTextarea = event.target.closest("textarea");
      const storyboardFrame = nestedTextarea?.closest(".storyboard-frame-card");
      const textareaOwnsWheel = nestedTextarea && (
        !storyboardFrame
          ? canScrollableElementConsumeVerticalWheel({
              scrollTop: nestedTextarea.scrollTop,
              scrollHeight: nestedTextarea.scrollHeight,
              clientHeight: nestedTextarea.clientHeight,
              deltaY: event.deltaY
            })
          : shouldStoryboardFrameTextareaConsumeWheel({
              frameSelected: storyboardFrame.classList.contains("selected"),
              scrollTop: nestedTextarea.scrollTop,
              scrollHeight: nestedTextarea.scrollHeight,
              clientHeight: nestedTextarea.clientHeight,
              deltaX: event.deltaX,
              deltaY: event.deltaY,
              ctrlKey: event.ctrlKey,
              metaKey: event.metaKey,
              altKey: event.altKey,
              shiftKey: event.shiftKey
            })
      );
      if (textareaOwnsWheel) {
        event.stopPropagation();
        return;
      }

      if (storyboardScroller.scrollHeight > storyboardScroller.clientHeight + 1) {
        event.preventDefault();
        event.stopPropagation();
        storyboardScroller.scrollTop += event.deltaY;
        return;
      }
    }

    const selectedTextarea = event.target.closest("textarea")?.closest(".node-card.selected");
    if (selectedTextarea && shouldPrioritizeSelectedTextareaWheel(event)) {
      event.stopPropagation();
      return;
    }

    if (!event.ctrlKey && !event.metaKey) {
      const wardrobeScroller = event.target.closest(".character-thumb-strip");
      if (wardrobeScroller) {
        event.preventDefault();
        event.stopPropagation();
        wardrobeScroller.scrollLeft += event.deltaX + event.deltaY;
        return;
      }

      const voiceScroller = event.target.closest(".character-voice-list");
      if (voiceScroller) {
        event.preventDefault();
        event.stopPropagation();
        voiceScroller.scrollTop += event.deltaY || event.deltaX;
        return;
      }

      const characterScroller = event.target.closest(".character-build-scroll");
      if (characterScroller && characterScroller.scrollHeight > characterScroller.clientHeight) {
        event.preventDefault();
        event.stopPropagation();
        characterScroller.scrollTop += event.deltaY || event.deltaX;
        return;
      }

    }

    const interactiveControl = event.target.closest("input, textarea, select, [contenteditable='true']");
    if (interactiveControl && !event.ctrlKey && !event.metaKey && interactiveControl === document.activeElement) {
      if (interactiveControl.tagName !== "TEXTAREA" || textareaCanConsumeWheel(interactiveControl, event.deltaY)) return;
    }
    event.preventDefault();
    event.stopPropagation();

    const canvas = canvasRef.current;
    if (!canvas) return;
    if (event.ctrlKey || event.metaKey || event.altKey) {
      const rect = canvas.getBoundingClientRect();
      const pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      zoomViewportAtPoint(pointer, Math.exp(-event.deltaY * 0.006));
      return;
    }

    const current = viewportRef.current;
    renderTransientViewport(
      {
        ...current,
        x: current.x - event.deltaX,
        y: current.y - event.deltaY
      },
      { commitAfterMs: 120 }
    );
  }

  function zoomViewportAtCanvasCenter(zoomFactor) {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    zoomViewportAtPoint(
      {
        x: rect.width / 2,
        y: rect.height / 2
      },
      zoomFactor
    );
  }

  function zoomViewportAtPoint(pointer, zoomFactor) {
    const current = viewportRef.current;
    const nextScale = Math.min(maxZoom, Math.max(viewportScaleFloor, current.scale * zoomFactor));
    if (nextScale === current.scale) return;
    const scenePoint = {
      x: (pointer.x - current.x) / current.scale,
      y: (pointer.y - current.y) / current.scale
    };
    renderTransientViewport(
      {
        x: pointer.x - scenePoint.x * nextScale,
        y: pointer.y - scenePoint.y * nextScale,
        scale: nextScale
      },
      { commitAfterMs: 120 }
    );
  }

  function resetViewportZoom() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const pointer = {
      x: rect.width / 2,
      y: rect.height / 2
    };

    const current = viewportRef.current;
    const nextScale = 1;
    const scenePoint = {
      x: (pointer.x - current.x) / current.scale,
      y: (pointer.y - current.y) / current.scale
    };
    renderTransientViewport({
      x: pointer.x - scenePoint.x * nextScale,
      y: pointer.y - scenePoint.y * nextScale,
      scale: nextScale
    });
    commitTransientViewport();
  }

  function screenToScene(clientX, clientY) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    const activeViewport = viewportRef.current;
    return {
      x: (clientX - rect.left - activeViewport.x) / activeViewport.scale,
      y: (clientY - rect.top - activeViewport.y) / activeViewport.scale
    };
  }

  function getNodeBounds(nodeId) {
    const canvas = canvasRef.current;
    const card = groupView.owner.get(nodeId);
    const element = card
      ? canvas?.querySelector(`[data-group-card-id="${CSS.escape(card.group.id)}"]`)
      : canvas?.querySelector(`[data-node-card-id="${CSS.escape(nodeId)}"]`);
    if (!canvas || !element || element.hidden) return { left: 0, top: 0, right: 0, bottom: 0 };

    const canvasRect = canvas.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const activeViewport = viewportRef.current;
    return {
      left: (rect.left - canvasRect.left - activeViewport.x) / activeViewport.scale,
      top: (rect.top - canvasRect.top - activeViewport.y) / activeViewport.scale,
      right: (rect.right - canvasRect.left - activeViewport.x) / activeViewport.scale,
      bottom: (rect.bottom - canvasRect.top - activeViewport.y) / activeViewport.scale
    };
  }

  function placementRect(node) {
    const measured = getNodeBounds(node.id);
    const fallback = estimatedNodeRect(node);
    const width = measured.right - measured.left || node.presetSize?.width || fallback.right - fallback.left;
    const height = measured.bottom - measured.top || node.presetSize?.height || fallback.bottom - fallback.top;
    return { left: node.x, top: node.y, right: node.x + width, bottom: node.y + height };
  }

  function groupPlacementRect(group) {
    const card = groupView.cards.get(group.id);
    if (card) {
      const rect = getNodeBounds(card.members[0].id);
      if (rect.right > rect.left) {
        return { left: group.x, top: group.y, right: group.x + (rect.right - rect.left), bottom: group.y + (rect.bottom - rect.top) };
      }
    }
    const bounds = groupToRect(group);
    // A resized backdrop can be narrower than its controls.
    const header = canvasRef.current?.querySelector(`[data-group-id="${CSS.escape(group.id)}"] .group-header`);
    if (header) {
      bounds.right = Math.max(bounds.right, group.x + header.offsetLeft + header.offsetWidth);
      bounds.bottom = Math.max(bounds.bottom, group.y + header.offsetTop + header.offsetHeight);
    }
    return bounds;
  }

  function occupiedPlacementRects(excluded = new Set(), owner = activeCanvasRef.current) {
    const view = owner === activeCanvasId ? groupView : null;
    return [
      ...nodesRef.current.filter(node => node.canvasId === owner && !excluded.has(node.id) && !view?.owner.has(node.id)).map(placementRect),
      ...groups.filter(group => group.canvasId === owner && !view?.hiddenGroups.has(group.id) && !group.nodeIds?.some(id => excluded.has(id)))
        .map(view ? groupPlacementRect : groupToRect)
    ];
  }

  async function settleNewNodePlacement(id, snap = false) {
    // Two frames allow expanded bodies and ports to mount; the timer also works in a background tab.
    await new Promise((resolve) => {
      let frame;
      const timer = setTimeout(() => { cancelAnimationFrame(frame); resolve(); }, 200);
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { clearTimeout(timer); resolve(); }); });
    });
    const current = nodesRef.current.find((node) => node.id === id);
    if (!current) throw new Error("The new node was removed before placement finished.");
    const rect = placementRect(current);
    const occupied = occupiedPlacementRects(new Set([id]), current.canvasId);
    const rendered = getNodeBounds(id);
    const preferred = snap && rendered.right <= rendered.left ? { x: Math.max(current.x, ...occupied.map(item => item.right + 80)), y: current.y } : current;
    const position = (snap ? nonOverlappingGridPosition : nearbyNodePosition)({ width: rect.right - rect.left, height: rect.bottom - rect.top }, preferred, occupied);
    const next = { ...current, ...position };
    nodesRef.current = nodesRef.current.map((node) => node.id === id ? next : node);
    setNodes(nodesRef.current);
    return next;
  }

  function replacesInput(to) {
    const target = nodesRef.current.find(node => node.id === to.nodeId);
    return target?.type === "batch" || isComposerCharacterInputPort(to.port, target)
      || ((isAutoAspectNode(target) || isCoverageNode(target) || isReframeNode(target)) && to.port === "imageIn")
      || (target?.type === "audioModel" && to.port === "audioIn")
      || (target?.type === "storyboard" && to.port === "sceneDescriptionIn");
  }

  function canvasConnectionError(from, to) {
    return groupConnectionError(groupView, edges, from, to, replacesInput) || getConnectionError(from, to);
  }

  function getSelectedGroupsForNodeIds(nodeIds) {
    if (!groups.length || !nodeIds.length) return [];
    const selected = new Set(nodeIds);
    return groups.filter((group) => {
      const groupNodeIds = group.nodeIds;
      return groupNodeIds.length > 0 && groupNodeIds.every((nodeId) => selected.has(nodeId));
    });
  }

  function finishConnection(event) {
    if (dragState?.type === "marquee") {
      stopNodeDrag();
      return;
    }

    if (!draftEdge) {
      stopNodeDrag();
      return;
    }

    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-port-role='input']");
    if (target && !target.disabled) {
      const to = {
        nodeId: target.dataset.nodeId,
        port: target.dataset.portId
      };

      if (to.nodeId !== draftEdge.from.nodeId) {
        const connectionError = canvasConnectionError(draftEdge.from, to);
        if (connectionError) {
          setSaveStatus(connectionError);
          setDraftEdge(null);
          stopNodeDrag();
          return;
        }

        pushUndoSnapshot();
        const targetNodeForConnection = nodesRef.current.find((node) => node.id === to.nodeId);
        const shouldResetAutoAspectOutput = isAutoAspectNode(targetNodeForConnection) && to.port === "imageIn";
        const shouldResetCoverageOutput = isCoverageNode(targetNodeForConnection) && to.port === "imageIn";
        const singleInput = replacesInput(to);
        setEdges((current) => {
          const nextEdges = current.filter((edge) => {
            if (singleInput && edge.to.nodeId === to.nodeId && edge.to.port === to.port) return false;
            return !(edge.from.nodeId === draftEdge.from.nodeId && edge.from.port === draftEdge.from.port && edge.to.nodeId === to.nodeId && edge.to.port === to.port);
          });

          return [
            ...nextEdges,
            {
              id: `edge-${Date.now()}`,
              from: draftEdge.from,
              to,
              color: draftEdge.color
            }
          ];
        });
        if (shouldResetAutoAspectOutput) updateNode(to.nodeId, resetAutoAspectOutputPatch());
        if (shouldResetCoverageOutput) updateNode(to.nodeId, resetCoverageOutputPatch());
      }
    }

    setDraftEdge(null);
    stopNodeDrag();
  }

  function canCreateEdge(from, to) {
    return !getConnectionError(from, to);
  }

  function getConnectionError(from, to, graphNodes = nodes) {
    const source = graphNodes.find((node) => node.id === from.nodeId);
    const target = graphNodes.find((node) => node.id === to.nodeId);

    if (!source || !target) return "Choose a valid connection";
    if (source.canvasId && target.canvasId && source.canvasId !== target.canvasId) return "Use project assets to share media between canvases";
    if (!outputPortIdsForNode(source).includes(from.port)) return "Choose a valid output";
    if (!inputPortIdsForNode(target).includes(to.port)) return "Choose a valid input";
    if (source.type === "skillDirector" && (!source.data?.skillDirectorBuilt || !source.data?.resultText)) return "Build Final Prompt before connecting Director output";
    if (target.type === "skillDirector" && to.port === "musicIn" && !filmDirectorSupportsMusic(target.data?.skillApproach)) {
      return "Music is available for Music Video and Montage only";
    }
    if (
      target.type === "skillDirector"
      && filmDirectorSetupInputIsLocked(target.data?.skillDirectorLocks, to.port)
    ) {
      return "Unlock Scene Setup before changing Director references";
    }
    if (isVideoModelUnsupportedInput(target, to.port)) return videoModelUnsupportedInputMessage(target.data?.model, to.port);
    const compatibilityError = getPortCompatibilityError(source, from.port, target, to.port);
    if (compatibilityError) return compatibilityError;
    if (target.type === "batch") return "";
    if (source.type === "batch" && target.type !== "audioModel") return "";
    if (source.type === "imageEditor" && !imageEditorOutput(source.data.imageEditorPublished)) return "Update Output in Image Editor before connecting it";
    if (target.type === "output") return "";
    if (target.type === "imageEditor") {
      if (source.type === "character" && (!source.data.locked || !source.data.activated)) return "Lock the Character before connecting it to Image Editor";
      if (source.type === "transfer" && (!source.data.activated || !source.data.resultUrl)) return "Lock the Mood Board before connecting it to Image Editor";
      return "";
    }
    if (isReframeNode(target)) return "";
    if (target.type === "vector") {
      if (["imageIn", "transferIn"].includes(to.port) && isOpenAiVectorModel(target.data.vectorModel)) return openAiVectorReferenceNotice;
      if (to.port === "transferIn" && target.data.vectorMode === "vectorize") return "Mood Board is available in Text to vector mode only";
      if (source.type === "character" && (!source.data.locked || !source.data.activated)) return "Lock the Character before connecting it to Vector Model";
      if (source.type === "transfer" && (!source.data.activated || !source.data.resultUrl)) return "Lock the Mood Board before connecting it to Vector Model";
      return "";
    }
    if (target.type === "explore") {
      if (source.type === "character" && (!source.data.locked || !source.data.activated)) return "Lock the Character before connecting it to Explore";
      if (source.type === "transfer" && (!source.data.activated || !source.data.resultUrl)) return "Lock the Mood Board before connecting it to Explore";
      if (source.type === "style" && !styleOutputEnabled(source.data)) return "Choose a Style or Grade before connecting";
      if (source.type === "camera" && !hasCameraPreset(source)) return "Choose a Camera preset before connecting";
      return "";
    }
    if ((["explore", "vector"].includes(source.type) || isReframeNode(source)) && target.type !== "audioModel") return "";
    if (source.type === "editor") {
      if (target.type === "preview") return "";
      if (!connectedOutputItem(source, { from, to })?.url) return "Export the current Editor sequence before connecting it to a video input";
    }
    if (target.type === "editor") return "";
    if (target.type === "myNewt") return "";
    if (target.type === "audioModel") return audioInputEnabled(target.data.audioMode, to.port) ? "" : "Select Speech to Speech for an audio input, or a text-driven mode for a prompt input";
    if (source.type === "imageEditor") return "";

    if (source.type === "storyboard") {
      if (!storyboardOutputItem(source, { from })?.url) return from.port === storyboardBoardOutputPortId ? "Storyboard output is being prepared; generate at least one frame first" : "Generate this Storyboard frame before connecting it";
      if (target.type === "preview" && to.port === "sourceIn") return "";
      if (target.type === "storyboard" && ["sceneReferenceIn", "propsIn"].includes(to.port)) return "";
      if (target.type === "autoAspect" && to.port === "imageIn") return "";
      if (target.type === "composer" && to.port === "imageIn") return "";
      if (isModel3DNode(target) && isModel3DImageInputPort(to.port)) return "";
      if (target.type === "imageModel" && ["imagePromptIn", "transferIn"].includes(to.port)) return "";
      if (target.type === "videoModel" && ["startFrameIn", "endFrameIn", "referenceImageIn"].includes(to.port)) return "";
      if (target.type === "utility" && ["imageIn", "referenceImageIn"].includes(to.port)) return "";
      if (target.type === "skillDirector" && ["imageIn", "locationIn"].includes(to.port)) return "";
      return "Storyboard frames connect to image inputs or previews";
    }

    if (source.type === "autoAspect") {
      const outputItem = autoAspectOutputItem(source, { from });
      if (!outputItem?.url) return "Generate this Auto Aspect output before connecting it";
      if (target.type === "preview" && to.port === "sourceIn") return "";
      if (target.type === "storyboard" && ["sceneReferenceIn", "propsIn"].includes(to.port)) return "";
      if (target.type === "autoAspect" && to.port === "imageIn") return "";
      if (target.type === "composer" && to.port === "imageIn") return "";
      if (isModel3DNode(target) && isModel3DImageInputPort(to.port)) return "";
      if (target.type === "imageModel" && ["imagePromptIn", "transferIn"].includes(to.port)) return "";
      if (target.type === "videoModel" && ["startFrameIn", "endFrameIn", "referenceImageIn"].includes(to.port)) return "";
      if (target.type === "utility" && ["imageIn", "referenceImageIn"].includes(to.port)) return "";
      if (target.type === "text" && to.port === "imageIn") return "";
      if (target.type === "skillDirector" && ["imageIn", "locationIn"].includes(to.port)) return "";
      return "Auto Aspect outputs connect to image inputs or previews";
    }

    if (isCoverageNode(source)) {
      if (!normalizedResultItems(source.data?.resultItems, source.data?.resultUrl, "image").length) {
        return "Generate Coverage before connecting it";
      }
      if (target.type === "preview" && to.port === "sourceIn") return "";
      if (target.type === "storyboard" && ["sceneReferenceIn", "propsIn"].includes(to.port)) return "";
      if (["autoAspect", "coverage"].includes(target.type) && to.port === "imageIn") return "";
      if (target.type === "composer" && to.port === "imageIn") return "";
      if (isModel3DNode(target) && isModel3DImageInputPort(to.port)) return "";
      if (target.type === "imageModel" && ["imagePromptIn", "transferIn"].includes(to.port)) return "";
      if (target.type === "videoModel" && ["startFrameIn", "endFrameIn", "referenceImageIn"].includes(to.port)) return "";
      if (target.type === "utility" && ["imageIn", "referenceImageIn"].includes(to.port)) return "";
      if (target.type === "text" && to.port === "imageIn") return "";
      if (target.type === "skillDirector" && ["imageIn", "locationIn"].includes(to.port)) return "";
      return "Coverage output connects to image inputs or previews";
    }

    if (source.type === "camera") {
      if (!hasCameraPreset(source)) return "Choose a Camera preset before connecting";
      if (target.type === "imageModel" && to.port === "cameraIn") return "";
      return "Camera connects to the Image Model camera input";
    }

    if (source?.type === "style") {
      if (!styleOutputEnabled(source.data)) return "Choose a Style or Grade before connecting";
      if (
        isPaletteGrade(normalizeStyleGradePresetName(source.data.gradePreset || "None"))
        && !gradePromptPiece(source.data)
        && (!source.data.stylePreset || source.data.stylePreset === "None")
        && !libraryLookPrompt(source.data)
      ) return "Add custom grade colors before connecting";
      if (target.type === "imageModel" && to.port === "styleIn") return "";
      if (target.type === "storyboard" && to.port === "styleIn") {
        if (target.data.useStoryboardStyle !== false) return "Disable Storyboard Style before connecting a custom Style";
        return "";
      }
      return "Style presets connect to Style inputs";
    }

    if (source.type === "transfer") {
      if (!source.data.activated || !source.data.resultUrl) return `Lock Mood Board to enable ${moodBoardOutputFileName} output`;
      if (
        (target.type === "imageModel" && to.port === "transferIn") ||
        (target.type === "storyboard" && to.port === "transferIn" && target.data.useStoryboardStyle === false) ||
        (target.type === "composer" && to.port === "imageIn") ||
        (isModel3DNode(target) && isModel3DImageInputPort(to.port)) ||
        (target.type === "utility" && ["imageIn", "referenceImageIn"].includes(to.port)) ||
        (target.type === "preview" && to.port === "sourceIn") ||
        (target.type === "skillDirector" && to.port === "styleIn")
      )
        return "";
      if (target.type === "storyboard" && to.port === "transferIn") return "Disable Storyboard Style before connecting a custom Mood Board";
      return "Mood Board connects to the Image Model mood board input or previews";
    }

    if (source.type === "character") {
      if (!source.data.locked || !source.data.activated) return "Lock Character to enable output";
      if (!characterOutputReference(source.data)) return "Generate or upload a non-base character sheet to enable output";
      if (target.type === "storyboard" && to.port === "characterIn") {
        return "";
      }
      if (target.type === "imageModel" && to.port === "characterIn") return "";
      if (target.type === "videoModel" && to.port === "characterIn") return "";
      if (target.type === "composer" && isComposerCharacterInputPort(to.port, target)) return "";
      if (target.type === "skillDirector" && to.port === "characterIn") return "";
      if (target.type === "preview" && to.port === "sourceIn") return "";
      return "Character connects to Character inputs or previews";
    }

    if ((["imageModel", "videoModel", "skillDirector"].includes(target.type) || target.type === "storyboard") && to.port === "characterIn") {
      return "Character inputs accept locked Character nodes";
    }

    if (source.type === "utility") {
      if (utilityOutputType(source) === "video") {
        if (target.type === "text" && to.port === "videoIn") return "";
        if (target.type === "preview" && to.port === "sourceIn") return "";
        if (target.type === "videoModel" && to.port === "referenceVideoIn") return "";
        if (target.type === "skillDirector" && to.port === "referenceVideoIn") return "";
        if (target.type === "utility" && ["referenceVideoIn", "maskVideoIn"].includes(to.port)) return "";
        return "Utility video output connects to video inputs";
      }

      if (target.type === "preview" && to.port === "sourceIn") return "";
      if (target.type === "storyboard" && ["sceneReferenceIn", "propsIn"].includes(to.port)) return "";
      if (target.type === "autoAspect" && to.port === "imageIn") return "";
      if (target.type === "composer" && to.port === "imageIn") return "";
      if (isModel3DNode(target) && isModel3DImageInputPort(to.port)) return "";
      if (target.type === "imageModel" && ["imagePromptIn", "transferIn"].includes(to.port)) return "";
      if (target.type === "videoModel" && ["startFrameIn", "endFrameIn", "referenceImageIn"].includes(to.port)) return "";
      if (target.type === "text" && to.port === "imageIn") return "";
      if (target.type === "skillDirector" && ["imageIn", "locationIn"].includes(to.port)) return "";
      if (target.type === "utility" && ["imageIn", "referenceImageIn"].includes(to.port)) return "";
      return "Utility image output connects to image inputs";
    }

    if (target?.type === "utility") {
      if (to.port === "promptIn") {
        if (["plainText", "text", "skillDirector", "imageModel", "videoModel"].includes(source.type)) return "";
        return "Prompt input accepts text outputs";
      }

      if (["imageIn", "referenceImageIn"].includes(to.port)) {
        if (["image", "imageModel", "transfer"].includes(source.type)) return "";
        return "Image input accepts image outputs";
      }

      if (["referenceVideoIn", "maskVideoIn"].includes(to.port)) {
        if (["video", "videoModel", "editor"].includes(source.type)) return "";
        return "Video input accepts video outputs";
      }
    }

    if (target?.type === "composer") {
      if (isComposerCharacterInputPort(to.port, target)) {
        if (source.type === "character" && from.port === "characterOut") return "";
        return "Composer character inputs accept locked Character nodes";
      }

      if (to.port === "imageIn") {
        if (source.type === "composer") return from.port === "imageOut" ? "" : "Composer image input accepts image outputs";
        if (["image", "imageModel", "transfer"].includes(source.type)) return "";
        return "Composer image input accepts image outputs";
      }
    }

    if (target?.type === "autoAspect") {
      if (to.port === "imageIn") {
        if (source.type === "composer") return from.port === "imageOut" ? "" : "Auto Aspect accepts image outputs";
        if (source.type === "utility") return utilityOutputType(source) === "image" ? "" : "Auto Aspect accepts image outputs";
        if (source.type === "storyboard") return storyboardOutputItem(source, { from })?.url ? "" : "Generate this Storyboard output before connecting it";
        if (source.type === "autoAspect") return autoAspectOutputItem(source, { from })?.url ? "" : "Generate this Auto Aspect output before connecting it";
        if (["image", "imageModel"].includes(source.type)) return "";
        return "Auto Aspect accepts image outputs";
      }
    }

    if (isCoverageNode(target) && to.port === "imageIn") {
      if (source.type === "composer") return from.port === "imageOut" ? "" : "Coverage accepts image outputs";
      if (source.type === "utility") return utilityOutputType(source) === "image" ? "" : "Coverage accepts image outputs";
      if (source.type === "storyboard") return storyboardOutputItem(source, { from })?.url ? "" : "Generate this Storyboard output before connecting it";
      if (source.type === "autoAspect") return autoAspectOutputItem(source, { from })?.url ? "" : "Generate this Auto Aspect output before connecting it";
      if (isCoverageNode(source)) return normalizedResultItems(source.data?.resultItems, source.data?.resultUrl, "image").length ? "" : "Generate Coverage before connecting it";
      if (["image", "imageModel", "frameIt"].includes(source.type)) return "";
      return "Coverage accepts image outputs";
    }

    if (source?.type === "composer") {
      if (from.port === "imageOut") {
        if (target.type === "preview" && to.port === "sourceIn") return "";
        if (target.type === "storyboard" && ["sceneReferenceIn", "propsIn"].includes(to.port)) return "";
        if (target.type === "autoAspect" && to.port === "imageIn") return "";
        if (target.type === "composer" && to.port === "imageIn") return "";
        if (isModel3DNode(target) && isModel3DImageInputPort(to.port)) return "";
        if (target.type === "imageModel" && ["imagePromptIn", "transferIn"].includes(to.port)) return "";
        if (target.type === "videoModel" && ["startFrameIn", "endFrameIn", "referenceImageIn"].includes(to.port)) return "";
        if (target.type === "text" && to.port === "imageIn") return "";
        if (target.type === "skillDirector" && ["imageIn", "locationIn"].includes(to.port)) return "";
        if (target.type === "utility" && ["imageIn", "referenceImageIn"].includes(to.port)) return "";
        return "Composer frame output connects to image inputs";
      }
    }

    if (isModel3DNode(target) && isModel3DImageInputPort(to.port)) {
      if (source.type === "composer") return from.port === "imageOut" ? "" : "3D image input accepts Composer frame output";
      if (source.type === "utility") return utilityOutputType(source) === "image" ? "" : "3D image input accepts image outputs";
      if (["image", "imageModel", "transfer"].includes(source.type)) return "";
      return "3D image input accepts image outputs";
    }

    if (target?.type === "storyboard" && ["sceneReferenceIn", "propsIn"].includes(to.port)) {
      const inputLabel = to.port === "propsIn" ? "Storyboard props" : "Storyboard location";
      if (source.type === "composer") return from.port === "imageOut" ? "" : `${inputLabel} accepts image outputs`;
      if (source.type === "utility") return utilityOutputType(source) === "image" ? "" : `${inputLabel} accepts image outputs`;
      if (source.type === "storyboard") return storyboardOutputItem(source, { from })?.url ? "" : "Generate this Storyboard output before connecting it";
      if (source.type === "autoAspect") return autoAspectOutputItem(source, { from })?.url ? "" : "Generate this Auto Aspect output before connecting it";
      if (["image", "imageModel"].includes(source.type)) return "";
      return `${inputLabel} accepts image outputs`;
    }

    if (target?.type === "text") {
      if (to.port === "textIn") return ["plainText", "text"].includes(source.type) && from.port === "promptOut" ? "" : "Text context accepts Text or Chat Model outputs";
      if (to.port === "videoIn") {
        if (["video", "videoModel", "editor"].includes(source.type)) return "";
        return "Video input accepts video outputs";
      }
      if (to.port === "imageIn") {
        if (["image", "imageModel", "transfer"].includes(source.type)) return "";
        return "Image input accepts image outputs";
      }

      return "Chat Model accepts text, image and video context";
    }

    if (target?.type === "preview") {
      if (["image", "video", "audio", "audioModel", "imageModel", "videoModel", "utility", "transfer", "composer", "frameIt", "coverage", "model3d", "editor"].includes(source?.type)) return "";
      return "Preview accepts image, video, audio, and 3D sources";
    }

    return "";
  }

  function getPortPoint(nodeId, port) {
    const node = nodesById.get(nodeId);
    // Saved audio-only wires keep their routing but share the single Character handle.
    const anchorPort = node?.type === "character" && port === "voiceOut" ? "characterOut" : port;
    const localPoint = portPositions[`${nodeId}:${anchorPort}`];
    return localPoint && node ? scenePortPoint(node, localPoint) : estimatePortPoint(nodeId, anchorPort);
  }

  function groupPortDefinition(node, id, side) {
    const port = portDefinitionForNode(node, id, side);
    if (!port || port.disabled) return port;
    if (node.type === "utility") {
      if (!visiblePortIdsForNode(node).includes(id)) return null;
      if (id === "utilityOut") return { ...port, color: portColors[utilityOutputType(node)] };
    }
    if (side === "input" && isVideoModelUnsupportedInput(node, id)) return null;
    let disabledReason;
    if (node.type === "skillDirector") {
      if (side === "output") {
        if (directorPromptIssue(node, incomingByNode)) {
          disabledReason = "Build this scene before connecting Director output";
        }
      } else if (nodeIsWorking(node)) disabledReason = "Wait for the Director task to finish";
      else if (filmDirectorSetupInputIsLocked(node.data.skillDirectorLocks, id)) disabledReason = "Unlock Scene Setup before changing this input";
      else if (id === "musicIn" && !filmDirectorSupportsMusic(node.data.skillApproach)) disabledReason = "Music is available for Music Video and Montage only";
    }
    if (node.type === "storyboard" && side === "input") {
      if (nodeIsWorking(node) || node.data.status === "exporting") disabledReason = "Storyboard is busy";
      else if (node.data.useStoryboardStyle !== false && ["styleIn", "transferIn"].includes(id)) disabledReason = "Disable Storyboard Style to connect custom nodes";
    }
    return disabledReason ? { ...port, disabled: true, disabledReason } : port;
  }

  function visiblePortPoint(nodeId, portId) {
    const card = groupView.owner.get(nodeId);
    if (!card) return getPortPoint(nodeId, portId);
    const local = portPositions[nodeId + ":" + portId];
    return scenePortPoint(card.group, local || { x: 0, y: 24 });
  }

  function estimatePortPoint(nodeId, portId) {
    const node = nodesById.get(nodeId);
    if (!node) return { x: 0, y: 0 };

    const bounds = getNodeBounds(nodeId);
    const hasMeasuredBounds = bounds.right > bounds.left && bounds.bottom > bounds.top;
    const left = hasMeasuredBounds ? bounds.left : node.x;
    const right = hasMeasuredBounds ? bounds.right : node.x + estimatedNodeWidth(isReframeNode(node) ? "cameraCoverage" : node.type);
    const top = hasMeasuredBounds ? bounds.top : node.y;
    const bottom = hasMeasuredBounds ? bounds.bottom : node.y + 260;
    const ports = visiblePortIdsForNode(node);
    const portIndex = Math.max(0, ports.findIndex((id) => id === portId));
    const portCount = Math.max(ports.length, 1);
    const isOutput = outputPortIdsForNode(node).includes(portId);
    const sideX = isOutput ? right : left;
    const y = top + ((portIndex + 1) / (portCount + 1)) * (bottom - top);

    return {
      x: sideX,
      y
    };
  }

  function switchCanvas(idOrCanvas, { focusCanvas = true } = {}) {
    const next = typeof idOrCanvas === "string" ? canvases.find(item => item.id === idOrCanvas) : idOrCanvas;
    if (!next || next.id === activeCanvasRef.current) return;
    if (document.querySelector("dialog[open]")) { setSaveStatus("Close the open editor before switching canvases."); return; }
    canvasHistoryRef.current.set(activeCanvasRef.current, { undo: undoStackRef.current, redo: redoStackRef.current });
    const history = canvasHistoryRef.current.get(next.id);
    undoStackRef.current = history?.undo || []; redoStackRef.current = history?.redo || [];
    const previousId = activeCanvasRef.current, previousViewport = { ...viewportRef.current };
    setCanvases(current => snapshotCanvases(current, previousId, previousViewport));
    endViewportNavigation();
    viewportRef.current = { ...next.viewport };
    activeCanvasRef.current = next.id;
    setActiveCanvasId(next.id); setViewport(next.viewport);
    setSelectedNodeIds([]); setSelectedEdgeId(null); selectedEdgeIdRef.current = null;
    setSelectionBounds(null); setDragState(null); setDraftEdge(null); setContextMenu(null); setPreviewLightboxItem(null);
    pauseEditorPlayback();
    canvasRef.current?.querySelectorAll("video, audio").forEach(media => media.pause());
    requestAnimationFrame(() => { schedulePortPositionRefresh(); if (focusCanvas) focusCanvasSelection(canvasRef.current); });
  }

  function addCanvas() {
    if (document.querySelector("dialog[open]")) return;
    const canvas = { id: createNodeId("canvas"), name: `Canvas ${canvases.length + 1}`, viewport: { ...defaultCanvasViewport } };
    setCanvases(current => [...current, canvas]); switchCanvas(canvas);
  }

  function duplicateCanvas(id) {
    if (document.querySelector("dialog[open]")) return;
    if (nodesRef.current.some(node => node.canvasId === id && nodeIsWorking(node))) return;
    const original = canvasesForSave.find(canvas => canvas.id === id);
    const canvas = { ...original, id: createNodeId("canvas"), name: canvasName(`${original.name} Copy`) };
    const copied = copyCanvasGraph({ nodes, edges, groups }, id, canvas.id);
    setNodes(current => [...current, ...copied.nodes]); setEdges(current => [...current, ...copied.edges]); setGroups(current => [...current, ...copied.groups]);
    setCanvases(current => [...current, canvas]); switchCanvas(canvas);
  }

  async function deleteCanvas(id) {
    if (document.querySelector("dialog[open]")) return;
    if (canvases.length < 2 || nodesRef.current.some(node => node.canvasId === id && nodeIsWorking(node))) return;
    const canvas = canvases.find(item => item.id === id);
    if (!canvas || !await ask({ kind: "delete", title: "Delete canvas?", action: "Delete Canvas",
      message: `Delete "${canvas.name}" and all its nodes? Generated files will stay on disk. This cannot be undone.` })) return;
    if (nodesRef.current.some(node => node.canvasId === id && nodeIsWorking(node))) return;
    if (id === activeCanvasId) switchCanvas(canvases.find(item => item.id !== id));
    const ids = new Set(nodesRef.current.filter(node => node.canvasId === id).map(node => node.id));
    setNodes(current => current.filter(node => !ids.has(node.id)));
    setEdges(current => current.filter(edge => !ids.has(edge.from.nodeId) && !ids.has(edge.to.nodeId)));
    setGroups(current => current.filter(group => group.canvasId !== id));
    setCanvases(current => current.filter(item => item.id !== id)); canvasHistoryRef.current.delete(id);
  }

  function reorderCanvas(id, index) {
    setCanvases(current => { const next = current.filter(item => item.id !== id), item = current.find(item => item.id === id);
      if (!item) return current; next.splice(Math.max(0, Math.min(next.length, index)), 0, item); return next; });
  }

  async function transferSelection(targetId, copy) {
    if (document.querySelector("dialog[open]")) return;
    try {
      const ids = new Set(selectedNodeIds);
      if (groups.some(g => (g.collapsed || g.locked) && g.nodeIds.some(id => ids.has(id)) && !g.nodeIds.every(id => ids.has(id)))) {
        throw new Error("Unlock and expand the group before transferring individual nodes.");
      }
      const crossing = edges.some(edge => ids.has(edge.from.nodeId) !== ids.has(edge.to.nodeId));
      if (!copy && crossing) {
        if (!await ask({ kind: "remove", title: "Move selected nodes?", action: "Move Nodes",
          message: "Connections to nodes left on this canvas will be disconnected." })) return;
        if (nodesRef.current !== nodes || edgesRef.current !== edges) {
          setSaveStatus("The canvas changed. Check the selection and try again.");
          return;
        }
      }
      const next = transferCanvasNodes({ nodes, edges, groups }, selectedNodeIds, targetId, copy);
      const movedIds = new Set(next.selectedNodeIds), moved = next.nodes.filter(node => movedIds.has(node.id));
      const rects = moved.map(placementRect);
      const left = Math.min(...rects.map(rect => rect.left)), top = Math.min(...rects.map(rect => rect.top));
      const width = Math.max(...rects.map(rect => rect.right)) - left, height = Math.max(...rects.map(rect => rect.bottom)) - top;
      const position = nonOverlappingGridPosition({ width, height }, { x: 64, y: 64 }, occupiedPlacementRects(new Set(), targetId));
      next.nodes = next.nodes.map(node => movedIds.has(node.id) ? { ...node, x: node.x + position.x - left, y: node.y + position.y - top } : node);
      next.groups = next.groups.map(group => group.canvasId === targetId && group.nodeIds.length && group.nodeIds.every(id => movedIds.has(id)) ? { ...group, x: group.x + position.x - left, y: group.y + position.y - top } : group);
      setNodes(next.nodes); setEdges(next.edges); setGroups(next.groups);
      clearUndoStack(); switchCanvas(targetId); setSelectedNodeIds(next.selectedNodeIds);
      const canvas = canvasRef.current?.getBoundingClientRect();
      if (canvas) {
        const scale = Math.min(1, Math.max(viewportScaleFloor, Math.min((canvas.width - 120) / width, (canvas.height - 160) / height)));
        setViewport({ x: 60 - position.x * scale, y: 80 - position.y * scale, scale });
      }
      setSaveStatus(`${copy ? "Copied" : "Moved"} ${next.selectedNodeIds.length} nodes`);
    } catch (error) { setSaveStatus(error.message); }
  }

  function importProjectCanvases(project) {
    if (!Array.isArray(project?.graph?.nodes) || !Array.isArray(project?.graph?.edges)) throw new Error("That file is not a NewtNode project. Your canvases are unchanged.");
    const imported = normalizeProjectCanvases({ ...project.graph, ...normalizeEditorGraph(project.graph?.nodes || [], project.graph?.edges || [], project.graph?.groups || []) });
    const newCanvases = [], importedNodes = [], importedEdges = [], importedGroups = [];
    for (const source of imported.canvases) {
      const canvas = { id: createNodeId("canvas"), name: canvasName(imported.canvases.length === 1 ? project.name || source.name : `${project.name || "Imported"} / ${source.name}`), viewport: source.viewport };
      const copied = copyCanvasGraph(imported, source.id, canvas.id, { includeNewt: ![...nodesRef.current, ...importedNodes].some(node => node.type === "myNewt") });
      newCanvases.push(canvas); importedNodes.push(...copied.nodes); importedEdges.push(...copied.edges); importedGroups.push(...copied.groups);
    }
    setNodes(current => [...current, ...importedNodes]); setEdges(current => [...current, ...importedEdges]); setGroups(current => [...current, ...importedGroups]);
    setCanvases(current => [...current, ...newCanvases]); switchCanvas(newCanvases[0]);
    setSaveStatus(`Imported ${newCanvases.length} canvas${newCanvases.length === 1 ? "" : "es"}`);
  }

  // View-only undo must not roll back results that completed while the group was closed.
  function groupSnapshot(withPositions = false) {
    const positions = withPositions ? new Map(visibleGraph.nodes.map(({ id, x, y }) => [id, { x, y }])) : undefined;
    return { groupOnly: true, groups: visibleGraph.groups.map(cloneGroup), positions, selectedNodeIds: [...selectedNodeIds], selectedEdgeId };
  }

  function pushGroupUndo(withPositions = false) {
    undoStackRef.current = [...undoStackRef.current.slice(-39), groupSnapshot(withPositions)];
    redoStackRef.current = [];
  }

  function restoreGroupSnapshot(snapshot, opposite) {
    opposite.current = [...opposite.current.slice(-39), groupSnapshot(Boolean(snapshot.positions))];
    if (snapshot.positions) setNodes(current => applyCanvasPositions(current, snapshot.positions));
    setGroups(current => [...current.filter(group => group.canvasId !== activeCanvasId), ...snapshot.groups]);
    setSelectedNodeIds(snapshot.selectedNodeIds);
    setSelectedEdgeId(snapshot.selectedEdgeId);
  }

  function pushUndoSnapshot(owner = activeCanvasRef.current, snapshotNodes = nodesRef.current) {
    if (owner !== activeCanvasRef.current) {
      const history = canvasHistoryRef.current.get(owner) || { undo: [], redo: [] };
      canvasHistoryRef.current.set(owner, { undo: [...history.undo.slice(-39), cloneGraphState({ ...canvasGraph({ nodes: snapshotNodes, edges: edgesRef.current, groups }, owner), viewport: canvases.find(item => item.id === owner)?.viewport || defaultCanvasViewport, selectedNodeIds: [], selectedEdgeId: null })], redo: [] });
      return;
    }
    undoStackRef.current = [
      ...undoStackRef.current.slice(-39),
      cloneGraphState({ ...canvasGraph({ nodes: snapshotNodes, edges: edgesRef.current, groups }, activeCanvasRef.current), viewport, selectedNodeIds, selectedEdgeId })
    ];
    redoStackRef.current = [];
  }

  function clearUndoStack() {
    undoStackRef.current = [];
    redoStackRef.current = [];
    canvasHistoryRef.current.clear();
  }

  function undoGraphChange() {
    const previous = undoStackRef.current.pop();
    if (previous?.groupOnly) return restoreGroupSnapshot(previous, redoStackRef);
    if (!previous) {
      setSaveStatus("Nothing to undo");
      return;
    }

    redoStackRef.current = [
      ...redoStackRef.current.slice(-39),
      cloneGraphState({ ...visibleGraph, viewport, selectedNodeIds, selectedEdgeId })
    ];
    const restored = replaceCanvasGraph({ nodes: nodesRef.current, edges: edgesRef.current, groups }, activeCanvasId, previous);
    setNodes(restored.nodes); setEdges(restored.edges); setGroups(restored.groups);
    setViewport(previous.viewport);
    setSelectedNodeIds(previous.selectedNodeIds);
    setSelectedEdgeId(previous.selectedEdgeId || null);
    setSaveStatus("Undone");
  }

  function redoGraphChange() {
    const next = redoStackRef.current.pop();
    if (next?.groupOnly) return restoreGroupSnapshot(next, undoStackRef);
    if (!next) {
      setSaveStatus("Nothing to redo");
      return;
    }

    undoStackRef.current = [
      ...undoStackRef.current.slice(-39),
      cloneGraphState({ ...visibleGraph, viewport, selectedNodeIds, selectedEdgeId })
    ];
    const restored = replaceCanvasGraph({ nodes: nodesRef.current, edges: edgesRef.current, groups }, activeCanvasId, next);
    setNodes(restored.nodes); setEdges(restored.edges); setGroups(restored.groups);
    setViewport(next.viewport);
    setSelectedNodeIds(next.selectedNodeIds);
    setSelectedEdgeId(next.selectedEdgeId || null);
    setSaveStatus("Redone");
  }

  function copySelection() {
    if (!selectedNodeIds.length) return;

    const ids = new Set(selectedNodeIds);
    clipboardRef.current = {
      groups: getSelectedGroupsForNodeIds(selectedNodeIds).map(cloneGroup),
      nodes: nodes.filter((node) => ids.has(node.id)).map((node) => cloneNode(node)),
      edges: edges.filter((edge) => ids.has(edge.from.nodeId) && ids.has(edge.to.nodeId)).map((edge) => cloneEdge(edge))
    };
    setSaveStatus(`${selectedNodeIds.length} node${selectedNodeIds.length === 1 ? "" : "s"} copied`);
  }

  function pasteSelection() {
    const sourceClipboard = clipboardRef.current;
    const clipboard = sourceClipboard && { ...sourceClipboard, nodes: sourceClipboard.nodes.filter((node) => node.type !== "myNewt") };
    if (!clipboard?.nodes?.length) return;

    pushUndoSnapshot();
    const stamp = Date.now();
    const idMap = new Map();
    const pastedNodes = clipboard.nodes.map((node, index) => {
      const nextId = createNodeId(node.type, `${stamp}-${index}`);
      const nextNode = cloneNode(node);
      idMap.set(node.id, nextId);
      return {
        ...nextNode,
        id: nextId,
        canvasId: activeCanvasId,
        x: node.x + 42,
        y: node.y + 42,
        data: resetCopiedNodeRuntime({
          ...nextNode.data,
          title: copiedNodeTitle(node)
        })
      };
    });
    const pastedEdges = clipboard.edges
      .filter((edge) => idMap.has(edge.from.nodeId) && idMap.has(edge.to.nodeId))
      .map((edge, index) => ({
        ...cloneEdge(edge),
        id: `edge-${stamp}-${index}`,
        from: {
          ...edge.from,
          nodeId: idMap.get(edge.from.nodeId)
        },
        to: {
          ...edge.to,
          nodeId: idMap.get(edge.to.nodeId)
        }
      }));
    const pastedGraph = normalizeEditorGraph(pastedNodes.map(node => node.type === "skillDirector" ? { ...node, data: remapDirectorInputs(node.data, idMap) }
      : node.type === "imageEditor" ? { ...node, data: remapImageEditorBindings(node.data, idMap) } : node.type === "text"
      ? { ...node, data: { ...node.data, assistantTargetId: idMap.get(node.data.assistantTargetId) || "" } } : node), pastedEdges);

    setNodes((current) => [...current, ...pastedGraph.nodes]);
    setEdges((current) => [...current, ...pastedGraph.edges]);
    const pastedGroups = (clipboard.groups || []).map(group => ({
      ...group, id: createNodeId("group"), canvasId: activeCanvasId, x: group.x + 42, y: group.y + 42,
      nodeIds: group.nodeIds.map(id => idMap.get(id)).filter(Boolean), ...remapGroupPorts(group, idMap)
    })).filter(group => group.nodeIds.length);
    if (pastedGroups.length) setGroups(current => [...current, ...pastedGroups]);
    setSelectedNodeIds(pastedNodes.map((node) => node.id));
    setSelectedEdgeId(null);
    setSaveStatus(`${pastedNodes.length} node${pastedNodes.length === 1 ? "" : "s"} pasted`);
  }

  async function loadOutputHistory() {
    if (outputHistoryLoadPromiseRef.current) {
      outputHistoryReloadRequestedRef.current = true;
      return outputHistoryLoadPromiseRef.current;
    }

    outputHistoryLoadPromiseRef.current = (async () => {
      try {
        const history = await historyApi.listSummary({ limit: 500 });
        setOutputHistory(Array.isArray(history) ? history : []);
        outputHistoryLoadedRef.current = true;
      } catch {
        // The output rail is helpful, but it should never block the graph editor.
      }
    })();

    try {
      await outputHistoryLoadPromiseRef.current;
    } finally {
      outputHistoryLoadPromiseRef.current = null;
      if (outputHistoryReloadRequestedRef.current) {
        outputHistoryReloadRequestedRef.current = false;
        window.setTimeout(loadOutputHistory, 250);
      }
    }
  }

  function clearImportOffset(importedNodes) {
    const importBounds = graphBoundsForNodes(importedNodes);
    const importWidth = Math.max(estimatedNodeWidth("image"), importBounds.right - importBounds.left);
    const importHeight = Math.max(estimatedNodeHeight("image"), importBounds.bottom - importBounds.top);
    const canvas = canvasRef.current;
    const canvasRect = canvas?.getBoundingClientRect();
    const sceneCenter = canvasRect
      ? screenToScene(canvasRect.left + canvasRect.width / 2, canvasRect.top + canvasRect.height / 2)
      : defaultNodePosition(nodesRef.current.length + 1);
    const currentRects = nodesRef.current.map((node) => estimatedNodeRect(node, 72));
    const targetPositions = [
      { x: sceneCenter.x - importWidth / 2, y: sceneCenter.y - importHeight / 2 },
      { x: sceneCenter.x + 420, y: sceneCenter.y - importHeight / 2 },
      { x: sceneCenter.x - importWidth / 2, y: sceneCenter.y + 360 },
      { x: sceneCenter.x - importWidth - 420, y: sceneCenter.y - importHeight / 2 },
      { x: sceneCenter.x - importWidth / 2, y: sceneCenter.y - importHeight - 360 }
    ];

    for (const target of targetPositions) {
      const candidate = {
        left: target.x,
        top: target.y,
        right: target.x + importWidth,
        bottom: target.y + importHeight
      };
      if (!currentRects.some((rect) => rectsOverlap(rect, candidate))) {
        return {
          x: target.x - importBounds.left,
          y: target.y - importBounds.top
        };
      }
    }

    const currentBounds = graphBoundsForNodes(nodesRef.current.filter(node => node.canvasId === activeCanvasRef.current));
    return {
      x: currentBounds.right + 160 - importBounds.left,
      y: Math.max(currentBounds.top, sceneCenter.y - importHeight / 2) - importBounds.top
    };
  }

  function updateAssistantNode(nodeId, patch) {
    // Request guards read refs before React commits its batched state updates.
    const next = nodesRef.current.map(node => node.id === nodeId ? { ...node, data: { ...node.data, ...patch } } : node);
    nodesRef.current = patch.resultItems?.some(item => item?.url)
      ? syncConnectedPreviewNodes(next, nodeId, edgesRef.current) : next;
    setNodes(nodesRef.current);
  }

  async function runAssistantNode(node, action, voiceDraft) {
    let current = nodesRef.current.find(item => item.id === node.id);
    if (current?.type !== "text" || current.data.status === "running" || assistantRunsRef.current.has(node.id)) return { status: "skipped" };
    // A voice send finishes asynchronously, before a textarea change could commit.
    if (action === "assistant-chat" && voiceDraft?.trim()) {
      updateAssistantNode(current.id, { assistantMessage: voiceDraft });
      current = nodesRef.current.find(item => item.id === node.id);
    }
    const beforeRequest = current;
    const command = action === "assistant-chat" && assistantModelCommand(current.data.assistantMessage);
    const reject = error => {
      updateAssistantNode(current.id, { status: "error", error });
      return { status: "error" };
    };
    const newModelChoice = chat => assistantNewModelChoice(chat, nodesRef.current, edgesRef.current, assistantSettingsRef.current, command?.model);
    const directPrompt = action === "assistant-generate-prompt" && current.data.resultText?.trim() && !current.data.assistantProposal?.trim();
    const mayCreate = directPrompt || (action === "assistant-chat" && assistantRequestsImageModel(command?.request ?? current.data.assistantMessage));
    const choice = mayCreate && newModelChoice(current);
    if (choice?.error) return reject(choice.error);
    // Plan against normal defaults without publishing a node for a clarification or rejected turn.
    const pendingModel = choice?.model ? assistantPendingModel(current, choice.model, generationProvider) : null;
    let requestedModelPatch;
    if (command && !pendingModel) {
      const model = assistantTarget(current, assistantImageTargets(current.id, nodesRef.current, edgesRef.current));
      if (!model) return reject("Connect and select one Image Model in Chat Settings > Image Actions first.");
      if (groupView.lockedIds.has(model.id)) return reject("Unlock the Image Model's group before switching models.");
      if (model.data.status === "running" || model.data.outpaintBusy) return reject("Wait for the Image Model to finish before switching models.");
      if (!enabledImageModels.includes(command.model)) return reject(`Enable ${command.model} in Settings before switching models.`);
      const patch = imageModelSelectionPatch(model.data, command.model, generationProvider);
      const issue = imageModelRunIssue(command.model, {}, generationProvider, patch);
      if (issue) return reject(issue);
      if (!command.request) {
        if (model.data.model !== command.model) {
          assistantSettingsRef.current.pushUndoSnapshot();
          updateAssistantNode(model.id, patch);
        }
        updateAssistantNode(current.id, { status: "complete", error: "", assistantMessage: "",
          assistantConversation: [...(current.data.assistantConversation || []),
            { role: "user", content: current.data.assistantMessage },
            { role: "assistant", content: `The connected Image Model is set to ${command.model}.` }] });
        return { status: "complete" };
      }
      if (model.data.model !== command.model) requestedModelPatch = patch;
    }
    if (!isAssistantQuickAction(action)) {
      const linked = assistantLinkedImagePatch(current, assistantImageTargets(current.id, nodesRef.current, edgesRef.current));
      if (Object.keys(linked).length) { updateAssistantNode(current.id, linked); current = nodesRef.current.find(item => item.id === current.id); }
    }
    const requestId = crypto.randomUUID(), scope = assistantScopeRef.current;
    const isCurrent = id => assistantScopeRef.current === scope && nodesRef.current.find(item => item.id === id)?.data.assistantRequestId === requestId;
    const context = workflowRequestContext();
    let byNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
    const incoming = byNode[current.id] || {};
    let target, revisionSource, autoRevision = false, autoGeneration = false, freshImage = false, generationSignature = "", imageJobs = [];
    let selectedSheets = [];
    // After accepting a reply, current includes the model's own Working brief update.
    const checkChatContext = live => {
      if (action === "assistant-chat" && !sameAssistantContext(current.data, live.data)) {
        throw new Error("Context changed. Image submission stopped. Send your request again to use the updated brief.");
      }
    };
    const applyGraphChanges = (live, model, edits) => {
      const env = assistantSettingsRef.current;
      const apply = node => edits?.patches.has(node.id) ? { ...node, data: { ...node.data, ...edits.patches.get(node.id) } } : node;
      const added = assistantControlAdditions(edits?.additions || new Map(), apply(model), env, pendingModel ? live : null);
      let next = edits?.patches.size ? nodesRef.current.map(apply) : nodesRef.current;
      for (const previous of edits?.sheets || []) {
        next = syncDirectorWardrobes(next, edgesRef.current, previous);
        next = syncConnectedPreviewNodes(next, previous.id, edgesRef.current);
      }
      // Snapshot before publishing either half of the graph. A same-turn render reads both refs.
      env.pushUndoSnapshot(current.canvasId, nodesRef.current.map(n => n.id === current.id ? beforeRequest : n));
      nodesRef.current = added.nodes.length ? next.concat(added.nodes) : next;
      if (added.nodes.length) {
        edgesRef.current = edgesRef.current.concat(added.edges);
        setEdges(edgesRef.current);
        for (const node of added.nodes) void env.settleNewNodePlacement(node.id).catch(() => {});
      }
    };
    const currentRevisionSource = (sourceNode, graph, targets = assistantImageTargets(sourceNode.id, nodesRef.current, edgesRef.current)) => {
      const selected = assistantLinkedImages(sourceNode, targets).selected;
      if (selected) return selected;
      graph ??= buildIncomingByNode(nodesRef.current, edgesRef.current);
      const model = assistantTarget(sourceNode, targets);
      return assistantRevisionSource(sourceNode, connectedAssetItems(graph[sourceNode.id]?.imageIn).filter(item => item.type === "image"),
        model ? connectedImagePromptItems(graph[model.id]?.imagePromptIn, graph) : []);
    };
    assistantRunsRef.current.add(current.id);
    updateAssistantNode(current.id, { status: "running", error: "", assistantRequestId: requestId, assistantSetProgress: null, assistantSetStop: false, assistantBusy: ["assistant-generate-image", "assistant-generate-prompt"].includes(action) });
    try {
      if (action === "assistant-generate-prompt") {
        current = { ...current, data: { ...current.data, assistantUseResult: false } };
        if (pendingModel) {
          applyGraphChanges(current, pendingModel);
          byNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
        }
      }
      if (action === "assistant-chat" || isAssistantQuickAction(action)) {
        const quickAction = isAssistantQuickAction(action) ? prepareAssistantQuickAction(current, action, incoming) : null;
        const submittedTargets = assistantImageTargets(current.id, nodesRef.current, edgesRef.current);
        const submittedTarget = pendingModel || assistantTarget(current, submittedTargets);
        // Stage compound commands. A later unsupported setting must not leave a model switch behind.
        const plannedTarget = requestedModelPatch ? { ...submittedTarget, data: { ...submittedTarget.data, ...requestedModelPatch } } : submittedTarget;
        const plannedNodes = requestedModelPatch ? nodesRef.current.map(n => n.id === submittedTarget.id ? plannedTarget : n) : nodesRef.current;
        const controls = !quickAction && plannedTarget && assistantControlScope(plannedTarget, byNode, edgesRef.current, assistantSettingsRef.current);
        const submittedSource = assistantSelectedImage(current.data);
        const scoped = assistantRenderInputs(incoming, byNode[submittedTarget?.id] || {}, false, quickAction ? null : submittedSource, connectedOutputUrl);
        const requestIncoming = quickAction?.incoming || scoped.chatInputs;
        const requestGraph = scoped.omittedSubjectUrls && submittedTarget
          ? { ...byNode, [current.id]: requestIncoming, [submittedTarget.id]: scoped.modelInputs } : byNode;
        const submittedModelContext = !quickAction && submittedTarget ? assistantModelContext(submittedTarget, byNode) : undefined;
        const submittedImageModel = submittedTarget?.data.model;
        const submittedSignature = submittedTarget ? assistantGenerationSignature(current, submittedTarget, nodesRef.current, edgesRef.current) : "";
        const modelImageConnections = !quickAction && submittedTarget ? scoped.modelInputs.imagePromptIn || [] : [];
        assertCharacterOutputReferences(modelImageConnections);
        if (modelImageConnections.some(connection => !connectedImagePromptItems([connection], byNode).some(item => item.url))) throw new Error("A connected Image Model reference is not ready. No Assistant request was submitted.");
        revisionSource = quickAction ? null : currentRevisionSource(current, byNode, submittedTargets);
        const chatNode = command ? { ...current, data: { ...current.data, assistantMessage: command.request } } : current;
        const workspace = quickAction ? undefined : assistantWorkspace(current, plannedNodes, edgesRef.current, requestGraph, plannedTarget, revisionSource, enabledImageModels);
        const generationContext = smartTextGenerationContext(current.id, plannedNodes, edgesRef.current);
        if (pendingModel) {
          workspace.imageTarget = "onRequest";
          generationContext.models = [pendingModel.data.model];
        }
        let processed = await runAssistantConversation({ node: quickAction?.node || chatNode, quickAction: quickAction?.action, incoming: requestIncoming,
          imageInputs: connectedAssetItems(requestIncoming.imageIn).filter(item => item.type === "image"),
          videoInputs: connectedAssetItems(requestIncoming.videoIn).filter(item => item.type === "video"),
          modelImageInputs: connectedImagePromptItems(modelImageConnections, byNode),
          workspace,
          generationContext: { ...generationContext,
            ...(controls ? { settings: controls.catalog } : {}),
            ...(requestGraph === byNode ? submittedModelContext : assistantModelContext(submittedTarget, requestGraph)) }, workflowContext: context,
          canRevise: !quickAction && Boolean(submittedTarget && revisionSource?.url),
          canCreateSet: !quickAction && Boolean(submittedTarget),
          canGenerate: !quickAction && Boolean(submittedTarget) });
        if (!isCurrent(current.id)) return { status: "skipped" };
        const live = nodesRef.current.find(item => item.id === current.id);
        const imageRequested = !quickAction && ["generate", "revise", "create_set"].includes(processed.imageAction);
        if (imageRequested) checkChatContext(live);
        if (pendingModel && imageRequested && (live.canvasId !== pendingModel.canvasId || assistantSettingsRef.current.provider !== generationProvider
          || newModelChoice(live)?.model !== choice.model)) {
          throw new Error("The Image Model connection, Favorite or availability changed. No nodes were added or images submitted. Send your request again.");
        }
        if (pendingModel && !imageRequested && processed.settingChanges?.length) {
          throw new Error("Ask to generate an image with these settings or connect an Image Model first. No changes were made.");
        }
        const liveTargets = assistantImageTargets(live.id, nodesRef.current, edgesRef.current);
        const liveTarget = pendingModel || assistantTarget(live, liveTargets);
        const liveSource = assistantLinkedImages(live, liveTargets).selected;
        if (imageRequested && (liveSource?.id !== submittedSource?.id || liveSource?.url !== submittedSource?.url)) {
          throw new Error("The selected connected image changed while Assistant was replying. No image generation was submitted. Send your request again to use the current image.");
        }
        // Validate the reply against one live snapshot. Rendering uses a fresh one after settings are applied.
        const sameTarget = submittedTarget && liveTarget?.id === submittedTarget.id;
        const liveGraph = !quickAction && sameTarget ? buildIncomingByNode(nodesRef.current, edgesRef.current) : null;
        let liveSignature;
        const generationChanged = () => {
          liveSignature ??= assistantGenerationSignature(live, liveTarget, nodesRef.current, edgesRef.current);
          return liveSignature !== submittedSignature;
        };
        if (submittedModelContext && sameTarget
          && JSON.stringify(submittedModelContext) !== JSON.stringify(assistantModelContext(liveTarget, liveGraph))) {
          throw new Error("Connected Image Model inputs changed while Assistant was replying. Send your request again to use the current settings. No image revision was submitted.");
        }
        autoRevision = !quickAction && Boolean(sameTarget
          && assistantCanAutoRevise(current, live, processed, revisionSource, liveSource || currentRevisionSource(live, liveGraph, liveTargets)));
        if (autoRevision && liveTarget.data.model !== submittedImageModel) {
          throw new Error("The Image Model changed during chat. Send the edit again to use the current model.");
        }
        if (!quickAction && processed.imageAction === "revise" && (pendingModel || revisionSource?.revisionReference)
          && current.data.assistantAutoRevise !== false && current.data.assistantProposePrompt !== false) {
          if (!autoRevision || generationChanged()) {
            throw new Error("The image, connected inputs or revision settings changed. No image revision was submitted. Check Revise images under Settings > Image Actions and send your request again with one editable source.");
          }
        }
        if (!quickAction && processed.imageAction === "generate") {
          if (!sameTarget || !assistantCanGenerate(current, live, processed) || generationChanged()) {
            throw new Error("Assistant generation context changed or generation from chat is disabled. No image was submitted. Send your request again with the intended inputs.");
          }
          autoGeneration = true;
        }
        if (!quickAction && processed.imageAction === "create_set") {
          if (!sameTarget || !assistantCanCreateSet(current, live, processed) || generationChanged()) {
            throw new Error("Assistant image-set context changed or image sets are disabled. No images were submitted. Send your request again with the intended inputs.");
          }
          imageJobs = processed.imageJobs;
        }
        let edits;
        if (!quickAction && (processed.settingChanges?.length || (requestedModelPatch && (autoRevision || autoGeneration || imageJobs.length)))) {
          const env = assistantSettingsRef.current;
          if (!controls || !sameTarget || env.provider !== generationProvider
            || env.lockedIds.has(live.id) || live.data.nodeDisabled || generationChanged()) {
            throw new Error("The connected workflow changed or is locked. No settings were changed or images submitted.");
          }
          const nextTarget = requestedModelPatch ? { ...liveTarget, data: { ...liveTarget.data, ...requestedModelPatch } } : liveTarget;
          const available = assistantControlScope(nextTarget, liveGraph, edgesRef.current, env);
          if (!available || JSON.stringify(controls.catalog) !== JSON.stringify(available.catalog)) {
            throw new Error("The available settings changed. Send your request again. No changes were made.");
          }
          const changes = validatedSettingChanges(processed.settingChanges, { message: chatNode.data.assistantMessage, generationContext: { settings: available.catalog } });
          if (requestedModelPatch) {
            if (changes.some(change => change.field === "model")) throw new Error("Please request only one Image Model. No changes were made.");
            changes.unshift({ target: "image", field: "model", value: command.model });
            available.bindings.set("image", { node: liveTarget });
          }
          edits = planAssistantSettings(available, changes, { provider: env.provider, selectModel: imageModelSelectionPatch,
            validCamera: hasCameraPreset, validStyle: styleOutputEnabled, modelIssue: imageModelRunIssue });
          selectedSheets = edits.sheets.map(node => edits.patches.get(node.id).resultUrl);
          processed = { ...processed, settingChanges: changes, reply: edits.summary,
            ...(edits.sheets.length ? { freshImage: false } : {}) };
        }
        const patch = quickAction ? assistantQuickActionCompletionPatch(quickAction, live, processed) : assistantCompletionPatch(current, live, processed);
        if (autoRevision && revisionSource?.revisionReference) {
          Object.assign(patch.assistantConversation.at(-2), { imageUrl: revisionSource.url, imageLabel: revisionSource.label });
        }
        if (imageJobs.length) patch.assistantConversation.push({ role: "assistant", content: `Creating ${imageJobs.length} separate images (each billed individually):\n${imageJobs.map((job, index) => `${index + 1}. ${job.label}`).join("\n")}` });
        const rendering = autoGeneration || autoRevision || imageJobs.length > 0;
        if (edits || (pendingModel && rendering)) applyGraphChanges(live, liveTarget, edits);
        updateAssistantNode(current.id, { ...patch, status: rendering ? "running" : "complete", assistantRequestId: rendering ? requestId : "", assistantBusy: rendering });
        if (!rendering) { loadOutputHistory(); return { status: "complete" }; }
        // A chat image request authorizes its own render, independent of prompt-output publishing.
        freshImage = processed.freshImage === true && !autoRevision;
        current = { ...live, data: { ...live.data, ...patch, resultText: imageJobs.length ? live.data.resultText : processed.prompt,
          assistantProposal: "", assistantUseResult: imageJobs.length ? Boolean(!freshImage && assistantSelectedImage(live.data)?.url && live.data.assistantReviewResult !== false) : autoRevision } };
        if (autoGeneration || (autoRevision && revisionSource?.revisionReference) || imageJobs.length || edits || pendingModel) {
          const renderTarget = nodesRef.current.find(item => item.id === liveTarget.id);
          generationSignature = assistantGenerationSignature(nodesRef.current.find(item => item.id === current.id), renderTarget, nodesRef.current, edgesRef.current);
        }
        byNode = buildIncomingByNode(nodesRef.current.map(item => item.id === current.id ? current : item), edgesRef.current);
      }

      if (!imageJobs.length && !String(current.data.resultText || "").trim()) throw new Error("Apply an image prompt before generating.");
      if (String(current.data.assistantProposal || "").trim()) throw new Error("Apply or dismiss the proposed prompt before generating an image.");
      target = assistantTarget(current, assistantImageTargets(current.id, nodesRef.current, edgesRef.current));
      if (!target) throw new Error("Connect Assistant to an Image Model and choose it in Image controls.");
      if (target.data.status === "running" || target.data.outpaintBusy) throw new Error("The selected Image Model is already running.");
      if (!enabledImageModels.includes(target.data.model) || isSam3ImageModel(target.data.model)) throw new Error("Choose an enabled image generation model on the connected node.");
      if (hasBatchInputs(byNode[target.id] || {})) throw new Error("Run the Batch from the connected Image Model, or disconnect Batch to generate in Chat.");
      const selected = autoRevision ? revisionSource : assistantSelectedImage(current.data);
      const { chatInputs, modelInputs: targetIncoming, omittedSubjectUrls } = assistantRenderInputs(
        incoming, byNode[target.id] || {}, freshImage, action === "assistant-chat" ? selected : null, connectedOutputUrl, selectedSheets);
      if (action === "assistant-generate-prompt") {
        const live = nodesRef.current.find(item => item.id === current.id);
        generationSignature = assistantGenerationSignature(live, target, nodesRef.current, edgesRef.current);
        updateAssistantNode(current.id, { assistantConversation: [...(live.data.assistantConversation || []),
          { role: "user", content: "Generate from Prompt output.", prompt: current.data.resultText }] });
      }
      const renderModel = target.data.model;
      const fullModelContext = assistantModelContext(target, byNode);
      const modelContext = omittedSubjectUrls ? assistantModelContext(target, { ...byNode, [target.id]: targetIncoming }) : fullModelContext;
      const issue = imageModelRunIssue(target.data.model, targetIncoming, generationProvider, target.data);
      if (issue) throw new Error(issue);
      const referenceConnections = imageReferenceConnectionsForModel(target.data.model, targetIncoming);
      assertCharacterOutputReferences(referenceConnections);
      if (referenceConnections.some(item => !connectedImagePromptItems([item], byNode).some(reference => reference.url))) throw new Error("A connected Image Model reference is not ready.");
      const assistantImages = current.data.assistantUseReferences === false ? [] : connectedAssetItems(chatInputs.imageIn);
      if (current.data.assistantUseReferences !== false && (chatInputs.imageIn || []).length !== assistantImages.length) throw new Error("An Assistant image reference is not ready.");
      if (current.data.assistantUseResult && !selected?.url) throw new Error("Select a generated image before using it as the revision source.");
      const base = connectedText(targetIncoming.promptIn);
      const extraReferences = [
        ...(current.data.assistantUseResult ? [{ ...selected, label: imageJobs.length ? "Shared original image for all shots; preserve subject identity, not the original framing" : "Selected image to revise; preserve unaffected composition and details" }] : []),
        ...assistantImages.filter(item => !selected?.revisionReference || item.url !== selected.url)
          .map(item => ({ ...item, label: `Original reference: ${item.label}` }))
      ];
      // The same pixels may serve distinct labeled roles; retain each role for prompt binding.
      const imagePromptItems = [...new Map([...extraReferences,
        ...connectedImagePromptItems(referenceConnections, byNode, { includeComposerCharacterBindings: true, prompt: base, captureTitles: true })
          .filter(item => item.referenceSourceId || !selected?.revisionReference || item.url !== selected.url)]
        .map(item => [`${item.url}|${item.label}`, item])).values()];
      const ratioIncoming = extraReferences.length ? { ...targetIncoming, imagePromptIn: [
        ...extraReferences.map((item, index) => ({ source: { id: `assistant-reference-${index}`, type: "image", data: { resultUrl: item.url, title: item.label } } })),
        ...(targetIncoming.imagePromptIn || [])
      ] } : targetIncoming;
      updateAssistantNode(target.id, { status: "running", error: "", assistantRequestId: requestId });
      const aspectRatio = freshImage && isAutoImageAspectRatio(target.data.aspectRatio) && !imageModelAutoAspectInputUrls(ratioIncoming).length
        ? "16:9" : await resolveImageModelAspectRatio(target, ratioIncoming);
      const instructions = imageInstructionSourcesForModel(target.data.model, targetIncoming);
      // Revisions place current look instructions last, overriding stale style in the source/prompt.
      const prompt = buildEffectiveImagePrompt(base, current.data.assistantUseResult
        ? instructions.filter(({ source }) => source.type !== "style") : instructions, aspectRatio, byNode, imagePromptItems);
      const finalPrompt = current.data.assistantUseResult
        ? assistantRevisionPrompt(prompt, modelContext.look, modelContext.controls, selected?.revisionReference ? "reference" : "revision")
        : prompt;
      if (!isCurrent(current.id) || !isCurrent(target.id)) return { status: "skipped" };
      if (imageJobs.length) {
        let expectedSelection = assistantSelectedImage(nodesRef.current.find(item => item.id === current.id).data);
        const setPrompts = imageJobs.map(job => freshImage ? buildEffectiveImagePrompt(job.prompt, instructions, aspectRatio, byNode, imagePromptItems)
          : assistantRevisionPrompt(buildEffectiveImagePrompt(job.prompt,
          instructions.filter(({ source }) => source.type !== "style"), aspectRatio, byNode, imagePromptItems), modelContext.look, modelContext.controls, "set"));
        const setWarnings = [];
        await runAssistantImageSet({ jobs: imageJobs,
          beforeEach: () => {
            if (!isCurrent(current.id) || !isCurrent(target.id)) throw new Error("The project or request changed.");
            const live = nodesRef.current.find(item => item.id === current.id), liveTarget = nodesRef.current.find(item => item.id === target.id);
            const liveTargets = assistantImageTargets(live.id, nodesRef.current, edgesRef.current);
            const liveSelection = assistantLinkedImages(live, liveTargets).selected;
            if (live.data.assistantSetStop) throw new Error("Stopped after the current image.");
            checkChatContext(live);
            if (assistantTarget(live, liveTargets)?.id !== target.id
              || liveSelection?.id !== expectedSelection?.id || liveSelection?.url !== expectedSelection?.url
              || generationSignature !== assistantGenerationSignature(live, liveTarget, nodesRef.current, edgesRef.current)) {
              throw new Error("The selected source, model or connected inputs changed. Send a new request for the remaining shots.");
            }
          },
          progress: progress => updateAssistantNode(current.id, { assistantSetProgress: progress }),
          generate: (job, index) => runImageModelGeneration({ node: target, prompt: setPrompts[index],
            aspectRatio, imagePromptItems, workflowContext: context, index,
            recipeContext: { incoming: targetIncoming, provider: generationProvider, originalPrompt: job.prompt,
              readText: connectedText, job: { nodeId: current.id, prompt: job.prompt } } }),
          save: (images, job, index) => {
            if (!isCurrent(current.id) || !isCurrent(target.id)) throw new Error("The project changed. The completed image remains in History.");
            const prompt = setPrompts[index];
            setWarnings.push(...images.map(item => item.warning).filter(Boolean));
            const liveTarget = nodesRef.current.find(item => item.id === target.id);
            const named = images.map(item => ({ ...item, label: job.label }));
            const appended = appendedNodeResultState(existingResultItemsForNode(liveTarget, "image"), named, "image");
            updateAssistantNode(target.id, { resultUrl: named[0].url, resultItems: appended.resultItems,
              selectedResultIndex: appended.firstNewIndex, resultText: resultTextFromItems(named) });
            const live = nodesRef.current.find(item => item.id === current.id), liveSelection = assistantSelectedImage(live.data);
            const patch = assistantImageCompletionPatch(live.data, named, { runId: `${requestId}-${index}`, imageSetId: requestId,
              imageSetLabel: job.label, imageSetIndex: index, prompt, targetId: target.id, model: target.data.model, omittedSubjectUrls,
              parentImageId: current.data.assistantUseResult ? selected?.id : undefined, createdAt: new Date().toISOString() });
            patch.assistantLinkedSelection = assistantLinkedImages(live, assistantImageTargets(live.id, nodesRef.current, edgesRef.current)).selection;
            if (liveSelection?.id !== expectedSelection?.id || liveSelection?.url !== expectedSelection?.url) patch.assistantSelectedImageId = live.data.assistantSelectedImageId;
            else expectedSelection = patch.assistantImages.find(item => item.id === patch.assistantSelectedImageId);
            updateAssistantNode(current.id, { ...patch, status: "running", assistantBusy: true });
          }
        });
        const warning = [...new Set(setWarnings)].join(" ");
        updateAssistantNode(target.id, { status: "complete", error: warning, assistantRequestId: "" });
        updateAssistantNode(current.id, { status: "complete", error: warning, assistantBusy: false, assistantRequestId: "", assistantSetProgress: null, assistantSetStop: false });
        loadOutputHistory();
        return { status: "complete" };
      }
      const count = autoRevision || autoGeneration ? 1 : nodeBatchCount(target, 9);
      const settled = await settleSequential(nodeRunIndexes(count), index => {
        if (!isCurrent(current.id) || !isCurrent(target.id)) throw new Error("Assistant context changed; remaining images were not submitted.");
        const live = nodesRef.current.find(item => item.id === current.id);
        checkChatContext(live);
        if (JSON.stringify(fullModelContext) !== JSON.stringify(assistantModelContext(target, buildIncomingByNode(nodesRef.current, edgesRef.current)))) {
          throw new Error("Connected Image Model inputs changed before image submission. Send your request again to use the current settings. No further images were submitted.");
        }
        if (autoRevision) {
          const liveSource = currentRevisionSource(live);
          const liveTarget = assistantTarget(live, assistantImageTargets(live.id, nodesRef.current, edgesRef.current));
          if (live.data.assistantAutoRevise === false || liveSource?.id !== selected?.id || liveSource?.url !== selected?.url
            || liveTarget?.id !== target.id || liveTarget.data.model !== renderModel) {
            throw new Error("The selected image or connected model changed. No image revision was submitted.");
          }
        }
        if (generationSignature) {
          const liveTarget = nodesRef.current.find(item => item.id === target.id);
          if ((autoGeneration && live.data.assistantGenerateImages === false)
            || assistantTarget(live, assistantImageTargets(live.id, nodesRef.current, edgesRef.current))?.id !== target.id
            || generationSignature !== assistantGenerationSignature(live, liveTarget, nodesRef.current, edgesRef.current)) {
            throw new Error("The prompt, model or connected inputs changed. No further images were submitted.");
          }
        }
        return runImageModelGeneration({ node: target, prompt: finalPrompt, aspectRatio, imagePromptItems, workflowContext: context, index,
          recipeContext: { incoming: targetIncoming, provider: generationProvider, originalPrompt: base, readText: connectedText } });
      }, imageRunStaggerMs);
      const successes = fulfilledRunValues(settled, { flatten: true }), failures = rejectedRunResults(settled);
      ensureRunSuccesses(successes, failures, "Image generation failed.");
      const error = [batchRunError("image", count, successes, failures), ...new Set(successes.map(item => item.warning).filter(Boolean))].filter(Boolean).join(" ");
      if (isCurrent(target.id)) {
        const live = nodesRef.current.find(item => item.id === target.id);
        const appended = appendedNodeResultState(existingResultItemsForNode(live, "image"), successes, "image");
        updateAssistantNode(target.id, { status: "complete", error, assistantRequestId: "", resultUrl: successes[0].url,
          resultItems: appended.resultItems, selectedResultIndex: appended.firstNewIndex, resultText: resultTextFromItems(successes) });
      }
      if (isCurrent(current.id)) {
        const live = nodesRef.current.find(item => item.id === current.id);
        const patch = assistantImageCompletionPatch(live.data, successes, { runId: requestId, prompt: finalPrompt, omittedSubjectUrls,
          targetId: target.id, model: target.data.model, parentImageId: current.data.assistantUseResult && !selected?.revisionReference ? selected?.id : undefined,
          ...(autoRevision && selected?.revisionReference ? { sourceImageUrl: selected.url } : {}), createdAt: new Date().toISOString() });
        patch.assistantLinkedSelection = assistantLinkedImages(live, assistantImageTargets(live.id, nodesRef.current, edgesRef.current)).selection;
        if (live.data.assistantSelectedImageId !== current.data.assistantSelectedImageId) patch.assistantSelectedImageId = live.data.assistantSelectedImageId;
        updateAssistantNode(current.id, { ...patch, assistantRequestId: "", error });
      }
      loadOutputHistory();
      return { status: failures.length ? "error" : "complete" };
    } catch (error) {
      if (isCurrent(current.id)) updateAssistantNode(current.id, { status: "error", error: error.message, assistantBusy: false, assistantRequestId: "", assistantSetProgress: null, assistantSetStop: false });
      if (target && isCurrent(target.id)) updateAssistantNode(target.id, { status: "error", error: error.message, assistantRequestId: "" });
      loadOutputHistory();
      return { status: "error", error };
    } finally {
      if (isCurrent(current.id)) updateAssistantNode(current.id, { status: "ready", assistantBusy: false, assistantRequestId: "", assistantSetProgress: null, assistantSetStop: false });
      if (target && isCurrent(target.id)) updateAssistantNode(target.id, { status: "ready", assistantRequestId: "" });
      assistantRunsRef.current.delete(current.id);
    }
  }

  async function runModelBatch(currentNode, plan, byNode) {
    const { id, type, data } = currentNode;
    if (batchRunsRef.current.has(id)) return { status: "skipped" };
    batchRunsRef.current.add(id);
    const media = { imageModel: "image", videoModel: "video", audioModel: "audio" }[type];
    const previous = existingResultItemsForNode(currentNode, media);
    const workflowContext = workflowRequestContext();
    const scope = assistantScopeRef.current;
    const isCurrent = () => scope === assistantScopeRef.current &&
      nodesRef.current.some(item => item.id === id && item.canvasId === currentNode.canvasId);
    const graph = nodesRef.current;
    const node = { ...currentNode, data: { ...data, batchCount: "1" } };
    try {
      if (plan.issue) throw new Error(plan.issue);
      updateNode(id, { status: "running", batchProgress: "1/" + plan.count, error: "" });
      await runBatchRows(plan, async (incoming, index) => {
        for (const input of Object.values(incoming).flat()) {
          if (!input.batchKind) continue;
          const { source, edge, batchKind } = input;
          const issue = getConnectionError(edge.from, edge.to, graph);
          if (issue) throw new Error(issue);
          if (batchKind === "prompt" && !connectedText([input]).trim()) throw new Error("Enter text in " + source.data.title + ".");
          if (["image", "video", "audio"].includes(batchKind) && !connectedOutputItem(source, edge)?.url) {
            throw new Error("No output available from " + source.data.title + ".");
          }
          if (type === "imageModel" && isSam3ImageModel(data.model) && !["image", "prompt"].includes(batchKind)) {
            throw new Error("This image model only uses images and text.");
          }
        }
        const text = connectedText(incoming.promptIn) || data.prompt;
        const common = { node, workflowContext, index };
        let generate;
        if (type === "imageModel") {
          const args = await prepareImageRun(node, incoming, byNode, text, generationProvider, true);
          generate = () => runImageModelGeneration({ ...common, ...args });
        } else if (type === "videoModel") {
          const issue = videoDirectorRunIssue(node, incoming, byNode);
          if (issue) throw new Error(issue);
          const director = videoModelSupportsFilmDirector(data.model) ? connectedDirectorPackageText(incoming.directorIn, byNode) : "";
          const basePrompt = [director, text].filter(Boolean).join("\n\n");
          if (!basePrompt.trim()) throw new Error("Add a text prompt before running the Video Model.");
          const args = prepareVideoRun(node, incoming, byNode, basePrompt);
          generate = () => runVideoModelGeneration({ ...common, ...args, incomingByNode: byNode });
        } else {
          const args = prepareAudioRun(node, incoming, text);
          generate = () => runAudioModelGeneration({ ...common, ...args });
        }
        return () => {
          if (!isCurrent()) throw new Error("The model or project changed.");
          return generate();
        };
      }, (items, completed) => {
        if (!isCurrent()) throw new Error("The model or project changed.");
        const { resultItems, firstNewIndex } = appendedNodeResultState(previous, items, media);
        const done = completed === plan.count;
        updateNode(id, {
          status: done ? "complete" : "running", batchProgress: done ? "" : (completed + 1) + "/" + plan.count,
          resultUrl: items[0].url, resultItems, selectedResultIndex: firstNewIndex, resultType: media,
          resultText: media === "image" ? resultTextFromItems(items) : "",
          error: [...new Set(items.map(item => item.warning).filter(Boolean))].join(" ")
        });
      });
      return { status: "complete" };
    } catch (error) {
      if (isCurrent()) updateNode(id, { status: "error", batchProgress: "", error: error.message });
      return { status: "error", error };
    } finally {
      batchRunsRef.current.delete(id);
      if (isCurrent()) loadOutputHistory();
    }
  }

  async function runNode(node, action, voiceDraft) {
    if (nodesRef.current.find(item => item.id === node.id)?.data.nodeDisabled) return { status: "skipped" };
    if (node.type === "batch" && action === "batch-run-all") return runBatchSources(node.id);
    const runDirectorSteps = action === "director-plan";
    if (["assistant-chat", "assistant-generate-image", "assistant-generate-prompt"].includes(action) || isAssistantQuickAction(action)) return runAssistantNode(node, action, voiceDraft);
    if (action === "finish-seedance-draft") {
      const current = nodesRef.current.find(item => item.id === node.id);
      if (current?.type !== "videoModel" || draftFinishesRef.current.has(node.id)) return { status: "skipped" };
      draftFinishesRef.current.add(node.id);
      try {
        const byNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
        const result = await finishSeedanceDraft({ node: current, workflowContext: workflowRequestContext(),
          blockedReason: batchVideoIssue(current, byNode[current.id], byNode, batchPlan(byNode[current.id] || {}, byNode)),
          getCurrent: () => nodesRef.current.find(item => item.id === node.id), update: patch => updateNode(node.id, patch) });
        loadOutputHistory();
        return result;
      } finally { draftFinishesRef.current.delete(node.id); }
    }
    const storedNode = nodesRef.current.find((item) => item.id === node.id);
    const currentNode =
      storedNode && ["skillDirector", "explore"].includes(node?.type)
        ? {
            ...storedNode,
            data: {
              ...storedNode.data,
              ...node.data
            }
          }
        : storedNode || node;
    if (!isRunnableNode(currentNode)) return { status: "skipped" };
    if (currentNode.data.status === "running" || currentNode.data.outpaintBusy) return { status: "skipped" };
    if (currentNode.type === "skillDirector" && currentNode.data.skillDirectorAction === "revise") {
      const sections = directorRevisionSections(currentNode.data.skillDirectorLocks);
      if (sections.length && !await askDirector(currentNode.id, sections)) return { status: "skipped" };
    }
    if (currentNode.type === "explore") {
      if (exploreRunsRef.current.has(currentNode.id)) return { status: "skipped" };
      exploreRunsRef.current.add(currentNode.id);
    }

    const currentIncomingByNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
    const incoming = currentIncomingByNode[currentNode.id] || {};
    if (hasBatchInputs(incoming)) return runModelBatch(currentNode, batchPlan(incoming, currentIncomingByNode), currentIncomingByNode);
    if (currentNode.type === "videoModel") {
      const issue = videoDirectorRunIssue(currentNode, incoming, currentIncomingByNode);
      if (issue) return { status: "error", error: new Error(issue) };
    }
    const connectedPrompt = connectedText(incoming.promptIn);
    const directorPackagePrompt =
      currentNode.type === "videoModel" && videoModelSupportsFilmDirector(currentNode.data.model)
        ? connectedDirectorPackageText(incoming.directorIn, currentIncomingByNode)
        : "";
    const basePrompt =
      currentNode.type === "videoModel"
        ? [directorPackagePrompt, connectedPrompt || currentNode.data.prompt].filter(Boolean).join("\n\n")
        : currentNode.type === "explore" && incoming.promptIn?.length ? connectedPrompt : connectedPrompt || currentNode.data.prompt;
    const isSingleRunSegmentation =
      (currentNode.type === "imageModel" && isSam3ImageModel(currentNode.data.model)) ||
      (currentNode.type === "videoModel" && isSam3VideoModel(currentNode.data.model)) ||
      (currentNode.type === "utility" &&
        utilityMode(currentNode) === "video" &&
        (isUtilitySam3VideoModel(currentNode.data.utilityVideoModel) ||
          isUtilityBirefnetVideoModel(currentNode.data.utilityVideoModel) ||
          isUtilityExtractFrameVideoModel(currentNode.data.utilityVideoModel) ||
          isUtilityColorIdMatteModel(currentNode.data.utilityVideoModel)));
    const batchCount = isSingleRunSegmentation ? 1 : nodeBatchCount(currentNode, currentNode.type === "imageModel" ? 9 : 4);
    const previousVideoResults = existingResultItemsForNode(currentNode, "video");
    const previous3DResults = existingResultItemsForNode(currentNode, "model3d");
    const previousUtilityResults = existingResultItemsForNode(currentNode, currentNode.type === "utility" ? utilityOutputType(currentNode) : "image");
    const requestContext = workflowRequestContext();
    const hasBasePrompt = Boolean(String(basePrompt || "").trim());

    if (currentNode.type === "videoModel" && !hasBasePrompt) {
      const error = new Error("Add a text prompt before running the Video Model.");
      updateNode(currentNode.id, { status: "error", error: error.message });
      return { status: "error", error };
    }

    try {
      if (currentNode.type === "imageModel") {
        const issue = imageModelRunIssue(currentNode.data.model, incoming, generationProvider, currentNode.data);
        if (issue) throw new Error(issue);
      }
      updateNode(currentNode.id, {
        status: "running",
        error: "",
        ...(currentNode.type === "explore" ? { exploreStopRequested: false } : {}),
        ...(currentNode.type === "skillDirector" ? {
          skillDirectorAction: currentNode.data.skillDirectorAction || "build",
          skillDirectorActiveStep: "",
          skillDirectorQueuedAction: ""
        } : {})
      });

      if (currentNode.type === "explore") {
        const { exploreAction, exploreQueue = [] } = currentNode.data;
        const resuming = exploreAction === "retry" || exploreAction === "unsent";
        const rendering = exploreAction === "render";
        const settingsToValidate = resuming || rendering
          ? (rendering ? exploreQueue.filter(item => item.status === "draft" && !item.excluded) : exploreResumeItems(exploreQueue, exploreAction)).map(item => item.settings || {})
          : [currentNode.data.model, ...(currentNode.data.exploreExtraModels || [])].map(model => ({ ...currentNode.data, model }));
        for (const settings of settingsToValidate) {
          const issue = imageModelRunIssue(settings.model, incoming, generationProvider, settings);
          if (issue) throw new Error(issue);
          if (!enabledImageModels.includes(settings.model) || !exploreModels.includes(settings.model)) throw new Error(`Enable ${settings.model || "the saved Explore image model"} in Settings before ${resuming ? "resuming" : "running"}.`);
          if (!imageModelResolutionOptions(settings.model, generationProvider).includes(settings.resolution)
            || !imageModelAspectRatioOptions(settings.model, generationProvider).includes(settings.aspectRatio)) throw new Error("The Explore model and format are unsupported by the current provider. Restore the original provider to resume, or choose a supported format for a new run.");
        }
        const references = (resuming || rendering ? [] : ["imageIn", "characterIn", "transferIn"]).flatMap(port => {
          const connections = incoming[port] || [];
          const assets = connectedAssetItems(connections);
          if (assets.length !== connections.length || assets.some(item => item.type !== "image")) throw new Error(`An Explore ${port === "transferIn" ? "Mood Board" : port === "characterIn" ? "Character" : "Image"} reference is not ready. Complete it before running.`);
          return assets.map(item => ({ ...item, role: { imageIn: "product", characterIn: "character", transferIn: "mood" }[port] }));
        });
        const outcome = await runExploreGeneration({ node: currentNode, prompt: basePrompt, references,
          confirmNewBatch: action === "explore-new-batch",
          camera: (incoming.cameraIn || []).flatMap(({ source }) => promptPiecesForSource(source)).join("\n"),
          workflowContext: requestContext, update: patch => updateNode(currentNode.id, patch),
          shouldStop: () => { const live = nodesRef.current.find(item => item.id === currentNode.id); return !live || Boolean(live.data.exploreStopRequested); } });
        loadOutputHistory();
        return outcome;
      }

      if (currentNode.type === "text") {
        const textAction = action === "revise-smart-text" ? "revise" : "generate";
        const processed = await runTextNodeProcessing({
          node: currentNode,
          incoming,
          imageInputs: connectedAssetItems(incoming.imageIn).filter((item) => item.type === "image"),
          videoInputs: connectedAssetItems(incoming.videoIn).filter((item) => item.type === "video"),
          generationContext: smartTextGenerationContext(currentNode.id, nodesRef.current, edgesRef.current),
          workflowContext: requestContext,
          action: textAction
        });
        updateNode(currentNode.id, smartTextCompletionPatch(currentNode,
          nodesRef.current.find(item => item.id === currentNode.id), processed, textAction));
        loadOutputHistory();
        return { status: "complete" };
      }

      if (currentNode.type === "skillDirector") {
        const options = { node: currentNode, incoming: directorInputs(incoming), workflowContext: requestContext, sourceLabel };
        const processed = runDirectorSteps ? await runDirectorPlan({
          ...options,
          progress: patch => updateNode(currentNode.id, patch),
          checkCurrent: patch => {
            const live = nodesRef.current.find(item => item.id === currentNode.id);
            const connections = buildIncomingByNode(nodesRef.current, edgesRef.current)[currentNode.id] || {};
            if (!live || live.data.skillDirectorActiveSceneId !== currentNode.data.skillDirectorActiveSceneId ||
                filmDirectorPlan({ ...currentNode.data, ...patch }, directorInputs(connections), sourceLabel).inputsChanged) {
              throw new Error("Director scene inputs changed during planning. Check the scene and build again.");
            }
          }
        }) : await runSkillDirectorNode(options);
        // Single-step requests (including revisions) do not use the plan's
        // between-step guard. Never publish an older outfit over a live switch.
        if (!runDirectorSteps) {
          const live = nodesRef.current.find(item => item.id === currentNode.id);
          if (!live || live.data.skillDirectorActiveSceneId !== currentNode.data.skillDirectorActiveSceneId ||
              live.data.shotListNotes !== currentNode.data.shotListNotes ||
              (live.data.skillDirectorOutputStale && !currentNode.data.skillDirectorOutputStale)) {
            throw new Error("Director changed during this request. Check the scene and update the final prompt.");
          }
        }
        const action = processed.action || currentNode.data.skillDirectorAction || "build";
        const nextSkillPatch = {
          status: "complete",
          error: "",
          lastRunModel: processed.model,
          lastRunSkillName: processed.skillName,
          lastRunShotCount: processed.resolvedShotCount || processed.shotCount,
          lastRunDurationSeconds: processed.durationSeconds,
          skillDirectorAudioMode: normalizeFilmDirectorAudioMode(processed.audioMode, currentNode.data.skillDirectorAudioMode || "production"),
          skillApproach: normalizeFilmDirectorApproach(processed.approach, normalizeFilmDirectorApproach(currentNode.data.skillApproach)),
          skillDirectorLockedApproach: normalizeFilmDirectorApproach(processed.approach, normalizeFilmDirectorApproach(currentNode.data.skillApproach)),
          lastRunActualShotCount: processed.actualShotCount,
          lastRunReferenceSetup: processed.referenceSetup,
          skillDirectorReferenceVideoAnalysis: processed.referenceVideoAnalysis || currentNode.data.skillDirectorReferenceVideoAnalysis || "",
          skillDirectorReferenceVideoAnalysisSource: processed.referenceVideoAnalysisSource || currentNode.data.skillDirectorReferenceVideoAnalysisSource || "",
          skillDirectorReferenceVideoBlueprint: normalizeFilmDirectorReferenceVideoBlueprint(processed.referenceVideoBlueprint || currentNode.data.skillDirectorReferenceVideoBlueprint),
          ...(["camera", "reference"].includes(processed.referenceVideoMode) ? {
            skillDurationSeconds: processed.durationSeconds || currentNode.data.skillDurationSeconds || "15",
            durationSeconds: processed.durationSeconds || currentNode.data.durationSeconds || "15",
            skillShotCount: String(processed.resolvedShotCount || processed.shotCount || currentNode.data.skillShotCount || "3")
          } : {}),
          ...(Array.isArray(processed.referenceTags) ? { lastRunReferenceTags: processed.referenceTags } : {}),
          ...processed.planPatch,
          skillDirectorActiveStep: "",
          skillDirectorAction: "",
          skillDirectorQueuedAction: ""
        };
        if (processed.planPatch && action !== "build") {
          updateNode(currentNode.id, { ...nextSkillPatch, skillDirectorBuilt: false, skillDirectorOutputStale: true });
          return { status: "complete" };
        }
        if (action === "style") {
          updateNode(currentNode.id, {
            ...nextSkillPatch,
            skillDirectorStaleStages: clearFilmDirectorStageStale(currentNode.data.skillDirectorStaleStages, "style"),
            skillDirectorDirectionSources: { ...currentNode.data.skillDirectorDirectionSources, style: incoming.styleIn?.length ? "board" : "generated" },
            skillDirectorLocks: {
              ...(currentNode.data.skillDirectorLocks && typeof currentNode.data.skillDirectorLocks === "object" ? currentNode.data.skillDirectorLocks : {}),
              setup: true,
              style: false
            },
            styleDirection: processed.styleDirection || processed.text || currentNode.data.styleDirection || "",
            skillDirectorBuilt: false,
            resultText: "",
            skillPreviewOpen: false
          });
          return { status: "complete" };
        }
        if (action === "motion") {
          updateNode(currentNode.id, {
            ...nextSkillPatch,
            skillDirectorStaleStages: clearFilmDirectorStageStale(currentNode.data.skillDirectorStaleStages, "motion"),
            skillDirectorDirectionSources: { ...currentNode.data.skillDirectorDirectionSources, motion: "generated" },
            skillDirectorLocks: {
              ...(currentNode.data.skillDirectorLocks && typeof currentNode.data.skillDirectorLocks === "object" ? currentNode.data.skillDirectorLocks : {}),
              setup: true,
              style: true,
              motion: false
            },
            motionDirection: processed.motionDirection || processed.text || currentNode.data.motionDirection || "",
            motionBrief: processed.motionDirection || processed.text || currentNode.data.motionDirection || "",
            skillDirectorBuilt: false,
            resultText: "",
            skillPreviewOpen: false
          });
          return { status: "complete" };
        }
        if (action === "shotList") {
          const rebuildAfterShotList = Boolean(currentNode.data.skillDirectorRebuildAfterShotList);
          updateNode(currentNode.id, {
            ...nextSkillPatch,
            skillDirectorStaleStages: clearFilmDirectorStageStale(currentNode.data.skillDirectorStaleStages, "shotList"),
            skillDirectorLocks: {
              ...(currentNode.data.skillDirectorLocks && typeof currentNode.data.skillDirectorLocks === "object" ? currentNode.data.skillDirectorLocks : {}),
              setup: true,
              style: true,
              motion: true,
              scene: true,
              shotList: rebuildAfterShotList
            },
            skillDirectorCollapsed: {
              ...(currentNode.data.skillDirectorCollapsed && typeof currentNode.data.skillDirectorCollapsed === "object" ? currentNode.data.skillDirectorCollapsed : {}),
              ...(rebuildAfterShotList ? { shotList: true } : {})
            },
            shotList: processed.shotList || processed.text || currentNode.data.shotList || "",
            shotListNotes: processed.shotListNotes || "",
            skillDirectorShotListSourceSignature: processed.shotListSourceSignature || filmDirectorShotListSourceSignature(currentNode.data),
            skillDirectorBuilt: false,
            skillDirectorOutputStale: rebuildAfterShotList,
            skillDirectorRebuildAfterShotList: false,
            ...(rebuildAfterShotList ? {
              skillDirectorQueuedAction: "build",
              skillDirectorQueueId: `build-${Date.now()}`
            } : {}),
            resultText: "",
            skillPreviewOpen: false
          });
          return { status: "complete" };
        }
        if (action === "revise") {
          const revisionState = filmDirectorRevisionStatePatch(currentNode.data, {
            ...processed,
            text: formatSkillDirectorFinalPromptForClient(processed.text, processed.audioMode, processed.approach),
            shotList: formatSkillDirectorShotListForClient(processed.shotList || currentNode.data.shotList || "")
          });
          const revisedShotListSourceSignature = filmDirectorShotListSourceSignature({
            ...currentNode.data,
            ...revisionState
          });
          const revisionVersion = appendFilmDirectorRevisionVersionHistory(currentNode.data.skillDirectorRevisionHistory, {
            current: currentNode.data,
            revised: {
              ...currentNode.data,
              ...nextSkillPatch,
              ...revisionState,
              skillDirectorShotListSourceSignature: revisedShotListSourceSignature
            },
            notes: currentNode.data.skillDirectorRevisionNotes,
            summary: processed.revisionSummary,
            selectedId: currentNode.data.skillDirectorRevisionSelectedId,
            createdAt: new Date().toISOString()
          });
          updateNode(currentNode.id, {
            ...nextSkillPatch,
            ...revisionState,
            skillDirectorOutputStale: false,
            skillDirectorRebuildAfterShotList: false,
            skillDirectorRebuildAfterStyle: false,
            skillDirectorRefreshAfterStyle: "",
            skillDirectorRefreshShotListAfterMotion: false,
            skillDirectorShotListSourceSignature: revisedShotListSourceSignature,
            skillDirectorRevisionOpen: true,
            skillDirectorRevisionNotes: "",
            skillDirectorLastRevisionSummary: processed.revisionSummary || "Applied the requested revisions.",
            skillDirectorRevisionHistory: revisionVersion.history,
            skillDirectorRevisionSelectedId: revisionVersion.selectedId
          });
          return { status: "complete" };
        }
        const locks = currentNode.data.skillDirectorLocks || {};
        updateNode(currentNode.id, {
          ...nextSkillPatch,
          resultText: action === "build" ? formatSkillDirectorFinalPromptForClient(processed.text, processed.audioMode, processed.approach) : processed.text,
          ...(!locks.style && { styleDirection: processed.styleDirection || currentNode.data.styleDirection || "" }),
          ...(!locks.motion && { motionDirection: processed.motionDirection || currentNode.data.motionDirection || "" }),
          ...(!locks.shotList && {
            shotList: formatSkillDirectorShotListForClient(processed.shotList || currentNode.data.shotList || ""),
            shotListNotes: processed.shotListNotes ?? currentNode.data.shotListNotes ?? ""
          }),
          skillDirectorBuilt: Boolean(processed.text),
          skillDirectorOutputStale: false,
          skillDirectorRebuildAfterShotList: false,
          skillDirectorRebuildAfterStyle: false,
          skillDirectorRefreshAfterStyle: "",
          skillDirectorRefreshShotListAfterMotion: false,
          skillPreviewOpen: Boolean(processed.text)
        });
        return { status: "complete" };
      }

      if (currentNode.type === "autoAspect") {
        const sourceImageUrl = connectedAssetUrls(incoming.imageIn).at(-1);
        if (!sourceImageUrl) throw new Error("Connect an image to Auto Aspect.");
        const autoAspectTargets = autoAspectTargetsForData(currentNode.data);
        if (!autoAspectTargets.length) throw new Error("Select at least one aspect ratio.");
        for (const target of autoAspectTargets) {
          const issue = imageModelRunIssue(currentNode.data.model, incoming, generationProvider, target);
          if (issue) throw new Error(issue);
        }

        const settled = await settleSequential(
          autoAspectTargets,
          (target, index) => runAutoAspectGeneration({
            node: currentNode,
            sourceImageUrl,
            aspectRatio: target.aspectRatio,
            workflowContext: requestContext,
            index
          }),
          imageRunStaggerMs
        );
        const successes = fulfilledRunValues(settled, { flatten: true });
        const failures = rejectedRunResults(settled);
        ensureRunSuccesses(successes, failures, "Auto Aspect generation failed.");
        const autoAspectResults = successes.map((item) => ({
          key: item.key || autoAspectTargetKey(item),
          aspectRatio: item.aspectRatio,
          url: item.url,
          label: item.label,
          text: item.text || "",
          cost: item.cost ?? null,
          sourceUrl: item.sourceUrl || ""
        }));
        const resultItems = autoAspectResultItems({ autoAspectResults });

        updateNode(currentNode.id, {
          status: "complete",
          resultUrl: resultItems[0]?.url || autoAspectResults[0]?.url || "",
          resultItems,
          selectedResultIndex: 0,
          autoAspectResults,
          resultText: resultTextFromItems(autoAspectResults),
          error: batchRunError("image", autoAspectTargets.length, successes, failures)
        });
        loadOutputHistory();
        return { status: "complete" };
      }

      if (isCoverageNode(currentNode)) {
        const sourceImageUrl = connectedAssetUrls(incoming.imageIn).at(-1);
        if (!sourceImageUrl) throw new Error("Connect an image to Coverage.");
        const method = normalizeCoverageMethod(currentNode.data.coverageMethod);
        const shots = coverageShotsForMethod(method);
        const aspectRatio = await resolveImageModelAspectRatio(
          {
            ...currentNode,
            data: {
              ...currentNode.data,
              aspectRatio: imageModelAutoAspectRatio
            }
          },
          { imagePromptIn: incoming.imageIn || [] }
        );

        updateNode(currentNode.id, {
          ...resetCoverageOutputPatch(),
          status: "running"
        });
        const settled = await settleSequential(
          shots,
          (shot, index) => runCoverageGeneration({
            node: currentNode,
            sourceImageUrl,
            shot,
            aspectRatio,
            workflowContext: requestContext,
            provider: generationProvider,
            index
          }),
          imageRunStaggerMs
        );
        const successes = fulfilledRunValues(settled, { flatten: true });
        const failures = rejectedRunResults(settled);
        ensureRunSuccesses(successes, failures, "Coverage generation failed.");
        const { resultItems, firstNewIndex } = appendedNodeResultState([], successes, "image");

        updateNode(currentNode.id, {
          status: "complete",
          resultUrl: resultItems[firstNewIndex]?.url || successes[0]?.url || "",
          resultItems,
          selectedResultIndex: firstNewIndex,
          coverageResults: resultItems,
          resultText: resultTextFromItems(successes),
          error: batchRunError("image", shots.length, successes, failures)
        });
        loadOutputHistory();
        return { status: "complete" };
      }

      if (currentNode.type === "utility") {
        if (utilityMode(currentNode) === "image") {
          if (isUtilityModel3DModel(currentNode.data.utilityImageModel)) {
            const generated = await run3DModelGeneration({
              node: currentNode,
              imageViewUrls: connected3DViewUrls(incoming),
              workflowContext: requestContext,
              model: currentNode.data.model || model3DNames.hunyuanPro,
              generateType: normalizeModel3DGenerateType(currentNode.data.generateType),
              faceCount: model3DFaceCount(currentNode.data.faceCount)
            });
            const { resultItems, firstNewIndex } = appendedNodeResultState(previous3DResults, [generated], "model3d");
            updateNode(currentNode.id, {
              status: "complete",
              resultUrl: generated.url,
              resultItems,
              selectedResultIndex: firstNewIndex,
              resultText: generated.text || "",
              resultType: "model3d",
              error: ""
            });
            loadOutputHistory();
            return { status: "complete" };
          }

          if (isUtilityAutoAspectModel(currentNode.data.utilityImageModel)) {
            const sourceImageUrl = connectedAssetUrls(incoming.imageIn).at(-1);
            if (!sourceImageUrl) throw new Error("Connect an image to Auto Aspect.");
            const autoAspectTargets = autoAspectTargetsForData(currentNode.data);
            if (!autoAspectTargets.length) throw new Error("Select at least one aspect ratio.");
            for (const target of autoAspectTargets) {
              const issue = imageModelRunIssue(currentNode.data.autoAspectModel, incoming, generationProvider, target);
              if (issue) throw new Error(issue);
            }

            const settled = await settleSequential(
              autoAspectTargets,
              (target, index) => runAutoAspectGeneration({
                node: currentNode,
                sourceImageUrl,
                aspectRatio: target.aspectRatio,
                workflowContext: requestContext,
                index
              }),
              imageRunStaggerMs
            );
            const successes = fulfilledRunValues(settled, { flatten: true });
            const failures = rejectedRunResults(settled);
            ensureRunSuccesses(successes, failures, "Auto Aspect generation failed.");
            const autoAspectResults = successes.map((item) => ({
              key: item.key || autoAspectTargetKey(item),
              aspectRatio: item.aspectRatio,
              url: item.url,
              thumbnailUrl: item.thumbnailUrl || "",
              label: item.label,
              text: item.text || "",
              cost: item.cost ?? null,
              sourceUrl: item.sourceUrl || ""
            }));
            const resultItems = autoAspectResultItems({ autoAspectResults });
            updateNode(currentNode.id, {
              status: "complete",
              resultUrl: resultItems[0]?.url || autoAspectResults[0]?.url || "",
              resultItems,
              selectedResultIndex: 0,
              autoAspectResults,
              resultText: resultTextFromItems(autoAspectResults),
              resultType: "image",
              error: batchRunError("image", autoAspectTargets.length, successes, failures)
            });
            loadOutputHistory();
            return { status: "complete" };
          }

          const generatedItems = await runUtilityImageGeneration({
            node: currentNode,
            prompt: basePrompt,
            incoming,
            workflowContext: requestContext
          });
          if (!generatedItems.length) throw new Error("Utility image returned no image.");
          const generated = generatedItems[0];
          const { resultItems, firstNewIndex } = appendedNodeResultState(previousUtilityResults, generatedItems, "image");
          updateNode(currentNode.id, {
            status: "complete",
            resultUrl: generated.url,
            resultItems,
            selectedResultIndex: firstNewIndex,
            resultText: resultTextFromItems(generatedItems),
            resultType: "image",
            error: ""
          });
          loadOutputHistory();
          return { status: "complete" };
        }

        const utilityResultType = utilityOutputType(currentNode);
        const runs = nodeRunIndexes(batchCount).map((index) =>
          runUtilityVideoGeneration({
            node: currentNode,
            prompt: basePrompt,
            incoming,
            workflowContext: requestContext,
            index
          })
        );
        const settled = await Promise.allSettled(runs);
        const successes = fulfilledRunValues(settled, { flatten: true });
        const failures = rejectedRunResults(settled);
        ensureRunSuccesses(successes, failures, "Utility video failed.");
        const { resultItems, firstNewIndex } = appendedNodeResultState(previousUtilityResults, successes, utilityResultType);

        updateNode(currentNode.id, {
          status: "complete",
          resultUrl: successes[0].url,
          resultItems,
          selectedResultIndex: firstNewIndex,
          resultText: resultTextFromItems(successes),
          resultType: utilityResultType,
          error: batchRunError(utilityResultType, batchCount, successes, failures)
        });
        loadOutputHistory();
        return { status: "complete" };
      }

      if (currentNode.type === "audioModel") {
        const audioRun = prepareAudioRun(currentNode, incoming, basePrompt);
        const settled = await settleSequential(nodeRunIndexes(batchCount), async (index) => {
          try {
            return await runAudioModelGeneration({ node: currentNode, ...audioRun, workflowContext: requestContext, index });
          } catch (error) { throw new Error(`Run ${index + 1}: ${error.message}`); }
        });
        const successes = fulfilledRunValues(settled);
        const failures = rejectedRunResults(settled);
        ensureRunSuccesses(successes, failures, "Audio generation failed.");
        const { resultItems, firstNewIndex } = appendedNodeResultState(existingResultItemsForNode(currentNode, "audio"), successes, "audio");
        updateNode(currentNode.id, {
          status: "complete", resultUrl: successes[0].url, resultItems, selectedResultIndex: firstNewIndex, resultType: "audio",
          error: [batchRunError("audio", batchCount, successes, failures), ...successes.map((item) => item.warning)].filter(Boolean).join(" ")
        });
        loadOutputHistory();
        return failures.length ? { status: "error", error: new Error(batchRunError("audio", batchCount, successes, failures)) } : { status: "complete" };
      }

      if (currentNode.type === "imageModel") {
        const imageRun = await prepareImageRun(currentNode, incoming, currentIncomingByNode, basePrompt, generationProvider, action === "batch-source");
        const runIndexes = nodeRunIndexes(batchCount);
        const settled = await settleSequential(runIndexes, (index) =>
          runImageModelGeneration({
            node: currentNode,
            ...imageRun,
            workflowContext: requestContext,
            index
          }),
          imageRunStaggerMs
        );
        const successes = fulfilledRunValues(settled, { flatten: true });
        const failures = rejectedRunResults(settled);
        ensureRunSuccesses(successes, failures, "Image generation failed.");
        const { resultItems, firstNewIndex } = appendedNodeResultState(existingResultItemsForNode(currentNode, "image"), successes, "image");

        updateNode(currentNode.id, {
          status: "complete",
          resultUrl: successes[0].url,
          resultItems,
          selectedResultIndex: firstNewIndex,
          resultText: resultTextFromItems(successes),
          error: [batchRunError("image", batchCount, successes, failures), ...new Set(successes.map((item) => item.warning).filter(Boolean))].filter(Boolean).join(" ")
        });
        loadOutputHistory();
        return { status: "complete" };
      }

      if (currentNode.type === "model3d") {
        const generated = await run3DModelGeneration({
          node: currentNode,
          imageViewUrls: connected3DViewUrls(incoming),
          workflowContext: requestContext,
          model: currentNode.data.model || model3DNames.hunyuanPro,
          generateType: normalizeModel3DGenerateType(currentNode.data.generateType),
          faceCount: model3DFaceCount(currentNode.data.faceCount)
        });
        const { resultItems, firstNewIndex } = appendedNodeResultState(previous3DResults, [generated], "model3d");
        updateNode(currentNode.id, {
          status: "complete",
          resultUrl: generated.url,
          resultItems,
          selectedResultIndex: firstNewIndex,
          resultText: generated.text || "",
          resultType: "model3d",
          error: ""
        });
        loadOutputHistory();
        return { status: "complete" };
      }

      const videoRun = prepareVideoRun(currentNode, incoming, currentIncomingByNode, basePrompt);
      const runs = nodeRunIndexes(batchCount).map((index) =>
        runVideoModelGeneration({
          node: currentNode,
          ...videoRun,
          incomingByNode: currentIncomingByNode,
          workflowContext: requestContext,
          index
        })
      );
      const settled = await Promise.allSettled(runs);
      const successes = fulfilledRunValues(settled);
      const failures = rejectedRunResults(settled);
      ensureRunSuccesses(successes, failures, "Video generation failed.");
      const { resultItems, firstNewIndex } = appendedNodeResultState(previousVideoResults, successes, "video");

      updateNode(currentNode.id, {
        status: "complete",
        resultUrl: successes[0].url,
        resultItems,
        selectedResultIndex: firstNewIndex,
        resultText: "",
        error: [batchRunError("video", batchCount, successes, failures), ...successes.map(item => item.warning)].filter(Boolean).join(" ")
      });
      loadOutputHistory();
      return { status: "complete" };
    } catch (error) {
      updateNode(currentNode.id, { status: "error", error: error.message });
      return { status: "error", error };
    } finally {
      exploreRunsRef.current.delete(currentNode.id);
    }
  }

  function playSelectedPreviewVideos(nodeIds) {
    const canvas = canvasRef.current;
    const selectedIdSet = new Set(nodeIds);
    const videos = [...(canvas?.querySelectorAll("[data-preview-video-node-id]") || [])].filter((video) => selectedIdSet.has(video.getAttribute("data-preview-video-node-id")));
    const playRequests = videos.map((video) => {
      video.pause();
      try {
        video.currentTime = 0;
      } catch {
        // Some browsers reject seeks before video metadata is ready.
      }
      try {
        return video.play();
      } catch (error) {
        return Promise.reject(error);
      }
    });

    return Promise.allSettled(playRequests);
  }

  async function runBatchSources(id) {
    const batch = nodesRef.current.find(node => node.id === id);
    if (!batch || batchRunsRef.current.has(id) || groupView.lockedIds.has(id)) return;
    const incoming = buildIncomingByNode(nodesRef.current, edgesRef.current)[id] || {};
    const sources = batchRunSources(batch.data.batchSlots, incoming);
    if (!sources.length) return setSaveStatus("No runnable nodes connected to Batch");
    if (sources.some(source => groupView.lockedIds.has(source.id))) return setSaveStatus("Unlock the connected group before running Batch");
    if (sources.some(nodeBusyForToggle)) return setSaveStatus("Wait for connected nodes to finish before running Batch");

    batchRunsRef.current.add(id);
    try {
      const result = await runNodesByDependencyOrder(sources, async source => {
        // A later dependency may have been removed or disabled while earlier nodes ran.
        const liveBatch = nodesRef.current.find(item => item.id === id);
        const live = nodesRef.current.find(item => item.id === source.id);
        if (!liveBatch || liveBatch.data.nodeDisabled || !live || !isRunnableNode(live) || nodeBusyForToggle(live) ||
            !edgesRef.current.some(edge => edge.from.nodeId === source.id && edge.to.nodeId === id)) {
          return { status: "error", error: new Error("Batch input no longer available.") };
        }
        const outcome = await runNode(live, live.type === "imageModel" ? "batch-source" : undefined);
        return outcome?.status === "skipped" ? { status: "error", error: new Error("Batch input skipped.") } : outcome;
      });
      const blocked = result.failed + result.skipped;
      setSaveStatus(`Batch: ${result.completed} of ${sources.length} finished${blocked ? "; " + blocked + " blocked or failed" : ""}`);
    } finally {
      batchRunsRef.current.delete(id);
    }
  }

  async function runSelectedNodes() {
    const selectedIds = new Set(selectedNodeIds);
    const currentIncomingByNode = buildIncomingByNode(nodesRef.current, edgesRef.current);
    const runnable = nodesRef.current.filter((node) => selectedIds.has(node.id) && isRunnableNode(node) && node.data.status !== "running");
    const playablePreviewNodes = nodesRef.current.filter((node) => !node.data.nodeDisabled && selectedIds.has(node.id) && previewVideoSourceForNode(node, currentIncomingByNode));
    const previewPlayback = playablePreviewNodes.length ? playSelectedPreviewVideos(playablePreviewNodes.map((node) => node.id)) : null;

    if (!runnable.length && !playablePreviewNodes.length) {
      setSaveStatus("No runnable selected nodes");
      return;
    }

    if (!runnable.length) {
      const playback = previewPlayback ? await previewPlayback : [];
      const failedPlays = playback.filter((item) => item.status === "rejected").length;
      setSaveStatus(
        failedPlays
          ? `Playing ${Math.max(0, playablePreviewNodes.length - failedPlays)} preview video${playablePreviewNodes.length - failedPlays === 1 ? "" : "s"}; ${failedPlays} blocked`
          : `Playing ${playablePreviewNodes.length} preview video${playablePreviewNodes.length === 1 ? "" : "s"}`
      );
      return;
    }

    setSaveStatus(
      `${playablePreviewNodes.length ? `Playing ${playablePreviewNodes.length} preview video${playablePreviewNodes.length === 1 ? "" : "s"}; ` : ""}Running ${runnable.length} selected node${runnable.length === 1 ? "" : "s"}...`
    );
    const result = await runNodesByDependencyOrder(runnable);
    if (previewPlayback) await previewPlayback;
    const failedCount = result.failed + result.skipped;
    setSaveStatus(
      failedCount
        ? `Finished ${result.completed} node${result.completed === 1 ? "" : "s"}; ${failedCount} blocked or failed`
        : `Finished ${result.completed} selected node${result.completed === 1 ? "" : "s"}`
    );
  }

  async function runNodesByDependencyOrder(runnableNodes, run = runNode) {
    const selectedVideos = new Set(runnableNodes.filter(node => node.type === "videoModel" && videoModelSupportsFilmDirector(node.data.model)).map(node => node.id));
    const dependencies = batchDependencyEdges(nodesRef.current, edgesRef.current);
    const selectedDirectors = new Set(dependencies.filter(edge => edge.to.port === "directorIn" && selectedVideos.has(edge.to.nodeId)).map(edge => edge.from.nodeId));
    return runRunnableNodesByDependencyOrder(runnableNodes, dependencies, {
      runNode: node => {
        // Run All must not locally assemble an outdated shot list and mark it current.
        if (node.type === "skillDirector" && selectedDirectors.has(node.id)) {
          const current = nodesRef.current.find(item => item.id === node.id);
          const issue = directorPromptIssue(current, buildIncomingByNode(nodesRef.current, edgesRef.current));
          if (issue) return { status: "error", error: new Error(issue) };
        }
        return run(node);
      },
      onStatus: setSaveStatus,
      onNodeSkipped: (nodeId, message) => updateNode(nodeId, { status: "error", error: message })
    });
  }

  const myNewtOptions = React.useMemo(() => ({
    camera: { shotPreset: shotPresetNames, lensPreset: lensPresetNames, typePreset: typePresetNames },
    style: { stylePreset: stylePresetNames, gradePreset: styleGradePresetNames },
    imageModel: { model: enabledImageModels, quality: ["low", "medium", "high"], batchCount: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] },
    videoModel: { model: enabledVideoModels, batchCount: ["1", "2", "3", "4"] },
    coverage: { model: enabledCoverageModels, coverageMethod: ["Standard", "Dynamic", "Insane"] },
    utility: { utilityMode: ["image"], utilityImageModel: [utilityImageModelNames.coverage], model: enabledCoverageModels, coverageMethod: coverageMethods },
    storyboard: { model: storyboardImageModelOptions },
    character: { characterSheetModel: characterSheetModelOptions },
    preview: { previewTab: ["preview", "layout", "compare"] },
    skillDirector: { skillVideoModel: enabledVideoModels.filter(videoModelSupportsFilmDirector), skillApproach: filmDirectorApproachOptions.map((option) => option.value) }
  }), [enabledImageModels, enabledVideoModels, enabledCoverageModels]);
  const myNewtModelControls = (type, model) => {
    if (type === "storyboard") return { resolution: imageModelResolutionOptions(model, generationProvider), aspectRatio: storyboardModelAspectRatios(model, generationProvider) };
    if (["imageModel", "coverage", "utility"].includes(type)) return { resolution: imageModelResolutionOptions(model, generationProvider), aspectRatio: imageModelAspectRatioOptions(model, generationProvider), quality: isSeedream55Model(model) ? ["high"] : isOpenAiImage26Model(model) ? openAiImage26Qualities(generationProvider) : openAiImage2QualityOptions };
    if (type !== "videoModel") return {};
    if (isHappyWanModel(model)) return { duration: happyWanDurationOptions, resolution: happyWanResolutionOptions, aspectRatio: happyWanAspectRatioOptions };
    if (isSeedance25Model(model)) return { duration: seedance25DurationOptions.filter((value) => value !== "Auto"), resolution: seedance25ResolutionOptions, aspectRatio: seedance25AspectRatioOptions };
    return { duration: seedanceVideoDurationOptions, resolution: seedanceVideoResolutionOptions, aspectRatio: seedanceVideoAspectRatioOptions };
  };
  const validateMyNewtOptions = (type, patch, currentData = {}) => {
    const controls = myNewtModelControls(type, patch.model || currentData.model);
    for (const [key, value] of Object.entries(patch)) {
      const options = controls[key] || myNewtOptions[type]?.[key];
      if (options && !options.includes(value)) throw new Error(`Choose a supported ${key}: ${options.join(", ")}`);
    }
  };
  const myNewtCatalog = React.useMemo(() => nodeCatalog.filter((entry) => entry.type !== "myNewt" && entry.type !== "batch").map(({ type, label }) => {
    const defaults = createNodeData(type, label, 1);
    const { input, output } = getNodeConfig(type);
    return { type, label, ports: { input, output }, editableFields: ["title", ...(myNewtFields[type] || [])],
      defaults: Object.fromEntries((myNewtFields[type] || []).filter((key) => defaults[key] !== undefined).map((key) => [key, defaults[key]])),
      options: myNewtOptions[type] || {}, modelControls: Object.fromEntries((myNewtOptions[type]?.model || []).map((model) => [model, myNewtModelControls(type, model)])),
      stages: myNewtRunStages[type] || [], manualOnly: ["transfer", "audioModel", "editor", "imageEditor", "explore", "output", "cameraCoverage", "vector"].includes(type),
      ...(type === "utility" ? { description: "Only Image > Coverage supports agent generation. Set utilityMode to image and utilityImageModel to Coverage; generates nine camera angles. Other Utility tools require manual operation." } : {}) };
  }), [myNewtOptions, generationProvider]);
  const newtPresets = useNewtPresets({
    ask,
    projectId, canvasId: activeCanvasId, onStatus: setSaveStatus,
    getNodes: () => nodesRef.current.filter(node => node.canvasId === activeCanvasRef.current),
    capture: () => {
      const measured = Object.fromEntries(nodesRef.current.map((node) => {
        const rect = placementRect(node);
        return [node.id, { width: rect.right - rect.left, height: rect.bottom - rect.top }];
      }));
      return buildNewtPresetGraph(canvasGraph({ nodes: nodesRef.current, edges: edgesRef.current, groups }, activeCanvasRef.current), selectedNodeIds, measured);
    },
    insert: (graph, bindings = {}, options = {}) => {
      const status = nodesRef.current.find((node) => node.type === "myNewt")?.data.myNewtSummary?.status;
      if (status === "running" && !options.agent) throw new Error("Pause Newt before inserting a preset.");
      const owner = options.agent ? newtCanvasId() : activeCanvasRef.current;
      const clean = buildNewtPresetGraph(options.agent && options.modelPatches?.length
        ? applyMyNewtPresetModelChoices(graph, options.modelPatches, newtCreationData) : graph);
      const offset = newtPresetOffset(clean, occupiedPlacementRects(new Set(), owner));
      const copied = bindNewtPresetInputs(instantiateNewtPreset(clean, offset), bindings, nodesRef.current);
      copied.nodes = copied.nodes.map(node => ({ ...node, canvasId: owner }));
      copied.groups = copied.groups.map(group => ({ ...group, canvasId: owner }));
      if (options.agent) {
        const rects = [...copied.nodes.map(node => {
          const rect = estimatedNodeRect(node);
          return { ...rect, right: node.x + (node.presetSize?.width || rect.right - rect.left), bottom: node.y + (node.presetSize?.height || rect.bottom - rect.top) };
        }), ...copied.groups.map(groupToRect)];
        const x = Math.min(...rects.map(rect => rect.left)), y = Math.min(...rects.map(rect => rect.top));
        const position = nonOverlappingGridPosition({ width: Math.max(...rects.map(rect => rect.right)) - x, height: Math.max(...rects.map(rect => rect.bottom)) - y }, { x, y }, occupiedPlacementRects(new Set(), owner));
        copied.nodes = copied.nodes.map(node => ({ ...node, x: node.x + position.x - x, y: node.y + position.y - y }));
        copied.groups = copied.groups.map(group => ({ ...group, x: group.x + position.x - x, y: group.y + position.y - y }));
      }
      if (options.agent && graph.externalEdges?.length) {
        const idMap = new Map(clean.nodes.map((node, index) => [node.id, copied.nodes[index]?.id]));
        copied.edges.push(...graph.externalEdges.map((edge) => {
          const nodeId = idMap.get(edge.to.nodeId);
          if (!nodeId || !nodesRef.current.some((node) => node.id === edge.from.nodeId)) throw new Error("A source reference changed before insertion.");
          const source = nodesRef.current.find((node) => node.id === edge.from.nodeId);
          return { ...edge, id: createNodeId("edge"), color: portDefinitionForNode(source, edge.from.port, "output")?.color || edge.color, to: { ...edge.to, nodeId } };
        }));
      }
      const inserted = normalizeEditorGraph(copied.nodes, copied.edges, copied.groups);
      const externalEdges = copied.edges.filter((edge) => nodesRef.current.some((node) => node.id === edge.from.nodeId));
      const combinedNodes = [...nodesRef.current, ...inserted.nodes];
      for (const edge of externalEdges) {
        const error = options.preserveIncoming
          ? getPortCompatibilityError(combinedNodes.find((node) => node.id === edge.from.nodeId), edge.from.port, combinedNodes.find((node) => node.id === edge.to.nodeId), edge.to.port)
          : getConnectionError(edge.from, edge.to, combinedNodes);
        if (error) throw new Error(error);
      }
      inserted.edges = [...inserted.edges, ...externalEdges];
      pushUndoSnapshot(owner);
      nodesRef.current = [...nodesRef.current, ...inserted.nodes];
      edgesRef.current = [...edgesRef.current, ...inserted.edges];
      setNodes(nodesRef.current); setEdges(edgesRef.current);
      setGroups((current) => [...current, ...inserted.groups]);
      if (owner !== activeCanvasRef.current) return { createdIds: inserted.nodes.map(node => node.id) };
      setSelectedNodeIds(inserted.nodes.map((node) => node.id)); setSelectedEdgeId(null);
      if (!inserted.nodes.length) return { createdIds: [] };
      const rects = inserted.nodes.map(placementRect);
      const left = Math.min(...rects.map((rect) => rect.left)), top = Math.min(...rects.map((rect) => rect.top));
      const width = Math.max(...rects.map((rect) => rect.right)) - left, height = Math.max(...rects.map((rect) => rect.bottom)) - top;
      const canvas = canvasRef.current?.getBoundingClientRect();
      if (canvas) {
        const scale = Math.min(1, Math.max(0.15, Math.min((canvas.width - 120) / width, (canvas.height - 160) / height)));
        setViewport({ x: 60 - left * scale, y: 90 - top * scale, scale });
      }
      return { createdIds: inserted.nodes.map((node) => node.id) };
    }
  });
  const newtCreationData = (type, data, explicitPatch = {}, context = {}) => {
    if (isCoverageNode({ type, data: { ...data, ...explicitPatch } }) && type === "utility") data = { ...data, ...utilityImageModelSelectionPatch(data, utilityImageModelNames.coverage) };
    const settings = nodesRef.current.find((node) => node.type === "myNewt")?.data;
    const patch = { ...myNewtFavoriteCreationPatch(isCoverageNode({ type, data }) ? "coverage" : type, settings, myNewtCatalog, explicitPatch, context), ...explicitPatch };
    validateMyNewtOptions(type, patch, data);
    const selection = patch.model && type === "imageModel" ? imageModelSelectionPatch(data, patch.model, generationProvider)
      : patch.model && type === "videoModel" ? videoModelSelectionPatch(data, patch.model)
        : patch.model && (type === "coverage" || isCoverageNode({ type, data: { ...data, ...patch } })) ? { resolution: normalizeImageModelResolutionForModel(data.resolution, patch.model), aspectRatio: normalizeImageModelAspectRatio(data.aspectRatio, patch.model) } : {};
    return { ...data, ...selection, ...patch };
  };
  function newtCanvasId() {
    return nodesRef.current.find(node => node.type === "myNewt")?.canvasId || activeCanvasRef.current;
  }
  function newtCanvasGraph() {
    return canvasGraph({ nodes: nodesRef.current, edges: edgesRef.current, groups }, newtCanvasId());
  }
  function applyNewtCanvasGraph(graph) {
    const next = replaceCanvasGraph({ nodes: nodesRef.current, edges: edgesRef.current, groups }, newtCanvasId(), graph);
    nodesRef.current = next.nodes; edgesRef.current = next.edges;
    setNodes(next.nodes); setEdges(next.edges); setGroups(next.groups);
  }
  const myNewtTaskController = useMyNewt({
    ask,
    nodes, projectId, projectName,
    catalog: myNewtCatalog,
    presets: newtPresets.items, insertPreset: newtPresets.insertForAgent,
    insertLocalWorkflow: (id, payload = {}) => {
      const graph = buildMyNewtLocalWorkflow(id, {
        bindings: payload.bindings, copies: payload.copies, sourceNodes: newtCanvasGraph().nodes,
        catalog: myNewtCatalog,
        createData: (type, label) => {
          const data = createNodeData(type, label, nodesRef.current.filter(node => node.type === type).length + 1);
          const needsDirector = id === "director" || id === "music-video";
          if (needsDirector && ["skillDirector", "videoModel"].includes(type)) {
            const model = enabledVideoModels.find(videoModelSupportsFilmDirector);
            if (!model) throw new Error("Enable a Seedance or HappyWan model for Director.");
            if (type === "videoModel") Object.assign(data, videoModelSelectionPatch(data, model));
            else data.skillVideoModel = model;
          }
          return newtCreationData(type, data, {}, { directorRequired: needsDirector });
        },
        nodeWidth: (node) => { const rect = placementRect(node); return rect.right - rect.left; }
      });
      for (const edge of graph.edges) {
        // Template wiring joins fresh, empty nodes; no generated output is required yet.
        const source = graph.nodes.find((node) => node.id === edge.from.nodeId);
        const target = graph.nodes.find((node) => node.id === edge.to.nodeId);
        const error = getPortCompatibilityError(source, edge.from.port, target, edge.to.port);
        if (error) throw new Error(error);
      }
      return newtPresets.insertGraphForAgent(graph);
    },
    duplicateLocal: (nodeIds, count) => newtPresets.insertGraphForAgent(buildMyNewtDuplicateGraph(newtCanvasGraph(), nodeIds, count), { preserveIncoming: true }),
    saveProject: () => saveProjectRef.current({ preserveProjectId: true }),
    renameProject: (name) => setProjectName(name),
    settlePlacement: id => settleNewNodePlacement(id, true),
    arrange: (nodeIds, layoutBlocks) => {
      const graph = newtCanvasGraph();
      const next = arrangeMyNewtCanvas(graph, nodeIds, { layoutBlocks, bounds: new Map(graph.nodes.map(node => [node.id, placementRect(node)])) });
      if (next.changed) {
        pushUndoSnapshot(newtCanvasId()); applyNewtCanvasGraph(next);
        schedulePortPositionRefresh();
      }
      return { arrangedIds: nodeIds, changed: next.changed };
    },
    cleanup: nodeIds => {
      const graph = newtCanvasGraph();
      if (graph.groups.some(group => group.locked && group.nodeIds.some(id => nodeIds.includes(id)))) {
        throw new Error("Unlock the group before deleting its nodes.");
      }
      const next = removeMyNewtCanvasNodes(graph, nodeIds);
      pushUndoSnapshot(newtCanvasId()); applyNewtCanvasGraph(next);
      setSelectedNodeIds(current => current.filter(id => !nodeIds.includes(id))); setSelectedEdgeId(null);
      schedulePortPositionRefresh();
      return { removedIds: nodeIds, filesDeleted: false };
    },
    getGraph: () => ({ ...newtCanvasGraph(), selectedNodeIds: newtCanvasId() === activeCanvasRef.current ? selectedNodeIds : [] }),
    restore: (graph) => {
      pushUndoSnapshot(newtCanvasId());
      const restored = normalizeEditorGraph(graph.nodes, graph.edges, graph.groups);
      applyNewtCanvasGraph(restored);
      setSelectedNodeIds([]); setSelectedEdgeId(null);
    },
    focusNode: (id) => {
      const node = nodesRef.current.find((item) => item.id === id), canvas = canvasRef.current?.getBoundingClientRect();
      if (!node || !canvas || node.canvasId !== activeCanvasRef.current) return;
      setSelectedNodeIds([id]); setSelectedEdgeId(null);
      const rect = placementRect(node), scale = Math.min(1, Math.max(0.2, (canvas.height - 100) / (rect.bottom - rect.top)));
      setViewport({ x: canvas.width / 2 - (rect.left + rect.right) * scale / 2, y: canvas.height / 2 - (rect.top + rect.bottom) * scale / 2, scale });
    },
    describeRun: (node, stage) => {
      if (node.data.nodeDisabled) throw new Error("Enable the node before running it.");
      const byNode = buildIncomingByNode(nodesRef.current, edgesRef.current), incoming = byNode[node.id] || {};
      if (hasBatchInputs(incoming)) throw new Error("Run Batch from the connected model on the canvas.");
      const data = node.data, count = Math.max(1, Number(data.batchCount) || 1);
      const base = { title: data.title || node.type, stage, provider: generationProvider, count, references: [] };
      if (node.type === "imageModel" || isCoverageNode(node)) {
        const prompt = connectedText(incoming.promptIn) || data.prompt || "";
        const references = connectedImagePromptItems(isCoverageNode(node) ? incoming.imageIn || [] : imageReferenceConnectionsForModel(data.model, incoming), byNode, { includeComposerCharacterBindings: true, prompt });
        const settings = { model: data.model, resolution: data.resolution, aspectRatio: data.aspectRatio, quality: data.quality || "high", ...(isOpenAiImage26Model(data.model) ? { background: normalizeOpenAiImage26Background(data.background) } : {}), batchCount: isCoverageNode(node) ? 9 : count, referenceCount: references.length, provider: generationProvider };
        return { ...base, ...settings, count: settings.batchCount, references, prompt: isCoverageNode(node) ? `Nine ${data.coverageMethod || "Standard"} camera-angle generations` : buildEffectiveImagePrompt(prompt, imageInstructionSourcesForModel(data.model, incoming), data.aspectRatio, byNode, references), estimatedCost: estimateImageRunCost(settings) };
      }
      if (node.type === "videoModel") {
        const issue = videoDirectorRunIssue(node, incoming, byNode);
        if (issue) throw new Error(issue);
        const director = videoModelSupportsFilmDirector(data.model) && connectedDirectorPackageSource(incoming.directorIn);
        const pack = director ? directorPackageForVideo(director, byNode) : null;
        const model = pack ? normalizeFilmDirectorVideoModel(pack.videoModel, data.model) : data.model;
        const display = pack ? expandVideoDirectorPackageIncoming(incoming, byNode, { includeCharacters: videoModelSupportsCharacterInput(model) }) : { ...incoming, directorIn: [] };
        const references = uniqueAssetItems([...(pack?.styleReferences || []), ...connectedAssetItems(display.referenceImageIn), ...connectedCharacterReferences(display.characterIn).map((item) => ({ ...item, type: "image" })), ...connectedAssetItems(display.referenceVideoIn), ...connectedAssetItems(display.referenceAudioIn), ...connectedAssetItems(display.startFrameIn), ...connectedAssetItems(display.endFrameIn)]);
        const settings = { model, duration: pack ? filmDirectorVideoDuration(model, pack.durationSeconds, data.duration) : data.duration, resolution: pack ? filmDirectorVideoResolution(model, pack.resolution, data.resolution) : data.resolution, aspectRatio: pack ? filmDirectorVideoAspectRatio(model, pack.aspectRatio, data.aspectRatio) : data.aspectRatio, generateAudio: pack ? filmDirectorVideoGenerateAudio(pack.audioMode, normalizeVideoGenerateAudio(data.generateAudio)) : normalizeVideoGenerateAudio(data.generateAudio), batchCount: count, hasVideoReference: connectedAssetItems(display.referenceVideoIn).length > 0,
          referenceImageCount: uniqueAssetItems([...(pack?.styleReferences || []), ...connectedAssetItems(display.referenceImageIn), ...connectedCharacterReferences(display.characterIn).map(item => ({ url: item.url, label: item.label, type: "image" }))]).length,
          startFrameCount: connectedAssetItems(display.startFrameIn).length, endFrameCount: connectedAssetItems(display.endFrameIn).length,
          audioReferenceCount: connectedAssetItems(display.referenceAudioIn).length, provider: generationProvider };
        if (isSeedance25Model(model) && data.seedanceTask === "edit") Object.assign(settings, { seedanceTask: "edit", duration: "Auto", aspectRatio: "Auto" });
        if (isSeedance25Model(model) && (pack ? pack.seedanceDraft : data.seedanceDraft) === true) Object.assign(settings, { seedanceDraft: true, resolution: "480p" });
        if (settings.seedanceTask !== "edit" && /auto/i.test(String(settings.duration))) throw new Error("Choose an explicit video duration before running Newt.");
        const prompt = [connectedDirectorPackageText(display.directorIn, byNode), connectedText(incoming.promptIn) || data.prompt].filter(Boolean).join("\n\n");
        return { ...base, ...settings, references, prompt: buildEffectiveVideoPrompt(prompt, display, byNode, model, pack), audio: settings.generateAudio ? "Audio on" : "Audio off", estimatedCost: estimateVideoRunCost(settings) };
      }
      if (node.type === "storyboard") {
        const references = storyboardImagePromptItems(node, incoming, byNode);
        const count = normalizedStoryboardFrames(data.storyboardFrames).length;
        const settings = { ...storyboardImageSettings({ ...data, resolution: storyboardResolutionForNode(node), aspectRatio: storyboardAspectRatioForNode(node) }, generationProvider), batchCount: count, referenceCount: references.length, provider: generationProvider };
        return { ...base, ...settings, count: stage === "generate" ? count : undefined, references, estimatedCost: stage === "generate" ? estimateImageRunCost(settings) : stage === "export" ? 0 : null, additionalUsage: stage !== "export" };
      }
      if (node.type === "character") {
        const references = [data.characterPortrait, ...(data.characterWardrobes || [])].filter(Boolean).map((item) => ({ url: item.localUrl || item.url, label: item.name || item.fileName || "Character reference" }));
        const count = (1 + characterWardrobesForGeneration(data).length) * (data.cuVideoGeneration ? 2 : 1);
        const settings = { model: normalizeCharacterSheetModel(data.characterSheetModel), resolution: isSeedream55Model(data.characterSheetModel) ? "2K" : "4K", aspectRatio: "16:9", quality: "high", batchCount: count, referenceCount: 2, provider: generationProvider };
        return { ...base, ...settings, count, references, upperBound: true, estimatedCost: estimateImageRunCost(settings) };
      }
      return { ...base, model: "OpenAI LLM", provider: "Enabled LLM provider", count: undefined, estimatedCost: null, additionalUsage: true };
    },
    update: (id, patch) => {
      const node = nodesRef.current.find((item) => item.id === id);
      const selectionPatch = patch.model && node?.type === "imageModel" ? imageModelSelectionPatch(node.data, patch.model) : patch.model && node?.type === "videoModel" ? videoModelSelectionPatch(node.data, patch.model) : {};
      updateNode(id, { ...selectionPatch, ...patch });
    }, snapshot: () => pushUndoSnapshot(newtCanvasId()), connectionError: getConnectionError,
    validateOptions: validateMyNewtOptions,
    create: (type, request) => {
      const graph = newtCanvasGraph().nodes;
      const id = createNodeId(type);
      const label = nodeCatalog.find((entry) => entry.type === type)?.label || type;
      const data = createNodeData(type, label, graph.filter((node) => node.type === type).length + 1);
      const patch = { ...(request.patch || {}), ...(request.title ? { title: request.title } : {}) };
      validateMyNewtPatch({ id, type, data }, patch, { allowExisting: true }, [id]);
      const next = { id, type, canvasId: newtCanvasId(), x: Number.isFinite(request.x) ? Math.min(50000, Math.max(-50000, request.x)) : graphBoundsForNodes(graph).right + 80, y: Number.isFinite(request.y) ? Math.min(50000, Math.max(-50000, request.y)) : 120, data: newtCreationData(type, data, patch) };
      const rect = placementRect(next);
      Object.assign(next, nonOverlappingGridPosition({ width: rect.right - rect.left, height: rect.bottom - rect.top }, next, occupiedPlacementRects(new Set(), next.canvasId)));
      pushUndoSnapshot(newtCanvasId());
      nodesRef.current = [...nodesRef.current, next]; setNodes(nodesRef.current);
      return settleNewNodePlacement(id, true);
    },
    connect: (from, to) => {
      const source = nodesRef.current.find((node) => node.id === from.nodeId);
      const color = getNodeConfig(source.type).output.find((port) => port.id === from.port)?.color || portColors.image;
      setEdges((current) => normalizeEdgesForCurrentGraph([...current, { id: createNodeId("edge"), from, to, color }], nodesRef.current));
    },
    assign: (node, url, role) => {
      const mediaType = /\.(mp4|mov|webm|mkv|m4v)$/i.test(url) ? "video" : /\.(mp3|wav|aac|m4a|ogg|flac)$/i.test(url) ? "audio" : "image";
      const item = { url, type: mediaType, label: fileNameFromLocalUrl(url) };
      if (["image", "video", "audio"].includes(node.type) && role === "source" && mediaType === node.type) return importOutputAssetToMediaNode(node, item);
      if (node.type === "character" && mediaType === "image") {
        if (role === "portrait") return importOutputAssetToCharacterPortrait(node, item);
        if (role === "wardrobe" && !node.data.activated && !node.data.characterBaseSheet) return importOutputAssetToCharacterWardrobes(node, item);
      }
      throw new Error("Assign a matching media source, or a portrait/wardrobe to a new Character before generation. Existing wardrobe changes require manual operation.");
    },
    run: (node, stage) => {
      if (node.data.nodeDisabled) throw new Error("Enable the node before running it.");
      if (hasBatchInputs(buildIncomingByNode(nodesRef.current, edgesRef.current)[node.id])) throw new Error("Run Batch from the connected model on the canvas.");
      if (node.type === "character") return activateCharacterNode(node);
      if (node.type === "storyboard") {
        if (stage === "plan") return planStoryboardNode(node);
        if (stage === "generate") return generateStoryboardNode(node);
        if (stage === "export") return prepareStoryboardBoard(node).then(url => {
          if (!url) throw new Error(nodesRef.current.find(item => item.id === node.id)?.data.storyboardBoardError || "Storyboard output is not ready. Generate at least one panel and wait for active work to finish.");
          return url;
        });
        throw new Error("Choose storyboard stage plan, generate, or export.");
      }
      if (node.type === "skillDirector") {
        if (!myNewtRunStages.skillDirector.includes(stage)) throw new Error("Choose Director stage style, motion, shotList, build, or revise.");
        if (stage === "revise" && (!node.data.skillDirectorBuilt || !String(node.data.skillDirectorRevisionNotes || "").trim())) throw new Error("Director revisions require a built scene and revision notes.");
        return runNode({ ...node, data: { ...node.data, skillDirectorAction: stage } });
      }
      return runNode(node);
    }
  });

  const newtLearning = useNewtLearning({ ask, projectId, projectName, nodes, edges, canvases, activeCanvasId, selectedNodeIds,
    available: nodes.some(node => node.type === "myNewt"),
    localOnly: nodes.find(node => node.type === "myNewt")?.data.localOnly === true,
    agentBusy: myNewtTaskController.busy || myNewtTaskController.job?.status === "running" || nodes.some(node => node.type === "myNewt" && node.data.myNewtSummary?.status === "running") });
  const myNewtController = { ...myNewtTaskController, learning: newtLearning, modelOptions: { image: enabledImageModels, video: enabledVideoModels } };
  const canvasCallbacks = useCanvasCallbacks({ updateSelectionBounds, selectEdge });
  const cardCallbacks = useCanvasCallbacks({
    onDragStart: startNodeDrag,
    onRemove: removeNode,
    onUpdate: updateNode,
    onConnectStart: startConnection,
    onDisconnectInput: disconnectInputPort,
    onRun: runNode,
    onUpload: uploadMediaAsset,
    onOutputImport: importOutputAssetToMediaNode,
    onTransferImagesUpload: uploadTransferImages,
    onTransferOutputImport: importOutputAssetToTransferNode,
    onTransferImageRemove: removeTransferImage,
    onTransferActivate: activateTransferNode,
    onTransferUnlock: unlockTransferNode,
    onCharacterPortraitUpload: uploadCharacterPortrait,
    onCharacterPortraitImport: importOutputAssetToCharacterPortrait,
    onCharacterWardrobesUpload: uploadCharacterWardrobes,
    onCharacterWardrobeImport: importOutputAssetToCharacterWardrobes,
    onCharacterVoicesUpload: uploadCharacterVoices,
    onCharacterWardrobeRemove: removeCharacterWardrobe,
    onCharacterWardrobeRegenerate: regenerateCharacterWardrobe,
    onCharacterCustomSheetRemove: removeCharacterCustomSheet,
    onCharacterVoiceRemove: removeCharacterVoice,
    onCharacterActivate: activateCharacterNode,
    onCharacterUnlock: unlockCharacterNode,
    onStoryboardPlan: planStoryboardNode,
    onStoryboardGenerateAll: generateStoryboardNode,
    onStoryboardRevise: reviseStoryboardNode,
    onStoryboardReview: reviewStoryboardSequence,
    onStoryboardGenerateFrame: generateStoryboardFrame,
    onStoryboardExport: exportStoryboardBoard,
    onStoryboardPrepare: prepareStoryboardBoard,
    onStoryboardFrameImport: importImageToStoryboardFrame,
    onUndoSnapshot: pushUndoSnapshot,
    onPreviewResizeStart: startPreviewResize,
    onPlainTextResizeStart: startPlainTextResize,
    onPreviewOpen: openMediaPreview,
    onPreviewLayoutExport: exportPreviewLayoutBoard,
    onFrameItCapture: captureFrameItFrame,
    onEditorStillCaptured: captureEditorStill,
    onImageEditorExport: addImageEditorOutput,
    onFrameItGenerate: generateFrameItMedia,
    onCanvasPanStart: beginCanvasPan
  });

  return (
    <section className={`node-workspace ${toolbarCollapsed ? "toolbar-collapsed" : ""} ${outputsCollapsed ? "outputs-collapsed" : "outputs-open"}`} style={{ "--output-drawer-width": `${outputDrawerWidth}px` }}>
      {newtLearning.dialog && <React.Suspense fallback={null}><NewtLearningDialog key={projectId} learning={newtLearning} /></React.Suspense>}
      {newtPresets.draft && <NewtPresetDialog controller={newtPresets} />}
      {unsavedPrompt && (
        <UnsavedWorkflowPrompt
          actionLabel={unsavedPrompt.actionLabel}
          saving={unsavedPrompt.saving}
          error={unsavedPrompt.error}
          onDecision={resolveUnsavedWorkflowPrompt}
        />
      )}
      {previewLightboxItem && (
        <OutputPreviewLightbox
          item={previewLightboxItem}
          onApplyImageEdit={applyPreviewLayoutImageEdit}
          onRestoreImageEdit={restorePreviewLayoutImageEdit}
          onAcceptAiEdit={acceptAiImageEdit}
          workflowContext={workflowRequestContext()}
          imageEditProvider={imageEditProvider}
          showApiCosts={nodePreferences?.showApiCosts === true}
          onClose={closeMediaPreview}
        />
      )}
      {toolbarCollapsed && (
        <button className="sidebar-restore" onClick={() => setToolbarCollapsed(false)} title="Show node palette">
          <PanelLeftOpen size={17} />
        </button>
      )}
      <aside className="node-toolbar">
        <div className="toolbar-header">
          {!toolbarCollapsed && <>
          <SidebarMenu label="File" icon={FolderOpen} open={fileMenuOpen} onOpenChange={setFileMenuOpen} menuClassName="file-menu-list">
                <button type="button" role="menuitem" onClick={startNewProject} title="Start a new project"><Plus size={15} /><span>New Project</span></button>
                <button type="button" role="menuitem" onClick={() => saveProject()} title="Save project">
                  <Save size={15} />
                  <span>Save</span>
                </button>
                <button type="button" role="menuitem" onClick={() => saveProjectAsLocalFile()} title={projectPackagePath ? `Save As portable package. Current package: ${projectPackagePath}` : "Save as portable workflow package"}>
                  <Save size={15} />
                  <span>Save As</span>
                </button>
                <button type="button" role="menuitem" onClick={() => openWorkflowFromSystemPicker()} title="Open workflow package JSON">
                  <FolderOpen size={15} />
                  <span>Open</span>
                </button>
                <button type="button" role="menuitem" onClick={() => importWorkflowFromSystemPicker()} title="Import a project as new canvases">
                  <Download size={15} />
                  <span>Import as Canvases</span>
                </button>
          </SidebarMenu>
          <SidebarMenu label="Recent Projects" icon={FolderClock} open={projectMenuOpen} onOpenChange={setProjectMenuOpen}>
                {projects.length ? (
                  projects.map((project) => (
                    <div className="project-menu-row" role="none" key={project.id}>
                      <button type="button" role="menuitem" className="project-load" onClick={() => loadProject(project.id)} title={`Load ${project.fileName || project.name}`}>
                        {project.name}
                      </button>
                      <button type="button" role="menuitem" className="project-delete" onClick={() => deleteProject(project)} title={`Remove ${project.registryFileName || project.fileName || project.name} from dropdown`} aria-label={`Remove ${project.name} from recent projects`}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))
                ) : (
                  <small>No saved workflows</small>
                )}
          </SidebarMenu>
          <PresetWorkflowPicker controller={newtPresets} insertionDisabled={myNewtTaskController.busy || myNewtTaskController.job?.status === "running" || nodes.some(node => node.type === "myNewt" && node.data.myNewtSummary?.status === "running")} />
          <CanvasSnapToggle enabled={snapToGrid} onToggle={toggleCanvasSnap} />
          </>}
          <button className="sidebar-hide" onClick={() => { setFileMenuOpen(false); setProjectMenuOpen(false); setToolbarCollapsed(true); }} title="Hide node palette" aria-label="Hide node palette">
            <PanelLeftClose size={16} />
          </button>
        </div>
        <div className="project-tools">
          <input value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="Project name" aria-label="Project name" />
          <input
            ref={workflowFileInputRef}
            className="workflow-file-input"
            type="file"
            accept="application/json,.json"
            onChange={(event) => openWorkflowFile(event.target.files?.[0])}
          />
        </div>
        {visibleNodeCatalog.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.type} onClick={(event) => addNode(item.type, pointerNodePosition(event))} title={`Add ${item.label}`}>
              <Icon size={17} />
              <span>{item.label}</span>
              <Plus size={14} />
            </button>
          );
        })}
      </aside>

      <div className="project-canvas-area">
      <CanvasTabs canvases={canvases} activeId={activeCanvasId} activity={canvasActivity} selectedCount={selectedNodeIds.length}
        outputsCollapsed={outputsCollapsed} onShowOutputs={() => setOutputsCollapsed(false)}
        onSelect={id => switchCanvas(id, { focusCanvas: false })} onAdd={addCanvas} onRename={(id, name) => setCanvases(current => current.map(item => item.id === id ? { ...item, name: canvasName(name) } : item))}
        onReorder={reorderCanvas} onDuplicate={duplicateCanvas} onDelete={deleteCanvas} onTransfer={transferSelection} />
      {newtLearning.hasSession && <NewtLearningControls key={projectId} learning={newtLearning} compact />}
      <div
        ref={canvasRef}
        id="project-active-canvas"
        role="tabpanel"
        aria-label={canvases.find(item => item.id === activeCanvasId)?.name || "Canvas"}
        className="node-canvas"
        tabIndex={-1}
        onPointerDown={startCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishConnection}
        onPointerCancel={() => { setDraftEdge(null); stopNodeDrag(); }}
        onContextMenu={openCanvasContextMenu}
        onDragOver={handleCanvasDragOver}
        onDrop={handleCanvasDrop}
      >
        <div ref={gridRef} className="node-canvas-grid" aria-hidden="true" />
        <div
          ref={sceneRef}
          className="node-scene"
          onContextMenu={event => openNodeActions(event)}
          style={{
            transform: `translate3d(${viewportRef.current.x}px, ${viewportRef.current.y}px, 0) scale(${viewportRef.current.scale})`
          }}
        >
          {visibleGraph.groups.filter(group => !groupView.cards.has(group.id) && !groupView.hiddenGroups.has(group.id)).map((group) => (
            <GroupBackdrop
              key={group.id}
              group={group}
              colors={namedColorPalette}
              toggle={toggleGroup}
              onDragStart={startGroupDrag}
              onResizeStart={startGroupResize}
              onUpdate={updateGroup}
              onRemove={removeGroup}
            />
          ))}

          <svg className="edge-layer">
            {groupView.edges.map((edge) => {
              const from = visiblePortPoint(edge.from.nodeId, edge.from.port);
              const to = visiblePortPoint(edge.to.nodeId, edge.to.port);
              return (
                <EdgePath
                  key={edge.id}
                  edgeId={edge.id}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  color={edge.color}
                  selected={selectedEdgeId === edge.id}
                  active={activeEdgeIds.has(edge.id) && !sceneActivity.unusedEdges.has(edge.id)}
                  inactive={inactiveEdgeIds.has(edge.id) || sceneActivity.unusedEdges.has(edge.id)}
                  onSelect={canvasCallbacks.selectEdge}
                  onHover={setHoveredEdge}
                  trace={tracedEdges?.size ? tracedEdges.has(edge.id) ? "traced" : "untraced" : ""}
                />
              );
            })}
          {draftEdge && <EdgePath x1={draftEdge.start.x} y1={draftEdge.start.y} x2={draftEdge.x} y2={draftEdge.y} color={draftEdge.color} draft />}
          {dragState?.type === "marquee" && <SelectionMarquee start={dragState.start} current={dragState.current} />}
          </svg>

          <PortMatches.Provider value={matchingPorts}>
          {[...groupView.cards.values()].map(card => (
            <CompactGroup key={card.group.id} card={card} icons={nodeIcons} selected={card.members.every(node => selectedNodeSet.has(node.id))}
              toggle={toggleGroup} onDragStart={startGroupDrag} onConnectStart={startConnection}
              onDisconnectInput={disconnectInputPort} onPreview={openMediaPreview} />
          ))}
          <DirectorConfirmationContext.Provider value={askDirector}>
          <GroupPorts.Provider value={groupPorts}>
          {nodes.map((node) => (
            <CanvasNodeCard
              {...cardCallbacks}
              key={node.id}
              hidden={node.canvasId !== activeCanvasId || groupView.owner.has(node.id)}
              previewZoom={node.type === "preview" && ["layout", "compare"].includes(node.data.previewTab) ? viewport.scale : undefined}
              groupLocked={groupView.lockedIds.has(node.id)}
              myNewtController={node.type === "myNewt" ? myNewtController : undefined}
              assistantTargets={node.type === "text" ? assistantImageTargets(node.id, nodes, edges)
                .map(target => groupView.lockedIds.has(target.id) ? { ...target, modelLocked: true } : target) : undefined}
              autoImageModel={node.type === "text" ? assistantNewModelChoice(node, nodes, edges, assistantSettings)?.model : undefined}
              node={node}
              workflowContext={cardContext}
              connectedPortKeys={connectedPortKeys}
              incomingByNode={cardInputs.get(node.id)}
              imageEditorThumbnailDrag={node.type === "imageEditor" ? imageEditorThumbnailDrag : undefined}
              running={node.data.status === "running"}
              transferCompiling={compilingTransferNodeId === node.id}
              selected={selectedNodeSet.has(node.id)}
              tagHighlight={referenceTagHighlights.get(node.id)}
              sceneUnused={sceneActivity.unusedNodes.has(node.id)}
              imageModelOptions={enabledImageModels}
              videoModelOptions={enabledVideoModels}
              generationProvider={generationProvider}
              showApiCosts={nodePreferences?.showApiCosts === true}
            />
          ))}
          </GroupPorts.Provider>
          </DirectorConfirmationContext.Provider>
          </PortMatches.Provider>
        </div>
        {showSelectionActions && selectionBounds && (
          <SelectionActionBar
            bounds={selectionBounds}
            viewport={viewport}
            selectedCount={selectedNodeIds.length}
            runnableCount={selectedRunAllCount}
            onRunAll={runSelectedNodes}
            onGroup={createGroupFromSelection}
            onBatch={createBatchFromSelection}
            onSavePreset={newtPresets.beginSave}
            onMoveStart={startSelectionMove}
            onArrange={arrangeSelectedNodes}
          />
        )}
        {contextMenu && (
          <div ref={contextMenuRef} className="node-context-menu" style={{ left: contextMenu.x, top: contextMenu.y }}>
            {visibleNodeCatalog.map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.type} onClick={() => addNode(item.type, contextMenu.scene)}>
                  <Icon size={15} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      </div>
      {directorConfirmation}
      {confirmation}
      {actionMenu && <ActionMenu menu={actionMenu} close={() => setActionMenu(null)} act={handleNodeAction} />}
      {nodeDialog?.action === "ask" && <AskNodeDialog subject={nodeDialog} workflowContext={workflowRequestContext()} close={() => setNodeDialog(null)} />}
      {nodeDialog?.action === "recipe" && <RecipeDialog key={nodeDialog.item.url} item={nodeDialog.item} projectId={projectId} projectName={projectName} close={() => setNodeDialog(null)} recreate={recreateSetup}
        history={outputHistory.find(entry => historyProjectMatches(entry, projectId, projectName) && historyOutputUrls(entry).includes(nodeDialog.item.url))} />}
      {!outputsCollapsed && (
        <ProjectOutputDrawer
          items={projectOutputs}
          onItemMenu={openNodeActions}
          scope={outputScope}
          onScopeChange={setOutputScope}
          width={outputDrawerWidth}
          onResize={resizeOutputDrawer}
          onClose={() => setOutputsCollapsed(true)}
          onPreviewOpen={openMediaPreview}
          outputDragMime={outputDragMime}
        />
      )}
    </section>
  );
}

function nodeColorForData(data = {}) {
  return groupPalette.includes(data.nodeColor) ? data.nodeColor : "";
}

function NodeColorPicker({ color, onChange }) {
  const pickerRef = React.useRef(null);
  const [open, setOpen] = React.useState(false);
  const activeOption = nodeColorPalette.find((option) => option.color === color) || nodeColorPalette[0];

  React.useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (!pickerRef.current?.contains(event.target)) setOpen(false);
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function selectColor(nextColor) {
    onChange(nextColor);
    setOpen(false);
  }

  return (
    <div className="node-color-picker" ref={pickerRef} onPointerDown={(event) => event.stopPropagation()}>
      <button
        type="button"
        className={`node-color-current ${activeOption.color ? "" : "neutral"}`}
        style={{ "--swatch-color": activeOption.color || "#202020" }}
        onClick={() => setOpen((value) => !value)}
        title={`Node color: ${activeOption.label}`}
        aria-label={`Node color: ${activeOption.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
      />
      {open && (
        <div className="node-color-menu" role="menu" aria-label="Node color">
          {nodeColorPalette.map((option) => (
            <button
              key={option.label}
              type="button"
              className={`node-color-swatch ${option.color ? "" : "neutral"} ${option.color === color ? "active" : ""}`}
              style={{ "--swatch-color": option.color || "#202020" }}
              onClick={() => selectColor(option.color)}
              title={option.label}
              aria-label={option.label}
              role="menuitem"
            />
          ))}
        </div>
      )}
    </div>
  );
}

function isCanvasSurface(target, canvas) {
  return target === canvas || target.classList?.contains("node-scene") || target.classList?.contains("edge-layer") || target.classList?.contains("frame-it-canvas");
}

function textareaCanConsumeWheel(textarea, deltaY) {
  if (!textarea || Math.abs(Number(deltaY) || 0) < 0.01 || textarea.scrollHeight <= textarea.clientHeight) return false;
  if (deltaY < 0) return textarea.scrollTop > 0;
  return textarea.scrollTop + textarea.clientHeight < textarea.scrollHeight - 1;
}

function nodeTextareaStorageKey(textarea, index) {
  const descriptor =
    textarea.getAttribute("aria-label") ||
    textarea.getAttribute("name") ||
    textarea.getAttribute("placeholder") ||
    textarea.className ||
    "textarea";
  return `${index}:${String(descriptor).replace(/\s+/g, " ").trim().slice(0, 90)}`;
}

function normalizedTextareaHeights(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .map(([key, height]) => [key, Number(height)])
      .filter(([key, height]) => key && Number.isFinite(height) && height >= 40 && height <= 1400)
  );
}

function textareaLayoutHeight(textarea) {
  const inlineHeight = Number.parseFloat(textarea.style.height || "");
  if (Number.isFinite(inlineHeight) && inlineHeight > 0) return inlineHeight;
  const computedHeight = Number.parseFloat(window.getComputedStyle(textarea).height || "");
  if (Number.isFinite(computedHeight) && computedHeight > 0) return computedHeight;
  return textarea.offsetHeight;
}

function mergeTextareaHeightsFromCanvas(nodes = [], canvas) {
  if (!canvas) return nodes;
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const captured = new Map();
  canvas.querySelectorAll("[data-node-card-id]").forEach((card) => {
    if (card.hidden) return;
    const nodeId = card.getAttribute("data-node-card-id");
    if (!nodeMap.has(nodeId)) return;
    const heights = normalizedTextareaHeights(nodeMap.get(nodeId)?.data?.textareaHeights);
    card.querySelectorAll("textarea").forEach((textarea, index) => {
      const height = Math.round(textareaLayoutHeight(textarea));
      if (!Number.isFinite(height) || height < 40 || height > 1400) return;
      heights[nodeTextareaStorageKey(textarea, index)] = height;
    });
    captured.set(nodeId, heights);
  });

  if (!captured.size) return nodes;
  let changed = false;
  const nextNodes = nodes.map((node) => {
    const heights = captured.get(node.id);
    if (!heights) return node;
    const currentHeights = normalizedTextareaHeights(node.data?.textareaHeights);
    const same =
      Object.keys(heights).length === Object.keys(currentHeights).length &&
      Object.entries(heights).every(([key, value]) => currentHeights[key] === value);
    if (same) return node;
    changed = true;
    return {
      ...node,
      data: {
        ...node.data,
        textareaHeights: heights
      }
    };
  });
  return changed ? nextNodes : nodes;
}

const CanvasNodeCard = React.memo(NodeCard);

function NodeCard({
  node,
  previewZoom,
  assistantTargets = [],
  autoImageModel,
  hidden = false,
  groupLocked = false,
  workflowContext,
  myNewtController,
  onDragStart,
  onRemove,
  onUpdate,
  onConnectStart,
  onDisconnectInput,
  connectedPortKeys,
  incomingByNode = {},
  onRun,
  onUpload,
  onOutputImport,
  onTransferImagesUpload,
  onTransferOutputImport,
  onTransferImageRemove,
  onTransferActivate,
  onTransferUnlock,
  onCharacterPortraitUpload,
  onCharacterPortraitImport,
  onCharacterWardrobesUpload,
  onCharacterWardrobeImport,
  onCharacterVoicesUpload,
  onCharacterWardrobeRemove,
  onCharacterWardrobeRegenerate,
  onCharacterCustomSheetRemove,
  onCharacterVoiceRemove,
  onCharacterActivate,
  onCharacterUnlock,
  onStoryboardPlan,
  onStoryboardGenerateAll,
  onStoryboardRevise,
  onStoryboardReview,
  onStoryboardGenerateFrame,
  onStoryboardExport,
  onStoryboardPrepare,
  onStoryboardFrameImport,
  onUndoSnapshot,
  onPreviewResizeStart,
  onPlainTextResizeStart,
  onPreviewOpen,
  onPreviewLayoutExport,
  onFrameItCapture,
  onEditorStillCaptured,
  onImageEditorExport,
  imageEditorThumbnailDrag,
  onFrameItGenerate,
  onCanvasPanStart,
  running,
  transferCompiling,
  selected,
  tagHighlight,
  sceneUnused,
  imageModelOptions,
  videoModelOptions,
  generationProvider,
  showApiCosts = false
}) {
  const incoming = incomingByNode[node.id] || {};
  const config = getNodeConfig(node.type);
  const Icon = config.icon;
  const nodeColor = node.type === "myNewt" ? myNewtHighlightColor(node.data) : nodeColorForData(node.data);
  const nodeHelp = nodeHelpContent[node.type] || {
    title: configTitleFallback(node.type),
    lines: ["Use this node as part of a connected NewtNode workflow."]
  };
  const [editingTitle, setEditingTitle] = React.useState(false);
  const [infoOpen, setInfoOpen] = React.useState(false);
  const [draftTitle, setDraftTitle] = React.useState(node.data.title || "");
  const cardRef = React.useRef(null);

  React.useEffect(() => {
    if (!editingTitle) {
      setDraftTitle(node.data.title || "");
    }
  }, [node.data.title, editingTitle]);

  React.useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const savedHeights = normalizedTextareaHeights(node.data.textareaHeights);
    card.querySelectorAll("textarea").forEach((textarea, index) => {
      const savedHeight = savedHeights[nodeTextareaStorageKey(textarea, index)];
      if (!savedHeight) return;
      textarea.style.height = `${savedHeight}px`;
    });
  }, [node.id, node.type, node.data.textareaHeights]);

  React.useEffect(() => {
    if (!infoOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") setInfoOpen(false);
    }
    function handlePointerDown(event) {
      if (!cardRef.current?.contains(event.target)) setInfoOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [infoOpen]);

  function commitTitleEdit() {
    const title = draftTitle.trim() || node.data.title || configTitleFallback(node.type);
    onUpdate(node.id, { title });
    setDraftTitle(title);
    setEditingTitle(false);
  }

  function cancelTitleEdit() {
    setDraftTitle(node.data.title || "");
    setEditingTitle(false);
  }

  const moodBoardScalable = node.type === "transfer" && node.data.locked && node.data.activated && node.data.resultUrl;
  const storyboardScalable = node.type === "storyboard";
  const frameItScalable = isFrameItNode(node);
  const utilityFrameItClass = node.type === "utility" && frameItScalable ? "utility-frame-it" : "";
  const utilityModel3DClass = node.type === "utility" && isModel3DNode(node) ? "utility-3d" : "";
  const utilityReframeClass = node.type === "utility" && isReframeNode(node) ? "utility-reframe" : "";
  const utilityLayersClass = isLayersNode(node) ? "utility-layers" : "";
  const plainTextSize = node.type === "plainText" ? normalizePlainTextNodeSize(node.data) : null;

  return (
    <article
      ref={cardRef}
      hidden={hidden}
      inert={hidden || groupLocked ? true : undefined}
      data-node-disabled={node.data.nodeDisabled || undefined}
      data-scene-unused={sceneUnused || undefined}
      className={`node-card ${node.type === "composer" ? "node-type-composer" : `${node.type} node-type-${node.type}`} ${utilityFrameItClass} ${utilityModel3DClass} ${utilityReframeClass} ${utilityLayersClass} ${nodeColor ? "has-node-color" : ""} ${selected ? "selected" : ""} ${tagHighlight ? "reference-tag-highlighted" : ""} ${moodBoardScalable ? "mood-board-scalable" : ""} ${storyboardScalable ? "storyboard-scalable" : ""} ${frameItScalable ? "frame-it-scalable" : ""}`}
      style={{
        transform: `translate(${node.x}px, ${node.y}px)`,
        "--preview-scale": node.data.previewScale || 1,
        "--node-color": nodeColor || "transparent",
        "--mood-board-scale": moodBoardScalable ? node.data.moodBoardScale || 1 : 1,
        "--storyboard-scale": storyboardScalable ? node.data.storyboardScale || 1 : 1,
        "--frame-it-scale": frameItScalable ? node.data.frameItScale || 1 : 1,
        "--text-node-width": plainTextSize ? `${plainTextSize.width}px` : undefined,
        "--text-node-height": plainTextSize ? `${plainTextSize.height}px` : undefined,
        "--editor-node-width": node.type === "editor" ? `${normalizeEditorNodeWidth(node.data.editorNodeWidth)}px` : undefined,
        "--reference-tag-color": tagHighlight?.color || "#4d8dff"
      }}
      data-node-card-id={node.id}
      onPointerDown={(event) => onDragStart(event, node)}
    >
      {node.type === "myNewt" && myNewtController?.celebrating && <MyNewtConfetti />}
      <div className="node-title">
        <span className="node-title-label">
          <Icon size={15} />
          {editingTitle ? (
            <input
              className="node-title-input"
              value={draftTitle}
              autoFocus
              onPointerDown={(event) => event.stopPropagation()}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setDraftTitle(event.target.value)}
              onBlur={commitTitleEdit}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitTitleEdit();
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  cancelTitleEdit();
                }
              }}
            />
          ) : (
            <span
              className="node-title-name"
              role="button"
              tabIndex={0}
              title="Rename node"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => setEditingTitle(true)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setEditingTitle(true);
                }
              }}
            >
              {node.data.title}
            </span>
          )}
          {node.type !== "myNewt" && <NodeColorPicker color={nodeColor} onChange={(color) => onUpdate(node.id, { nodeColor: color })} />}
        </span>
        <span className="node-title-actions" onPointerDown={(event) => event.stopPropagation()}>
          {node.data.nodeDisabled && <span className="node-state-disabled"><PowerOff size={13} />Disabled</span>}
          {sceneUnused && !node.data.nodeDisabled && <span className="node-state-disabled" title="Not used in the current Director scene"><EyeOff size={13} />Unused</span>}
          {node.data.pinnedOutput?.url && <span className="node-output-pin" title={"Pinned output: " + (node.data.pinnedOutput.label || node.data.pinnedOutput.url)}><Pin size={14} /></span>}
          <span className="node-info-wrap">
            <button
              type="button"
              className={`node-info-button ${infoOpen ? "active" : ""}`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setInfoOpen((value) => !value);
              }}
              title={`About ${nodeHelp.title}`}
              aria-label={`About ${nodeHelp.title}`}
              aria-expanded={infoOpen}
            >
              <Info size={12} />
            </button>
            {infoOpen && (
              <div className="node-info-popover" role="dialog" aria-label={`${nodeHelp.title} info`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
                <strong>{nodeHelp.title}</strong>
                {nodeHelp.lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            )}
          </span>
          <button type="button" className="node-remove-button" onClick={() => onRemove(node.id)} title="Remove node" aria-label="Remove node">
            <X size={14} />
          </button>
        </span>
      </div>

      <div className="node-controls" inert={node.data.nodeDisabled || undefined}>
      <NodeBody
        node={node}
        previewZoom={previewZoom}
        assistantTargets={assistantTargets}
        autoImageModel={autoImageModel}
        hidden={hidden}
        workflowContext={workflowContext}
        myNewtController={myNewtController}
        onUpdate={onUpdate}
        incoming={incoming}
        incomingByNode={incomingByNode}
        onRun={onRun}
        running={running}
        onConnectStart={onConnectStart}
        onDisconnectInput={onDisconnectInput}
        connectedPortKeys={connectedPortKeys}
        onUpload={onUpload}
        onOutputImport={onOutputImport}
        onTransferImagesUpload={onTransferImagesUpload}
        onTransferOutputImport={onTransferOutputImport}
        onTransferImageRemove={onTransferImageRemove}
        onTransferActivate={onTransferActivate}
        onTransferUnlock={onTransferUnlock}
        onCharacterPortraitUpload={onCharacterPortraitUpload}
        onCharacterPortraitImport={onCharacterPortraitImport}
        onCharacterWardrobesUpload={onCharacterWardrobesUpload}
        onCharacterWardrobeImport={onCharacterWardrobeImport}
        onCharacterVoicesUpload={onCharacterVoicesUpload}
        onCharacterWardrobeRemove={onCharacterWardrobeRemove}
        onCharacterWardrobeRegenerate={onCharacterWardrobeRegenerate}
        onCharacterCustomSheetRemove={onCharacterCustomSheetRemove}
        onCharacterVoiceRemove={onCharacterVoiceRemove}
        onCharacterActivate={onCharacterActivate}
        onCharacterUnlock={onCharacterUnlock}
        onStoryboardPlan={onStoryboardPlan}
        onStoryboardGenerateAll={onStoryboardGenerateAll}
        onStoryboardRevise={onStoryboardRevise}
        onStoryboardReview={onStoryboardReview}
        onStoryboardGenerateFrame={onStoryboardGenerateFrame}
        onStoryboardExport={onStoryboardExport}
        onStoryboardPrepare={onStoryboardPrepare}
        onStoryboardFrameImport={onStoryboardFrameImport}
        onUndoSnapshot={() => onUndoSnapshot(node.canvasId)}
        onPreviewResizeStart={onPreviewResizeStart}
        onPreviewOpen={onPreviewOpen}
        onPreviewLayoutExport={onPreviewLayoutExport}
        onFrameItCapture={onFrameItCapture}
        onEditorStillCaptured={onEditorStillCaptured}
        onImageEditorExport={onImageEditorExport}
        imageEditorThumbnailDrag={imageEditorThumbnailDrag}
        onFrameItGenerate={onFrameItGenerate}
        onCanvasPanStart={onCanvasPanStart}
        transferCompiling={transferCompiling}
        imageModelOptions={imageModelOptions}
        videoModelOptions={videoModelOptions}
        generationProvider={generationProvider}
        showApiCosts={showApiCosts}
      />
      </div>
      {node.type === "plainText" && (
        <button
          type="button"
          className="preview-resize-handle text-node-resize-handle"
          onPointerDown={(event) => onPlainTextResizeStart(event, node)}
          title="Resize text node"
          aria-label="Resize text node width and height"
        />
      )}
    </article>
  );
}

function CharacterVoicePlayer({ voice }) {
  const audioRef = React.useRef(null);
  const [playing, setPlaying] = React.useState(false);
  const [muted, setMuted] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);

  React.useEffect(() => {
    const audio = audioRef.current;
    audio?.pause();
    if (audio) audio.currentTime = 0;
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [voice.localUrl]);

  function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => setPlaying(false));
      return;
    }
    audio.pause();
  }

  return (
    <div className="character-voice-player">
      <audio
        ref={audioRef}
        src={voice.localUrl}
        muted={muted}
        preload="metadata"
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button type="button" onClick={togglePlayback} title={playing ? "Pause dialogue" : "Play dialogue"} aria-label={playing ? "Pause dialogue" : "Play dialogue"}>
        {playing ? <Pause size={13} /> : <Play size={13} />}
      </button>
      <button type="button" onClick={() => setMuted((value) => !value)} title={muted ? "Unmute dialogue" : "Mute dialogue"} aria-label={muted ? "Unmute dialogue" : "Mute dialogue"}>
        {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
      </button>
      <span>{formatTimelineTime(currentTime)} / {formatTimelineTime(duration)}</span>
    </div>
  );
}

function StillFrameScrubber({ videoUrl, value, onChange }) {
  const videoRef = React.useRef(null);
  const [duration, setDuration] = React.useState(0);
  const [loadState, setLoadState] = React.useState(videoUrl ? "loading" : "idle");
  const numericValue = Math.max(0, Number(value) || 0);
  const usableDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const sliderMax = usableDuration ? Math.max(0.01, usableDuration) : Math.max(1, numericValue);
  const displayTime = usableDuration ? clamp(numericValue, 0, Math.max(0, usableDuration - 0.04)) : numericValue;

  React.useEffect(() => {
    setDuration(0);
    setLoadState(videoUrl ? "loading" : "idle");
  }, [videoUrl]);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!videoUrl || !video || video.readyState < 1) return;
    const maxTime = usableDuration ? Math.max(0, usableDuration - 0.04) : numericValue;
    const targetTime = clamp(numericValue, 0, maxTime);
    if (Math.abs(video.currentTime - targetTime) > 0.035) {
      video.currentTime = targetTime;
    }
  }, [videoUrl, numericValue, usableDuration]);

  function handleLoadedMetadata() {
    const video = videoRef.current;
    if (!video) return;
    const nextDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    setDuration(nextDuration);
    setLoadState("ready");
    if (!nextDuration) return;
    const nextTime = clamp(numericValue, 0, Math.max(0, nextDuration - 0.04));
    if (nextTime !== numericValue) onChange(nextTime);
    if (Math.abs(video.currentTime - nextTime) > 0.035) {
      video.currentTime = nextTime;
    }
  }

  function handleScrub(event) {
    const nextTime = Number(event.target.value) || 0;
    onChange(nextTime);
    const video = videoRef.current;
    if (video && video.readyState >= 1) {
      video.currentTime = usableDuration ? clamp(nextTime, 0, Math.max(0, usableDuration - 0.04)) : nextTime;
    }
  }

  function stopCanvasGesture(event) {
    event.stopPropagation();
  }

  if (!videoUrl) {
    return (
      <div className="still-frame-scrubber empty" onPointerDown={stopCanvasGesture}>
        <Film size={18} />
        <span>Connect a video</span>
      </div>
    );
  }

  return (
    <div className="still-frame-scrubber" onPointerDown={stopCanvasGesture}>
      <div className="still-frame-video-shell">
        <video
          ref={videoRef}
          src={videoUrl}
          muted
          playsInline
          preload="metadata"
          onLoadedMetadata={handleLoadedMetadata}
          onLoadedData={() => setLoadState("ready")}
          onError={() => setLoadState("error")}
        />
      </div>
      <div className="still-frame-controls">
        <input type="range" min="0" max={sliderMax} step="0.01" value={displayTime} onChange={handleScrub} disabled={loadState === "error"} aria-label="Still frame position" />
        <span>{loadState === "error" ? "Load failed" : `${formatTimelineTime(displayTime)} / ${formatTimelineTime(usableDuration)}`}</span>
      </div>
    </div>
  );
}











function NodeBody({
  node,
  previewZoom,
  assistantTargets = [],
  autoImageModel,
  hidden = false,
  workflowContext,
  myNewtController,
  onUpdate,
  incoming,
  onRun,
  running,
  onConnectStart,
  onDisconnectInput,
  connectedPortKeys,
  onUpload,
  onOutputImport,
  onTransferImagesUpload,
  onTransferOutputImport,
  onTransferImageRemove,
  onTransferActivate,
  onTransferUnlock,
  onCharacterPortraitUpload,
  onCharacterPortraitImport,
  onCharacterWardrobesUpload,
  onCharacterWardrobeImport,
  onCharacterVoicesUpload,
  onCharacterWardrobeRemove,
  onCharacterWardrobeRegenerate,
  onCharacterCustomSheetRemove,
  onCharacterVoiceRemove,
  onCharacterActivate,
  onCharacterUnlock,
  onStoryboardPlan,
  onStoryboardGenerateAll,
  onStoryboardRevise,
  onStoryboardReview,
  onStoryboardGenerateFrame,
  onStoryboardExport,
  onStoryboardPrepare,
  onStoryboardFrameImport,
  onUndoSnapshot,
  onPreviewResizeStart,
  onPreviewOpen,
  onPreviewLayoutExport,
  onFrameItCapture,
  onEditorStillCaptured,
  onImageEditorExport,
  imageEditorThumbnailDrag,
  onFrameItGenerate,
  onCanvasPanStart,
  incomingByNode,
  transferCompiling,
  imageModelOptions,
  videoModelOptions,
  generationProvider,
  showApiCosts = false
}) {
  const config = getNodeConfig(node.type);
  const outputPort = config.output[0];
  const sequence = ["imageModel", "videoModel", "audioModel"].includes(node.type) ? batchPlan(incoming, incomingByNode) : null;
  if (sequence?.rows.length) incoming = sequence.rows[0];
  const resolvedPromptText = (items = []) => connectedText(items);
  const paletteRequest = React.useRef(0);
  React.useEffect(() => () => { paletteRequest.current++; }, [node.id, workflowContext?.projectId]);

  const previewSources = React.useMemo(() => node.type === "preview"
    ? connectedPreviewSources(incoming.sourceIn, incomingByNode) : [], [node.type, incoming.sourceIn, incomingByNode]);
  React.useEffect(() => {
    if (node.type !== "preview" || node.data.previewTab !== "layout") return;
    const { source } = previewSelectionForNode(node, previewSources);
    const currentItems = normalizedPreviewLayoutItems(node.data.previewLayoutItems);
    const hiddenUrls = normalizedPreviewLayoutHiddenUrls(node.data.previewLayoutHiddenUrls);
    const nextItems = mergePreviewImagesIntoLayout(currentItems, previewLayoutSourceItems(source), hiddenUrls);
    if (samePreviewLayoutItems(currentItems, nextItems)) return;
    onUpdate(node.id, { previewLayoutItems: nextItems });
  }, [previewSources, node, onUpdate]);

  if (node.type === "batch") {
    return <BatchNodeBody node={node} incoming={incoming} inputs={inputPortDefinitionsForNode(node)} outputs={outputPortDefinitionsForNode(node)}
      onRun={onRun} onUpdate={onUpdate} onUndoSnapshot={onUndoSnapshot} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput}
      connectedPortKeys={connectedPortKeys} sourcePort={portDefinitionForNode} />;
  }
  if (node.type === "myNewt") {
    return <MyNewtNodeBody node={node} config={config} incoming={incoming} onUpdate={onUpdate} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} controller={myNewtController} hidden={hidden} />;
  }
  if (node.type === "explore") {
    return <React.Suspense fallback={<div className="node-body">Loading Explore...</div>}><ExploreNodeBody node={node} config={config} incoming={incoming}
      prompt={incoming.promptIn?.length ? connectedText(incoming.promptIn) : node.data.prompt} onUpdate={onUpdate} onRun={onRun} onPreviewOpen={onPreviewOpen}
      onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}
      imageModels={imageModelOptions} provider={generationProvider} showApiCosts={showApiCosts}
      modelOptions={model => ({
        ratios: imageModelAspectRatioOptions(model, generationProvider).filter(ratio => ratio !== "Auto"),
        resolutions: imageModelResolutionOptions(model, generationProvider),
        qualities: isOpenAiImage26Model(model) ? openAiImage26Qualities(generationProvider) : model === imageModelNames.openAiImage2 ? openAiImage2QualityOptions : [],
        issue: imageModelRunIssue(model, {}, generationProvider)
      })}
      modelPatch={model => imageModelSelectionPatch(node.data, model, generationProvider)} /></React.Suspense>;
  }
  if (node.type === "vector") {
    const imageInputs = (incoming.imageIn || []).map(({ source, edge }) => ({ ...(connectedOutputItem(source, edge) || { url: "", label: sourceLabel(source) }), ...(source.type === "transfer" ? { role: "moodBoard" } : {}) }));
    const moodBoardInputs = (incoming.transferIn || []).map(({ source, edge }) => connectedOutputItem(source, edge) || { url: "", label: sourceLabel(source) });
    return <React.Suspense fallback={<div className="node-body">Loading Vector Model...</div>}><VectorNodeBody node={node} config={config}
      prompt={incoming.promptIn?.length ? connectedText(incoming.promptIn) : node.data.prompt} promptConnected={Boolean(incoming.promptIn?.length)}
      imageInputs={imageInputs} imageConnected={Boolean(incoming.imageIn?.length)} onUpdate={onUpdate} workflowContext={workflowContext}
      moodBoardInputs={moodBoardInputs} moodBoardConnected={Boolean(incoming.transferIn?.length)}
      onPreviewOpen={onPreviewOpen} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput}
      connectedPortKeys={connectedPortKeys} showApiCosts={showApiCosts} /></React.Suspense>;
  }
  if (isLayersNode(node)) {
    const sources = (incoming.imageIn || []).map(({ source, edge }) => connectedOutputItem(source, edge) || { label: "Image not ready", url: "" });
    const layersConfig = { input: config.input.filter(port => port.id === "imageIn"), output: outputPortDefinitionsForNode(node) };
    return <React.Suspense fallback={<div className="node-body">Loading Layers...</div>}><ImageLayersNodeBody node={node} config={layersConfig} sources={sources} provider={generationProvider}
      renderToolSwitcher={disabled => <UtilityImageToolSwitcher node={node} onUpdate={onUpdate} disabled={disabled} />}
      onUpdate={onUpdate} workflowContext={workflowContext} onPreviewOpen={onPreviewOpen} onConnectStart={onConnectStart}
      onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} showApiCosts={showApiCosts} /></React.Suspense>;
  }
  if (node.type === "imageEditor") {
    const sources = (incoming.imageIn || []).map(({ source, edge }) => {
      const item = connectedOutputItem(source, edge) || { url: "" };
      const full = previewSourceResultItems(source, edge).find(result => result.url === item.url) || item;
      const document = full.imageLayersDocument || source.data.imageLayersDocument || source.data.layersDocuments?.find(doc => doc.items?.[0]?.url === item.url);
      return { ...item, ...full, ...(document ? { imageLayersDocument: document } : {}), key: `${source.id}:${edge.from.port}`, label: sourceLabel(source) };
    });
    return <React.Suspense fallback={<div className="node-body">Loading Image Editor...</div>}><ImageEditorNodeBody node={node} config={{ ...config, output: outputPortDefinitionsForNode(node) }} sources={sources} provider={generationProvider}
      onUpdate={onUpdate} onAddImage={onImageEditorExport} thumbnailDrag={imageEditorThumbnailDrag} workflowContext={workflowContext} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} showApiCosts={showApiCosts} /></React.Suspense>;
  }
  if (isReframeNode(node)) {
    const sources = (incoming.imageIn || []).map(({ source, edge }) => connectedOutputItem(source, edge)).filter(item => item?.url);
    const reframeConfig = { input: config.input.filter(port => port.id === "imageIn"), output: outputPortDefinitionsForNode(node) };
    return <React.Suspense fallback={<div className="node-body">Loading ReFrame...</div>}><CameraCoverageNodeBody node={node} config={reframeConfig}
      renderToolSwitcher={node.type === "utility" ? disabled => <UtilityVideoToolSwitcher node={node} onUpdate={onUpdate} disabled={disabled} /> : undefined}
      sources={sources} connected={Boolean(incoming.imageIn?.length)} onUpdate={onUpdate} workflowContext={workflowContext} onPreviewOpen={onPreviewOpen}
      onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}
      imageModels={imageModelOptions} provider={generationProvider} showApiCosts={showApiCosts}
      ratios={imageModelAspectRatioOptions(node.data.model, generationProvider)} resolutions={imageModelResolutionOptions(node.data.model, generationProvider)}
      qualities={isOpenAiImage26Model(node.data.model) ? openAiImage26Qualities(generationProvider) : []}
      modelPatch={model => imageModelSelectionPatch(node.data, model, generationProvider)} /></React.Suspense>;
  }
  if (node.type === "editor") {
    const sources = ["videoIn", "audioIn"].flatMap(port => (incoming[port] || []).flatMap(({ source, edge }) => {
      const item = connectedOutputItem(source, edge);
      return item?.url ? [{ ...item, key: item.url }] : [];
    }));
    return <React.Suspense fallback={<div className="node-body">Loading Editor...</div>}><EditorNodeBody node={node} config={config} sources={sources}
      workflowContext={workflowContext} onUpdate={onUpdate} onUndoSnapshot={onUndoSnapshot} onPreviewOpen={onPreviewOpen}
      onEditorStillCaptured={onEditorStillCaptured}
      onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} /></React.Suspense>;
  }
  if (node.type === "output") {
    const sources = connectedOutputSources(incoming.mediaIn || [], { selectedItem: connectedOutputItem, resultItems: previewSourceResultItems,
      mediaType: previewMediaType, sourceLabel, storyboardBoardPort: storyboardBoardOutputPortId });
    return <React.Suspense fallback={<div className="node-body">Loading Output...</div>}><OutputNodeBody node={node} config={config} sources={sources}
      workflowContext={workflowContext} onUpdate={onUpdate} onConnectStart={onConnectStart}
      onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} /></React.Suspense>;
  }
  if (node.type === "audioModel") {
    return <AudioModelNodeBody node={node} config={config} batch={sequence} prompt={incoming.promptIn?.length ? connectedText(incoming.promptIn) : node.data.prompt}
      speechInputs={connectedAudioSpeechInputs(incoming.promptIn, connectedText)}
      showApiCosts={showApiCosts}
      promptConnected={Boolean(incoming.promptIn?.length)} sourceAudio={connectedAssetItems(incoming.audioIn)[0]}
      audioConnected={Boolean(incoming.audioIn?.length)} onUpdate={onUpdate} onRun={onRun} onUpload={onUpload} onPreviewOpen={onPreviewOpen}
      onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />;
  }
  if (node.type === "plainText") {
    return (
      <PlainTextNodeBody
        node={node}
        outputPort={outputPort}
        onUpdate={onUpdate}
        onConnectStart={onConnectStart}
        onDisconnectInput={onDisconnectInput}
        connectedPortKeys={connectedPortKeys}
      />
    );
  }

  if (node.type === "text") {
    return (
      <AssistantNodeBody
        node={node}
        workflowContext={workflowContext}
        hidden={hidden}
        config={config}
        outputPort={outputPort}
        incoming={incoming}
        onUpdate={onUpdate}
        onRun={onRun}
        running={running}
        sourceLabel={sourceLabel}
        targets={assistantTargets}
        modelControl={{
          autoImageModel,
          options: (imageModelOptions || []).filter(model => !imageModelRunIssue(model, {}, generationProvider)),
          change: (modelNode, model) => onUpdate(modelNode.id, imageModelSelectionPatch(modelNode.data, model, generationProvider))
        }}
        onPreview={onPreviewOpen}
        onConnectStart={onConnectStart}
        onDisconnectInput={onDisconnectInput}
        connectedPortKeys={connectedPortKeys}
      />
    );
  }

  if (node.type === "skillDirector") {
    return (
      <SkillDirectorNodeBody
        node={node}
        config={config}
        outputPort={outputPort}
        incoming={directorInputs(incoming)}
        onUndoSnapshot={onUndoSnapshot}
        onUpdate={onUpdate}
        onRun={onRun}
        running={running}
        generationProvider={generationProvider}
        sourceLabel={sourceLabel}
        onConnectStart={onConnectStart}
        onDisconnectInput={onDisconnectInput}
        connectedPortKeys={connectedPortKeys}
      />
    );
  }

  if (node.type === "image" || node.type === "video" || node.type === "audio") {
    return (
      <MediaAssetNodeBody
        node={node}
        outputPort={outputPort}
        onUpload={onUpload}
        onOutputImport={onOutputImport}
        onPreviewOpen={onPreviewOpen}
        onConnectStart={onConnectStart}
        onDisconnectInput={onDisconnectInput}
        connectedPortKeys={connectedPortKeys}
      />
    );
  }


  if (isFrameItNode(node)) {
    return (
      <>
        {node.type === "utility" && <UtilityImageToolSwitcher node={node} onUpdate={onUpdate} />}
        <FrameItNodeBody
          node={node}
          outputPort={{
            ...outputPort,
            label: "Frame",
            color: portColors.image,
            disabled: !node.data.resultUrl,
            disabledReason: "Capture the Frame It view before connecting it"
          }}
          onUpdate={onUpdate}
          onCapture={onFrameItCapture}
          onGenerate={onFrameItGenerate}
          onCanvasPanStart={onCanvasPanStart}
          onUndoSnapshot={onUndoSnapshot}
          onResizeStart={onPreviewResizeStart}
          onConnectStart={onConnectStart}
          onDisconnectInput={onDisconnectInput}
          connectedPortKeys={connectedPortKeys}
          imageModelOptions={imageModelOptions}
          videoModelOptions={videoModelOptions}
        />
      </>
    );
  }

  if (node.type === "character") {
    const portrait = node.data.characterPortrait;
    const customSheets = normalizeCharacterCustomSheets(node.data);
    const wardrobes = characterWardrobesForGeneration(node.data);
    const voices = Array.isArray(node.data.characterVoices) ? node.data.characterVoices : [];
    const activeVoice = activeCharacterVoice(node);
    const selectedTraits = Array.isArray(node.data.characterTraits) ? node.data.characterTraits : [];
    const hasCharacterTraits = selectedTraits.length > 0 || Boolean(String(node.data.customCharacterTraits || "").trim());
    const characterVariants = Array.isArray(node.data.characterSheetVariants) ? node.data.characterSheetVariants : [];
    const sheetChoices = characterSheetChoices(node.data);
    const selectedSheetId = activeCharacterSheetId(node.data);
    const variantCount = characterVariants.length;
    const cuVideoVariantCount = characterVariants.filter((variant) => variant?.videoGenerated?.url || variant?.videoGenerated?.localUrl).length;
    const batchProgress = node.data.characterBatchProgress;
    const locked = Boolean(node.data.locked && node.data.activated);
    const hasOutputSheet = Boolean(characterOutputReference(node.data));
    const compiling = node.data.status === "compiling";
    const activeTab = node.data.characterTab === "sheet" && sheetChoices.length ? "sheet" : "build";
    const characterResultItems = normalizedResultItems(node.data.resultItems, node.data.resultUrl, "image");
    const characterResultIndex = Math.min(
      Math.max(Number(node.data.selectedResultIndex) || 0, 0),
      Math.max(characterResultItems.length - 1, 0)
    );
    const activeCharacterVariant = activeCharacterSheetVariant(node.data);
    const selectedCustomSheet = activeCharacterVariant?.source === "custom";
    const characterBaseSheet = node.data.characterBaseSheet || characterSheetVariantForWardrobeId(node.data, characterDefaultWardrobeId)?.generated || null;
    const hasGeneratedBase = Boolean(characterBaseSheet?.url || characterBaseSheet?.localUrl);
    const canRegenerateBase = Boolean(
      !locked
      && !compiling
      && hasGeneratedBase
      && (portrait?.localUrl || portrait?.url)
      && String(node.data.characterName || "").trim()
    );
    const canGenerateWardrobeVariants = Boolean(!compiling && hasGeneratedBase);
    const hasCuVideoSheet = Boolean(activeCharacterVariant?.videoGenerated?.url || activeCharacterVariant?.videoGenerated?.localUrl);
    const characterSheetPreviewKind = node.data.characterSheetPreviewKind === "video" && hasCuVideoSheet ? "video" : "image";
    const selectedCharacterSheet = characterSheetPreviewKind === "video" ? activeCharacterVariant?.videoGenerated : activeCharacterVariant?.generated;
    const selectedCharacterSheetUrl = selectedCharacterSheet?.url || selectedCharacterSheet?.localUrl || "";
    const characterSheetItem = selectedCharacterSheetUrl
      ? { ...selectedCharacterSheet, url: selectedCharacterSheetUrl }
      : characterResultItems[characterResultIndex] || null;
    const characterSheetPreviewItem = characterSheetItem?.url
      ? {
          ...characterSheetItem,
          id: characterSheetItem.id || `character-sheet:${node.id}:${characterSheetItem.url}`,
          url: characterSheetItem.url,
          type: "image",
          label: characterSheetItem.label || `@${characterTag(node)} Character Sheet`,
          fileName: characterSheetItem.fileName || fileNameFromLocalUrl(characterSheetItem.url),
          mimeType: characterSheetItem.mimeType || mimeForOutputItem({ url: characterSheetItem.url, type: "image" })
        }
      : null;
    const characterPort = config.output.find((port) => port.id === "characterOut");
    const characterConnectedPortKeys = connectedPortKeys.has(`${node.id}:voiceOut`)
      ? new Set([...connectedPortKeys, `${node.id}:characterOut`]) : connectedPortKeys;
    const outputConnected = characterConnectedPortKeys.has(`${node.id}:${characterPort.id}`);

    function toggleTrait(trait) {
      const nextTraits = selectedTraits.includes(trait) ? selectedTraits.filter((item) => item !== trait) : [...selectedTraits, trait];
      onUpdate(node.id, { characterTraits: nextTraits });
    }

    function selectCharacterSheet(choice) {
      const variant = choice?.variant;
      if (!(variant?.generated?.url || variant?.generated?.localUrl)) return;
      onUpdate(node.id, {
        characterTab: "sheet",
        activeCharacterSheetId: choice.id,
        ...(choice.source === "generated" && variant.wardrobeId !== characterDefaultWardrobeId
          ? { activeWardrobeId: variant.wardrobeId }
          : choice.source === "generated"
            ? { activeWardrobeId: "" }
          : {}),
        characterSheetPreviewKind: node.data.characterSheetPreviewKind === "video" && (variant.videoGenerated?.url || variant.videoGenerated?.localUrl) ? "video" : "image",
        ...(locked ? characterVariantDisplayPatch(variant) : {})
      });
    }

    function handleCharacterDrop(event, zone) {
      allowFileDrop(event);
      const outputItem = outputItemFromDataTransfer(event.dataTransfer) || currentDraggedOutputItem();
      if (outputItem && zone === "portrait") {
        onCharacterPortraitImport?.(node, outputItem);
        return;
      }
      if (outputItem && zone === "customSheet") {
        onCharacterPortraitImport?.(node, outputItem, "customSheet");
        return;
      }
      if (outputItem && zone === "wardrobe") {
        onCharacterWardrobeImport?.(node, outputItem);
        return;
      }
      if (zone === "portrait") {
        const file = firstAcceptedFile(event.dataTransfer.files, "image");
        if (file) onCharacterPortraitUpload(node, file);
        return;
      }
      if (zone === "customSheet") {
        onCharacterPortraitUpload(node, event.dataTransfer.files, "customSheet");
        return;
      }
      if (zone === "wardrobe") {
        onCharacterWardrobesUpload(node, event.dataTransfer.files);
        return;
      }
      onCharacterVoicesUpload(node, event.dataTransfer.files);
    }

    return (
      <div className="node-body character-node-body">
        <div className="character-topbar">
          <div className="character-tabs" role="tablist" aria-label="Character views">
            <button type="button" role="tab" aria-selected={activeTab === "build"} className={activeTab === "build" ? "active" : ""} onClick={() => onUpdate(node.id, { characterTab: "build" })}>
              Character Build
            </button>
            {sheetChoices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                role="tab"
                aria-selected={activeTab === "sheet" && choice.id === selectedSheetId}
                className={activeTab === "sheet" && choice.id === selectedSheetId ? "active" : ""}
                onClick={() => selectCharacterSheet(choice)}
                title={choice.label}
              >
                {choice.tabLabel}
              </button>
            ))}
          </div>
          <div className="character-port-bar">
            {(locked && hasOutputSheet) || outputConnected ? (
              <OutputPortRow node={node} port={characterPort} label={`@${characterTag(node)} Character`} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={characterConnectedPortKeys} />
            ) : (
              <span>{locked ? "Add a wardrobe or custom sheet to enable output" : "Lock character to enable output"}</span>
            )}
          </div>
        </div>
        {activeTab === "build" ? (
          <section className="character-build-view">
            <div className="character-layout">
              <section className="character-sheet-panel drop-enabled" onDragOver={allowFileDrop} onDrop={(event) => handleCharacterDrop(event, "portrait")}>
                <span className="character-section-label">Portrait Reference</span>
                <label className={`character-main-preview ${portrait ? "has-image" : ""}`} title={portrait ? "Replace portrait image" : "Upload portrait image"}>
                  {portrait?.localUrl || portrait?.url ? (
                    <img {...fullResolutionImageProps(portrait)} src={previewImageUrl(portrait)} alt="Character portrait" loading="lazy" decoding="async" />
                  ) : (
                    <span className="character-portrait-empty">
                      <UserRound size={28} />
                      <small>Headshots Only</small>
                    </span>
                  )}
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => onCharacterPortraitUpload(node, event.target.files?.[0])} />
                </label>
                <label className="character-identity-field">
                  <span className="character-section-label">Identity</span>
                  <div className="character-name-row">
                    <input
                      value={node.data.characterName || ""}
                      placeholder="Name"
                      onChange={(event) => onUpdate(node.id, { characterName: event.target.value })}
                    />
                    <strong>@{characterTag(node)}</strong>
                  </div>
                </label>
                <label className="character-physical-details">
                  <span className="character-section-label">Physical Details <span className="character-optional-label">(Optional)</span></span>
                  <textarea
                    value={node.data.characterPhysicalDetails || ""}
                    placeholder="Defining features, e.g. overweight beer belly, wooden prosthetic leg"
                    onChange={(event) => onUpdate(node.id, { characterPhysicalDetails: event.target.value })}
                  />
                </label>
              </section>
              <div className="character-editor character-build-scroll">
                <section className="character-section wardrobe drop-enabled" onDragOver={allowFileDrop} onDrop={(event) => handleCharacterDrop(event, "wardrobe")}>
                  <div className="character-section-head">
                    <span className="character-section-label">Wardrobe</span>
                    {(node.data.characterWardrobes?.length || 0) < maxCharacterWardrobes && (
                      <label className="character-add-button" title="Upload wardrobe images">
                        <Plus size={13} />
                        <input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={compiling} onChange={(event) => onCharacterWardrobesUpload(node, event.target.files)} />
                      </label>
                    )}
                  </div>
                  <div className="character-thumb-strip">
                    {wardrobes.map((wardrobe) => {
                      const hasSheet = Boolean(characterSheetVariantForWardrobeId(node.data, wardrobe.id));
                      return (
                        <div
                          key={wardrobe.id}
                          className={`character-wardrobe-thumb ${locked && !hasSheet ? "unavailable" : ""}`}
                          title={hasSheet ? `${wardrobe.fileName || "Wardrobe"} sheet ready` : wardrobe.fileName}
                        >
                          <img {...fullResolutionImageProps(wardrobe)} src={previewImageUrl(wardrobe)} alt={wardrobe.fileName || "Wardrobe"} loading="lazy" decoding="async" />
                          {canGenerateWardrobeVariants && (
                            <button
                              type="button"
                              className="character-regenerate"
                              aria-label={`${hasSheet ? "Regenerate" : "Generate"} ${wardrobe.fileName || "wardrobe"} sheet`}
                              title={hasSheet ? "Regenerate only this wardrobe sheet" : "Generate this wardrobe sheet from Base Identity"}
                              onPointerDown={(event) => event.stopPropagation()}
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                onCharacterWardrobeRegenerate?.(node.id, wardrobe.id);
                              }}
                            >
                              <RefreshCw size={10} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="character-remove"
                            aria-label={`Remove ${wardrobe.fileName || "wardrobe"}`}
                            title={`Remove ${wardrobe.fileName || "wardrobe"}`}
                            disabled={compiling}
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              onCharacterWardrobeRemove(node.id, wardrobe.id);
                            }}
                          >
                            <X size={10} />
                          </button>
                        </div>
                      );
                    })}
                    {!wardrobes.length && <small>Drop outfit sheets here</small>}
                  </div>
                </section>
                <label className="character-section character-reference-notes">
                  <span className="character-section-label">Notes</span>
                  <textarea
                    value={node.data.characterReferenceNotes || ""}
                    placeholder="Personal reference notes"
                    onChange={(event) => onUpdate(node.id, { characterReferenceNotes: event.target.value })}
                  />
                </label>
                <label className="character-section character-model-field">
                  <span className="character-section-label">Sheet Model</span>
                  <select
                    value={normalizeCharacterSheetModel(node.data.characterSheetModel)}
                    title={generationProvider !== "fal" && isOpenAiImage26Model(node.data.characterSheetModel) ? "GPT Image 2.6 Character sheets require Fal for protected wardrobe edits." : "Character sheet model"}
                    disabled={compiling || locked}
                    onChange={(event) => onUpdate(node.id, { characterSheetModel: normalizeCharacterSheetModel(event.target.value) })}
                  >
                    {characterSheetModelOptions.map((model) => (
                      <option key={model} value={model}>{model}</option>
                    ))}
                  </select>
                </label>
                <label className="character-section character-option-row">
                  <input
                    type="checkbox"
                    checked={Boolean(node.data.cinematicCharacterSheet)}
                    disabled={compiling || locked}
                    onChange={(event) => onUpdate(node.id, { cinematicCharacterSheet: event.target.checked })}
                  />
                  <span>
                    <strong>Cinematic Sheet</strong>
                    <small>{node.data.nonHumanCharacter === true ? "Cinematic lighting with the original character design" : "Natural skin texture and film-quality realism"}</small>
                  </span>
                </label>
                <label className="character-section character-option-row" title="Preserve the reference's species, anatomy, surface materials, and stylization instead of imposing human realism.">
                  <input
                    type="checkbox"
                    aria-label="Non-Human"
                    checked={node.data.nonHumanCharacter === true}
                    disabled={compiling || locked}
                    onChange={(event) => onUpdate(node.id, { nonHumanCharacter: event.target.checked })}
                  />
                  <span><strong>Non-Human</strong></span>
                </label>
                <label className="character-section character-option-row">
                  <input
                    type="checkbox"
                    checked={Boolean(node.data.cuVideoGeneration)}
                    disabled={compiling || locked}
                    onChange={(event) => onUpdate(node.id, { cuVideoGeneration: event.target.checked })}
                  />
                  <span>
                    <strong>CU Video Generation</strong>
                    <small>Creates a simplified close-up video sheet for every wardrobe</small>
                  </span>
                </label>
                <label className="character-section character-option-row" title="Create a complete matching outfit, including suitable shoes, from the clothing shown in the portrait. Uploaded wardrobes remain separate outfits.">
                  <input
                    type="checkbox"
                    aria-label="Auto Wardrobe"
                    checked={node.data.autoWardrobe === true}
                    disabled={compiling || locked}
                    onChange={(event) => onUpdate(node.id, { autoWardrobe: event.target.checked })}
                  />
                  <span><strong>Auto Wardrobe</strong></span>
                </label>
                <section
                  className="character-section character-sheet-library drop-enabled"
                  onDragOver={allowFileDrop}
                  onDrop={(event) => handleCharacterDrop(event, "customSheet")}
                >
                  <div className="character-section-head">
                    <span className="character-section-label">Custom Sheets</span>
                    {customSheets.length < maxCharacterCustomSheets && (
                      <label className="character-add-button" title="Upload custom character sheets">
                        <Plus size={13} />
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          multiple
                          disabled={compiling}
                          onChange={(event) => onCharacterPortraitUpload(node, event.target.files, "customSheet")}
                        />
                      </label>
                    )}
                  </div>
                  <div className="character-custom-sheet-list">
                    {customSheets.map((sheet) => (
                      <div key={sheet.id} className="character-custom-sheet-row">
                        <FileImage size={14} />
                        <span title={sheet.fileName || "Custom character sheet"}>{sheet.fileName || "Custom character sheet"}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${sheet.fileName || "custom character sheet"}`}
                          title={`Remove ${sheet.fileName || "custom character sheet"}`}
                          disabled={compiling}
                          onClick={() => onCharacterCustomSheetRemove(node.id, sheet.id)}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                    {!customSheets.length && (
                      <label className="character-sheet-library-empty">
                        <ImagePlus size={16} />
                        <span>Drop or upload completed custom sheets</span>
                        <input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={compiling} onChange={(event) => onCharacterPortraitUpload(node, event.target.files, "customSheet")} />
                      </label>
                    )}
                  </div>
                </section>
                <details className="character-section character-collapsible characteristics" defaultOpen={hasCharacterTraits}>
                  <summary>
                    <span className="character-section-label">Characteristics <span className="character-optional-label">(Optional)</span></span>
                    <ChevronDown size={13} />
                  </summary>
                  <div className="character-collapsible-body">
                    <div className="character-trait-grid">
                      {characterTraitOptions.map((trait) => (
                        <button key={trait} type="button" className={selectedTraits.includes(trait) ? "active" : ""} onClick={() => toggleTrait(trait)}>
                          {trait}
                        </button>
                      ))}
                    </div>
                    <input
                      className="character-custom-traits"
                      value={node.data.customCharacterTraits || ""}
                      placeholder="Custom traits, separated by commas"
                      onChange={(event) => onUpdate(node.id, { customCharacterTraits: event.target.value })}
                    />
                  </div>
                </details>
                <details className="character-section character-collapsible voice drop-enabled" defaultOpen={Boolean(voices.length)} onDragOver={allowFileDrop} onDrop={(event) => handleCharacterDrop(event, "voice")}>
                  <summary>
                    <span className="character-section-label">Voice <span className="character-optional-label">(Optional)</span></span>
                    <span className="character-summary-meta">{activeVoice ? activeVoice.fileName : "None"}</span>
                    <ChevronDown size={13} />
                  </summary>
                  <div className="character-collapsible-body">
                    <div className="character-section-head">
                      <small>{node.data.characterVoiceReferenceOnly === true ? "Voice samples" : "Dialogue references"}</small>
                      {voices.length < maxCharacterVoices && (
                        <label className="character-add-button" title={node.data.characterVoiceReferenceOnly === true ? "Upload voice sample" : "Upload dialogue audio"}>
                          <Plus size={13} />
                          <input type="file" accept="audio/mpeg,audio/wav,audio/mp4,audio/x-m4a" multiple onChange={(event) => onCharacterVoicesUpload(node, event.target.files)} />
                        </label>
                      )}
                    </div>
                    <div className="character-voice-mode" title={characterVoiceReferenceHelp}>
                      <span>Voice Reference Only</span>
                      <button type="button" className={`node-toggle ${node.data.characterVoiceReferenceOnly === true ? "enabled" : ""}`}
                        role="switch" aria-label="Voice Reference Only" aria-checked={node.data.characterVoiceReferenceOnly === true}
                        onClick={() => onUpdate(node.id, { characterVoiceReferenceOnly: node.data.characterVoiceReferenceOnly !== true })}>
                        <span />
                      </button>
                    </div>
                    <div className="character-voice-list">
                      {voices.map((voice) => (
                        <button key={voice.id} type="button" className={voice.id === activeVoice?.id ? "active" : ""} onClick={() => onUpdate(node.id, { activeVoiceId: voice.id })}>
                          <FileAudio size={13} />
                          <span>{voice.fileName}</span>
                          <span className="character-remove" onClick={(event) => { event.stopPropagation(); onCharacterVoiceRemove(node.id, voice.id); }}>
                            <X size={10} />
                          </span>
                        </button>
                      ))}
                      {!voices.length && <small>{node.data.characterVoiceReferenceOnly === true ? "Drop voice samples here" : "Drop dialogue audio here"}</small>}
                    </div>
                    {activeVoice && <CharacterVoicePlayer voice={activeVoice} />}
                  </div>
                </details>
              </div>
            </div>
            <div className="character-actions">
              <span className={node.data.characterVariantNotice ? "upload-error" : ""}>
                {compiling && batchProgress
                  ? `Building character sheets ${batchProgress.completed} / ${batchProgress.total}`
                  : node.data.characterVariantNotice
                    ? node.data.characterVariantNotice
                    : selectedCustomSheet
                      ? "Custom sheet ready."
                    : locked
                      ? node.data.cuVideoGeneration
                        ? `Base Identity plus ${Math.max(0, variantCount - 1)} wardrobe sheet${variantCount === 2 ? "" : "s"}; ${cuVideoVariantCount} CU video sheet${cuVideoVariantCount === 1 ? "" : "s"} ready.`
                        : `${sheetChoices.length} sheet${sheetChoices.length === 1 ? "" : "s"} ready. @${characterTag(node)} uses the selected sheet.`
                    : node.data.cuVideoGeneration
                      ? `One Base Identity and ${wardrobes.length} wardrobe variant${wardrobes.length === 1 ? "" : "s"}, with matching CU video sheets, will generate on lock.`
                      : `One Base Identity and ${wardrobes.length} wardrobe variant${wardrobes.length === 1 ? "" : "s"} will generate on lock.`}
              </span>
              <div className="character-action-buttons">
                {canRegenerateBase && (
                  <button
                    className="character-regenerate-base-button"
                    type="button"
                    onClick={() => onCharacterActivate(node, { forceRegenerateBase: true })}
                    title="Regenerate the Base Identity and every wardrobe and CU video sheet"
                  >
                    Regenerate Base
                  </button>
                )}
                <button
                  className={`style-lock-button ${locked ? "locked" : ""}`}
                  type="button"
                  disabled={compiling || (!locked && (!(portrait?.localUrl || portrait?.url || customSheets.length) || !String(node.data.characterName || "").trim()))}
                  onClick={() => (locked ? onCharacterUnlock(node.id) : onCharacterActivate(node))}
                  title={locked ? "Unlock character" : selectedCustomSheet ? "Lock the selected custom character sheet" : "Generate the Base Identity sheet and required wardrobe edits"}
                >
                  {compiling ? "Generating..." : locked ? <Lock size={15} /> : <Unlock size={15} />}
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section className="character-sheet-view">
            {hasCuVideoSheet && (
              <div className="character-sheet-preview-switch" role="tablist" aria-label="Character sheet preview">
                <button
                  type="button"
                  role="tab"
                  aria-selected={characterSheetPreviewKind === "image"}
                  className={characterSheetPreviewKind === "image" ? "active" : ""}
                  onClick={() => onUpdate(node.id, { characterSheetPreviewKind: "image" })}
                >
                  Image Sheet
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={characterSheetPreviewKind === "video"}
                  className={characterSheetPreviewKind === "video" ? "active" : ""}
                  onClick={() => onUpdate(node.id, { characterSheetPreviewKind: "video" })}
                >
                  CU Video Sheet
                </button>
              </div>
            )}
            {characterSheetPreviewItem ? (
              <div
                className="character-sheet-drag-source"
                draggable
                onPointerDown={(event) => event.stopPropagation()}
                onDragStart={(event) => {
                  event.stopPropagation();
                  setOutputItemDragData(event.dataTransfer, characterSheetPreviewItem, outputDragMime);
                }}
                onDragEnd={(event) => finishOutputItemDragData(characterSheetPreviewItem, event)}
                onDoubleClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onPreviewOpen?.(characterSheetPreviewItem);
                }}
                title="Drag the full-resolution character sheet into another node or double-click to preview"
              >
                <img {...fullResolutionImageProps(characterSheetPreviewItem)} src={previewImageUrl(characterSheetPreviewItem)} alt={`${node.data.characterName || "Character"} sheet`} draggable={false} loading="lazy" decoding="async" />
              </div>
            ) : (
              <div className="character-sheet-empty">
                <UserRound size={32} />
                <span>Generate a character sheet from Character Build</span>
              </div>
            )}
          </section>
        )}
        {node.data.error && <small className="upload-error">{node.data.error}</small>}
      </div>
    );
  }

  if (node.type === "storyboard") {
    const frames = normalizedStoryboardFrames(node.data.storyboardFrames);
    const shotList = storyboardShotListMode(node.data);
    const shotListError = shotList ? storyboardShotListError(frames) : "";
    const storedStoryboardTab = ["setup", "view", "advanced"].includes(node.data.storyboardTab) ? node.data.storyboardTab : "setup";
    const selectedFrame = frames.find((frame) => frame.id === node.data.selectedFrameId) || frames[0];
    const preparingCharacters = node.data.status === "compiling-characters";
    const compilingStoryboardBoard = node.data.status === "compiling-board";
    const runningStoryboard = node.data.status === "running" || preparingCharacters;
    const planningStoryboard = node.data.status === "planning";
    const exportingStoryboard = node.data.status === "exporting";
    const storyboardActivityLabel = planningStoryboard ? (shotList ? "Planning shots" : "Planning storyboard")
      : preparingCharacters ? "Generating character sheets"
        : runningStoryboard ? "Generating storyboard frames"
          : compilingStoryboardBoard ? "Preparing storyboard output"
            : exportingStoryboard ? "Exporting storyboard boards" : "";
    const storyboardLocked = planningStoryboard || runningStoryboard || exportingStoryboard || compilingStoryboardBoard || ["revising", "reviewing-sequence"].includes(node.data.status);
    const panelEditingLocked = storyboardPanelEditingLocked(node);
    const activeTab = runningStoryboard || exportingStoryboard || compilingStoryboardBoard ? "view" : storedStoryboardTab;
    const completedStoryboardFrameCount = frames.filter((frame) => frame.exportUrl || frame.resultUrl).length;
    const storyboardBoardOutputPort = outputPortDefinitionsForNode(node).find((port) => port.id === storyboardBoardOutputPortId);
    const sceneDescriptionPort = config.input.find((port) => port.id === "sceneDescriptionIn");
    const sceneReferencePort = config.input.find((port) => port.id === "sceneReferenceIn");
    const propsPort = config.input.find((port) => port.id === "propsIn");
    const stylePort = config.input.find((port) => port.id === "styleIn");
    const transferPort = config.input.find((port) => port.id === "transferIn");
    const characterPort = config.input.find((port) => port.id === "characterIn");
    const storyboardIncoming = incoming;
    const connectedSceneDescription = connectedText(storyboardIncoming.sceneDescriptionIn || []);
    const sceneDescriptionConnected = Boolean(connectedSceneDescription.trim());
    const sceneDescription = storyboardSceneDescriptionForNode(node, storyboardIncoming);
    const storyboardPlanCurrent = storyboardPlanIsCurrent(node, sceneDescription);
    const storyboardStyleEnabled = node.data.useStoryboardStyle !== false;
    const sceneCharacterTagMatches = storyboardSceneTagMatches(sceneDescription, node, storyboardIncoming, incomingByNode);
    const customInputReason = "Disable Storyboard Style to connect custom nodes";
    const customInputDisabled = storyboardLocked || storyboardStyleEnabled;
    const customInputDisabledReason = storyboardLocked ? "Storyboard is generating" : customInputReason;
    const sceneDescriptionInputPort = sceneDescriptionPort ? { ...sceneDescriptionPort, disabled: storyboardLocked, disabledReason: "Storyboard is busy" } : null;
    const sceneReferenceInputPort = sceneReferencePort ? { ...sceneReferencePort, disabled: storyboardLocked, disabledReason: "Storyboard is busy" } : null;
    const propsInputPort = propsPort ? { ...propsPort, disabled: storyboardLocked, disabledReason: "Storyboard is busy" } : null;
    const customStylePort = stylePort ? { ...stylePort, disabled: customInputDisabled, disabledReason: customInputDisabledReason } : null;
    const customTransferPort = transferPort ? { ...transferPort, disabled: customInputDisabled, disabledReason: customInputDisabledReason } : null;
    const characterInputPort = characterPort ? { ...characterPort, disabled: storyboardLocked, disabledReason: "Storyboard is busy" } : null;
    const storyboardAspectRatio = storyboardAspectRatioForNode(node);
    const storyboardAspectKey = storyboardAspectRatio.replace(":", "x");
    const storyboardFrameAspectStyle = { "--storyboard-frame-aspect": storyboardCssAspectRatio(storyboardAspectRatio) };
    const frameCountValue = normalizeStoryboardFrameCountValue(node.data.frameCount);
    const frameCountMode = frameCountValue !== storyboardAutoFrameCount ? "Custom" : storyboardAutoFrameCount;
    const customFrameCountValue = frameCountMode === "Custom" ? frameCountValue : "";
    const displayedSceneName = node.data.sceneName || "";

    function updateFrame(frameId, patch) {
      const original = frames.find(frame => frame.id === frameId);
      if (!original || storyboardPanelEditingLocked(node, original)) return;
      if (original?.protected && !Object.hasOwn(patch, "protected")) return;
      if (shotList && !Object.hasOwn(patch, "shotDescription") && !Object.hasOwn(patch, "shotPlanSource") && ["prompt", "shot", "lens", "angle"].some(key => Object.hasOwn(patch, key))) {
        // Gallery edits are explicit final directions; list edits still require planning.
        patch = storyboardShotGalleryPatch(original, patch);
      }
      const nextFrames = frames.map((frame) => (frame.id === frameId ? { ...frame, ...patch } : frame));
      onUpdate(node.id, {
        ...(storyboardBoardSignature(nextFrames) !== storyboardBoardSignature(frames) ? { ...clearStoryboardBoardPatch(), storyboardSequenceReview: null } : {}),
        storyboardFrames: nextFrames,
        ...(patch.protected ? { storyboardSelectedFrameIds: (node.data.storyboardSelectedFrameIds || []).filter(id => id !== frameId) } : {}),
        selectedFrameId: frameId,
        resultItems: storyboardResultItems(nextFrames),
        resultUrl: nextFrames.find((frame) => frame.id === frameId)?.resultUrl || node.data.resultUrl || ""
      });
    }

    function addFrame() {
      if (storyboardLocked) return;
      if (frames.length >= storyboardMaxFrameCount) return;
      const nextFrames = [...frames, createStoryboardFrame(frames.length + 1, shotList ? { shotDescription: "" } : {})];
      onUndoSnapshot?.();
      onUpdate(node.id, { ...clearStoryboardBoardPatch(), storyboardFrames: nextFrames, selectedFrameId: nextFrames.at(-1).id, storyboardTab: shotList ? activeTab : "view" });
    }

    function removeFrame(frameId) {
      if (storyboardLocked) return;
      if (frames.find(frame => frame.id === frameId)?.protected) return;
      if (frames.length <= 1) return;
      const nextFrames = normalizedStoryboardFrames(frames.filter((frame) => frame.id !== frameId));
      onUndoSnapshot?.();
      onUpdate(node.id, {
        ...clearStoryboardBoardPatch(),
        storyboardFrames: nextFrames,
        selectedFrameId: nextFrames[0]?.id || "",
        resultItems: storyboardResultItems(nextFrames),
        resultUrl: nextFrames.find((frame) => frame.resultUrl)?.resultUrl || ""
      });
    }

    function moveFrame(fromId, toId) {
      if (storyboardLocked) return;
      if (!fromId || !toId || fromId === toId) return;
      const fromIndex = frames.findIndex((frame) => frame.id === fromId);
      const toIndex = frames.findIndex((frame) => frame.id === toId);
      if (fromIndex < 0 || toIndex < 0) return;
      if (frames.slice(Math.min(fromIndex, toIndex), Math.max(fromIndex, toIndex) + 1).some(frame => frame.protected)) return;
      const nextFrames = [...frames];
      const [moved] = nextFrames.splice(fromIndex, 1);
      nextFrames.splice(toIndex, 0, moved);
      onUndoSnapshot?.();
      onUpdate(node.id, { ...clearStoryboardBoardPatch(), storyboardFrames: normalizedStoryboardFrames(nextFrames), selectedFrameId: fromId });
    }

    function handleFrameDrop(event, frameId) {
      event.preventDefault();
      event.stopPropagation();
      if (storyboardLocked) return;

      const sourceFrameId = event.dataTransfer.getData("application/x-storyboard-frame-id");
      if (sourceFrameId) {
        moveFrame(sourceFrameId, frameId);
        return;
      }

      const outputItem = outputItemFromDataTransfer(event.dataTransfer);
      if (outputItem?.type === "image") {
        onStoryboardFrameImport?.(node, frameId, { outputItem });
        return;
      }

      const file = firstAcceptedFile(event.dataTransfer.files, "image");
      if (file) {
        onStoryboardFrameImport?.(node, frameId, { file });
        return;
      }
    }

    function handleFrameDragOver(event) {
      const types = Array.from(event.dataTransfer?.types || []);
      const frameDrop = types.includes("application/x-storyboard-frame-id");
      const draggedOutputItem = currentDraggedOutputItem();
      const imageDrop =
        types.includes(outputDragMime) ||
        types.includes("text/uri-list") ||
        types.includes("text/plain") ||
        types.includes("DownloadURL") ||
        types.includes("text/html") ||
        types.includes("Files") ||
        draggedOutputItem?.type === "image";
      if (!imageDrop && !frameDrop) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = frameDrop ? "move" : "copy";
    }

    function openStoryboardFrame(frame, event) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      if (storyboardPanelEditingLocked(node, frame)) return;
      const url = frame.exportUrl || frame.resultUrl || "";
      if (!url) return;
      onPreviewOpen?.({
        ...(frame.imageLayersDocument?.items?.[0]?.url === url ? { imageLayersDocument: frame.imageLayersDocument } : {}),
        url,
        type: "image",
        label: `Frame ${String(frame.number || 1).padStart(3, "0")}`,
        text: frame.prompt || "",
        fileName: frame.fileName || fileNameFromLocalUrl(url),
        mimeType: mimeForOutputItem({ url, type: "image" }),
        editContext: {
          type: "storyboardFrame",
          nodeId: node.id,
          itemId: frame.id
        }
      });
    }

    function storyboardFrameOutputItem(frame) {
      const url = frame.exportUrl || frame.resultUrl || "";
      if (!url) return null;
      return {
        id: `storyboard:${node.id}:${frame.id}`,
        url,
        type: "image",
        label: `Frame ${String(frame.number || 1).padStart(3, "0")}`,
        fileName: frame.fileName || fileNameFromLocalUrl(url),
        mimeType: frame.mimeType || mimeForOutputItem({ url, type: "image" })
      };
    }

    return (
      <div className={`node-body storyboard-node-body ${storyboardLocked ? "is-rendering" : ""} ${panelEditingLocked ? "panels-locked" : ""}`}>
        <div className="storyboard-topbar">
          <div className="character-tabs" role="tablist" aria-label="Storyboard views">
            <button type="button" role="tab" aria-selected={activeTab === "setup"} className={activeTab === "setup" ? "active" : ""} disabled={storyboardLocked} onClick={() => onUpdate(node.id, { storyboardTab: "setup" })}>
              Storyboard Setup
            </button>
            <button type="button" role="tab" aria-selected={activeTab === "view"} className={activeTab === "view" ? "active" : ""} disabled={storyboardLocked} onClick={() => onUpdate(node.id, { storyboardTab: "view" })}>
              Storyboard View
            </button>
            <button type="button" role="tab" aria-selected={activeTab === "advanced"} className={activeTab === "advanced" ? "active" : ""} disabled={storyboardLocked} onClick={() => onUpdate(node.id, { storyboardTab: "advanced" })}>
              Advanced
            </button>
          </div>
          <div className="storyboard-actions">
            {activeTab === "setup" && <StoryboardPlanButton shotList={shotList} busy={storyboardLocked} disabled={!sceneDescription.trim() || Boolean(shotListError)} planning={planningStoryboard} hasPlan={frames.some(frame => frame.prompt || frame.resultUrl)} protectedCount={frames.filter(frame => frame.protected).length} onPlan={options => onStoryboardPlan?.(node, options)} />}
            {storyboardActivityLabel && (
              <span className="storyboard-action-busy" role="status" aria-label={storyboardActivityLabel} title={storyboardActivityLabel}>
                <Loader2 size={15} aria-hidden="true" />
              </span>
            )}
            {(runningStoryboard || frames.some(frame => frame.prompt && !frame.protected && !frame.resultUrl && !frame.exportUrl)) && <button type="button" className="primary" onClick={() => onStoryboardGenerateAll?.(node, frames.filter(frame => !frame.protected && !frame.resultUrl && !frame.exportUrl && (!shotList || !storyboardShotNeedsPlan(frame))).map(frame => frame.id))} disabled={storyboardLocked || !sceneDescription.trim() || (shotList && !frames.some(frame => !frame.protected && !frame.resultUrl && !frame.exportUrl && !storyboardShotNeedsPlan(frame)))} title="Generate only panels without an image">
              {preparingCharacters ? "Preparing..." : runningStoryboard ? "Generating..." : "Generate Missing"}
            </button>}
            {activeTab === "view" && (
              <>
                <StoryboardExportMenu disabled={storyboardLocked || !completedStoryboardFrameCount} exporting={exportingStoryboard} onExport={mode => onStoryboardExport?.(node, mode)} />
                <button type="button" className="icon-only" onClick={addFrame} disabled={storyboardLocked || frames.length >= storyboardMaxFrameCount} title="Add frame" aria-label="Add frame"><Plus size={15} /></button>
                {storyboardBoardOutputPort && (
                  <span className="storyboard-action-output" title={storyboardBoardIsCurrent(node) ? "Connect storyboard output" : "Storyboard output prepares automatically after generation"}>
                    <PortHandle node={node} port={storyboardBoardOutputPort} side="output" onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {activeTab === "setup" ? (
          <section className="storyboard-setup storyboard-scroll-surface">
            <StoryboardScriptImport key={`${workflowContext?.projectId || ""}:${node.id}`} node={node} frames={frames} busy={storyboardLocked} workflowContext={workflowContext}
              onUpdate={patch => onUpdate(node.id, patch)} onApply={imported => {
                if (storyboardLocked) return;
                onUndoSnapshot?.();
                const references = storyboardReferenceCandidates(node, storyboardIncoming, incomingByNode);
                const nextFrames = normalizedStoryboardFrames(tagImportedScriptFrames(frames, imported, references));
                onUpdate(node.id, { ...clearStoryboardBoardPatch(), storyboardApproach: "Shot List", storyboardFrames: nextFrames,
                  storyboardSelectedFrameIds: [], selectedFrameId: nextFrames[0]?.id || "", storyboardSequenceReview: null,
                  resultItems: storyboardResultItems(nextFrames), resultUrl: nextFrames.find(frame => frame.resultUrl)?.resultUrl || "" });
              }} />
            <div className={`storyboard-setup-grid${shotList ? " shot-list-setup" : ""}`}>
              {shotList ? <StoryboardShotList frames={frames} busy={storyboardLocked} onAdd={addFrame} onRemove={removeFrame} onMove={moveFrame}
                onUpdate={(id, patch) => { const frame = frames.find(item => item.id === id); updateFrame(id, { shotDescription: storyboardShotDescription(frame), ...patch, shotPlanSource: "" }); }}
                onProtect={(id, protectedValue) => { onUndoSnapshot?.(); updateFrame(id, { protected: protectedValue }); }}
                onRun={id => onStoryboardGenerateFrame?.(node, id)} onPreview={openStoryboardFrame}
                renderDescription={(frame, disabled) => <TaggedPromptTextarea className="storyboard-tagged-editor" ariaLabel={`Shot ${frame.number} description`} maxLength={1400}
                  value={storyboardShotDescription(frame)} placeholder="Describe this shot..." tagMatches={storyboardSceneTagMatches(storyboardShotDescription(frame), node, storyboardIncoming, incomingByNode)} readOnly={disabled}
                  onChange={event => updateFrame(frame.id, { shotDescription: event.target.value, shotPlanSource: "" })} />}
                context={<details className="storyboard-shot-context"><summary>Scene Context</summary>
                  <TaggedPromptTextarea className="storyboard-tagged-editor" ariaLabel="Shot list scene context"
                    value={connectedSceneDescription || node.data.sceneDescription || ""} tagMatches={storyboardSceneTagMatches(connectedSceneDescription || node.data.sceneDescription || "", node, storyboardIncoming, incomingByNode)}
                    readOnly={storyboardLocked || sceneDescriptionConnected} placeholder="Optional scene context"
                    onChange={event => onUpdate(node.id, { sceneDescription: event.target.value })} />
                </details>} /> : <label className="storyboard-scene-field">
                <span>Scene Description</span>
                <TaggedPromptTextarea
                  className="storyboard-tagged-editor"
                  value={sceneDescription}
                  placeholder={sceneDescriptionConnected ? "Connected scene description" : "Describe the scene, action, location, and story beat."}
                  tagMatches={sceneCharacterTagMatches}
                  readOnly={storyboardLocked || sceneDescriptionConnected}
                  onChange={(event) => onUpdate(node.id, {
                    sceneDescription: event.target.value,
                    storyboardPlanSceneDescription: "",
                    storyboardAnalysis: ""
                  })}
                />
              </label>}
              <div className="storyboard-settings-grid">
                <NodeRow label="Scene">
                  <input value={displayedSceneName} placeholder="Scene 1" disabled={storyboardLocked} onChange={(event) => onUpdate(node.id, { sceneName: event.target.value })} />
                </NodeRow>
                {shotList ? <NodeRow label="Frames"><output className="storyboard-shot-count">{frames.length}</output></NodeRow> : <NodeRow label="Frames">
                  <div className="storyboard-frame-count-control">
                    <select
                      value={frameCountMode}
                      disabled={storyboardLocked}
                      onChange={(event) => {
                        if (event.target.value === storyboardAutoFrameCount) {
                          onUpdate(node.id, { frameCount: storyboardAutoFrameCount });
                        } else {
                          onUpdate(node.id, { frameCount: String(storyboardFrameCountForNode(node, storyboardIncoming)) });
                        }
                      }}
                    >
                      <option value={storyboardAutoFrameCount}>Auto</option>
                      <option value="Custom">Custom</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      max={storyboardMaxFrameCount}
                      step="1"
                      value={customFrameCountValue}
                      placeholder={`1-${storyboardMaxFrameCount}`}
                      disabled={storyboardLocked || frameCountMode === storyboardAutoFrameCount}
                      onChange={(event) => {
                        const parsed = Number.parseInt(event.target.value, 10);
                        const nextCount = Number.isFinite(parsed) ? Math.min(storyboardMaxFrameCount, Math.max(1, parsed)) : storyboardDefaultFrameCount;
                        onUpdate(node.id, { frameCount: String(nextCount) });
                      }}
                    />
                  </div>
                </NodeRow>}
                <NodeRow label="Approach">
                  <select aria-label="Storyboard approach" aria-describedby={`storyboard-approach-${node.id}`} value={storyboardPlanningSettings(node.data).approach} disabled={storyboardLocked} onChange={event => onUpdate(node.id, { storyboardApproach: event.target.value })}>
                    {(storyboardPlanningSettings(node.data).approach === "Narrative" ? ["Narrative", ...storyboardApproaches] : storyboardApproaches).map(value => <option key={value} value={value}>{storyboardApproachDetails[value].label}</option>)}
                  </select>
                  <small id={`storyboard-approach-${node.id}`} className="storyboard-approach-description" aria-live="polite">{storyboardApproachDetails[storyboardPlanningSettings(node.data).approach].description}</small>
                </NodeRow>
                <NodeRow label="Camera Personality">
                  <select aria-label="Camera personality" value={storyboardPlanningSettings(node.data).cameraPersonality} disabled={storyboardLocked} onChange={event => onUpdate(node.id, { storyboardCameraPersonality: event.target.value, storyboardPlanSceneDescription: "" })}>
                    {storyboardCameraPersonalities.map(value => <option key={value}>{value}</option>)}
                  </select>
                </NodeRow>
                <NodeRow label="Pacing"><select value={storyboardPlanningSettings(node.data).pacing} disabled={storyboardLocked} onChange={event => onUpdate(node.id, { storyboardPacing: event.target.value })}>{storyboardPacing.map(value => <option key={value}>{value}</option>)}</select></NodeRow>
                <NodeRow label="Duration (sec)"><input type="number" min="1" max="600" placeholder="Optional" value={node.data.storyboardTargetDuration || ""} disabled={storyboardLocked} onChange={event => onUpdate(node.id, { storyboardTargetDuration: event.target.value })} /></NodeRow>
                <NodeRow label="Scene Text" inputPort={sceneDescriptionInputPort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                  <button type="button" className={sceneDescriptionConnected ? "connected-field" : ""} disabled={storyboardLocked}>
                    {sceneDescriptionConnected ? connectedSummary(incoming.sceneDescriptionIn, "Connected text") : "Optional Description"}
                  </button>
                </NodeRow>
                <NodeRow label="Location" inputPort={sceneReferenceInputPort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                  <button type="button" className={storyboardIncoming.sceneReferenceIn?.length ? "connected-field" : ""} disabled={storyboardLocked}>
                    {connectedSummary(incoming.sceneReferenceIn, "Optional location")}
                  </button>
                </NodeRow>
                <NodeRow label="Props" inputPort={propsInputPort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                  <button type="button" className={storyboardIncoming.propsIn?.length ? "connected-field" : ""} disabled={storyboardLocked}>
                    {connectedSummary(incoming.propsIn, "Optional props")}
                  </button>
                </NodeRow>
                <NodeRow label="Character" inputPort={characterInputPort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                  <button type="button" className={storyboardIncoming.characterIn?.length ? "connected-field" : ""} disabled={storyboardLocked}>
                    {connectedSummary(incoming.characterIn, "Optional Character sheets")}
                  </button>
                </NodeRow>
              </div>
            </div>
            <div className="storyboard-mood-row compact">
              <label className="storyboard-notes-field">
                <span>Planning Notes</span>
                <textarea value={node.data.storyboardNotes || ""} placeholder={"Optional scene rules"} disabled={storyboardLocked} onChange={(event) => onUpdate(node.id, { storyboardNotes: event.target.value })} />
              </label>
            </div>
            {node.data.storyboardAnalysis && <p className="storyboard-analysis">{node.data.storyboardAnalysis}</p>}
          </section>
        ) : activeTab === "advanced" ? (
          <section className="storyboard-advanced storyboard-scroll-surface">
            <div className="storyboard-advanced-panel">
              <div className="storyboard-advanced-controls">
                <div className="storyboard-style-master-row">
                  <span>Storyboard Style</span>
                  <button
                    type="button"
                    className={`storyboard-master-toggle ${storyboardStyleEnabled ? "enabled" : ""}`}
                    disabled={storyboardLocked}
                    onClick={() => {
                      const nextEnabled = !storyboardStyleEnabled;
                      onUpdate(node.id, {
                        useStoryboardStyle: nextEnabled,
                        useMoodBoard: nextEnabled
                      });
                    }}
                    aria-pressed={storyboardStyleEnabled}
                    title={storyboardStyleEnabled ? "Storyboard Style enabled" : "Storyboard Style disabled"}
                  >
                    <span />
                  </button>
                  <small>Disable Storyboard Style to use custom style and mood references.</small>
                </div>
                <NodeRow label="Image Model">
                  <select className={isOpenAiImage26Model(node.data.model) ? "image-model-long-name" : undefined} title="Storyboard image model" value={normalizeStoryboardImageModel(node.data.model)} disabled={storyboardLocked} onChange={(event) => onUpdate(node.id, storyboardImageSettings({ ...node.data, model: event.target.value }, generationProvider))}>
                    {storyboardImageModelOptions.map((model) => <option key={model} value={model}>{model}</option>)}
                  </select>
                </NodeRow>
                <NodeRow label="Resolution">
                  <select value={storyboardResolutionForNode(node)} disabled={storyboardLocked} onChange={(event) => onUpdate(node.id, { resolution: event.target.value })}>
                    {imageModelResolutionOptions(node.data.model, generationProvider).map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </NodeRow>
                <NodeRow label="Aspect Ratio">
                  <select value={storyboardAspectRatioForNode(node)} disabled={storyboardLocked} onChange={(event) => onUpdate(node.id, { aspectRatio: event.target.value })}>
                    {!storyboardModelAspectRatios(node.data.model, generationProvider).includes(storyboardAspectRatioForNode(node)) && <option disabled value={storyboardAspectRatioForNode(node)}>{storyboardAspectRatioForNode(node)} (unavailable)</option>}
                    {storyboardModelAspectRatios(node.data.model, generationProvider).map((ratio) => (
                      <option key={ratio}>{ratio}</option>
                    ))}
                  </select>
                </NodeRow>
                <NodeRow label="Quality Control">
                  <select
                    aria-label="Storyboard quality control"
                    value={node.data.storyboardAutoQc === false ? "off" : node.data.storyboardQcMode === "deep" ? "deep" : "balanced"}
                    disabled={storyboardLocked}
                    onChange={(event) => onUpdate(node.id, { storyboardAutoQc: event.target.value !== "off", storyboardQcMode: event.target.value === "deep" ? "deep" : "balanced" })}
                    title="Balanced reviews smaller copies and confirms possible failures. Deep reviews full-resolution images. Off skips automatic review."
                  >
                    <option value="balanced">Balanced</option>
                    <option value="deep">Deep</option>
                    <option value="off">Off</option>
                  </select>
                </NodeRow>
              </div>
              <div className={`storyboard-custom-inputs ${storyboardStyleEnabled ? "disabled" : ""}`}>
                <NodeRow label="Style" inputPort={customStylePort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                  <button type="button" className={incoming.styleIn?.length ? "connected-field" : ""} disabled={storyboardLocked || storyboardStyleEnabled}>
                    {connectedSummary(incoming.styleIn, "Add style")}
                  </button>
                </NodeRow>
                <NodeRow label="Mood Board" inputPort={customTransferPort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                  <button type="button" className={incoming.transferIn?.length ? "connected-field" : ""} disabled={storyboardLocked || storyboardStyleEnabled}>
                    {connectedSummary(incoming.transferIn, "Add mood board")}
                  </button>
                </NodeRow>

              </div>
            </div>
          </section>
        ) : (
          <section className="storyboard-view storyboard-scroll-surface" style={storyboardFrameAspectStyle}>
            <StoryboardRevisionControls node={node} frames={frames} busy={storyboardLocked} editingLocked={panelEditingLocked} setupChanged={!storyboardPlanCurrent && frames.some(frame => frame.prompt)} onUpdate={onUpdate} onRevise={onStoryboardRevise} onGenerate={onStoryboardGenerateAll} onReview={onStoryboardReview} />
            {node.data.storyboardBoardError && <div className="storyboard-output-error" role="status"><span>{node.data.storyboardBoardError}</span><button type="button" className="icon-only" disabled={storyboardLocked} title="Retry storyboard output" aria-label="Retry storyboard output" onClick={() => onStoryboardPrepare?.(node)}><RefreshCw size={14} /></button></div>}
            <div className="storyboard-frame-grid" data-storyboard-aspect={storyboardAspectKey}>
              {frames.map((frame) => {
                const selected = frame.id === selectedFrame?.id;
                const frameBusy = frame.status === "running" || frame.status === "queued" || frame.status === "reviewing";
                const frameEditingLocked = panelEditingLocked || frameBusy;
                const frameCharacterTagMatches = storyboardSceneTagMatches(frame.prompt || "", node, storyboardIncoming, incomingByNode);
                return (
                  <article
                    key={frame.id}
                    className={`storyboard-frame-card ${selected ? "selected" : ""} ${(node.data.storyboardSelectedFrameIds || []).includes(frame.id) ? "is-checked" : ""} ${frame.resultUrl ? "has-result" : ""} ${frameBusy ? "is-busy" : ""}`}
                    data-storyboard-node-id={node.id}
                    data-storyboard-frame-id={frame.id}
                    draggable={!storyboardLocked && !frame.protected}
                    onDragStart={(event) => {
                      if (storyboardLocked) {
                        event.preventDefault();
                        return;
                      }
                      event.stopPropagation();
                      const dragItem = storyboardFrameOutputItem(frame);
                      if (dragItem) setOutputItemDragData(event.dataTransfer, dragItem, outputDragMime);
                      event.dataTransfer.effectAllowed = dragItem ? "copyMove" : "move";
                      event.dataTransfer.setData("application/x-storyboard-frame-id", frame.id);
                      setStoryboardFrameDragImage(event, frame.number);
                    }}
                    onDragEnd={() => clearOutputItemDragData(storyboardFrameOutputItem(frame))}
                    onDragOverCapture={handleFrameDragOver}
                    onDropCapture={(event) => handleFrameDrop(event, frame.id)}
                    onDragOver={handleFrameDragOver}
                    onDrop={(event) => handleFrameDrop(event, frame.id)}
                    onClick={() => {
                      if (frameEditingLocked) return;
                      onUpdate(node.id, { selectedFrameId: frame.id, resultUrl: frame.resultUrl || node.data.resultUrl });
                    }}
                  >
                    <div
                      className="storyboard-frame-media"
                      data-storyboard-node-id={node.id}
                      data-storyboard-frame-id={frame.id}
                      onDragOver={handleFrameDragOver}
                      onDrop={(event) => handleFrameDrop(event, frame.id)}
                      onDoubleClick={(event) => openStoryboardFrame(frame, event)}
                      title={frame.resultUrl ? "Double-click to edit frame" : undefined}
                    >
                      {frame.resultUrl ? (
                        <img
                          {...fullResolutionImageProps(frame.resultUrl, frame.fileName || `frame_${String(frame.number).padStart(2, "0")}.png`)}
                          src={storyboardFrameImageSrc(frame)}
                          alt={`Storyboard frame ${frame.number}`}
                          draggable={false}
                          loading="lazy"
                          decoding="async"
                          onError={(event) => {
                            const fallbackSrc = storyboardFrameFallbackSrc(frame);
                            if (fallbackSrc && event.currentTarget.src !== new URL(fallbackSrc, window.location.href).href) {
                              event.currentTarget.src = fallbackSrc;
                            }
                          }}
                        />
                      ) : (
                        <div className="storyboard-frame-empty">
                          <Clapperboard size={22} />
                          <span>Frame {String(frame.number).padStart(2, "0")}</span>
                        </div>
                      )}
                      {frameBusy && (
                        <div className="storyboard-frame-rendering">
                          <Loader2 size={18} />
                          <span>{frame.status === "queued" ? "Queued" : frame.status === "reviewing" ? "Reviewing" : "Rendering"}</span>
                        </div>
                      )}
                      <div className="storyboard-frame-number">
                        <input type="checkbox" aria-label={`Select panel ${frame.number}`} disabled={frameEditingLocked || frame.protected} checked={(node.data.storyboardSelectedFrameIds || []).includes(frame.id)} onClick={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()} onChange={event => onUpdate(node.id, { storyboardSelectedFrameIds: event.target.checked ? [...new Set([...(node.data.storyboardSelectedFrameIds || []), frame.id])] : (node.data.storyboardSelectedFrameIds || []).filter(id => id !== frame.id) })} />
                        <GripVertical size={12} />
                        <span>{String(frame.number).padStart(2, "0")}</span>
                      </div>
                    </div>
                    <details className="storyboard-panel-details" name={`storyboard-panel-details-${node.id}`} onClick={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()} onDragStart={event => { event.preventDefault(); event.stopPropagation(); }}>
                      <summary aria-label={`Edit panel ${frame.number}`} title={`Edit panel ${frame.number}`}>
                        <span>{[frame.shot, frame.lens, frame.angle].filter(value => value && value !== "None").join(" / ") || "Panel settings"}</span>
                        {frame.protected && <Lock size={13} aria-label="Protected panel" />}
                        <Pencil size={13} />
                      </summary>
                    <div className="storyboard-frame-controls">
                      <select aria-label={`Panel ${frame.number} shot`} value={frame.shot || "None"} disabled={frameEditingLocked || frame.protected} onChange={(event) => updateFrame(frame.id, { shot: event.target.value })}>
                        {shotPresetNames.map((option) => <option key={option}>{option}</option>)}
                      </select>
                      <select aria-label={`Panel ${frame.number} lens`} value={frame.lens || "None"} disabled={frameEditingLocked || frame.protected} onChange={(event) => updateFrame(frame.id, { lens: event.target.value })}>
                        {lensPresetNames.map((option) => <option key={option}>{option}</option>)}
                      </select>
                      <select aria-label={`Panel ${frame.number} angle`} value={frame.angle || "None"} disabled={frameEditingLocked || frame.protected} onChange={(event) => updateFrame(frame.id, { angle: event.target.value })}>
                        {storyboardCameraChoices.angle.map((option) => <option key={option}>{option}</option>)}
                      </select>
                    </div>
                    <TaggedPromptTextarea
                      className="storyboard-tagged-editor"
                      value={frame.prompt || ""}
                      placeholder="Frame prompt"
                      tagMatches={frameCharacterTagMatches}
                      readOnly={frameEditingLocked || frame.protected}
                      onChange={(event) => updateFrame(frame.id, { prompt: event.target.value })}
                    />
                    <div className="storyboard-frame-actions">
                      <button type="button" className="icon-only" disabled={frameEditingLocked} aria-pressed={frame.protected === true} title={frame.protected ? "Unprotect panel" : "Protect panel"} onClick={event => { event.stopPropagation(); onUndoSnapshot?.(); updateFrame(frame.id, { protected: !frame.protected }); }}>{frame.protected ? <Lock size={13} /> : <Unlock size={13} />}</button>
                      <button type="button" onClick={(event) => { event.stopPropagation(); onStoryboardGenerateFrame?.(node, frame.id); }} disabled={storyboardLocked || frame.protected || !sceneDescription.trim() || !frame.prompt.trim() || (shotList && storyboardShotNeedsPlan(frame))} title="Generate this panel without replanning the scene">
                        {frame.status === "queued" ? "Queued..." : frame.status === "reviewing" ? "Reviewing..." : frame.status === "running" ? "Running..." : "Run"}
                      </button>
                      <button type="button" className="icon-only" title="Delete panel" onClick={(event) => { event.stopPropagation(); removeFrame(frame.id); }} disabled={frames.length <= 1 || storyboardLocked || frame.protected}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                    {frame.purpose && <p className="storyboard-panel-purpose">{frame.shotId} / {frame.phase}: {frame.purpose}</p>}
                    <StoryboardScriptSource source={frame.sourceScript} />
                    {!!frame.versions?.length && <details className="storyboard-panel-versions" onClick={event => event.stopPropagation()}><summary>Previous versions ({frame.versions.length})</summary>{frame.versions.map((version, index) => <div key={`${version.savedAt}-${index}`}><img src={version.resultUrl || version.exportUrl} alt={`Panel ${frame.number}, previous version ${index + 1}`} loading="lazy" /><button type="button" disabled={frameEditingLocked || frame.protected} onClick={() => { onUndoSnapshot?.(); updateFrame(frame.id, restoreStoryboardFrameVersion(frame, index)); }}>Restore {index + 1}</button></div>)}</details>}
                    {frame.qcWarning && <small className="upload-error">{frame.qcWarning}</small>}
                    {!frame.qcWarning && frame.qcSummary && <small className="storyboard-qc-note">QC: {frame.qcSummary}</small>}
                    </details>
                    {frame.error && <small className="upload-error">{frame.error}</small>}
                  </article>
                );
              })}
            </div>
            {node.data.storyboardExport && (
              <div className="storyboard-export-status">
                <Download size={13} />
                <span>
                  {node.data.storyboardExport.pdf
                    ? `Exported PDF to ${node.data.storyboardExport.folderPath || node.data.storyboardExport.folderName || "final boards"}`
                    : `Exported ${node.data.storyboardExport.frameCount || 0} frame${node.data.storyboardExport.frameCount === 1 ? "" : "s"} to ${node.data.storyboardExport.folderPath || node.data.storyboardExport.folderName || "final boards"}`}
                </span>
              </div>
            )}
          </section>
        )}
        {node.data.error && <small className="upload-error storyboard-error">{node.data.error}</small>}
        <button className="preview-resize-handle storyboard-resize-handle" onPointerDown={(event) => onPreviewResizeStart(event, node, "storyboardScale")} title="Resize storyboard" />
      </div>
    );
  }

  if (node.type === "camera") {
    const cameraSelected = hasCameraPreset(node);
    const cameraOutputPort = config.output.find((port) => port.id === "cameraOut");
    return (
      <div className="node-body style-only-node-body camera-node-body">
        {cameraSelected ? (
          <OutputPortRow node={node} port={cameraOutputPort} label={cameraLabel(node)} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
        ) : (
          <div className="style-output-placeholder">Choose camera preset to enable output</div>
        )}

        <div className="style-preset-row">
          <span>Shot</span>
          <select value={node.data.shotPreset || "None"} onChange={(event) => onUpdate(node.id, { shotPreset: event.target.value })}>
            {shotPresetNames.map((presetName) => (
              <option key={presetName}>{presetName}</option>
            ))}
          </select>
        </div>
        <div className="style-preset-row">
          <span>Lens</span>
          <select value={node.data.lensPreset || "None"} onChange={(event) => onUpdate(node.id, { lensPreset: event.target.value })}>
            {lensPresetNames.map((presetName) => (
              <option key={presetName}>{presetName}</option>
            ))}
          </select>
        </div>
        <div className="style-preset-row">
          <span>Type</span>
          <select value={node.data.typePreset || "None"} onChange={(event) => onUpdate(node.id, { typePreset: event.target.value })}>
            {typePresetNames.map((presetName) => (
              <option key={presetName}>{presetName}</option>
            ))}
          </select>
        </div>
      </div>
    );
  }

  if (node.type === "transfer") {
    const transferImages = Array.isArray(node.data.transferImages) ? node.data.transferImages : [];
    const canAddImages = !node.data.locked && transferImages.length < maxTransferImages;
    const hasTransferOutput = node.data.activated && node.data.resultUrl;
    const outputConnected = connectedPortKeys.has(`${node.id}:${outputPort.id}`);
    return (
      <div className="node-body style-node-body">
        {hasTransferOutput || outputConnected ? (
          <OutputPortRow node={node} port={outputPort} label={moodBoardOutputFileName} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
        ) : (
          <div className="style-output-placeholder">Lock mood board to enable output</div>
        )}

        <StyleCollage
          images={transferImages}
          locked={node.data.locked}
          outputUrl={hasTransferOutput ? node.data.resultUrl : ""}
          outputLabel={moodBoardOutputFileName}
          onRemove={(imageId) => onTransferImageRemove(node.id, imageId)}
          onDropImages={(files) => onTransferImagesUpload(node, files)}
          onDropOutput={(item) => onTransferOutputImport?.(node, item)}
        />

        <div className="style-actions">
          <label className={`style-upload-button ${!canAddImages ? "disabled" : ""}`}>
            <FileImage size={16} />
            <span>{transferImages.length ? "Add images" : "Upload images"}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={!canAddImages} onChange={(event) => onTransferImagesUpload(node, event.target.files)} />
          </label>
          <button
            className={`style-lock-button ${node.data.locked ? "locked" : ""}`}
            onClick={() => (node.data.locked ? onTransferUnlock(node.id) : onTransferActivate(node))}
            disabled={transferCompiling || (!node.data.locked && !transferImages.length)}
            title={node.data.locked ? "Unlock mood board" : `Compile ${moodBoardOutputFileName}`}
          >
            {node.data.locked ? <Lock size={16} /> : <Unlock size={16} />}
          </button>
        </div>

        <div className="style-meta">
          <span>{transferImages.length}/{maxTransferImages}</span>
          <span>{transferCompiling ? "Compiling..." : node.data.locked ? "Locked" : "Editable"}</span>
        </div>
        {node.data.fileName && <small>{node.data.fileName}</small>}
        {node.data.status === "uploading" && <small className="upload-status">Uploading...</small>}
        {node.data.error && <small className="upload-error">{node.data.error}</small>}
        {hasTransferOutput && <button className="preview-resize-handle mood-board-resize-handle" onPointerDown={(event) => onPreviewResizeStart(event, node, "moodBoardScale")} title="Resize mood board" />}
      </div>
    );
  }

  if (node.type === "style") {
    const selectedPreset = node.data.stylePreset || "None";
    const selectedGrade = normalizeStyleGradePresetName(node.data.gradePreset || "None");
    const customPaletteSelected = selectedGrade === "Custom";
    const precisePaletteSelected = selectedGrade === preciseColorPickerGrade;
    const paletteSelected = isPaletteGrade(selectedGrade);
    const paletteData = styleGradePaletteData(node.data);
    const paletteColors = normalizedCustomPaletteColors(paletteData);
    const styleSelected = styleOutputEnabled(node.data);
    const filmGrade = activeFilmStillGrade(node.data);
    const customGradeAnalysis = !filmGrade && paletteSelected && paletteColors.length
      ? analyzeColorLookPalette(paletteColors.map((color) => color.hex))
      : null;

    function updatePrecisePalette(patch) {
      onUpdate(node.id, { precisePalette: { ...node.data.precisePalette, ...patch } });
    }

    async function handlePaletteImageUpload(files) {
      const file = firstAcceptedFile(files, "image");
      if (!file) return;
      await handlePaletteImageSource({
        sourceName: file.name,
        extract: () => extractCustomPaletteFromFile(file)
      });
    }

    async function handlePaletteOutputImport(item) {
      const handPicked = filmStillGradePatch(item);
      if (handPicked) {
        paletteRequest.current++;
        onUndoSnapshot?.();
        onUpdate(node.id, handPicked);
        return;
      }
      const asset = assetFromOutputItem(item);
      if (!asset || asset.mediaType !== "image" || !asset.localUrl) {
        onUpdate(node.id, { customPaletteError: "Drop an image output to extract a grade." });
        return;
      }
      await handlePaletteImageSource({
        sourceName: asset.fileName || item.label || "NewtNode image",
        extract: () => extractCustomPaletteFromUrl(asset.localUrl)
      });
    }

    async function handlePaletteImageSource({ sourceName, extract }) {
      const request = ++paletteRequest.current;
      onUndoSnapshot?.();
      onUpdate(node.id, {
        customPaletteStatus: "extracting",
        customPaletteError: ""
      });
      try {
        const extracted = await extract();
        if (request !== paletteRequest.current) return;
        const firstExtractedColor = extracted.colors?.[0]?.hex;
        onUpdate(node.id, {
          gradePreset: "Custom",
          customPaletteStatus: "",
          customPaletteError: "",
          customPaletteSourceName: sourceName,
          customPalettePreviewUrl: extracted.previewUrl,
          customPaletteColors: extracted.colors,
          customPaletteRgbText: "",
          filmStillGrade: null,
          customPalettePicker: firstExtractedColor || node.data.customPalettePicker || "#ddc631"
        });
      } catch (error) {
        if (request !== paletteRequest.current) return;
        onUpdate(node.id, {
          customPaletteStatus: "",
          customPaletteError: error.message || "Could not extract palette from image."
        });
      }
    }

    function handlePaletteDrop(event) {
      allowFileDrop(event);
      const outputItem = outputItemFromDataTransfer(event.dataTransfer) || currentDraggedOutputItem();
      if (outputItem?.type === "image") {
        handlePaletteOutputImport(outputItem);
        return;
      }
      handlePaletteImageUpload(event.dataTransfer.files);
    }

    function addPickerColor() {
      const pickerColor = paletteData.customPalettePicker || "#ddc631";
      const nextColors = uniqueCustomPaletteColors([...paletteColors, customPaletteColorFromHex(pickerColor)]).slice(0, 10);
      const colorAlreadyApplied = nextColors.length === paletteColors.length && nextColors.every((color, index) => color.hex === paletteColors[index]?.hex);
      if (colorAlreadyApplied) return;
      onUndoSnapshot?.();
      updatePrecisePalette({ colors: nextColors, rgbText: "", picker: pickerColor, error: "" });
    }

    async function pickScreenColor() {
      if (typeof window === "undefined" || !window.EyeDropper) {
        updatePrecisePalette({ error: "Eye dropper is not available in this browser." });
        return;
      }
      try {
        const result = await new window.EyeDropper().open();
        const color = customPaletteColorFromHex(result.sRGBHex);
        updatePrecisePalette({ picker: color.hex, error: "" });
      } catch (error) {
        if (error?.name === "AbortError") return;
        updatePrecisePalette({ error: "Could not pick that color." });
      }
    }

    function clearCustomPalette() {
      paletteRequest.current++;
      onUndoSnapshot?.();
      onUpdate(node.id, {
        filmStillGrade: null,
        customPaletteRgbText: "",
        customPaletteColors: [],
        customPalettePreviewUrl: "",
        customPaletteSourceName: "",
        customPaletteStatus: "",
        customPaletteError: ""
      });
    }

    function clearPrecisePalette() {
      onUndoSnapshot?.();
      updatePrecisePalette({ colors: [], rgbText: "", error: "" });
    }

    function updateInlinePicker(event) {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const y = clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      const saturation = Math.round(x * 100);
      const value = Math.round((1 - y) * 100);
      const color = customPaletteColorFromHsv(pickerColor.hue, saturation, value);
      updatePrecisePalette({ picker: color.hex, error: "" });
    }

    function startInlinePicker(event) {
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      updateInlinePicker(event);
    }

    function updateHuePicker(event) {
      const rect = event.currentTarget.getBoundingClientRect();
      const y = clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      const hue = Math.round(y * 360);
      const color = customPaletteColorFromHsv(hue, pickerColor.saturation, pickerColor.value);
      updatePrecisePalette({ picker: color.hex, error: "" });
    }

    function startHuePicker(event) {
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      updateHuePicker(event);
    }

    const pickerColor = customPaletteColorFromHex(paletteData.customPalettePicker || "#ddc631");
    const hasImagePalette = Boolean(node.data.customPalettePreviewUrl);
    const pickerHueColor = customPaletteColorFromHsv(pickerColor.hue, 100, 100);
    const pickerMarkerStyle = {
      "--picker-color": pickerColor.hex,
      "--picker-hue-color": pickerHueColor.hex,
      "--picker-x": `${pickerColor.saturation}%`,
      "--picker-y": `${100 - pickerColor.value}%`,
      "--picker-hue-y": `${pickerColor.hue / 3.6}%`
    };

    return (
      <div className="node-body style-only-node-body">
        {styleSelected ? (
          <OutputPortRow
            node={node}
            port={outputPort}
            label={styleGradeLabel(node.data)}
            onConnectStart={onConnectStart}
            onDisconnectInput={onDisconnectInput}
            connectedPortKeys={connectedPortKeys}
          />
        ) : (
          <div className="style-output-placeholder">{paletteSelected ? "Add grade colors to enable output" : "Choose style or grade to enable output"}</div>
        )}

        <div className="style-preset-row">
          <span>Style</span>
          <select aria-label="Style preset" value={selectedPreset} onChange={(event) => onUpdate(node.id, { stylePreset: event.target.value })}>
            {stylePresetNames.map((presetName) => (
              <option key={presetName}>{presetName}</option>
            ))}
          </select>
        </div>

        <div className="style-preset-row">
          <span>Grade</span>
          <select aria-label="Grade preset" value={selectedGrade} onChange={(event) => onUpdate(node.id, { gradePreset: event.target.value, customPaletteError: "" })}>
            {styleGradePresetNames.map((presetName) => (
              <option key={presetName}>{presetName}</option>
            ))}
          </select>
        </div>

        {paletteSelected && (
          <section className="custom-palette-panel" onDragOver={customPaletteSelected ? allowFileDrop : undefined} onDrop={customPaletteSelected ? handlePaletteDrop : undefined}>
            {customPaletteSelected && <div className={`custom-palette-image-wrap ${hasImagePalette ? "has-preview" : ""}`}>
              <label className={`custom-palette-image-drop ${node.data.customPalettePreviewUrl ? "has-preview" : ""}`} title={node.data.customPalettePreviewUrl ? "Replace palette image" : "Extract palette from image"}>
                {node.data.customPalettePreviewUrl ? (
                  <img {...fullResolutionImageProps(node.data.customPalettePreviewUrl, "custom-palette.png")} className="custom-palette-preview" src={previewImageUrl(node.data.customPalettePreviewUrl)} alt="Extracted custom palette" loading="lazy" decoding="async" />
                ) : (
                  <span className="custom-palette-empty">
                    <FileImage size={18} />
                    <span>Drop image or click to extract palette</span>
                  </span>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => {
                    handlePaletteImageUpload(event.currentTarget.files);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              {hasImagePalette && (
                <button type="button" className="custom-palette-image-clear" onClick={clearCustomPalette} title="Clear extracted palette">
                  <Trash2 size={15} />
                </button>
              )}
            </div>}

            {filmGrade && <div className="custom-palette-swatches" aria-label="Film Still hand-picked colors">
              {filmGrade.colors.map(hex => <span key={hex} title={hex} style={{ "--swatch-color": hex }} />)}
            </div>}

            {precisePaletteSelected && (
              <>
                <div className="custom-palette-inline-picker">
                  <div className="custom-palette-spectrum-wrap" style={pickerMarkerStyle}>
                    <button
                      type="button"
                      className="custom-palette-spectrum"
                      onPointerDown={startInlinePicker}
                      onPointerMove={(event) => {
                        if (event.buttons === 1) updateInlinePicker(event);
                      }}
                      title="Pick a palette color"
                    >
                      <span className="custom-palette-marker" />
                    </button>
                    <button
                      type="button"
                      className="custom-palette-hue-rail"
                      onPointerDown={startHuePicker}
                      onPointerMove={(event) => {
                        if (event.buttons === 1) updateHuePicker(event);
                      }}
                      title="Choose hue"
                    >
                      <span className="custom-palette-hue-thumb" />
                    </button>
                  </div>
                  <div className="custom-palette-tool-rail">
                    <button type="button" className="custom-palette-tool" onClick={addPickerColor} title="Add selected color">
                      <Plus size={16} />
                      <span>Add</span>
                    </button>
                    <button type="button" className="custom-palette-tool" onClick={pickScreenColor} title="Use eye dropper">
                      <Pipette size={16} />
                      <span>Pick</span>
                    </button>
                    <button type="button" className="custom-palette-tool muted" onClick={clearPrecisePalette} title="Clear palette colors">
                      <Trash2 size={16} />
                      <span>Clear</span>
                    </button>
                  </div>
                </div>

                <div className="custom-palette-swatches" aria-label="Custom palette colors">
                  {paletteColors.map((color) => (
                    <span key={`${color.hex}-${color.hue}-${color.value}`} title={`${color.hex} RGB(${color.r}, ${color.g}, ${color.b}) H${color.hue} V${color.value}%`} style={{ "--swatch-color": color.hex }} />
                  ))}
                </div>
              </>
            )}
            {customGradeAnalysis && (
              <div className="custom-grade-analysis">
                <div className="custom-grade-summary">
                  <span>{customGradeAnalysis.temperature}</span>
                  <span>{customGradeAnalysis.contrast} contrast</span>
                  <span>{customGradeAnalysis.saturation}</span>
                </div>
                <div className="custom-grade-hex-list" aria-label="Optimized grade HEX values">
                  {customGradeAnalysis.colors.map((color) => (
                    <span key={color.hex} title={`${color.hex} RGB(${color.r}, ${color.g}, ${color.b})`}>
                      <i style={{ "--swatch-color": color.hex }} />
                      <code>{color.hex}</code>
                    </span>
                  ))}
                </div>
              </div>
            )}
            {customPaletteSelected && node.data.customPaletteStatus === "extracting" && <small className="custom-palette-status">Extracting...</small>}
            {paletteData.customPaletteError && <small className="upload-error">{paletteData.customPaletteError}</small>}
          </section>
        )}
        {node.data.libraryStyle && <LibraryLookPreview look={node.data.libraryStyle} onChange={libraryStyle => onUpdate(node.id, { libraryStyle })} onSelectGrade={handlePaletteOutputImport} selectedGradeUrl={node.data.customPalettePreviewUrl} />}
        {!node.data.libraryStyle && node.data.libraryGrade && <LibraryLookPreview gradeOnly look={node.data.libraryGrade} onChange={libraryGrade => onUpdate(node.id, { libraryGrade })} onSelectGrade={handlePaletteOutputImport} selectedGradeUrl={node.data.customPalettePreviewUrl} />}
      </div>
    );
  }

  if (node.type === "preview") {
    const { source: previewSource, item: previewItem, itemIndex: previewIndex } = previewSelectionForNode(node, previewSources);
    const previewItems = previewSource?.items || [];
    const activePreviewTab = ["layout", "compare"].includes(node.data.previewTab) ? node.data.previewTab : "preview";
    const layoutItems = normalizedPreviewLayoutItems(node.data.previewLayoutItems);
    const layoutColumnCount = previewLayoutColumnCount(layoutItems);
    const framePixelWidth = previewBaseWidth * (node.data.previewScale || 1) * (previewZoom || 1) * (window.devicePixelRatio || 1) / layoutColumnCount;
    const layoutExporting = node.data.previewLayoutExportStatus === "exporting";
    const layoutExport = node.data.previewLayoutExport || null;
    const sourcePort = config.input.find((port) => port.id === "sourceIn");

    function selectPreviewItem(index, event) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      if (!previewSource || !previewItems.length) return;
      const nextIndex = ((index % previewItems.length) + previewItems.length) % previewItems.length;
      const item = previewItems[nextIndex];
      if (!item?.url) return;
      const sourceNode = incoming.sourceIn?.find(({ source }) => source.id === previewSource.sourceNodeId)?.source;
      const coverageSource = sourceNode && isReframeNode(sourceNode) ? sourceNode : null;
      if (!item.batchSlotId && !sourceNode?.data.pinnedOutput) onUpdate(previewSource.sourceNodeId, {
        selectedResultIndex: item.sourceResultIndex ?? nextIndex,
        resultUrl: item.url,
        ...(coverageSource ? selectCoverageVersion(normalizeCameraCoverageData(coverageSource.data), item.shotId, item.versionId) : {})
      });
      onUpdate(node.id, previewSelectionPatch(previewSource, nextIndex));
    }

    function startPreviewThumbDrag(event, item, index) {
      if (!item?.url || !item?.type) return;
      const dragItem = {
        id: `preview:${previewSource.id}:${index}`,
        url: item.url,
        type: item.type,
        label: item.label || `${previewSource.label} ${index + 1}`,
        fileName: item.fileName || fileNameFromLocalUrl(item.url),
        mimeType: item.mimeType || mimeForOutputItem(item),
        ...(item.svgUrl ? { svgUrl: item.svgUrl, svgFileName: item.svgFileName || fileNameFromLocalUrl(item.svgUrl) } : {})
      };
      setOutputItemDragData(event.dataTransfer, dragItem, outputDragMime);
    }

    function previewLayoutDropAllowed(event) {
      const types = Array.from(event.dataTransfer?.types || []);
      return types.includes(previewLayoutDragMime) || hasOutputItemDragData(event.dataTransfer);
    }

    function handleLayoutDragOver(event) {
      if (!previewLayoutDropAllowed(event)) return;
      allowFileDrop(event);
      event.dataTransfer.dropEffect = Array.from(event.dataTransfer?.types || []).includes(previewLayoutDragMime) ? "move" : "copy";
    }

    function addLayoutItem(item, beforeId = "") {
      if (item?.type !== "image" || !item.url) return;
      const nextItem = createPreviewLayoutItem(item);
      const currentItems = normalizedPreviewLayoutItems(node.data.previewLayoutItems);
      const hiddenUrls = normalizedPreviewLayoutHiddenUrls(node.data.previewLayoutHiddenUrls).filter((url) => url !== nextItem.url && url !== nextItem.sourceUrl);
      const insertIndex = beforeId ? currentItems.findIndex((layoutItem) => layoutItem.id === beforeId) : -1;
      const nextItems = [...currentItems];
      if (insertIndex >= 0) nextItems.splice(insertIndex, 0, nextItem);
      else nextItems.push(nextItem);
      onUndoSnapshot?.();
      onUpdate(node.id, {
        previewTab: "layout",
        previewLayoutItems: nextItems,
        previewLayoutHiddenUrls: hiddenUrls
      });
    }

    function moveLayoutItem(fromId, beforeId = "") {
      if (!fromId || fromId === beforeId) return;
      const currentItems = normalizedPreviewLayoutItems(node.data.previewLayoutItems);
      const fromIndex = currentItems.findIndex((item) => item.id === fromId);
      if (fromIndex < 0) return;
      const nextItems = [...currentItems];
      const [moved] = nextItems.splice(fromIndex, 1);
      const toIndex = beforeId ? nextItems.findIndex((item) => item.id === beforeId) : -1;
      if (toIndex >= 0) nextItems.splice(toIndex, 0, moved);
      else nextItems.push(moved);
      if (samePreviewLayoutItems(currentItems, nextItems)) return;
      onUndoSnapshot?.();
      onUpdate(node.id, { previewLayoutItems: nextItems });
    }

    function handleLayoutDrop(event, beforeId = "") {
      if (!previewLayoutDropAllowed(event)) return;
      allowFileDrop(event);
      const layoutItemId = event.dataTransfer.getData(previewLayoutDragMime);
      if (layoutItemId) {
        moveLayoutItem(layoutItemId, beforeId);
        return;
      }
      const outputItem = outputItemFromDataTransfer(event.dataTransfer);
      if (outputItem?.type === "image") addLayoutItem(outputItem, beforeId);
    }

    function startLayoutItemDrag(event, item) {
      if (!item?.url) return;
      event.dataTransfer.setData(previewLayoutDragMime, item.id);
      setOutputItemDragData(event.dataTransfer, item, outputDragMime);
      event.dataTransfer.effectAllowed = "copyMove";
    }

    function removeLayoutItem(itemId, event) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      const target = layoutItems.find((item) => item.id === itemId);
      const nextItems = layoutItems.filter((item) => item.id !== itemId);
      if (nextItems.length === layoutItems.length) return;
      const nextHiddenUrls = normalizedPreviewLayoutHiddenUrls(node.data.previewLayoutHiddenUrls);
      [target?.sourceUrl, target?.url].filter(Boolean).forEach((url) => {
        if (!nextHiddenUrls.includes(url)) nextHiddenUrls.push(url);
      });
      onUndoSnapshot?.();
      onUpdate(node.id, {
        previewLayoutItems: nextItems,
        previewLayoutHiddenUrls: nextHiddenUrls
      });
    }

    // Several originals may finish before React commits the next Layout. Each
    // patch must include earlier measurements from this same render.
    let measuredLayoutItems = layoutItems;
    function rememberLayoutItemImageElement(itemId, image) {
      const width = previewLayoutDimension(image?.naturalWidth);
      const height = previewLayoutDimension(image?.naturalHeight);
      if (!itemId || !width || !height) return;
      measuredLayoutItems = measuredLayoutItems.map(item => item.id === itemId ? { ...item, width, height } : item);
      onUpdate(node.id, { previewLayoutItems: measuredLayoutItems });
    }

    function openLayoutItem(item, event) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      if (!item?.url) return;
      onPreviewOpen?.({
        ...item,
        editContext: {
          type: "previewLayout",
          nodeId: node.id,
          itemId: item.id
        }
      });
    }

    return (
      <div className="node-body preview-node-body">
        <div className="preview-tabs" role="tablist" aria-label="Preview views" onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" role="tab" aria-selected={activePreviewTab === "preview"} className={activePreviewTab === "preview" ? "active" : ""} onClick={() => onUpdate(node.id, { previewTab: "preview" })}>
            Preview
          </button>
          <button type="button" role="tab" aria-selected={activePreviewTab === "layout"} className={activePreviewTab === "layout" ? "active" : ""} onClick={() => {
            const nextItems = mergePreviewImagesIntoLayout(layoutItems, previewLayoutSourceItems(previewSource), normalizedPreviewLayoutHiddenUrls(node.data.previewLayoutHiddenUrls));
            onUpdate(node.id, samePreviewLayoutItems(layoutItems, nextItems) ? { previewTab: "layout" } : { previewTab: "layout", previewLayoutItems: nextItems });
          }}>
            Layout
          </button>
          <button type="button" role="tab" aria-selected={activePreviewTab === "compare"} className={activePreviewTab === "compare" ? "active" : ""} onClick={() => onUpdate(node.id, { previewTab: "compare" })}>
            Compare
          </button>
        </div>

        <PreviewCompare active={activePreviewTab === "compare"} sources={previewSources} layoutItems={layoutItems} currentItem={previewItem}
          handleScale={previewZoom ? comparisonHandleScale(previewZoom) : undefined}>
          <PortHandle node={node} port={sourcePort} side="input" onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
        </PreviewCompare>
        {activePreviewTab !== "compare" && <NodeRow label="Source" inputPort={sourcePort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
          {previewSources.length > 1 ? (
            <select
              className="connected-field"
              value={previewSource?.id || ""}
              onChange={(event) => onUpdate(node.id, { previewSourceId: event.target.value, previewItemIndex: 0 })}
            >
              {previewSources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label}
                  {source.items.length > 1 ? ` (${source.items.length})` : ""}
                </option>
              ))}
            </select>
          ) : (
            <button className={previewSource ? "connected-field" : ""}>{previewSource ? previewSource.label : "Connect media"}</button>
          )}
        </NodeRow>}

        {activePreviewTab === "preview" && (
          <>
            <div data-result-source={previewItem?.sourceNodeId} data-result-url={previewItem?.url} className={`preview-stage ${previewItem || previewSource?.editorTimeline ? "has-preview" : ""}`} onDragStart={(event) => event.preventDefault()}>
              {previewSource?.editorTimeline && <React.Suspense fallback={<span>Loading timeline...</span>}><EditorMonitor nodeId={previewSource.sourceNodeId} timeline={previewSource.editorTimeline} /></React.Suspense>}
              {previewItem?.type === "image" && fullResolutionImageUrl(previewItem) && <img {...fullResolutionImageProps(previewItem)} key={previewItem.url} src={fullResolutionImageUrl(previewItem)} alt={previewItem.label || previewSource.label} draggable={false} loading="lazy" decoding="async" onError={useNewtNodeImageFallback} />}
              {previewItem?.type === "image" && <PreviewImageDownload item={previewItem} label="Download image" className="result-download-button" />}
              {previewItem?.type === "video" && <video key={previewItem.url} src={displayMediaUrl(previewItem.url)} controls loop draggable={false} data-preview-video-node-id={node.id} onError={useNewtNodeVideoFallback} />}
              {previewItem?.type === "audio" && <audio key={previewItem.url} src={previewItem.url} controls preload="metadata" />}
              {previewItem?.type === "model3d" && <Model3DViewer key={previewItem.url} url={previewItem.url} label={previewItem.label || previewSource.label} />}
              {!previewItem && !previewSource?.editorTimeline && <span>Preview will appear here</span>}
            </div>
            {previewItems.length > 1 && (
              <div className="preview-frame-nav" onPointerDown={(event) => event.stopPropagation()}>
                <button type="button" onClick={(event) => selectPreviewItem(previewIndex - 1, event)} title="Previous preview" aria-label="Previous preview">
                  <ChevronLeft size={15} />
                </button>
                <span>{previewIndex + 1} / {previewItems.length}</span>
                <button type="button" onClick={(event) => selectPreviewItem(previewIndex + 1, event)} title="Next preview" aria-label="Next preview">
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
            {previewItems.length > 0 && (
              <div className="preview-result-browser" onPointerDown={(event) => event.stopPropagation()}>
                <div className="preview-thumb-strip">
                  {previewItems.map((item, index) => (
                    <button
                      key={`${previewSource.id}-${item.url}-${index}`}
                      type="button"
                      data-result-source={item.sourceNodeId} data-result-url={item.url}
                      className={index === previewIndex ? "active" : ""}
                      draggable
                      onClick={(event) => selectPreviewItem(index, event)}
                      onDragStart={(event) => startPreviewThumbDrag(event, item, index)}
                      onDragEnd={(event) => finishOutputItemDragData(item, event)}
                      title={`Select or drag ${item.label || `${previewSource.label} ${index + 1}`}`}
                      aria-label={`Select preview ${index + 1}`}
                    >
                      {item.type === "image" && fullResolutionImageUrl(item) && <CanvasThumbnail item={item} alt={item.label || `Preview ${index + 1}`} />}
                      {item.type === "video" && <video src={displayMediaUrl(item.url)} muted playsInline preload="metadata" draggable={false} onError={useNewtNodeVideoFallback} />}
                      {item.type === "audio" && <FileAudio size={22} />}
                      {item.type === "model3d" && (
                        <span className="preview-thumb-model">
                          <Box size={18} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        {activePreviewTab === "layout" && (
          <section className="preview-layout-panel" onPointerDown={(event) => event.stopPropagation()}>
            <div className="preview-layout-toolbar">
              <span>{layoutItems.length ? `${layoutItems.length} frame${layoutItems.length === 1 ? "" : "s"}` : "Layout board"}</span>
              <button
                type="button"
                onClick={() => onPreviewLayoutExport?.(node)}
                disabled={!layoutItems.length || layoutExporting}
                title="Export all layout frames"
              >
                {layoutExporting ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                <span>{layoutExporting ? "Exporting" : "Export"}</span>
              </button>
            </div>
            <div
              className={`preview-layout-board ${layoutItems.length ? "has-items" : ""}`}
              onDragOver={handleLayoutDragOver}
              onDrop={(event) => handleLayoutDrop(event)}
            >
              {layoutItems.length ? (
                <div className="preview-layout-grid" style={{ "--preview-layout-column-count": layoutColumnCount }}>
                  {layoutItems.map((item, index) => (
                    <figure
                      key={item.id}
                      className={`preview-layout-item ${item.width && item.height ? "has-dimensions" : ""}`}
                      style={{ "--preview-layout-item-aspect": previewLayoutAspectValue(item) }}
                      draggable
                      onDragStart={(event) => startLayoutItemDrag(event, item)}
                      onDragEnd={(event) => finishOutputItemDragData(item, event)}
                      onDragOver={handleLayoutDragOver}
                      onDrop={(event) => handleLayoutDrop(event, item.id)}
                      onDoubleClick={(event) => openLayoutItem(item, event)}
                      title={`${item.label || `Layout image ${index + 1}`}\nDrag to reorder, double-click to preview`}
                    >
                      {fullResolutionImageUrl(item) && <PreviewLayoutImage key={item.url}
                        item={item} alt={item.label || `Layout image ${index + 1}`} framePixelWidth={framePixelWidth}
                        onDimensions={rememberLayoutItemImageElement} />}
                      <figcaption>{index + 1}</figcaption>
                      <PreviewImageDownload item={item} label={`Download layout image ${index + 1}`} />
                      <button type="button" onClick={(event) => removeLayoutItem(item.id, event)} title="Remove from layout" aria-label="Remove from layout">
                        <X size={12} />
                      </button>
                    </figure>
                  ))}
                </div>
              ) : (
                <div className="preview-layout-empty">
                  <ImagePlus size={20} />
                  <span>Drop image thumbnails here</span>
                </div>
              )}
            </div>
            {(node.data.previewLayoutExportError || layoutExport?.folderPath) && (
              <small className={`preview-layout-export-status ${node.data.previewLayoutExportError ? "error" : ""}`} title={layoutExport?.folderPath || ""}>
                {node.data.previewLayoutExportError || `Exported ${layoutExport.frameCount || layoutItems.length} frame${(layoutExport.frameCount || layoutItems.length) === 1 ? "" : "s"}`}
              </small>
            )}
          </section>
        )}
        <button className="preview-resize-handle" onPointerDown={(event) => onPreviewResizeStart(event, node)} title="Resize preview" />
      </div>
    );
  }

  if (node.type === "autoAspect") {
    const imagePort = config.input.find((port) => port.id === "imageIn");
    const selectedAspectRatios = normalizedAutoAspectRatios(node.data);
    const results = normalizedAutoAspectResults(node.data);
    const sourceConnected = Boolean(incoming.imageIn?.length);
    const sourceSummary = autoAspectSourceSummary(incoming.imageIn, "Connect image");
    const advancedOpen = Boolean(node.data.advancedOpen);
    const model = normalizeAutoAspectModel(node.data.model);
    const resolution = normalizeImageModelResolutionForModel(node.data.resolution || "2K", model);
    const removeTextGraphics = Boolean(node.data.removeTextGraphics);
    const resultItems = autoAspectResultItems({ autoAspectResults: results });
    const outputPorts = new Map(autoAspectOutputPortsForNode(node).map((port) => [autoAspectTargetKeyFromOutputPort(port.id), port]));

    function activeResultKeysFor(selectedRatios) {
      return new Set(autoAspectTargetsForData({ selectedAspectRatios: selectedRatios }).map(autoAspectTargetKey));
    }

    function toggleAspectRatio(ratio) {
      if (running) return;
      const nextSelected = selectedAspectRatios.includes(ratio)
        ? selectedAspectRatios.filter((item) => item !== ratio)
        : [...selectedAspectRatios, ratio];
      const activeKeys = activeResultKeysFor(nextSelected);
      const nextResults = results.filter((result) => activeKeys.has(result.key));
      const resultItems = autoAspectResultItems({ autoAspectResults: nextResults });
      onUpdate(node.id, {
        selectedAspectRatios: nextSelected,
        autoAspectResults: nextResults,
        resultItems,
        resultUrl: resultItems[0]?.url || "",
        selectedResultIndex: 0
      });
    }

    function updateModel(value) {
      if (running) return;
      onUpdate(node.id, {
        ...resetAutoAspectOutputPatch(),
        model: normalizeAutoAspectModel(value),
        resolution: normalizeImageModelResolutionForModel(node.data.resolution, value)
      });
    }

    function updateResolution(value) {
      if (running) return;
      onUpdate(node.id, {
        ...resetAutoAspectOutputPatch(),
        resolution: normalizeImageModelResolution(value)
      });
    }

    function toggleRemoveTextGraphics() {
      if (running) return;
      onUpdate(node.id, {
        ...resetAutoAspectOutputPatch(),
        removeTextGraphics: !removeTextGraphics
      });
    }

    return (
      <div className="node-body model-node-body auto-aspect-node-body">
        <ResultPane
          label="Aspect outputs will appear here"
          resultUrl={node.data.resultUrl}
          resultItems={node.data.resultItems}
          selectedIndex={node.data.selectedResultIndex}
          type="image"
          status={node.data.status}
          error={node.data.error}
          onSelectResult={(index, item) => onUpdate(node.id, { selectedResultIndex: index, resultUrl: item.url })}
          onPreviewOpen={onPreviewOpen}
        />
        <NodeRow label="Image" inputPort={imagePort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
          <button type="button" className={sourceConnected ? "connected-field" : ""} title={sourceConnected ? sourceSummary : ""}>{sourceSummary}</button>
        </NodeRow>
        <div className="auto-aspect-list" aria-label="Auto Aspect outputs">
          {openAiImageAspectRatios.filter(ratio => !(isNanoBanana3Model(model)) || imageModelAspectRatioOptions(model, generationProvider).includes(ratio) || selectedAspectRatios.includes(ratio)).map((ratio) => {
            const selected = selectedAspectRatios.includes(ratio);
            const targets = autoAspectTargetsForRatio(ratio);
            const targetResults = targets.map((target) => autoAspectResultForTarget(node, target)).filter(Boolean);
            const readyCount = targetResults.filter((result) => result?.url).length;
            const result = targetResults[0] || null;
            const statusText = !selected
              ? "Select"
              : readyCount === targets.length
                ? targets.length > 1 ? `${readyCount} ready` : "Ready"
                : targets.length > 1 ? `${targets.length} outputs` : "Will generate";
            return (
              <div key={ratio} className={`auto-aspect-row ${selected ? "selected" : ""} ${result?.url ? "ready" : ""}`}>
                <button type="button" disabled={running} onClick={() => toggleAspectRatio(ratio)} title={selected ? `Remove ${ratio}` : `Add ${ratio}`}>
                  <span className="auto-aspect-check" />
                  <span>{ratio}</span>
                  <small>{statusText}</small>
                </button>
                {selected && (
                  <div className="auto-aspect-output-stack" aria-label={`${ratio} outputs`}>
                    {targets.map((target) => {
                      const targetKey = autoAspectTargetKey(target);
                      const port = outputPorts.get(targetKey) || {
                        id: autoAspectOutputPortId(target),
                        label: ratio,
                        color: portColors.image,
                        disabled: true
                      };
                      return (
                        <OutputPortRow
                          key={targetKey}
                          node={node}
                          port={port}
                          label=""
                          onConnectStart={onConnectStart}
                          onDisconnectInput={onDisconnectInput}
                          connectedPortKeys={connectedPortKeys}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className={`auto-aspect-advanced ${advancedOpen ? "open" : ""}`}>
          <button
            type="button"
            className="auto-aspect-advanced-toggle"
            disabled={running}
            onClick={() => onUpdate(node.id, { advancedOpen: !advancedOpen })}
            aria-expanded={advancedOpen}
          >
            <ChevronDown size={14} />
            <span>Advanced</span>
          </button>
          {advancedOpen && (
            <div className="auto-aspect-advanced-content">
              <NodeRow label="Model">
                <select value={model} disabled={running} onChange={(event) => updateModel(event.target.value)}>
                  {autoAspectModelOptions.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </NodeRow>
              <NodeRow label="Resolution">
                <select value={resolution} disabled={running} onChange={(event) => updateResolution(event.target.value)}>
                  {imageModelResolutionOptions(model, generationProvider).map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </NodeRow>
              <button
                type="button"
                className={`auto-aspect-clean-toggle ${removeTextGraphics ? "active" : ""}`}
                disabled={running}
                onClick={toggleRemoveTextGraphics}
                aria-pressed={removeTextGraphics}
              >
                <span className="auto-aspect-check" />
                <span>Remove Graphic Overlays for Compositing</span>
              </button>
            </div>
          )}
        </div>
        <button className="run-node-button" onClick={() => onRun(node)} disabled={running || !sourceConnected || !selectedAspectRatios.length}>
          {running ? "Generating aspects..." : "Generate Aspects"}
        </button>
      </div>
    );
  }

  if (isCoverageNode(node)) {
    const inputPort = config.input.find((port) => port.id === "imageIn");
    const coverageOutputPort = outputPortDefinitionsForNode(node).find((port) => port.id === outputPort?.id) || outputPort;
    const sourceConnected = Boolean(incoming.imageIn?.length);
    const sourceSummary = autoAspectSourceSummary(incoming.imageIn, "Connect image");
    const availableModels = coverageModelOptions.filter((model) => imageModelOptions.includes(model));
    const modelChoices = availableModels.length ? availableModels : [node.data.model || creativeImageDefaultModel];
    const model = modelChoices.includes(node.data.model) ? node.data.model : modelChoices[0];
    const method = normalizeCoverageMethod(node.data.coverageMethod);
    const resetResults = () => resetCoverageOutputPatch();

    return (
      <div className="node-body model-node-body coverage-node-body">
        {node.type === "utility" && <UtilityImageToolSwitcher node={node} onUpdate={onUpdate} disabled={running} />}
        <ResultPane
          label="9 coverage angles will appear here"
          resultUrl={node.data.resultUrl}
          resultItems={node.data.resultItems}
          selectedIndex={node.data.selectedResultIndex}
          type="image"
          status={node.data.status}
          error={node.data.error}
          onSelectResult={(index, item) => onUpdate(node.id, { selectedResultIndex: index, resultUrl: item.url })}
          onPreviewOpen={onPreviewOpen}
        />
        <div className="coverage-controls">
          <NodeRow label="Image" inputPort={inputPort} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
            <button className={sourceConnected ? "connected-field" : ""}>{sourceSummary}</button>
          </NodeRow>
          <NodeRow label="Model">
            <select
              value={model}
              className={isOpenAiImage26Model(model) ? "image-model-long-name" : undefined}
              title={model}
              disabled={running}
              onChange={(event) => {
                const nextModel = event.target.value;
                onUpdate(node.id, {
                  model: nextModel,
                  resolution: normalizeImageModelResolutionForModel("2K", nextModel),
                  quality: "high",
                  ...(isOpenAiImage26Model(nextModel) && generationProvider === "krea" ? openAiImage26KreaSelection({ model: nextModel }) : {})
                });
              }}
            >
              {modelChoices.map((option) => (
                <option key={option} value={option}>{coverageModelLabel(option)}</option>
              ))}
            </select>
          </NodeRow>
          <NodeRow label="Method">
            <select
              value={method}
              disabled={running}
              onChange={(event) => onUpdate(node.id, { ...resetResults(), coverageMethod: normalizeCoverageMethod(event.target.value) })}
            >
              {coverageMethods.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </NodeRow>
        </div>
        <OutputPortRow node={node} port={coverageOutputPort} label="Coverage output" onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
        <button className="run-node-button" onClick={() => onRun(node)} disabled={running || !sourceConnected}>
          {running ? "Generating 9 angles..." : showApiCosts && isOpenAiImage26Model(model) ? "Generate Coverage (Variable cost)" : "Generate Coverage"}
        </button>
      </div>
    );
  }

  if (node.type === "utility" && !isModel3DNode(node)) {
    const mode = utilityMode(node);
    const isVideoMode = mode === "video";
    const settingsOpen = Boolean(node.data.settingsOpen);
    const imagePort = config.input.find((port) => port.id === "imageIn");
    const promptPort = config.input.find((port) => port.id === "promptIn");
    const referenceImagePort = config.input.find((port) => port.id === "referenceImageIn");
    const referenceVideoPort = config.input.find((port) => port.id === "referenceVideoIn");
    const maskVideoPort = config.input.find((port) => port.id === "maskVideoIn");
    const utilityImageModel = normalizedUtilityImageModelName(node.data.utilityImageModel);
    const utilityVideoModel = normalizedUtilityVideoModelName(node.data.utilityVideoModel);
    const isVideoOutpaint = utilityVideoModel === videoOutpaintModelName;
    const outpaintCanvasUrl = connectedAssetUrls(incoming.canvasVideoIn).at(-1) || "";
    const isAutoAspect = isUtilityAutoAspectModel(utilityImageModel);
    const selectedAspectRatios = normalizedAutoAspectRatios(node.data);
    const autoAspectResults = normalizedAutoAspectResults(node.data);
    const autoAspectModel = normalizeAutoAspectModel(node.data.autoAspectModel);
    const autoAspectResolution = normalizeImageModelResolutionForModel(node.data.autoAspectResolution || "2K", autoAspectModel);
    const autoAspectOutputPorts = new Map(autoAspectOutputPortsForNode(node).map((port) => [autoAspectTargetKeyFromOutputPort(port.id), port]));
    const isColorIdMatte = isUtilityColorIdMatteModel(utilityImageModel);
    const isQwenCameraEdit = isUtilityQwenCameraEditModel(utilityImageModel);
    const isDepthAnything = isDepthAnythingModel(utilityImageModel);
    const isPatina = isPatinaModel(utilityImageModel);
    const isStillFrame = isUtilityStillFrameModel(utilityImageModel);
    const isSam3Image = isUtilitySam3ImageModel(utilityImageModel);
    const isBirefnetImage = isUtilityBirefnetImageModel(utilityImageModel);
    const isSam3Video = isUtilitySam3VideoModel(utilityVideoModel);
    const isVoidVideo = isUtilityVoidVideoModel(utilityVideoModel);
    const isBirefnetVideo = isUtilityBirefnetVideoModel(utilityVideoModel);
    const isRifeVideo = isUtilityRifeVideoModel(utilityVideoModel);
    const isExtractFrameVideo = isUtilityExtractFrameVideoModel(utilityVideoModel);
    const isColorIdMatteVideo = isUtilityColorIdMatteModel(utilityVideoModel);
    const isCompositeVideo = isUtilityCompositeVideoModel(utilityVideoModel);
    const isWanVaceMaskToVideo = isUtilityWanVaceMaskToVideoModel(utilityVideoModel);
    const isWanVaceInpaintingVideo = isUtilityWanVaceInpaintingModel(utilityVideoModel);
    const isWanVaceVideo = isWanVaceMaskToVideo || isWanVaceInpaintingVideo;
    const isBytedanceUpscaler = isUtilityBytedanceUpscalerModel(utilityVideoModel);
    const isTopazUpscaler = isUtilityTopazUpscalerModel(utilityVideoModel);
    const isVideoUpscaler = isUtilityVideoUpscalerModel(utilityVideoModel);
    const utilityOutputMediaType = utilityOutputType(node);
    const stillFrameVideoUrl = isStillFrame ? connectedAssetUrls(incoming.referenceVideoIn).at(-1) || "" : "";
    const qwenImageInputUrl = isQwenCameraEdit ? connectedAssetUrls(incoming.imageIn).at(-1) || "" : "";
    const qwenHorizontalAngle = finiteNumber(node.data.horizontalAngle, qwenCameraDefaults.horizontalAngle);
    const qwenVerticalAngle = finiteNumber(node.data.verticalAngle, qwenCameraDefaults.verticalAngle);
    const qwenZoom = finiteNumber(node.data.zoom, qwenCameraDefaults.zoom);
    const utilityOutputPort = {
      ...config.output[0],
      label: utilityOutputMediaType === "video" ? "Video output" : utilityOutputMediaType === "model3d" ? "3D output" : "Image output",
      color: utilityOutputMediaType === "video" ? portColors.video : utilityOutputMediaType === "model3d" ? portColors.model3d : portColors.image
    };
    const promptValue = resolvedPromptText(incoming.promptIn) || node.data.prompt || "";
    const promptConnected = Boolean(resolvedPromptText(incoming.promptIn));
    const collapsedPorts = isVideoMode
      ? utilityInputPortIds("video", utilityImageModel, utilityVideoModel)
          .map((portId) => config.input.find((port) => port.id === portId))
          .filter(Boolean)
      : utilityInputPortIds("image", utilityImageModel, utilityVideoModel)
          .map((portId) => config.input.find((port) => port.id === portId))
          .filter(Boolean);
    const resultType = node.data.resultType || utilityOutputMediaType;
    const hasRequiredReferenceVideo = isWanVaceMaskToVideo ? true : Boolean(incoming.referenceVideoIn?.length) || (isVideoOutpaint && Boolean(outpaintCanvasUrl));
    const canRun = isVideoMode
      ? hasRequiredReferenceVideo &&
        ((isVideoOutpaint && node.data.videoOutpaintPrepared?.plan.needsOutpaint === false) || isBirefnetVideo ||
          isRifeVideo ||
          isExtractFrameVideo ||
          isColorIdMatteVideo ||
          isCompositeVideo ||
          isWanVaceMaskToVideo ||
          isVideoUpscaler ||
          Boolean(promptValue.trim())) &&
        (!isColorIdMatteVideo || colorIdMatteRunColors(node.data).length > 0) &&
        (!isCompositeVideo || Boolean(incoming.maskVideoIn?.length) && (incoming.referenceVideoIn?.length || 0) >= 2) &&
        (!isWanVaceInpaintingVideo || Boolean(incoming.maskVideoIn?.length) && Boolean(promptValue.trim())) &&
        (!isWanVaceMaskToVideo || Boolean(incoming.maskVideoIn?.length) && Boolean(incoming.referenceImageIn?.length) && Boolean(promptValue.trim()))
      : isStillFrame
        ? Boolean(incoming.referenceVideoIn?.length)
        : Boolean(incoming.imageIn?.length) &&
          (!isAutoAspect || selectedAspectRatios.length > 0) &&
          (!isSam3Image || Boolean(promptValue.trim())) &&
          (!isColorIdMatte || colorIdMatteRunColors(node.data).length > 0);
    const utilityRunLabel = isVideoMode
      ? isVideoOutpaint
        ? "Run Outpaint"
        : isSam3Video
        ? "Run SAM 3 Video"
        : isVoidVideo
          ? "Run VOID"
          : isBirefnetVideo
            ? "Run BiRefNet Video"
            : isRifeVideo
              ? "Run RIFE"
              : isExtractFrameVideo
                ? "Extract Frame"
                : isColorIdMatteVideo
                  ? "Run Color Matte"
                  : isCompositeVideo
                    ? "Composite Video"
                    : isWanVaceMaskToVideo
                      ? "Run Mask-to-Video"
                      : isWanVaceInpaintingVideo
                        ? "Run Wan VACE"
                      : isBytedanceUpscaler
                        ? "Run Bytedance Upscale"
                        : isTopazUpscaler
                          ? "Run Topaz Upscale"
                          : "Run Wan Fun Control"
      : isAutoAspect
        ? "Generate Aspects"
        : isColorIdMatte
        ? "Run Color Matte"
        : isQwenCameraEdit
          ? "Run Camera Edit"
        : isSam3Image
        ? "Run SAM 3 Image"
        : isBirefnetImage
          ? "Run BiRefNet Image"
          : isStillFrame
            ? "Grab Still"
            : isPatina
              ? "Run Patina"
              : isDepthAnything
                ? "Run Depth Map"
                : "Run DWPose";
    const utilityDescription = utilityModelDescription(isVideoMode ? utilityVideoModel : utilityImageModel);
    const referenceVideoLabel = isCompositeVideo
      ? "Base + Layer"
      : isWanVaceMaskToVideo
        ? "Source Video"
        : isSam3Video || isBirefnetVideo || isRifeVideo || isExtractFrameVideo || isColorIdMatteVideo || isWanVaceInpaintingVideo || isVideoUpscaler
          ? "Video"
          : isVoidVideo || isVideoOutpaint
            ? "Source Video"
            : "Control Video";
    const referenceVideoPlaceholder = isCompositeVideo ? "Add 2 videos" : isWanVaceMaskToVideo ? "Optional video" : "Add video";

    function setMode(nextMode) {
      if (mode === nextMode) return;
      const nextResultType = nextMode === "video" ? utilityVideoOutputType(utilityVideoModel) : isUtilityModel3DModel(utilityImageModel) ? "model3d" : "image";
      onUpdate(node.id, {
        utilityMode: nextMode,
        resultUrl: "",
        resultItems: [],
        autoAspectResults: [],
        selectedResultIndex: 0,
        resultText: "",
        resultType: nextResultType,
        status: "ready",
        error: ""
      });
    }

    function togglePatinaMap(mapId) {
      const currentMaps = patinaMapsForData(node.data);
      if (currentMaps.length === 1 && currentMaps.includes(mapId)) return;
      const nextMaps = currentMaps.includes(mapId) ? currentMaps.filter((item) => item !== mapId) : [...currentMaps, mapId];
      onUpdate(node.id, { patinaMaps: nextMaps });
    }

    function toggleUtilityAspectRatio(ratio) {
      if (running) return;
      const nextSelected = selectedAspectRatios.includes(ratio)
        ? selectedAspectRatios.filter((item) => item !== ratio)
        : [...selectedAspectRatios, ratio];
      const activeKeys = new Set(autoAspectTargetsForData({ selectedAspectRatios: nextSelected }).map(autoAspectTargetKey));
      const nextResults = autoAspectResults.filter((result) => activeKeys.has(result.key));
      const nextItems = autoAspectResultItems({ autoAspectResults: nextResults });
      onUpdate(node.id, {
        selectedAspectRatios: nextSelected,
        autoAspectResults: nextResults,
        resultItems: nextItems,
        resultUrl: nextItems[0]?.url || "",
        selectedResultIndex: 0
      });
    }

    function updateUtilityAutoAspectModel(value) {
      if (running) return;
      onUpdate(node.id, {
        ...resetAutoAspectOutputPatch(),
        autoAspectModel: normalizeAutoAspectModel(value),
        autoAspectResolution: normalizeImageModelResolutionForModel(node.data.autoAspectResolution, value)
      });
    }

    function updateUtilityAutoAspectResolution(value) {
      if (running) return;
      onUpdate(node.id, {
        ...resetAutoAspectOutputPatch(),
        autoAspectResolution: normalizeImageModelResolution(value)
      });
    }

    return (
      <div className="node-body model-node-body utility-node-body">
        <div className="utility-mode-tabs" role="tablist" aria-label="Utility mode">
          <button className={mode === "image" ? "active" : ""} type="button" role="tab" aria-selected={mode === "image"} onClick={() => setMode("image")}>
            Image
          </button>
          <button className={mode === "video" ? "active" : ""} type="button" role="tab" aria-selected={mode === "video"} onClick={() => setMode("video")}>
            Video
          </button>
        </div>
        <ResultPane
          label="Results will appear here"
          resultUrl={node.data.resultUrl}
          resultItems={node.data.resultItems}
          selectedIndex={node.data.selectedResultIndex}
          type={resultType}
          status={node.data.status}
          error={node.data.error}
          onSelectResult={(index, item) => onUpdate(node.id, { selectedResultIndex: index, resultUrl: item.url })}
          onPreviewOpen={onPreviewOpen}
        />
        {!isAutoAspect && (
          <OutputPortRow node={node} port={utilityOutputPort} label={utilityOutputPort.label} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
        )}
        {!settingsOpen && (
          <div className="model-input-port-stack utility-input-port-stack" aria-label="Utility inputs">
            {collapsedPorts.filter(Boolean).map((port) => (
              <PortHandle
                key={port.id}
                node={node}
                port={port}
                side="input"
                onConnectStart={onConnectStart}
                onDisconnectInput={onDisconnectInput}
                connectedPortKeys={connectedPortKeys}
              />
            ))}
          </div>
        )}
        <button className="run-node-button" onClick={() => onRun(node)} disabled={running || node.data.outpaintBusy || !canRun}>
          {running ? (isVideoMode ? "Running Video..." : isAutoAspect ? "Generating aspects..." : isStillFrame ? "Grabbing Still..." : isQwenCameraEdit ? "Running Camera..." : "Running Image...") : utilityRunLabel}
        </button>
        <details className="model-settings-drawer" open={settingsOpen} onToggle={(event) => onUpdate(node.id, { settingsOpen: event.currentTarget.open })}>
          <summary>{isVideoMode ? "Video" : "Image"}</summary>
          {isVideoMode ? (
            <>
              <NodeRow label="Model">
                <select value={utilityVideoModel} disabled={running || node.data.outpaintBusy} onChange={(event) => onUpdate(node.id, utilityVideoModelSelectionPatch(node.data, event.target.value))}>
                  <option>{utilityVideoModelNames.wanFunControl}</option>
                  <option>{utilityVideoModelNames.videoOutpaint}</option>
                  {Boolean(node.data.coveragePasses?.length || node.data.coverageShots?.length || node.data.coverageJob || node.data.masterImage) && <option>{utilityVideoModelNames.reframe}</option>}
                  <option>{utilityVideoModelNames.extractFrame}</option>
                  <option>{utilityVideoModelNames.colorIdMatte}</option>
                  <option>{utilityVideoModelNames.compositeVideo}</option>
                  <option>{utilityVideoModelNames.voidVideoInpainting}</option>
                  <option>{utilityVideoModelNames.birefnetVideo}</option>
                  <option>{utilityVideoModelNames.rifeVideo}</option>
                  <option>{utilityVideoModelNames.bytedanceUpscaler}</option>
                  <option>{utilityVideoModelNames.topazUpscaler}</option>
                  <option>{utilityVideoModelNames.sam3Video}</option>
                </select>
              </NodeRow>
              {isVideoOutpaint && <VideoOutpaintModelControl node={node} running={running || Boolean(node.data.outpaintBusy)} onUpdate={onUpdate} />}
              {!isBirefnetVideo && !isRifeVideo && !isExtractFrameVideo && !isColorIdMatteVideo && !isCompositeVideo && !isVideoUpscaler && (
                <NodeRow label="Prompt" inputPort={settingsOpen ? promptPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                  <textarea className={promptConnected ? "connected-field" : ""} value={promptValue} readOnly={promptConnected} onChange={(event) => onUpdate(node.id, { prompt: event.target.value })} />
                </NodeRow>
              )}
              {!isVideoOutpaint && !isSam3Video && !isBirefnetVideo && !isRifeVideo && !isExtractFrameVideo && !isColorIdMatteVideo && !isCompositeVideo && !isWanVaceVideo && !isVideoUpscaler && (
                <NodeRow label="Generations">
                  <select value={node.data.batchCount || "1"} onChange={(event) => onUpdate(node.id, { batchCount: event.target.value })}>
                    {batchOptions.map((option) => (
                      <option key={option} value={option}>
                        {formatNodeBatchCount(option)}
                      </option>
                    ))}
                  </select>
                </NodeRow>
              )}
              <NodeRow label={referenceVideoLabel} inputPort={settingsOpen ? referenceVideoPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button className={incoming.referenceVideoIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.referenceVideoIn, referenceVideoPlaceholder)}</button>
              </NodeRow>
              {isVideoOutpaint ? (
                <VideoOutpaintControls node={node} sourceVideoUrl={connectedAssetUrls(incoming.referenceVideoIn).at(-1) || ""}
                  canvasVideoUrl={outpaintCanvasUrl} canvasPort={config.input.find(port => port.id === "canvasVideoIn")}
                  referenceImageUrls={connectedAssetUrls(incoming.referenceImageIn)} referenceImagePort={referenceImagePort}
                  promptConnected={promptConnected} running={running} onUpdate={onUpdate} settingsOpen={settingsOpen} incoming={incoming}
                  portProps={{ onConnectStart, onDisconnectInput, connectedPortKeys }}
                  onPrepare={(target, values) => nodeApi.prepareVideoOutpaint({ ...workflowContext, nodeId: target.id, nodeTitle: target.data.title, ...values })}
                  onAnalyze={(target, values) => nodeApi.analyzeVideoOutpaint({ ...workflowContext, nodeId: target.id, nodeTitle: target.data.title, ...values })} />
              ) : isSam3Video ? (
                <NodeRow label="Threshold">
                  <input type="number" min="0" max="1" step="0.05" value={node.data.sam3VideoDetectionThreshold ?? 0.5} onChange={(event) => onUpdate(node.id, { sam3VideoDetectionThreshold: event.target.value })} />
                </NodeRow>
              ) : isExtractFrameVideo ? (
                <ExtractFrameControls videoUrl={connectedAssetUrls(incoming.referenceVideoIn).at(-1)} node={node} onUpdate={onUpdate} />
              ) : isColorIdMatteVideo ? (
                <React.Suspense fallback={<small className="upload-status color-id-status">Loading picker...</small>}>
                  <ColorIdMatteVideoPicker
                    videoUrl={connectedAssetUrls(incoming.referenceVideoIn).at(-1)}
                    node={node}
                    onUpdate={onUpdate}
                    rowComponent={NodeRow}
                    formatFrameTimeDisplay={formatFrameTimeDisplay}
                    normalizeChoice={normalizeChoice}
                    outputOptions={colorIdMatteVideoOutputOptions}
                  />
                </React.Suspense>
              ) : isCompositeVideo ? (
                <CompositeVideoControls incoming={incoming} maskVideoPort={maskVideoPort} settingsOpen={settingsOpen} node={node} onUpdate={onUpdate} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
              ) : isWanVaceVideo ? (
                <WanVaceInpaintingControls
                  incoming={incoming}
                  referenceImagePort={referenceImagePort}
                  maskVideoPort={maskVideoPort}
                  settingsOpen={settingsOpen}
                  node={node}
                  onUpdate={onUpdate}
                  onConnectStart={onConnectStart}
                  onDisconnectInput={onDisconnectInput}
                  connectedPortKeys={connectedPortKeys}
                />
              ) : isVoidVideo ? (
                <>
                  <NodeRow label="Mask Video" inputPort={settingsOpen ? maskVideoPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                    <button className={incoming.maskVideoIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.maskVideoIn, "Optional mask")}</button>
                  </NodeRow>
                  <NodeRow label="Mask Prompt">
                    <textarea value={node.data.voidMaskPrompt || ""} onChange={(event) => onUpdate(node.id, { voidMaskPrompt: event.target.value })} placeholder="Object to remove" />
                  </NodeRow>
                  <NodeRow label="Pass 2">
                    <button className={`node-toggle ${node.data.voidPass2Refinement ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { voidPass2Refinement: !node.data.voidPass2Refinement })}>
                      <span />
                    </button>
                  </NodeRow>
                  <NodeRow label="Negative">
                    <textarea value={node.data.voidNegativePrompt || ""} onChange={(event) => onUpdate(node.id, { voidNegativePrompt: event.target.value })} placeholder="Optional negative prompt" />
                  </NodeRow>
                  <NodeRow label="Steps">
                    <input type="number" min="1" max="80" value={node.data.voidNumInferenceSteps || 30} onChange={(event) => onUpdate(node.id, { voidNumInferenceSteps: event.target.value })} />
                  </NodeRow>
                  <NodeRow label="Guidance">
                    <input type="number" min="0" max="20" step="0.1" value={node.data.voidGuidanceScale || 1} onChange={(event) => onUpdate(node.id, { voidGuidanceScale: event.target.value })} />
                  </NodeRow>
                  <NodeRow label="Strength">
                    <input type="number" min="0" max="1" step="0.05" value={node.data.voidStrength || 1} onChange={(event) => onUpdate(node.id, { voidStrength: event.target.value })} />
                  </NodeRow>
                  <NodeRow label="Frames">
                    <select value={String(normalizeVoidVideoFrameCount(node.data.voidNumFrames))} onChange={(event) => onUpdate(node.id, { voidNumFrames: event.target.value })}>
                      {voidVideoFrameOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Safety">
                    <button className={`node-toggle ${node.data.voidEnableSafetyChecker !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { voidEnableSafetyChecker: node.data.voidEnableSafetyChecker === false })}>
                      <span />
                    </button>
                  </NodeRow>
                  <NodeRow label="Seed">
                    <input value={node.data.voidSeed || ""} onChange={(event) => onUpdate(node.id, { voidSeed: event.target.value })} placeholder="Random" />
                  </NodeRow>
                </>
              ) : isRifeVideo ? (
                <>
                  <NodeRow label="In-betweens">
                    <input type="number" min="1" max="8" value={node.data.rifeNumFrames || 1} onChange={(event) => onUpdate(node.id, { rifeNumFrames: event.target.value })} />
                  </NodeRow>
                  <NodeRow label="Scene Detect">
                    <button className={`node-toggle ${node.data.rifeUseSceneDetection !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { rifeUseSceneDetection: node.data.rifeUseSceneDetection === false })}>
                      <span />
                    </button>
                  </NodeRow>
                  <NodeRow label="Auto FPS">
                    <button className={`node-toggle ${node.data.rifeUseCalculatedFps !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { rifeUseCalculatedFps: node.data.rifeUseCalculatedFps === false })}>
                      <span />
                    </button>
                  </NodeRow>
                  {node.data.rifeUseCalculatedFps === false && (
                    <NodeRow label="FPS">
                      <input type="number" min="1" max="120" value={node.data.rifeFps || 24} onChange={(event) => onUpdate(node.id, { rifeFps: event.target.value })} />
                    </NodeRow>
                  )}
                  <NodeRow label="Loop">
                    <button className={`node-toggle ${node.data.rifeLoop ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { rifeLoop: !node.data.rifeLoop })}>
                      <span />
                    </button>
                  </NodeRow>
                </>
              ) : isBytedanceUpscaler ? (
                <>
                  <NodeRow label="Resolution">
                    <select value={node.data.bytedanceUpscalerTargetResolution || "1080p"} onChange={(event) => onUpdate(node.id, { bytedanceUpscalerTargetResolution: event.target.value })}>
                      {bytedanceUpscalerResolutionOptions.map((option) => (
                        <option key={option} value={option}>
                          {option === "2k" ? "2K" : option === "4k" ? "4K" : "1080p"}
                        </option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="FPS">
                    <select value={node.data.bytedanceUpscalerTargetFps || "30fps"} onChange={(event) => onUpdate(node.id, { bytedanceUpscalerTargetFps: event.target.value })}>
                      {bytedanceUpscalerFpsOptions.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Preset">
                    <select value={node.data.bytedanceUpscalerPreset || "general"} onChange={(event) => onUpdate(node.id, { bytedanceUpscalerPreset: event.target.value })}>
                      {bytedanceUpscalerPresetOptions.map((option) => (
                        <option key={option} value={option}>
                          {option.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Tier">
                    <select value={node.data.bytedanceUpscalerTier || "standard"} onChange={(event) => onUpdate(node.id, { bytedanceUpscalerTier: event.target.value })}>
                      {bytedanceUpscalerTierOptions.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Fidelity">
                    <select value={node.data.bytedanceUpscalerFidelity || "high"} onChange={(event) => onUpdate(node.id, { bytedanceUpscalerFidelity: event.target.value })}>
                      {bytedanceUpscalerFidelityOptions.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Scale Ratio">
                    <input type="number" min="1.1" max="10" step="0.1" value={node.data.bytedanceUpscalerScaleRatio || ""} onChange={(event) => onUpdate(node.id, { bytedanceUpscalerScaleRatio: event.target.value })} placeholder="Auto" />
                  </NodeRow>
                </>
              ) : isTopazUpscaler ? (
                <>
                  <NodeRow label="Topaz Model">
                    <select value={node.data.topazUpscalerModel || "Proteus"} onChange={(event) => onUpdate(node.id, { topazUpscalerModel: event.target.value })}>
                      {topazUpscalerModelOptions.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Upscale">
                    <input type="number" min="1" max="8" step="0.25" value={node.data.topazUpscalerFactor || 2} onChange={(event) => onUpdate(node.id, { topazUpscalerFactor: event.target.value })} />
                  </NodeRow>
                  <NodeRow label="Target FPS">
                    <select value={node.data.topazUpscalerTargetFps || "source"} onChange={(event) => onUpdate(node.id, { topazUpscalerTargetFps: event.target.value })}>
                      {topazUpscalerFpsOptions.map((option) => (
                        <option key={option} value={option}>
                          {option === "source" ? "Source" : option}
                        </option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Billing Tier">
                    <select value={node.data.topazUpscalerBillingTier || "auto"} onChange={(event) => onUpdate(node.id, { topazUpscalerBillingTier: event.target.value })}>
                      {topazUpscalerBillingTierOptions.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="H264">
                    <button className={`node-toggle ${node.data.topazUpscalerH264Output ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { topazUpscalerH264Output: !node.data.topazUpscalerH264Output })}>
                      <span />
                    </button>
                  </NodeRow>
                  <NodeRow label="Compression">
                    <input type="number" min="0" max="1" step="0.05" value={node.data.topazUpscalerCompression ?? ""} onChange={(event) => onUpdate(node.id, { topazUpscalerCompression: event.target.value })} placeholder="Auto" />
                  </NodeRow>
                  <NodeRow label="Noise">
                    <input type="number" min="0" max="1" step="0.05" value={node.data.topazUpscalerNoise ?? ""} onChange={(event) => onUpdate(node.id, { topazUpscalerNoise: event.target.value })} placeholder="Auto" />
                  </NodeRow>
                  <NodeRow label="Halo">
                    <input type="number" min="0" max="1" step="0.05" value={node.data.topazUpscalerHalo ?? ""} onChange={(event) => onUpdate(node.id, { topazUpscalerHalo: event.target.value })} placeholder="Auto" />
                  </NodeRow>
                  <NodeRow label="Grain">
                    <input type="number" min="0" max="0.1" step="0.01" value={node.data.topazUpscalerGrain ?? ""} onChange={(event) => onUpdate(node.id, { topazUpscalerGrain: event.target.value })} placeholder="Auto" />
                  </NodeRow>
                  <NodeRow label="Detail">
                    <input type="number" min="0" max="1" step="0.05" value={node.data.topazUpscalerRecoverDetail ?? ""} onChange={(event) => onUpdate(node.id, { topazUpscalerRecoverDetail: event.target.value })} placeholder="Auto" />
                  </NodeRow>
                </>
              ) : isBirefnetVideo ? (
                <>
                  <NodeRow label="BiRefNet">
                    <select value={node.data.birefnetModel || "General Use (Light)"} onChange={(event) => onUpdate(node.id, { birefnetModel: event.target.value })}>
                      {birefnetModelOptions.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Resolution">
                    <select value={node.data.birefnetOperatingResolution || "1024x1024"} onChange={(event) => onUpdate(node.id, { birefnetOperatingResolution: event.target.value })}>
                      {birefnetResolutionOptions.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Output Mask">
                    <button className={`node-toggle ${node.data.birefnetOutputMask ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { birefnetOutputMask: !node.data.birefnetOutputMask })}>
                      <span />
                    </button>
                  </NodeRow>
                  <NodeRow label="Refine">
                    <button className={`node-toggle ${node.data.birefnetRefineForeground !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { birefnetRefineForeground: node.data.birefnetRefineForeground === false })}>
                      <span />
                    </button>
                  </NodeRow>
                  <NodeRow label="Output Type">
                    <select value={node.data.birefnetVideoOutputType || "X264 (.mp4)"} onChange={(event) => onUpdate(node.id, { birefnetVideoOutputType: event.target.value })}>
                      <option>X264 (.mp4)</option>
                      <option>VP9 (.webm)</option>
                      <option>PRORES4444 (.mov)</option>
                      <option>GIF (.gif)</option>
                    </select>
                  </NodeRow>
                  <NodeRow label="Quality">
                    <select value={node.data.birefnetVideoQuality || "high"} onChange={(event) => onUpdate(node.id, { birefnetVideoQuality: event.target.value })}>
                      <option>low</option>
                      <option>medium</option>
                      <option>high</option>
                      <option>maximum</option>
                    </select>
                  </NodeRow>
                  <NodeRow label="Write Mode">
                    <select value={node.data.birefnetVideoWriteMode || "balanced"} onChange={(event) => onUpdate(node.id, { birefnetVideoWriteMode: event.target.value })}>
                      <option>fast</option>
                      <option>balanced</option>
                      <option>small</option>
                    </select>
                  </NodeRow>
                </>
              ) : (
                <>
                  <NodeRow label="Reference Image" inputPort={settingsOpen ? referenceImagePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                    <button className={incoming.referenceImageIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.referenceImageIn, "Optional image")}</button>
                  </NodeRow>
                  <NodeRow label="Preprocess">
                    <button className={`node-toggle ${node.data.preprocessVideo !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { preprocessVideo: node.data.preprocessVideo === false })}>
                      <span />
                    </button>
                  </NodeRow>
                  <NodeRow label="Type">
                    <select value={node.data.preprocessType || "depth"} onChange={(event) => onUpdate(node.id, { preprocessType: event.target.value })}>
                      <option value="depth">Depth</option>
                      <option value="pose">Pose</option>
                    </select>
                  </NodeRow>
                  <NodeRow label="Match Frames">
                    <button className={`node-toggle ${node.data.matchInputNumFrames !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { matchInputNumFrames: node.data.matchInputNumFrames === false })}>
                      <span />
                    </button>
                  </NodeRow>
                  {node.data.matchInputNumFrames === false && (
                    <NodeRow label="Frames">
                      <input type="number" min="1" max="241" value={node.data.numFrames || 81} onChange={(event) => onUpdate(node.id, { numFrames: event.target.value })} />
                    </NodeRow>
                  )}
                  <NodeRow label="Match FPS">
                    <button className={`node-toggle ${node.data.matchInputFps !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { matchInputFps: node.data.matchInputFps === false })}>
                      <span />
                    </button>
                  </NodeRow>
                  {node.data.matchInputFps === false && (
                    <NodeRow label="FPS">
                      <input type="number" min="1" max="60" value={node.data.fps || 16} onChange={(event) => onUpdate(node.id, { fps: event.target.value })} />
                    </NodeRow>
                  )}
                  <NodeRow label="Steps">
                    <input type="number" min="1" max="60" value={node.data.numInferenceSteps || 27} onChange={(event) => onUpdate(node.id, { numInferenceSteps: event.target.value })} />
                  </NodeRow>
                  <NodeRow label="Guidance">
                    <input type="number" min="0" max="20" step="0.1" value={node.data.guidanceScale || 6} onChange={(event) => onUpdate(node.id, { guidanceScale: event.target.value })} />
                  </NodeRow>
                  <NodeRow label="Shift">
                    <input type="number" min="0" max="20" step="0.1" value={node.data.shift || 5} onChange={(event) => onUpdate(node.id, { shift: event.target.value })} />
                  </NodeRow>
                  <NodeRow label="Seed">
                    <input value={node.data.seed || ""} onChange={(event) => onUpdate(node.id, { seed: event.target.value })} placeholder="Random" />
                  </NodeRow>
                </>
              )}
            </>
          ) : (
            <>
              <NodeRow label="Model">
                <select value={utilityImageModel} onChange={(event) => onUpdate(node.id, utilityImageModelSelectionPatch(node.data, event.target.value))}>
                  <option>{utilityImageModelNames.layers}</option>
                  <option>{utilityImageModelNames.coverage}</option>
          <option>{utilityImageModelNames.autoAspect}</option>
                  <option>{utilityImageModelNames.frameIt}</option>
                  <option>{utilityImageModelNames.model3d}</option>
                  <option>{utilityImageModelNames.colorIdMatte}</option>
                  <option>{utilityImageModelNames.qwenCameraEdit}</option>
                  <option>{utilityImageModelNames.stillFrame}</option>
                  <option>{utilityImageModelNames.dwpose}</option>
                  <option>{utilityImageModelNames.depthAnything}</option>
                  <option>{utilityImageModelNames.patina}</option>
                  <option>{utilityImageModelNames.birefnetImage}</option>
                  <option>{utilityImageModelNames.sam3Image}</option>
                </select>
              </NodeRow>
              {isSam3Image && (
                <NodeRow label="Prompt" inputPort={settingsOpen ? promptPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                  <textarea className={promptConnected ? "connected-field" : ""} value={promptValue} readOnly={promptConnected} onChange={(event) => onUpdate(node.id, { prompt: event.target.value })} />
                </NodeRow>
              )}
              {isAutoAspect ? (
                <>
                  <NodeRow label="Image" inputPort={settingsOpen ? imagePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                    <button className={incoming.imageIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.imageIn, "Add image")}</button>
                  </NodeRow>
                  <div className="auto-aspect-list" aria-label="Auto Aspect outputs">
                    {openAiImageAspectRatios.filter(ratio => !(isNanoBanana3Model(autoAspectModel) || isSeedream55Model(autoAspectModel)) || imageModelAspectRatioOptions(autoAspectModel, generationProvider).includes(ratio) || selectedAspectRatios.includes(ratio)).map((ratio) => {
                      const selected = selectedAspectRatios.includes(ratio);
                      const target = autoAspectTargetsForRatio(ratio)[0];
                      const targetKey = autoAspectTargetKey(target);
                      const result = autoAspectResultForTarget(node, target);
                      const port = autoAspectOutputPorts.get(targetKey) || {
                        id: autoAspectOutputPortId(target),
                        label: ratio,
                        color: portColors.image,
                        disabled: true
                      };
                      return (
                        <div key={ratio} className={`auto-aspect-row ${selected ? "selected" : ""} ${result?.url ? "ready" : ""}`}>
                          <button type="button" disabled={running} onClick={() => toggleUtilityAspectRatio(ratio)} title={selected ? `Remove ${ratio}` : `Add ${ratio}`}>
                            <span className="auto-aspect-check" />
                            <span>{ratio}</span>
                            <small>{!selected ? "Select" : result?.url ? "Ready" : "Will generate"}</small>
                          </button>
                          {selected && (
                            <div className="auto-aspect-output-stack" aria-label={`${ratio} output`}>
                              <OutputPortRow
                                node={node}
                                port={port}
                                label=""
                                onConnectStart={onConnectStart}
                                onDisconnectInput={onDisconnectInput}
                                connectedPortKeys={connectedPortKeys}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <NodeRow label="Generator">
                    <select value={autoAspectModel} disabled={running} onChange={(event) => updateUtilityAutoAspectModel(event.target.value)}>
                      {autoAspectModelOptions.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Resolution">
                    <select value={autoAspectResolution} disabled={running} onChange={(event) => updateUtilityAutoAspectResolution(event.target.value)}>
                      {imageModelResolutionOptions(autoAspectModel, generationProvider).map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <button
                    type="button"
                    className={`auto-aspect-clean-toggle ${node.data.removeTextGraphics ? "active" : ""}`}
                    disabled={running}
                    onClick={() => onUpdate(node.id, { ...resetAutoAspectOutputPatch(), removeTextGraphics: !node.data.removeTextGraphics })}
                    aria-pressed={Boolean(node.data.removeTextGraphics)}
                  >
                    <span className="auto-aspect-check" />
                    <span>Remove Graphic Overlays for Compositing</span>
                  </button>
                </>
              ) : isStillFrame ? (
                <>
                  <NodeRow label="Video" inputPort={settingsOpen ? referenceVideoPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                    <button className={incoming.referenceVideoIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.referenceVideoIn, "Add video")}</button>
                  </NodeRow>
                  <StillFrameScrubber videoUrl={stillFrameVideoUrl} value={node.data.stillFrameTime ?? 0} onChange={(stillFrameTime) => onUpdate(node.id, { stillFrameTime })} />
                </>
              ) : isQwenCameraEdit ? (
                <>
                  <NodeRow label="Image" inputPort={settingsOpen ? imagePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                    <button className={qwenImageInputUrl ? "connected-field" : ""}>{connectedSummary(incoming.imageIn, "Add image")}</button>
                  </NodeRow>
                  <CameraControlViewport
                    imageUrl={qwenImageInputUrl}
                    horizontalAngle={qwenHorizontalAngle}
                    verticalAngle={qwenVerticalAngle}
                    zoom={qwenZoom}
                    onChange={(patch) => onUpdate(node.id, patch)}
                  />
                  <div className="camera-control-grid">
                    <div className="camera-control-toolbar">
                      <button
                        className="camera-reset-button"
                        onClick={() =>
                          onUpdate(node.id, {
                            horizontalAngle: qwenCameraDefaults.horizontalAngle,
                            verticalAngle: qwenCameraDefaults.verticalAngle,
                            zoom: qwenCameraDefaults.zoom
                          })
                        }
                      >
                        Reset
                      </button>
                    </div>
                    <label>
                      <span>Azimuth</span>
                      <input type="range" min="0" max="360" step="1" value={qwenHorizontalAngle} onChange={(event) => onUpdate(node.id, { horizontalAngle: Number(event.target.value) })} />
                      <strong>{Math.round(qwenHorizontalAngle)} deg</strong>
                    </label>
                    <label>
                      <span>Elevation</span>
                      <input type="range" min="-30" max="90" step="1" value={qwenVerticalAngle} onChange={(event) => onUpdate(node.id, { verticalAngle: Number(event.target.value) })} />
                      <strong>{Math.round(qwenVerticalAngle)} deg</strong>
                    </label>
                    <label>
                      <span>Zoom</span>
                      <input type="range" min="0" max="10" step="0.1" value={qwenZoom} onChange={(event) => onUpdate(node.id, { zoom: Number(event.target.value) })} />
                      <strong>{qwenZoom.toFixed(1)}</strong>
                    </label>
                  </div>
                  <NodeRow label="Prompt">
                    <textarea
                      value={node.data.additionalPrompt || ""}
                      onChange={(event) => onUpdate(node.id, { additionalPrompt: event.target.value })}
                      placeholder="Optional extra instruction"
                    />
                  </NodeRow>
                </>
              ) : (
                <>
                  <NodeRow label="Image" inputPort={settingsOpen ? imagePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                    <button className={incoming.imageIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.imageIn, "Add image")}</button>
                  </NodeRow>
                  {isColorIdMatte ? (
                    <React.Suspense fallback={<small className="upload-status color-id-status">Loading picker...</small>}>
                      <ColorIdMattePicker imageUrl={connectedAssetUrls(incoming.imageIn).at(-1)} node={node} onUpdate={onUpdate} rowComponent={NodeRow} />
                    </React.Suspense>
                  ) : isPatina ? (
                    <>
                      {patinaMapOptions.map((option) => (
                        <NodeRow key={option.id} label={option.label}>
                          <button className={`node-toggle ${patinaMapsForData(node.data).includes(option.id) ? "enabled" : ""}`} onClick={() => togglePatinaMap(option.id)}>
                            <span />
                          </button>
                        </NodeRow>
                      ))}
                      <NodeRow label="Format">
                        <select value={node.data.patinaOutputFormat || "png"} onChange={(event) => onUpdate(node.id, { patinaOutputFormat: event.target.value })}>
                          <option value="png">PNG</option>
                          <option value="jpeg">JPEG</option>
                          <option value="webp">WebP</option>
                        </select>
                      </NodeRow>
                      <NodeRow label="Seed">
                        <input value={node.data.patinaSeed || ""} onChange={(event) => onUpdate(node.id, { patinaSeed: event.target.value })} placeholder="Random" />
                      </NodeRow>
                    </>
                  ) : isBirefnetImage ? (
                    <>
                  <NodeRow label="BiRefNet">
                    <select value={node.data.birefnetModel || "General Use (Light)"} onChange={(event) => onUpdate(node.id, { birefnetModel: event.target.value })}>
                      {birefnetModelOptions.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Resolution">
                    <select value={node.data.birefnetOperatingResolution || "1024x1024"} onChange={(event) => onUpdate(node.id, { birefnetOperatingResolution: event.target.value })}>
                      {birefnetResolutionOptions.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </NodeRow>
                  <NodeRow label="Output Mask">
                    <button className={`node-toggle ${node.data.birefnetOutputMask ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { birefnetOutputMask: !node.data.birefnetOutputMask })}>
                      <span />
                    </button>
                  </NodeRow>
                  <NodeRow label="Mask Only">
                    <button className={`node-toggle ${node.data.birefnetMaskOnly ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { birefnetMaskOnly: !node.data.birefnetMaskOnly })}>
                      <span />
                    </button>
                  </NodeRow>
                  {!node.data.birefnetMaskOnly && (
                    <NodeRow label="Refine">
                      <button className={`node-toggle ${node.data.birefnetRefineForeground !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { birefnetRefineForeground: node.data.birefnetRefineForeground === false })}>
                        <span />
                      </button>
                    </NodeRow>
                  )}
                  <NodeRow label="Format">
                    <select value={node.data.birefnetOutputFormat || "png"} onChange={(event) => onUpdate(node.id, { birefnetOutputFormat: event.target.value })}>
                      <option value="png">PNG</option>
                      <option value="webp">WebP</option>
                      <option value="gif">GIF</option>
                    </select>
                  </NodeRow>
                </>
              ) : isDepthAnything || isSam3Image ? null : (
                <NodeRow label="Draw Mode">
                  <select value={node.data.dwposeDrawMode || "body-pose"} onChange={(event) => onUpdate(node.id, { dwposeDrawMode: event.target.value })}>
                    <option value="body-pose">Body Pose</option>
                    <option value="full-pose">Full Pose</option>
                    <option value="face-pose">Face Pose</option>
                    <option value="hand-pose">Hand Pose</option>
                    <option value="face-hand-mask">Face + Hand Mask</option>
                    <option value="face-mask">Face Mask</option>
                    <option value="hand-mask">Hand Mask</option>
                  </select>
                </NodeRow>
              )}
            </>
          )}
            </>
          )}
        </details>
        <p className="utility-model-description">{utilityDescription}</p>
      </div>
    );
  }

  if (isModel3DNode(node)) {
    const viewPorts = model3DViewInputs.map((view) => ({
      ...view,
      port: config.input.find((port) => port.id === view.id)
    }));
    const settingsOpen = Boolean(node.data.settingsOpen);
    const frontInputs = [...(incoming.frontImageIn || []), ...(incoming.imageIn || [])];
    const frontConnected = Boolean(frontInputs.length);
    const generateType = normalizeModel3DGenerateType(node.data.generateType);
    const faceCount = model3DFaceCount(node.data.faceCount);

    const modelOutputPort = {
      ...outputPort,
      label: "3D",
      color: portColors.model3d
    };

    return (
      <>
        {node.type === "utility" && <UtilityImageToolSwitcher node={node} onUpdate={onUpdate} />}
        <div
        className="node-body model-node-body model3d-body"
        onDragOver={allowFileDrop}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const outputItem = outputItemFromDataTransfer(event.dataTransfer);
          if (outputItem) {
            onOutputImport?.(node, outputItem);
            return;
          }
          const file = firstAcceptedFile(event.dataTransfer.files, "model3d");
          if (file) onUpload(node, file);
        }}
      >
        <ResultPane
          label="Results will appear here"
          resultUrl={node.data.resultUrl}
          resultItems={node.data.resultItems}
          selectedIndex={node.data.selectedResultIndex}
          type="model3d"
          status={node.data.status}
          error={node.data.error}
          onSelectResult={(index, item) => onUpdate(node.id, { selectedResultIndex: index, resultUrl: item.url })}
          onPreviewOpen={onPreviewOpen}
        />
        <OutputPortRow node={node} port={modelOutputPort} label="3D output" onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
        {!settingsOpen && (
          <div className="model-input-port-stack model3d-input-port-stack" aria-label="3D model inputs">
            {viewPorts
              .map((view) => view.port)
              .filter(Boolean)
              .map((port) => (
                <PortHandle
                  key={port.id}
                  node={node}
                  port={port}
                  side="input"
                  onConnectStart={onConnectStart}
                  onDisconnectInput={onDisconnectInput}
                  connectedPortKeys={connectedPortKeys}
                />
              ))}
          </div>
        )}
        <div className="model3d-action-row">
          <label className="model3d-open-button" title="Open GLB">
            <FolderOpen size={15} />
            <span>Open</span>
            <input
              type="file"
              accept=".glb,model/gltf-binary"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onUpload(node, file);
                event.currentTarget.value = "";
              }}
            />
          </label>
          <button className="run-node-button" onClick={() => onRun(node)} disabled={running || !frontConnected}>
            {running ? "Running 3D..." : "Run 3D"}
          </button>
        </div>
        <details className="model-settings-drawer" open={settingsOpen} onToggle={(event) => onUpdate(node.id, { settingsOpen: event.currentTarget.open })}>
          <summary>Settings</summary>
          <NodeRow label="Model">
            <select value={node.data.model || model3DNames.hunyuanPro} onChange={(event) => onUpdate(node.id, { model: event.target.value })}>
              <option>{model3DNames.hunyuanPro}</option>
            </select>
          </NodeRow>
          {viewPorts.map((view) => {
            const items = view.id === "frontImageIn" ? frontInputs : incoming[view.id] || [];
            const connected = Boolean(items.length);
            return (
              <NodeRow key={view.id} label={view.label} inputPort={settingsOpen ? view.port : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button className={connected ? "connected-field" : ""}>{connectedSummary(items, view.id === "frontImageIn" ? "Add front" : "Optional")}</button>
              </NodeRow>
            );
          })}
          <NodeRow label="Mode">
            <select value={generateType} onChange={(event) => onUpdate(node.id, { generateType: event.target.value })}>
              <option>Normal</option>
              <option>Geometry</option>
            </select>
          </NodeRow>
          <NodeRow label="PBR">
            <button
              className={`node-toggle ${node.data.enablePbr && generateType !== "Geometry" ? "enabled" : ""}`}
              onClick={() => onUpdate(node.id, { enablePbr: !node.data.enablePbr })}
              disabled={generateType === "Geometry"}
              title={generateType === "Geometry" ? "PBR is ignored in Geometry mode" : "Enable PBR textures"}
            >
              <span />
            </button>
          </NodeRow>
          <NodeRow label="Faces">
            <input
              type="number"
              min="40000"
              max="1500000"
              step="10000"
              value={faceCount}
              onChange={(event) => onUpdate(node.id, { faceCount: event.target.value })}
            />
          </NodeRow>
        </details>
        <p className="utility-model-description">{model3DDescription}</p>
        </div>
      </>
    );
  }

  if (node.type === "imageModel") {
    const promptValue = resolvedPromptText(incoming.promptIn) || node.data.prompt;
    const promptConnected = Boolean(resolvedPromptText(incoming.promptIn));
    const isSam3Image = isSam3ImageModel(node.data.model);
    const modelIssue = sequence?.issue || imageModelRunIssue(node.data.model, incoming, generationProvider, node.data);
    const isImage26 = isOpenAiImage26Model(node.data.model);
    const isOpenAiImage2 = node.data.model === imageModelNames.openAiImage2 || isImage26;
    const normalizeQuality = isImage26 ? (value) => normalizeOpenAiImage26Quality(value, generationProvider) : normalizeOpenAiImage2Quality;
    const imageInstructionSources = imageInstructionSourcesForModel(node.data.model, incoming);
    const imagePromptConnections = imagePromptInputConnectionsForModel(node.data.model, incoming);
    const pricedImagePromptItems = connectedImagePromptItems(
      isSam3Image ? incoming.imagePromptIn || [] : imageReferenceConnectionsForModel(node.data.model, incoming),
      incomingByNode,
      { includeComposerCharacterBindings: true, prompt: promptValue }
    );
    const effectivePromptValue = isSam3Image
      ? promptValue
      : buildEffectiveImagePrompt(promptValue, imageInstructionSources, node.data.aspectRatio, incomingByNode, pricedImagePromptItems);
    const promptHasGeneratedAdditions = effectivePromptValue !== promptValue;
    const appliedInstructionLabels = activeImageInstructionLabels(imageInstructionSources, incomingByNode);
    const referenceTagMatches = isSam3Image
      ? []
      : imageModelReferenceTagMatches(
          promptValue,
          imagePromptConnections,
          imageInstructionSources,
          incomingByNode
        );
    const imagePromptLabel = connectedSummary(imagePromptConnections, "Add file");
    const imagePriceSettings = {
      kind: "image",
      model: node.data.model,
      resolution: node.data.resolution,
      aspectRatio: node.data.aspectRatio,
      quality: node.data.quality,
      referenceCount: pricedImagePromptItems.length,
      batchCount: sequence?.count || (isSam3Image ? 1 : node.data.batchCount),
      provider: generationProvider
    };
    const cameraPromptLabel = connectedSummary(incoming.cameraIn, "Add camera");
    const stylePromptLabel = connectedSummary(incoming.styleIn, "Add style");
    const transferPromptLabel = connectedSummary(incoming.transferIn, "Add mood board");
    const characterPromptLabel = connectedSummary(incoming.characterIn, "Add character");
    const promptPort = config.input.find((port) => port.id === "promptIn");
    const imagePromptPort = config.input.find((port) => port.id === "imagePromptIn");
    const cameraPort = config.input.find((port) => port.id === "cameraIn");
    const stylePort = config.input.find((port) => port.id === "styleIn");
    const transferPort = config.input.find((port) => port.id === "transferIn");
    const characterPort = config.input.find((port) => port.id === "characterIn");
    const settingsOpen = node.data.settingsOpen !== false;
    const collapsedPorts = isSam3Image
      ? [promptPort, imagePromptPort]
      : [
          promptPort,
          imagePromptPort,
          cameraPort,
          stylePort,
          transferPort,
          characterPort
        ];
    return (
      <div className="node-body model-node-body image-model-body">
        <ResultPane
          label="Results will appear here"
          resultUrl={node.data.resultUrl}
          resultItems={node.data.resultItems}
          selectedIndex={node.data.selectedResultIndex}
          type="image"
          status={node.data.status}
          error={node.data.error}
          onSelectResult={(index, item) => onUpdate(node.id, { selectedResultIndex: index, resultUrl: item.url })}
          onPreviewOpen={onPreviewOpen}
        />
        <OutputPortRow node={node} port={outputPort} label="Image output" onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
        {!settingsOpen && (
          <div className="model-input-port-stack image-model-input-port-stack" aria-label="Image model inputs">
            {collapsedPorts.filter(Boolean).map((port) => (
              <PortHandle
                key={port.id}
                node={node}
                port={port}
                side="input"
                onConnectStart={onConnectStart}
                onDisconnectInput={onDisconnectInput}
                connectedPortKeys={connectedPortKeys}
              />
            ))}
          </div>
        )}
        <button className="run-node-button" onClick={() => onRun(node)} disabled={running || Boolean(modelIssue)}>
          {running
            ? `Running ${node.data.batchProgress || formatNodeBatchCount(isSam3Image ? 1 : node.data.batchCount)}...`
            : <RunPriceLabel label={sequence?.count ? "Run Image (" + sequence.count + ")" : "Run Image"} options={imagePriceSettings} visible={showApiCosts} />}
        </button>
        {modelIssue && <small className="upload-status model-status-note" role="status">{modelIssue}</small>}
        <details className="model-settings-drawer" open={settingsOpen} onToggle={(event) => onUpdate(node.id, { settingsOpen: event.currentTarget.open })}>
          <summary>Settings</summary>
          <NodeRow label="Prompt" inputPort={settingsOpen ? promptPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
            <TaggedPromptTextarea
              className={promptConnected ? "connected-field" : ""}
              value={promptValue}
              readOnly={promptConnected}
              tagMatches={referenceTagMatches}
              onChange={(event) => onUpdate(node.id, { prompt: event.target.value })}
            />
          </NodeRow>
          {referenceTagMatches.length > 0 && (
            <div className="reference-tag-chips">
              {referenceTagMatches.map((match) => (
                <span key={`${match.type}:${match.nodeId}:${match.tag}`} className="reference-tag-chip" style={{ "--tag-color": match.color }}>
                  @{match.tag}
                </span>
              ))}
            </div>
          )}
          {promptHasGeneratedAdditions && (
            <div className="effective-prompt-preview">
              <span>{`${appliedInstructionLabels.length === 1 ? "Active input" : "Active inputs"}: ${appliedInstructionLabels.join(" + ")}`}</span>
            </div>
          )}
          <NodeRow label="Model">
            <select aria-label="Image model" className={isImage26 ? "image-model-long-name" : undefined} title={node.data.model} value={node.data.model} onChange={(event) => onUpdate(node.id, imageModelSelectionPatch(node.data, event.target.value, generationProvider))}>
              {imageModelOptions.map((model) => (
                <option key={model}>{model}</option>
              ))}
              {sam3SegmentationModelsEnabled && <option>SAM 3 Image</option>}
            </select>
          </NodeRow>
          {isOpenAiImage2 && (
            <NodeRow label="Quality">
              <select aria-label="Image quality" value={normalizeQuality(node.data.quality)} onChange={(event) => onUpdate(node.id, { quality: normalizeQuality(event.target.value) })}>
                {(isImage26 ? openAiImage26Qualities(generationProvider) : openAiImage2QualityOptions).map((option) => (
                  <option key={option} value={option}>{formatOpenAiImage2Quality(option)}</option>
                ))}
              </select>
            </NodeRow>
          )}
          {isImage26 && generationProvider !== "krea" && (
            <NodeRow label="Planning">
              <select aria-label="Image planning effort" title="Planning before rendering, separate from image quality. Higher effort can help complex layouts and text, but takes longer." value={normalizeOpenAiImage26Planning(node.data.planningEffort)} onChange={event => onUpdate(node.id, { planningEffort: event.target.value })}>
                {openAiImage26PlanningOptions.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
              </select>
            </NodeRow>
          )}
          {isNanoBanana3Model(node.data.model) && <NodeRow label="Thinking"><select aria-label="Image thinking level" value={node.data.thinkingLevel || nanoBanana3ThinkingDefault} onChange={event => onUpdate(node.id, { thinkingLevel: event.target.value })}>{nanoBanana3ThinkingLevels.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></NodeRow>}
          {(isNanoBanana3Model(node.data.model) || isSeedream55Model(node.data.model) || isImage26) && !(generationProvider === "krea" && openAiImage26Variant(node.data.model) === "sunburst") && (
            <NodeRow label="Background">
              <select value={normalizeOpenAiImage26Background(node.data.background)} onChange={(event) => onUpdate(node.id, { background: event.target.value })}>
                {openAiImage26BackgroundOptions.map((option) => <option key={option} value={option}>{option.charAt(0).toUpperCase() + option.slice(1)}</option>)}
              </select>
            </NodeRow>
          )}
          <NodeRow label={isSam3Image ? "Image" : "Image Prompt"} inputPort={settingsOpen ? imagePromptPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
            <button className={imagePromptLabel !== "Add file" ? "connected-field" : ""}>{imagePromptLabel}</button>
          </NodeRow>
          {!isSam3Image && (
            <>
              <NodeRow label="Camera" inputPort={settingsOpen ? cameraPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button className={cameraPromptLabel !== "Add camera" ? "connected-field" : ""}>{cameraPromptLabel}</button>
              </NodeRow>
              <NodeRow label="Style" inputPort={settingsOpen ? stylePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button className={stylePromptLabel !== "Add style" ? "connected-field" : ""}>{stylePromptLabel}</button>
              </NodeRow>
              <NodeRow label="Mood Board" inputPort={settingsOpen ? transferPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button className={transferPromptLabel !== "Add mood board" ? "connected-field" : ""}>{transferPromptLabel}</button>
              </NodeRow>
              <NodeRow label="Character" inputPort={settingsOpen ? characterPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
                <button className={characterPromptLabel !== "Add character" ? "connected-field" : ""}>{characterPromptLabel}</button>
              </NodeRow>
              {!sequence && <NodeRow label="Generations">
                <select value={node.data.batchCount || "1"} onChange={(event) => onUpdate(node.id, { batchCount: event.target.value })}>
                  {imageBatchOptions.map((option) => (
                    <option key={option} value={option}>
                      {formatNodeBatchCount(option)}
                    </option>
                  ))}
                </select>
              </NodeRow>}
              <NodeRow label="Aspect Ratio">
                <select aria-label="Image aspect ratio" value={node.data.aspectRatio} onChange={(event) => onUpdate(node.id, { aspectRatio: event.target.value })}>
                  {!imageModelAspectRatioOptions(node.data.model, generationProvider).includes(node.data.aspectRatio) && <option value={node.data.aspectRatio} disabled>{node.data.aspectRatio} (unavailable)</option>}
                  {imageModelAspectRatioOptions(node.data.model, generationProvider).map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </NodeRow>
              <NodeRow label="Resolution">
                <select aria-label="Image resolution" value={node.data.resolution} onChange={(event) => onUpdate(node.id, { resolution: event.target.value })}>
                  {imageModelResolutionOptions(node.data.model, generationProvider).map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </NodeRow>
            </>
          )}
        </details>
        {isSam3Image && <small className="upload-status model-status-note">segmentation model</small>}
      </div>
    );
  }

  const promptPort = config.input.find((port) => port.id === "promptIn");
  const directorPort = config.input.find((port) => port.id === "directorIn");
  const startFramePort = config.input.find((port) => port.id === "startFrameIn");
  const endFramePort = config.input.find((port) => port.id === "endFrameIn");
  const referenceImagePort = config.input.find((port) => port.id === "referenceImageIn");
  const referenceVideoPort = config.input.find((port) => port.id === "referenceVideoIn");
  const referenceAudioPort = config.input.find((port) => port.id === "referenceAudioIn");
  const characterPort = config.input.find((port) => port.id === "characterIn");
  const supportsDirectorInput = videoModelSupportsFilmDirector(node.data.model);
  const directorConnected = supportsDirectorInput && Boolean(incoming.directorIn?.length);
  const directorIssue = batchVideoIssue(node, incoming, incomingByNode, sequence);
  const sequenceDirectors = sequence?.rows.some(row => row.directorIn?.some(item => item.batchKind === "director"));
  const attachedDirectorSource = directorConnected
    ? incoming.directorIn.find(({ source }) => source?.type === "skillDirector")?.source || null
    : null;
  const directorSource = directorConnected && !directorIssue ? connectedDirectorPackageSource(incoming.directorIn) : null;
  const activeDirectorPackage = directorSource ? directorPackageForVideo(directorSource, incomingByNode) : null;
  const directorSettings = activeDirectorPackage || (attachedDirectorSource?.data ? {
    videoModel: attachedDirectorSource.data.skillVideoModel,
    durationSeconds: attachedDirectorSource.data.skillDurationSeconds || attachedDirectorSource.data.durationSeconds,
    resolution: attachedDirectorSource.data.skillResolution,
    seedanceDraft: attachedDirectorSource.data.skillSeedanceDraft === true,
    aspectRatio: attachedDirectorSource.data.skillAspectRatio,
    audioMode: filmDirectorUsesMusic(attachedDirectorSource.data.skillApproach, connectedAssetItems(incomingByNode[attachedDirectorSource.id]?.musicIn).slice(-1)) ? "full" : attachedDirectorSource.data.skillDirectorAudioMode,
    approach: attachedDirectorSource.data.skillApproach
  } : null);
  const effectiveVideoModel = directorConnected
    ? normalizeFilmDirectorVideoModel(directorSettings?.videoModel, node.data.model)
    : node.data.model;
  const isWanFunControl = isWanFunControlModel(effectiveVideoModel);
  const isHappyWan = isHappyWanModel(effectiveVideoModel);
  const isSeedance25 = isSeedance25Model(effectiveVideoModel);
  const seedanceDraft = isSeedance25 && (directorConnected ? directorSettings?.seedanceDraft : node.data.seedanceDraft) === true;
  const draftUnavailable = seedanceDraft && !supportsSeedanceDraft(generationProvider);
  const selectedDraft = selectedSeedanceDraft(node.data);
  const previewOnlyDraft = node.data.resultItems?.[node.data.selectedResultIndex || 0]?.seedanceDraft?.completionSupported === false;
  const draftProviderName = seedanceDraftProviderName(selectedDraft?.seedanceDraft.provider);
  const finishResolutions = seedanceDraftCompletionResolutions(selectedDraft?.seedanceDraft.provider);
  const finishResolution = finishResolutions.includes(node.data.seedanceFinishResolution) ? node.data.seedanceFinishResolution : "1080p";
  const finishLabel = seedanceDraftResolutionLabel(finishResolution);
  const completedDraft = selectedDraft && seedanceFinishedResult(node.data, selectedDraft.seedanceDraft.receiptId, finishResolution);
  const seedanceEditing = isSeedance25 && node.data.seedanceTask === "edit";
  const seedanceEditingSupported = ["atlas", "fal"].includes(generationProvider);
  const seedanceEditingUnavailable = seedanceEditing && !seedanceEditingSupported;
  const isAtlasVideo = generationProvider === "atlas";
  const atlasVideoUnsupported = isAtlasVideo && !supportsAtlasVideoModel(effectiveVideoModel);
  const isSam3Video = isSam3VideoModel(effectiveVideoModel);
  const supportsCharacterInput = videoModelSupportsCharacterInput(effectiveVideoModel);
  const activeDirectorPort = supportsDirectorInput ? directorPort : null;
  const displayIncoming = supportsDirectorInput && !directorIssue
    ? expandVideoDirectorPackageIncoming(incoming, incomingByNode, { includeCharacters: supportsCharacterInput })
    : incoming;
  const directorPromptValue = supportsDirectorInput && !directorIssue ? connectedDirectorPackageText(incoming.directorIn, incomingByNode) : "";
  const promptValue = [directorPromptValue, resolvedPromptText(incoming.promptIn) || node.data.prompt].filter(Boolean).join("\n\n");
  const promptConnected = Boolean(resolvedPromptText(incoming.promptIn) || directorPromptValue);
  const effectiveVideoDuration = directorConnected && directorSettings
    ? filmDirectorVideoDuration(effectiveVideoModel, directorSettings.durationSeconds, node.data.duration)
    : node.data.duration;
  const effectiveVideoResolution = seedanceDraft ? "480p" : directorConnected && directorSettings
    ? filmDirectorVideoResolution(effectiveVideoModel, directorSettings.resolution, node.data.resolution)
    : node.data.resolution;
  const effectiveVideoAspectRatio = directorConnected && directorSettings
    ? filmDirectorVideoAspectRatio(effectiveVideoModel, directorSettings.aspectRatio, node.data.aspectRatio)
    : node.data.aspectRatio;
  const atlasSourceFrameAspect = isAtlasVideo && isSeedance25 && Boolean(displayIncoming.startFrameIn?.length);
  const videoResolutionOptions = isHappyWan ? happyWanResolutionOptions : isSeedance25 ? seedance25ResolutionOptions : seedanceVideoResolutionOptions;
  const displayedVideoResolutionOptions = isAtlasVideo && isSeedance25 && effectiveVideoResolution && !videoResolutionOptions.includes(effectiveVideoResolution)
    ? [...videoResolutionOptions, effectiveVideoResolution]
    : videoResolutionOptions;
  const storedVideoGenerateAudio = normalizeVideoGenerateAudio(node.data.generateAudio);
  const effectiveVideoGenerateAudio = directorConnected && directorSettings
    ? filmDirectorVideoGenerateAudio(directorSettings.audioMode, storedVideoGenerateAudio)
    : storedVideoGenerateAudio;
  const directorAssetReferences = activeDirectorPackage?.references || [];
  const directorAssetTags = [...new Set(directorAssetReferences.map((reference) => `@${String(reference.tag || "").replace(/^@+/, "")}`).filter((tag) => tag !== "@"))];
  const hasVideoPrompt = Boolean(String(promptValue || "").trim());
  const tagMatches = isWanFunControl || isSam3Video ? [] : videoModelReferenceTagMatches(promptValue, displayIncoming);
  const characterConnected = supportsCharacterInput && Boolean(displayIncoming.characterIn?.length);
  const pricedCharacterReferences = supportsCharacterInput
    ? connectedCharacterReferences(displayIncoming.characterIn)
    : [];
  const pricedReferenceImages = uniqueAssetItems([
    ...connectedAssetItems(displayIncoming.referenceImageIn),
    ...pricedCharacterReferences.map((item) => ({ url: item.url, label: item.label, type: "image" }))
  ]);
  const pricedReferenceVideos = uniqueAssetItems(connectedAssetItems(displayIncoming.referenceVideoIn));
  const atlasSeedance25ReferenceCounts = isAtlasVideo && isSeedance25 ? {
    images: pricedReferenceImages.length,
    videos: pricedReferenceVideos.length,
    audios: uniqueAssetItems(connectedAssetItems(displayIncoming.referenceAudioIn)).length
  } : null;
  const videoPriceSettings = {
    kind: "video",
    seedanceDraft,
    model: effectiveVideoModel,
    duration: seedanceEditing ? "Auto" : effectiveVideoDuration,
    ...(seedanceEditing ? { seedanceTask: "edit" } : {}),
    resolution: effectiveVideoResolution,
    aspectRatio: effectiveVideoAspectRatio,
    generateAudio: effectiveVideoGenerateAudio,
    hasVideoReference: pricedReferenceVideos.length > 0,
    referenceImageCount: pricedReferenceImages.length,
    startFrameCount: connectedAssetItems(displayIncoming.startFrameIn).length,
    endFrameCount: connectedAssetItems(displayIncoming.endFrameIn).length,
    audioReferenceCount: connectedAssetItems(displayIncoming.referenceAudioIn).length,
    batchCount: sequence?.count || (isSam3Video ? 1 : node.data.batchCount),
    provider: generationProvider
  };
  const settingsOpen = !effectiveVideoModel || node.data.settingsOpen !== false;
  const collapsedPorts = isWanFunControl
    ? [promptPort, activeDirectorPort, referenceVideoPort, referenceImagePort, characterPort]
    : isSam3Video
      ? [promptPort, activeDirectorPort, referenceVideoPort]
      : [promptPort, activeDirectorPort, startFramePort, endFramePort, referenceImagePort, referenceVideoPort, referenceAudioPort, characterPort];
  return (
    <div className="node-body model-node-body video-model-body">
      <ResultPane
        label="Results will appear here"
        resultUrl={node.data.resultUrl}
        resultItems={node.data.resultItems}
        selectedIndex={node.data.selectedResultIndex}
        type="video"
        status={node.data.status}
        error={node.data.error}
        onSelectResult={(index, item) => onUpdate(node.id, { selectedResultIndex: index, resultUrl: item.url })}
      />
      {selectedDraft && <div className="seedance-draft-actions">
        <small title={`Finish using the original ${draftProviderName} key before ${new Date(seedanceDraftExpiresAt(selectedDraft.seedanceDraft)).toLocaleString()}`}>Draft / 480p</small>
        {finishResolutions.length > 1 && <select aria-label="Draft finish resolution" value={finishResolution} disabled={running}
          title={selectedDraft.seedanceDraft.provider === "krea" ? seedance25Krea4kHint : "Final render resolution"}
          onChange={event => onUpdate(node.id, { seedanceFinishResolution: event.target.value })}>
          {finishResolutions.map(value => <option key={value} value={value}>{seedanceDraftResolutionLabel(value)}</option>)}
        </select>}
        <button type="button" disabled={running || Boolean(directorIssue && !completedDraft)}
          title={completedDraft ? `Select the saved ${finishLabel} render. No new generation.` : directorIssue || `Separately billed render using this draft's original prompt, references and settings. Requires the original ${draftProviderName} key within ${seedanceDraftLifetimeDays(selectedDraft.seedanceDraft.provider)} days.${selectedDraft.seedanceDraft.provider === "krea" && finishResolution === "4k" ? ` ${seedance25Krea4kHint}` : ""}`}
          onClick={() => onRun(node, "finish-seedance-draft")}>
          <Film size={14} aria-hidden="true" />
          {node.data.seedanceFinishing && running ? "Finishing..." : completedDraft ? `View ${finishLabel}` : `Finish at ${finishLabel}${showApiCosts ? " (Variable cost)" : ""}`}
        </button>
      </div>}
      {previewOnlyDraft && <div className="seedance-draft-actions"><small title={seedanceDraftHint("krea")}>Krea draft / Preview only</small></div>}
      {directorIssue && <small role="status" className="model-status-note director-video-notice">{directorIssue}</small>}
      <button className="run-node-button" onClick={() => onRun(node)} disabled={!effectiveVideoModel || running || Boolean(directorIssue) || !hasVideoPrompt || atlasVideoUnsupported || seedanceEditingUnavailable || draftUnavailable} title={directorIssue || (draftUnavailable ? "Draft mode requires Fal, Atlas Cloud, or Krea. Enable a provider or turn Draft off." : seedanceEditingUnavailable ? "Video editing requires Fal or Atlas Cloud" : atlasVideoUnsupported ? "This video model is unavailable through Atlas Cloud" : undefined)}>
        {running
          ? node.data.seedanceFinishing ? `Finishing at ${seedanceDraftResolutionLabel(node.data.seedanceFinishingResolution)}...` : `Running ${node.data.batchProgress || formatNodeBatchCount(isSam3Video ? 1 : node.data.batchCount)}...`
          : sequenceDirectors ? "Run Video (" + sequence.count + ")" + (showApiCosts ? " (Variable cost)" : "")
          : <RunPriceLabel label={(seedanceDraft ? "Run Draft (480p)" : seedanceEditing ? "Edit Video" : "Run Video") + (sequence?.count ? " (" + sequence.count + ")" : "")} options={videoPriceSettings} visible={showApiCosts} />}
      </button>
      <OutputPortRow node={node} port={outputPort} label="Video output" onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys} />
      {!settingsOpen && (
        <div className="model-input-port-stack video-model-input-port-stack" aria-label="Video model inputs">
          {collapsedPorts.filter(Boolean).map((port) => (
            <PortHandle
              key={port.id}
              node={node}
              port={port}
              side="input"
              onConnectStart={onConnectStart}
              onDisconnectInput={onDisconnectInput}
              connectedPortKeys={connectedPortKeys}
            />
          ))}
        </div>
      )}
      <details className="model-settings-drawer" open={settingsOpen} onToggle={(event) => onUpdate(node.id, { settingsOpen: event.currentTarget.open })}>
        <summary>Settings</summary>
        <fieldset className="video-director-controlled-settings" disabled={directorConnected}>
        {isSeedance25 && <NodeRow label="Draft (480p)">
          <button type="button" className={`node-toggle ${seedanceDraft ? "enabled" : ""}`} role="switch" aria-checked={seedanceDraft} aria-label="Seedance Draft mode"
            disabled={running || (!seedanceDraft && !supportsSeedanceDraft(generationProvider))}
            title={directorConnected ? "Controlled by Director" : seedanceDraftHint(generationProvider)}
            onClick={() => onUpdate(node.id, { seedanceDraft: !seedanceDraft })}><span /></button>
        </NodeRow>}
        <NodeRow label="Model">
          <select
            value={effectiveVideoModel}
            disabled={directorConnected}
            title={directorConnected ? "Controlled by Director" : "Video model"}
            onChange={(event) => onUpdate(node.id, videoModelSelectionPatch(node.data, event.target.value))}
          >
            {!effectiveVideoModel && <option value="" disabled>Select a video model</option>}
            {videoModelOptions.map((model) => (
              <option key={model} disabled={isAtlasVideo && !supportsAtlasVideoModel(model)}>{model}</option>
            ))}
            {sam3SegmentationModelsEnabled && <option disabled={isAtlasVideo && !supportsAtlasVideoModel(videoModelNames.sam3Video)}>{videoModelNames.sam3Video}</option>}
          </select>
        </NodeRow>
        {isSeedance25 && (
          <NodeRow label="Task">
            <select aria-label="Seedance task" value={node.data.seedanceTask || "reference"}
              title="Editing uses one Reference Video and matches its duration and framing. Reference Images guide the look."
              onChange={(event) => onUpdate(node.id, { seedanceTask: event.target.value })}>
              <option value="reference">Generate Video</option>
              <option value="edit" disabled={!seedanceEditingSupported}>Edit Existing Video</option>
            </select>
          </NodeRow>
        )}
        <NodeRow label="Prompt" inputPort={settingsOpen ? promptPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
          <TaggedPromptTextarea
            className={promptConnected ? "connected-field" : ""}
            value={promptValue}
            readOnly={promptConnected}
            tagMatches={tagMatches}
            onChange={(event) => onUpdate(node.id, { prompt: event.target.value })}
          />
        </NodeRow>
        </fieldset>
        {supportsDirectorInput && (
          <NodeRow label="Director" inputPort={settingsOpen ? directorPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
            <button className={directorConnected ? "connected-field" : ""}>{connectedSummary(incoming.directorIn, "Add director")}</button>
          </NodeRow>
        )}
        {directorConnected && (
          <div className="effective-prompt-preview">
            <span>
              {directorAssetTags.length
                ? `Director assets applied (${directorAssetTags.length}): ${directorAssetTags.join(", ")}`
                : "Director connected."}
            </span>
            {activeDirectorPackage?.styleReferences?.length > 0 && <span>Visual style: Mood Board</span>}
            <span>{`Director model: ${effectiveVideoModel}`}</span>
            <span>{`Director audio: ${filmDirectorUsesMusic(directorSettings?.approach, [activeDirectorPackage?.musicReference]) ? "Connected Music" : filmDirectorAudioModeLabel(directorSettings?.audioMode)}`}</span>
            {filmDirectorUsesMusic(activeDirectorPackage?.approach, [activeDirectorPackage?.musicReference]) && (
              <span>{`Director music: ${activeDirectorPackage.musicReference?.label || (activeDirectorPackage.musicReference?.url ? "Connected track" : "Missing audio file")}`}</span>
            )}
            {["extend", "camera", "reference"].includes(activeDirectorPackage?.referenceVideoMode) && activeDirectorPackage.referenceVideo && (
              <span>{`Director reference video: ${activeDirectorPackage.referenceVideoMode === "camera" ? "Camera" : activeDirectorPackage.referenceVideoMode === "reference" ? "Reference" : "Extend"} (${activeDirectorPackage.referenceVideo.label || "connected video"})`}</span>
            )}
          </div>
        )}
        <fieldset className="video-director-controlled-settings" disabled={directorConnected}>
        {tagMatches.length > 0 && (
          <div className="reference-tag-chips">
            {tagMatches.map((match) => (
              <span key={match.nodeId} className="reference-tag-chip" style={{ "--tag-color": match.color }}>
                @{match.tag}
              </span>
            ))}
          </div>
        )}
        {characterConnected && !isSam3Video && <div className="effective-prompt-preview"><span>Character identity and selected voice instructions applied</span></div>}
        {!isSam3Video && !sequence && (
          <NodeRow label="Generations">
            <select
              value={node.data.batchCount || "1"}
              disabled={directorConnected}
              title={directorConnected ? "Controlled by Director" : "Generations"}
              onChange={(event) => onUpdate(node.id, { batchCount: event.target.value })}
            >
              {batchOptions.map((option) => (
                <option key={option} value={option}>
                  {formatNodeBatchCount(option)}
                </option>
              ))}
            </select>
          </NodeRow>
        )}
        {isWanFunControl ? (
          <>
            <NodeRow label="Control Video" inputPort={settingsOpen ? referenceVideoPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button className={incoming.referenceVideoIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.referenceVideoIn, "Add video")}</button>
            </NodeRow>
            <NodeRow label="Reference Image" inputPort={settingsOpen ? referenceImagePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button className={incoming.referenceImageIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.referenceImageIn, "Optional image")}</button>
            </NodeRow>
            <NodeRow label="Character" inputPort={settingsOpen ? characterPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button className={incoming.characterIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.characterIn, "Optional character")}</button>
            </NodeRow>
            <NodeRow label="Preprocess">
              <button className={`node-toggle ${node.data.preprocessVideo !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { preprocessVideo: node.data.preprocessVideo === false })}>
                <span />
              </button>
            </NodeRow>
            <NodeRow label="Type">
              <select value={node.data.preprocessType || "depth"} onChange={(event) => onUpdate(node.id, { preprocessType: event.target.value })}>
                <option value="depth">Depth</option>
                <option value="pose">Pose</option>
              </select>
            </NodeRow>
            <NodeRow label="Match Frames">
              <button className={`node-toggle ${node.data.matchInputNumFrames !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { matchInputNumFrames: node.data.matchInputNumFrames === false })}>
                <span />
              </button>
            </NodeRow>
            {node.data.matchInputNumFrames === false && (
              <NodeRow label="Frames">
                <input type="number" min="1" max="241" value={node.data.numFrames || 81} onChange={(event) => onUpdate(node.id, { numFrames: event.target.value })} />
              </NodeRow>
            )}
            <NodeRow label="Match FPS">
              <button className={`node-toggle ${node.data.matchInputFps !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { matchInputFps: node.data.matchInputFps === false })}>
                <span />
              </button>
            </NodeRow>
            {node.data.matchInputFps === false && (
              <NodeRow label="FPS">
                <input type="number" min="1" max="60" value={node.data.fps || 16} onChange={(event) => onUpdate(node.id, { fps: event.target.value })} />
              </NodeRow>
            )}
            <NodeRow label="Steps">
              <input type="number" min="1" max="60" value={node.data.numInferenceSteps || 27} onChange={(event) => onUpdate(node.id, { numInferenceSteps: event.target.value })} />
            </NodeRow>
            <NodeRow label="Guidance">
              <input type="number" min="0" max="20" step="0.1" value={node.data.guidanceScale || 6} onChange={(event) => onUpdate(node.id, { guidanceScale: event.target.value })} />
            </NodeRow>
            <NodeRow label="Shift">
              <input type="number" min="0" max="20" step="0.1" value={node.data.shift || 5} onChange={(event) => onUpdate(node.id, { shift: event.target.value })} />
            </NodeRow>
            <NodeRow label="Seed">
              <input value={node.data.seed || ""} onChange={(event) => onUpdate(node.id, { seed: event.target.value })} placeholder="Random" />
            </NodeRow>
          </>
        ) : isSam3Video ? (
          <>
            <NodeRow label="Video" inputPort={settingsOpen ? referenceVideoPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button className={incoming.referenceVideoIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.referenceVideoIn, "Add video")}</button>
            </NodeRow>
          </>
        ) : (
          <>
            <NodeRow label="Start Frame" inputPort={settingsOpen ? startFramePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button disabled={seedanceEditing} title={seedanceEditing ? "Editing uses the connected Reference Video" : undefined} className={incoming.startFrameIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.startFrameIn, "Add file")}</button>
            </NodeRow>
            <NodeRow label="End Frame" inputPort={settingsOpen ? endFramePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button disabled={seedanceEditing} title={seedanceEditing ? "Editing uses the connected Reference Video" : undefined} className={incoming.endFrameIn?.length ? "connected-field" : ""}>{connectedSummary(incoming.endFrameIn, "Add file")}</button>
            </NodeRow>
            <NodeRow label="Reference Image" inputPort={settingsOpen ? referenceImagePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button className={displayIncoming.referenceImageIn?.length ? "connected-field" : ""}>{atlasSeedance25ReferenceCounts ? `Add Images ( ${atlasSeedance25ReferenceCounts.images}/30 )` : connectedSummary(displayIncoming.referenceImageIn, "Add file")}</button>
            </NodeRow>
            <NodeRow label="Reference Video" inputPort={settingsOpen ? referenceVideoPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button className={incoming.referenceVideoIn?.length ? "connected-field" : ""}>{seedanceEditing ? `Source video ( ${pricedReferenceVideos.length}/1 )` : atlasSeedance25ReferenceCounts ? `Add Videos ( ${atlasSeedance25ReferenceCounts.videos}/10 )` : connectedSummary(incoming.referenceVideoIn, "Add file")}</button>
            </NodeRow>
            <NodeRow label="Reference Audio" inputPort={settingsOpen ? referenceAudioPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button className={displayIncoming.referenceAudioIn?.length ? "connected-field" : ""}>{atlasSeedance25ReferenceCounts ? `Add Audio ( ${atlasSeedance25ReferenceCounts.audios}/10 )` : connectedSummary(displayIncoming.referenceAudioIn, "Add file")}</button>
            </NodeRow>
            <NodeRow label="Character" inputPort={settingsOpen ? characterPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
              <button className={displayIncoming.characterIn?.length ? "connected-field" : ""}>{connectedSummary(displayIncoming.characterIn, "Add character")}</button>
            </NodeRow>
            <NodeRow label="Duration">
              <select value={seedanceEditing ? "source-video" : effectiveVideoDuration} disabled={directorConnected || seedanceEditing} onChange={(event) => onUpdate(node.id, { duration: event.target.value })}>
                {seedanceEditing ? <option value="source-video">Source video</option> : (isHappyWan ? happyWanDurationOptions : isSeedance25 ? seedance25DurationOptions : seedanceVideoDurationOptions).map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </NodeRow>
            <NodeRow label="Resolution">
              <select value={effectiveVideoResolution} disabled={directorConnected || seedanceDraft} title={isSeedance25 && generationProvider === "krea" ? seedance25Krea4kHint : undefined} onChange={(event) => onUpdate(node.id, { resolution: event.target.value })}>
                {displayedVideoResolutionOptions.map((option) => (
                  <option key={option} disabled={isAtlasVideo && isSeedance25 && /^1920p$/i.test(option)}>{option}</option>
                ))}
              </select>
            </NodeRow>
            <NodeRow label="Aspect Ratio">
              <select value={seedanceEditing ? "source-video" : atlasSourceFrameAspect ? "source-frame" : effectiveVideoAspectRatio} disabled={directorConnected || atlasSourceFrameAspect || seedanceEditing} onChange={(event) => onUpdate(node.id, { aspectRatio: event.target.value })}>
                {seedanceEditing ? <option value="source-video">Source video</option> : atlasSourceFrameAspect ? <option value="source-frame">Source frame</option> : (isHappyWan ? happyWanAspectRatioOptions : isSeedance25 ? seedance25AspectRatioOptions : seedanceVideoAspectRatioOptions).map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </NodeRow>
            <NodeRow label="Generate Audio">
              <button
                className={`node-toggle ${effectiveVideoGenerateAudio ? "enabled" : ""}`}
                disabled={directorConnected}
                title={directorConnected ? "Controlled by Director" : "Generate audio"}
                onClick={() => onUpdate(node.id, { generateAudio: !storedVideoGenerateAudio })}
              >
                <span />
              </button>
            </NodeRow>
          </>
        )}
        </fieldset>
      </details>
      {isSam3Video && <small className="upload-status model-status-note">segmentation mask model</small>}
    </div>
  );
}

function UtilityVideoToolSwitcher({ node, onUpdate, disabled = false }) {
  const tools = Object.entries(utilityVideoModelNames).filter(([key]) => !["wanVaceMaskToVideo", "wanVaceInpainting"].includes(key));
  return <div className="utility-specialized-switcher">
    <div className="utility-mode-tabs" role="tablist" aria-label="Utility mode">
      <button type="button" role="tab" aria-selected="false" disabled={disabled}
        onClick={() => onUpdate(node.id, utilityImageModelSelectionPatch(node.data, node.data.utilityImageModel))}>Image</button>
      <button className="active" type="button" role="tab" aria-selected="true">Video</button>
    </div>
    <label className="utility-specialized-model"><span>Tool</span>
      <select aria-label="Video utility tool" value={node.data.utilityVideoModel} disabled={disabled}
        onChange={event => onUpdate(node.id, utilityVideoModelSelectionPatch(node.data, event.target.value))}>
        {tools.map(([key, label]) => <option key={key}>{label}</option>)}
      </select>
    </label>
  </div>;
}

function UtilityImageToolSwitcher({ node, onUpdate, disabled = false }) {
  const utilityImageModel = normalizedUtilityImageModelName(node.data.utilityImageModel);

  function setMode(nextMode) {
    if (nextMode === "image") return;
    onUpdate(node.id, {
      ...resetAutoAspectOutputPatch(),
      utilityMode: "video",
      resultType: utilityVideoOutputType(node.data.utilityVideoModel)
    });
  }

  return (
    <div className="utility-specialized-switcher">
      <div className="utility-mode-tabs" role="tablist" aria-label="Utility mode">
        <button className="active" type="button" role="tab" aria-selected="true">Image</button>
        <button type="button" role="tab" aria-selected="false" disabled={disabled} onClick={() => setMode("video")}>Video</button>
      </div>
      <label className="utility-specialized-model">
        <span>Tool</span>
        <select value={utilityImageModel} disabled={disabled} onChange={(event) => onUpdate(node.id, utilityImageModelSelectionPatch(node.data, event.target.value))}>
          <option>{utilityImageModelNames.layers}</option>
          <option>{utilityImageModelNames.coverage}</option>
          <option>{utilityImageModelNames.autoAspect}</option>
          <option>{utilityImageModelNames.frameIt}</option>
          <option>{utilityImageModelNames.model3d}</option>
          <option>{utilityImageModelNames.colorIdMatte}</option>
          <option>{utilityImageModelNames.qwenCameraEdit}</option>
          <option>{utilityImageModelNames.stillFrame}</option>
          <option>{utilityImageModelNames.dwpose}</option>
          <option>{utilityImageModelNames.depthAnything}</option>
          <option>{utilityImageModelNames.patina}</option>
          <option>{utilityImageModelNames.birefnetImage}</option>
          <option>{utilityImageModelNames.sam3Image}</option>
        </select>
      </label>
    </div>
  );
}

function TaggedPromptTextarea({ value, onChange, readOnly, className = "", tagMatches = [], placeholder = "", ariaLabel, maxLength }) {
  const highlighterRef = React.useRef(null);
  const parts = React.useMemo(() => promptHighlightParts(value, tagMatches), [value, tagMatches]);

  function syncScroll(event) {
    if (!highlighterRef.current) return;
    highlighterRef.current.scrollTop = event.currentTarget.scrollTop;
    highlighterRef.current.scrollLeft = event.currentTarget.scrollLeft;
  }

  return (
    <div className={`tagged-prompt-editor ${className}`}>
      <div ref={highlighterRef} className="tagged-prompt-highlighter" aria-hidden="true">
        {parts.map((part, index) =>
          part.active ? (
            <mark key={`${part.text}-${index}`} className="prompt-tag-mark" style={{ "--tag-color": part.color }}>
              {part.text}
            </mark>
          ) : (
            <span key={`${part.text}-${index}`}>{part.text}</span>
          )
        )}
        {String(value || "").endsWith("\n") ? "\u00a0" : null}
      </div>
      <textarea value={value} aria-label={ariaLabel} maxLength={maxLength} readOnly={readOnly} placeholder={placeholder} onChange={onChange} onScroll={syncScroll} />
    </div>
  );
}

function CompositeVideoControls({ incoming, maskVideoPort, settingsOpen, node, onUpdate, onConnectStart, onDisconnectInput, connectedPortKeys }) {
  const videoCount = incoming.referenceVideoIn?.length || 0;
  const maskConnected = Boolean(incoming.maskVideoIn?.length);
  const blur = colorIdMatteBlur(node.data.compositeMaskBlur);
  const expand = colorIdMatteExpand(node.data.compositeMaskExpand);
  const outputFormat = normalizeChoice(node.data.compositeOutputFormat, colorIdMatteVideoOutputOptions.map(([value]) => value), "mp4");

  return (
    <>
      <NodeRow label="Mask Video" inputPort={settingsOpen ? maskVideoPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
        <button className={maskConnected ? "connected-field" : ""}>{connectedSummary(incoming.maskVideoIn, "Add mask")}</button>
      </NodeRow>
      <NodeRow label="Mode">
        <div className="utility-mini-note">Reference image and mask video are required. Source video is optional.</div>
      </NodeRow>
      <NodeRow label="Inputs">
        <div className="utility-mini-note">{videoCount >= 2 ? "First video is base, last video is layer." : "Connect base and layer videos to the Video input."}</div>
      </NodeRow>
      <NodeRow label="Invert Mask">
        <button className={`node-toggle ${node.data.compositeInvertMask ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { compositeInvertMask: !node.data.compositeInvertMask })}>
          <span />
        </button>
      </NodeRow>
      <NodeRow label="Mask Blur">
        <div className="color-id-slider">
          <input type="range" min="0" max="24" step="0.5" value={blur} onChange={(event) => onUpdate(node.id, { compositeMaskBlur: event.target.value })} />
          <span>{blur}</span>
        </div>
      </NodeRow>
      <NodeRow label="Expand">
        <div className="color-id-slider">
          <input type="range" min="-12" max="12" step="1" value={expand} onChange={(event) => onUpdate(node.id, { compositeMaskExpand: event.target.value })} />
          <span>{expand}</span>
        </div>
      </NodeRow>
      <NodeRow label="Format">
        <select value={outputFormat} onChange={(event) => onUpdate(node.id, { compositeOutputFormat: event.target.value })}>
          {colorIdMatteVideoOutputOptions.map(([value, label]) => (
            <option key={value} value={value}>
              {label.replace("mask", "video")}
            </option>
          ))}
        </select>
      </NodeRow>
    </>
  );
}

function WanVaceInpaintingControls({ incoming, referenceImagePort, maskVideoPort, settingsOpen, node, onUpdate, onConnectStart, onDisconnectInput, connectedPortKeys }) {
  const referenceImageConnected = Boolean(incoming.referenceImageIn?.length);
  const maskConnected = Boolean(incoming.maskVideoIn?.length);
  const isMaskToVideo = isUtilityWanVaceMaskToVideoModel(node.data.utilityVideoModel);

  return (
    <>
      <NodeRow label="Reference Image" inputPort={settingsOpen ? referenceImagePort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
        <button className={referenceImageConnected ? "connected-field" : ""}>{connectedSummary(incoming.referenceImageIn, "Optional image")}</button>
      </NodeRow>
      <NodeRow label="Mask Video" inputPort={settingsOpen ? maskVideoPort : null} node={node} onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
        <button className={maskConnected ? "connected-field" : ""}>{connectedSummary(incoming.maskVideoIn, "Add mask")}</button>
      </NodeRow>
      <NodeRow label="Negative">
        <textarea value={node.data.wanVaceNegativePrompt || ""} onChange={(event) => onUpdate(node.id, { wanVaceNegativePrompt: event.target.value })} placeholder="Optional negative prompt" />
      </NodeRow>
      <NodeRow label="Resolution">
        <select value={node.data.wanVaceResolution || "720p"} onChange={(event) => onUpdate(node.id, { wanVaceResolution: event.target.value })}>
          {wanVaceResolutionOptions.map((option) => (
            <option key={option} value={option}>
              {option === "auto" ? "Auto" : option}
            </option>
          ))}
        </select>
      </NodeRow>
      <NodeRow label="Aspect">
        <select value={node.data.wanVaceAspectRatio || "auto"} onChange={(event) => onUpdate(node.id, { wanVaceAspectRatio: event.target.value })}>
          {wanVaceAspectRatioOptions.map((option) => (
            <option key={option} value={option}>
              {option === "auto" ? "Auto" : option}
            </option>
          ))}
        </select>
      </NodeRow>
      <NodeRow label="Match Frames">
        <button className={`node-toggle ${node.data.wanVaceMatchInputNumFrames !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { wanVaceMatchInputNumFrames: node.data.wanVaceMatchInputNumFrames === false })}>
          <span />
        </button>
      </NodeRow>
      {node.data.wanVaceMatchInputNumFrames === false && (
        <NodeRow label="Frames">
          <input type="number" min="81" max="100" value={node.data.wanVaceNumFrames || 81} onChange={(event) => onUpdate(node.id, { wanVaceNumFrames: event.target.value })} />
        </NodeRow>
      )}
      <NodeRow label="Match FPS">
        <button className={`node-toggle ${node.data.wanVaceMatchInputFps !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { wanVaceMatchInputFps: node.data.wanVaceMatchInputFps === false })}>
          <span />
        </button>
      </NodeRow>
      {node.data.wanVaceMatchInputFps === false && (
        <NodeRow label="FPS">
          <input type="number" min="5" max="24" value={node.data.wanVaceFps || 16} onChange={(event) => onUpdate(node.id, { wanVaceFps: event.target.value })} />
        </NodeRow>
      )}
      <NodeRow label="Steps">
        <input type="number" min="1" max="60" value={node.data.wanVaceNumInferenceSteps || 30} onChange={(event) => onUpdate(node.id, { wanVaceNumInferenceSteps: event.target.value })} />
      </NodeRow>
      {!isMaskToVideo && (
        <NodeRow label="Guidance">
          <input type="number" min="0" max="20" step="0.1" value={node.data.wanVaceGuidanceScale || 5} onChange={(event) => onUpdate(node.id, { wanVaceGuidanceScale: event.target.value })} />
        </NodeRow>
      )}
      <NodeRow label="Shift">
        <input type="number" min="0" max="20" step="0.1" value={node.data.wanVaceShift || 5} onChange={(event) => onUpdate(node.id, { wanVaceShift: event.target.value })} />
      </NodeRow>
      {!isMaskToVideo && (
        <NodeRow label="Sampler">
          <select value={node.data.wanVaceSampler || "unipc"} onChange={(event) => onUpdate(node.id, { wanVaceSampler: event.target.value })}>
            {wanVaceSamplerOptions.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </NodeRow>
      )}
      <NodeRow label="Prompt Expand">
        <button className={`node-toggle ${node.data.wanVaceEnablePromptExpansion ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { wanVaceEnablePromptExpansion: !node.data.wanVaceEnablePromptExpansion })}>
          <span />
        </button>
      </NodeRow>
      <NodeRow label="Preprocess">
        <button className={`node-toggle ${node.data.wanVacePreprocess ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { wanVacePreprocess: !node.data.wanVacePreprocess })}>
          <span />
        </button>
      </NodeRow>
      {!isMaskToVideo && (
        <NodeRow label="Acceleration">
          <select value={node.data.wanVaceAcceleration || "regular"} onChange={(event) => onUpdate(node.id, { wanVaceAcceleration: event.target.value })}>
            {wanVaceAccelerationOptions.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </NodeRow>
      )}
      <NodeRow label="Safety">
        <button className={`node-toggle ${node.data.wanVaceEnableSafetyChecker !== false ? "enabled" : ""}`} onClick={() => onUpdate(node.id, { wanVaceEnableSafetyChecker: node.data.wanVaceEnableSafetyChecker === false })}>
          <span />
        </button>
      </NodeRow>
      {!isMaskToVideo && (
        <>
          <NodeRow label="Quality">
            <select value={node.data.wanVaceVideoQuality || "high"} onChange={(event) => onUpdate(node.id, { wanVaceVideoQuality: event.target.value })}>
              <option>low</option>
              <option>medium</option>
              <option>high</option>
              <option>maximum</option>
            </select>
          </NodeRow>
          <NodeRow label="Write Mode">
            <select value={node.data.wanVaceVideoWriteMode || "balanced"} onChange={(event) => onUpdate(node.id, { wanVaceVideoWriteMode: event.target.value })}>
              <option>fast</option>
              <option>balanced</option>
              <option>small</option>
            </select>
          </NodeRow>
          <NodeRow label="Interp Frames">
            <input type="number" min="0" step="1" value={node.data.wanVaceNumInterpolatedFrames || 0} onChange={(event) => onUpdate(node.id, { wanVaceNumInterpolatedFrames: event.target.value })} />
          </NodeRow>
        </>
      )}
    </>
  );
}

function ExtractFrameControls({ videoUrl, node, onUpdate }) {
  const videoRef = React.useRef(null);
  const largeVideoRef = React.useRef(null);
  const [duration, setDuration] = React.useState(0);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const selectedTime = Math.max(0, finiteNumber(node.data.extractFrameTime, 0));
  const selectedFormat = node.data.extractFrameFormat === "jpeg" ? "jpeg" : "png";
  const sliderMax = duration ? Math.max(0, duration - 0.01) : Math.max(1, selectedTime);
  const sliderValue = clamp(selectedTime, 0, sliderMax);

  React.useEffect(() => {
    setDuration(0);
    setPickerOpen(false);
  }, [videoUrl]);

  React.useEffect(() => {
    if (!pickerOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") setPickerOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [pickerOpen]);

  React.useEffect(() => {
    syncVideoTime(videoRef.current, selectedTime);
    syncVideoTime(largeVideoRef.current, selectedTime);
  }, [selectedTime, videoUrl, pickerOpen]);

  function syncVideoTime(video, time) {
    if (!video || !Number.isFinite(time)) return;
    const upper = Number.isFinite(video.duration) ? Math.max(0, video.duration - 0.01) : time;
    const nextTime = clamp(time, 0, upper);
    if (Math.abs(video.currentTime - nextTime) > 0.05) {
      try {
        video.currentTime = nextTime;
      } catch {
        // Some browsers reject seeks before metadata is fully available.
      }
    }
  }

  function seekPreviewVideos(time) {
    syncVideoTime(videoRef.current, time);
    syncVideoTime(largeVideoRef.current, time);
  }

  function commitTime(value) {
    const unclampedTime = Math.max(0, Number(value) || 0);
    const boundedTime = duration ? clamp(unclampedTime, 0, Math.max(0, duration - 0.01)) : unclampedTime;
    const nextTime = Math.round(boundedTime * 100) / 100;
    if (Math.abs(nextTime - selectedTime) < 0.005) return;
    onUpdate(node.id, {
      extractFrameTime: String(nextTime),
      error: ""
    });
  }

  function handleLoadedMetadata(event) {
    const video = event.currentTarget;
    const nextDuration = Number.isFinite(video.duration) ? Math.max(0, video.duration) : 0;
    setDuration(nextDuration);
    const clampedTime = nextDuration ? clamp(selectedTime, 0, Math.max(0, nextDuration - 0.01)) : selectedTime;
    if (Math.abs(clampedTime - selectedTime) >= 0.005) {
      commitTime(clampedTime);
    }
    if (clampedTime > 0 && Math.abs(video.currentTime - clampedTime) > 0.05) {
      video.currentTime = clampedTime;
    }
  }

  function handlePreviewOpen(event) {
    event.stopPropagation();
    if (videoUrl) setPickerOpen(true);
  }

  function handlePreviewKeyDown(event) {
    if (!videoUrl || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    setPickerOpen(true);
  }

  function handleTimeInput(event) {
    const nextTime = Math.max(0, Number(event.target.value) || 0);
    commitTime(nextTime);
    seekPreviewVideos(nextTime);
  }

  return (
    <>
      <NodeRow label="Preview">
        <div
          className={`extract-frame-preview ${videoUrl ? "" : "empty"}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={handlePreviewOpen}
          onKeyDown={handlePreviewKeyDown}
          role={videoUrl ? "button" : undefined}
          tabIndex={videoUrl ? 0 : undefined}
          title={videoUrl ? "Open large frame picker" : undefined}
        >
          {videoUrl ? (
            <>
              <video ref={videoRef} src={videoUrl} muted preload="metadata" playsInline onLoadedMetadata={handleLoadedMetadata} />
              <button type="button" className="extract-frame-expand-button" onClick={handlePreviewOpen} title="Open large frame picker" aria-label="Open large frame picker">
                <Maximize2 size={14} />
              </button>
            </>
          ) : (
            <span>No video</span>
          )}
        </div>
      </NodeRow>
      <NodeRow label="Time">
        <div className="extract-frame-time">
          <input type="number" min="0" step="0.01" value={node.data.extractFrameTime ?? 0} onChange={handleTimeInput} />
          <span>{duration ? `/ ${formatFrameTimeDisplay(duration)}` : "sec"}</span>
        </div>
      </NodeRow>
      <NodeRow label="Format">
        <select value={selectedFormat} onChange={(event) => onUpdate(node.id, { extractFrameFormat: event.target.value, error: "" })}>
          <option value="png">PNG</option>
          <option value="jpeg">JPEG</option>
        </select>
      </NodeRow>
      {pickerOpen && videoUrl && (
        <div className="extract-frame-modal" role="dialog" aria-modal="true" aria-label="Extract frame picker" onPointerDown={(event) => event.stopPropagation()}>
          <div className="extract-frame-modal-panel">
            <div className="extract-frame-modal-header">
              <div>
                <strong>Extract Frame</strong>
                <span>{duration ? `${formatFrameTimeDisplay(selectedTime)} / ${formatFrameTimeDisplay(duration)}` : formatFrameTimeDisplay(selectedTime)}</span>
              </div>
              <button type="button" className="color-id-picker-close" onClick={() => setPickerOpen(false)} title="Close picker" aria-label="Close picker">
                <X size={17} />
              </button>
            </div>
            <div className="extract-frame-modal-video">
              <video
                ref={largeVideoRef}
                src={videoUrl}
                controls
                muted
                preload="metadata"
                playsInline
                onLoadedMetadata={handleLoadedMetadata}
                onSeeked={(event) => commitTime(event.currentTarget.currentTime)}
                onTimeUpdate={(event) => commitTime(event.currentTarget.currentTime)}
              />
            </div>
            <div className="extract-frame-modal-controls">
              <span>Time</span>
              <input type="range" min="0" max={sliderMax} step="0.01" value={sliderValue} onChange={handleTimeInput} />
              <input type="number" min="0" step="0.01" value={node.data.extractFrameTime ?? 0} onChange={handleTimeInput} />
              <strong>{duration ? `/ ${formatFrameTimeDisplay(duration)}` : "sec"}</strong>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function formatFrameTimeDisplay(value) {
  const seconds = Math.max(0, Number(value) || 0);
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds - minutes * 60;
  if (minutes > 0) return `${minutes}:${remainder.toFixed(2).padStart(5, "0")}`;
  return `${remainder.toFixed(2)}s`;
}

function getNodeConfig(type) {
  return nodeConfigs[type];
}

// Dynamic port overrides are applied by the per-node port definition helpers.
const nodeConfigs = createNodeConfigs();
function createNodeConfigs() {
  return {
    batch: { icon: ListOrdered, input: [], output: [] },
    imageEditor: { icon: Pencil, input: [{ id: "imageIn", label: "Images", color: portColors.image }], output: [{ id: "imageOut", label: "Image output", color: portColors.image }] },
    vector: { icon: PenTool, input: [{ id: "promptIn", label: "Design brief", color: portColors.prompt }, { id: "imageIn", label: "Images", color: portColors.image }, { id: "transferIn", label: "Mood Board", color: portColors.transfer }], output: [{ id: "imageOut", label: "Selected design", color: portColors.image }] },
    cameraCoverage: { icon: Camera, input: [{ id: "imageIn", label: "Master image", color: portColors.image }], output: [{ id: "imageOut", label: "Selected shot", color: portColors.image }] },
    output: { icon: FolderOutput, input: [{ id: "mediaIn", label: "Media", color: portColors.preview }], output: [] },
    editor: {
      icon: PanelsTopLeft,
      input: [{ id: "videoIn", label: "Video", color: portColors.video }, { id: "audioIn", label: "Audio", color: portColors.audio }],
      output: [{ id: "videoOut", label: "Output", color: portColors.video }]
    },
    myNewt: {
      icon: NewtIcon,
      input: [
        { id: "imageIn", label: "Images", color: portColors.image },
        { id: "videoIn", label: "Videos", color: portColors.video },
        { id: "audioIn", label: "Audio", color: portColors.audio },
        { id: "characterIn", label: "Character", color: portColors.character },
        { id: "transferIn", label: "Mood Board", color: portColors.transfer }
      ], output: []
    },
    plainText: {
      icon: Type,
      input: [],
      output: [{ id: "promptOut", label: "Prompt", color: portColors.prompt }]
    },
    text: {
      icon: MessageSquareText,
      input: [
        { id: "textIn", label: "Text", color: portColors.prompt },
        { id: "imageIn", label: "Image", color: portColors.image },
        { id: "videoIn", label: "Video", color: portColors.video }
      ],
      output: [{ id: "promptOut", label: "Prompt", color: portColors.prompt }]
    },
    skillDirector: {
      icon: Megaphone,
      input: [
        { id: "characterIn", label: "Character", color: portColors.character },
        { id: "locationIn", label: "Location", color: portColors.image },
        { id: "imageIn", label: "Props", color: portColors.image },
        { id: "styleIn", label: "Mood Board", color: portColors.transfer },
        { id: "referenceVideoIn", label: "Video", color: portColors.video },
        { id: "musicIn", label: "Music", color: portColors.audio }
      ],
      output: [{ id: "directorOut", label: "Director", color: portColors.director }]
    },
    image: {
      icon: FileImage,
      input: [],
      output: [{ id: "imageOut", label: "Image", color: portColors.image }]
    },
    character: {
      icon: UserRound,
      input: [],
      output: [{ id: "characterOut", label: "Character", color: portColors.character }]
    },
    camera: {
      icon: Camera,
      input: [],
      output: [{ id: "cameraOut", label: "Camera", color: portColors.camera }]
    },
    frameIt: {
      icon: PersonStanding,
      input: [],
      output: [{ id: "imageOut", label: "Frame", color: portColors.image }]
    },
    style: {
      icon: Palette,
      input: [],
      output: [{ id: "styleOut", label: "Style", color: portColors.style }]
    },
    transfer: {
      icon: Compass,
      input: [],
      output: [{ id: "transferOut", label: moodBoardOutputFileName, color: portColors.transfer }]
    },
    utility: {
      icon: Wrench,
      input: [
        { id: "imageIn", label: "Image", color: portColors.image },
        { id: "promptIn", label: "Prompt", color: portColors.prompt },
        { id: "referenceImageIn", label: "Reference Image", color: portColors.image },
        { id: "referenceVideoIn", label: "Control Video", color: portColors.video },
        { id: "maskVideoIn", label: "Mask Video", color: portColors.video },
        { id: "canvasVideoIn", label: "Canvas Video", color: portColors.video },
        ...model3DViewInputs.map((input) => ({ id: input.id, label: input.label, color: portColors.image }))
      ],
      output: [{ id: "utilityOut", label: "Output", color: portColors.image }]
    },
    video: {
      icon: Video,
      input: [],
      output: [{ id: "videoOut", label: "Video", color: portColors.video }]
    },
    audio: {
      icon: FileAudio,
      input: [],
      output: [{ id: "audioOut", label: "Audio", color: portColors.audio }]
    },
    audioModel: {
      icon: Volume2,
      input: [{ id: "promptIn", label: "Prompt", color: portColors.prompt }, { id: "audioIn", label: "Audio", color: portColors.audio }],
      output: [{ id: "audioOut", label: "Audio", color: portColors.audio }]
    },
    preview: {
      icon: MonitorPlay,
      input: [{ id: "sourceIn", label: "Source", color: portColors.preview }],
      output: []
    },
    autoAspect: {
      icon: Maximize2,
      input: [{ id: "imageIn", label: "Image", color: portColors.image }],
      output: []
    },
    coverage: {
      icon: Aperture,
      input: [{ id: "imageIn", label: "Image", color: portColors.image }],
      output: [{ id: "imageOut", label: "Coverage", color: portColors.image }]
    },
    explore: {
      icon: Compass,
      input: [{ id: "promptIn", label: "Brief", color: portColors.prompt }, { id: "imageIn", label: "Image / Product", color: portColors.image },
        { id: "characterIn", label: "Character", color: portColors.character }, { id: "transferIn", label: "Mood Board", color: portColors.transfer },
        { id: "cameraIn", label: "Camera", color: portColors.camera }],
      output: [{ id: "imageOut", label: "Images output", color: portColors.image }]
    },
    storyboard: {
      icon: Clapperboard,
      input: [
        { id: "sceneDescriptionIn", label: "Scene Description", color: portColors.prompt },
        { id: "sceneReferenceIn", label: "Location", color: portColors.image },
        { id: "propsIn", label: "Props", color: portColors.image },
        { id: "styleIn", label: "Style", color: portColors.style },
        { id: "transferIn", label: "Mood Board", color: portColors.transfer },
        { id: "characterIn", label: "Character", color: portColors.character }
      ],
      output: [{ id: storyboardBoardOutputPortId, label: "Storyboard", color: portColors.image }]
    },
    model3d: {
      icon: Box,
      input: model3DViewInputs.map((input) => ({ id: input.id, label: input.label, color: portColors.image })),
      output: [{ id: "modelOut", label: "3D", color: portColors.model3d }]
    },
    imageModel: {
      icon: ImagePlus,
      input: [
        { id: "promptIn", label: "Prompt", color: portColors.prompt },
        { id: "imagePromptIn", label: "Image Prompt", color: portColors.image },
        { id: "cameraIn", label: "Camera", color: portColors.camera },
        { id: "styleIn", label: "Style", color: portColors.style },
        { id: "transferIn", label: "Mood Board", color: portColors.transfer },
        { id: "characterIn", label: "Character", color: portColors.character }
      ],
      output: [{ id: "imageOut", label: "Image", color: portColors.image }]
    },
    videoModel: {
      icon: Film,
      input: [
        { id: "promptIn", label: "Prompt", color: portColors.prompt },
        { id: "directorIn", label: "Director", color: portColors.director },
        { id: "startFrameIn", label: "Start Frame", color: portColors.image },
        { id: "endFrameIn", label: "End Frame", color: portColors.image },
        { id: "referenceImageIn", label: "Reference Image", color: portColors.image },
        { id: "referenceVideoIn", label: "Reference Video", color: portColors.video },
        { id: "referenceAudioIn", label: "Reference Audio", color: portColors.audio },
        { id: "characterIn", label: "Character", color: portColors.character }
      ],
      output: [{ id: "videoOut", label: "Video", color: portColors.video }]
    }
  };
}

function createDefaultNodeData(type, label) {
  const title = label;
  if (type === "batch") return { title, batchSlots: [] };
  if (type === "output") return normalizeOutputData({ title });
  if (type === "editor") return { title, editorTimeline: createEditorTimeline(), editorNodeWidth: 1100, editorZoom: 48, editorPlayhead: 0, editorStills: [], resultItems: [], resultUrl: "", resultType: "video" };
  if (type === "myNewt") return { title: nodeTypeLabel(type), ...myNewtDefaults };
  if (type === "audioModel") return { title, ...audioModelDefaults };

  if (type === "plainText") return { title, text: "" };
  if (type === "text") return { title, text: "", assistantVersion: 1, assistantConversation: [], assistantImages: [] };
  if (type === "skillDirector") {
    const directorData = {
      title,
      sceneName: "Scene 1",
      sceneOverview: "",
      text: "",
      ...filmDirectorNewSceneSetup,
      skillDirectorVisualStyle: false,
      skillDirectorFreedom: "balanced",
      skillDirectorContinue: false,
      skillDirectorLockedEnding: "",
      skillDirectorLockedApproach: "cinematic",
      skillDirectorReferenceVideoOptions: normalizeFilmDirectorReferenceVideoOptions(),
      skillDirectorReferenceVideoAnalysis: "",
      skillDirectorReferenceVideoAnalysisSource: "",
      skillDirectorReferenceVideoBlueprint: normalizeFilmDirectorReferenceVideoBlueprint(),
      skillDirectorLockedReferenceVideoSignature: "",
      styleDirection: "",
      motionBrief: "",
      motionDirection: "",
      shotList: "",
      shotListNotes: "",
      skillDirectorShotListSourceSignature: "",
      skillDirectorLockedStyleInputSignature: "",
      skillDirectorLockedAssetInputSignature: "",
      skillDirectorLockedInputManifest: [],
      skillDirectorLockedInputManifestInitialized: false,
      resultText: "",
      skillDirectorOutputStale: false,
      skillDirectorLocks: {
        setup: false,
        style: false,
        motion: false,
        scene: false,
        shotList: false
      },
      skillDirectorStaleStages: {},
      skillDirectorCollapsed: {
        setup: false,
        style: false,
        motion: false,
        scene: false,
        shotList: false
      },
      skillDirectorBuilt: false,
      skillDirectorRebuildAfterShotList: false,
      skillDirectorRebuildAfterStyle: false,
      skillDirectorRefreshAfterStyle: "",
      skillDirectorRefreshShotListAfterMotion: false,
      skillDirectorAction: "",
      skillDirectorQueuedAction: "",
      skillDirectorQueueId: "",
      skillPreviewOpen: false,
      skillReferenceNotes: {},
      skillDirectorRevisionOpen: false,
      skillDirectorRevisionNotes: "",
      skillDirectorLastRevisionSummary: "",
      skillDirectorRevisionHistory: [],
      skillDirectorRevisionSelectedId: ""
    };
    const sceneState = normalizeFilmDirectorScenes({
      ...directorData,
      shotCount: directorData.skillShotCount,
      durationSeconds: directorData.skillDurationSeconds
    });
    return {
      ...directorData,
      skillDirectorScenes: sceneState.scenes,
      skillDirectorActiveSceneId: sceneState.activeId
    };
  }
  if (type === "image" || type === "video" || type === "audio") return { title };
  if (type === "preview") return { title, previewScale: 1, previewItemIndex: 0, previewTab: "preview", previewLayoutItems: [] };
  if (type === "autoAspect") {
    return {
      title,
      selectedAspectRatios: autoAspectDefaultRatios,
      autoAspectResults: [],
      model: imageModelNames.openAiImage2,
      resolution: "2K",
      removeTextGraphics: false,
      advancedOpen: false
    };
  }
  if (type === "explore") return { title, ...exploreDefaults() };
  if (type === "cameraCoverage") return { title, ...cameraCoverageDefaults() };
  if (type === "vector") return { title, ...vectorDefaults() };
  if (type === "imageEditor") return { title, ...imageEditorDefaults() };
  if (type === "coverage") {
    return {
      title,
      model: coverageImageDefaultModel,
      coverageMethod: "Standard",
      resolution: "2K",
      quality: openAiImage2Quality,
      coverageResults: [],
      resultItems: [],
      resultUrl: "",
      selectedResultIndex: 0
    };
  }
  if (type === "storyboard") {
    return {
      title,
      storyboardTab: "setup",
      sceneName: "Scene 1",
      sceneDescription: "",
      storyboardNotes: "",
      storyboardAutoQc: true,
      storyboardQcMode: "balanced",
      storyboardApproach: "Shot List",
      storyboardCameraPersonality: "Expressive",
      storyboardPacing: "Balanced",
      storyboardTargetDuration: "",
      storyboardContinuity: null,
      storyboardSelectedFrameIds: [],
      storyboardRevisionInstruction: "",
      frameCount: "Auto",
      model: storyboardImageDefaultModel,
      quality: "high",
      aspectRatio: storyboardDefaultAspectRatio,
      resolution: storyboardDefaultResolution,
      useStoryboardStyle: true,
      useMoodBoard: true,
      useInternalStoryboardCharacters: true,
      storyboardStylePreset: "None",
      storyboardMoodBoardUrl: storyboardDefaultMoodBoardUrl,
      storyboardMoodBoardFileName: storyboardMoodBoardLabel,
      storyboardCharacters: [],
      storyboardAnalysis: "",
      storyboardPlanSceneDescription: "",
      storyboardFrames: defaultStoryboardFrames(1),
      selectedFrameId: "",
      storyboardScale: 1,
      storyboardBoardUrl: "",
      storyboardBoardSource: "",
      storyboardBoardError: "",
      storyboardBoardErrorSource: "",
      storyboardBoardFileName: "",
      storyboardBoardStoredFileName: "",
      storyboardBoardMimeType: "",
      storyboardBoardFrames: [],
      storyboardBoardVersion: 0,
      settingsOpen: true
    };
  }
  if (type === "model3d") {
    return {
      title,
      model: model3DNames.hunyuanPro,
      generateType: "Normal",
      enablePbr: false,
      faceCount: 500000,
      resultType: "model3d",
      settingsOpen: false
    };
  }
  if (type === "frameIt") {
    const frameItScene = defaultFrameItScene();
    return {
      title,
      frameItScene,
      frameItSelectedFigureId: frameItScene.figures[0]?.id || "",
      frameItSelectedJoint: "upperBodyRot",
      frameItTool: "rotate",
      frameItAspectRatio: "16:9",
      frameItShowFloor: true,
      frameItShowGrid: true,
      frameItShowGuides: true,
      frameItUseLimits: true,
      frameItSavedPoses: [],
      frameItSelectedPoseId: defaultFrameItPoseId,
      frameItViewMode: "shot",
      frameItShotPreset: "medium",
      frameItShowShotLabel: false,
      frameItCreateMode: "image",
      frameItImageModel: imageModelNames.openAiImage2,
      frameItVideoModel: videoDefaultModel,
      frameItPrompt: "",
      frameItSubjectPrompt: "",
      frameItEnvironmentPrompt: "",
      frameItStylePrompt: "",
      frameItCharacterSheet: true,
      frameItEnvironmentSheet: true,
      frameItCameraMotion: "Static",
      frameItDuration: "5 seconds",
      frameItImageResolution: "2K",
      frameItVideoResolution: "720p",
      frameItGeneratedItems: [],
      frameItScale: 1
    };
  }
  if (type === "character") {
    return {
      title,
      characterName: "",
      characterPhysicalDetails: "",
      characterPortrait: null,
      characterWardrobes: [],
      activeWardrobeId: "",
      characterReferenceNotes: "",
      characterTraits: [],
      customCharacterTraits: "",
      characterSheetModel: characterSheetDefaultModel,
      cinematicCharacterSheet: false,
      nonHumanCharacter: false,
      autoWardrobe: false,
      cuVideoGeneration: false,
      useCustomCharacterSheet: false,
      customCharacterSheet: null,
      characterCustomSheets: [],
      activeCharacterSheetId: "",
      characterVoices: [],
      characterVoiceReferenceOnly: false,
      activeVoiceId: "",
      characterTab: "build",
      activated: false,
      locked: false,
      compiledWardrobeUrl: "",
      compiledTraitPrompt: "",
      compiledVoicePrompt: "",
      characterBaseSheet: null,
      characterBaseSignature: "",
      characterBaseVideoSheet: null,
      characterBaseVideoSignature: "",
      characterSheetVariants: [],
      characterSheetPreviewKind: "image",
      characterBatchProgress: null,
      characterVariantNotice: ""
    };
  }
  if (type === "camera") {
    return {
      title,
      shotPreset: "None",
      lensPreset: "None",
      typePreset: "None"
    };
  }
  if (type === "transfer") {
    return {
      title: title === "Transfer" ? "Mood Board" : title,
      transferImages: [],
      activated: false,
      locked: false,
      moodBoardScale: 1,
      hiddenPrompt: transferPromptSuffix
    };
  }
  if (type === "utility") {
    return {
      title,
      utilityMode: "video",
      model: videoModelNames.wanFunControl,
      utilityImageModel: utilityImageModelNames.dwpose,
      utilityVideoModel: utilityVideoModelNames.wanFunControl,
      selectedAspectRatios: autoAspectDefaultRatios,
      autoAspectResults: [],
      autoAspectModel: imageModelNames.openAiImage2,
      autoAspectResolution: "2K",
      removeTextGraphics: false,
      stillFrameTime: 0,
      ...qwenCameraDefaults,
      dwposeDrawMode: "body-pose",
      patinaMaps: patinaMapOptions.map((option) => option.id),
      patinaOutputFormat: "png",
      patinaSeed: "",
      colorIdMatteColor: null,
      colorIdMatteTolerance: 0,
      colorIdMatteSampleRadius: 0,
      colorIdMatteInvert: false,
      colorIdMatteName: "",
      colorIdMatteItems: [],
      colorIdMattePreviewMode: "overlay",
      colorIdMatteBlur: 0,
      colorIdMatteExpand: 0,
      colorIdMatteStartTime: "",
      colorIdMatteEndTime: "",
      colorIdMatteOutputFormat: "mp4",
      compositeInvertMask: false,
      compositeMaskBlur: 0,
      compositeMaskExpand: 0,
      compositeOutputFormat: "mp4",
      wanVaceNegativePrompt: "",
      wanVaceMatchInputNumFrames: true,
      wanVaceNumFrames: 81,
      wanVaceMatchInputFps: true,
      wanVaceFps: 16,
      wanVaceResolution: "720p",
      wanVaceAspectRatio: "auto",
      wanVaceNumInferenceSteps: 30,
      wanVaceGuidanceScale: 5,
      wanVaceSampler: "unipc",
      wanVaceShift: 5,
      wanVaceEnableSafetyChecker: true,
      wanVaceEnablePromptExpansion: false,
      wanVacePreprocess: false,
      wanVaceAcceleration: "regular",
      wanVaceVideoQuality: "high",
      wanVaceVideoWriteMode: "balanced",
      wanVaceNumInterpolatedFrames: 0,
      sam3VideoDetectionThreshold: 0.5,
      prompt: "",
      batchCount: "1",
      preprocessVideo: true,
      preprocessType: "depth",
      matchInputNumFrames: true,
      numFrames: 81,
      matchInputFps: true,
      fps: 16,
      rifeNumFrames: 1,
      rifeUseSceneDetection: true,
      rifeUseCalculatedFps: true,
      rifeFps: 24,
      rifeLoop: false,
      bytedanceUpscalerTargetResolution: "1080p",
      bytedanceUpscalerTargetFps: "30fps",
      bytedanceUpscalerPreset: "general",
      bytedanceUpscalerTier: "standard",
      bytedanceUpscalerFidelity: "high",
      bytedanceUpscalerScaleRatio: "",
      topazUpscalerModel: "Proteus",
      topazUpscalerFactor: 2,
      topazUpscalerTargetFps: "source",
      topazUpscalerBillingTier: "auto",
      topazUpscalerH264Output: false,
      topazUpscalerCompression: "",
      topazUpscalerNoise: "",
      topazUpscalerHalo: "",
      topazUpscalerGrain: "",
      topazUpscalerRecoverDetail: "",
      numInferenceSteps: 27,
      guidanceScale: 6,
      shift: 5,
      seed: ""
    };
  }
  if (type === "style") {
    return {
      title,
      stylePreset: "None",
      gradePreset: "None",
      styleGradeVersion: 1,
      precisePalette: { colors: [], rgbText: "", picker: "#ddc631", error: "" },
      customPaletteRgbText: "",
      customPalettePicker: "#ddc631",
      customPaletteColors: [],
      customPalettePreviewUrl: "",
      customPaletteSourceName: "",
      customPaletteStatus: "",
      customPaletteError: ""
    };
  }
  if (type === "imageModel") {
    return {
      title,
      model: imageModelNames.nanoBananaPro,
      prompt: "",
      aspectRatio: "16:9",
      resolution: "2K",
      quality: openAiImage2Quality,
      batchCount: "1",
      settingsOpen: true
    };
  }

  return {
    title,
    model: videoDefaultModel,
    prompt: "",
    duration: "15 seconds",
    resolution: "720p",
    aspectRatio: "16:9 (Landscape)",
    generateAudio: true,
    seed: "",
    batchCount: "1",
    settingsOpen: true
  };
}

function imageModelRunIssue(model, incoming = {}, provider = "fal", data = {}) {
  if (isNanoBanana3Model(model) && !["fal", "krea"].includes(provider)) return "Enable Fal or Krea in Settings for Nano Banana 3. Atlas Cloud support is not yet verified.";
  if (isNanoBanana3Model(model) && data.aspectRatio && !imageModelAspectRatioOptions(model, provider).includes(data.aspectRatio)) return "Choose a supported Nano Banana 3 aspect ratio.";
  if (isSeedream55Model(model) && !["fal", "atlas"].includes(provider)) return "Enable Fal or Atlas Cloud in Settings for Seedream 5.5. Krea does not currently offer it.";
  if (isSeedream55Model(model) && data.aspectRatio && !imageModelAspectRatioOptions(model, provider).includes(data.aspectRatio)) return "Choose a supported Seedream 5.5 aspect ratio for the enabled provider.";
  if (isOpenAiImage26Model(model) && !["fal", "krea", "atlas"].includes(provider)) return "Enable Fal, Krea or Atlas Cloud in Settings for GPT Image 2.6.";
  return "";
}

function imageModelSelectionPatch(data = {}, model, provider = "fal") {
  model = migrateNanoBananaModel(migrateSeedreamModel(migrateOpenAiImageModel(model)));
  return {
    model,
    aspectRatio: normalizeImageModelAspectRatio(data.aspectRatio, model),
    resolution: normalizeImageModelResolutionForModel(data.resolution, model),
    quality: isOpenAiImage26Model(model) ? normalizeOpenAiImage26Quality(data.quality, provider) : normalizeOpenAiImage2Quality(data.quality),
    background: normalizeOpenAiImage26Background(data.background),
    batchCount: data.batchCount || "1",
    ...(isOpenAiImage26Model(model) && provider === "krea" ? openAiImage26KreaSelection({ ...data, model }) : {})
  };
}

function normalizeModel3DGenerateType(value) {
  return value === "Geometry" ? "Geometry" : "Normal";
}

function model3DFaceCount(value) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return 500000;
  return Math.min(1500000, Math.max(40000, number));
}

function model3DInputPortIds() {
  return model3DViewInputs.map((input) => input.id);
}

function isModel3DImageInputPort(portId) {
  return model3DInputPortIds().includes(portId) || portId === "imageIn";
}

function imageModelAspectRatioOptions(model, provider = "fal") {
  if (isNanoBanana3Model(model)) return [imageModelAutoAspectRatio, ...nanoBanana3Ratios(provider)];
  if (isSeedream55Model(model)) return [imageModelAutoAspectRatio, ...seedream55Ratios(provider)];
  if (isOpenAiImage26Model(model) && provider === "krea") return [imageModelAutoAspectRatio, ...openAiImage26KreaAspectRatios];
  return [imageModelAutoAspectRatio, ...imageModelSupportedAspectRatios(model)];
}

function imageModelSupportedAspectRatios(model) {
  if (isNanoBanana3Model(model)) return nanoBanana3AspectRatios;
  if (isSeedream55Model(model)) return seedream55AspectRatios;
  return isOpenAiImageModel(model) ? openAiImageAspectRatios : nanoImageAspectRatios;
}

function normalizeImageModelAspectRatio(value, model) {
  if (isAutoImageAspectRatio(value)) return imageModelAutoAspectRatio;
  const ratio = extractAspectRatio(value);
  return imageModelSupportedAspectRatios(model).includes(ratio) ? ratio : "16:9";
}

function isAutoImageAspectRatio(value) {
  return String(value || "").toLowerCase() === "auto";
}

function isOpenAiImageModel(model) {
  return String(model || "").toLowerCase().includes("openai");
}

function formatOpenAiImage2Quality(value) {
  if (value === "auto") return "Auto";
  if (value === "xhigh") return "Extra High";
  if (value === "max") return "Maximum";
  const quality = normalizeOpenAiImage2Quality(value);
  if (quality === "low") return "Low (Economy)";
  if (quality === "medium") return "Medium (Draft)";
  return "High (Professional)";
}

function imagePromptInputConnectionsForModel(model, incoming = {}) {
  return incoming.imagePromptIn || [];
}

function imageInstructionSourcesForModel(model, incoming = {}) {
  return [
    ...(incoming.imagePromptIn || []),
    ...(incoming.cameraIn || []),
    ...(incoming.characterIn || []),
    ...(incoming.styleIn || []),
    ...(incoming.transferIn || [])
  ];
}

function imageReferenceConnectionsForModel(model, incoming = {}) {
  return [
    ...(incoming.imagePromptIn || []),
    ...(incoming.characterIn || []),
    ...(incoming.transferIn || []),
    ...(incoming.styleIn || []).filter(({ source }) => activeFilmStillGrade(source.data))
  ];
}

function isWanFunControlModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("wan fun") || normalized.includes("wan-fun") || normalized === "wan";
}

function videoModelSupportsCharacterInput(model) {
  return !isSam3VideoModel(model);
}

function isVideoModelUnsupportedCharacterInput(node, portId) {
  return node?.type === "videoModel" && portId === "characterIn" && !videoModelSupportsCharacterInput(node.data?.model);
}

function isVideoModelUnsupportedInput(node, portId) {
  if (isVideoModelUnsupportedCharacterInput(node, portId)) return true;
  return node?.type === "videoModel" && portId === "directorIn" && !videoModelSupportsFilmDirector(node.data?.model);
}

function videoModelUnsupportedInputMessage(model, portId) {
  if (portId === "directorIn" && !videoModelSupportsFilmDirector(model)) {
    return "Director is available only for Seedance 2.0, Seedance 2.5, HappyWan and HappyWan Prime.";
  }
  return videoModelUnsupportedCharacterMessage(model);
}

function videoModelUnsupportedCharacterMessage() {
  return "This video model does not support Character inputs.";
}

function videoModelSelectionPatch(data = {}, model) {
  if (isHappyWanModel(model)) {
    return { model, seedanceTask: "reference", seedanceDraft: false,
      duration: isHappyWanModel(data.model) && happyWanDurationOptions.includes(data.duration) ? data.duration : "5 seconds",
      resolution: isHappyWanModel(data.model) && happyWanResolutionOptions.includes(data.resolution) ? data.resolution : "1080p",
      aspectRatio: isHappyWanModel(data.model) && happyWanAspectRatioOptions.includes(data.aspectRatio) ? data.aspectRatio : "16:9",
      generateAudio: data.generateAudio !== false };
  }
  if (isSeedance25Model(model)) {
    return {
      model,
      seedanceTask: isSeedance25Model(data.model) && data.seedanceTask === "edit" ? "edit" : "reference",
      seedanceDraft: isSeedance25Model(data.model) && data.seedanceDraft === true,
      duration: isSeedance25Model(data.model) && seedance25DurationOptions.includes(data.duration) ? data.duration : "15 seconds",
      resolution: isSeedance25Model(data.model) && seedance25ResolutionOptions.includes(data.resolution) ? data.resolution : "720p",
      aspectRatio: isSeedance25Model(data.model) && seedance25AspectRatioOptions.includes(data.aspectRatio) ? data.aspectRatio : "16:9 (Landscape)",
      generateAudio: data.generateAudio !== false
    };
  }

  return {
    model,
    duration: seedanceVideoDurationOptions.includes(data.duration) ? data.duration : "15 seconds",
    resolution: seedanceVideoResolutionOptions.includes(data.resolution) ? data.resolution : "720p",
    aspectRatio: seedanceVideoAspectRatioOptions.includes(data.aspectRatio) ? data.aspectRatio : "16:9 (Landscape)",
    generateAudio: data.generateAudio !== false
  };
}

function normalizeImageModelResolution(value) {
  return imageResolutionOptions.includes(value) ? value : "2K";
}

function imageModelResolutionOptions(model, provider = "fal") {
  if (isNanoBanana3Model(model)) return nanoBanana3ResolutionOptions;
  if (isSeedream55Model(model)) return seedream55ResolutionOptions;
  if (isOpenAiImage26Model(model) && provider === "krea") return openAiImage26KreaResolutionOptions;
  return imageResolutionOptions;
}

function normalizeImageModelResolutionForModel(value, model) {
  const options = imageModelResolutionOptions(model);
  return normalizeChoice(String(value || options[0]).toUpperCase(), options, options[0]);
}

function normalizeAutoAspectModel(value) {
  value = migrateNanoBananaModel(migrateSeedreamModel(migrateOpenAiImageModel(value)));
  return autoAspectModelOptions.includes(value) ? value : imageModelNames.openAiImage2;
}

function isSam3ImageModel(model) {
  if (!sam3SegmentationModelsEnabled) return false;
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("sam") && normalized.includes("image");
}

function isSam3VideoModel(model) {
  if (!sam3SegmentationModelsEnabled) return false;
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("sam") && normalized.includes("video");
}

function isDepthAnythingModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("depth") || normalized.includes("anything");
}

function isPatinaModel(model) {
  return String(model || "").toLowerCase().includes("patina");
}

function isUtilityColorIdMatteModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("color") && normalized.includes("matte");
}

function isUtilityAutoAspectModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("auto") && normalized.includes("aspect");
}

function isUtilityFrameItModel(model) {
  return String(model || "").toLowerCase().replace(/[^a-z0-9]/g, "") === "frameit";
}

function isUtilityModel3DModel(model) {
  const normalized = String(model || "").trim().toLowerCase();
  return normalized === "3d" || normalized === "model3d";
}

function isFrameItNode(node) {
  return node?.type === "frameIt" || (
    node?.type === "utility" && utilityMode(node) === "image" && isUtilityFrameItModel(node.data?.utilityImageModel)
  );
}

function isModel3DNode(node) {
  return node?.type === "model3d" || (
    node?.type === "utility" && utilityMode(node) === "image" && isUtilityModel3DModel(node.data?.utilityImageModel)
  );
}

function isAutoAspectNode(node) {
  return node?.type === "autoAspect" || (
    node?.type === "utility" && utilityMode(node) === "image" && isUtilityAutoAspectModel(node.data?.utilityImageModel)
  );
}

function isUtilityQwenCameraEditModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("qwen") && normalized.includes("camera");
}

function isUtilityCompositeVideoModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("composite");
}

function isUtilityWanVaceMaskToVideoModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("vace") && normalized.includes("mask");
}

function isUtilityWanVaceInpaintingModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("vace") && normalized.includes("inpaint");
}

function isUtilityStillFrameModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("still") || normalized.includes("frame");
}

function isUtilitySam3ImageModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("sam") && normalized.includes("image");
}

function isUtilitySam3VideoModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("sam") && normalized.includes("video");
}

function isUtilityBirefnetImageModel(model) {
  return String(model || "").toLowerCase().includes("birefnet");
}

function isUtilityBirefnetVideoModel(model) {
  return String(model || "").toLowerCase().includes("birefnet");
}

function isUtilityRifeVideoModel(model) {
  return String(model || "").toLowerCase().includes("rife");
}

function isUtilityExtractFrameVideoModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("extract") || normalized.includes("current frame") || normalized.includes("video frame");
}

function isUtilityBytedanceUpscalerModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("bytedance") && normalized.includes("upscal");
}

function isUtilityTopazUpscalerModel(model) {
  return String(model || "").toLowerCase().includes("topaz");
}

function isUtilityVideoUpscalerModel(model) {
  return isUtilityBytedanceUpscalerModel(model) || isUtilityTopazUpscalerModel(model);
}

function isUtilityVoidVideoModel(model) {
  const normalized = String(model || "").toLowerCase();
  return normalized.includes("void") || (normalized.includes("inpaint") && !normalized.includes("vace") && !normalized.includes("wan"));
}

function utilityMode(node) {
  return node?.data?.utilityMode === "image" ? "image" : "video";
}

function utilityOutputType(node) {
  if (isReframeNode(node)) return "image";
  if (utilityMode(node) === "video" && isUtilityExtractFrameVideoModel(node?.data?.utilityVideoModel)) return "image";
  if (utilityMode(node) === "image" && isUtilityModel3DModel(node?.data?.utilityImageModel)) return "model3d";
  return utilityMode(node);
}

function utilityResultType(node) {
  if (isModel3DNode(node)) return "model3d";
  return node?.data?.resultType || utilityMode(node);
}

function utilityInputPortIds(mode, imageModel = utilityImageModelNames.dwpose, videoModel = utilityVideoModelNames.wanFunControl) {
  if (mode === "image") {
    if (isUtilityFrameItModel(imageModel)) return [];
    if (isUtilityModel3DModel(imageModel)) return model3DViewInputs.map((input) => input.id);
    if (isUtilityStillFrameModel(imageModel)) return ["referenceVideoIn"];
    if (isUtilityQwenCameraEditModel(imageModel)) return ["imageIn"];
    return isUtilitySam3ImageModel(imageModel) ? ["promptIn", "imageIn"] : ["imageIn"];
  }

  if (isReframeTool(videoModel)) return ["imageIn"];
  if (videoModel === videoOutpaintModelName) return ["promptIn", "referenceImageIn", "referenceVideoIn", "canvasVideoIn"];
  if (isUtilityBirefnetVideoModel(videoModel)) return ["referenceVideoIn"];
  if (isUtilityRifeVideoModel(videoModel)) return ["referenceVideoIn"];
  if (isUtilityExtractFrameVideoModel(videoModel)) return ["referenceVideoIn"];
  if (isUtilityColorIdMatteModel(videoModel)) return ["referenceVideoIn"];
  if (isUtilityCompositeVideoModel(videoModel)) return ["referenceVideoIn", "maskVideoIn"];
  if (isUtilityWanVaceMaskToVideoModel(videoModel)) return ["promptIn", "referenceImageIn", "referenceVideoIn", "maskVideoIn"];
  if (isUtilityWanVaceInpaintingModel(videoModel)) return ["promptIn", "referenceImageIn", "referenceVideoIn", "maskVideoIn"];
  if (isUtilityVideoUpscalerModel(videoModel)) return ["referenceVideoIn"];
  if (isUtilityVoidVideoModel(videoModel)) return ["promptIn", "referenceVideoIn", "maskVideoIn"];
  return isUtilitySam3VideoModel(videoModel) ? ["promptIn", "referenceVideoIn"] : ["promptIn", "referenceImageIn", "referenceVideoIn"];
}

function normalizedUtilityImageModelName(model) {
  const normalized = String(model || "").toLowerCase();
  if (normalized === "layers") return utilityImageModelNames.layers;
  if (isUtilityCoverageModel(normalized)) return utilityImageModelNames.coverage;
  if (isUtilityAutoAspectModel(normalized)) return utilityImageModelNames.autoAspect;
  if (isUtilityFrameItModel(normalized)) return utilityImageModelNames.frameIt;
  if (isUtilityModel3DModel(normalized)) return utilityImageModelNames.model3d;
  if (normalized.includes("color") && normalized.includes("matte")) return utilityImageModelNames.colorIdMatte;
  if (isUtilityQwenCameraEditModel(normalized)) return utilityImageModelNames.qwenCameraEdit;
  if (normalized.includes("still") || normalized.includes("frame")) return utilityImageModelNames.stillFrame;
  if (normalized.includes("sam") && normalized.includes("image")) return utilityImageModelNames.sam3Image;
  if (normalized.includes("birefnet")) return utilityImageModelNames.birefnetImage;
  if (normalized.includes("depth") || normalized.includes("anything")) return utilityImageModelNames.depthAnything;
  if (normalized.includes("patina")) return utilityImageModelNames.patina;
  return utilityImageModelNames.dwpose;
}

function normalizedUtilityVideoModelName(model) {
  const normalized = String(model || "").toLowerCase();
  if (isReframeTool(model)) return utilityVideoModelNames.reframe;
  if (normalized === "video outpaint") return videoOutpaintModelName;
  if (normalized.includes("color") && normalized.includes("matte")) return utilityVideoModelNames.colorIdMatte;
  if (normalized.includes("composite")) return utilityVideoModelNames.compositeVideo;
  if (normalized.includes("vace") || (normalized.includes("wan") && (normalized.includes("mask") || normalized.includes("inpaint")))) return utilityVideoModelNames.wanFunControl;
  if (normalized.includes("sam") && normalized.includes("video")) return utilityVideoModelNames.sam3Video;
  if (normalized.includes("birefnet")) return utilityVideoModelNames.birefnetVideo;
  if (normalized.includes("rife")) return utilityVideoModelNames.rifeVideo;
  if (isUtilityExtractFrameVideoModel(normalized)) return utilityVideoModelNames.extractFrame;
  if (normalized.includes("bytedance") && normalized.includes("upscal")) return utilityVideoModelNames.bytedanceUpscaler;
  if (normalized.includes("topaz")) return utilityVideoModelNames.topazUpscaler;
  if (normalized.includes("void") || normalized.includes("inpaint")) return utilityVideoModelNames.voidVideoInpainting;
  return utilityVideoModelNames.wanFunControl;
}

function utilityVideoOutputType(model) {
  return isReframeTool(model) || isUtilityExtractFrameVideoModel(model) ? "image" : "video";
}

function utilityModelDescription(model) {
  return utilityModelDescriptions[model] || "Utility preprocessing model.";
}

function patinaMapsForData(data = {}) {
  const selectedMaps = Array.isArray(data.patinaMaps) ? data.patinaMaps : patinaMapOptions.map((option) => option.id);
  const validMaps = selectedMaps.filter((mapId) => patinaMapOptions.some((option) => option.id === mapId));
  return validMaps.length ? [...new Set(validMaps)] : patinaMapOptions.map((option) => option.id);
}

function visiblePortIdsForNode(node) {
  if (node?.type === "utility") {
    const outputIds = utilityMode(node) === "image" && isUtilityAutoAspectModel(node.data?.utilityImageModel)
      ? autoAspectOutputPortsForNode(node).map((port) => port.id)
      : ["utilityOut"];
    return [...utilityInputPortIds(node.data?.utilityMode, node.data?.utilityImageModel, node.data?.utilityVideoModel), ...outputIds];
  }

  return [...inputPortIdsForNode(node), ...outputPortIdsForNode(node)];
}

function inputPortDefinitionsForNode(node) {
  if (node?.type === "batch") return node.data.batchSlots.map(slot => ({ ...slot, label: humanPortKindLabel(slot.kind), color: portColors[slot.kind] }));
  const basePorts = getNodeConfig(node?.type)?.input || [];
  if (isReframeNode(node)) return basePorts.filter(port => port.id === "imageIn");
  if (isFrameItNode(node)) return [];
  if (isModel3DNode(node)) return basePorts.filter((port) => isModel3DImageInputPort(port.id));
  return node?.type === "composer" ? [...basePorts, ...composerCharacterInputPortsForNode(node)] : basePorts;
}

function outputPortDefinitionsForNode(node) {
  if (node?.type === "batch") return batchLanes(node.data.batchSlots).map(lane => ({ ...lane, label: humanPortKindLabel(lane.kind), color: portColors[lane.kind] }));
  const basePorts = getNodeConfig(node?.type)?.output || [];
  if (node?.type === "imageEditor") return basePorts.map(port => ({ ...port, disabled: !imageEditorOutput(node.data?.imageEditorPublished), disabledReason: "Update Output in Image Editor before connecting it" }));
  if (isReframeNode(node)) return basePorts.map(port => ({ ...port, color: portColors.image, label: "Selected shot" }));
  if (isFrameItNode(node)) return basePorts.map((port) => ({
    ...port,
    color: portColors.image,
    disabled: !node?.data?.resultUrl,
    disabledReason: "Capture the Frame It view before connecting it"
  }));
  if (node?.type === "storyboard") return [
    ...basePorts.map((port) => ({
      ...port,
      disabled: !storyboardBoardIsCurrent(node),
      disabledReason: node?.data?.storyboardFrames?.some(frame => frame.exportUrl || frame.resultUrl) ? "Preparing storyboard output" : "Generate at least one frame to enable storyboard output"
    })),
    ...storyboardFrameOutputPortsForNode(node)
  ];
  if (node?.type === "autoAspect") return [...basePorts, ...autoAspectOutputPortsForNode(node)];
  if (node?.type === "utility" && utilityMode(node) === "image" && isUtilityAutoAspectModel(node.data?.utilityImageModel)) {
    return autoAspectOutputPortsForNode(node);
  }
  if (isModel3DNode(node)) return basePorts.map((port) => ({ ...port, color: portColors.model3d, label: "3D" }));
  if (isCoverageNode(node)) return basePorts.map((port) => ({
    ...port,
    disabled: !normalizedResultItems(node?.data?.resultItems, node?.data?.resultUrl, "image").length,
    disabledReason: "Generate Coverage before connecting it"
  }));
  if (node?.type === "text") return [{ id: "promptOut", label: "Prompt", color: portColors.prompt }];
  return basePorts;
}

function inputPortIdsForNode(node) {
  return inputPortDefinitionsForNode(node).map((port) => port.id);
}

function outputPortIdsForNode(node) {
  return outputPortDefinitionsForNode(node).map((port) => port.id);
}

function portDefinitionForNode(node, portId, role) {
  const ports = role === "input" ? inputPortDefinitionsForNode(node) : outputPortDefinitionsForNode(node);
  return ports.find((port) => port.id === portId) || null;
}

function portKindFromColor(color) {
  return Object.entries(portColors).find(([, value]) => value === color)?.[0] || "";
}

function portKindForNodePort(node, portId, role) {
  if (!node || !portId) return "";
  // Compatibility for saved voice wires only; this port is not offered for new connections.
  if (role === "output" && node.type === "character" && portId === "voiceOut") return "audio";
  if (role === "input" && node.type === "preview" && portId === "sourceIn") return "preview";
  if (role === "input" && isComposerCharacterInputPort(portId, node)) return "character";
  if (role === "output" && node.type === "storyboard" && storyboardFrameIdFromOutputPort(portId)) return "image";
  if (role === "output" && ["autoAspect", "utility"].includes(node.type) && autoAspectRatioFromOutputPort(portId)) return "image";
  if (role === "output" && node.type === "utility" && portId === "utilityOut") return utilityOutputType(node);
  if (role === "output" && node.type === "text" && portId === "promptOut") return "prompt";
  return portKindFromColor(portDefinitionForNode(node, portId, role)?.color);
}

function acceptedInputPortKinds(node, portId) {
  if (node?.type === "output" && portId === "mediaIn") return ["image", "video", "audio", "transfer", "character"];
  if (["myNewt", "vector", "imageEditor"].includes(node?.type) && portId === "imageIn") return ["image", "character", "transfer"];
  const inputKind = portKindForNodePort(node, portId, "input");
  if (inputKind === "preview") return ["image", "video", "audio", "model3d", "transfer", "character"];
  return inputKind ? [inputKind] : [];
}

function portsAreCompatible(source, fromPort, target, toPort) {
  if (source?.type === "batch" && !["imageModel", "videoModel", "audioModel", "preview"].includes(target?.type)) return false;
  const outputKind = portKindForNodePort(source, fromPort, "output");
  const acceptedKinds = acceptedInputPortKinds(target, toPort);
  return Boolean(outputKind && acceptedKinds.includes(outputKind));
}

function getPortCompatibilityError(source, fromPort, target, toPort) {
  if (source?.type === "batch" && !["imageModel", "videoModel", "audioModel", "preview"].includes(target?.type)) return "Connect Batch to Preview or an Image, Video or Audio Model";
  if (portsAreCompatible(source, fromPort, target, toPort)) return "";
  if (target?.type === "output") return "Output accepts images, video, or audio";
  const outputKind = portKindForNodePort(source, fromPort, "output");
  const inputKind = portKindForNodePort(target, toPort, "input");
  if (inputKind === "preview") return "Preview accepts image, video, audio, 3D, Mood Board, or Character outputs";
  if (!outputKind || !inputKind) return "Choose a valid connection";
  return `Connect matching port colors only: ${humanPortKindLabel(inputKind)} inputs do not accept ${humanPortKindLabel(outputKind)} outputs`;
}

function humanPortKindLabel(kind) {
  return {
    prompt: "Prompt",
    image: "Image",
    camera: "Camera",
    style: "Style",
    transfer: "Mood Board",
    character: "Character",
    director: "Director",
    video: "Video",
    audio: "Audio",
    model3d: "3D",
    preview: "Preview"
  }[kind] || "matching";
}

function storyboardFrameOutputPortsForNode(node) {
  if (node?.type !== "storyboard") return [];
  return normalizedStoryboardFrames(node.data?.storyboardFrames).map((frame, index) => ({
    id: storyboardFrameOutputPortId(frame.id),
    label: `Frame ${String(index + 1).padStart(2, "0")}`,
    color: portColors.image,
    disabled: !frame.resultUrl,
    disabledReason: "Generate this storyboard frame before connecting it"
  }));
}

function storyboardFrameOutputPortId(frameId) {
  return `frameOut:${frameId}`;
}

function storyboardFrameIdFromOutputPort(portId) {
  const value = String(portId || "");
  return value.startsWith("frameOut:") ? value.slice("frameOut:".length) : "";
}

function storyboardFrameForOutputPort(node, portId) {
  const frameId = storyboardFrameIdFromOutputPort(portId);
  if (!frameId) return null;
  return normalizedStoryboardFrames(node?.data?.storyboardFrames).find((frame) => frame.id === frameId) || null;
}

function autoAspectOutputPortsForNode(node) {
  const supportsAutoAspectOutputs = node?.type === "autoAspect" || (
    node?.type === "utility" && utilityMode(node) === "image" && isUtilityAutoAspectModel(node.data?.utilityImageModel)
  );
  if (!supportsAutoAspectOutputs) return [];
  return autoAspectTargetsForData(node.data).map((target) => {
    const result = autoAspectResultForTarget(node, target);
    const label = target.aspectRatio;
    return {
      id: autoAspectOutputPortId(target),
      label,
      color: portColors.image,
      disabled: !result?.url,
      disabledReason: `Generate ${label} before connecting it`
    };
  });
}

function autoAspectOutputPortId(target) {
  return `aspectOut:${typeof target === "string" ? target : autoAspectTargetKey(target)}`;
}

function autoAspectRatioFromOutputPort(portId) {
  const key = autoAspectTargetKeyFromOutputPort(portId);
  return key ? key.split("|")[0] : "";
}

function autoAspectTargetKeyFromOutputPort(portId) {
  const value = String(portId || "");
  return value.startsWith("aspectOut:") ? value.slice("aspectOut:".length) : "";
}

function autoAspectTargetKey(target = {}) {
  const aspectRatio = String(target?.aspectRatio || "").trim();
  return aspectRatio;
}

function autoAspectTargetsForData(data = {}) {
  return normalizedAutoAspectRatios(data).map((ratio) => autoAspectTargetsForRatio(ratio)[0]).filter(Boolean);
}

function autoAspectTargetsForRatio(ratio) {
  const cleanRatio = String(ratio || "").trim();
  if (!cleanRatio) return [];
  return [{
    key: cleanRatio,
    aspectRatio: cleanRatio
  }];
}

function normalizedAutoAspectRatios(data = {}) {
  const source = Array.isArray(data.selectedAspectRatios) ? data.selectedAspectRatios : autoAspectDefaultRatios;
  const ratios = [...new Set(source.map((ratio) => String(ratio || "").trim()).filter((ratio) => openAiImageAspectRatios.includes(ratio)))];
  return ratios;
}

function normalizedAutoAspectResults(data = {}) {
  return (Array.isArray(data.autoAspectResults) ? data.autoAspectResults : [])
    .map((result) => {
      const aspectRatio = String(result?.aspectRatio || "").trim();
      const normalized = {
        key: autoAspectTargetKey({ aspectRatio }),
        aspectRatio,
        url: result?.url || "",
        thumbnailUrl: result?.thumbnailUrl || "",
        label: result?.label || "",
        text: result?.text || "",
        cost: result?.cost ?? null,
        sourceUrl: result?.sourceUrl || ""
      };
      return {
        ...normalized,
        key: normalized.key || autoAspectTargetKey(normalized)
      };
    })
    .filter((result) => openAiImageAspectRatios.includes(result.aspectRatio) && result.url);
}

function autoAspectResultForTarget(node, target) {
  const targetKey = typeof target === "string" ? target : autoAspectTargetKey(target);
  return normalizedAutoAspectResults(node?.data).find((result) => result.key === targetKey) || null;
}

function autoAspectResultItems(data = {}) {
  return normalizedAutoAspectResults(data).map((result) => ({
    url: result.url,
    thumbnailUrl: result.thumbnailUrl || "",
    type: "image",
    label: result.label || `${result.aspectRatio} Auto Aspect`,
    text: result.text || "",
    cost: result.cost,
    aspectRatio: result.aspectRatio,
    key: result.key,
    sourceUrl: result.sourceUrl
  }));
}

function autoAspectOutputItem(source, edge) {
  const targetKey = autoAspectTargetKeyFromOutputPort(edge?.from?.port);
  if (!targetKey) return null;
  const result = autoAspectResultForTarget(source, targetKey);
  if (!result?.url) return null;
  return {
    url: result.url,
    thumbnailUrl: result.thumbnailUrl || "",
    type: "image",
    label: result.label || `${result.aspectRatio} Auto Aspect`,
    text: result.text || "",
    cost: result.cost,
    aspectRatio: result.aspectRatio,
    key: result.key,
    sourceUrl: result.sourceUrl
  };
}

function resetAutoAspectOutputPatch() {
  return {
    autoAspectResults: [],
    resultItems: [],
    resultUrl: "",
    resultText: "",
    selectedResultIndex: 0,
    status: "",
    error: ""
  };
}

function utilityVideoModelSelectionPatch(data = {}, model) {
  if (isReframeTool(model)) return reframeToolSelectionPatch(data);
  return { ...resetAutoAspectOutputPatch(), utilityVideoModel: normalizedUtilityVideoModelName(model), resultType: utilityVideoOutputType(model) };
}

function utilityImageModelSelectionPatch(data = {}, model) {
  const utilityImageModel = normalizedUtilityImageModelName(model);
  if (utilityImageModel === "Layers") return normalizeLayersData({ ...data, utilityMode: "image", utilityImageModel, status: "ready", error: "" });
  const commonPatch = {
    ...resetAutoAspectOutputPatch(),
    ...resetCoverageOutputPatch(),
    utilityMode: "image",
    utilityImageModel,
    resultType: isUtilityModel3DModel(utilityImageModel) ? "model3d" : "image"
  };

  if (isUtilityCoverageModel(utilityImageModel)) {
    const defaults = createDefaultNodeData("coverage", data.title || "Utility", 1);
    return normalizeCoverageData({ ...data, ...defaults, ...commonPatch });
  }

  if (isUtilityFrameItModel(utilityImageModel)) {
    return {
      ...createDefaultNodeData("frameIt", data.title || "Utility", 1),
      ...data,
      ...commonPatch
    };
  }

  if (isUtilityModel3DModel(utilityImageModel)) {
    const model3DDefaults = createDefaultNodeData("model3d", data.title || "Utility", 1);
    return {
      ...model3DDefaults,
      ...data,
      ...commonPatch,
      model: Object.values(model3DNames).includes(data.model) ? data.model : model3DDefaults.model,
      generateType: normalizeModel3DGenerateType(data.generateType),
      faceCount: model3DFaceCount(data.faceCount)
    };
  }

  return commonPatch;
}

function resetCoverageOutputPatch() {
  return {
    coverageResults: [],
    resultItems: [],
    resultUrl: "",
    resultText: "",
    selectedResultIndex: 0,
    status: "",
    error: ""
  };
}

function coverageModelLabel(model) {
  if (model === imageModelNames.openAiImage2) return "GPT Image 2";
  return model;
}

function composerCharacterInputPortIdsForNode(node) {
  return composerCharacterInputPortsForNode(node).map((port) => port.id);
}

function composerCharacterInputPortsForNode(node) {
  if (node?.type !== "composer") return [];
  return normalizedComposerScene(node.data?.composerScene).maquettes.map((maquette, index) => ({
    id: composerCharacterPortId(maquette.id),
    label: composerMaquetteLabel(maquette, index),
    color: portColors.character,
    maquetteId: maquette.id
  }));
}

function composerCharacterPortId(maquetteId) {
  return `${composerCharacterPortPrefix}${maquetteId}`;
}

function composerMaquetteIdFromCharacterPort(portId) {
  const value = String(portId || "");
  return value.startsWith(composerCharacterPortPrefix) ? value.slice(composerCharacterPortPrefix.length) : "";
}

function isComposerCharacterInputPort(portId, node = null) {
  const maquetteId = composerMaquetteIdFromCharacterPort(portId);
  if (!maquetteId) return false;
  if (!node || node.type !== "composer") return true;
  return normalizedComposerScene(node.data?.composerScene).maquettes.some((maquette) => maquette.id === maquetteId);
}

function composerMaquetteLabel(maquette = {}, index = 0) {
  return String(maquette.name || `Maquette ${index + 1}`).trim() || `Maquette ${index + 1}`;
}

function configTitleFallback(type) {
  return nodeTypeLabel(type);
}

function nodeResultMediaType(node) {
  if (isReframeNode(node) || node?.type === "vector") return "image";
  if (!node?.data?.resultUrl && !Array.isArray(node?.data?.resultItems)) return "";
  if (node.type === "utility") return utilityResultType(node);
  if (node.type === "image" || node.type === "video" || node.type === "audio" || node.type === "model3d") return node.type;
  if (node.type === "videoModel") return "video";
  if (node.type === "audioModel") return "audio";
  if (node.type === "imageModel" || node.type === "explore" || node.type === "autoAspect" || isCoverageNode(node) || node.type === "camera" || node.type === "composer" || node.type === "frameIt" || node.type === "character" || node.type === "storyboard") return "image";
  return "";
}

function buildIncomingByNode(nodes, edges) {
  const nodeMap = new Map(nodes.map((node) => [node.id, publishedSource(node)]));
  return edges.reduce((incoming, edge, order) => {
    const source = nodeMap.get(edge.from.nodeId);
    const target = nodeMap.get(edge.to.nodeId);
    if (!source || (target?.data.nodeDisabled && ["output", "imageEditor"].includes(target.type))) return incoming;
    const muted = inputMuted(source, target, edge);
    // Only these two UIs need muted rows, never as generation inputs.
    if (muted && target?.type !== "skillDirector" && target?.type !== "batch") return incoming;
    const port = muted ? "mutedInputs" : edge.to.port;
    incoming[edge.to.nodeId] ||= {};
    incoming[edge.to.nodeId][port] ||= [];
    incoming[edge.to.nodeId][port].push(target?.type === "skillDirector" ? { edge, source, order } : { edge, source });
    return incoming;
  }, {});
}

function buildConnectedPortKeys(edges) {
  const keys = new Set();
  edges.forEach((edge) => {
    keys.add(`${edge.from.nodeId}:${edge.from.port}`);
    keys.add(`${edge.to.nodeId}:${edge.to.port}`);
  });
  return keys;
}

function buildReferenceTagHighlights(nodes, incomingByNode) {
  const highlights = new Map();

  nodes.forEach((node) => {
    const incoming = incomingByNode[node.id] || {};
    const highlightIncoming = incoming;
    const prompt = node.type === "storyboard"
      ? [
          storyboardSceneDescriptionForNode(node, highlightIncoming),
          ...normalizedStoryboardFrames(node.data.storyboardFrames).map((frame) => frame.prompt || "")
        ].join("\n")
      : connectedText(incoming.promptIn) || node.data.prompt || "";
    const matches = node.type === "imageModel" && !isSam3ImageModel(node.data.model)
      ? imageModelReferenceTagMatches(
          prompt,
          imagePromptInputConnectionsForModel(node.data.model, incoming),
          imageInstructionSourcesForModel(node.data.model, incoming),
          incomingByNode
        )
      : node.type === "videoModel" && !isWanFunControlModel(node.data.model) && videoModelSupportsCharacterInput(node.data.model)
        ? videoModelReferenceTagMatches(prompt, incoming)
        : node.type === "storyboard"
          ? storyboardSceneTagMatches(prompt, node, highlightIncoming, incomingByNode)
          : [];

    matches.forEach((match) => {
      if (!highlights.has(match.nodeId)) {
        highlights.set(match.nodeId, match);
      }
    });
  });

  return highlights;
}

function buildActiveEdgeIds(nodes, edges) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const activeNodeIds = new Set(nodes.filter((node) => node.data?.status === "running").map((node) => node.id));
  const activeEdgeIds = new Set();
  const activeImageModelComposerIds = new Set();

  edges.forEach((edge) => {
    if (!activeNodeIds.has(edge.to.nodeId)) return;

    const source = nodeMap.get(edge.from.nodeId);
    const target = nodeMap.get(edge.to.nodeId);
    if (target?.data.nodeDisabled || inputMuted(source, target, edge)) return;
    activeEdgeIds.add(edge.id);
    if (source?.type === "composer" && target?.type === "imageModel" && edge.from.port === "imageOut") {
      activeImageModelComposerIds.add(source.id);
    }
  });

  if (activeImageModelComposerIds.size) {
    edges.forEach((edge) => {
      const target = nodeMap.get(edge.to.nodeId);
      if (target?.type === "composer" && activeImageModelComposerIds.has(target.id) && isComposerCharacterInputPort(edge.to.port, target)) {
        if (inputMuted(nodeMap.get(edge.from.nodeId), target, edge)) return;
        activeEdgeIds.add(edge.id);
      }
    });
  }

  return activeEdgeIds;
}

function buildInactiveEdgeIds(nodes, edges) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  return new Set(
    edges
      .filter((edge) => {
        const source = nodeMap.get(edge.from.nodeId);
        const target = nodeMap.get(edge.to.nodeId);
        if (target?.data.nodeDisabled || inputMuted(source, target, edge)) return true;
        if (isVideoModelUnsupportedInput(target, edge.to.port)) return true;
        if (target?.type === "audioModel" && !audioInputEnabled(target.data.audioMode, edge.to.port)) return true;
        if (source?.type === "autoAspect" && !autoAspectOutputItem(source, edge)?.url) return true;
        if (
          source?.type === "utility" &&
          isUtilityAutoAspectModel(source.data?.utilityImageModel) &&
          autoAspectRatioFromOutputPort(edge.from.port) &&
          !autoAspectOutputItem(source, edge)?.url
        ) return true;
        if (isCoverageNode(source) && !normalizedResultItems(source.data?.resultItems, source.data?.resultUrl, "image").length) return true;
        if (isFrameItNode(source) && !source.data?.resultUrl) return true;
        if (source?.type === "skillDirector" && (!source.data?.skillDirectorBuilt || !source.data?.resultText)) return true;
        return (
          (source?.type === "transfer" || source?.type === "character") &&
          (!source.data?.locked || !source.data?.activated || !source.data?.resultUrl)
        );
      })
      .map((edge) => edge.id)
  );
}

function connectedText(items = []) {
  return items
    .map(({ source }) => {
      if (source.type === "explore") return "";
      if (source.type === "text") return source.data.resultText || "";
      if (source.type === "skillDirector") return source.data.skillDirectorOutputStale ? "" : source.data.resultText || source.data.text;
      if (source.type === "plainText") return source.data.text;
      if (source.type === "imageModel" || source.type === "videoModel" || source.type === "utility") return source.data.resultText;
      return source.data.title;
    })
    .filter(Boolean)
    .join("\n");
}

function directorPromptIssue(source, incomingByNode = {}) {
  const data = source?.data;
  if (data?.status === "running") return "Waiting for Director to finish.";
  if (!data?.resultText?.trim()) return "Director: Build Final Prompt before generating video.";
  if (!data.skillDirectorBuilt || data.skillDirectorOutputStale ||
      filmDirectorPlan(data, directorInputs(incomingByNode[source.id] || {}), sourceLabel).inputsChanged) {
    return "Director changed. Select Update Final Prompt before generating video.";
  }
  return "";
}

function batchVideoIssue(node, incoming, byNode, sequence) {
  if (!sequence) return videoDirectorRunIssue(node, incoming, byNode);
  if (sequence.issue) return sequence.issue;
  for (const [index, row] of sequence.rows.entries()) {
    const issue = videoDirectorRunIssue(node, row, byNode);
    if (issue) return "Batch row " + (index + 1) + ": " + issue;
  }
  return "";
}

function videoDirectorRunIssue(node, incoming = {}, incomingByNode = {}) {
  if (!videoModelSupportsFilmDirector(node.data.model)) return "";
  // Check the wire, not just the published package: stale Directors have no package.
  for (const { source } of incoming.directorIn || []) {
    const issue = directorPromptIssue(source, incomingByNode);
    if (issue) return issue;
  }
  return "";
}

function directorPackageConnections(items = []) {
  return items.filter(({ source, edge }) => {
    return (
      source?.type === "skillDirector" &&
      edge?.from?.port === "directorOut" &&
      source.data?.skillDirectorBuilt &&
      !source.data.skillDirectorOutputStale &&
      source.data?.resultText
    );
  });
}

function connectedDirectorPackageText(items = [], incomingByNode = {}) {
  return directorPackageConnections(items)
    .map(({ source }) => applyFilmDirectorAudioPolicyToPrompt(source.data.resultText, source.data.skillDirectorAudioMode, source.data.skillApproach,
      filmDirectorUsesMusic(source.data.skillApproach, connectedAssetItems(incomingByNode[source.id]?.musicIn).slice(-1))))
    .filter(Boolean)
    .join("\n\n");
}

function connectedDirectorPackageSource(items = []) {
  return directorPackageConnections(items)[0]?.source || null;
}

function directorInputs(incoming) {
  return Object.fromEntries(Object.entries(incoming).map(([port, entries]) => [
    port, port === "mutedInputs" ? entries : entries.map(entry => ({ ...entry, url: connectedOutputUrl(entry.source, entry.edge) }))
  ]));
}

function directorSceneUsesConnection(directorSource, itemSource, type = "image", categoryCount = 0) {
  if (!directorSource?.data || !itemSource) return false;
  const tag = type === "character"
    ? characterTag(itemSource)
    : cleanPromptTag(itemSource.data?.title || sourceLabel(itemSource));
  return filmDirectorOutputUsesReferenceTag(directorSource.data, tag);
}

function directorPackageForVideo(source = null, incomingByNode = {}) {
  if (!source?.data?.skillDirectorBuilt || !source.data.resultText) return null;
  const directorIncoming = incomingByNode[source.id] || {};
  const musicReference = filmDirectorSupportsMusic(source.data.skillApproach) ? connectedAssetItems(directorIncoming.musicIn).at(-1) || null : null;
  const usesMusic = filmDirectorUsesMusic(source.data.skillApproach, [musicReference]);
  const characterItems = directorIncoming.characterIn || [];
  const locationItems = directorIncoming.locationIn || [];
  const propItems = directorIncoming.imageIn || [];
  const references = [
    ...characterItems.filter(({ source: itemSource }) => directorSceneUsesConnection(source, itemSource, "character", characterItems.length)).map(({ source: itemSource }) => ({
      type: "character",
      tag: characterTag(itemSource),
      url: preferredCharacterReferenceForVideo(itemSource)?.url || ""
    })),
    ...locationItems.filter(({ source: itemSource }) => directorSceneUsesConnection(source, itemSource, "location", locationItems.length)).map(({ source: itemSource, edge }) => ({
      type: "location",
      tag: cleanPromptTag(itemSource.data?.title || sourceLabel(itemSource)),
      url: connectedOutputUrl(itemSource, edge)
    })),
    ...propItems.filter(({ source: itemSource }) => directorSceneUsesConnection(source, itemSource, "element", propItems.length)).map(({ source: itemSource, edge }) => ({
      type: "prop",
      tag: cleanPromptTag(itemSource.data?.title || sourceLabel(itemSource)),
      url: connectedOutputUrl(itemSource, edge)
    }))
  ].filter((item) => item.tag && item.url);
  const referenceVideoMode = directorIncoming.referenceVideoIn?.length ? filmDirectorReferenceVideoMode(source.data.skillDirectorReferenceVideoOptions) : "";
  const referenceVideo = referenceVideoMode
    ? connectedAssetItems(directorIncoming.referenceVideoIn).at(-1) || null
    : null;
  return {
    sceneName: source.data.sceneName || "",
    durationSeconds: source.data.skillDurationSeconds || "15",
    videoModel: normalizeFilmDirectorVideoModel(source.data.skillVideoModel),
    resolution: normalizeFilmDirectorResolution(source.data.skillResolution),
    seedanceDraft: source.data.skillSeedanceDraft === true,
    aspectRatio: normalizeFilmDirectorAspectRatio(source.data.skillAspectRatio),
    audioMode: usesMusic ? "full" : normalizeFilmDirectorAudioMode(source.data.skillDirectorAudioMode),
    approach: normalizeFilmDirectorApproach(source.data.skillApproach),
    styleDirection: source.data.styleDirection || "",
    cameraDirection: source.data.motionDirection || "",
    sceneOverview: source.data.sceneOverview || "",
    shotList: source.data.shotList || "",
    shotListNotes: source.data.shotListNotes || "",
    finalPrompt: applyFilmDirectorAudioPolicyToPrompt(source.data.resultText, source.data.skillDirectorAudioMode, source.data.skillApproach, usesMusic),
    references,
    styleReferences: source.data.skillDirectorVisualStyle === true
      ? connectedAssetItems(directorIncoming.styleIn).map(({ url }) => ({ url, type: "image", label: "Visual style" }))
      : [],
    referenceVideoMode,
    referenceVideo,
    musicReference
  };
}

function directorPackageStoryboardSceneDescription(source = null) {
  if (!source?.data) return "";
  const data = source.data;
  return [
    data.sceneName ? `Scene: ${data.sceneName}` : "",
    data.sceneOverview ? `Scene overview:\n${data.sceneOverview}` : "",
    data.motionDirection ? `Camera and blocking direction:\n${data.motionDirection}` : "",
    data.shotList ? `Shot list:\n${data.shotList}` : "",
    !data.shotList && data.resultText ? `Director shot plan:\n${stripDirectorVisualStyleForStoryboard(data.resultText)}` : ""
  ].filter(Boolean).join("\n\n");
}

function stripDirectorVisualStyleForStoryboard(value = "") {
  return String(value || "")
    .split(/\n{2,}/)
    .filter((block) => !/^(Style Direction|Scene rules|Camera rules):/i.test(block.trim()))
    .join("\n\n")
    .replace(/\b(cinematic naturalism|premium live-action realism|feature film quality|real cine lens language|motivated light|24fps smooth motion|natural ambience|environmental SFX only)\b[, ]*/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function uniqueConnectionItems(items = []) {
  const seen = new Set();
  return items.filter(({ source, edge }) => {
    const key = `${source?.id || ""}:${edge?.from?.port || ""}:${edge?.to?.port || ""}`;
    if (!source || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function expandVideoDirectorPackageIncoming(incoming = {}, incomingByNode = {}, options = {}) {
  const directorItems = directorPackageConnections(incoming.directorIn || []);
  if (!directorItems.length) return incoming;

  const referenceImageIn = [...(incoming.referenceImageIn || [])];
  const characterIn = [...(incoming.characterIn || [])];
  let referenceVideoIn = [...(incoming.referenceVideoIn || [])];
  let referenceAudioIn = [...(incoming.referenceAudioIn || [])];
  const includeCharacters = options.includeCharacters !== false;

  directorItems.forEach(({ source }) => {
    const directorIncoming = incomingByNode?.[source.id] || {};
    const locationItems = directorIncoming.locationIn || [];
    const propItems = directorIncoming.imageIn || [];
    const characterItems = directorIncoming.characterIn || [];
    const directorReferenceVideoMode = filmDirectorReferenceVideoMode(source.data.skillDirectorReferenceVideoOptions);
    referenceImageIn.push(
      ...locationItems.filter(({ source: itemSource }) => directorSceneUsesConnection(source, itemSource, "location", locationItems.length)),
      ...propItems.filter(({ source: itemSource }) => directorSceneUsesConnection(source, itemSource, "element", propItems.length))
    );
    if (includeCharacters) {
      characterIn.push(...characterItems.filter(({ source: itemSource }) => directorSceneUsesConnection(source, itemSource, "character", characterItems.length)));
    }
    if (["extend", "camera", "reference"].includes(directorReferenceVideoMode) && directorIncoming.referenceVideoIn?.length) {
      referenceVideoIn = [directorIncoming.referenceVideoIn.at(-1)];
    }
    if (filmDirectorUsesMusic(source.data.skillApproach, (directorIncoming.musicIn || []).slice(-1).map(({ source }) => ({ url: source?.data?.resultUrl })))) {
      referenceAudioIn = directorIncoming.musicIn?.length ? [directorIncoming.musicIn.at(-1)] : [];
    }
  });

  return {
    ...incoming,
    referenceImageIn: uniqueConnectionItems(referenceImageIn),
    characterIn: includeCharacters ? uniqueConnectionItems(characterIn) : incoming.characterIn || [],
    referenceVideoIn: uniqueConnectionItems(referenceVideoIn),
    referenceAudioIn: uniqueConnectionItems(referenceAudioIn)
  };
}


function connectedOutputItem(source, edge) {
  if (source?.type === "imageEditor") return edge?.from?.port === "imageOut" ? imageEditorOutput(source.data.imageEditorPublished) : null;
  if (isLayersNode(source)) {
    const data = normalizeLayersData(source.data);
    return edge?.from?.port === "utilityOut" ? data.resultItems[data.selectedResultIndex] || null : null;
  }
  if (source?.type === "vector") {
    const data = normalizeVectorData(source.data);
    return edge?.from?.port === "imageOut" ? data.resultItems[data.selectedResultIndex] || null : null;
  }
  if (isReframeNode(source)) {
    const data = normalizeCameraCoverageData(source.data);
    return edge?.from?.port === reframeOutputPort(source) ? data.resultItems[data.selectedResultIndex] || null : null;
  }
  if (source?.type === "explore" && edge?.from?.port !== "imageOut") return null;
  if (source?.type === "editor" && (!source.data?.editorExportTimeline || editorRenderSignature(normalizeEditorTimeline(source.data.editorExportTimeline)) !== editorRenderSignature(normalizeEditorTimeline(source.data?.editorTimeline)))) return null;
  if (source?.type === "character") {
    if (!source.data?.locked || !source.data?.activated) return null;
    if (edge?.from?.port === "voiceOut") {
      const voice = activeCharacterVoice(source);
      return voice?.localUrl ? { ...voice, url: voice.localUrl, type: "audio" } : null;
    }
    const reference = characterOutputReference(source.data);
    return reference ? { ...reference, type: "image", label: sourceLabel(source) } : null;
  }
  if (source?.type === "storyboard") return storyboardOutputItem(source, edge);
  if (source?.type === "autoAspect") return autoAspectOutputItem(source, edge);
  if (source?.type === "utility" && isUtilityAutoAspectModel(source.data?.utilityImageModel) && autoAspectRatioFromOutputPort(edge?.from?.port)) {
    return autoAspectOutputItem(source, edge);
  }
  const url = source?.data?.resultUrl || "";
  if (!url) return null;
  return {
    url,
    type: previewMediaType(source, edge || { from: { port: "" }, to: { port: "" } }),
    label: sourceLabel(source),
    text: source?.data?.resultText || ""
  };
}

function connectedOutputUrl(source, edge) {
  return connectedOutputItem(source, edge)?.url || "";
}

function connectedAssetUrls(items = []) {
  return items.map(({ source, edge }) => connectedOutputUrl(source, edge)).filter(Boolean);
}

function connectedAssetItems(items = [], { prompt } = {}) {
  return items
    .map(({ source, edge }) => {
      const outputItem = connectedOutputItem(source, edge);
      const url = outputItem?.url || connectedOutputUrl(source, edge);
      if (!url) return null;
      return {
        url,
        type: outputItem?.type || previewMediaType(source, edge || { from: { port: "" }, to: { port: "" } }),
        label: prompt === undefined ? outputItem?.label || sourceLabel(source)
          : taggedReferenceLabel(prompt, source.data?.title || sourceLabel(source), outputItem?.label || sourceLabel(source))
      };
    })
    .filter(Boolean);
}

function uniqueAssetItems(items = []) {
  const seen = new Set();
  return items.filter((item) => {
    if (!item?.url || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

function connectedAssetLabels(items = []) {
  return items
    .filter(({ source, edge }) => connectedOutputUrl(source, edge))
    .map(({ source, edge }) => connectedOutputItem(source, edge)?.label || source.data.title || sourceLabel(source));
}

function connectedCharacterReferences(items = [], { prompt } = {}) {
  return items
    .filter(({ source }) => source.type === "character" && source.data.locked && source.data.activated)
    .map(({ source }) => {
      const reference = preferredCharacterReferenceForVideo(source);
      if (!reference?.url) return null;
      return {
        url: reference.url,
        label: prompt !== undefined && promptHasReferenceTag(prompt, characterTag(source)) ? characterTag(source)
          : reference.usesCuVideoSheet ? `${characterTag(source)} CU Video Character Sheet` : characterTag(source)
      };
    })
    .filter(Boolean);
}

function connectedCharacterVoiceUrls(items = []) {
  return items
    .filter(({ source }) => source.type === "character" && source.data.locked && source.data.activated)
    .map(({ source }) => activeCharacterVoice(source)?.localUrl)
    .filter(Boolean);
}

function connectedAudioUrls(items = []) {
  return items
    .map(({ source, edge }) => (source.type === "character" && edge.from.port === "voiceOut" ? activeCharacterVoice(source)?.localUrl : source.data.resultUrl))
    .filter(Boolean);
}

function videoModelReferenceTagMatches(prompt, incoming = {}) {
  const text = String(prompt || "");
  const imageCandidates = referenceTagCandidates(incoming.referenceImageIn, 0, "Image");
  const videoCandidates = referenceTagCandidates(incoming.referenceVideoIn, imageCandidates.length, "Video");
  const characterCandidates = characterTagCandidates(incoming.characterIn, imageCandidates.length + videoCandidates.length);
  return [...imageCandidates, ...videoCandidates, ...characterCandidates].filter((match) => promptHasTag(text, match.tag));
}

function imageModelReferenceTagMatches(prompt, imageItems = [], characterItems = [], incomingByNode = null) {
  const text = String(prompt || "");
  const imageCandidates = imageItems
    .filter(({ source, edge }) => source.type !== "character" && Boolean(connectedOutputItem(source, edge)?.url))
    .map(({ source }, index) => ({
      nodeId: source.id,
      tag: cleanPromptTag(source.data.title || sourceLabel(source)) || `Image${index + 1}`,
      color: portColors.image,
      type: "image"
    }));
  const characterCandidates = activeConnectedCharacterSources(characterItems, incomingByNode)
    .map((source, index) => ({
      nodeId: source.id,
      tag: characterTag(source),
      color: portColors.character || referenceTagPalette[(imageCandidates.length + index) % referenceTagPalette.length],
      type: "character"
    }));
  const uniqueMatches = new Map();

  [...imageCandidates, ...characterCandidates]
    .filter((match) => promptHasTag(text, match.tag))
    .forEach((match) => uniqueMatches.set(`${match.type}:${match.nodeId}:${match.tag}`.toLowerCase(), match));

  return [...uniqueMatches.values()];
}

function storyboardCharacterTagCandidates(node, externalItems = [], incomingByNode = null) {
  const internalCandidates = storyboardUsesInternalCharacters(node)
    ? normalizedStoryboardCharacters(node.data?.storyboardCharacters)
        .filter((character) => character.name || character.portrait?.localUrl)
        .map((character) => ({
          nodeId: `${node.id}:${character.id}`,
          tag: storyboardCharacterTag(character),
          name: character.name,
          color: portColors.character,
          type: "character"
        }))
    : [];
  // Tag decoration follows connections, not whether their media is ready for generation.
  const externalCandidates = [
    ...externalItems.map(({ source }) => source).filter(source => source.type === "character"),
    ...activeConnectedCharacterSources(externalItems, incomingByNode)
  ].map((source) => ({
    nodeId: source.id,
    tag: characterTag(source),
    name: source.data.characterName || source.data.title,
    color: portColors.character,
    type: "character"
  }));
  const uniqueCandidates = new Map();

  [...internalCandidates, ...externalCandidates].forEach((candidate) => {
    if (!candidate.tag) return;
    uniqueCandidates.set(candidate.nodeId, candidate);
  });

  return [...uniqueCandidates.values()];
}

function storyboardSceneReferenceTagCandidates(items = []) {
  return items
    .map(({ source, edge }, index) => {
      const outputItem = connectedOutputItem(source, edge);
      const label = cleanImageReferenceLabel(source.data?.title || outputItem?.label || sourceLabel(source) || `Reference ${index + 1}`) || `Reference ${index + 1}`;
      return {
        nodeId: source.id,
        tag: cleanPromptTag(source.data?.title || label) || `Reference${index + 1}`,
        name: source.data?.title || label,
        color: portColors.image,
        type: "location-reference"
      };
    });
}

function storyboardReferenceCandidates(node, incoming = {}, incomingByNode = null) {
  const characterMatches = storyboardCharacterTagCandidates(node, incoming.characterIn, incomingByNode);
  const referenceMatches = storyboardSceneReferenceTagCandidates(incoming.sceneReferenceIn || []);
  const propMatches = storyboardSceneReferenceTagCandidates(incoming.propsIn || [])
    .map((match) => ({ ...match, type: "prop-reference" }));
  const uniqueMatches = new Map();

  [...characterMatches, ...referenceMatches, ...propMatches].forEach((match) => {
    if (!match.tag) return;
    uniqueMatches.set(`${match.nodeId}:${match.tag}`.toLowerCase(), match);
  });

  return [...uniqueMatches.values()];
}

function storyboardSceneTagMatches(prompt, node, incoming = {}, incomingByNode = null) {
  return storyboardReferenceTagMatches(prompt, storyboardReferenceCandidates(node, incoming, incomingByNode));
}

function referenceTagCandidates(items = [], colorOffset = 0, fallbackPrefix = "Image") {
  return items
    .filter(({ source }) => source.data.resultUrl)
    .map(({ source }, index) => ({
      nodeId: source.id,
      tag: cleanPromptTag(source.data.title || sourceLabel(source)) || `${fallbackPrefix}${index + 1}`,
      color: referenceTagPalette[(colorOffset + index) % referenceTagPalette.length],
      type: fallbackPrefix.toLowerCase()
    }));
}

function characterTagCandidates(items = [], colorOffset = 0) {
  return items
    .filter(({ source }) => source.type === "character" && source.data.locked && source.data.activated && characterOutputReference(source.data))
    .map(({ source }, index) => ({
      nodeId: source.id,
      tag: characterTag(source),
      color: portColors.character || referenceTagPalette[(colorOffset + index) % referenceTagPalette.length],
      type: "character"
    }));
}

function promptHighlightParts(value, tagMatches = []) {
  const text = String(value || "");
  if (!text) return [{ text: "", active: false }];
  if (tagMatches.some(match => Array.isArray(match.mentions))) return storyboardReferenceHighlightParts(text, tagMatches);

  const tagMap = new Map(tagMatches.map((match) => [match.tag.toLowerCase(), match]));
  const parts = [];
  const tagPattern = /@([A-Za-z0-9_-]+)/g;
  let lastIndex = 0;
  let match;

  while ((match = tagPattern.exec(text))) {
    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index), active: false });
    }

    const tagMatch = tagMap.get(match[1].toLowerCase());
    parts.push({
      text: match[0],
      active: Boolean(tagMatch),
      color: tagMatch?.color
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), active: false });
  }

  return parts;
}

function promptHasTag(prompt, tag) {
  return promptHasReferenceTag(prompt, tag);
}

function cleanPromptTag(value) {
  return cleanReferenceTag(value);
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function runCameraQwenEdit({ node, incoming, projectId, projectName, workflowContext }) {
  const imageUrl = connectedAssetUrls(incoming.imageIn).at(-1);
  if (!imageUrl) throw new Error("Connect an image to the Utility node.");

  const { response, data } = await nodeApi.qwenCameraEdit({
    imageUrls: [imageUrl],
    horizontalAngle: finiteNumber(node.data.horizontalAngle, qwenCameraDefaults.horizontalAngle),
    verticalAngle: finiteNumber(node.data.verticalAngle, qwenCameraDefaults.verticalAngle),
    zoom: finiteNumber(node.data.zoom, qwenCameraDefaults.zoom),
    additionalPrompt: node.data.additionalPrompt || "",
    loraScale: finiteNumber(node.data.loraScale, qwenCameraDefaults.loraScale),
    guidanceScale: finiteNumber(node.data.guidanceScale, qwenCameraDefaults.guidanceScale),
    numInferenceSteps: finiteNumber(node.data.numInferenceSteps, qwenCameraDefaults.numInferenceSteps),
    ...workflowContextPayload(workflowContext, projectId, projectName),
    nodeId: node.id,
    nodeTitle: node.data.title
  });
  if (!response.ok) throw new Error(data.error || "Camera edit failed.");

  return {
    url: data.image.localUrl,
    type: "image",
    label: "Camera image",
    prompt: data.prompt || "",
    seed: data.seed,
    cost: data.cost
  };
}

async function runUtilityImageGeneration({ node, prompt, incoming, projectId, projectName, workflowContext }) {
  const modelName = normalizedUtilityImageModelName(node.data.utilityImageModel);
  if (isUtilityStillFrameModel(modelName)) {
    const videoUrl = connectedAssetUrls(incoming.referenceVideoIn).at(-1);
    if (!videoUrl) throw new Error("Connect a video to the Utility node.");
    const still = await grabStillFrameFromVideo({
      videoUrl,
      requestedTime: node.data.stillFrameTime,
      nodeTitle: node.data.title,
      workflowContext
    });
    return [still];
  }

  if (isUtilityQwenCameraEditModel(modelName)) {
    return [await runCameraQwenEdit({ node, incoming, projectId, projectName, workflowContext })];
  }

  const imageUrl = connectedAssetUrls(incoming.imageIn).at(-1);
  if (!imageUrl) throw new Error("Connect an image to the Utility node.");
  const model = normalizedUtilityImageModelName(node.data.utilityImageModel);

  if (isUtilityColorIdMatteModel(model)) {
    return [await runColorIdMatteUtilityImage({ node, imageUrl, projectId, projectName, workflowContext })];
  }

  const { response, data } = await nodeApi.utilityImage({
    prompt,
    model,
    imageUrls: [imageUrl],
    dwposeDrawMode: node.data.dwposeDrawMode || "body-pose",
    patinaMaps: patinaMapsForData(node.data),
    patinaOutputFormat: node.data.patinaOutputFormat || "png",
    patinaSeed: node.data.patinaSeed || "",
    ...workflowContextPayload(workflowContext, projectId, projectName),
    nodeId: node.id,
    nodeTitle: node.data.title
  }, "Utility image");
  if (!response.ok) throw new Error(data.error || "Utility image failed.");

  const images = Array.isArray(data.images) ? data.images : data.image ? [data.image] : [];
  if (!images.length) throw new Error(`${data.modelName || "Utility image"} returned no images.`);
  return images.map((image, index) => ({
    url: image.localUrl,
    type: "image",
    label: image.label || `${data.modelName || "Image"} ${index + 1}`,
    text: data.text || "",
    seed: data.seed,
    cost: data.cost
  }));
}

async function runColorIdMatteUtilityImage({ node, imageUrl, projectId, projectName, workflowContext }) {
  const color = normalizeColorIdMatteColor(node.data.colorIdMatteColor);
  if (!color) throw new Error("Pick a color in the Utility node.");

  const tolerance = colorIdMatteTolerance(node.data.colorIdMatteTolerance);
  const sampleRadius = colorIdMatteSampleRadius(node.data.colorIdMatteSampleRadius);
  const invert = Boolean(node.data.colorIdMatteInvert);
  const mask = await createColorIdMatteBlob(imageUrl, color, { tolerance, invert });
  const file = new File([mask.blob], "color-id-matte.png", { type: "image/png" });
  const form = new FormData();
  form.append("asset", file);
  form.append("sourceImageUrl", imageUrl);
  form.append("selectedColor", rgbToHex(color));
  form.append("tolerance", String(tolerance));
  form.append("sampleRadius", String(sampleRadius));
  form.append("invert", invert ? "true" : "false");
  form.append("matchedPixels", String(mask.matchedPixels));
  form.append("width", String(mask.width));
  form.append("height", String(mask.height));
  appendWorkflowContextFormFields(form, workflowContext, projectId, projectName);
  form.append("nodeId", node.id);
  form.append("nodeTitle", node.data.title || "");

  const { response, data } = await nodeApi.colorIdMatteForm(form);
  if (!response.ok) throw new Error(data.error || "Color ID matte failed.");

  return {
    url: data.image.localUrl,
    type: "image",
    label: data.image.label || "Color ID Matte",
    text: data.text || "",
    cost: data.cost
  };
}

async function grabStillFrameFromVideo({ videoUrl, requestedTime, nodeTitle, workflowContext }) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = videoUrl;

  try {
    video.load();
    await waitForMediaEvent(video, "loadedmetadata");
    if (video.readyState < 2) {
      await waitForMediaEvent(video, "loadeddata");
    }

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const requested = Math.max(0, Number(requestedTime) || 0);
    const targetTime = duration ? Math.min(requested, Math.max(0, duration - 0.04)) : requested;
    if (targetTime > 0.01) {
      await seekVideoFrame(video, targetTime);
    }

    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) throw new Error("Could not read video dimensions.");

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, width, height);
    const blob = await canvasToBlob(canvas, "image/png");
    const fileName = `${safeStillFrameName(nodeTitle)}-${formatFrameTime(targetTime)}.png`;
    const form = new FormData();
    appendWorkflowContextFormFields(form, workflowContext);
    form.append("asset", new File([blob], fileName, { type: "image/png" }));

    const { response, data } = await nodeApi.uploadAsset(form, "Still frame upload");
    if (!response.ok) throw new Error(data.error || "Could not save still frame.");

    return {
      url: data.asset.localUrl,
      type: "image",
      label: `Still ${formatFrameTime(targetTime)}`,
      text: "",
      seed: null,
      cost: null
    };
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

function waitForMediaEvent(element, eventName) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      element.removeEventListener(eventName, handleEvent);
      element.removeEventListener("error", handleError);
    };
    const handleEvent = () => {
      cleanup();
      resolve();
    };
    const handleError = () => {
      cleanup();
      reject(new Error("Could not load video."));
    };
    element.addEventListener(eventName, handleEvent, { once: true });
    element.addEventListener("error", handleError, { once: true });
  });
}

function seekVideoFrame(video, time) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener("seeked", handleSeeked);
      video.removeEventListener("error", handleError);
    };
    const handleSeeked = () => {
      cleanup();
      resolve();
    };
    const handleError = () => {
      cleanup();
      reject(new Error("Could not seek video."));
    };
    video.addEventListener("seeked", handleSeeked, { once: true });
    video.addEventListener("error", handleError, { once: true });
    video.currentTime = time;
  });
}

function safeStillFrameName(value) {
  return String(value || "still-frame")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "still-frame";
}

function formatFrameTime(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  return `${Math.floor(value).toString().padStart(2, "0")}-${Math.round((value % 1) * 10)}`;
}

function formatTimelineTime(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(value / 60);
  const wholeSeconds = Math.floor(value % 60);
  const tenths = Math.floor((value % 1) * 10);
  return `${minutes}:${wholeSeconds.toString().padStart(2, "0")}.${tenths}`;
}

function connected3DViewUrls(incoming = {}) {
  return Object.fromEntries(
    model3DViewInputs
      .map((view) => {
        const items = view.id === "frontImageIn" ? [...(incoming.frontImageIn || []), ...(incoming.imageIn || [])] : incoming[view.id] || [];
        const url = connectedAssetUrls(items).at(-1);
        return [view.view, url || ""];
      })
      .filter(([, url]) => url)
  );
}

function prepareAudioRun(currentNode, incoming, prompt) {
  const sourceAudioUrl = incoming.audioIn?.length ? connectedAudioUrls(incoming.audioIn)[0] || "" : currentNode.data.sourceAudioUrl;
  return { prompt, speechInputs: connectedAudioSpeechInputs(incoming.promptIn, connectedText), sourceAudioUrl };
}

// A pre-v2 Chat result stored the expanded prompt only. Recompile locally and
// require an exact match before treating any current text as its original.
function matchesLegacyChatRecipe(saved, model, incoming, raw, byNode) {
  if (!incoming.promptIn?.some(({ source }) => source.type === "text") || hasBatchInputs(incoming)) return false;
  const sources = imageInstructionSourcesForModel(saved.settings?.model, incoming);
  if (sources.some(({ source }) => source.type === "composer")) return false;
  const refs = connectedImagePromptItems(imageReferenceConnectionsForModel(saved.settings?.model, incoming), byNode, { prompt: raw });
  const recorded = saved.inputs.filter(input => input.url);
  const items = recorded.map(input => refs.find(ref => ref.url === input.url && ref.label === input.label) || input);
  if (refs.some(ref => !items.includes(ref))) return false;
  const compile = controls => buildEffectiveImagePrompt(raw, controls, saved.settings?.aspectRatio, byNode, items);
  if (compile(sources) === saved.prompt) return true;
  try {
    const { look, controls } = assistantModelContext(model, byNode);
    const prompt = compile(sources.filter(({ source }) => source.type !== "style"));
    return ["reference", "revision", "set"].some(mode => assistantRevisionPrompt(prompt, look, controls, mode) === saved.prompt);
  } catch {
    return false; // An incomplete current graph cannot verify the old revision.
  }
}

async function prepareImageRun(currentNode, incoming, currentIncomingByNode, basePrompt, generationProvider, batch = false) {
  const isSegmentation = isSam3ImageModel(currentNode.data.model);
  const referenceConnections = isSegmentation ? incoming.imagePromptIn || [] : imageReferenceConnectionsForModel(currentNode.data.model, incoming);
  assertCharacterOutputReferences(referenceConnections);
  const referenceIssue = imageModelRunIssue(currentNode.data.model, incoming, generationProvider, currentNode.data);
  if (referenceIssue) throw new Error(referenceIssue);
  const aspectRatio = isSegmentation ? currentNode.data.aspectRatio : await resolveImageModelAspectRatio(currentNode, incoming);
  const imageInstructionSources = imageInstructionSourcesForModel(currentNode.data.model, incoming);
  const imagePromptItems = connectedImagePromptItems(
    referenceConnections,
    currentIncomingByNode,
    { includeComposerCharacterBindings: true, prompt: basePrompt, captureTitles: true }
  );
  const prompt = isSegmentation
    ? basePrompt
    : buildEffectiveImagePrompt(basePrompt, imageInstructionSources, aspectRatio, currentIncomingByNode, imagePromptItems);
  return { prompt, aspectRatio, imagePromptItems, recipeContext: { incoming, batch, provider: generationProvider, originalPrompt: basePrompt, readText: connectedText } };
}

function prepareVideoRun(currentNode, incoming, currentIncomingByNode, basePrompt) {
  const supportsVideoCharacters = videoModelSupportsCharacterInput(currentNode.data.model);
  const compatibleVideoIncoming = {
    ...incoming,
    ...(!supportsVideoCharacters ? { characterIn: [] } : {}),
    ...(!videoModelSupportsFilmDirector(currentNode.data.model) ? { directorIn: [] } : {})
  };
  const videoIncoming = expandVideoDirectorPackageIncoming(compatibleVideoIncoming, currentIncomingByNode, {
    includeCharacters: supportsVideoCharacters
  });
  assertCharacterOutputReferences(videoIncoming.characterIn);
  const prompt = buildVideoModelPrompt(currentNode, basePrompt, videoIncoming, currentIncomingByNode);
  return { prompt, incoming: videoIncoming };
}

async function runVideoModelGeneration({ node, prompt, incoming, incomingByNode, projectId, projectName, workflowContext, index }) {
  const issue = videoDirectorRunIssue(node, incoming, incomingByNode);
  if (issue) throw new Error(issue);
  const directorSource = videoModelSupportsFilmDirector(node.data.model) ? connectedDirectorPackageSource(incoming.directorIn) : null;
  const filmDirector = directorPackageForVideo(directorSource, incomingByNode);
  const effectiveModel = normalizeFilmDirectorVideoModel(filmDirector?.videoModel, node.data.model) || node.data.model;
  const characterConnections = videoModelSupportsCharacterInput(node.data.model) ? incoming.characterIn : [];
  const characterReferences = connectedCharacterReferences(characterConnections, { prompt });
  const characterVoices = connectedCharacterVoiceUrls(characterConnections);
  const collectedImageItems = [
    ...connectedAssetItems(incoming.referenceImageIn, { prompt }),
    ...characterReferences.map((item) => ({ url: item.url, label: item.label, type: "image" }))
  ];
  const collectedVideoItems = connectedAssetItems(incoming.referenceVideoIn, { prompt });
  // HappyWan binds authored aliases before the server deduplicates media.
  const referenceImageItems = isHappyWanModel(effectiveModel) ? collectedImageItems : uniqueAssetItems(collectedImageItems);
  const referenceVideoItems = isHappyWanModel(effectiveModel) ? collectedVideoItems : uniqueAssetItems(collectedVideoItems);
  const characterVoiceReferences = characterVoiceReferenceInputs(incoming);
  const collectedAudioItems = connectedAssetItems(incoming.referenceAudioIn, { prompt });
  const referenceAudioItems = (isHappyWanModel(effectiveModel) ? collectedAudioItems : uniqueAssetItems(collectedAudioItems)).map(item => {
    const voice = characterVoiceReferences.find(({ source, url }) => url === item.url && characterConnections?.some(connection => connection.source.id === source.id));
    // A direct voice wire must not steal the same Character's image alias.
    return voice ? { ...item, label: `Character voice ${characterTag(voice.source)}` } : item;
  });
  const characterVoiceItems = characterVoices.map((url, index) => ({ url, label: `Character voice ${index + 1}`, type: "audio" }));
  const combinedAudioItems = [...referenceAudioItems, ...characterVoiceItems];
  const audioItems = isHappyWanModel(effectiveModel) ? combinedAudioItems : uniqueAssetItems(combinedAudioItems);
  const request = buildVideoGenerationRequest({
    node,
    prompt,
    workflowContext,
    projectId,
    projectName,
    startFrameUrls: connectedAssetUrls(incoming.startFrameIn),
    endFrameUrls: connectedAssetUrls(incoming.endFrameIn),
    referenceImageUrls: referenceImageItems.map((item) => item.url),
    referenceImageLabels: referenceImageItems.map((item) => item.label),
    characterReferenceUrls: characterReferences.map((item) => item.url),
    characterReferenceLabels: characterReferences.map((item) => item.label),
    referenceVideoUrls: referenceVideoItems.map((item) => item.url),
    referenceVideoLabels: referenceVideoItems.map((item) => item.label),
    referenceAudioUrls: audioItems.map((item) => item.url),
    referenceAudioLabels: audioItems.map((item) => item.label),
    characterVoiceReferences,
    filmDirector
  });
  const { response, data } = await nodeApi.generateVideo(request);
  if (!response.ok) throw new Error(`Run ${index + 1}: ${data.error || "Video generation failed."}`);

  return normalizeVideoGenerationResult(data, index, request);
}

async function runUtilityVideoGeneration({ node, prompt, incoming, projectId, projectName, workflowContext, index }) {
  const model = normalizedUtilityVideoModelName(node.data.utilityVideoModel || utilityVideoModelNames.wanFunControl);
  const selectedColor = normalizeColorIdMatteColor(node.data.colorIdMatteColor);
  const { response, data } = await nodeApi.utilityVideo(buildUtilityVideoRequest({
    node,
    prompt,
    model,
    workflowContext,
    projectId,
    projectName,
    referenceImageUrls: connectedAssetUrls(incoming.referenceImageIn),
    referenceVideoUrls: connectedAssetUrls(incoming.referenceVideoIn),
    maskVideoUrls: connectedAssetUrls(incoming.maskVideoIn),
    canvasVideoUrls: connectedAssetUrls(incoming.canvasVideoIn),
    colorIdMatte: {
      selectedColor: selectedColor ? rgbToHex(selectedColor) : "",
      tolerance: colorIdMatteTolerance(node.data.colorIdMatteTolerance),
      sampleRadius: colorIdMatteSampleRadius(node.data.colorIdMatteSampleRadius),
      invert: Boolean(node.data.colorIdMatteInvert),
      matteName: node.data.colorIdMatteName || "",
      mattes: colorIdMatteRunColors(node.data).map((item) => ({
        id: item.id,
        name: item.name,
        selectedColor: rgbToHex(item.color)
      })),
      blur: colorIdMatteBlur(node.data.colorIdMatteBlur),
      expand: colorIdMatteExpand(node.data.colorIdMatteExpand),
      startTime: node.data.colorIdMatteStartTime ?? "",
      endTime: node.data.colorIdMatteEndTime ?? "",
      outputFormat: node.data.colorIdMatteOutputFormat || "mp4"
    },
    compositeVideo: {
      invertMask: Boolean(node.data.compositeInvertMask),
      maskBlur: colorIdMatteBlur(node.data.compositeMaskBlur),
      maskExpand: colorIdMatteExpand(node.data.compositeMaskExpand),
      outputFormat: node.data.compositeOutputFormat || "mp4"
    },
    voidNumFrames: normalizeVoidVideoFrameCount(node.data.voidNumFrames)
  }), "Utility video");
  if (!response.ok) throw new Error(`Run ${index + 1}: ${data.error || "Utility video failed."}`);

  return normalizeUtilityVideoGenerationResult(data, index);
}

function connectedPreviewSources(items = [], incomingByNode = {}) {
  return items
    .flatMap(({ source, edge }) => {
      if (source.type === "batch") {
        return batchPreviewSources(source, edge.from.port, incomingByNode[source.id], wire => connectedPreviewSources([wire])[0]);
      }
      if (source.type === "editor") return { id: `${source.id}:${edge.from.port}`, sourceNodeId: source.id, sourcePort: edge.from.port,
        label: sourceLabel(source), type: "video", items: [], editorTimeline: normalizeEditorTimeline(source.data.editorTimeline), editorStills: source.data.editorStills || [] };
      const sourceType = previewMediaType(source, edge);
      const resultItems = previewSourceResultItems(source, edge, sourceType);
      if (!resultItems.length) return null;
      const outputSpecificLabel = (
        source.type === "storyboard" ||
        source.type === "autoAspect" ||
        (source.type === "utility" && isUtilityAutoAspectModel(source.data?.utilityImageModel))
      ) && resultItems.length === 1 ? resultItems[0]?.label : "";
      const sourceName = outputSpecificLabel || sourceLabel(source);
      const selectedResultIndex = isReframeNode(source) ? normalizeCameraCoverageData(source.data).selectedResultIndex : Math.trunc(Number(source.data.selectedResultIndex));
      return {
        id: `${source.id}:${edge.from.port}`,
        sourceNodeId: source.id,
        sourceNodeType: source.type,
        sourcePort: edge.from.port,
        label: sourceName,
        type: sourceType,
        items: resultItems.map((item, index, allItems) => ({
          ...item,
          sourceNodeId: source.id,
          sourceResultIndex: index,
          comparisonLabel: allItems.length > 1 ? item.label : outputSpecificLabel || source.data.title,
          sourceSelectedResult: index === selectedResultIndex || (!isReframeNode(source) && item.url === source.data.resultUrl),
          type: item.type || sourceType,
          label: (["explore", "vector"].includes(source.type) || isReframeNode(source) || isLayersNode(source)) && item.label ? item.label : allItems.length > 1 ? `${sourceName} ${index + 1}` : sourceName
        }))
      };
    })
    .filter(Boolean);
}

function previewSourceResultItems(source, edge, sourceType = "image") {
  if (!source) return [];
  if (source.type === "imageEditor") return edge?.from?.port === "imageOut" ? normalizeImageEditorData(source.data).resultItems : [];
  if (isLayersNode(source)) return edge?.from?.port === "utilityOut" ? normalizeLayersData(source.data).resultItems : [];
  if (isReframeNode(source)) return edge?.from?.port === reframeOutputPort(source) ? normalizeCameraCoverageData(source.data).resultItems : [];
  if (source.type === "vector") return edge?.from?.port === "imageOut" ? normalizeVectorData(source.data).resultItems : [];
  if (source.type === "explore" && edge?.from?.port !== "imageOut") return [];
  if (
    source.type === "storyboard" ||
    source.type === "autoAspect" ||
    (source.type === "utility" && isUtilityAutoAspectModel(source.data?.utilityImageModel) && autoAspectRatioFromOutputPort(edge?.from?.port))
  ) {
    const outputItem = connectedOutputItem(source, edge);
    return outputItem?.url ? [{ ...outputItem, type: outputItem.type || sourceType }] : [];
  }

  const resultItems = normalizedResultItems(source.data?.resultItems, source.data?.resultUrl, sourceType);
  if (isCoverageNode(source) && resultItems.length) return coveragePreviewItems(resultItems);
  if (resultItems.length) return resultItems;

  const outputItem = connectedOutputItem(source, edge);
  if (outputItem?.url) return [{ ...outputItem, type: outputItem.type || sourceType }];

  const localUrl = source.data?.localUrl || source.data?.asset?.localUrl || "";
  if (!localUrl) return [];
  return [{
    url: localUrl,
    type: sourceType,
    label: sourceLabel(source),
    fileName: source.data?.fileName || fileNameFromLocalUrl(localUrl),
    mimeType: source.data?.mimeType || mimeForOutputItem({ url: localUrl, type: sourceType })
  }];
}

function normalizedPreviewLayoutItems(items = []) {
  return (Array.isArray(items) ? items : [])
    .map((item, index) => {
      const url = String(item?.url || "").trim();
      if (!url) return null;
      const width = previewLayoutDimension(item?.width || item?.naturalWidth);
      const height = previewLayoutDimension(item?.height || item?.naturalHeight);
      const sourceUrl = String(item?.sourceUrl || url).trim();
      return {
        id: String(item?.id || `layout-${index}-${url}`).slice(0, 120),
        url,
        sourceUrl,
        thumbnailUrl: String(item?.thumbnailUrl || "").trim(),
        type: "image",
        label: item?.label || item?.fileName || fileNameFromLocalUrl(url) || `Layout image ${index + 1}`,
        fileName: item?.fileName || fileNameFromLocalUrl(url),
        mimeType: item?.mimeType || mimeForOutputItem({ url, type: "image" }),
        ...(width && height ? { width, height } : {})
      };
    })
    .filter(Boolean);
}

function createPreviewLayoutItem(item) {
  const url = String(item?.url || "").trim();
  const width = previewLayoutDimension(item?.width || item?.naturalWidth);
  const height = previewLayoutDimension(item?.height || item?.naturalHeight);
  const sourceUrl = String(item?.sourceUrl || url).trim();
  return {
    id: `layout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    url,
    sourceUrl,
    thumbnailUrl: String(item?.thumbnailUrl || "").trim(),
    type: "image",
    label: item?.label || item?.fileName || fileNameFromLocalUrl(url) || "Layout image",
    fileName: item?.fileName || fileNameFromLocalUrl(url),
    mimeType: item?.mimeType || mimeForOutputItem({ url, type: "image" }),
    ...(width && height ? { width, height } : {})
  };
}

function normalizedPreviewLayoutHiddenUrls(urls = []) {
  return [...new Set((Array.isArray(urls) ? urls : [])
    .map((url) => String(url || "").trim())
    .filter(Boolean))];
}

function previewLayoutImageItems(items = []) {
  const seen = new Set();
  return (Array.isArray(items) ? items : [])
    .filter((item) => item?.type === "image" && item.url)
    .map((item) => ({ ...item, sourceUrl: item.sourceUrl || item.url }))
    .filter((item) => {
      const key = String(item.sourceUrl || item.url || "").trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function previewLayoutSourceItems(source = null) {
  if (source?.editorTimeline) return previewLayoutImageItems(source.editorStills);
  const items = Array.isArray(source?.items) ? source.items : [];
  const storyboardLayoutItems = items.flatMap((item) => (
    Array.isArray(item?.layoutItems) ? item.layoutItems : []
  ));
  return previewLayoutImageItems(storyboardLayoutItems.length ? storyboardLayoutItems : items);
}

function mergePreviewImagesIntoLayout(layoutItems = [], sourceItems = [], hiddenUrls = []) {
  const hidden = new Set(normalizedPreviewLayoutHiddenUrls(hiddenUrls));
  const existing = new Set();
  const nextItems = normalizedPreviewLayoutItems(layoutItems);
  nextItems.forEach((item) => {
    if (item.url) existing.add(item.url);
    if (item.sourceUrl) existing.add(item.sourceUrl);
  });

  previewLayoutImageItems(sourceItems).forEach((item) => {
    const sourceUrl = String(item.sourceUrl || item.url || "").trim();
    if (!sourceUrl || hidden.has(sourceUrl) || hidden.has(item.url) || existing.has(sourceUrl) || existing.has(item.url)) return;
    const nextItem = createPreviewLayoutItem({ ...item, sourceUrl });
    nextItems.push(nextItem);
    existing.add(nextItem.url);
    existing.add(nextItem.sourceUrl);
  });

  return nextItems;
}

function previewLayoutDimension(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
}

function previewLayoutAspectValue(item = {}) {
  const width = previewLayoutDimension(item.width);
  const height = previewLayoutDimension(item.height);
  return width && height ? `${width} / ${height}` : "16 / 9";
}

function comparisonHandleScale(zoom) {
  return String(1 / Math.max(0.4, zoom));
}

function previewLayoutColumnCount(items = []) {
  return Math.max(1, Math.min(3, items.length || 1));
}

function previewLayoutExportCaption(item, index = 0) {
  const label = String(item?.label || "").replace(/\s+/g, " ").trim();
  if (isUsefulPreviewLayoutCaption(label, item)) return label;
  return `Frame ${index + 1}.`;
}

function isUsefulPreviewLayoutCaption(label = "", item = {}) {
  if (!label) return false;
  const fileName = String(item?.fileName || fileNameFromLocalUrl(item?.url) || "").trim();
  const fileBase = fileName ? fileName.replace(/\.[A-Za-z0-9]+$/, "") : "";
  if (label === fileName || label === fileBase) return false;
  if (/\.(png|jpe?g|webp|gif|mp4|mov|webm)$/i.test(label)) return false;
  if (/^20\d{2}-\d{2}-\d{2}T\d{2}/.test(label)) return false;
  if (/\bgenerated\s+(image|video)\s*,?\s+unique\s+id\b/i.test(label)) return false;
  return true;
}

function samePreviewLayoutItems(first = [], second = []) {
  if (first.length !== second.length) return false;
  return first.every((item, index) => item.id === second[index]?.id && item.url === second[index]?.url && item.label === second[index]?.label);
}

async function createEditedPreviewLayoutImageBlob(sourceUrl, edit = {}) {
  const image = await loadCanvasImage(sourceUrl);
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  if (!imageWidth || !imageHeight) throw new Error("Could not read layout image dimensions.");

  const crop = edit.type === "crop"
    ? previewCropRectToPixels(edit.cropRect, imageWidth, imageHeight)
    : { x: 0, y: 0, width: imageWidth, height: imageHeight };
  const canvas = document.createElement("canvas");
  const rotateClockwise = edit.type === "rotateClockwise";
  canvas.width = Math.max(1, Math.round(rotateClockwise ? crop.height : crop.width));
  canvas.height = Math.max(1, Math.round(rotateClockwise ? crop.width : crop.height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare image editor.");

  const flipX = edit.type === "flipHorizontal";
  const flipY = edit.type === "flipVertical";
  context.save();
  if (rotateClockwise) {
    context.translate(canvas.width, 0);
    context.rotate(Math.PI / 2);
    context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  } else {
    context.translate(flipX ? canvas.width : 0, flipY ? canvas.height : 0);
    context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  }
  context.restore();

  if (edit.type === "curves") {
    applyCurveToImageData(context, canvas.width, canvas.height, edit.points);
  }

  if (edit.type === "tone") {
    applyImageAdjustmentsToCanvas(context, canvas.width, canvas.height, edit.adjustments, edit.points);
  }

  if (edit.type === "text") {
    drawPreviewTextOverlay(context, canvas.width, canvas.height, edit.overlay);
  }

  return canvasToBlob(canvas, "image/png", "Could not update layout image.");
}

function normalizePreviewTextOverlay(overlay = {}) {
  const safeColor = /^#[0-9a-f]{6}$/i.test(String(overlay?.color || "")) ? String(overlay.color) : "#f4f0e8";
  const safeFont = String(overlay?.font || "Inter").replace(/[^\w\s"',-]/g, "").trim() || "Inter";
  return {
    text: String(overlay?.text || "").slice(0, 220),
    x: clamp(Number(overlay?.x) || 50, 0, 100),
    y: clamp(Number(overlay?.y) || 50, 0, 100),
    size: clamp(Number(overlay?.size) || 7, 2, 24),
    color: safeColor,
    font: safeFont
  };
}

function wrapCanvasTextLines(context, text, maxWidth, maxLines = 8) {
  const output = [];
  const paragraphs = String(text || "").split(/\r?\n/);
  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      output.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) {
        output.push(line);
        line = word;
      } else {
        line = candidate;
      }
      if (output.length >= maxLines) break;
    }
    if (output.length >= maxLines) break;
    if (line) output.push(line);
    if (output.length >= maxLines) break;
  }
  return output.slice(0, maxLines);
}

function drawPreviewTextOverlay(context, width, height, overlay = {}) {
  const normalized = normalizePreviewTextOverlay(overlay);
  if (!normalized.text.trim()) return;
  const fontSize = Math.max(10, Math.round(Math.min(width, height) * (normalized.size / 100)));
  const x = (normalized.x / 100) * width;
  const y = (normalized.y / 100) * height;
  const maxWidth = width * 0.86;
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `700 ${fontSize}px "${normalized.font}", Arial, sans-serif`;
  const lines = wrapCanvasTextLines(context, normalized.text, maxWidth, 8);
  const lineHeight = fontSize * 1.14;
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  context.fillStyle = normalized.color;
  lines.forEach((line, index) => {
    context.fillText(line, x, startY + index * lineHeight, maxWidth);
  });
  context.restore();
}


function previewCropRectToPixels(rect, imageWidth, imageHeight) {
  const source = rect && typeof rect === "object" ? rect : {};
  const widthPct = clamp(Number(source.width) || 100, 1, 100);
  const heightPct = clamp(Number(source.height) || 100, 1, 100);
  const xPct = clamp(Number(source.x) || 0, 0, 100 - widthPct);
  const yPct = clamp(Number(source.y) || 0, 0, 100 - heightPct);
  return {
    x: Math.round((xPct / 100) * imageWidth),
    y: Math.round((yPct / 100) * imageHeight),
    width: Math.max(1, Math.round((widthPct / 100) * imageWidth)),
    height: Math.max(1, Math.round((heightPct / 100) * imageHeight))
  };
}

function previewVideoSourceForNode(node, incomingByNode) {
  if (node?.type !== "preview" || node.data.previewTab === "compare") return null;
  const previewSources = connectedPreviewSources(incomingByNode?.[node.id]?.sourceIn, incomingByNode);
  const { item } = previewSelectionForNode(node, previewSources);
  return item?.type === "video" ? item : null;
}

function previewSelectionForNode(node, previewSources = []) {
  if (!previewSources.length) return { source: null, item: null, itemIndex: 0 };
  const data = node?.data || {};
  const source =
    selectedPreviewSource(previewSources, data.previewSourceId) ||
    previewSources.find((previewSource) => previewSource.items.some((item) => item.sourceSelectedResult)) ||
    previewSources.at(-1);
  const itemIndex = previewSelectedItemIndexForSource(node, source);
  return {
    source,
    item: source?.items?.[itemIndex] || null,
    itemIndex
  };
}

function previewSelectionPatch(source, index) {
  const item = source.items[index];
  return {
    previewSourceId: source.id,
    previewItemIndex: index,
    previewBatchPick: item?.batchSlotId ? { slotId: item.batchSlotId, url: item.url } : undefined
  };
}

function previewSelectedItemIndexForSource(node, source) {
  const items = source?.items || [];
  const pick = node.data.previewBatchPick;
  if (pick && source?.sourceNodeType === "batch" && node.data.previewSourceId === source.id) {
    const index = items.findIndex(item => item.batchSlotId === pick.slotId && item.url === pick.url);
    if (index >= 0) return index;
  }
  const sourceSelectedIndex = items.findIndex((item) => item.sourceSelectedResult);
  return sourceSelectedIndex >= 0 ? sourceSelectedIndex : 0;
}

function selectedPreviewSource(sources = [], selectedId) {
  if (!sources.length) return null;
  return sources.find((source) => source.id === selectedId) || sources.at(-1);
}

function previewMediaType(source, edge) {
  if (source.type === "editor") return "video";
  if (source.type === "audio" || source.type === "audioModel" || (source.type === "character" && edge?.from?.port === "voiceOut")) return "audio";
  if (source.type === "storyboard" && storyboardOutputItem(source, edge)) return "image";
  if (source.type === "autoAspect" && autoAspectOutputItem(source, edge)) return "image";
  if (source.type === "utility" && isUtilityAutoAspectModel(source.data?.utilityImageModel) && autoAspectOutputItem(source, edge)) return "image";
  if (source.type === "utility") return utilityResultType(source);
  if (source.type === "model3d") return "model3d";
  if (source.type === "video" || source.type === "videoModel") return "video";
  if (/\.(glb|gltf)$/i.test(source.data.resultUrl || "")) return "model3d";
  if (/\.(mp4|mov|webm)$/i.test(source.data.resultUrl || "")) return "video";
  return "image";
}

function connectedImagePromptItems(items = [], incomingByNode = null, options = {}) {
  const includeComposerCharacterBindings = options.includeComposerCharacterBindings !== false;
  const prompt = String(options.prompt || "");
  const namedCharacterReferences = includeComposerCharacterBindings && activeConnectedCharacterSources(items, incomingByNode).length > 1;
  const uniqueItems = new Map();

  items
    .flatMap(({ source, edge }) => {
      if (source.type === "style") return filmStillGradeReferences([{ source }]);
      const outputItem = connectedOutputItem(source, edge);
      const outputUrl = outputItem?.url || connectedOutputUrl(source, edge);
      if (!outputUrl) return null;
      if (source.type === "character") {
        if (edge?.from?.port === "voiceOut") return null;
        return { url: outputUrl, label: characterReferenceLabel(source), referenceSourceId: source.id };
      }
      if (source.type === "transfer") return { url: outputUrl, label: moodBoardOutputFileName, referenceSourceId: source.id };
      if (source.type === "composer") {
        if (!includeComposerCharacterBindings) {
          return { url: outputUrl, label: sourceLabel(source) };
        }
        return [
          { url: outputUrl, label: "Input guide image" },
          ...composerCharacterBindingsForSource(source, incomingByNode).map((binding) => ({
            url: characterOutputReference(binding.source.data)?.url || "",
            referenceSourceId: binding.source.id,
            label: composerCharacterReferenceLabel(binding, namedCharacterReferences)
          }))
        ];
      }
      return {
        url: outputUrl,
        ...(options.captureTitles ? { sourceTitle: source.data.title } : {}),
        label: edge?.to?.port === "imagePromptIn"
          ? taggedReferenceLabel(prompt, source.data.title || sourceLabel(source), outputItem?.label || sourceLabel(source))
          : outputItem?.label || sourceLabel(source)
      };
    })
    .filter(Boolean)
    .forEach((item) => {
      uniqueItems.set(`${item.url}|${item.label}`, item);
    });

  return [...uniqueItems.values()];
}

function composerCharacterBindingsForItems(items = [], incomingByNode = null) {
  const bindings = new Map();
  items.forEach(({ source }) => {
    composerCharacterBindingsForSource(source, incomingByNode).forEach((binding) => {
      bindings.set(`${source.id}:${binding.maquette.id}:${binding.source.id}`, binding);
    });
  });
  return [...bindings.values()];
}

function composerCharacterBindingsForSource(source, incomingByNode = null) {
  if (!isActiveComposerSource(source) || !incomingByNode) return [];
  const incoming = incomingByNode[source.id] || {};
  const maquettes = normalizedComposerScene(source.data?.composerScene).maquettes;

  return maquettes
    .map((maquette, index) => {
      const portId = composerCharacterPortId(maquette.id);
      const connection = (incoming[portId] || [])
        .filter(({ source: characterSource, edge }) =>
          edge.from.port !== "voiceOut" &&
          characterSource.type === "character" &&
          characterSource.data.locked &&
          characterSource.data.activated &&
          characterOutputReference(characterSource.data)
        )
        .at(-1);
      if (!connection) return null;
      return {
        composer: source,
        maquette,
        maquetteIndex: index,
        maquetteLabel: composerMaquetteLabel(maquette, index),
        source: connection.source
      };
    })
    .filter(Boolean);
}

function composerCharacterReferenceLabel(binding, namedCharacterReferences = false) {
  const characterName = characterTag(binding.source);
  const characterLabel = namedCharacterReferences ? `${characterName} character identity sheet` : "Character identity sheet";
  return cleanImageReferenceLabel(`Maquette ${binding.maquetteLabel} uses ${characterLabel}`);
}

function composerCharacterMappingPromptPieces(items = [], incomingByNode = null, namedCharacterReferences = false) {
  return composerCharacterBindingsForItems(items, incomingByNode)
    .flatMap((binding) => [
      `COMPOSER CHARACTER MAPPING: In the input guide image, the maquette named "${binding.maquetteLabel}" must be rendered as the character reference labeled "${composerCharacterReferenceLabel(binding, namedCharacterReferences)}". Identify the correct maquette by this Composer placement descriptor: ${composerMaquetteSpatialDescriptor(binding.maquette, binding.maquetteIndex)} Use the descriptor and placeholder color only to identify the correct guide figure, not as final appearance. Preserve that maquette's exact pose, placement, body orientation, scale, crop, silhouette, occlusion, and foreground/background relationship. Replace only the placeholder maquette identity with that character's identity, wardrobe, body proportions, face, and styling. The character reference for this maquette is identity-only; do not copy its pose, stance, portrait posture, camera angle, crop, expression, lighting, or background. Retarget the character onto the maquette's exact visible body layout, including head angle, shoulder line, torso direction, arm angles, hand positions, leg angles, foot positions, body balance, and silhouette footprint.`,
      characterGenerationPhysicalDetailsPrompt(binding.source.data),
      characterTraitPrompt(binding.source.data)
    ])
    .filter(Boolean);
}

function composerMaquetteSpatialDescriptor(maquette = {}, index = 0) {
  const x = finiteNumber(maquette.x, 0);
  const y = finiteNumber(maquette.y, 0);
  const z = finiteNumber(maquette.z, 0);
  const scale = finiteNumber(maquette.scale, 1);
  const rotationY = finiteNumber(maquette.rotY, 0);
  const horizontal = x <= -0.75 ? "left side" : x >= 0.75 ? "right side" : Math.abs(x) <= 0.25 ? "center" : x < 0 ? "slightly left of center" : "slightly right of center";
  const depth = z <= -0.75 ? "front/foreground area" : z >= 0.75 ? "back/background area" : Math.abs(z) <= 0.25 ? "middle depth" : z < 0 ? "front-middle depth" : "back-middle depth";
  const height = y <= -0.35 ? "low in the scene" : y >= 0.35 ? "high in the scene" : "near ground level";
  const color = maquette.color ? ` visible placeholder color ${maquette.color},` : "";
  return `maquette ${index + 1},${color} ${horizontal}, ${depth}, ${height}, scene position x ${x.toFixed(2)}, y ${y.toFixed(2)}, z ${z.toFixed(2)}, scale ${scale.toFixed(2)}, y rotation ${rotationY.toFixed(0)} degrees.`;
}

function cleanImageReferenceLabel(value) {
  return String(value || "")
    .replace(/[^A-Za-z0-9_. -]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

async function resolveImageModelAspectRatio(node, incoming = {}) {
  const configuredAspectRatio = node.data.aspectRatio || "16:9";
  if (!isAutoImageAspectRatio(configuredAspectRatio)) {
    return normalizeImageModelAspectRatio(configuredAspectRatio, node.data.model);
  }

  const imageUrl = imageModelAutoAspectInputUrls(incoming, node.data.model)[0];
  if (!imageUrl) {
    throw new Error("Auto aspect ratio needs a connected image.");
  }

  const dimensions = await imageDimensionsFromUrl(imageUrl);
  if (!dimensions) {
    throw new Error("Could not read the connected image size for Auto aspect ratio.");
  }

  return closestAspectRatio(dimensions.width / Math.max(1, dimensions.height), imageModelSupportedAspectRatios(node.data.model));
}

function imageModelAutoAspectInputUrls(incoming = {}, model = "") {
  const portIds = [
    "imagePromptIn",
    "cameraIn",
    "transferIn"
  ];
  return portIds
    .flatMap((portId) => incoming[portId] || [])
    .map(({ source, edge }) => {
      const url = connectedOutputUrl(source, edge);
      if (!url) return "";
      return previewMediaType(source, edge) === "image" ? url : "";
    })
    .filter(Boolean);
}

async function imageDimensionsFromUrl(url) {
  try {
    const image = await loadCanvasImage(url);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    return width > 0 && height > 0 ? { width, height } : null;
  } catch {
    return null;
  }
}

async function createColorIdMatteBlob(imageUrl, color, { tolerance = 0, invert = false } = {}) {
  const image = await loadCanvasImage(imageUrl);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const sourceCanvas = document.createElement("canvas");
  const sourceImageData = drawColorIdMattePickerCanvas(sourceCanvas, image);
  const mask = colorIdMatteImageData(sourceImageData, color, tolerance, invert);

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = width;
  maskCanvas.height = height;
  maskCanvas.getContext("2d").putImageData(mask.imageData, 0, 0);

  return new Promise((resolve, reject) => {
    maskCanvas.toBlob((blob) => {
      if (blob) {
        resolve({
          blob,
          width,
          height,
          matchedPixels: mask.matchedPixels
        });
      } else {
        reject(new Error("Could not create Color ID matte."));
      }
    }, "image/png");
  });
}

function normalizeChoice(value, options = [], fallback) {
  return options.includes(value) ? value : fallback;
}

function activeImageInstructionLabels(items = [], incomingByNode = null) {
  return [
    ...new Set(
      items
        .filter(({ source, edge }) => edge?.to?.port === "imagePromptIn" || isActiveComposerSource(source) || promptPiecesForSource(source).length)
        .map(({ source, edge }) => edge?.to?.port === "imagePromptIn"
          ? "Image reference"
          : ({
              camera: "Camera",
              composer: composerCharacterBindingsForSource(source, incomingByNode).length ? "Composer guide + character map" : "Composer guide",
              style: "Style",
              explore: "Image reference",
              transfer: "Mood Board",
              character: "Character identity"
            })[source.type])
        .filter(Boolean)
    )
  ];
}

function buildEffectiveImagePrompt(prompt, items = [], aspectRatio, incomingByNode = null, imagePromptItems = []) {
  const hasTransferReference = items.some(({ source }) => source.type === "transfer" && source.data.resultUrl);
  const hasComposerGuide = items.some(({ source }) => isActiveComposerSource(source));
  const characterSources = activeConnectedCharacterSources(items, incomingByNode);
  const namedCharacterReferences = characterSources.length > 1;
  // Count the final attachments, including edit sources and guides, not just graph connections.
  const references = new Map();
  imagePromptItems.forEach(({ referenceSourceId, label }, index) => {
    if (referenceSourceId) references.set(referenceSourceId, { number: index + 1, label });
  });
  const characterPrompt = resolveImageCharacterMentions(prompt, characterSources, references);
  const resolvedPrompt = resolveImageReferenceMentions(characterPrompt, items);
  const supportingInstructions = items
    .filter(({ source, edge }) => source.type !== "camera" && !isActiveComposerSource(source) && edge?.from?.port !== "voiceOut")
    .flatMap(({ source }) => promptPiecesForSource(source, references.get(source.id)?.number, characterSources.length))
    .filter(Boolean);
  const composerCharacterInstructions = composerCharacterMappingPromptPieces(items, incomingByNode, namedCharacterReferences);
  const cameraInstructions = items
    .filter(({ source }) => source.type === "camera")
    .flatMap(({ source }) => promptPiecesForSource(source))
    .filter(Boolean);

  if (!hasComposerGuide && !supportingInstructions.length && !cameraInstructions.length) return resolvedPrompt;

  const ratio = extractAspectRatio(aspectRatio);
  const aspectInstruction = hasTransferReference && ratio ? moodBoardAspectInstruction(ratio, moodBoardOutputFileName) : "";
  const writtenPrompt = [resolvedPrompt, ...supportingInstructions, ...composerCharacterInstructions].filter(Boolean).join("\n\n");
  const finalPrompt = hasComposerGuide ? composerReferencePrompt(writtenPrompt) : writtenPrompt;

  return [finalPrompt, aspectInstruction, ...cameraInstructions].filter(Boolean).join("\n\n");
}

function isActiveComposerSource(source) {
  return source?.type === "composer" && Boolean(source.data?.resultUrl);
}

function promptPiecesForSource(source, referenceNumber, characterCount = 0) {
  if (isReframeNode(source)) return [];
  if (source.type === "vector") return [];
  if (source.type === "explore") return [];
  if (source.type === "camera") {
    return cameraPromptPieces(source);
  }

  if (source.type === "style") {
    return [
      ...stylePromptPieces(source.data),
      gradePromptPiece(source.data)
    ].filter(Boolean);
  }

  if (source.type === "composer") {
    return [];
  }

  if (source.type === "character" && source.data.locked && source.data.activated && characterOutputReference(source.data)) {
    return characterImagePromptPieces(source, referenceNumber, characterCount);
  }

  if (source.type !== "transfer" || !source.data.activated || !source.data.resultUrl) return [];

  if (referenceNumber && characterCount) {
    return [
      `Image ${referenceNumber} (${moodBoardOutputFileName}) is a Mood Board for lighting, color, texture and contrast only. Ignore its cast, faces, clothing, props, locations and composition, even if it shows the requested action.`,
      source.data.hiddenPrompt !== transferPromptSuffix ? source.data.hiddenPrompt : ""
    ].filter(Boolean);
  }
  return [source.data.hiddenPrompt || transferPromptSuffix].filter(Boolean);
}

function stylePromptPieces(data = {}) {
  return [libraryLookPrompt(data), stylePresetPrompts[data.stylePreset || "None"] || ""].filter(Boolean);
}

function assistantLookContext(target, incomingByNode = {}) {
  const connections = (incomingByNode[target.id]?.styleIn || []).filter(({ source }) => source.type === "style");
  return normalizeAssistantLook({
    style: connections.flatMap(({ source }) => stylePromptPieces(source.data)).join("\n\n"),
    grade: connections.map(({ source }) => gradePromptPiece(source.data)).filter(Boolean).join("\n\n"),
    gradeReferenceUrls: filmStillGradeReferences(connections).map(item => item.url)
  });
}

function assistantNewModelChoice(chat, nodes, edges, env, requestedModel) {
  if (chat.data.assistantTargetId || chat.data.nodeDisabled || env.lockedIds.has(chat.id)
    || chat.data.assistantGenerateImages === false || chat.data.assistantProposePrompt === false
    || (env.activeCanvasId && chat.canvasId !== env.activeCanvasId)) return null;
  // Muted destinations are still wired. Other consumers of the Prompt output are independent.
  if (edges.some(({ from, to }) => from.nodeId === chat.id && from.port === "promptOut" && to.port === "promptIn"
    && nodes.some(node => node.id === to.nodeId && node.type === "imageModel"))) return null;
  if (env.modelPreferencesReady === false) return { error: "Wait for Image Model settings to load." };
  const { favoriteImageModel } = normalizeMyNewtFavoriteModels(nodes.find(node => node.type === "myNewt")?.data);
  const models = env.models.filter(name => !isSam3ImageModel(name) && !imageModelRunIssue(name, {}, env.provider));
  const standard = createDefaultNodeData("imageModel", nodeTypeLabel("imageModel")).model;
  const model = requestedModel || favoriteImageModel || (models.includes(standard) ? standard : models[0]);
  if (!model) return { error: "Enable a compatible Image Model in Settings before generating." };
  if (!models.includes(model)) return { error: imageModelRunIssue(model, {}, env.provider)
    || `Enable ${model} in Settings or request a different Image Model.` };
  return { model };
}

function assistantPendingModel(chat, model, provider) {
  const data = createDefaultNodeData("imageModel", nodeTypeLabel("imageModel"));
  return { id: createNodeId("imageModel"), type: "imageModel", canvasId: chat.canvasId,
    data: { ...data, ...imageModelSelectionPatch(data, model, provider) } };
}

function assistantControlScope(target, graph, edges, env) {
  const inputs = graph[target.id] || {};
  if ((env.activeCanvasId && target.canvasId !== env.activeCanvasId) || hasBatchInputs(inputs)) return null;
  const models = env.models.filter(model => !isSam3ImageModel(model) && !imageModelRunIssue(model, {}, env.provider));
  return assistantSettingsScope(target, inputs, { ...env, models, edges }, {
    formats: (model, provider) => ({ resolution: imageModelResolutionOptions(model, provider), aspectRatio: imageModelAspectRatioOptions(model, provider) }),
    tag: characterTag, usableGrade: gradePromptPiece
  });
}

function assistantControlAdditions(additions, target, env, chat) {
  const nodes = [], edges = [];
  if (!chat && !additions.size) return { nodes, edges };
  const occupied = env.occupiedPlacementRects(new Set(), target.canvasId);
  const connect = (source, port) => {
    const output = getNodeConfig(source.type).output[0];
    const from = { nodeId: source.id, port: output.id }, to = { nodeId: target.id, port };
    const issue = env.getConnectionError(from, to, [source, target]);
    if (issue) throw new Error(issue + ". No changes were made.");
    edges.push({ id: createNodeId("edge"), from, to, color: output.color });
  };
  if (chat) {
    const origin = env.placementRect(chat);
    const size = estimatedNodeRect(target);
    const position = nearbyNodePosition({ width: size.right - size.left, height: size.bottom - size.top },
      { x: origin.right + 100, y: origin.top }, occupied);
    target = { ...target, ...position };
    connect(chat, "promptIn");
    nodes.push(target);
    occupied.push(estimatedNodeRect(target));
  }
  const anchor = chat ? estimatedNodeRect(target) : env.placementRect(target);
  let y = anchor.top;
  for (const type of ["camera", "style"]) {
    if (!additions.has(type)) continue;
    const { port, patch } = additions.get(type);
    const node = { id: createNodeId(type), type, canvasId: target.canvasId,
      data: { ...createDefaultNodeData(type, nodeTypeLabel(type)), ...patch } };
    connect(node, port);
    const size = estimatedNodeRect(node);
    const width = size.right - size.left, height = size.bottom - size.top;
    Object.assign(node, nearbyNodePosition({ width, height }, { x: anchor.left - width - 100, y }, occupied));
    occupied.push(estimatedNodeRect(node));
    y = node.y + height + 80;
    nodes.push(node);
  }
  return { nodes, edges };
}

function assistantModelContext(target, incomingByNode = {}) {
  const instructions = imageInstructionSourcesForModel(target.data.model, incomingByNode[target.id] || {});
  const connections = [...new Map(instructions.filter(({ source, edge }) =>
    ["camera", "transfer", "character"].includes(source.type) && edge?.from?.port !== "voiceOut")
    .map(connection => [connection.source.id, connection])).values()];
  assertCharacterOutputReferences(connections);
  const references = connections.filter(({ source }) => source.type !== "camera").map(({ source, edge }) => {
    if (source.type === "transfer" && (!source.data.activated || !source.data.resultUrl)) {
      throw new Error("Lock the connected Mood Board before sending an Assistant request. No request was submitted.");
    }
    return {
      role: source.type === "character" ? "character" : "moodboard",
      url: connectedOutputUrl(source, edge),
      label: source.type === "character" ? characterReferenceLabel(source) : moodBoardOutputFileName,
      tag: source.type === "character" ? `@${characterTag(source)}` : "",
      instructions: promptPiecesForSource(source).join("\n\n")
    };
  });
  const characterTags = references.filter(item => item.role === "character").map(item => item.tag.toLowerCase());
  if (new Set(characterTags).size !== characterTags.length) throw new Error("Give each connected Character a distinct name so Assistant can match the correct sheet. No request was submitted.");
  return {
    look: assistantLookContext(target, incomingByNode),
    controls: normalizeAssistantControls({
      camera: connections.filter(({ source }) => source.type === "camera").flatMap(({ source }) => cameraPromptPieces(source)).join("\n\n"),
      references
    })
  };
}

async function extractCustomPaletteFromFile(file) {
  const dataUrl = await fileToDataUrl(file);
  return extractCustomPaletteFromUrl(dataUrl);
}

async function extractCustomPaletteFromUrl(url) {
  const image = await loadCanvasImage(url);
  const colors = extractDominantPaletteColors(image, 10);
  if (!colors.length) throw new Error("No usable colors found in that image.");
  return {
    colors,
    previewUrl: renderCustomPalettePreview(image, colors)
  };
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read palette image."));
    reader.readAsDataURL(file);
  });
}

function extractDominantPaletteColors(image, limit = 10) {
  return imagePaletteColors(image, limit).map(color => customPaletteColorFromRgb(color.r, color.g, color.b, color.percent));
}

function renderCustomPalettePreview(image, colors) {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 560;
  const context = canvas.getContext("2d");
  context.fillStyle = "#101010";
  context.fillRect(0, 0, canvas.width, canvas.height);
  drawImageCover(context, image, 0, 0, canvas.width, 420);

  const swatchGap = 9;
  const swatchTop = 434;
  const swatchHeight = 110;
  const swatchWidth = Math.floor((canvas.width - swatchGap * (colors.length + 1)) / Math.max(1, colors.length));
  colors.forEach((color, index) => {
    const x = swatchGap + index * (swatchWidth + swatchGap);
    context.fillStyle = color.hex;
    context.fillRect(x, swatchTop, swatchWidth, swatchHeight);
  });

  return canvas.toDataURL("image/jpeg", 0.88);
}

function normalizedCustomPaletteColors(data = {}) {
  const textColors = parseCustomPaletteText(data.customPaletteRgbText);
  if (textColors.length) return uniqueCustomPaletteColors(textColors).slice(0, 10);
  const savedColors = Array.isArray(data.customPaletteColors) ? data.customPaletteColors : [];
  return uniqueCustomPaletteColors(savedColors.map((color) => customPaletteColorFromRgb(color.r, color.g, color.b, color.percent))).slice(0, 10);
}

function parseCustomPaletteText(text = "") {
  const chunks = String(text || "").split(/[\n;]+/).map((chunk) => chunk.trim()).filter(Boolean);
  const colors = [];
  chunks.forEach((chunk) => {
    const hexMatch = chunk.match(/#?([0-9a-f]{6})\b/i);
    if (hexMatch) {
      colors.push(customPaletteColorFromHex(hexMatch[1]));
      return;
    }
    const rgbMatch = chunk.match(/(\d{1,3})\D+(\d{1,3})\D+(\d{1,3})/);
    if (rgbMatch) {
      colors.push(customPaletteColorFromRgb(rgbMatch[1], rgbMatch[2], rgbMatch[3]));
    }
  });
  return colors;
}

function uniqueCustomPaletteColors(colors = []) {
  const seen = new Set();
  return colors
    .filter((color) => Number.isFinite(color.r) && Number.isFinite(color.g) && Number.isFinite(color.b))
    .map((color) => customPaletteColorFromRgb(color.r, color.g, color.b, color.percent))
    .filter((color) => {
      const key = color.hex.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function customGradePromptPiece(data = {}) {
  const filmPrompt = filmStillGradePrompt(data);
  if (filmPrompt) return filmPrompt;
  const colors = normalizedCustomPaletteColors(data);
  if (!colors.length) return "";
  return buildColorGradePrompt({ palette: colors.map((color) => color.hex) });
}

function gradePromptPiece(data = {}) {
  const selectedGrade = normalizeStyleGradePresetName(data.gradePreset || "None");
  if (isPaletteGrade(selectedGrade)) return customGradePromptPiece(styleGradePaletteData(data));
  return styleGradePresetPrompts[selectedGrade] || "";
}

function styleOutputEnabled(data = {}) {
  const selectedPreset = data.stylePreset || "None";
  const selectedGrade = normalizeStyleGradePresetName(data.gradePreset || "None");
  const hasStyle = selectedPreset !== "None" || Boolean(libraryLookPrompt(data));
  const hasGrade = isPaletteGrade(selectedGrade) ? Boolean(gradePromptPiece(data)) : selectedGrade !== "None";
  return hasStyle || hasGrade;
}

function styleGradeLabel(data = {}) {
  const style = [libraryLookPrompt(data) ? data.libraryStyle.name || "Catalog Look" : "", data.stylePreset && data.stylePreset !== "None" ? data.stylePreset : ""].filter(Boolean).join(" + ");
  const grade = normalizeStyleGradePresetName(data.gradePreset || "None");
  const gradeLabel = isPaletteGrade(grade)
    ? (gradePromptPiece(data) ? grade === "Custom" ? "Custom Grade" : preciseColorPickerGrade : "")
    : grade !== "None" ? grade : "";
  return [style, gradeLabel].filter(Boolean).join(" + ") || "Style";
}

function customPaletteColorFromHex(value) {
  const hex = String(value || "").replace(/^#/, "").trim();
  if (!/^[0-9a-f]{6}$/i.test(hex)) return customPaletteColorFromRgb(0, 0, 0);
  return customPaletteColorFromRgb(parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16));
}

function customPaletteColorFromRgb(r, g, b, percent = null) {
  const color = {
    r: clamp(Math.round(Number(r) || 0), 0, 255),
    g: clamp(Math.round(Number(g) || 0), 0, 255),
    b: clamp(Math.round(Number(b) || 0), 0, 255),
    percent: Number.isFinite(Number(percent)) ? Number(percent) : null
  };
  color.hex = rgbToHex(color);
  const hsv = rgbToHsv(color.r, color.g, color.b);
  color.hue = hsv.hue;
  color.saturation = hsv.saturation;
  color.value = hsv.value;
  return color;
}

function customPaletteColorFromHsv(hue, saturation, value) {
  const h = ((Number(hue) || 0) % 360 + 360) % 360;
  const s = clamp(Number(saturation) || 0, 0, 100) / 100;
  const v = clamp(Number(value) || 0, 0, 100) / 100;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return customPaletteColorFromRgb(
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255)
  );
}

function rgbToHsv(r, g, b) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let hue = 0;

  if (delta) {
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue = Math.round(hue * 60);
    if (hue < 0) hue += 360;
  }

  return {
    hue,
    saturation: max === 0 ? 0 : Math.round((delta / max) * 100),
    value: Math.round(max * 100)
  };
}

function buildVideoModelPrompt(node, prompt, incoming = {}, incomingByNode = {}) {
  const directorSource = videoModelSupportsFilmDirector(node.data.model) ? connectedDirectorPackageSource(incoming.directorIn) : null;
  const filmDirector = directorPackageForVideo(directorSource, incomingByNode);
  const model = normalizeFilmDirectorVideoModel(filmDirector?.videoModel, node.data.model) || node.data.model;
  return buildEffectiveVideoPrompt(prompt, incoming, incomingByNode, model, filmDirector);
}

function buildEffectiveVideoPrompt(prompt, incoming = {}, incomingByNode = {}, model = "", director = null) {
  const visualStyle = Boolean(director?.styleReferences?.length);
  const musicVideo = directorPackageConnections(incoming.directorIn || []).some(({ source }) => filmDirectorUsesMusic(source.data.skillApproach,
    (incomingByNode[source.id]?.musicIn || []).slice(-1).map(({ source }) => ({ url: source?.data?.resultUrl }))));
  const audioUrls = [...new Set([...connectedAssetItems(incoming.referenceAudioIn, { prompt }).map(item => item.url), ...connectedCharacterVoiceUrls(incoming.characterIn)])];
  const characterInstructions = (incoming.characterIn || [])
    .flatMap(({ source }) => {
      const voiceUrl = activeCharacterVoice(source)?.localUrl;
      const audioIndex = voiceUrl && !musicVideo ? audioUrls.indexOf(voiceUrl) + 1 : null;
      return characterVideoPromptPieces(source, audioIndex, visualStyle, Boolean(director));
    })
    .filter(Boolean);
  const directVoiceInstructions = !musicVideo ? directCharacterVoiceReferencePrompts(incoming, audioUrls) : [];
  return [prompt, ...characterInstructions, ...directVoiceInstructions, storyboardVideoReferencePromptPiece(incoming.referenceImageIn, visualStyle)].filter(Boolean).join("\n\n");
}

function storyboardVideoReferencePromptPiece(items = [], visualStyle = false) {
  const hasStoryboardReference = items.some(({ source, edge }) => (
    source?.type === "storyboard" && Boolean(storyboardOutputItem(source, edge)?.url)
  ));
  if (hasStoryboardReference && visualStyle) return "Use the storyboard for shot progression, framing, blocking and continuity only. Render every shot in the visual guide's medium.";
  return hasStoryboardReference
    ? "Use the provided storyboard reference as a loose visual guide for shot progression, framing, blocking, and continuity. Do not copy it literally; prioritize the Director prompt and preserve natural live-action motion."
    : "";
}

function characterImagePromptPieces(source, referenceNumber, characterCount = 0) {
  const sheetLabel = characterReferenceLabel(source);
  const sheet = Number.isInteger(referenceNumber) ? `Image ${referenceNumber} ("${sheetLabel}")` : `The image reference labeled "${sheetLabel}"`;
  const identity = source.data.nonHumanCharacter === true
    ? `Use only this sheet for its identity and selected wardrobe. ${nonHumanCharacterIdentityPrompt}`
    : "Use only this sheet for identity, face, hair, body proportions, wardrobe and accessories. Match the facial geometry, age, skin tone and distinctive features across changes in expression, angle, lighting and style.";
  return [
    `CHARACTER REFERENCE: ${sheet} shows one character across all views. ${identity}`,
    characterCount === 1
      ? "Cast this exact character as the lead performing the requested action unless explicitly assigned another role. Give any supporting characters distinct identities."
      : "Keep this identity separate from every other character. Never blend or swap their features or wardrobe.",
    "Render the requested action and framing, not the sheet layout, poses, labels or backdrop.",
    characterGenerationPhysicalDetailsPrompt(source.data),
    characterTraitPrompt(source.data)
  ].filter(Boolean);
}

function characterVideoPromptPieces(source, audioIndex, visualStyle = false, director = false) {
  if (!source.data.locked || !source.data.activated || !characterOutputReference(source.data)) return [];
  return [
    director
      ? (visualStyle ? "" : "The connected character sheet defines identity. ") +
        `For @${characterTag(source)}, match the selected sheet's outfit exactly across cuts. It overrides conflicting wardrobe details in earlier continuity or video. Do not add layers or accessories.`
      : "The connected character sheet defines the character's visual identity and selected wardrobe. Keep the character consistent throughout the shot.",
    source.data.nonHumanCharacter === true ? `For @${characterTag(source)} only: ${nonHumanCharacterIdentityPrompt}` : "",
    characterGenerationPhysicalDetailsPrompt(source.data),
    characterTraitPrompt(source.data),
    audioIndex && activeCharacterVoice(source)
      ? characterVoicePromptForSource(source, audioIndex, characterTag(source))
      : ""
  ].filter(Boolean);
}

function characterTraitPrompt(data = {}) {
  const presetTraits = Array.isArray(data.characterTraits) ? data.characterTraits : [];
  const customTraits = String(data.customCharacterTraits || "")
    .split(",")
    .map((trait) => trait.trim())
    .filter(Boolean);
  const traits = [...new Set([...presetTraits, ...customTraits])];
  if (!traits.length) return "";
  if (data.nonHumanCharacter === true) return `The character characteristics are ${traits.join(", ")}. Express them in a way consistent with the reference's species, anatomy, and visual style, without adding human facial features or changing its design.`;
  return `The character characteristics are authentic, ${traits.join(", ")} and realistically displayed. These traits should be considered when rendering generations.`;
}

function characterPhysicalDetailsPrompt(data = {}) {
  const details = String(data.characterPhysicalDetails || "").trim();
  if (!details) return "";
  return `Defining physical details requirement: ${details}. These are identity-critical physical features. Depict them clearly, accurately, and consistently across every applicable view in the character sheet. Do not omit, soften, replace, or reinterpret these details.`;
}

function characterGenerationPhysicalDetailsPrompt(data = {}) {
  const details = String(data.characterPhysicalDetails || "").trim().replace(/[.!?]+$/, "");
  if (!details) return "";
  return `The character has ${details.charAt(0).toLowerCase()}${details.slice(1)}.`;
}

function activeCharacterWardrobe(node) {
  const wardrobes = characterWardrobesForGeneration(node?.data);
  return wardrobes.find((wardrobe) => wardrobe.id === node.data.activeWardrobeId) || null;
}

function characterWardrobeVariantId(wardrobe) {
  return wardrobe?.id || characterDefaultWardrobeId;
}

function characterSheetVariantForWardrobeId(data = {}, wardrobeId = "") {
  const targetId = wardrobeId || characterDefaultWardrobeId;
  const variants = Array.isArray(data.characterSheetVariants) ? data.characterSheetVariants : [];
  return variants.find((variant) => variant.wardrobeId === targetId) || null;
}

function characterVariantDisplayPatch(variant) {
  const generated = variant?.generated || {};
  const generatedUrl = generated.url || generated.localUrl || "";
  return {
    resultUrl: generatedUrl,
    resultItems: generatedUrl ? [{ ...generated, url: generatedUrl }] : [],
    selectedResultIndex: 0,
    fileName: generated.fileName || "",
    compiledWardrobeUrl: variant?.wardrobeUrl || ""
  };
}

function activeCharacterVoice(node) {
  const voices = Array.isArray(node?.data?.characterVoices) ? node.data.characterVoices : [];
  return voices.find((voice) => voice.id === node.data.activeVoiceId) || null;
}

function characterTag(node) {
  return cleanPromptTag(node?.data?.characterName || node?.data?.title || "Character") || "Character";
}

function activeConnectedCharacterSources(items = [], incomingByNode = null) {
  const sources = [
    ...items
      .filter(({ edge }) => edge?.from?.port !== "voiceOut")
      .map(({ source }) => source)
      .filter((source) => source.type === "character" && source.data.locked && source.data.activated && characterOutputReference(source.data)),
    ...composerCharacterBindingsForItems(items, incomingByNode).map((binding) => binding.source)
  ];
  const uniqueSources = new Map();
  sources.forEach((source) => {
    uniqueSources.set(source.id, source);
  });
  return [...uniqueSources.values()];
}

function resolveImageCharacterMentions(prompt, characterSources = [], references = new Map()) {
  return characterSources.reduce((value, source) => {
    const reference = references.get(source.id);
    const replacement = reference
      ? `the character from Image ${reference.number} ("${reference.label}")`
      : `the character from the image reference labeled "${characterReferenceLabel(source)}"`;
    return replacePromptTag(value, characterTag(source), replacement);
  }, String(prompt || ""));
}

function resolveImageReferenceMentions(prompt, items = []) {
  const referencesByTag = new Map();
  items.forEach(({ source, edge }) => {
    if (edge?.to?.port !== "imagePromptIn" || source.type === "character" || !connectedOutputItem(source, edge)?.url) return;
    const tag = cleanPromptTag(source.data.title || sourceLabel(source));
    if (tag) referencesByTag.set(tag.toLowerCase(), tag);
  });

  return resolveTaggedImageReferences(prompt, [...referencesByTag.values()]);
}

function replacePromptTag(prompt, tag, replacement) {
  const pattern = new RegExp(`(?:\\b(?:a|an|the)[ \\t]+)?@${escapeRegExp(tag)}(?![A-Za-z0-9_-])`, "gi");
  return String(prompt || "").replace(pattern, (match, offset) => (
    offset === 0
      ? `${replacement.charAt(0).toUpperCase()}${replacement.slice(1)}`
      : replacement
  ));
}

function characterReferenceLabel(node) {
  return `${characterTag(node)} Character Sheet`;
}

function cameraPromptPieces(source) {
  const instruction = imageCameraInstruction(source.data);
  return instruction ? [instruction] : [];
}

function hasCameraPreset(source) {
  return cameraPromptPieces(source).length > 0;
}

function cameraLabel(source) {
  const labels = [source.data.shotPreset, source.data.lensPreset, source.data.typePreset].filter((value) => value && value !== "None");
  return labels.length ? labels.join(" + ") : "Camera";
}

function connectedSummary(items = [], fallback) {
  if (!items.length) return fallback;
  if (items.length === 1) return sourceLabel(items[0].source);
  return `${items.length} connected`;
}

function autoAspectSourceSummary(items = [], fallback) {
  if (!items.length) return fallback;
  if (items.length === 1) {
    const source = items[0].source;
    return source?.data?.title || nodeTypeLabel(source?.type) || fallback;
  }
  return `${items.length} connected`;
}

function sourceLabel(source) {
  if (source.type === "audioModel") return source.data.title || "Audio Model";
  if (source.type === "camera") return cameraLabel(source);
  if (source.type === "composer") return source.data.title || "Composer";
  if (source.type === "storyboard") return source.data.title || "Storyboard";
  if (source.type === "skillDirector") {
    const title = String(source.data.title || "");
    return /^(?:Skill Director|Film Director)(?: \d+)?$/.test(title)
      ? title.replace(/^(?:Skill Director|Film Director)/, "Director")
      : title || "Director";
  }
  if (source.type === "autoAspect") return source.data.title || "Auto Aspect";
  if (isCoverageNode(source)) return source.data.title || "Coverage";
  if (source.type === "model3d" && source.data.resultUrl) return source.data.title || "3D model";
  if (source.type === "transfer" && source.data.resultUrl) return "Style Reference";
  if (source.type === "character" && source.data.resultUrl) return `@${characterTag(source)}`;
  if (source.type === "style") return styleGradeLabel(source.data);
  if (source.type === "utility" && source.data.resultUrl) {
    if (isUtilityAutoAspectModel(source.data.utilityImageModel)) return source.data.title || "Auto Aspect";
    if (utilityResultType(source) === "model3d") return source.data.title || "3D model";
    return utilityResultType(source) === "video" ? "Utility video" : "Utility image";
  }
  if (source.data.resultUrl) return source.data.resultUrl.split("/").pop();
  if (source.data.fileName) return source.data.fileName;
  return source.data.title || source.type;
}

function extractAspectRatio(value) {
  return String(value || "").match(/\d+(?:\.\d+)?:\d+(?:\.\d+)?/)?.[0] || "";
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
  const [width = 16, height = 9] = extractAspectRatio(value).split(":").map(Number);
  return width > 0 && height > 0 ? width / height : 16 / 9;
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normalizeVoidVideoFrameCount(value) {
  const numeric = Number.parseInt(value, 10);
  const target = Number.isFinite(numeric) ? numeric : 85;
  return voidVideoFrameOptions.reduce((nearest, option) => (Math.abs(option - target) < Math.abs(nearest - target) ? option : nearest), 85);
}

function normalizeEditorGraph(nodes = [], edges = [], groups = []) {
  const normalizedNodes = [];
  const legacySplits = new Map();

  nodes.forEach((node) => {
    if (isLegacyDirectionNode(node)) {
      const split = splitLegacyDirectionNode(node);
      for (const part of [split.transferNode, split.cameraNode, split.styleNode]) if (part && node.canvasId) part.canvasId = node.canvasId;
      normalizedNodes.push(split.transferNode);
      if (split.cameraNode) normalizedNodes.push(split.cameraNode);
      if (split.styleNode) normalizedNodes.push(split.styleNode);
      legacySplits.set(node.id, split);
      return;
    }

    normalizedNodes.push(normalizeCurrentNode(node));
  });

  const migrated = migrateStoryboardDirectors(normalizedNodes, edges, { sceneText: directorPackageStoryboardSceneDescription, usesReference: directorSceneUsesConnection });
  const smartTextMigration = migrateSmartTextInputs(migrated.nodes, migrated.edges);
  normalizedNodes.splice(0, normalizedNodes.length, ...smartTextMigration.nodes);
  edges = smartTextMigration.edges;
  const nodeMap = new Map(normalizedNodes.map((node) => [node.id, node]));
  const normalizedEdges = [];

  edges.forEach((edge) => {
    const split = legacySplits.get(edge.from.nodeId);
    if (split) {
      normalizedEdges.push(...edgesForLegacyDirection(edge, split));
      return;
    }

    const normalizedEdge = normalizeEdgeForCurrentGraph(edge, nodeMap);
    if (normalizedEdge) normalizedEdges.push(normalizedEdge);
  });

  return keepSingleMyNewt({
    nodes: normalizedNodes,
    edges: normalizeEdgesForCurrentGraph(normalizedEdges, normalizedNodes),
    groups: normalizeGroups(groups, nodeMap)
  });
}

function normalizeEdgesForCurrentGraph(edges = [], nodes = []) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  return keepLatestSingleImageInputs(dedupeEdges(edges.map((edge) => normalizeEdgeForCurrentGraph(edge, nodeMap)).filter(Boolean)), nodeMap);
}

function keepLatestSingleImageInputs(edges = [], nodeMap = new Map()) {
  const latestInputIndexes = new Map();
  edges.forEach((edge, index) => {
    const target = nodeMap.get(edge.to.nodeId);
    if ((isAutoAspectNode(target) || isCoverageNode(target) || isReframeNode(target)) && edge.to.port === "imageIn") {
      latestInputIndexes.set(edge.to.nodeId, index);
    }
  });
  if (!latestInputIndexes.size) return edges;
  return edges.filter((edge, index) => {
    const target = nodeMap.get(edge.to.nodeId);
    if (!(isAutoAspectNode(target) || isCoverageNode(target) || isReframeNode(target)) || edge.to.port !== "imageIn") return true;
    return latestInputIndexes.get(edge.to.nodeId) === index;
  });
}

function normalizeGroups(groups = [], nodeMap = new Map()) {
  if (!Array.isArray(groups)) return [];

  return groups
    .map((group, index) => {
      const nodeIds = [...new Set(Array.isArray(group?.nodeIds) ? group.nodeIds.filter((id) => nodeMap.has(id)) : [])];
      return {
        id: String(group?.id || `group-${index + 1}`),
        ...(group.canvasId ? { canvasId: group.canvasId } : {}),
        name: String(group?.name || `Group ${index + 1}`),
        color: groupPalette.includes(group?.color) ? group.color : groupPalette[index % groupPalette.length],
        x: finiteNumber(group?.x, 120 + index * 30),
        y: finiteNumber(group?.y, 120 + index * 30),
        width: Math.max(groupSizeFloor, finiteNumber(group?.width, groupSizeFloor)),
        height: Math.max(groupSizeFloor, finiteNumber(group?.height, groupSizeFloor)),
        ...groupOptions(group, nodeIds),
        nodeIds
      };
    })
    .filter((group) => group.id && group.width && group.height);
}

function splitSkillDirectorShotListForClient(shotList = "", existingNotes = "") {
  const cleanShotList = formatSkillDirectorShotListForClient(shotList)
    .replace(/^SHOT_LIST:\s*/i, "")
    .trim();
  const cleanExistingNotes = String(existingNotes || "")
    .replace(/\[/g, "")
    .replace(/\]/g, "")
    .trim();

  if (!cleanShotList) {
    return { shotList: "", shotListNotes: cleanExistingNotes };
  }

  const cutMatch = cleanShotList.match(/\bCUT\s+\d{1,2}\b/i);
  if (cutMatch && cutMatch.index > 0) {
    const prefix = cleanShotList.slice(0, cutMatch.index).trim();
    if (/(continuity\s+(?:rules|map|ledger)|must[-\s]*have\s+shots|must[-\s]*have\s+actions)/i.test(prefix)) {
      return {
        shotList: formatSkillDirectorShotListForClient(cleanShotList.slice(cutMatch.index)),
        shotListNotes: cleanExistingNotes || prefix
      };
    }
  }

  return { shotList: cleanShotList, shotListNotes: cleanExistingNotes };
}

function formatSkillDirectorShotListForClient(text = "") {
  return String(text || "")
    .replace(/\[/g, "")
    .replace(/\]/g, "")
    .replace(/\s+(?=\bCUT\s+\d{1,2}\b)/gi, "\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatSkillDirectorFinalPromptForClient(text = "", audioMode = "production", approach = "cinematic") {
  return applyFilmDirectorAudioPolicyToPrompt(String(text || ""), audioMode, approach)
    .replace(/(Shot List:\s*)([\s\S]*)$/i, (_match, label, body) => `${label.trim()}\n${formatSkillDirectorShotListForClient(body)}`)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeCurrentNode(node) {
  const restored = clearStaleRunningState(node);
  const nextNode = restored.data?.batchProgress ? { ...restored, data: { ...restored.data, batchProgress: "",
    error: "Batch was interrupted. Check History before running it again. No requests were replayed." } } : restored;
  const migratedData = migrateNanoBananaSettings(migrateSeedreamSettings(migrateOpenAiImageSettings(nextNode.data || {})));
  const data = nextNode.type === "character" ? repairCustomCharacterSheetBases(migratedData) : migratedData;
  if (nextNode.type === "output") return { ...nextNode, data: normalizeOutputData(data) };
  if (nextNode.type === "batch") return { ...nextNode, data: { title: data.title || "Batch", batchSlots: normalizeBatchSlots(data.batchSlots) } };
  if (nextNode.type === "imageEditor") return { ...nextNode, data: normalizeImageEditorData(data) };
  if (nextNode.type === "editor") return { ...nextNode, data: { ...data,
    title: !data.title || /^Editor(?: \d+| Copy)*$/.test(data.title) ? nodeTypeLabel("editor") : data.title,
    editorTimeline: normalizeEditorTimeline(data.editorTimeline), editorNodeWidth: normalizeEditorNodeWidth(data.editorNodeWidth), resultType: "video" } };
  if (nextNode.type === "myNewt") {
    const title = data.title === "My Newt" || !data.title ? nodeTypeLabel(nextNode.type) : data.title;
    return { ...nextNode, data: { ...myNewtSavedDefaults, ...data, title } };
  }

  if (nextNode.type === "videoModel" && isWanFunControlModel(data.model)) {
    return {
      ...nextNode,
      type: "utility",
      data: normalizeUtilityData({
        ...data,
        title: data.title === "Video Model" ? "Utility" : data.title,
        utilityMode: "video"
      })
    };
  }

  if (nextNode.type === "autoAspect") {
    return {
      ...nextNode,
      type: "utility",
      data: normalizeUtilityData({
        ...normalizeAutoAspectData(data),
        title: data.title && data.title !== "Auto Aspect" ? data.title : "Utility",
        utilityMode: "image",
        utilityImageModel: utilityImageModelNames.autoAspect,
        autoAspectModel: normalizeAutoAspectModel(data.autoAspectModel || data.model)
      })
    };
  }

  if (nextNode.type === "utility") {
    return {
      ...nextNode,
      data: normalizeUtilityData(data)
    };
  }

  if (nextNode.type === "text") {
    return {
      ...nextNode,
      data: {
        ...data,
        assistantVersion: 1,
        title: textModelTitleFromLegacy(data.title),
        text: data.text || "",
        assistantMessage: data.assistantMessage ?? data.smartTextRevision ?? "",
        resultText: data.resultText || ""
      }
    };
  }

  if (nextNode.type === "skillDirector") {
    const sceneOverview = data.sceneOverview ?? data.text ?? "";
    const legacyShotCount = data.skillShotCount || data.skillSceneCount || data.shotCount || "3";
    const restoredShotList = splitSkillDirectorShotListForClient(data.shotList || "", data.shotListNotes || "");
    const skillDirectorData = { ...data };
    const legacyDirectorTitle = String(data.title || "");
    const directorTitle = /^(?:Skill Director|Film Director)(?: \d+)?$/.test(legacyDirectorTitle)
      ? legacyDirectorTitle.replace(/^(?:Skill Director|Film Director)/, "Director")
      : legacyDirectorTitle || "Director";
    ["skillCategory", "skillId", "skillEditorOpen", "skillDraft", "skillSceneCount", "shotCount"].forEach((field) => {
      delete skillDirectorData[field];
    });
    const normalizedDirectorData = {
        ...createDefaultNodeData("skillDirector", directorTitle, 1),
        ...skillDirectorData,
        title: directorTitle,
        sceneName: data.sceneName || "",
        sceneOverview,
        text: sceneOverview,
        skillShotCount: legacyShotCount,
        skillDurationSeconds: data.skillDurationSeconds || data.durationSeconds || "15",
        skillVideoModel: normalizeFilmDirectorVideoModel(data.skillVideoModel),
        skillResolution: normalizeFilmDirectorResolution(data.skillResolution),
        skillSeedanceDraft: data.skillSeedanceDraft === true,
        skillDirectorVisualStyle: data.skillDirectorVisualStyle === true,
        skillDirectorFreedom: ["literal", "expressive"].includes(data.skillDirectorFreedom) ? data.skillDirectorFreedom : "balanced",
        skillDirectorContinue: data.skillDirectorContinue === true,
        skillDirectorLockedEnding: data.skillDirectorLockedEnding || "",
        skillAspectRatio: normalizeFilmDirectorAspectRatio(data.skillAspectRatio),
        skillDirectorAudioMode: normalizeFilmDirectorAudioMode(data.skillDirectorAudioMode),
        skillApproach: normalizeFilmDirectorApproach(data.skillApproach),
        skillDirectorLockedApproach: normalizeFilmDirectorApproach(data.skillDirectorLockedApproach),
        skillDirectorReferenceVideoOptions: normalizeFilmDirectorReferenceVideoOptions(data.skillDirectorReferenceVideoOptions),
        skillDirectorReferenceVideoAnalysis: String(data.skillDirectorReferenceVideoAnalysis || ""),
        skillDirectorReferenceVideoAnalysisSource: String(data.skillDirectorReferenceVideoAnalysisSource || ""),
        skillDirectorReferenceVideoBlueprint: normalizeFilmDirectorReferenceVideoBlueprint(data.skillDirectorReferenceVideoBlueprint),
        skillDirectorLockedReferenceVideoSignature: String(data.skillDirectorLockedReferenceVideoSignature || ""),
        styleDirection: data.styleDirection || "",
        motionBrief: data.motionBrief || "",
        motionDirection: data.motionDirection || "",
        shotList: restoredShotList.shotList,
        shotListNotes: restoredShotList.shotListNotes,
        skillDirectorShotListSourceSignature: String(data.skillDirectorShotListSourceSignature || ""),
        skillDirectorLockedStyleInputSignature: String(data.skillDirectorLockedStyleInputSignature || ""),
        skillDirectorLockedAssetInputSignature: String(data.skillDirectorLockedAssetInputSignature || ""),
        skillDirectorLockedInputManifest: Array.isArray(data.skillDirectorLockedInputManifest) ? data.skillDirectorLockedInputManifest : [],
        skillDirectorLockedInputManifestInitialized: Boolean(data.skillDirectorLockedInputManifestInitialized),
        resultText: formatSkillDirectorFinalPromptForClient(data.resultText || "", data.skillDirectorAudioMode, data.skillApproach),
        skillDirectorOutputStale: Boolean(data.skillDirectorOutputStale),
        skillDirectorLocks:
          data.skillDirectorLocks && typeof data.skillDirectorLocks === "object"
            ? {
                setup: Boolean(data.skillDirectorLocks.setup),
                style: Boolean(data.skillDirectorLocks.style),
                motion: Boolean(data.skillDirectorLocks.motion),
                scene: Boolean(data.skillDirectorLocks.scene),
                shotList: Boolean(data.skillDirectorLocks.shotList)
              }
            : { setup: false, style: false, motion: false, scene: false, shotList: false },
        skillDirectorStaleStages:
          data.skillDirectorStaleStages && typeof data.skillDirectorStaleStages === "object"
            ? { ...data.skillDirectorStaleStages }
            : {},
        skillDirectorCollapsed:
          data.skillDirectorCollapsed && typeof data.skillDirectorCollapsed === "object"
            ? {
                setup: Boolean(data.skillDirectorCollapsed.setup),
                style: Boolean(data.skillDirectorCollapsed.style),
                motion: Boolean(data.skillDirectorCollapsed.motion),
                scene: Boolean(data.skillDirectorCollapsed.scene),
                shotList: Boolean(data.skillDirectorCollapsed.shotList)
              }
            : { setup: false, style: false, motion: false, scene: false, shotList: false },
        skillDirectorBuilt: Boolean(data.skillDirectorBuilt && data.resultText),
        skillDirectorRebuildAfterShotList: Boolean(data.skillDirectorRebuildAfterShotList),
        skillDirectorRebuildAfterStyle: Boolean(data.skillDirectorRebuildAfterStyle),
        skillDirectorRefreshAfterStyle: String(data.skillDirectorRefreshAfterStyle || ""),
        skillDirectorRefreshShotListAfterMotion: Boolean(data.skillDirectorRefreshShotListAfterMotion),
        skillDirectorAction: "",
        skillDirectorQueuedAction: "",
        skillDirectorQueueId: "",
        skillPreviewOpen: Boolean(data.skillPreviewOpen),
        skillReferenceNotes: data.skillReferenceNotes && typeof data.skillReferenceNotes === "object" ? data.skillReferenceNotes : {},
        skillDirectorRevisionOpen: Boolean(data.skillDirectorRevisionOpen),
        skillDirectorRevisionNotes: String(data.skillDirectorRevisionNotes || ""),
        skillDirectorLastRevisionSummary: String(data.skillDirectorLastRevisionSummary || ""),
        skillDirectorRevisionHistory: trimFilmDirectorRevisionHistory(data.skillDirectorRevisionHistory),
        skillDirectorRevisionSelectedId: String(data.skillDirectorRevisionSelectedId || "")
    };
    const normalizedSceneState = normalizeFilmDirectorScenes(normalizedDirectorData);
    return {
      ...nextNode,
      data: {
        ...normalizedDirectorData,
        skillDirectorScenes: normalizedSceneState.scenes,
        skillDirectorActiveSceneId: normalizedSceneState.activeId
      }
    };
  }

  if (nextNode.type === "plainText") {
    return {
      ...nextNode,
      data: {
        ...data,
        title: data.title || "Text",
        text: data.text || ""
      }
    };
  }

  if (nextNode.type === "storyboard") {
    return {
      ...nextNode,
      data: normalizeStoryboardData(data)
    };
  }

  if (nextNode.type === "composer") {
    return migrateRetiredNode(nextNode);
  }

  if (nextNode.type === "frameIt") {
    return {
      ...nextNode,
      type: "utility",
      data: normalizeUtilityData({
        ...normalizeFrameItData(data),
        utilityMode: "image",
        utilityImageModel: utilityImageModelNames.frameIt,
        resultType: "image"
      })
    };
  }

  if (nextNode.type === "imageModel") {
    return {
      ...nextNode,
      data: normalizeImageModelData(data)
    };
  }

  if (nextNode.type === "audioModel") return { ...nextNode, data: normalizeAudioModelData(data) };
  if (nextNode.type === "explore") return { ...nextNode, data: normalizeExploreData(data) };
  if (nextNode.type === "cameraCoverage") return normalizeCurrentNode(migrateRetiredNode(nextNode));
  if (nextNode.type === "vector") return { ...nextNode, data: normalizeVectorData(data, { restore: true }) };

  if (nextNode.type === "coverage") {
    return normalizeCurrentNode(migrateRetiredNode(nextNode));
  }

  if (nextNode.type === "style") {
    return {
      ...nextNode,
      data: normalizeStyleData(data)
    };
  }

  if (nextNode.type === "videoModel") {
    return {
      ...nextNode,
      data: normalizeVideoModelData(data)
    };
  }

  if (nextNode.type === "model3d") {
    return {
      ...nextNode,
      type: "utility",
      data: normalizeUtilityData({
        ...normalizeModel3DData(data),
        utilityMode: "image",
        utilityImageModel: utilityImageModelNames.model3d,
        resultType: "model3d"
      })
    };
  }

  if (nextNode.type === "transfer") {
    return {
      ...nextNode,
      data: {
        ...data,
        title: transferTitleFromLegacy(data.title),
        fileName: data.fileName === "TRANSFER.png" ? moodBoardOutputFileName : data.fileName,
        moodBoardScale: data.moodBoardScale || 1,
        hiddenPrompt: transferPromptSuffix
      }
    };
  }

  if (nextNode.type === "character") {
    const characterSheetVariants = normalizeCharacterSheetVariants(data);
    const characterCustomSheets = normalizeCharacterCustomSheets({ ...data, characterSheetVariants });
    const legacyBaseVariant = characterSheetVariants.find((variant) => variant.wardrobeId === characterDefaultWardrobeId);
    const characterBaseSheet = data.characterBaseSheet?.url || data.characterBaseSheet?.localUrl
      ? data.characterBaseSheet
      : legacyBaseVariant?.generated || null;
    const characterBaseVideoSheet = data.characterBaseVideoSheet?.url || data.characterBaseVideoSheet?.localUrl
      ? data.characterBaseVideoSheet
      : legacyBaseVariant?.videoGenerated || null;
    const normalizedData = {
      ...createDefaultNodeData("character", "Character", 1),
      ...data,
      characterWardrobes: Array.isArray(data.characterWardrobes) ? data.characterWardrobes : [],
      characterVoices: Array.isArray(data.characterVoices) ? data.characterVoices : [],
      characterTraits: Array.isArray(data.characterTraits) ? data.characterTraits : [],
      characterSheetModel: normalizeCharacterSheetModel(data.characterSheetModel),
      nonHumanCharacter: data.nonHumanCharacter === true,
      autoWardrobe: data.autoWardrobe === true,
      characterVoiceReferenceOnly: data.characterVoiceReferenceOnly === true,
      characterSheetVariants,
      characterBaseSheet,
      characterBaseSignature: String(data.characterBaseSignature || ""),
      characterBaseVideoSheet,
      characterBaseVideoSignature: String(data.characterBaseVideoSignature || ""),
      characterCustomSheets,
      customCharacterSheet: null,
      useCustomCharacterSheet: false,
      characterBatchProgress: null,
      characterTab: data.characterTab === "sheet" && characterSheetChoices({ ...data, characterSheetVariants, characterCustomSheets }).length ? "sheet" : "build"
    };
    normalizedData.activeCharacterSheetId = activeCharacterSheetId(normalizedData);
    return {
      ...nextNode,
      data: { ...normalizedData, ...characterOutputState(normalizedData) }
    };
  }

  return nextNode;
}

function normalizeStoryboardFrameCountValue(value) {
  const normalized = String(value ?? storyboardAutoFrameCount).trim();
  if (!normalized || /^auto$/i.test(normalized)) return storyboardAutoFrameCount;
  const parsed = Number.parseInt(normalized, 10);
  if (!Number.isFinite(parsed)) return storyboardAutoFrameCount;
  return String(Math.min(storyboardMaxFrameCount, Math.max(1, parsed)));
}

function storyboardFrameCountNumber(value, fallback = storyboardDefaultFrameCount) {
  const parsed = Number.parseInt(value, 10);
  const count = Number.isFinite(parsed) ? parsed : fallback;
  return Math.min(storyboardMaxFrameCount, Math.max(1, count));
}

function defaultStoryboardFrames(count = storyboardDefaultFrameCount) {
  return Array.from({ length: storyboardFrameCountNumber(count) }, (_item, index) => createStoryboardFrame(index + 1));
}

function createStoryboardFrame(number = 1, patch = {}) {
  const { id: patchId, ...framePatch } = patch;
  const id = patchId || createNodeId("frame", number);
  return {
    id,
    number,
    shot: "None",
    lens: "None",
    angle: "None",
    beat: "",
    prompt: "",
    notes: "",
    resultUrl: "",
    exportUrl: "",
    resultFallbackUrl: "",
    resultVersion: 0,
    fileName: "",
    status: "",
    error: "",
    qcPassed: null,
    qcReviewStatus: "",
    qcWarning: "",
    qcSummary: "",
    qcIssues: [],
    qcRetryCount: 0,
    ...framePatch
  };
}

function normalizeStoryboardData(data = {}) {
  const frames = normalizedStoryboardFrames(data.storyboardFrames);
  const selectedFrameId = frames.some((frame) => frame.id === data.selectedFrameId)
    ? data.selectedFrameId
    : frames.find((frame) => frame.resultUrl)?.id || frames[0]?.id || "";
  const selectedFrame = frames.find((frame) => frame.id === selectedFrameId) || frames.find((frame) => frame.resultUrl);
  const legacyResolution = data.useHighResolution ? storyboardHighResolution : storyboardDefaultResolution;
  const inferredPlanSceneDescription = typeof data.storyboardPlanSceneDescription === "string"
    ? data.storyboardPlanSceneDescription
    : data.storyboardAnalysis && frames.some((frame) => String(frame.prompt || "").trim())
      ? data.sceneDescription || ""
      : "";
  return {
    ...createDefaultNodeData("storyboard", data.title || "Storyboard", 1),
    ...data,
    storyboardApproach: storyboardPlanningSettings(data).approach,
    storyboardCameraPersonality: storyboardPlanningSettings(data).cameraPersonality,
    storyboardTab: ["setup", "view", "advanced"].includes(data.storyboardTab) ? data.storyboardTab : "setup",
    sceneName: data.sceneName || "Scene 1",
    frameCount: normalizeStoryboardFrameCountValue(data.frameCount),
    model: normalizeStoryboardImageModel(data.model || imageModelNames.openAiImage2),
    quality: "high",
    aspectRatio: normalizeChoice(data.aspectRatio || storyboardDefaultAspectRatio, storyboardAspectRatioOptions, storyboardDefaultAspectRatio),
    resolution: isSeedream55Model(data.model) ? normalizeSeedream55Resolution(data.resolution || legacyResolution) : normalizeChoice(data.resolution || legacyResolution, imageResolutionOptions, storyboardDefaultResolution),
    storyboardAutoQc: data.storyboardAutoQc !== false,
    storyboardQcMode: data.storyboardQcMode === "deep" ? "deep" : "balanced",
    useStoryboardStyle: data.useStoryboardStyle !== false,
    useMoodBoard: data.useMoodBoard !== false,
    useInternalStoryboardCharacters: data.useInternalStoryboardCharacters !== false,
    useHighResolution: Boolean(data.useHighResolution),
    storyboardStylePreset: normalizeStylePresetName(data.storyboardStylePreset || "None"),
    storyboardMoodBoardUrl: data.storyboardMoodBoardUrl || storyboardDefaultMoodBoardUrl,
    storyboardMoodBoardFileName: data.storyboardMoodBoardFileName || storyboardMoodBoardLabel,
    storyboardCharacters: normalizedStoryboardCharacters(data.storyboardCharacters),
    storyboardPlanSceneDescription: inferredPlanSceneDescription,
    storyboardScale: Math.max(1, finiteNumber(data.storyboardScale, 1)),
    storyboardFrames: frames,
    selectedFrameId,
    storyboardSelectedFrameIds: Array.isArray(data.storyboardSelectedFrameIds) ? data.storyboardSelectedFrameIds.filter(id => frames.some(frame => frame.id === id)) : [],
    resultUrl: selectedFrame?.resultUrl || data.resultUrl || "",
    resultItems: storyboardResultItems(frames),
    storyboardBoardUrl: String(data.storyboardBoardUrl || ""),
    storyboardBoardSource: String(data.storyboardBoardSource || ""),
    storyboardBoardError: String(data.storyboardBoardError || ""),
    storyboardBoardErrorSource: String(data.storyboardBoardErrorSource || ""),
    storyboardBoardFileName: String(data.storyboardBoardFileName || ""),
    storyboardBoardStoredFileName: String(data.storyboardBoardStoredFileName || ""),
    storyboardBoardMimeType: String(data.storyboardBoardMimeType || ""),
    storyboardBoardFrames: normalizedPreviewLayoutItems(data.storyboardBoardFrames),
    storyboardBoardVersion: finiteNumber(data.storyboardBoardVersion, 0),
    selectedResultIndex: Math.max(0, frames.filter((frame) => frame.resultUrl).findIndex((frame) => frame.id === selectedFrameId))
  };
}

function normalizedStoryboardFrames(frames = []) {
  const sourceFrames = Array.isArray(frames) && frames.length ? frames : defaultStoryboardFrames(storyboardDefaultFrameCount);
  return sourceFrames.slice(0, storyboardMaxFrameCount).map((frame, index) =>
    createStoryboardFrame(index + 1, {
      ...frame,
      id: frame.id || createNodeId("frame", index + 1),
      number: index + 1,
      shot: normalizeChoice(frame.shot || "None", shotPresetNames, "None"),
      lens: normalizeChoice(frame.lens || "None", lensPresetNames, "None"),
      angle: normalizeChoice(frame.angle || "None", storyboardCameraChoices.angle, "None"),
      prompt: String(frame.prompt || ""),
      beat: String(frame.beat || ""),
      notes: String(frame.notes || ""),
      resultUrl: frame.resultUrl || frame.url || "",
      exportUrl: frame.exportUrl || "",
      resultFallbackUrl: frame.resultFallbackUrl || "",
      resultVersion: finiteNumber(frame.resultVersion, 0),
      fileName: frame.fileName || "",
      status: frame.status || "",
      error: frame.error || "",
      qcPassed: typeof frame.qcPassed === "boolean" ? frame.qcPassed : null,
      qcReviewStatus: frame.qcReviewStatus || "",
      qcWarning: frame.qcWarning || "",
      qcSummary: frame.qcSummary || "",
      qcIssues: Array.isArray(frame.qcIssues) ? frame.qcIssues.map((issue) => String(issue || "").trim()).filter(Boolean).slice(0, 6) : [],
      qcRetryCount: finiteNumber(frame.qcRetryCount, 0),
      protected: frame.protected === true,
      versions: Array.isArray(frame.versions) ? frame.versions.filter(version => version && (version.resultUrl || version.exportUrl)).slice(-8) : []
    })
  );
}

function normalizedStoryboardCharacters(characters = []) {
  return Array.isArray(characters)
    ? characters.filter(Boolean).slice(0, storyboardMaxCharacters).map((character, index) => {
        const sheetUrl = character.sheetUrl || character.resultUrl || "";
        const status = character.status === "compiling" ? "ready" : character.status || "";
        return createStoryboardCharacter({
          ...character,
          id: character.id || createNodeId("storyboard-character", index + 1),
          name: String(character.name || ""),
          portrait: character.portrait?.localUrl ? character.portrait : null,
          sheetUrl,
          sheetFileName: character.sheetFileName || character.fileName || "",
          sheetVersion: finiteNumber(character.sheetVersion, 0),
          status,
          error: character.error || ""
        });
      })
    : [];
}

function createStoryboardCharacter(patch = {}) {
  return {
    id: patch.id || createNodeId("storyboard-character", 1),
    name: "",
    portrait: null,
    sheetUrl: "",
    sheetFileName: "",
    sheetVersion: 0,
    status: "",
    error: "",
    ...patch
  };
}

function storyboardCharacterTag(character = {}) {
  return cleanPromptTag(character.name || "Character") || "Character";
}

function storyboardUsesInternalCharacters(node) {
  return node?.data?.useInternalStoryboardCharacters !== false;
}

function storyboardResolutionForNode(node) {
  if (isSeedream55Model(node?.data?.model)) return normalizeSeedream55Resolution(node.data.resolution || storyboardDefaultResolution);
  const fallbackResolution = node?.data?.useHighResolution ? storyboardHighResolution : storyboardDefaultResolution;
  return normalizeChoice(node?.data?.resolution || fallbackResolution, imageResolutionOptions, storyboardDefaultResolution);
}

function storyboardModelAspectRatios(model, provider = "fal") {
  if (isNanoBanana3Model(model)) return storyboardAspectRatioOptions.filter(ratio => nanoBanana3Ratios(provider).includes(ratio));
  if (isSeedream55Model(model)) return storyboardAspectRatioOptions.filter(ratio => seedream55Ratios(provider).includes(ratio));
  return provider === "krea" && isOpenAiImage26Model(model) ? openAiImage26KreaAspectRatios : storyboardAspectRatioOptions;
}

function storyboardAspectRatioForNode(node) {
  return normalizeChoice(node?.data?.aspectRatio || storyboardDefaultAspectRatio, storyboardAspectRatioOptions, storyboardDefaultAspectRatio);
}

function storyboardCssAspectRatio(value) {
  const ratio = storyboardAspectRatioForNode({ data: { aspectRatio: value } });
  return ratio.replace(":", " / ");
}

function storyboardSceneDescriptionForNode(node, incoming = {}) {
  return storyboardShotListContext(node?.data, connectedText(incoming?.sceneDescriptionIn || []) || node?.data?.sceneDescription || "");
}

function storyboardPlanIsCurrent(node, sceneDescriptionOverride = null) {
  const sceneDescription = String(sceneDescriptionOverride ?? storyboardSceneDescriptionForNode(node)).trim();
  if (!sceneDescription) return false;
  return String(node?.data?.storyboardPlanSceneDescription || "").trim() === sceneDescription;
}

function storyboardCharacterSheetPromptForNode(node) {
  return [
    storyboardCharacterSheetBasePrompt,
    node?.data?.useStoryboardStyle !== false ? storyboardCharacterSheetStyleInstruction : "",
    storyboardCharacterWardrobeFromPortraitPrompt
  ].filter(Boolean).join("\n\n");
}

function storyboardResultItems(frames = []) {
  return frames
    .filter((frame) => frame.exportUrl || frame.resultUrl)
    .map((frame, index) => ({
      url: frame.exportUrl || frame.resultUrl,
      type: "image",
      label: `Frame ${String(frame.number || index + 1).padStart(3, "0")}`,
      text: frame.prompt || "",
      fileName: frame.fileName || ""
    }));
}

function clearStoryboardBoardPatch() {
  return {
    storyboardBoardSource: "",
    storyboardBoardError: "",
    storyboardBoardErrorSource: "",
    storyboardBoardUrl: "",
    storyboardBoardFileName: "",
    storyboardBoardStoredFileName: "",
    storyboardBoardMimeType: "",
    storyboardBoardFrames: [],
    storyboardBoardVersion: 0
  };
}

function storyboardBoardLayoutItem(frame = {}, index = 0) {
  const url = frame.exportUrl || frame.resultUrl || "";
  return {
    id: `storyboard-board-frame-${frame.id || index}`,
    url,
    sourceUrl: url,
    type: "image",
    label: storyboardBoardFrameCaption(frame, index),
    fileName: frame.fileName || fileNameFromLocalUrl(url),
    mimeType: mimeForOutputItem({ url, type: "image" })
  };
}

function storyboardBoardFrameCaption(frame = {}, index = 0) {
  const text = String(frame.description || frame.beat || frame.prompt || "").replace(/\s+/g, " ").trim();
  return text.replace(/@([A-Za-z][\w-]*)/g, "$1") || `Frame ${index + 1}`;
}

function safeStoryboardBoardFileName(value = "storyboard") {
  return String(value || "storyboard")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50) || "storyboard";
}

async function createStoryboardBoardImageBlob({ aspectRatio = "16:9", frames = [] } = {}) {
  const completedFrames = normalizedStoryboardFrames(frames).filter((frame) => frame.exportUrl || frame.resultUrl);
  if (!completedFrames.length) throw new Error("No completed storyboard frames to prepare.");
  const layout = storyboardBoardSheetLayout({ aspectRatio, frameCount: completedFrames.length });
  const renderScale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(layout.width * renderScale);
  canvas.height = Math.round(layout.height * renderScale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create storyboard board image.");
  context.scale(renderScale, renderScale);

  context.fillStyle = "#f2f2f2";
  context.fillRect(0, 0, layout.width, layout.height);

  // Draw one full-resolution source at a time instead of retaining the entire sequence in memory.
  for (const [index, frame] of completedFrames.entries()) {
    let image;
    try {
      image = await loadCanvasImage(frame.exportUrl || frame.resultUrl);
    } catch {
      throw new Error(`Could not load panel ${frame.number} for the storyboard output. Retry when its image is available.`);
    }
    const column = index % layout.cols;
    const row = Math.floor(index / layout.cols);
    const x = layout.startX + column * (layout.panelWidth + layout.gapX);
    const y = layout.topMargin + row * (layout.panelHeight + layout.captionHeight + layout.continuousRowGap);
    context.fillStyle = "#ffffff";
    context.fillRect(x, y, layout.panelWidth, layout.panelHeight);
    drawCanvasImageContain(context, image, x, y, layout.panelWidth, layout.panelHeight);
    context.strokeStyle = "#050505";
    context.lineWidth = 1.8;
    context.strokeRect(x, y, layout.panelWidth, layout.panelHeight);
    const captionY = y + layout.panelHeight + 7;
    const numberColumnWidth = Math.min(28, Math.max(21, layout.panelWidth * 0.08));
    context.fillStyle = "#111111";
    context.font = "800 10.8px Arial, Helvetica, sans-serif";
    context.textBaseline = "top";
    context.fillText(String(frame.number).padStart(2, "0"), x + 1, captionY);
    context.strokeStyle = "#bbbbbb";
    context.lineWidth = 0.45;
    context.beginPath();
    context.moveTo(x + numberColumnWidth - 5, captionY - 3);
    context.lineTo(x + numberColumnWidth - 5, y + layout.panelHeight + layout.captionHeight - 6);
    context.stroke();
    drawWrappedCanvasText(context, storyboardBoardFrameCaption(frame, index), x + numberColumnWidth, captionY, layout.panelWidth - numberColumnWidth - 8, layout.captionHeight - 10, {
      fontSize: 10.2,
      minFontSize: 7.2,
      lineHeightRatio: 1.08,
      color: "#111111"
    });
  }

  return canvasToBlob(canvas, "image/png", "Could not create storyboard board image.");
}

function drawCanvasImageContain(context, image, x, y, width, height) {
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const scale = Math.min(width / Math.max(1, imageWidth), height / Math.max(1, imageHeight));
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  context.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

function drawWrappedCanvasText(context, text, x, y, width, height, { fontSize = 10.2, minFontSize = 7.2, lineHeightRatio = 1.08, color = "#111111" } = {}) {
  const words = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return;
  context.save();
  context.fillStyle = color;
  context.textBaseline = "top";

  let selected = null;
  for (let size = fontSize; size >= minFontSize - 0.01; size -= 0.35) {
    const roundedSize = Math.max(minFontSize, Number(size.toFixed(2)));
    const lineHeight = Math.max(8, roundedSize * lineHeightRatio);
    const maxLines = Math.max(1, Math.floor(height / lineHeight));
    context.font = `${roundedSize}px Arial, Helvetica, sans-serif`;
    const lines = wrapCanvasText(context, words, width);
    selected = { size: roundedSize, lineHeight, maxLines, lines };
    if (lines.length <= maxLines || roundedSize === minFontSize) break;
    if (roundedSize === minFontSize) break;
  }

  context.font = `${selected.size}px Arial, Helvetica, sans-serif`;
  const visibleLines = selected.lines.slice(0, selected.maxLines);
  if (selected.lines.length > selected.maxLines && visibleLines.length) {
    let output = visibleLines.at(-1);
    while (output.length > 4 && context.measureText(`${output}...`).width > width) {
      output = output.slice(0, -1).trim();
    }
    visibleLines[visibleLines.length - 1] = `${output}...`;
  }
  visibleLines.forEach((line, index) => {
    context.fillText(line, x, y + index * selected.lineHeight);
  });
  context.restore();
}

function wrapCanvasText(context, words, width) {
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= width || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function cacheBustedAssetUrl(url, version = 0) {
  const value = String(url || "").trim();
  if (!value) return "";
  const token = finiteNumber(version, 0);
  if (!token) return value;
  return `${value}${value.includes("?") ? "&" : "?"}v=${encodeURIComponent(token)}`;
}

function storyboardFrameImageSrc(frame = {}) {
  return previewImageUrl(cacheBustedAssetUrl(frame.thumbnailUrl || frame.resultUrl, frame.resultVersion));
}

function storyboardFrameFallbackSrc(frame = {}) {
  return cacheBustedAssetUrl(frame.resultFallbackUrl, frame.resultVersion);
}

function storyboardFrameCountForNode(node) {
  const value = normalizeStoryboardFrameCountValue(node?.data?.frameCount);
  return value === storyboardAutoFrameCount ? storyboardFrameCountNumber(node?.data?.storyboardFrames?.length || storyboardDefaultFrameCount) : storyboardFrameCountNumber(value);
}

function storyboardFramesFromPlan(frames = []) {
  if (!Array.isArray(frames)) return [];
  return frames.slice(0, storyboardMaxFrameCount).map((frame, index) => {
    const normalized = createStoryboardFrame(index + 1, {
      ...storyboardFrameDirection(frame),
      shot: normalizeChoice(frame.shot || "None", shotPresetNames, "None"),
      lens: normalizeChoice(frame.lens || "None", lensPresetNames, "None"),
      angle: normalizeChoice(frame.angle || "None", storyboardCameraChoices.angle, "None"),
      beat: frame.beat || "",
      prompt: frame.prompt || "",
      notes: frame.notes || ""
    });
    return { ...normalized, ...storyboardPlannedCastPatch({ ...normalized, cast: frame.cast }) };
  });
}

function normalizeStoryboardQcForClient(qc = {}) {
  if (qc.severity === "unreviewed" || typeof qc.pass !== "boolean") return storyboardQcUnavailable(qc.summary);
  const issues = Array.isArray(qc.issues)
    ? qc.issues.map((issue) => String(issue || "").trim()).filter(Boolean).slice(0, 6)
    : [];
  const pass = qc.pass !== false;
  return {
    pass,
    shouldRetry: !pass && qc.severity === "major" && qc.shouldRetry === true,
    severity: qc.severity || (pass ? "ok" : "major"),
    summary: String(qc.summary || (pass ? "Frame passed QC." : "Frame may need correction.")).trim(),
    issues,
    correctionPrompt: String(qc.correctionPrompt || "").trim()
  };
}

function storyboardQcRetryPrompt(basePrompt = "", qc = {}) {
  const issues = Array.isArray(qc.issues) && qc.issues.length ? qc.issues.join("; ") : qc.summary || "physical or continuity issue";
  const correction = qc.correctionPrompt || `Correct these storyboard issues: ${issues}.`;
  return [
    basePrompt,
    "STORYBOARD QC RETRY: Regenerate this same frame, but fix only the listed problems. Preserve the intended story beat, character tags, storyboard style, and scene continuity.",
    `QC problems to fix: ${issues}.`,
    correction,
    "Do not repeat the failed composition. Keep the character side-of-room, screen direction, object contact points, perspective, and shot scale physically coherent."
  ].filter(Boolean).join("\n\n");
}

function storyboardCharacterSummariesForNode(node, externalItems = [], incomingByNode = null, options = {}) {
  const externalCharacters = activeConnectedCharacterSources(externalItems, incomingByNode).map((source) => ({
    name: source.data.characterName || source.data.title || "Character",
    tag: characterTag(source)
  }));

  if (options.includeInternal !== false && storyboardUsesInternalCharacters(node)) {
    const internalCharacters = normalizedStoryboardCharacters(node.data?.storyboardCharacters)
      .filter((character) => character.name || character.portrait?.localUrl)
      .map((character) => ({
        name: character.name || "Character",
        tag: storyboardCharacterTag(character)
      }));
    return [...internalCharacters, ...externalCharacters];
  }

  return externalCharacters;
}

function storyboardPreparedCharacterCount(node) {
  return normalizedStoryboardCharacters(node?.data?.storyboardCharacters)
    .filter((character) => character.sheetUrl && storyboardCharacterTag(character))
    .length;
}

function storyboardNodeWithMostPreparedCharacters(preparedNode, stateNode) {
  if (!stateNode || preparedNode?.type !== "storyboard" || stateNode.type !== "storyboard") return preparedNode || stateNode;
  if (storyboardPreparedCharacterCount(stateNode) >= storyboardPreparedCharacterCount(preparedNode)) return stateNode;
  return {
    ...stateNode,
    data: {
      ...stateNode.data,
      storyboardCharacters: normalizedStoryboardCharacters(preparedNode.data?.storyboardCharacters)
    }
  };
}

function storyboardCharacterSourcesForNode(node, externalItems = [], incomingByNode = null, options = {}) {
  const externalSources = activeConnectedCharacterSources(externalItems, incomingByNode);
  if (options.includeInternal === false || !storyboardUsesInternalCharacters(node)) {
    return externalSources;
  }

  const internalSources = normalizedStoryboardCharacters(node.data?.storyboardCharacters)
    .filter((character) => character.sheetUrl && storyboardCharacterTag(character))
    .map((character) => ({
      id: `${node.id}:${character.id}`,
      type: "character",
      data: {
        title: character.name || "Character",
        characterName: character.name || "Character",
        locked: true,
        activated: true,
        resultUrl: character.sheetUrl,
        resultItems: [{
          url: character.sheetUrl,
          type: "image",
          label: `@${storyboardCharacterTag(character)} Character Sheet`,
          fileName: character.sheetFileName || ""
        }],
        characterPhysicalDetails: "",
        characterTraits: [],
        customCharacterTraits: "",
        compiledTraitPrompt: ""
      }
    }));

  return [...internalSources, ...externalSources];
}

function storyboardCharacterReferenceItems(node, externalItems = [], incomingByNode = null, options = {}) {
  return storyboardCharacterSourcesForNode(node, externalItems, incomingByNode, options).map(storyboardCharacterReferenceItemForSource);
}

function storyboardCharacterReferenceItemForSource(source) {
  return {
    url: characterOutputReference(source.data)?.url || "",
    label: characterReferenceLabel(source)
  };
}

function storyboardFrameCastForNode(node, frame, incoming = {}, incomingByNode = null, options = {}) {
  const includeInternal = options.includeInternal !== false;
  const summaries = storyboardCharacterSummariesForNode(node, incoming.characterIn || [], incomingByNode, { includeInternal });
  assertStoryboardCharacterTags(summaries);
  const sources = storyboardCharacterSourcesForNode(node, incoming.characterIn || [], incomingByNode, { includeInternal });
  const references = summaries.map((character) => {
    const source = sources.find((item) => characterTag(item).toLowerCase() === character.tag.toLowerCase());
    return {
      ...character,
      url: source ? characterOutputReference(source.data)?.url || "" : "",
      label: source ? characterReferenceLabel(source) : `${character.tag} Character Sheet`
    };
  });
  return resolveStoryboardFrameCast(frame, references);
}

function storyboardImagePromptItems(node, incoming = {}, incomingByNode = null, options = {}) {
  const storyboardStyleEnabled = node.data.useStoryboardStyle !== false;
  const characterItems = Array.isArray(options.characterSources)
    ? options.characterSources.map(storyboardCharacterReferenceItemForSource)
    : storyboardCharacterReferenceItems(node, incoming.characterIn || [], incomingByNode);
  const sceneReferenceItems = (Array.isArray(options.locationSources)
    ? options.locationSources
    : storyboardSceneReferenceSources(incoming.sceneReferenceIn || [], incomingByNode))
    .map(({ url, label }) => ({ url, label }));
  const propItems = (Array.isArray(options.propSources)
    ? options.propSources
    : storyboardPropReferenceSources(incoming.propsIn || [], incomingByNode))
    .map(({ url, label }) => ({ url, label }));
  const directMoodBoard = storyboardStyleEnabled && node.data.useMoodBoard !== false && node.data.storyboardMoodBoardUrl
    ? [{ url: node.data.storyboardMoodBoardUrl, label: storyboardMoodBoardLabel }]
    : [];
  const connectedMoodBoard = storyboardStyleEnabled ? [] : connectedImagePromptItems(incoming.transferIn || [], incomingByNode, { includeComposerCharacterBindings: false });
  const gradeReferences = storyboardStyleEnabled ? [] : filmStillGradeReferences(incoming.styleIn || []);
  return uniqueStoryboardImagePromptItems([...characterItems, ...sceneReferenceItems, ...propItems, ...directMoodBoard, ...connectedMoodBoard, ...gradeReferences]);
}

function uniqueStoryboardImagePromptItems(items = []) {
  const uniqueItems = new Map();
  items.forEach((item) => {
    if (item?.url) uniqueItems.set(`${item.url}|${item.label || ""}`, item);
  });
  return [...uniqueItems.values()];
}

function storyboardFrameReferenceUrl(frame = {}) {
  if (frame.qcPassed === false || frame.qcReviewStatus === "unreviewed") return "";
  return frame.exportUrl || frame.resultUrl || "";
}

function storyboardContinuityReferenceItems(node, frame) {
  const frames = normalizedStoryboardFrames(node?.data?.storyboardFrames);
  return storyboardContinuityFrames(frames, frame, storyboardFrameReferenceUrl).map((item, index) => ({
    url: storyboardFrameReferenceUrl(item),
    label: index ? storyboardSpatialAnchorLabel : storyboardPreviousFrameLabel
  }));
}

function storyboardImagePromptItemsForFrame(baseItems = [], continuityReferenceItems = []) {
  return uniqueStoryboardImagePromptItems([
    ...baseItems,
    ...continuityReferenceItems
  ]);
}

function storyboardSceneReferenceSources(items = [], incomingByNode = null) {
  const uniqueSources = new Map();

  items.forEach(({ source, edge }, index) => {
    const outputItem = connectedOutputItem(source, edge);
    const url = outputItem?.url || connectedOutputUrl(source, edge);
    if (!url) return;

    const rawLabel = source.data?.title || outputItem?.label || sourceLabel(source) || `Reference ${index + 1}`;
    const label = cleanImageReferenceLabel(rawLabel) || `Reference ${index + 1}`;
    const tag = cleanPromptTag(source.data?.title || label) || `Reference${index + 1}`;
    uniqueSources.set(`${url}|${tag}`, {
      url,
      label,
      tag,
      nodeId: source.id
    });
  });

  return [...uniqueSources.values()];
}

function storyboardSceneReferenceMapPrompt(referenceSources = [], useStoryboardStyle = true) {
  if (!referenceSources.length) return "";
  const mappings = referenceSources
    .map((source) => `@${source.tag} = uploaded location reference labeled "${source.label}"`)
    .join("; ");
  const rendering = useStoryboardStyle !== false
    ? "Translate its lighting and surfaces into simple monochrome value groups, not source colors or photographic texture."
    : "Preserve relevant materials and palette within the user's chosen rendering style.";
  return `Location reference map: ${mappings}. When a scene or frame mentions one of these @tags, use the matching uploaded image for environment layout, architecture, geography, lighting direction, and recurring set details. ${rendering} Do not merge multiple named locations into one frame unless the scene explicitly requires it.`;
}

function storyboardSceneReferenceSummaries(items = [], incomingByNode = null) {
  return storyboardSceneReferenceSources(items, incomingByNode)
    .map((source) => ({
      tag: source.tag,
      label: source.label,
      url: source.url
    }));
}

function storyboardPropReferenceSources(items = [], incomingByNode = null) {
  return storyboardSceneReferenceSources(items, incomingByNode);
}

function storyboardPropReferenceMapPrompt(propSources = [], useStoryboardStyle = true) {
  if (!propSources.length) return "";
  const mappings = propSources
    .map((source) => `@${source.tag} = uploaded prop reference labeled "${source.label}"`)
    .join("; ");
  const rendering = useStoryboardStyle !== false
    ? "Preserve its recognizable shape and story-relevant features as simple monochrome linework/value groups, not source hues or rendered material textures."
    : "Preserve its recognizable shape, materials, color and important details within the user's chosen rendering style.";
  return `Prop reference map: ${mappings}. Use each matching uploaded image only for that named product, object, wardrobe item, tool, set dressing, or practical element. ${rendering} Do not force a prop into frames that do not name or require it.`;
}

function storyboardPropReferenceSummaries(items = [], incomingByNode = null) {
  return storyboardPropReferenceSources(items, incomingByNode)
    .map((source) => ({
      tag: source.tag,
      label: source.label,
      url: source.url
    }));
}

function storyboardReferenceSourcesTaggedInText(sources = [], text = "") {
  const uniqueSources = new Map();
  sources.forEach((source) => {
    if (source.tag && promptHasTag(text, source.tag)) uniqueSources.set(source.tag.toLowerCase(), source);
  });
  return [...uniqueSources.values()];
}

function storyboardRequiredLocationSourcesForFrame(frame, sceneDescription = "", locationSources = []) {
  const frameText = [frame.prompt, frame.beat, frame.notes].filter(Boolean).join("\n");
  const frameTaggedSources = storyboardReferenceSourcesTaggedInText(locationSources, frameText);
  if (frameTaggedSources.length) return frameTaggedSources;
  if (locationSources.length === 1) return locationSources;

  const sceneTaggedSources = storyboardReferenceSourcesTaggedInText(locationSources, sceneDescription);
  return !frameText.trim() && sceneTaggedSources.length === 1 ? sceneTaggedSources : [];
}

function storyboardRequiredPropSourcesForFrame(frame, sceneDescription = "", propSources = []) {
  const frameText = [frame.prompt, frame.beat, frame.notes].filter(Boolean).join("\n");
  const frameTaggedSources = storyboardReferenceSourcesTaggedInText(propSources, frameText);
  if (frameTaggedSources.length) return frameTaggedSources;

  const sceneTaggedSources = storyboardReferenceSourcesTaggedInText(propSources, sceneDescription);
  if (
    propSources.length === 1 &&
    sceneTaggedSources.length &&
    /\b(prop|product|object|item|device|tool|wardrobe|set dressing)\b/i.test(frameText)
  ) {
    return sceneTaggedSources;
  }

  return [];
}

function buildStoryboardFramePrompt(node, frame, sceneDescription = "", incoming = {}, incomingByNode = null, options = {}) {
  sceneDescription = storyboardRenderSceneContext(node.data, sceneDescription, connectedText(incoming.sceneDescriptionIn || []));
  const storyboardStyleEnabled = node.data.useStoryboardStyle !== false;
  const sceneReferenceSources = Array.isArray(options.activeLocationSources)
    ? options.activeLocationSources
    : storyboardSceneReferenceSources(incoming.sceneReferenceIn || [], incomingByNode);
  const propSources = Array.isArray(options.activePropSources)
    ? options.activePropSources
    : storyboardPropReferenceSources(incoming.propsIn || [], incomingByNode);
  const framePrompt = frame.prompt || frame.beat || sceneDescription || "Storyboard frame";
  const aspectRatio = storyboardAspectRatioForNode(node);
  const scenePlanningNote = String(node.data.storyboardNotes || "").trim();
  const castReferences = options.castReferences || storyboardFrameCastForNode(node, frame, incoming, incomingByNode).references;
  const castPrompt = storyboardCastPrompt(frame, castReferences);
  const sceneReferenceMap = storyboardSceneReferenceMapPrompt(sceneReferenceSources, storyboardStyleEnabled);
  const propReferenceMap = storyboardPropReferenceMapPrompt(propSources, storyboardStyleEnabled);
  const cameraPieces = [
    shotPresetPrompts[frame.shot] || "",
    lensPresetPrompts[frame.lens] || "",
    typePresetPrompts[frame.angle] || ""
  ].filter(Boolean);
  const moodBoardConnected = Boolean(storyboardStyleEnabled && node.data.useMoodBoard !== false && node.data.storyboardMoodBoardUrl);
  const stylePieces = storyboardStyleEnabled
    ? [stylePresetPrompts.Storyboard, storyboardBaseInstruction]
    : (incoming.styleIn || []).flatMap(({ source }) => promptPiecesForSource(source));
  const moodBoardPieces = storyboardStyleEnabled
    ? (moodBoardConnected ? [storyboardMoodBoardStyleInstruction] : [])
    : (incoming.transferIn || []).flatMap(({ source }) => promptPiecesForSource(source));
  const sceneContinuityPieces = [
    sceneDescription
      ? `Scene background context only (not a cast list or a request to illustrate every beat): ${sceneDescription}. Preserve relevant environment, lighting, recurring objects and physical geography. The current frame prompt, PHYSICAL STAGING and FRAME CAST AND BLOCKING determine visible people, their camera-relative positions, action and shot. Keep people who occupy the visible area, even while listening; do not import people outside this camera view.`
      : "",
    options.hasPreviousFrameReference
      ? `If an uploaded image labeled ${storyboardPreviousFrameLabel} is present, use it for the preceding action state, physical occupancy, lighting direction and recurring objects. It is NOT an identity source: the named character sheets remain identity authority. Preserve an occupant when their established place remains in view; do not copy genuinely out-of-frame cast, faces or rendering style into the new shot. Do not let an insert or close-up redefine room geography or the 180 degree line. Follow current-frame blocking, including intentional camera reverses and crossings.`
      : "",
    options.hasSpatialAnchorReference
      ? `If an uploaded image labeled ${storyboardSpatialAnchorLabel} is present, use it for physical room geography, occupied seats/places and object placement, not identity or rendering style. It is the establishing geography authority if a later frame drifted. Project that established layout into the current camera view: an in-view occupied seat cannot become empty just because the other character is the focus. Current-frame stateBefore/stateAfter and explicit blocking changes override older prop states or seating; do not undo a motivated laptop turn just to match the anchor. Respect actual tighter crops, occlusion, camera reverses and explicit physical moves. Do not copy the anchor's exact composition or add people whose positions fall outside the current frame.`
      : ""
  ].filter(Boolean);
  const frameHeader = [
    `Scene: ${node.data.sceneName || "Scene 1"}.`,
    `Frame ${String(frame.number || 1).padStart(3, "0")}.`,
    `Native frame aspect ratio: ${aspectRatio}. Compose specifically for ${aspectRatio}; do not crop, letterbox, pillarbox, add borders, or force this image into any other aspect ratio.`,
    frame.beat ? `Story beat: ${frame.beat}` : "",
    scenePlanningNote ? `Scene-level planning note: ${scenePlanningNote}` : "",
    frame.notes ? `Continuity note: ${frame.notes}` : ""
  ].filter(Boolean).join(" ");

  return [
    frameHeader,
    framePrompt,
    castPrompt,
    storyboardFrameContext(frame),
    node.data.storyboardContinuity ? `Established scene geography (current panel direction wins for explicit changes): ${JSON.stringify(node.data.storyboardContinuity)}` : "",
    `CURRENT CAMERA CONTROLS: Shot ${frame.shot || "None"}; lens ${frame.lens || "None"}; angle ${frame.angle || "None"}. Any non-None camera setting here overrides conflicting camera wording in an older prompt, beat or reference. Apply these controls to this panel only.`,
    ...cameraPieces,
    storyboardCameraRenderingPrompt(frame),
    storyboardContinuityInstruction,
    storyboardContinuityRules,
    sceneReferenceMap,
    propReferenceMap,
    ...sceneContinuityPieces,
    ...stylePieces,
    ...moodBoardPieces,
    storyboardPromptPolicy(storyboardStyleEnabled),
    storyboardStyleEnabled ? storyboardReferenceStyleGuard : "",
    storyboardStyleEnabled ? storyboardFinalStyleClamp : "",
    "Output only the image. Do not include captions, labels, panel borders, numbering, or text unless specifically requested in the frame prompt."
  ].filter(Boolean).join("\n\n");
}

function storyboardOutputItem(source, edge) {
  if (source?.type !== "storyboard") return null;
  if (edge?.from?.port === storyboardBoardOutputPortId) return storyboardBoardOutputItem(source);
  return storyboardFrameOutputItem(source, edge);
}

function storyboardBoardOutputItem(source) {
  if (!storyboardBoardIsCurrent(source)) return null;
  const url = String(source?.data?.storyboardBoardUrl || "").trim();
  if (!url) return null;
  const layoutItems = normalizedPreviewLayoutItems(source.data?.storyboardBoardFrames);
  return {
    url,
    type: "image",
    label: source.data?.sceneName || source.data?.title || "Storyboard",
    text: source.data?.storyboardAnalysis || "",
    fileName: source.data?.storyboardBoardFileName || fileNameFromLocalUrl(url),
    mimeType: source.data?.storyboardBoardMimeType || "image/png",
    layoutItems
  };
}

function storyboardFrameOutputItem(source, edge) {
  if (source?.type !== "storyboard") return null;
  const frame = storyboardFrameForOutputPort(source, edge?.from?.port);
  if (!frame?.resultUrl) return null;
  return {
    url: frame.exportUrl || frame.resultUrl,
    type: "image",
    label: `Frame ${String(frame.number || 1).padStart(3, "0")}`,
    text: frame.prompt || "",
    fileName: frame.fileName || ""
  };
}

function normalizeFrameItData(data = {}) {
  const frameItScene = normalizeFrameItScene(data.frameItScene);
  const selectedFigureId = frameItScene.figures.some((figure) => figure.id === data.frameItSelectedFigureId)
    ? data.frameItSelectedFigureId
    : frameItScene.figures[0]?.id || "";
  return {
    ...createDefaultNodeData("frameIt", data.title || "Frame It", 1),
    ...data,
    frameItVideoModel: data.frameItVideoModel == null ? videoModelNames.seedance
      : videoModelOptions.includes(data.frameItVideoModel) ? data.frameItVideoModel : "",
    frameItScene,
    frameItSelectedFigureId: selectedFigureId,
    frameItSelectedJoint: data.frameItSelectedJoint || "upperBodyRot",
    frameItSavedPoses: normalizeFrameItSavedPoses(data.frameItSavedPoses),
    frameItScale: Math.max(1, finiteNumber(data.frameItScale, 1))
  };
}

function normalizeModel3DData(data = {}) {
  return {
    ...data,
    title: data.title || "3D",
    model: data.model || model3DNames.hunyuanPro,
    generateType: normalizeModel3DGenerateType(data.generateType),
    enablePbr: Boolean(data.enablePbr),
    faceCount: model3DFaceCount(data.faceCount),
    resultType: "model3d",
    batchCount: "1"
  };
}

function normalizeImageModelData(data = {}) {
  data = migrateNanoBananaSettings(migrateSeedreamSettings(migrateOpenAiImageSettings(data)));
  const model = imageModelOptions.includes(data.model) ? data.model : data.model ? imageModelNames.nanoBananaPro : imageModelNames.openAiImage2;
  const { kreaCreativity: _retiredControl, enablePromptExpansion: _retiredExpansion, ideogramSourceUrl: _retiredSource, ...savedData } = data;
  return {
    ...savedData,
    title: data.title || "Image Model",
    model,
    prompt: data.prompt || "",
    aspectRatio: normalizeImageModelAspectRatio(data.aspectRatio, model),
    resolution: normalizeImageModelResolutionForModel(data.resolution, model),
    quality: isOpenAiImage26Model(model) ? normalizeOpenAiImage26Quality(data.quality) : normalizeOpenAiImage2Quality(data.quality),
    background: normalizeOpenAiImage26Background(data.background),
    batchCount: data.batchCount || "1",
    settingsOpen: data.settingsOpen !== false
  };
}

function normalizeAutoAspectData(data = {}) {
  const selectedAspectRatios = normalizedAutoAspectRatios(data);
  const activeKeys = new Set(autoAspectTargetsForData({ selectedAspectRatios }).map(autoAspectTargetKey));
  const autoAspectResults = normalizedAutoAspectResults(data).filter((result) => activeKeys.has(result.key));
  const resultItems = autoAspectResultItems({ autoAspectResults });
  const selectedResultIndex = Math.min(
    Math.max(0, Math.trunc(Number(data.selectedResultIndex) || 0)),
    Math.max(0, resultItems.length - 1)
  );
  return {
    ...createDefaultNodeData("autoAspect", data.title || "Auto Aspect", 1),
    ...data,
    title: data.title || "Auto Aspect",
    selectedAspectRatios,
    autoAspectResults,
    resultItems,
    resultUrl: resultItems[selectedResultIndex]?.url || resultItems[0]?.url || data.resultUrl || "",
    selectedResultIndex,
    model: normalizeAutoAspectModel(data.model),
    resolution: normalizeImageModelResolutionForModel(data.resolution || "2K", normalizeAutoAspectModel(data.model)),
    removeTextGraphics: Boolean(data.removeTextGraphics),
    advancedOpen: Boolean(data.advancedOpen)
  };
}

function normalizeCoverageData(data = {}) {
  data = migrateNanoBananaSettings(migrateSeedreamSettings(migrateOpenAiImageSettings(data)));
  const model = coverageModelOptions.includes(data.model) ? data.model : imageModelNames.openAiImage2;
  const resultItems = normalizedResultItems(data.resultItems, data.resultUrl, "image");
  const selectedResultIndex = Math.min(
    Math.max(0, Math.trunc(Number(data.selectedResultIndex) || 0)),
    Math.max(0, resultItems.length - 1)
  );
  return {
    ...createDefaultNodeData("coverage", data.title || "Coverage", 1),
    ...data,
    title: data.title || "Coverage",
    model,
    coverageMethod: normalizeCoverageMethod(data.coverageMethod),
    resolution: normalizeImageModelResolutionForModel(data.resolution || "2K", model),
    quality: openAiImage2Quality,
    coverageResults: resultItems,
    resultItems,
    resultUrl: resultItems[selectedResultIndex]?.url || resultItems[0]?.url || "",
    selectedResultIndex
  };
}

function normalizeStyleData(data = {}) {
  data = migrateStyleGradeData(data);
  const defaultData = createDefaultNodeData("style", data.title || "Style", 1);
  const customPaletteColors = normalizedCustomPaletteColors(data);
  const legacyCustomPalette = data.stylePreset === "Custom Palette";
  return {
    ...defaultData,
    ...data,
    title: data.title || "Style",
    stylePreset: normalizeStylePresetName(legacyCustomPalette ? "None" : data.stylePreset || "None"),
    libraryStyle: data.libraryStyle ? lookSnapshot(data.libraryStyle) : null,
    libraryGrade: data.libraryGrade ? lookSnapshot({ ...data.libraryGrade, prompt: "", styleAnalysis: null }) : null,
    gradePreset: normalizeStyleGradePresetName(data.gradePreset),
    precisePalette: {
      colors: normalizedCustomPaletteColors(styleGradePaletteData({ ...data, gradePreset: preciseColorPickerGrade })),
      rgbText: String(data.precisePalette?.rgbText || ""),
      picker: /^#[0-9a-f]{6}$/i.test(String(data.precisePalette?.picker || "")) ? data.precisePalette.picker : "#ddc631",
      error: ""
    },
    customPaletteRgbText: String(data.customPaletteRgbText || ""),
    customPalettePicker: /^#[0-9a-f]{6}$/i.test(String(data.customPalettePicker || "")) ? data.customPalettePicker : "#ddc631",
    customPaletteColors,
    customPalettePreviewUrl: String(data.customPalettePreviewUrl || ""),
    customPaletteSourceName: String(data.customPaletteSourceName || ""),
    customPaletteStatus: "",
    customPaletteError: ""
  };
}

function normalizeVideoModelData(data = {}) {
  // Keep saved results, but require an explicit replacement before another paid run.
  const model = data.model == null ? videoModelNames.seedance : videoModelOptions.includes(data.model) ? data.model : "";
  return {
    ...createDefaultNodeData("videoModel", data.title || "Video Model", 1),
    ...data,
    ...videoModelSelectionPatch(data, model),
    title: data.title || "Video Model",
    prompt: data.prompt || "",
    batchCount: data.batchCount || "1"
  };
}


function normalizeCharacterSheetVariants(data = {}) {
  const existing = Array.isArray(data.characterSheetVariants)
    ? data.characterSheetVariants.filter((variant) => variant?.wardrobeId && (variant?.generated?.url || variant?.generated?.localUrl))
    : [];
  if (existing.length || !data.resultUrl || normalizeCharacterCustomSheets(data)
    .some(sheet => [sheet.localUrl, sheet.url].includes(data.resultUrl))) return existing;

  const generated = (Array.isArray(data.resultItems) ? data.resultItems.find((item) => item?.url === data.resultUrl) : null) || {
    url: data.resultUrl,
    type: "image",
    label: `@${cleanPromptTag(data.characterName || data.title || "Character") || "Character"} Character Sheet`,
    fileName: data.fileName || ""
  };
  return [{
    wardrobeId: data.activeWardrobeId || characterDefaultWardrobeId,
    wardrobeUrl: data.compiledWardrobeUrl || "",
    wardrobeFileName: "Existing wardrobe",
    generated
  }];
}

function textModelTitleFromLegacy(title) {
  return assistantTitle(title);
}

function normalizeUtilityData(data = {}) {
  if (isLayersNode({ type: "utility", data })) return normalizeLayersData(data, true);
  if (isReframeNode({ type: "utility", data })) return normalizeCameraCoverageData({ ...data,
    utilityMode: "video", utilityVideoModel: utilityVideoModelNames.reframe, resultType: "image" });
  const utilityModeValue = data.utilityMode === "image" ? "image" : "video";
  const utilityVideoModel = normalizedUtilityVideoModelName(data.utilityVideoModel);
  const utilityImageModel = normalizedUtilityImageModelName(data.utilityImageModel);
  const specializedData = utilityModeValue === "image" && isUtilityFrameItModel(utilityImageModel)
    ? normalizeFrameItData(data)
    : utilityModeValue === "image" && isUtilityModel3DModel(utilityImageModel)
      ? normalizeModel3DData(data)
      : utilityModeValue === "image" && isUtilityCoverageModel(utilityImageModel)
        ? normalizeCoverageData(data)
        : data;
  const selectedAspectRatios = normalizedAutoAspectRatios(data);
  const activeAspectKeys = new Set(autoAspectTargetsForData({ selectedAspectRatios }).map(autoAspectTargetKey));
  const autoAspectResults = normalizedAutoAspectResults(data).filter((result) => activeAspectKeys.has(result.key));
  const autoAspectItems = autoAspectResultItems({ autoAspectResults });
  const autoAspectSelectedIndex = Math.min(
    Math.max(0, Math.trunc(Number(data.selectedResultIndex) || 0)),
    Math.max(0, autoAspectItems.length - 1)
  );
  return {
    ...specializedData,
    title: specializedData.title || "Utility",
    utilityMode: utilityModeValue,
    model: isUtilityModel3DModel(utilityImageModel) || (utilityModeValue === "image" && isUtilityCoverageModel(utilityImageModel)) ? specializedData.model : videoModelNames.wanFunControl,
    utilityImageModel,
    utilityVideoModel,
    videoOutpaint: normalizeUtilityOutpaintSettings(data.videoOutpaint),
    videoOutpaintSnap: data.videoOutpaintSnap !== false,
    outpaintPromptMode: normalizeOutpaintPromptMode(data.outpaintPromptMode),
    outpaintGuidance: String(data.outpaintGuidance || ""),
    outpaintBusy: false,
    selectedAspectRatios,
    autoAspectResults,
    autoAspectModel: normalizeAutoAspectModel(data.autoAspectModel || (isUtilityAutoAspectModel(utilityImageModel) ? data.model : "")),
    autoAspectResolution: normalizeImageModelResolutionForModel(data.autoAspectResolution || data.resolution || "2K", normalizeAutoAspectModel(data.autoAspectModel || (isUtilityAutoAspectModel(utilityImageModel) ? data.model : ""))),
    removeTextGraphics: Boolean(data.removeTextGraphics),
    ...(utilityModeValue === "image" && isUtilityAutoAspectModel(utilityImageModel) ? {
      resultItems: autoAspectItems,
      resultUrl: autoAspectItems[autoAspectSelectedIndex]?.url || autoAspectItems[0]?.url || data.resultUrl || "",
      selectedResultIndex: autoAspectSelectedIndex
    } : {}),
    resultType: utilityModeValue === "video" ? utilityVideoOutputType(utilityVideoModel) : isUtilityModel3DModel(utilityImageModel) ? "model3d" : "image",
    dwposeDrawMode: data.dwposeDrawMode || "body-pose",
    patinaMaps: patinaMapsForData(data),
    patinaOutputFormat: data.patinaOutputFormat || "png",
    patinaSeed: data.patinaSeed || "",
    colorIdMatteColor: normalizeColorIdMatteColor(data.colorIdMatteColor),
    colorIdMatteTolerance: colorIdMatteTolerance(data.colorIdMatteTolerance),
    colorIdMatteSampleRadius: colorIdMatteSampleRadius(data.colorIdMatteSampleRadius),
    colorIdMatteInvert: Boolean(data.colorIdMatteInvert),
    colorIdMatteName: String(data.colorIdMatteName || ""),
    colorIdMatteItems: normalizeColorIdMatteItems(data.colorIdMatteItems),
    colorIdMattePreviewMode: normalizeChoice(data.colorIdMattePreviewMode, ["overlay", "rgb", "matte"], "overlay"),
    colorIdMatteBlur: colorIdMatteBlur(data.colorIdMatteBlur),
    colorIdMatteExpand: colorIdMatteExpand(data.colorIdMatteExpand),
    colorIdMatteStartTime: data.colorIdMatteStartTime ?? "",
    colorIdMatteEndTime: data.colorIdMatteEndTime ?? "",
    colorIdMatteOutputFormat: normalizeChoice(data.colorIdMatteOutputFormat, colorIdMatteVideoOutputOptions.map(([value]) => value), "mp4"),
    compositeInvertMask: Boolean(data.compositeInvertMask),
    compositeMaskBlur: colorIdMatteBlur(data.compositeMaskBlur),
    compositeMaskExpand: colorIdMatteExpand(data.compositeMaskExpand),
    compositeOutputFormat: normalizeChoice(data.compositeOutputFormat, colorIdMatteVideoOutputOptions.map(([value]) => value), "mp4"),
    wanVaceNegativePrompt: String(data.wanVaceNegativePrompt || ""),
    wanVaceMatchInputNumFrames: data.wanVaceMatchInputNumFrames !== false,
    wanVaceNumFrames: data.wanVaceNumFrames || 81,
    wanVaceMatchInputFps: data.wanVaceMatchInputFps !== false,
    wanVaceFps: data.wanVaceFps || 16,
    wanVaceResolution: normalizeChoice(data.wanVaceResolution, wanVaceResolutionOptions, "720p"),
    wanVaceAspectRatio: normalizeChoice(data.wanVaceAspectRatio, wanVaceAspectRatioOptions, "auto"),
    wanVaceNumInferenceSteps: data.wanVaceNumInferenceSteps || 30,
    wanVaceGuidanceScale: data.wanVaceGuidanceScale || 5,
    wanVaceSampler: normalizeChoice(data.wanVaceSampler, wanVaceSamplerOptions, "unipc"),
    wanVaceShift: data.wanVaceShift || 5,
    wanVaceEnableSafetyChecker: data.wanVaceEnableSafetyChecker !== false,
    wanVaceEnablePromptExpansion: Boolean(data.wanVaceEnablePromptExpansion),
    wanVacePreprocess: Boolean(data.wanVacePreprocess),
    wanVaceAcceleration: normalizeChoice(data.wanVaceAcceleration, wanVaceAccelerationOptions, "regular"),
    wanVaceVideoQuality: normalizeChoice(data.wanVaceVideoQuality, ["low", "medium", "high", "maximum"], "high"),
    wanVaceVideoWriteMode: normalizeChoice(data.wanVaceVideoWriteMode, ["fast", "balanced", "small"], "balanced"),
    wanVaceNumInterpolatedFrames: Math.max(0, Math.round(Number(data.wanVaceNumInterpolatedFrames || 0))),
    stillFrameTime: data.stillFrameTime ?? 0,
    sam3VideoDetectionThreshold: data.sam3VideoDetectionThreshold ?? 0.5,
    extractFrameTime: data.extractFrameTime ?? 0,
    extractFrameFormat: data.extractFrameFormat === "jpeg" ? "jpeg" : "png",
    batchCount: data.batchCount || "1",
    preprocessVideo: data.preprocessVideo !== false,
    preprocessType: data.preprocessType || "depth",
    matchInputNumFrames: data.matchInputNumFrames !== false,
    numFrames: data.numFrames || 81,
    matchInputFps: data.matchInputFps !== false,
    fps: data.fps || 16,
    voidNumFrames: normalizeVoidVideoFrameCount(data.voidNumFrames),
    rifeNumFrames: data.rifeNumFrames || 1,
    rifeUseSceneDetection: data.rifeUseSceneDetection !== false,
    rifeUseCalculatedFps: data.rifeUseCalculatedFps !== false,
    rifeFps: data.rifeFps || 24,
    rifeLoop: Boolean(data.rifeLoop),
    bytedanceUpscalerTargetResolution: data.bytedanceUpscalerTargetResolution || "1080p",
    bytedanceUpscalerTargetFps: data.bytedanceUpscalerTargetFps || "30fps",
    bytedanceUpscalerPreset: data.bytedanceUpscalerPreset || "general",
    bytedanceUpscalerTier: data.bytedanceUpscalerTier || "standard",
    bytedanceUpscalerFidelity: data.bytedanceUpscalerFidelity || "high",
    bytedanceUpscalerScaleRatio: data.bytedanceUpscalerScaleRatio || "",
    topazUpscalerModel: data.topazUpscalerModel || "Proteus",
    topazUpscalerFactor: data.topazUpscalerFactor || 2,
    topazUpscalerTargetFps: data.topazUpscalerTargetFps || "source",
    topazUpscalerBillingTier: data.topazUpscalerBillingTier || "auto",
    topazUpscalerH264Output: Boolean(data.topazUpscalerH264Output),
    topazUpscalerCompression: data.topazUpscalerCompression ?? "",
    topazUpscalerNoise: data.topazUpscalerNoise ?? "",
    topazUpscalerHalo: data.topazUpscalerHalo ?? "",
    topazUpscalerGrain: data.topazUpscalerGrain ?? "",
    topazUpscalerRecoverDetail: data.topazUpscalerRecoverDetail ?? "",
    numInferenceSteps: data.numInferenceSteps || 27,
    guidanceScale: data.guidanceScale || 6,
    shift: data.shift || 5,
    seed: data.seed || ""
  };
}

function isLegacyDirectionNode(node) {
  return node.type === "direction" || (node.type === "style" && hasLegacyDirectionData(node));
}

function hasLegacyDirectionData(node) {
  const data = node.data || {};
  return Array.isArray(data.styleImages) || "activated" in data || "locked" in data || "hiddenPrompt" in data || "shotPreset" in data || "lensPreset" in data || "typePreset" in data;
}

function splitLegacyDirectionNode(node) {
  const data = node.data || {};
  const transferNode = clearStaleRunningState({
    ...node,
    type: "transfer",
    data: {
      ...data,
      title: transferTitleFromLegacy(data.title),
      transferImages: data.transferImages || data.styleImages || [],
      moodBoardScale: data.moodBoardScale || 1,
      hiddenPrompt: transferPromptSuffix
    }
  });

  const cameraNode = hasCameraPreset({ data })
    ? {
        id: `${node.id}-camera`,
        type: "camera",
        x: node.x + 360,
        y: node.y,
        data: {
          title: "Camera",
          shotPreset: data.shotPreset || "None",
          lensPreset: data.lensPreset || "None",
          typePreset: data.typePreset || "None"
        }
      }
    : null;

  const styleNode =
    data.stylePreset && data.stylePreset !== "None"
      ? {
          id: `${node.id}-style`,
          type: "style",
          x: node.x + 360,
          y: node.y + 118,
          data: {
            title: "Style",
            stylePreset: data.stylePreset
          }
        }
      : null;

  return {
    originalId: node.id,
    transferNode,
    cameraNode,
    styleNode
  };
}

function edgesForLegacyDirection(edge, split) {
  const edges = [];

  if (edge.to.port === "imagePromptIn") {
    edges.push({
      ...cloneEdge(edge),
      id: `${edge.id}-transfer`,
      from: { nodeId: split.transferNode.id, port: "transferOut" },
      to: { ...edge.to, port: "transferIn" },
      color: portColors.transfer
    });

    if (split.cameraNode) {
      edges.push({
        id: `${edge.id}-camera`,
        from: { nodeId: split.cameraNode.id, port: "cameraOut" },
        to: { ...edge.to, port: "cameraIn" },
        color: portColors.camera
      });
    }

    if (split.styleNode) {
      edges.push({
        id: `${edge.id}-style`,
        from: { nodeId: split.styleNode.id, port: "styleOut" },
        to: { ...edge.to, port: "styleIn" },
        color: portColors.style
      });
    }
  }

  if (edge.to.port === "sourceIn") {
    edges.push({
      ...cloneEdge(edge),
      id: `${edge.id}-transfer`,
      from: { nodeId: split.transferNode.id, port: "transferOut" },
      color: portColors.transfer
    });
  }

  return edges;
}

function normalizeEdgeForCurrentGraph(edge, nodeMap) {
  const source = nodeMap.get(edge.from.nodeId);
  if (!source) return null;

  const nextEdge = cloneEdge(edge);
  const target = nodeMap.get(edge.to.nodeId);

  if (isModel3DNode(target) && nextEdge.to.port === "imageIn") {
    nextEdge.to.port = "frontImageIn";
  }

  if (target?.type === "utility" && !utilityInputPortIds(target.data?.utilityMode, target.data?.utilityImageModel, target.data?.utilityVideoModel).includes(nextEdge.to.port)) {
    return null;
  }

  if (source.type === "transfer") {
    nextEdge.from.port = "transferOut";
    if (nextEdge.to.port === "imagePromptIn") nextEdge.to.port = "transferIn";
    nextEdge.color = portColors.transfer;
  }

  if (source.type === "camera") {
    if (!hasCameraPreset(source)) return null;
    nextEdge.from.port = "cameraOut";
    nextEdge.color = portColors.camera;
  }

  if (source.type === "style") {
    nextEdge.from.port = "styleOut";
    nextEdge.color = portColors.style;
  }

  if (source.type === "skillDirector") {
    nextEdge.from.port = "directorOut";
    if (target?.type === "videoModel" && nextEdge.to.port === "promptIn") nextEdge.to.port = "directorIn";
    if (target?.type === "storyboard") return null;
    nextEdge.color = portColors.director;
  }

  if (source.type === "utility") {
    if (isUtilityAutoAspectModel(source.data?.utilityImageModel) && autoAspectRatioFromOutputPort(nextEdge.from.port)) {
      if (!autoAspectOutputItem(source, nextEdge)) return null;
    } else {
      nextEdge.from.port = "utilityOut";
    }
    const outputType = utilityOutputType(source);
    nextEdge.color = outputType === "video" ? portColors.video : outputType === "model3d" ? portColors.model3d : portColors.image;
  }

  if (source.type === "autoAspect") {
    if (!autoAspectOutputItem(source, nextEdge)) return null;
    nextEdge.color = portColors.image;
  }

  if (source.type === "composer") {
    if (nextEdge.from.port === "promptOut" || nextEdge.to.port === "promptIn") return null;
    nextEdge.from.port = "imageOut";
    nextEdge.color = portColors.image;
  }

  if (source.type === "model3d") {
    nextEdge.from.port = "modelOut";
    nextEdge.color = portColors.model3d;
  }
  if (source.type === "character") {
    if (nextEdge.from.port === "voiceOut") {
      nextEdge.color = portColors.audio;
    } else {
      nextEdge.from.port = "characterOut";
      nextEdge.color = portColors.character;
    }
  }

  if (target?.type === "composer" && isComposerCharacterInputPort(nextEdge.to.port, target)) {
    if (source.type !== "character" || nextEdge.from.port === "voiceOut") return null;
    nextEdge.from.port = "characterOut";
    nextEdge.color = portColors.character;
  }

  if (!inputPortIdsForNode(target).includes(nextEdge.to.port)) return null;
  if (source.canvasId && target.canvasId && source.canvasId !== target.canvasId) return null;
  const legacyCharacterVoice = source.type === "character" && nextEdge.from.port === "voiceOut";
  if (!legacyCharacterVoice && !outputPortIdsForNode(source).includes(nextEdge.from.port)) return null;
  if (isVideoModelUnsupportedInput(target, nextEdge.to.port)) return null;
  if (!portsAreCompatible(source, nextEdge.from.port, target, nextEdge.to.port)) return null;

  return nextEdge;
}

function transferTitleFromLegacy(title) {
  if (!title) return "Mood Board";
  return String(title).replace(/^(Style|Direction|Transfer)\b/, "Mood Board");
}

function roundPreviewScale(value) {
  return Math.round(value * 100) / 100;
}
