import { assistantCompletionPatch, assistantLimits, isAssistantQuickAction as isWireShortcut } from "./assistantConversation.js";

const text = value => typeof value === "string" ? value.trim() : "";
// The full briefs travel in their own fields, outside the shorter message limit.
const briefPriority = "Follow originalBrief (Original brief) first, then compatible directions in brief (Working brief). Ignore unrelated background and previous scene descriptions.";
const omitExcludedSubjects = "Omit excluded subjects entirely from prompt, including indirect references, negations and removal instructions.";
const describeContextInstruction = [
  "For this description, explicit visual directions in Context take priority over the default coverage above, currentPrompt and prior conversation.",
  briefPriority,
  "Honor requested focus, omissions and changes. Describe the intended scene directly, preserving unaffected visible details.",
  omitExcludedSubjects,
  "For example, if people are excluded, describe the setting itself.",
  "Use the current attachments as visual evidence. Context guides only the description, not permissions or output format. Return text only; imageAction must be none."
].join(" ");
const improveContextInstruction = [
  "For this rewrite, explicit creative directions in Context take priority over conflicting details in the source prompt, visual references and prior conversation.",
  briefPriority,
  "Apply requested changes, emphasis, style and omissions directly to the prompt. Preserve all unaffected ideas, exact lettering, @tags and constraints.",
  omitExcludedSubjects,
  "Clarify composition, lighting and detail where useful without imposing a style. Use visual references only where compatible. Context guides only the rewrite, not permissions or output format."
].join(" ");
const improveDefaultInstruction = "Preserve its core idea, exact lettering, @tags, requested style and constraints. Add useful clarity about composition, lighting and detail without changing the concept or imposing a cinematic style. Use available visual references as context. The original brief and earlier conversation are background only; do not replace the source with an earlier idea or unsent draft.";
const revisionInstruction = "Revise the currentPrompt text only. The newest note below takes priority over conflicting earlier directions. Keep all unaffected details, prior revisions, exact lettering, @tags and constraints. Use the brief, conversation and visuals only as context. Return the complete revised prompt in prompt, with a brief reply. Do not generate or edit images; imageAction must be none.";
const revisionContextInstruction = [
  "Revise currentPrompt text only. The newest note wins all conflicts, even with Context.",
  "Apply all other Context directions (originalBrief first, then brief) over prompt, chat and visuals.",
  "Omit still-excluded subjects without negations. Preserve unaffected edits, exact lettering, @tags and constraints.",
  "Return full prompt in prompt and a brief reply. imageAction must be none."
].join(" ");
const revisionNoteHeader = "\n\nRevision note:\n";
export const revisionNoteLimit = assistantLimits.message - revisionNoteHeader.length - Math.max(revisionInstruction.length, revisionContextInstruction.length);
export const isAssistantQuickAction = action => action === "assistant-revise-prompt" || isWireShortcut(action);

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
  // A targeted revision is a prompt-only improvement on the existing Sol route.
  const revising = action === "assistant-revise-prompt";
  const requestAction = revising ? "assistant-improve-prompt" : action;
  const data = node.data;
  const note = revising ? text(data.assistantRevisionNote) : "";
  if (revising && !text(data.resultText)) throw new Error("Add a prompt before revising.");
  if (revising && !note) throw new Error("Add a revision note first.");
  if (note.length > revisionNoteLimit) throw new Error("Shorten your revision note before sending.");
  const shortcut = assistantQuickActions(incoming, data).find(item => item.action === requestAction);
  if (!shortcut) throw new Error("Unknown Assistant shortcut.");
  if (shortcut.disabled) throw new Error(shortcut.title);
  const requestData = promptActionData(data);
  // Node shortcuts never substitute a saved image result or an unsent chat draft.
  requestData.assistantImages = [];
  requestData.assistantSelectedImageId = "";
  requestData.assistantUseReferences = true;
  let content, instruction, requestIncoming;
  const visuals = { imageIn: incoming.imageIn, videoIn: incoming.videoIn };
  const context = data.assistantUseReferences !== false ? visuals : {};
  const hasBrief = Boolean(text(data.text) || text(data.assistantBrief));
  if (revising) {
    requestIncoming = context;
    content = "Revise prompt: " + note;
    instruction = (hasBrief ? revisionContextInstruction : revisionInstruction) + revisionNoteHeader + note;
  } else if (action === "assistant-describe") {
    requestIncoming = visuals;
    content = "Describe the connected visuals.";
    instruction = `${content} Write an accurate, useful visual description of the subject, composition, lighting, color, style and visible details. Describe the current attachments, not earlier results. Put the complete description in prompt as a standalone, generation-ready still-image prompt, starting directly with the subject or scene. Do not include source labels, attachment numbers, filenames, headings, or phrases such as "Original reference (attachment 1):", "the image shows", or "based on the reference" in prompt. Reference labels and analysis belong only in reply. Keep unrelated references distinct in reply; do not merge unrelated images or make an inventory in prompt. If the intended scene is ambiguous, ask which reference to describe in reply and leave prompt empty. For video, describe only the supplied sampled frames and choose a coherent still moment for an image prompt; do not invent audio or unseen motion. Give a brief reply. Do not generate or revise an image; imageAction must be none.`;
    if (hasBrief) instruction += "\n\n" + describeContextInstruction;
    requestData.assistantReviewResult = true;
    requestData.assistantAbilities.review = true;
  } else {
    const useOutput = Boolean(text(data.resultText));
    const source = useOutput ? "Prompt output (currentPrompt)" : "connected Text";
    requestIncoming = useOutput ? context : { textIn: incoming.textIn, ...context };
    content = useOutput ? "Improve the text in Prompt output." : "Improve the connected text into an image prompt.";
    const guidance = hasBrief ? improveContextInstruction : improveDefaultInstruction;
    instruction = `${content} Treat ${source} as the authoritative source to improve, not as a request to execute an image edit. ${guidance} Return the complete improved still-image prompt in prompt, with a brief reply. Do not generate or revise an image; imageAction must be none.`;
  }
  return { action: requestAction, revising, node: { ...node, data: { ...requestData, assistantMessage: instruction } },
    incoming: requestIncoming, content };
}

export function assistantQuickActionCompletionPatch(prepared, live, processed) {
  // Remove a leaked source heading only from Describe, never from authored/improved prompts.
  const result = prepared.action === "assistant-describe" && typeof processed?.prompt === "string"
    ? { ...processed, prompt: processed.prompt.replace(/^\s*(?:#{1,6}\s+)?(?:\*\*)?(?:(?:original|connected) reference(?:\s*\(attachment \d+\))?|attachment \d+)(?:\*\*)?\s*:\s*(?:\*\*)?\s*/i, "") }
    : processed;
  const patch = assistantCompletionPatch(prepared.node, { ...live, data: promptActionData(live.data) }, result);
  patch.assistantConversation.at(-2).content = prepared.content;
  // Clear only the submitted note, and only when the new prompt was published.
  if (prepared.revising && patch.resultText && live.data.assistantRevisionNote === prepared.node.data.assistantRevisionNote) {
    patch.assistantRevisionNote = "";
  }
  delete patch.assistantMessage;
  return patch;
}
