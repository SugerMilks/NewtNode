import { nodeApi } from "../api/newtApi.js";
import { workflowContextPayload } from "../workflowContext.js";
import { assistantLimits, normalizeAssistantRequest, normalizeAssistantControls, parseAssistantResponse } from "../assistantConversation.js";
import { assistantTextInputs, assistantReferenceItems, assistantSelectedImage, assistantRevisionSource } from "../assistantGraph.js";

export async function runAssistantConversation({ node, quickAction, incoming = {}, imageInputs = [], videoInputs = [], modelImageInputs = [], generationContext, workspace, workflowContext, canRevise = false, canCreateSet = false, canGenerate = false }) {
  const references = node.data.assistantUseReferences !== false;
  if (references && (incoming.imageIn || []).length !== imageInputs.length) throw new Error("An Assistant image reference is not ready.");
  if (references && (incoming.videoIn || []).length !== videoInputs.length) throw new Error("An Assistant video reference is not ready.");
  const textInputs = references ? assistantTextInputs(incoming.textIn) : [];
  if (textInputs.some(item => !item.text.trim())) throw new Error("A connected Text context is empty or its Assistant prompt has not been applied.");
  const selected = assistantSelectedImage(node.data);
  const revisionSource = assistantRevisionSource(node, imageInputs, modelImageInputs);
  if (selected && node.data.assistantReviewResult !== false) {
    const metadata = { label: selected.label, generationPrompt: selected.prompt, model: selected.model };
    // Historical prompt metadata is optional; full saved text and the selected pixels remain intact.
    if (JSON.stringify(metadata).length > assistantLimits.textInput) {
      delete metadata.generationPrompt;
      metadata.generationPromptOmitted = "Historical prompt exceeds the metadata context budget; inspect the supplied pixels.";
    }
    textInputs.push({ label: "Selected generated result", text: JSON.stringify(metadata) });
  }
  const controls = generationContext?.controls === undefined ? undefined : normalizeAssistantControls(generationContext.controls);
  const requestImages = [...assistantReferenceItems(node, imageInputs),
    ...(controls?.references || []).map(({ url, label }) => ({ type: "image", url, label })),
    ...modelImageInputs.map(item => ({ type: "image", url: item.url, label: `Image Model reference: ${item.label || "Image"}` }))];
  if (canRevise && revisionSource?.revisionReference) {
    const source = requestImages.find(item => item.url === revisionSource.url);
    if (source) source.label = `Attached image to revise: ${revisionSource.label}`.slice(0, assistantLimits.label);
  }
  if (requestImages.length > assistantLimits.images) throw new Error(`Assistant supports up to ${assistantLimits.images} images total, including the selected result, Assistant attachments, Image Model references, Mood Boards and Character sheets. Reduce references before sending. No request was submitted.`);
  const request = normalizeAssistantRequest({
    quickAction,
    message: node.data.assistantMessage, originalBrief: node.data.text, currentPrompt: node.data.resultText,
    conversation: node.data.assistantConversation || [], brief: node.data.assistantBrief || "",
    textInputs, imageInputs: requestImages, videoInputs: references ? videoInputs : [],
    abilities: { references: true, review: node.data.assistantReviewResult !== false, propose: node.data.assistantProposePrompt !== false,
      autoRevise: canRevise && Boolean(revisionSource?.url) && node.data.assistantAutoRevise !== false,
      imageSets: canCreateSet && node.data.assistantImageSets !== false,
      generate: canGenerate && node.data.assistantGenerateImages !== false },
    generationContext, workspace
  });
  const { response, data } = await nodeApi.assistantChat({ ...request, ...workflowContextPayload(workflowContext), nodeId: node.id, nodeTitle: node.data.title });
  if (!response.ok) throw new Error(data.error || "Assistant conversation failed.");
  if (!String(data.reply || "").trim()) throw new Error("Assistant returned an empty response. Your current prompt is preserved.");
  const structured = Object.fromEntries(["reply", "prompt", "brief", "imageAction", "imageJobs", "freshImage", "settingChanges"]
    .filter(key => Object.hasOwn(data, key)).map(key => [key, data[key]]));
  return { ...data, ...parseAssistantResponse(structured, request.abilities, request) };
}
