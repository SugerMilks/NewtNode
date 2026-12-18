import { existingResultItemsForNode } from "./mediaResults.js";
import { assistantLimits } from "./assistantConversation.js";
import { enabledEdges } from "./nodeAvailability.js";
import { commandModelName } from "./assistantSettings.js";

export function assistantTitle(title) {
  const value = String(title || "").trim();
  const match = value.match(/^(?:Text(?: Model)?|Smart Text(?: Model)?|Assistant|Chat Model)( \d+)?((?: Copy)*)$/i);
  return !value ? "Chat Model" : match ? `Chat Model${match[1] || ""}${match[2] || ""}` : value;
}

export function assistantImageTargets(id, nodes = [], edges = []) {
  if (nodes.find(node => node.id === id)?.data?.nodeDisabled) return [];
  const ids = new Set(edges.filter(edge => edge.from?.nodeId === id && edge.from.port === "promptOut"
    && edge.to?.port === "promptIn").map(edge => edge.to.nodeId));
  return nodes.filter(node => node.type === "imageModel" && ids.has(node.id) && !node.data?.nodeDisabled);
}

export function assistantTarget(node, targets = []) {
  if (node.data?.assistantTargetId) return targets.find(target => target.id === node.data.assistantTargetId) || null;
  return targets.length === 1 ? targets[0] : null;
}

const creativeRequest = /^(?:make|create|generate|render|draw|edit|revise|redo|remake|add|remove|change|regenerate|recreate|rerun|run|try again)\b/i;
const switchRequest = /^(?:(?:switch|change|set)(?: (?:it|(?:(?:the|my|our|your|connected) )*(?:image )?models?))?(?: over| back)? to|use|try)\s+(.+)$/is;
const politeLead = /^(?:(?:now|please|can (?:you|we)|could (?:you|we)|would you|let['\u2019]?s|i['\u2019]d like to|i want to),?\s+)+/i;

// Only a direct command in the user's own message can change a node. Never parse model replies or history.
export function assistantModelCommand(message = "") {
  const text = message.trim().replace(politeLead, "").replace(/(?:,?\s+please)?[.!?]*$/i, "").trim();
  if (/\b(?:video|videos|movie|animation clip)\b/i.test(text)) return null;
  const prefix = text.match(switchRequest);
  if (prefix) {
    const model = commandModelName(prefix[1]);
    if (model) return { model, request: "" };
    const parts = prefix[1].match(/^(.{1,80}?)(?:[,:]\s*|\.\s+|\s+(?:and|to)\s+)(.+)$/is);
    if (!parts) return null;
    const choice = commandModelName(parts[1]);
    const request = parts[2].replace(/^(?:and |then )+/i, "").replace(politeLead, "");
    return choice && creativeRequest.test(request) ? { model: choice, request } : null;
  }
  if (!creativeRequest.test(text)) return null;
  // A dictated request often ends with a second sentence: "And then let's use ...".
  for (const separator of text.matchAll(/(?:[.,;!]\s+|\s+and\s+)(?:and\s+)?(?:then\s+)?/gi)) {
    const tail = text.slice(separator.index + separator[0].length);
    if (tail.length > 140) continue;
    const directive = tail.replace(politeLead, "").match(switchRequest);
    const model = directive && commandModelName(directive[1]);
    if (model) return { model, request: text.slice(0, separator.index).trim() };
  }
  const suffix = text.match(/^(.+)\s+(?:using|with)\s+(.{1,80})$/is);
  if (!suffix || /\bwith (?:flare|sunburst)$/i.test(text)) return null;
  const model = commandModelName(suffix[2]);
  return model ? { model, request: suffix[1].trim() } : null;
}

export function assistantSelectedImage(data = {}) {
  const images = Array.isArray(data.assistantImages) ? data.assistantImages : [];
  return images.find(item => item.id === data.assistantSelectedImageId) || images.at(-1) || null;
}

/** A first edit may use one original attachment without inventing a generated version. */
export function assistantRevisionSource(node, imageInputs = [], modelImageInputs = []) {
  const selected = assistantSelectedImage(node.data);
  if (selected?.url) return selected;
  const originals = [...(node.data.assistantUseReferences === false ? [] : imageInputs), ...modelImageInputs];
  const unique = [...new Map(originals.filter(item => item?.url && (!item.type || item.type === "image"))
    .map(item => [item.url, item])).values()];
  if (unique.length !== 1) return null;
  const source = unique[0];
  return { ...source, id: `attached:${source.url}`, revisionReference: true,
    label: String(source.label || "Attached image").slice(0, assistantLimits.label) };
}

/** Project connected results into the picker without saving or sending the entire gallery. */
export function assistantLinkedImages(node, targets = []) {
  const saved = Array.isArray(node.data.assistantImages) ? node.data.assistantImages.filter(item => item?.url) : [];
  const images = [...saved], byUrl = new Map(saved.map(item => [item.url, item]));
  const target = assistantTarget(node, targets);
  let modelImage = null;
  for (const model of targets) {
    const results = existingResultItemsForNode(model, "image").filter(item => item.type === "image");
    const selected = results.find(item => item.url === model.data.resultUrl) || results[model.data.selectedResultIndex || 0] || results[0];
    for (const result of results) {
      let image = byUrl.get(result.url);
      if (!image) {
        image = { ...result, id: `connected:${model.id}:${result.url}`, targetId: model.id,
          label: `${model.data.title || "Image Model"}: ${result.label}`.slice(0, 240), model: result.model || model.data.model,
          prompt: String(result.prompt || result.submittedPrompt || "").slice(0, 16000) };
        images.push(image); byUrl.set(image.url, image);
      }
      if (model.id === target?.id && result.url === selected?.url) modelImage = image;
    }
  }
  const observed = node.data.assistantLinkedSelection;
  const selection = { targetId: target?.id || "", url: modelImage?.url || "" };
  const savedSelection = assistantSelectedImage(node.data);
  const changed = observed && (observed.targetId !== selection.targetId || observed.url !== selection.url);
  return { images, selection, selected: modelImage && (!savedSelection || changed) ? modelImage : savedSelection };
}

/** Adopt only the chosen source, at an explicit user interaction; connections alone do not mutate saved work. */
export function assistantLinkedImagePatch(node, targets, chosen) {
  const state = assistantLinkedImages(node, targets), selected = chosen || state.selected;
  const patch = {};
  if (selected) {
    const saved = node.data.assistantImages || [];
    if (!saved.some(item => item.id === selected.id && item.url === selected.url)) patch.assistantImages = [...saved, selected];
    if (node.data.assistantSelectedImageId !== selected.id) patch.assistantSelectedImageId = selected.id;
  }
  if (JSON.stringify(node.data.assistantLinkedSelection) !== JSON.stringify(state.selection)) patch.assistantLinkedSelection = state.selection;
  return patch;
}

export function assistantTextInputs(connections = []) {
  return connections.map(({ source }) => ({
    label: source.data?.title || "Text",
    text: source.type === "plainText" ? source.data?.text || "" : source.data?.resultText || ""
  }));
}

export function assistantReferenceItems(node, images = []) {
  const references = node.data.assistantUseReferences === false ? [] : images;
  const selected = assistantSelectedImage(node.data);
  const review = node.data.assistantReviewResult !== false && selected;
  return [...references.map(item => ({ ...item, label: `Original reference: ${item.label || "Image"}`.slice(0, assistantLimits.label) })),
    ...(review ? [{ url: selected.url, type: "image", label: `Generated result for review: ${selected.label || "Image"}`.slice(0, assistantLimits.label) }] : [])];
}

// Keep a new subject independent on subsequent edits, but honor newly connected or replaced assets.
export function assistantRenderInputs(chatInputs, modelInputs, fresh, source, outputUrl, selectedSheets = []) {
  const ignored = new Set(!fresh && Array.isArray(source?.omittedSubjectUrls) ? source.omittedSubjectUrls : []);
  for (const url of selectedSheets) ignored.delete(url);
  const keep = ({ source, edge }) => {
    const url = outputUrl(source, edge);
    if (fresh && url) ignored.add(url);
    return !fresh && !ignored.has(url);
  };
  if (!fresh && !ignored.size) return { chatInputs, modelInputs };
  return {
    chatInputs: { ...chatInputs, imageIn: (chatInputs.imageIn || []).filter(keep) },
    modelInputs: { ...modelInputs, imagePromptIn: (modelInputs.imagePromptIn || []).filter(keep),
      characterIn: (modelInputs.characterIn || []).filter(keep) },
    omittedSubjectUrls: [...ignored]
  };
}

export function assistantImageCompletionPatch(data, images, metadata) {
  const added = images.map((item, index) => ({ ...item, ...metadata,
    id: `${metadata.runId}-${index}`, label: metadata.imageSetLabel || `Version ${(data.assistantImages || []).length + index + 1}` }));
  return {
    assistantImages: [...(data.assistantImages || []), ...added],
    assistantSelectedImageId: added[0]?.id || data.assistantSelectedImageId,
    assistantConversation: [...(data.assistantConversation || []), ...added.map(item => ({
      id: `image-${item.id}`, role: metadata.editSource ? "user" : "assistant",
      content: metadata.editSource ? `${metadata.editSource === "quick-edit" ? "Image Edit" : "Advanced Edit"} saved ${item.label}.${metadata.editDescription ? ` Edit note: ${metadata.editDescription}` : ""}` : `Generated ${item.label}.`,
      imageId: item.id, imageUrl: item.url, imageLabel: item.label,
      generationPrompt: String(item.prompt || "").slice(0, 16000)
    }))],
    assistantBusy: false, status: "complete", error: ""
  };
}

export function assistantCanAutoRevise(submitted, live, processed,
  source = assistantSelectedImage(submitted.data), selected = assistantSelectedImage(live.data)) {
  return processed.imageAction === "revise" && Boolean(processed.prompt?.trim()) && Boolean(source?.url)
    && source.id === selected?.id && source.url === selected?.url
    && [submitted, live].every(node => node.data.assistantAutoRevise !== false && node.data.assistantProposePrompt !== false)
    && ["assistantTargetId", "resultText", "assistantProposal"].every(key => (submitted.data[key] || "") === (live.data[key] || ""));
}

export function assistantCanGenerate(submitted, live, processed) {
  return processed.imageAction === "generate" && Boolean(processed.prompt?.trim())
    && [submitted, live].every(node => node.data.assistantGenerateImages !== false && node.data.assistantProposePrompt !== false)
    && ["assistantTargetId", "resultText", "assistantProposal", "assistantUseReferences"].every(key => submitted.data[key] === live.data[key]);
}

export function assistantCanCreateSet(submitted, live, processed) {
  const source = assistantSelectedImage(submitted.data), selected = assistantSelectedImage(live.data);
  return processed.imageAction === "create_set" && processed.imageJobs?.length >= 2 && processed.imageJobs.length <= 6
    && source?.id === selected?.id && source?.url === selected?.url
    && [submitted, live].every(node => node.data.assistantImageSets !== false && node.data.assistantProposePrompt !== false)
    && ["assistantTargetId", "resultText", "assistantProposal", "assistantUseReferences", "assistantReviewResult"].every(key => submitted.data[key] === live.data[key]);
}

// Only the target's output/status changes during our own run are excluded; upstream edits invalidate the next submission.
export function assistantGenerationSignature(assistant, target, nodes, edges) {
  edges = enabledEdges(nodes, edges);
  const visited = new Set([assistant.id]), upstream = [];
  const visit = id => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = nodes.find(item => item.id === id);
    const ignored = new Set(["status", "error", "resultUrl", "resultItems", "resultText", "selectedResultIndex", "assistantRequestId"]);
    upstream.push([id, node?.type, id === target.id ? Object.fromEntries(Object.entries(node?.data || {}).filter(([key]) => !ignored.has(key))) : node?.data]);
    edges.filter(edge => edge.to?.nodeId === id).forEach(edge => visit(edge.from.nodeId));
  };
  visit(target.id);
  edges.filter(edge => edge.to?.nodeId === assistant.id).forEach(edge => visit(edge.from.nodeId));
  return JSON.stringify({ upstream, edges: edges.filter(edge => visited.has(edge.to?.nodeId)),
    settings: [assistant.data.assistantTargetId, assistant.data.assistantUseReferences, assistant.data.assistantReviewResult,
      assistant.data.assistantImageSets, assistant.data.assistantGenerateImages, assistant.data.assistantProposePrompt, assistant.data.resultText] });
}

export function assistantRevisionPrompt(prompt, look = {}, controls = {}, mode = "revision") {
  const characterLabels = (controls.references || []).filter(item => item.role === "character").map(item => item.label);
  const boardLabels = (controls.references || []).filter(item => item.role === "moodboard").map(item => item.label);
  return [
    prompt,
    mode === "set" ? "Create ONE standalone image for this individual image-set prompt. Shared source references guide identity, wardrobe, scene and visual continuity; they are not a required composition. Follow this job's requested subject and framing, including solo close-ups or different storyboard camera coverage. Never copy a multi-person scene into a requested solo portrait. Do not create a collage, contact sheet, frame border or visible shot label. No previous job output is supplied or implied."
      : mode === "reference" ? "Edit the original attached image supplied as the first reference. Preserve its composition, identity and unaffected details. Apply the requested changes without substituting a new scene."
        : "Edit the selected generated image supplied as the first reference. Preserve its composition, identity and unaffected details. Apply the requested changes; original references guide identity, not a replacement composition.",
    look.style || look.grade ? "CURRENT CONNECTED LOOK OVERRIDE: The following live Image Model settings take priority over conflicting style or color instructions above, old conversation prompts, and the previous image's look. Do not preserve an old visual treatment that conflicts with these settings. Keep subject identity, wardrobe design, geometry and framing unless the requested edit changes them." : "",
    look.style ? `Current rendering style:\n${look.style}` : "",
    look.grade ? `Current color grade:\n${look.grade}` : "",
    look.style && look.grade ? "Apply the grade to the current rendering style above. Grade references and photographic terminology describe color and tone only, not a competing art medium." : "",
    look.style && !look.grade ? "Change the rendering treatment as specified without imposing an unrelated new color grade." : "",
    look.grade && !look.style ? "Apply this color grade while preserving the image's rendering medium and art style unless the requested edit changes them." : "",
    look.grade ? "Grading instructions and color values are not image content. Do not add swatches, palette strips, color labels, borders or the grading reference's subjects." : "",
    characterLabels.length ? `CURRENT CHARACTER OVERRIDE: Use the currently supplied identity/wardrobe sheets labeled ${characterLabels.map(label => JSON.stringify(label)).join(", ")} for their respective characters. These current sheets override conflicting identity, anatomy or wardrobe in the previous image and older prompts, including any preservation instruction above. Preserve character-to-label bindings and unaffected scene blocking. Multiple sheet views represent one character, not extra cast. Do not copy the sheet's pose, background or layout.` : "",
    boardLabels.length ? `CURRENT MOOD BOARD OVERRIDE: The current references labeled ${boardLabels.map(label => JSON.stringify(label)).join(", ")} guide abstract visual qualities, texture, lighting and mood instead of an incompatible old look. Explicit current Style and Grade settings remain authoritative. Do not import board subjects, props, lettering or collage layout, or replace the requested scene and camera framing.` : "",
    controls.camera ? `CURRENT CAMERA OVERRIDE: Apply the following live Camera settings even when this requires reframing the selected image or changing its perspective. They override conflicting old camera language and generic composition-preservation instructions above. Keep the scene's subjects, spatial relationships and unaffected details.\n${controls.camera}` : "",
    mode === "set" ? "For this image set, the individual job's explicitly requested subject selection and framing take priority over shared Camera defaults and preservation of the source composition. Keep current Style/Grade and the named subjects' identity/wardrobe. Other character references do not require those characters to appear in a requested solo shot." : ""
  ].filter(Boolean).join("\n\n");
}

export function assistantEditedImagePatch(data, source, result, metadata) {
  const original = data.assistantImages?.find(item => item.id === source.editContext?.imageId);
  if (!original || original.url !== source.url) throw new Error("The Assistant image has changed or was removed. Reopen its current version before applying this edit.");
  if (!/^\/(uploads|outputs|workflow-assets)\//.test(result?.url || "")) throw new Error("The edited image must be saved before adding it to the conversation.");
  return assistantImageCompletionPatch(data, [result], { ...metadata, editSource: result.editSource === "quick-edit" ? "quick-edit" : "advanced-edit", parentImageId: original.id,
    omittedSubjectUrls: original.omittedSubjectUrls,
    targetId: original.targetId || "", model: result.model || original.model,
    prompt: String(result.editDescription || original.prompt || "").slice(0, 16000),
    editDescription: String(result.editDescription || "").slice(0, 8000) });
}
