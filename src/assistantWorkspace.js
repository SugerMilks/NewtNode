import { imageModelOptions, videoModelOptions, utilityImageModelNames, utilityVideoModelNames } from "./modelOptions.js";
import { exploreTasks, exploreStyleFamilies, exploreGrades, exploreInfluences } from "./explore.js";
import { storyboardApproachDetails } from "./storyboardWorkflow.js";

const promptPorts = new Map([
  ["imageModel", "promptIn"], ["videoModel", "promptIn"], ["audioModel", "promptIn"],
  ["storyboard", "sceneDescriptionIn"], ["explore", "promptIn"], ["vector", "promptIn"],
  ["utility", "promptIn"], ["text", "textIn"]
]);
const inputPorts = ["imagePromptIn", "styleIn", "cameraIn", "characterIn", "transferIn", "imageIn", "sceneReferenceIn",
  "propsIn", "directorIn", "startFrameIn", "endFrameIn", "referenceImageIn", "referenceVideoIn", "referenceAudioIn", "audioIn", "maskVideoIn", "canvasVideoIn"];
const maxDestinations = 8;
const switches = ["UseReferences", "ReviewResult", "ProposePrompt", "AutoPublish", "GenerateImages", "AutoRevise", "ImageSets"];
const count = number => Number.isInteger(number) && number > 0 ? Math.min(number, 999) : 0;

function destinationSettings(type, data) {
  const settings = {};
  const model = type === "vector" ? data.vectorModel : data.model;
  if (imageModelOptions.includes(model) || videoModelOptions.includes(model) || model === "Ideogram Vector") settings[type === "vector" ? "vectorModel" : "model"] = model;
  for (const key of ["aspectRatio", "resolution", "duration", "frameCount", "storyboardTargetDuration", "batchCount", "directionCount", "creativeRange"]) {
    if (!["number", "string"].includes(typeof data[key])) continue;
    const value = String(data[key]);
    if (/^(?:Auto|\d{1,4}(?:[pk]|:\d{1,3}(?: \((?:Landscape|Portrait)\))?| seconds?)?)$/i.test(value)) settings[key] = value;
  }
  if (type === "videoModel") {
    if (typeof data.generateAudio === "boolean") settings.generateAudio = data.generateAudio;
    if (data.seedanceTask === "edit") settings.seedanceTask = "edit";
  }
  if (type === "storyboard") {
    const approach = Object.values(storyboardApproachDetails).find(item => item.label === data.storyboardApproach);
    if (approach || data.storyboardApproach === "Narrative") settings.storyboardApproach = approach?.label || "Standard";
    if (typeof data.useStoryboardStyle === "boolean") settings.useStoryboardStyle = data.useStoryboardStyle;
  }
  if (type === "explore") {
    for (const [key, choices] of Object.entries({ creativeTask: exploreTasks, styleFamily: exploreStyleFamilies, gradePreset: exploreGrades, referenceInfluence: exploreInfluences })) {
      if (choices.includes(data[key])) settings[key] = data[key];
    }
    if (typeof data.reviewPrompts === "boolean") settings.reviewPrompts = data.reviewPrompts;
    if (Array.isArray(data.exploreExtraModels)) settings.exploreExtraModels = data.exploreExtraModels.slice(0, 8).filter(name => imageModelOptions.includes(name));
  }
  if (type === "audioModel" && ["tts", "sts", "dialogue", "sfx", "music"].includes(data.audioMode)) settings.audioMode = data.audioMode;
  if (type === "vector" && data.vectorMode === "vectorize") settings.vectorMode = "vectorize";
  if (type === "utility" && ["image", "video"].includes(data.utilityMode)) {
    settings.utilityMode = data.utilityMode;
    const [key, choices] = data.utilityMode === "image" ? ["utilityImageModel", utilityImageModelNames] : ["utilityVideoModel", utilityVideoModelNames];
    if (Object.values(choices).includes(data[key])) settings[key] = data[key];
  }
  return settings;
}

// Rebuild on both sides of the wire. No node IDs, custom titles, prompts, paths or arbitrary settings.
export function normalizeAssistantWorkspace(value) {
  if (!value || !Array.isArray(value.destinations) || value.destinations.length > maxDestinations) {
    throw Object.assign(new Error("Assistant: invalid workspace context."), { status: 400 });
  }
  return {
    inputs: Object.fromEntries(["textIn", "imageIn", "videoIn"].map(port => [port, count(value.inputs?.[port])])),
    switches: Object.fromEntries(switches.map(key => [key, value.switches?.[key] === true])),
    imageTarget: ["none", "choose", "disconnected", "selected", "busy", "unavailable", "onRequest"].includes(value.imageTarget) ? value.imageTarget : "unknown",
    revisionSource: ["selected", "single attachment", "none"].includes(value.revisionSource) ? value.revisionSource : "unknown",
    pendingProposal: value.pendingProposal === true,
    moreDestinations: value.moreDestinations === true,
    destinations: value.destinations.filter(item => promptPorts.has(item?.type)).map(item => ({
      type: item.type, port: promptPorts.get(item.type), selected: item.type === "imageModel" && item.selected === true,
      settings: destinationSettings(item.type, item.settings || {}),
      connectedInputs: inputPorts.filter(port => Array.isArray(item.connectedInputs) && item.connectedInputs.includes(port))
    }))
  };
}

export function assistantWorkspace(node, nodes, edges, byNode, target, revisionSource, enabledModels) {
  const byId = new Map(nodes.map(item => [item.id, item]));
  const destinations = [];
  for (const { from, to } of edges) {
    if (from.nodeId !== node.id || from.port !== "promptOut") continue;
    const next = byId.get(to.nodeId);
    if (!next || next.data?.nodeDisabled || promptPorts.get(next.type) !== to.port || (node.canvasId && next.canvasId && node.canvasId !== next.canvasId)) continue;
    const inputs = byNode[next.id] || {};
    destinations.push({ type: next.type, selected: next.id === target?.id, settings: next.data,
      connectedInputs: inputPorts.filter(port => inputs[port]?.length) });
  }
  destinations.sort((a, b) => Number(b.selected) - Number(a.selected));
  const imageTarget = target
    ? !enabledModels.includes(target.data.model) ? "unavailable" : target.data.status === "running" || target.data.outpaintBusy ? "busy" : "selected"
    : node.data.assistantTargetId ? "disconnected" : destinations.some(item => item.type === "imageModel") ? "choose" : "none";
  return normalizeAssistantWorkspace({
    inputs: Object.fromEntries(["textIn", "imageIn", "videoIn"].map(port => [port, byNode[node.id]?.[port]?.length])),
    switches: Object.fromEntries(switches.map(key => [key, node.data["assistant" + key] !== false])),
    imageTarget, revisionSource: !revisionSource ? "none" : revisionSource.revisionReference ? "single attachment" : "selected",
    pendingProposal: Boolean(node.data.assistantProposal?.trim()),
    moreDestinations: destinations.length > maxDestinations, destinations: destinations.slice(0, maxDestinations)
  });
}

// Only narrow permissions. A topic, a connection or a past turn never requests a render.
export function assistantTurnMode(message) {
  const text = message.trim().toLowerCase().replaceAll("\u2019", "'")
    .replace(/^(?:(?:please|can you|could you|would you) +)+/, "");
  if (/^(?:should (?:i|we)|how (?:can|do|would|should|does|to)|where (?:is|are|can|do)|why (?:is|are|does|can|won't|can't|isn't|did|didn't|doesn't)|which (?:node|model|setting)|explain|show me how|tell me how)\b/.test(text)
    || /^(?:what(?:'s| is| are| does| do)|can i|compare)\b.*\b(?:newtnode|node|model|preview|compare|settings?|creative range|directorial freedom|explore|director|storyboard|editor|mood board|prompt output|workflow|difference)\b/.test(text)) return "advice";
  if (/^(?:generate|render) (?:this|that|my|the current) prompt[.!?]*$/.test(text)) return "creative";
  const deliverable = text.split(/\b(?:from|using|based on|with)\b/, 1)[0];
  if (/\b(?:prompt only|no render|do not generate|don't generate|without generating)\b/.test(text)
    || /^(?:write|draft|rewrite|suggest)\b/.test(text)
    || /^(?:edit|improve|refine|give me|create|make|generate|render|produce)\b.{0,70}\b(?:prompts?|brief|shot list|script|scene overview|voiceover|dialogue|video|music|audio|sound effects?)\b/.test(deliverable)) return "write";
  return "creative";
}
