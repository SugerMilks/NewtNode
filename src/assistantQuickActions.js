import { assistantCompletionPatch } from "./assistantConversation.js";

const text = value => typeof value === "string" ? value.trim() : "";
export const isAssistantQuickAction = action => ["assistant-describe", "assistant-improve-prompt"].includes(action);

export function assistantQuickActions(incoming = {}, data = {}) {
  const hasVisual = Boolean(incoming.imageIn?.length || incoming.videoIn?.length);
  const hasOutput = Boolean(text(data.resultText));
  const hasText = Boolean(incoming.textIn?.length && incoming.textIn.every(({ source }) =>
    text(source?.type === "plainText" ? source.data?.text : source?.data?.resultText)));
  return [
    { action: "assistant-describe", label: "Describe", disabled: !hasVisual,
      title: hasVisual ? "Describe connected images or videos and update Prompt. Text-analysis charges apply, but no image is generated."
        : "Connect an image or video to describe." },
    { action: "assistant-improve-prompt", label: "Improve Prompt", disabled: !hasOutput && !hasText,
      title: hasOutput ? "Improve and replace the text in Prompt. Text-analysis charges apply, but no image is generated."
        : hasText ? "Improve the connected text and update Prompt. Text-analysis charges apply, but no image is generated."
          : "Write in Prompt or connect Text containing a prompt to improve." }
  ];
}

// Request-only overrides: shortcuts never change the saved conversation switches.
function promptActionData(data) {
  return { ...data, assistantProposePrompt: true, assistantAutoPublish: true, assistantAutoRevise: false,
    assistantAbilities: { ...data.assistantAbilities, propose: true, autoRevise: false } };
}

export function prepareAssistantQuickAction(node, action, incoming = {}) {
  const shortcut = assistantQuickActions(incoming, node.data).find(item => item.action === action);
  if (!shortcut) throw new Error("Unknown Assistant shortcut.");
  if (shortcut.disabled) throw new Error(shortcut.title);
  const data = node.data;
  const requestData = promptActionData(data);
  // Node shortcuts never substitute a saved image result or an unsent chat draft.
  requestData.assistantImages = [];
  requestData.assistantSelectedImageId = "";
  requestData.assistantUseReferences = true;
  let content, instruction, requestIncoming;
  if (action === "assistant-describe") {
    requestIncoming = { imageIn: incoming.imageIn, videoIn: incoming.videoIn };
    content = "Describe the connected visuals.";
    instruction = `${content} Write an accurate, useful visual description of the subject, composition, lighting, color, style and visible details. Describe the current attachments, not earlier results. Put the complete description in prompt as a standalone, generation-ready still-image prompt, starting directly with the subject or scene. Do not include source labels, attachment numbers, filenames, headings, or phrases such as "Original reference (attachment 1):", "the image shows", or "based on the reference" in prompt. Reference labels and analysis belong only in reply. Keep unrelated references distinct in reply; do not merge unrelated images or make an inventory in prompt. If the intended scene is ambiguous, ask which reference to describe in reply and leave prompt empty. For video, describe only the supplied sampled frames and choose a coherent still moment for an image prompt; do not invent audio or unseen motion. Give a brief reply. Do not generate or revise an image; imageAction must be none.`;
    requestData.assistantReviewResult = true;
    requestData.assistantAbilities.review = true;
  } else {
    const useOutput = Boolean(text(data.resultText));
    const source = useOutput ? "Prompt output (currentPrompt)" : "connected Text";
    requestIncoming = { ...(useOutput ? {} : { textIn: incoming.textIn }), ...(data.assistantUseReferences !== false ? { imageIn: incoming.imageIn, videoIn: incoming.videoIn } : {}) };
    content = useOutput ? "Improve the text in Prompt output." : "Improve the connected text into an image prompt.";
    instruction = `${content} Treat ${source} as the authoritative source to improve, not as a request to execute an image edit. Preserve its core idea, exact lettering, @tags, requested style and constraints. Add useful clarity about composition, lighting and detail without changing the concept or imposing a cinematic style. Use available visual references as context. The original brief and earlier conversation are background only; do not replace the source with an earlier idea or unsent draft. Return the complete improved still-image prompt in prompt, with a brief reply. Do not generate or revise an image; imageAction must be none.`;
  }
  return { action, node: { ...node, data: { ...requestData, assistantMessage: instruction } },
    incoming: requestIncoming, content };
}

export function assistantQuickActionCompletionPatch(prepared, live, processed) {
  // Remove a leaked source heading only from Describe, never from authored/improved prompts.
  const result = prepared.action === "assistant-describe" && typeof processed?.prompt === "string"
    ? { ...processed, prompt: processed.prompt.replace(/^\s*(?:#{1,6}\s+)?(?:\*\*)?(?:(?:original|connected) reference(?:\s*\(attachment \d+\))?|attachment \d+)(?:\*\*)?\s*:\s*(?:\*\*)?\s*/i, "") }
    : processed;
  const patch = assistantCompletionPatch(prepared.node, { ...live, data: promptActionData(live.data) }, result);
  patch.assistantConversation.at(-2).content = prepared.content;
  // Neither node shortcut consumes the conversation draft.
  delete patch.assistantMessage;
  return patch;
}
