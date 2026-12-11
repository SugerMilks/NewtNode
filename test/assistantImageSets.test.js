import test from "node:test";
import assert from "node:assert/strict";
import { parseAssistantResponse, assistantInstructions, normalizeAssistantRequest } from "../src/assistantConversation.js";
import { assistantCanCreateSet, assistantRevisionPrompt, assistantImageCompletionPatch } from "../src/assistantGraph.js";
import { runAssistantImageSet } from "../src/nodeRunners/assistantImageSet.js";
import { clearStaleRunningState } from "../src/workflowState.js";

const jobs = [{ label: "Alex close-up", prompt: "A solo close-up of @Alex, the person on the left in the shared source. No other people." },
  { label: "Sam close-up", prompt: "A solo close-up of @Sam, the person on the right in the shared source. No other people." }];
const reply = { reply: "I will make two separate portraits.", prompt: "", brief: "Two solo portraits with consistent wardrobe.", imageAction: "create_set", imageJobs: jobs };

test("image sets require a separately enabled ability, not single-revision permission", () => {
  assert.equal(normalizeAssistantRequest({ message: "hi" }).abilities.imageSets, false);
  for (const enabled of [{}, { autoRevise: true }, { imageSets: false }, { imageSets: true, propose: false }]) {
    const parsed = parseAssistantResponse(reply, enabled);
    assert.equal(parsed.imageAction, "none"); assert.deepEqual(parsed.imageJobs, []);
  }
  assert.deepEqual(parseAssistantResponse(reply, { imageSets: true, autoRevise: false }), reply);
  assert.deepEqual(parseAssistantResponse({ reply: "Hi", prompt: "", brief: "" }), { reply: "Hi", prompt: "", brief: "" });
});

test("reject malformed, duplicate, over-limit and inconsistent plans before image generation", () => {
  for (const imageJobs of [null, {}, [], jobs.slice(0, 1), Array(7).fill(jobs[0]), [jobs[0], jobs[0]],
    [jobs[0], { ...jobs[1], label: " ALEX CLOSE-UP " }], [jobs[0], { ...jobs[1], prompt: jobs[0].prompt }],
    [jobs[0], { ...jobs[1], prompt: "" }], [jobs[0], { ...jobs[1], label: 42 }],
    [jobs[0], { ...jobs[1], prompt: "x".repeat(6001) }], [jobs[0], { ...jobs[1], label: "x".repeat(121) }],
    [jobs[0], { ...jobs[1], model: "unexpected" }]]) assert.throws(() => parseAssistantResponse({ ...reply, imageJobs }, { imageSets: true }), /Assistant returned/);
  for (const imageAction of ["none", "revise", undefined]) assert.throws(() => parseAssistantResponse({ ...reply, imageAction }, { imageSets: true }), /inconsistent image set/);
  assert.throws(() => parseAssistantResponse({ ...reply, prompt: "Competing combined prompt" }, { imageSets: true }), /inconsistent image set/);
  assert.equal(parseAssistantResponse({ ...reply, imageJobs: Array.from({ length: 6 }, (_, i) => ({ label: `Shot ${i}`, prompt: `Unique shot ${i}` })) }, { imageSets: true }).imageJobs.length, 6);
});

test("set instructions distinguish generating from planning, hold original references, and permit different coverage", () => {
  const instructions = assistantInstructions();
  for (const pattern of [/explicit request to GENERATE multiple distinct images/, /SAME supplied original references/, /requests only to write prompts or plan a storyboard/,
    /count, identities or intended source are unclear/, /current Camera is a default/, /never a collage/]) assert.match(instructions, pattern);
  const prompt = assistantRevisionPrompt(jobs[0].prompt, { style: "Claymation", grade: "Warm lighting" }, { camera: "Wide shot" }, "set");
  for (const value of [jobs[0].prompt, "ONE standalone image", "Claymation", "Warm lighting", "Wide shot", "take priority over shared Camera defaults"]) assert.ok(prompt.includes(value));
  assert.doesNotMatch(prompt, /Edit the selected generated image/);
});

test("set eligibility rejects changes to source, abilities, output and selected model", () => {
  const node = { data: { assistantImages: [{ id: "source", url: "/outputs/source.png" }], resultText: "old" } };
  assert.equal(assistantCanCreateSet(node, structuredClone(node), reply), true);
  for (const change of [{ assistantImageSets: false }, { assistantProposePrompt: false }, { assistantTargetId: "another" }, { resultText: "new" },
    { assistantUseReferences: false }, { assistantReviewResult: false }, { assistantImages: [{ id: "different", url: "/outputs/source.png" }] }]) {
    assert.equal(assistantCanCreateSet(node, { data: { ...node.data, ...change } }, reply), false);
  }
});

test("serial set jobs save each result before the next and keep individual names and prompts", async () => {
  const events = [], saved = [], progress = [];
  const result = await runAssistantImageSet({ jobs,
    beforeEach: (_, index) => events.push(`check:${index}`), progress: value => progress.push(value),
    generate: async (_, index) => { events.push(`generate:${index}`); return [{ url: `/outputs/${index}.png` }]; },
    save: (images, job, index) => { events.push(`save:${index}`); saved.push(assistantImageCompletionPatch({ assistantImages: saved.flatMap(item => item.assistantImages) }, images,
      { runId: `set-${index}`, imageSetLabel: job.label, prompt: job.prompt })); }
  });
  assert.deepEqual(events, ["check:0", "generate:0", "save:0", "check:1", "generate:1", "save:1"]);
  assert.equal(result.completed, 2); assert.equal(progress[1].completed, 1);
  assert.equal(saved[1].assistantImages.at(-1).label, jobs[1].label);
  assert.equal(saved[1].assistantConversation[0].generationPrompt, jobs[1].prompt);
});

for (const failure of ["provider", "stop", "malformed"]) test(`image-set ${failure} retains prior success and never retries`, async () => {
  const saved = []; let calls = 0;
  await assert.rejects(runAssistantImageSet({ jobs: [...jobs, { label: "Third", prompt: "Third shot" }], progress() {},
    beforeEach: (_, index) => { if (index === 1 && failure === "stop") throw new Error("Stopped"); },
    generate: async (_, index) => { calls++; if (index === 1) { if (failure === "malformed") return []; throw new Error("Uncertain provider request"); } return [{ url: "/outputs/first.png" }]; },
    save: images => saved.push(...images)
  }), /1 of 3 images saved.*no request was retried/);
  assert.equal(saved.length, 1); assert.equal(calls, failure === "stop" ? 1 : 2);
});

test("reopening a partial set clears runtime without discarding saved images or replaying jobs", () => {
  const node = { type: "text", data: { status: "running", assistantBusy: true, assistantRequestId: "old", assistantSetStop: true,
    assistantSetProgress: { completed: 1, total: 2, label: "Next" }, assistantImages: [{ url: "/outputs/first.png" }] } };
  const restored = clearStaleRunningState(node);
  assert.equal(restored.data.assistantSetProgress, null); assert.equal(restored.data.assistantSetStop, false);
  assert.equal(restored.data.assistantBusy, false); assert.deepEqual(restored.data.assistantImages, node.data.assistantImages);
});
