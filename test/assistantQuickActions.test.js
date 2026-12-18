import test from "node:test";
import assert from "node:assert/strict";
import { assistantQuickActions, prepareAssistantQuickAction, assistantQuickActionCompletionPatch, revisionNoteLimit } from "../src/assistantQuickActions.js";
import { normalizeAssistantRequest } from "../src/assistantConversation.js";
import { assistantTextInputs } from "../src/assistantGraph.js";

const image = { id: "edited", url: "/outputs/edited.png", label: "Version 2" };
const node = (data = {}) => ({ id: "assistant", type: "text", data: {
  assistantMessage: "A tree by a lake", resultText: "Previous prompt", text: "Original idea",
  assistantConversation: [{ role: "user", content: "Keep the lettering exact." }],
  assistantProposePrompt: false, assistantAutoPublish: false, assistantAutoRevise: true, ...data
} });
const result = { reply: "Here is the complete prompt.", prompt: "Improved prompt", brief: "Keep lettering", imageAction: "revise" };
const connectedText = (value = "A connected idea") => ({ textIn: [{ source: { type: "plainText", data: { text: value } } }] });

test("node shortcuts require matching content, allowing Prompt output for Improve Prompt", () => {
  assert.deepEqual(assistantQuickActions().map(item => [item.label, item.disabled]), [["Describe", true], ["Improve Prompt", true]]);
  assert.deepEqual(assistantQuickActions({ textIn: [{}] }).map(item => item.disabled), [true, true]);
  for (const incoming of [{ imageIn: [{}] }, { videoIn: [{}] }]) {
    assert.deepEqual(assistantQuickActions(incoming).map(item => item.disabled), [false, true]);
  }
  assert.deepEqual(assistantQuickActions(connectedText()).map(item => item.disabled), [true, false]);
  assert.equal(assistantQuickActions(connectedText(" "))[1].disabled, true);
  const incomplete = { textIn: [...connectedText().textIn, ...connectedText("").textIn] };
  assert.equal(assistantQuickActions(incomplete)[1].disabled, true);
  assert.equal(assistantQuickActions({ textIn: [{ source: { type: "text", data: { resultText: "Published upstream prompt" } } }] })[1].disabled, false);
  assert.equal(assistantQuickActions({ textIn: [{ source: { type: "text", data: { assistantProposal: "Unapproved" } } }] })[1].disabled, true);
  assert.deepEqual(assistantQuickActions({}, { resultText: "A tree by a lake" }).map(item => item.disabled), [true, false]);
  assert.equal(assistantQuickActions({}, { resultText: " \n " })[1].disabled, true);
  assert.equal(assistantQuickActions({}, { text: "Original brief", assistantMessage: "Unsent draft", assistantProposal: "Pending" })[1].disabled, true);
  assert.equal(assistantQuickActions(incomplete, { resultText: "Manual prompt" })[1].disabled, false);
});

test("Describe uses connected visuals instead of a saved selected result and preserves the unsent draft", () => {
  const original = node({ assistantImages: [image], assistantReviewResult: false });
  const before = structuredClone(original);
  const prepared = prepareAssistantQuickAction(original, "assistant-describe", { imageIn: [{}], ...connectedText("") });
  assert.equal(prepared.node.data.assistantReviewResult, true);
  assert.equal(prepared.node.data.assistantUseReferences, true);
  assert.deepEqual(prepared.node.data.assistantImages, []);
  assert.equal(prepared.incoming.textIn, undefined, "Empty text does not block a visual description");
  assert.equal(prepared.node.data.assistantAutoRevise, false);
  assert.match(prepared.node.data.assistantMessage, /current attachments, not earlier results/);
  const patch = assistantQuickActionCompletionPatch(prepared, original, result);
  assert.equal(patch.resultText, result.prompt);
  assert.equal(patch.assistantMessage, undefined);
  assert.equal(patch.assistantConversation.at(-2).content, "Describe the connected visuals.");
  assert.equal(patch.assistantConversation.at(-2).imageUrl, undefined);
  for (const setting of ["assistantProposePrompt", "assistantAutoPublish", "assistantAutoRevise", "assistantUseReferences", "assistantReviewResult", "text"]) assert.equal(patch[setting], undefined);
  assert.deepEqual(original, before);
});

test("Describe adds direction only for nonblank Context, not the draft, Prompt, history or wired Text", () => {
  const describe = data => prepareAssistantQuickAction(node(data), "assistant-describe", {
    videoIn: [{}], ...connectedText("Omit the skyline")
  }).node.data.assistantMessage;
  const standard = describe({ text: undefined });
  assert.match(standard, /subject, composition, lighting, color, style and visible details/);
  assert.doesNotMatch(standard, /originalBrief|Working brief|Omit the skyline/);
  assert.equal(describe({ text: " \n ", assistantBrief: "\t" }), standard);
  for (const data of [{ text: "Focus on the lighting" }, { text: "", assistantBrief: "Only describe the architecture" }]) {
    const directed = describe(data);
    assert.ok(directed.startsWith(standard));
    assert.match(directed, /Context take priority/);
    assert.match(directed, /originalBrief .*first.*brief \(Working brief\)/);
  }
});

test("Describe explicitly enables connected visual context and includes video limitations", () => {
  const prepared = prepareAssistantQuickAction(node({ assistantUseReferences: false }), "assistant-describe", { videoIn: [{}] });
  assert.equal(prepared.node.data.assistantUseReferences, true);
  assert.match(prepared.node.data.assistantMessage, /sampled frames.*do not invent audio/);
  assert.match(prepared.node.data.assistantMessage, /complete description in prompt/);
  assert.match(prepared.node.data.assistantMessage, /standalone, generation-ready still-image prompt/);
  assert.match(prepared.node.data.assistantMessage, /Reference labels and analysis belong only in reply/);
  assert.doesNotMatch(prepared.node.data.assistantMessage, /Keep distinct references labeled/);
  assert.throws(() => prepareAssistantQuickAction(node({ assistantImages: [image] }), "assistant-describe"), /Connect an image or video/);
  assert.throws(() => prepareAssistantQuickAction(node(), "unknown"), /Unknown/);
});

test("Describe removes leaked attachment headings from output and conversation prompt only", () => {
  const original = node();
  const prepared = prepareAssistantQuickAction(original, "assistant-describe", { imageIn: [{}] });
  const prompt = 'A profile portrait by tall windows, with a sign reading "Original reference (attachment 1):".';
  for (const heading of ["Original reference (attachment 1): ", "Connected reference (attachment 2):\n", "**Original reference (attachment 1):** ", "### Attachment 1: ", ""]) {
    const processed = { ...result, prompt: heading + prompt, reply: "Original reference (attachment 1): portrait." };
    const patch = assistantQuickActionCompletionPatch(prepared, original, processed);
    assert.equal(patch.resultText, prompt);
    assert.equal(patch.assistantConversation.at(-1).prompt, prompt);
    assert.equal(patch.assistantConversation.at(-1).content, processed.reply);
    assert.equal(processed.prompt, heading + prompt, "Do not mutate the provider response");
  }
  const improved = prepareAssistantQuickAction(original, "assistant-improve-prompt", connectedText());
  const authored = "Original reference (attachment 1): lettering requested by the user";
  assert.equal(assistantQuickActionCompletionPatch(improved, original, { ...result, prompt: authored }).resultText, authored);
});

test("Describe cleanup preserves newer output and does not publish an empty source heading", () => {
  const original = node();
  const prepared = prepareAssistantQuickAction(original, "assistant-describe", { imageIn: [{}] });
  const live = node({ resultText: "A newer manual edit" });
  const patch = assistantQuickActionCompletionPatch(prepared, live, { ...result, prompt: "Original reference (attachment 1): A portrait." });
  assert.equal(patch.resultText, undefined);
  assert.equal(patch.assistantConversation.at(-1).prompt, "A portrait.");
  assert.equal(assistantQuickActionCompletionPatch(prepared, original, { ...result, prompt: "Original reference (attachment 1):" }).resultText, undefined);
});

test("Improve Prompt explicitly uses attached text, publishes output and preserves drafts and switches", () => {
  for (const references of [false, true]) {
    const original = node({ resultText: "", assistantUseReferences: references, assistantImages: [image] });
    const incoming = { ...connectedText(), imageIn: [{}] };
    const prepared = prepareAssistantQuickAction(original, "assistant-improve-prompt", incoming);
    assert.equal(prepared.node.data.assistantUseReferences, true);
    assert.equal(prepared.incoming.textIn, incoming.textIn);
    assert.equal(prepared.incoming.imageIn, references ? incoming.imageIn : undefined);
    assert.deepEqual(prepared.node.data.assistantImages, []);
    assert.match(prepared.node.data.assistantMessage, /connected Text as the authoritative source/);
    assert.match(prepared.node.data.assistantMessage, /not as a request to execute an image edit/);
    const completed = assistantQuickActionCompletionPatch(prepared, original, result);
    assert.equal(completed.resultText, result.prompt);
    assert.equal(completed.assistantMessage, undefined);
    assert.equal(completed.assistantUseReferences, undefined);
    assert.equal(completed.assistantConversation.at(-2).content, prepared.content);
  }
  assert.throws(() => prepareAssistantQuickAction(node({ resultText: " \n " }), "assistant-improve-prompt"), /Write in Prompt or connect Text/);
});

test("Improve Prompt prioritizes Prompt output without changing connected text or drafts", () => {
  for (const incoming of [{}, connectedText("Competing connected idea"), connectedText("")]) {
    const original = node({ resultText: "A watercolor scene with @Newt and the exact lettering HELLO" });
    const before = structuredClone({ original, incoming });
    const prepared = prepareAssistantQuickAction(original, "assistant-improve-prompt", incoming);
    assert.match(prepared.node.data.assistantMessage, /Prompt output \(currentPrompt\) as the authoritative source/);
    assert.equal(prepared.node.data.resultText, original.data.resultText);
    assert.equal(prepared.incoming.textIn, undefined);
    assert.deepEqual(prepared.node.data.assistantImages, []);
    assert.equal(prepared.node.data.assistantAutoRevise, false);
    const patch = assistantQuickActionCompletionPatch(prepared, original, result);
    assert.equal(patch.resultText, result.prompt);
    assert.equal(patch.assistantConversation.at(-2).content, "Improve the text in Prompt output.");
    assert.equal(patch.assistantMessage, undefined);
    assert.equal(patch.text, undefined);
    assert.deepEqual({ original, incoming }, before);
  }
});

test("Improve Prompt follows either Context brief and keeps the default instructions when both are blank", () => {
  const improve = data => prepareAssistantQuickAction(node(data), "assistant-improve-prompt", connectedText()).node.data.assistantMessage;
  const standard = improve({ text: undefined });
  assert.match(standard, /original brief and earlier conversation are background only/);
  assert.equal(improve({ text: " \n ", assistantBrief: "\t" }), standard);
  for (const data of [{ text: "Exclude the crowd" }, { text: "", assistantBrief: "Use watercolor" }]) {
    const instruction = improve(data);
    assert.match(instruction, /Context take priority over conflicting details in the source prompt/);
    assert.match(instruction, /originalBrief .*first.*brief \(Working brief\)/);
    assert.match(instruction, /Omit excluded subjects entirely/);
    assert.doesNotMatch(instruction, /background only/);
  }
});

test("Revisions apply either Context brief below the newest note and leave blank Context unchanged", () => {
  const revise = data => prepareAssistantQuickAction(node({ ...data, assistantRevisionNote: "Keep the crowd." }), "assistant-revise-prompt").node.data.assistantMessage;
  const standard = revise({ text: undefined });
  assert.equal(revise({ text: " \n ", assistantBrief: "\t" }), standard);
  assert.match(standard, /Use the brief, conversation and visuals only as context/);
  for (const data of [{ text: "Exclude the crowd" }, { text: "", assistantBrief: "Use watercolor" }]) {
    const instruction = revise(data);
    assert.match(instruction, /newest note wins all conflicts, even with Context/);
    assert.match(instruction, /originalBrief first, then brief.*over prompt, chat and visuals/);
    assert.match(instruction, /Omit still-excluded subjects without negations/);
    assert.ok(instruction.endsWith("Revision note:\nKeep the crowd."));
  }
});

test("Revisions require a published prompt and a bounded note, independent of other drafts", () => {
  const prepare = data => prepareAssistantQuickAction(node(data), "assistant-revise-prompt", connectedText());
  assert.throws(() => prepare({ resultText: " ", assistantRevisionNote: "Fog", assistantProposal: "Pending" }), /Add a prompt/);
  assert.throws(() => prepare({ assistantRevisionNote: "  " }), /Add a revision note/);
  assert.throws(() => prepare({ assistantRevisionNote: "x".repeat(revisionNoteLimit + 1) }), /Shorten/);
  const note = "x".repeat(revisionNoteLimit);
  for (const text of ["", "Keep warm lighting."]) {
    const prepared = prepare({ text, assistantRevisionNote: note });
    const request = normalizeAssistantRequest({ quickAction: prepared.action, message: prepared.node.data.assistantMessage,
      abilities: { generate: true, autoRevise: true, imageSets: true } });
    assert.ok(request.message.endsWith("Revision note:\n" + note));
    assert.equal(request.abilities.generate || request.abilities.autoRevise || request.abilities.imageSets, false);
    assert.equal(prepared.incoming.textIn, undefined);
  }
});

test("Revisions update only the submitted prompt and clear only its matching note", () => {
  const original = node({ assistantRevisionNote: "  Keep @Ada. Add fog.  ", assistantUseReferences: false });
  const prepared = prepareAssistantQuickAction(original, "assistant-revise-prompt", { imageIn: [{}], ...connectedText() });
  assert.deepEqual(prepared.incoming, {});
  assert.equal(prepared.node.data.resultText, original.data.resultText);
  assert.match(prepared.node.data.assistantMessage, /Keep @Ada\. Add fog\.$/);
  const finish = (changes, reply = result) => assistantQuickActionCompletionPatch(prepared, node({ ...original.data, ...changes }), reply);
  const patch = finish({});
  assert.equal(patch.assistantConversation.at(-2).content, "Revise prompt: Keep @Ada. Add fog.");
  assert.equal(patch.resultText, result.prompt);
  assert.equal(patch.assistantRevisionNote, "");
  assert.equal(patch.assistantMessage, undefined);
  assert.equal(finish({ assistantRevisionNote: "Next note" }).assistantRevisionNote, undefined);
  for (const change of [{ text: "New original brief" }, { assistantBrief: "New working brief" }]) {
    const stale = finish(change);
    assert.equal(stale.assistantConversation.at(-1).prompt, result.prompt);
    for (const key of ["resultText", "assistantProposal", "assistantBrief", "assistantRevisionNote"]) assert.equal(stale[key], undefined, key);
  }
  for (const stale of [finish({ resultText: "Manual edit" }), finish({ assistantProposal: "Newer proposal" }),
    finish({}, { ...result, prompt: "" })]) {
    assert.equal(stale.resultText, undefined);
    assert.equal(stale.assistantRevisionNote, undefined);
  }
});

test("quick actions retain newer output, proposals, briefs and composer changes", () => {
  const original = node({ assistantBrief: "Original decisions", assistantProposal: "" });
  const prepared = prepareAssistantQuickAction(original, "assistant-improve-prompt", connectedText());
  const live = node({ resultText: "Newer output", assistantMessage: "Keep my new draft", assistantProposal: "Newer proposal", assistantBrief: "Newer decisions" });
  const before = structuredClone(live);
  const patch = assistantQuickActionCompletionPatch(prepared, live, result);
  for (const key of ["resultText", "assistantProposal", "assistantMessage", "assistantBrief"]) assert.equal(patch[key], undefined, key);
  assert.equal(patch.assistantConversation.at(-1).prompt, result.prompt);
  assert.deepEqual(live, before);
});

test("clarifications preserve the prompt and original draft without pretending to have improved it", () => {
  const original = node();
  const prepared = prepareAssistantQuickAction(original, "assistant-improve-prompt", connectedText());
  const patch = assistantQuickActionCompletionPatch(prepared, original, { ...result, prompt: "" });
  assert.equal(patch.resultText, undefined);
  assert.equal(patch.assistantMessage, undefined);
  assert.equal(patch.assistantConversation.at(-1).content, result.reply);
});

test("attached text keeps existing wire limits without truncation", () => {
  const original = node({ resultText: "" }), prepared = prepareAssistantQuickAction(original, "assistant-improve-prompt", connectedText("x".repeat(12000)));
  const patch = assistantQuickActionCompletionPatch(prepared, original, result);
  const request = normalizeAssistantRequest({ message: prepared.node.data.assistantMessage, textInputs: assistantTextInputs(prepared.incoming.textIn), conversation: patch.assistantConversation });
  assert.equal(request.textInputs[0].text.length, 12000);
  assert.equal(request.conversation.at(-2).content, prepared.content);
});
