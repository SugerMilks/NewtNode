import { migrateNanoBananaSettings } from "../nanoBanana3.js";
import { imageModelOptions, videoModelOptions } from "../modelOptions.js";
import { filmDirectorVideoModelSupportsMusic } from "../filmDirectorApproaches.js";
import { migrateOpenAiImageSettings } from "../openAiImage26.js";
import { migrateSeedreamSettings } from "../seedream55.js";
import { isCoverageNode } from "../coveragePresets.js";
import { supportsAtlasImageModel } from "../atlasImages.js";
import { supportsAtlasVideoModel } from "../atlasVideos.js";
import { supportsKreaModel } from "../kreaApi.js";
import { myNewtProtectionError } from "./workProtection.js";

export function normalizeMyNewtFavoriteModels(data = {}) {
  data = migrateNanoBananaSettings(migrateSeedreamSettings(migrateOpenAiImageSettings(data)));
  return {
    favoriteImageModel: imageModelOptions.includes(data.favoriteImageModel) ? data.favoriteImageModel : "",
    favoriteVideoModel: videoModelOptions.includes(data.favoriteVideoModel) ? data.favoriteVideoModel : ""
  };
}

const modelFields = {
  imageModel: ["favoriteImageModel", "model", "imageModel"],
  coverage: ["favoriteImageModel", "model", "imageModel"],
  character: ["favoriteImageModel", "characterSheetModel", "imageModel"],
  videoModel: ["favoriteVideoModel", "model", "videoModel"],
  skillDirector: ["favoriteVideoModel", "skillVideoModel", "videoModel"]
};

// Fresh-node defaults; preset copies use the compatibility checks below.
export function myNewtFavoriteCreationPatch(type, settings, catalog = [], explicitPatch = {}, { musicRequired = false, directorRequired = false } = {}) {
  const config = modelFields[type];
  if (!config) return {};
  const [preference, field, modelType] = config;
  if (Object.hasOwn(explicitPatch, field)) return {};
  const model = normalizeMyNewtFavoriteModels(settings)[preference];
  if (!model || !catalog.find((entry) => entry.type === modelType)?.options?.model?.includes(model)) return {};
  if (!(catalog.find((entry) => entry.type === type) || (type === "coverage" && catalog.find((entry) => entry.type === "utility")))?.options?.[field]?.includes(model)) return {};
  if (modelType === "videoModel" && (directorRequired || type === "skillDirector" || musicRequired || explicitPatch.skillApproach === "music-video") && !filmDirectorVideoModelSupportsMusic(model)) return {};
  return { [field]: model };
}

// This prepares only a new agent-owned copy, never the stored preset or live nodes.
export function myNewtPresetModelChoices(graph, settings, catalog = [], { provider = "fal", overrides = {} } = {}) {
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) throw new Error("Provide preset model overrides by original node ID.");
  const nodes = graph.nodes || [], edges = graph.edges || [], patches = [], skipped = [];
  const favorites = normalizeMyNewtFavoriteModels(settings);
  for (const id of Object.keys(overrides)) if (!nodes.some(node => node.id === id)) throw new Error("A model override refers to an unknown preset node.");
  for (const node of nodes) {
    const type = isCoverageNode(node) ? "coverage" : node.type, config = modelFields[type];
    const explicit = Object.hasOwn(overrides, node.id);
    if (!config) {
      if (explicit) throw new Error("This preset node does not support model overrides.");
      continue;
    }
    const [preference, field, modelType] = config, data = node.data || {};
    const model = explicit ? overrides[node.id] : favorites[preference];
    if (explicit && (typeof model !== "string" || !model.trim())) throw new Error("Choose an exact model name for each preset override.");
    if (!model || model === data[field]) continue;
    const skip = reason => {
      if (explicit) throw new Error(`Cannot use ${model} for ${data.title || node.id}: ${reason}`);
      skipped.push({ nodeId: node.id, model, reason });
    };
    if (data.locked || myNewtProtectionError(graph, { operation: "update", payload: { nodeId: node.id } }) || (type === "character" && data.activated)
      || (type === "skillDirector" && (data.skillDirectorBuilt || data.skillDirectorLocks?.setup || data.skillDirectorScenes?.length))) {
      skip("Its saved configuration is locked or already built. Use a fresh compatible node instead."); continue;
    }
    const incoming = edges.filter(edge => edge.to.nodeId === node.id);
    if (type === "videoModel" && incoming.some(edge => edge.to.port === "directorIn")) {
      skip("Its connected Director controls the video model. Apply the requested choice to the Director instead."); continue;
    }
    const patch = myNewtFavoriteCreationPatch(type, { ...settings, [preference]: model }, catalog, {}, {
      musicRequired: data.skillApproach === "music-video" || incoming.some(edge => /audio|music/i.test(edge.to.port))
    });
    if (!patch[field]) { skip("The model is disabled or does not support this node's requirements."); continue; }
    if ((provider === "atlas" && !(modelType === "imageModel" ? supportsAtlasImageModel(model) : supportsAtlasVideoModel(model)))
      || (provider === "krea" && !supportsKreaModel(modelType === "imageModel" ? "image" : "video", model))) {
      skip("The model is unavailable on the selected provider."); continue;
    }
    if (type === "videoModel" && (data.seedanceDraft || data.seedanceTask === "edit" || incoming.some(edge => !["promptIn", "styleIn"].includes(edge.to.port)))) {
      skip("This video workflow has model-specific inputs or Draft/Edit settings. Review compatibility before choosing another model."); continue;
    }
    const controls = catalog.find(entry => entry.type === (type === "coverage" ? "utility" : modelType))?.modelControls?.[model]
      || catalog.find(entry => entry.type === modelType)?.modelControls?.[model] || {};
    let incompatible = false;
    for (const key of ["resolution", "aspectRatio", "duration", "quality"]) {
      const dataKey = type === "skillDirector" ? ({ resolution: "skillResolution", aspectRatio: "skillAspectRatio", duration: "skillDurationSeconds" })[key] : key;
      const value = data[dataKey];
      if (value == null || value === "" || !controls[key]?.length) continue;
      const compared = type === "skillDirector" && key === "duration" ? `${value} seconds` : value;
      const equivalent = controls[key].find(option => String(option).split(" (")[0].toLowerCase() === String(compared).split(" (")[0].toLowerCase());
      if (equivalent === undefined) { incompatible = true; skip(`The saved ${key} (${value}) is not supported. Do not silently change production settings.`); break; }
      if (type !== "skillDirector" && equivalent !== value) patch[dataKey] = equivalent;
    }
    if (!incompatible) patches.push({ nodeId: node.id, patch });
  }
  return { patches, skipped };
}

export function applyMyNewtPresetModelChoices(graph, patches = [], selectData) {
  const byId = new Map(patches.map(item => [item.nodeId, item.patch]));
  if (byId.size !== patches.length || [...byId.keys()].some(id => !graph.nodes.some(node => node.id === id))) throw new Error("Preset model choices no longer match this workflow.");
  return { ...graph, nodes: graph.nodes.map(node => {
    const patch = byId.get(node.id);
    if (!patch) return node;
    // Set the selected model before normalization so compatible saved settings survive.
    return { ...node, data: selectData(node.type, { ...node.data, ...patch }, patch) };
  }) };
}

export const myNewtFavoriteModelInstructions = "Favorite image and video models are defaults for NEW nodes and NEW workflow copies you create, including copies of saved presets and compatible Character, Coverage and Director choices. An explicit user-requested model wins; otherwise use the configured favorite when enabled and compatible. Read preset details: copyModelChoices lists model patches automatically applied to the NEW copy and skipped choices with reasons. Use those effective models in plan deliverables and cost estimates, not the stored preset's older model. For an explicit user model, pass modelOverrides:{originalPresetNodeId:exactModelName} on read and preset, then inspect the inserted copy before running. Do not invent an override merely to avoid a compatible favorite. Preserve models in pre-existing canvas nodes and duplicates, the saved preset library itself, style/grade/camera choices, locks and approved work. Never change those models just to match a favorite, even with permission to edit existing nodes. A built Director already controlling a Video node takes precedence. Storyboard's chosen image model and all reasoning/LLM models remain unchanged. Explain a necessary alternative when a favorite is unavailable or incompatible; do not silently drop references, shorten duration, change quality or resubmit a paid run. Older creative skills or tutorial preferences about preserving preset models do not override this new-copy policy.";
