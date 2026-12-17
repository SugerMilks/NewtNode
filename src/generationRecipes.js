import { isNanoBanana3Model, nanoBanana3ThinkingDefault } from "./nanoBanana3.js";
import { isOpenAiImage26Model } from "./openAiImage26.js";
import { createNodeId } from "./workflowState.js";
import { nodeTypeLabel } from "./nodeRegistry.js";
import { assetFromOutputItem, isLocalDraggableMediaUrl } from "./mediaAssets.js";
import { characterOutputSheetVariant, customCharacterSheetId, generatedCharacterSheetId } from "./characterSheetLibrary.js";
import { lookSnapshot } from "./looks.js";
import { activeFilmStillGrade } from "./filmStillGrade.js";
import { imageModelOptions, videoModelOptions } from "./modelOptions.js";

const settingsKeys = ["model", "aspectRatio", "resolution", "quality", "thinkingLevel", "planningEffort", "background",
  "duration", "seedanceTask", "seedanceDraft", "generateAudio", "seed"];
const controls = {
  camera: ["shotPreset", "lensPreset", "typePreset"],
  style: ["stylePreset", "gradePreset", "libraryStyle", "libraryGrade", "precisePalette", "customPaletteRgbText",
    "customPaletteColors", "customPalettePreviewUrl", "customPalettePicker", "customPaletteSourceName", "styleGradeVersion"]
};
const characterKeys = ["characterName", "characterPhysicalDetails", "characterReferenceNotes", "characterTraits",
  "customCharacterTraits", "nonHumanCharacter", "cinematicCharacterSheet", "characterSheetModel", "autoWardrobe"];
const pick = (data, keys) => Object.fromEntries(keys.filter(key => data?.[key] !== undefined).map(key => [key, data[key]]));
const settingsOf = data => Object.fromEntries(Object.entries(pick(data, settingsKeys))
  .filter(([, value]) => ["number", "boolean", "string"].includes(typeof value)));
const mediaPorts = {
  imagePromptIn: "image", referenceImageIn: "image", startFrameIn: "image", endFrameIn: "image",
  referenceVideoIn: "video", referenceAudioIn: "audio", characterIn: "character", transferIn: "transfer"
};
const titles = { promptIn: "Prompt", imagePromptIn: "Image Prompt", referenceImageIn: "Reference Image", startFrameIn: "Start Frame",
  endFrameIn: "End Frame", referenceVideoIn: "Reference Video", referenceAudioIn: "Reference Audio",
  characterIn: "Character", transferIn: "Mood Board", cameraIn: "Camera", styleIn: "Style" };

export function recipeInputTitle(input) {
  return [titles[input.port], input.title].filter((value, i, all) => value && all.indexOf(value) === i).join(" / ");
}

// Keep the editable parts of the inputs, never job state, conversation history,
// other wardrobe variants or a recursive chain of earlier result recipes.
function controlValues(type, data) {
  const values = pick(data, controls[type]);
  if (type === "style") {
    for (const key of ["libraryStyle", "libraryGrade"]) if (values[key]) values[key] = lookSnapshot(values[key]);
    const grade = activeFilmStillGrade(data);
    if (grade) values.filmStillGrade = grade;
  }
  return structuredClone(values);
}

function imageAsset(item) {
  const url = item?.localUrl || item?.url;
  if (!isLocalDraggableMediaUrl(url)) return null;
  return { ...pick(item, ["id", "label", "fileName", "mimeType"]), mediaType: "image", type: "image", localUrl: url, url };
}

function characterValues(data, url) {
  const values = pick(data, characterKeys);
  const variant = characterOutputSheetVariant(data);
  const wardrobe = data.characterWardrobes?.find(w => w?.id === variant?.wardrobeId);
  return structuredClone({ ...values, portrait: imageAsset(data.characterPortrait), base: imageAsset(data.characterBaseSheet),
    wardrobe: imageAsset(wardrobe), ...(variant?.wardrobeId && variant.source !== "custom" && imageAsset(variant.generated)?.url === url
      ? { wardrobeId: variant.wardrobeId, wardrobeFileName: variant.wardrobeFileName } : {}) });
}

function promptRecipeInputs(connections, readText, job) {
  return (connections || []).flatMap(connection => {
    const { source } = connection;
    if (job && source.id !== job.nodeId) return [];
    const text = job ? job.prompt : readText ? readText([connection]) :
      source.type === "plainText" ? source.data.text : source.data.resultText;
    if (!text) return [];
    return [{ port: "promptIn", title: source.data.title, kind: source.type === "text" ? "text" : "plainText", text }];
  });
}

export function imageRecipe({ node, prompt, aspectRatio, imagePromptItems, recipeContext = {} }) {
  const { incoming = {}, provider, originalPrompt, readText, job } = recipeContext;
  const promptInputs = promptRecipeInputs(incoming.promptIn, readText, job);
  const compiled = originalPrompt === undefined || (incoming.imagePromptIn || []).some(({ source }) => source.type === "composer");
  const inputs = !compiled && promptInputs.map(input => input.text).join("\n") === originalPrompt ? [...promptInputs] : [];
  for (const type of Object.keys(controls)) {
    const port = type + "In";
    for (const { source } of incoming[port] || []) {
      inputs.push({ port, title: source.data.title, values: controlValues(type, source.data) });
    }
  }
  for (const { url, label, referenceSourceId, sourceTitle } of imagePromptItems) {
    // A chat revision can also be the file used by a Character or Mood Board.
    // Only a bound reference has their source ID. A URL cannot identify a role.
    const source = referenceSourceId
      ? [...(incoming.characterIn || []), ...(incoming.transferIn || [])].find(item => item.source.id === referenceSourceId)?.source
      : incoming.imagePromptIn?.find(item => item.source.data.resultUrl === url)?.source;
    const role = source?.type === "character" ? "characterIn" : source?.type === "transfer" ? "transferIn" : "imagePromptIn";
    const grade = !referenceSourceId && inputs.some(i => i.port === "styleIn" && i.values.customPalettePreviewUrl === url)
      && !sourceTitle && (label?.startsWith("Film Still Grade reference") || (!source && (!label || label === "Grade")));
    inputs.push({ port: role, url, title: sourceTitle || source?.data.title || label, label, ...(grade ? { grade: true } : {}),
      ...(role === "characterIn" ? { character: characterValues(source.data, url) } : {}),
      ...(role === "transferIn" ? { hiddenPrompt: source.data.hiddenPrompt,
        images: (source.data.transferImages || []).map(imageAsset).filter(Boolean), scale: source.data.moodBoardScale } : {}) });
  }
  const settings = settingsOf({ ...node.data, aspectRatio: aspectRatio || node.data.aspectRatio });
  if (!isOpenAiImage26Model(settings.model)) delete settings.planningEffort;
  if (isNanoBanana3Model(settings.model)) {
    delete settings.quality;
    settings.thinkingLevel ||= nanoBanana3ThinkingDefault;
  } else delete settings.thinkingLevel;
  return { version: 2, type: "imageModel", title: node.data.title, settings, prompt: compiled ? prompt : originalPrompt, compiled,
    submitted: prompt, inputs, provider, batchCount: node.data.batchCount || 1 };
}

export function videoRecipe(request, result) {
  const inputs = [];
  for (const key of ["startFrame", "endFrame", "referenceImage", "referenceVideo", "referenceAudio"]) {
    for (const [index, url] of (request[key + "Urls"] || []).entries()) {
      inputs.push({ port: key + "In", url, title: request[key + "Labels"]?.[index] || "" });
    }
  }
  return { version: 1, type: "videoModel", prompt: request.prompt, submitted: request.prompt,
    settings: settingsOf({ ...request, seed: result.seed ?? request.seed }), inputs,
    provider: result.provider || result.cost?.provider, compiled: true, director: Boolean(request.filmDirector) };
}

function validInput(input) {
  if (!input || typeof input.port !== "string" ||
      [input.title, input.label, input.hiddenPrompt].some(value => value != null && typeof value !== "string")) return false;
  if (input.port === "promptIn") return !input.url && ["text", "plainText"].includes(input.kind) && typeof input.text === "string";
  if (input.port === "cameraIn" || input.port === "styleIn") {
    return !input.url && input.values && typeof input.values === "object" && !Array.isArray(input.values)
      && (!input.values.customPalettePreviewUrl || isLocalDraggableMediaUrl(input.values.customPalettePreviewUrl));
  }
  if (input.images != null && (!Array.isArray(input.images) || !input.images.every(imageAsset))) return false;
  if (input.character) {
    const values = input.character;
    if (typeof values !== "object" || Array.isArray(values)
      || (values.characterTraits != null && (!Array.isArray(values.characterTraits) || values.characterTraits.some(t => typeof t !== "string")))
      || characterKeys.some(key => key !== "characterTraits" && values[key] != null && !["string", "boolean"].includes(typeof values[key]))
      || [values.portrait, values.base, values.wardrobe].some(asset => asset != null && !imageAsset(asset))) return false;
  }
  return Object.hasOwn(mediaPorts, input.port) && isLocalDraggableMediaUrl(input.url);
}

function usableRecipe(saved, type) {
  if (!saved || saved.type !== type || typeof saved.prompt !== "string" ||
    !Array.isArray(saved.inputs) || saved.inputs.length > 100 || !saved.inputs.every(validInput)) return false;
  const prompts = saved.inputs.filter(input => input.port === "promptIn");
  if (saved.version === 1) return !prompts.length;
  return saved.version === 2 && type === "imageModel" && (!saved.title || typeof saved.title === "string")
    && (!prompts.length || (!saved.compiled && prompts.map(input => input.text).join("\n") === saved.prompt));
}

// History is local only. Reject mismatched, oversized or malformed metadata
// without ever failing the generation itself.
export function historyImageRecipe(body) {
  const saved = body?.generationRecipe;
  if (saved?.version !== 2 || saved.compiled || saved.submitted !== body.prompt || saved.settings?.model !== body.model
    || !usableRecipe(saved, "imageModel")) return undefined;
  const urls = saved.inputs.filter(input => input.url).map(input => input.url);
  if (JSON.stringify(urls) !== JSON.stringify(body.imagePromptUrls || [])) return undefined;
  if (JSON.stringify(saved).length > 192000) return undefined;
  return { ...pick(saved, ["version", "type", "prompt", "title", "settings", "inputs", "provider", "batchCount"]), compiled: false };
}

// A thumbnail may be a preview, a dragged copy or on another canvas. Only use
// the matching output, never the currently selected variation of its owner.
export function projectRecipeItem(item, nodes, byNode, readText, verifyCompiled) {
  if (item.type !== "image" || item.generationRecipe?.version === 2) return item;
  for (const node of nodes) {
    if (node.type !== "imageModel") continue;
    const pinned = node.data.pinnedOutput;
    const found = node.data.resultItems?.find(output => output?.url === item.url && output.generationRecipe)
      || (pinned?.url === item.url && pinned);
    const saved = found?.generationRecipe;
    if (!usableRecipe(saved, "imageModel")) continue;
    if (saved.version === 2) return found;
    const incoming = byNode[node.id] || {};
    const prompts = promptRecipeInputs(incoming.promptIn, readText);
    const raw = prompts.map(input => input.text).join("\n") || node.data.prompt;
    if (saved.compiled) {
      if (!raw || !verifyCompiled?.(saved, node, incoming, raw)) return found;
    } else if (!prompts.length || raw !== saved.prompt) return found;
    return { ...found, generationRecipe: { ...saved, version: 2, compiled: false, prompt: raw, inputs: [...prompts, ...saved.inputs] } };
  }
  return item;
}

export function resultRecipe(item, history) {
  const prior = history?.settings || {};
  const type = item.type === "video" ? "videoModel" : "imageModel";
  const saved = [item?.generationRecipe, history?.generationRecipe].find(value => usableRecipe(value, type));
  const usable = Boolean(saved);
  const settings = settingsOf(usable ? saved.settings : { ...pick(history, ["seed", "duration"]), ...prior, ...item.exploreSettings,
    model: item.exploreSettings?.model || item.model || prior.model || history?.modelName });
  const recipe = usable ? saved : { type, partial: true, compiled: true,
    prompt: item.prompt || history?.prompt || "", inputs: [], missingLabels: prior.imagePromptLabels };
  const prompt = typeof recipe.prompt === "string" ? recipe.prompt : "";
  const submitted = history?.submittedPrompt || recipe.submitted || history?.prompt;
  return { ...recipe, prompt, settings, type, cost: item.cost ?? history?.cost,
    provider: recipe.provider || history?.provider || item.cost?.provider,
    submitted: typeof submitted === "string" ? submitted : "",
    canRecreate: (type === "videoModel" ? videoModelOptions : imageModelOptions).includes(settings.model)
      && Boolean(prompt || recipe.inputs.length) };
}

function recipeSource(input, compiled) {
  if (!input) return null;
  if (input.port === "promptIn") {
    return { type: input.kind, port: input.port, data: input.kind === "text"
      ? { resultText: input.text, assistantTargetId: "" } : { text: input.text } };
  }
  if (["styleIn", "cameraIn"].includes(input.port)) {
    if (compiled) return null; // These instructions are already in the submitted prompt.
    const type = input.port.slice(0, -2);
    return { type, port: input.port, data: controlValues(type, input.values) };
  }
  if (!Object.hasOwn(mediaPorts, input.port) || !isLocalDraggableMediaUrl(input.url)) return null;
  if (!compiled && input.grade) return null;
  const port = compiled && ["characterIn", "transferIn"].includes(input.port) ? "imagePromptIn" : input.port;
  const type = mediaPorts[port];
  const item = { type: ["character", "transfer"].includes(type) ? "image" : type, url: input.url, label: input.label || input.title };
  const asset = assetFromOutputItem(item);
  const data = { resultUrl: item.url, resultItems: [item], mediaType: item.type, resultType: item.type,
    selectedResultIndex: 0, fileName: asset.fileName, mimeType: asset.mimeType };
  if (type === "character") {
    const values = input.character || {};
    const wardrobe = imageAsset(values.wardrobe);
    const sheet = { ...item, ...asset };
    Object.assign(data, structuredClone(pick(values, characterKeys)),
      { locked: true, activated: true, characterTab: "sheet", characterPortrait: imageAsset(values.portrait),
        characterBaseSheet: imageAsset(values.base), characterWardrobes: wardrobe ? [wardrobe] : [], activeWardrobeId: wardrobe?.id || "" });
    if (typeof values.wardrobeId === "string" && values.wardrobeId) {
      data.characterSheetVariants = [{ wardrobeId: values.wardrobeId, wardrobeUrl: wardrobe?.localUrl || "",
        wardrobeFileName: values.wardrobeFileName, generated: sheet }];
      data.activeCharacterSheetId = generatedCharacterSheetId(values.wardrobeId);
      data.compiledWardrobeUrl = wardrobe?.localUrl || "";
    } else {
      data.characterCustomSheets = [{ ...sheet, id: "recipe" }];
      data.activeCharacterSheetId = customCharacterSheetId("recipe");
    }
  }
  if (type === "transfer") Object.assign(data, { locked: true, activated: true,
    transferImages: (input.images || []).map(imageAsset), moodBoardScale: Number(input.scale) || 1,
    ...(input.hiddenPrompt ? { hiddenPrompt: input.hiddenPrompt } : {}) });
  return { type, port, data };
}

export function recreateRecipe(recipe, { createData, outputPort, position, canvasId }) {
  if (!recipe.canRecreate) throw new Error("No supported generation setup was recorded.");
  const add = (type, values, title) => ({ type, id: createNodeId(type), canvasId, ...position(type),
    data: { ...createData(type), ...values, title: title || nodeTypeLabel(type), status: "ready", error: "" } });
  const wiredPrompt = recipe.inputs.some(input => input.port === "promptIn");
  const model = add(recipe.type, { ...settingsOf(recipe.settings), prompt: wiredPrompt ? "" : recipe.prompt,
    batchCount: "1", settingsOpen: true }, recipe.title);
  const nodes = [model], edges = [];
  for (const input of recipe.inputs) {
    const source = recipeSource(input, recipe.compiled);
    if (!source) continue;
    const node = add(source.type, source.data, recipe.compiled ? input.label || input.title : input.title);
    const port = outputPort(node.type);
    nodes.push(node);
    edges.push({ id: createNodeId("edge"), from: { nodeId: node.id, port: port.id },
      to: { nodeId: model.id, port: source.port }, color: port.color });
  }
  return { nodes, edges };
}
