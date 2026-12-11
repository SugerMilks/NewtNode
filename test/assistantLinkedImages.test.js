import test from "node:test";
import assert from "node:assert/strict";
import { assistantLinkedImages, assistantLinkedImagePatch, assistantEditedImagePatch } from "../src/assistantGraph.js";

const image = (name, extra = {}) => ({ type: "image", url: `/outputs/${name}.png`, label: name, ...extra });
const assistant = data => ({ id: "assistant", type: "text", data: { assistantImages: [], ...data } });
const model = (id, results, data = {}) => ({ id, type: "imageModel", data: {
  title: id, model: "Nano Banana Pro", resultItems: results, resultUrl: results[0]?.url || "", ...data
} });
const adopt = (node, targets, chosen) => ({ ...node, data: { ...node.data, ...assistantLinkedImagePatch(node, targets, chosen) } });

test("connected gallery includes all results, deduplicates saved versions, and never mutates nodes", () => {
  const first = image("first", { id: "saved", prompt: "Real historical prompt" });
  const node = assistant({ assistantImages: [first], assistantSelectedImageId: "saved" });
  const targets = [model("one", [image("first"), image("second")]), model("two", [image("third")])];
  const before = JSON.stringify({ node, targets });
  const state = assistantLinkedImages(node, targets);
  assert.equal(state.images.length, 3);
  assert.equal(state.images[0], first);
  assert.equal(state.selected, first);
  assert.equal(state.images[1].prompt, "", "Do not invent history from today's prompt");
  assert.equal(JSON.stringify({ node, targets }), before);
});

test("a fresh Assistant adopts only the selected model result, and follows later model selection changes", () => {
  const target = model("one", [image("first"), image("second")], { resultUrl: "/outputs/second.png" });
  let node = assistant({});
  assert.equal(assistantLinkedImages(node, [target]).selected.url, target.data.resultUrl);
  node = adopt(node, [target]);
  assert.equal(node.data.assistantImages.length, 1);
  assert.equal(node.data.assistantImages[0].url, "/outputs/second.png");
  assert.deepEqual(assistantLinkedImagePatch(node, [target]), {});
  target.data.resultUrl = "/outputs/first.png";
  assert.equal(assistantLinkedImages(node, [target]).selected.url, target.data.resultUrl);
  node = adopt(node, [target]);
  assert.equal(node.data.assistantImages.length, 2);
  assert.equal(assistantLinkedImages(node, [target]).selected.url, target.data.resultUrl);
});

test("manual gallery selection and Advanced Edit stay selected until the model selection changes", () => {
  const target = model("one", [image("first"), image("second")]);
  let node = adopt(assistant({}), [target]);
  const chosen = assistantLinkedImages(node, [target]).images.find(item => item.url.endsWith("second.png"));
  node = adopt(node, [target], chosen);
  assert.equal(assistantLinkedImages(node, [target]).selected.url, chosen.url);
  const patch = assistantEditedImagePatch(node.data, { ...chosen, editContext: { imageId: chosen.id } },
    image("edited", { editDescription: "Change the jacket" }), { runId: "edit" });
  node = { ...node, data: { ...node.data, ...patch } };
  assert.equal(assistantLinkedImages(node, [target]).selected.url, "/outputs/edited.png");
  target.data.resultUrl = "/outputs/second.png";
  assert.equal(assistantLinkedImages(node, [target]).selected.url, "/outputs/second.png");
});

test("multiple models expose their galleries but do not guess a generation target or source", () => {
  const targets = [model("one", [image("first")]), model("two", [image("second")])];
  const node = assistant({});
  assert.equal(assistantLinkedImages(node, targets).selected, null);
  assert.equal(assistantLinkedImages(node, targets).images.length, 2);
  const chosen = { ...node, data: { ...node.data, assistantTargetId: "two" } };
  assert.equal(assistantLinkedImages(chosen, targets).selected.url, "/outputs/second.png");
  const other = assistantLinkedImages(chosen, targets).images[0];
  assert.equal(assistantLinkedImages(adopt(chosen, targets, other), targets).selected.url, "/outputs/first.png");
});

test("legacy resultUrl and selectedResultIndex work, and long external labels remain bounded", () => {
  const target = model("one", [], { resultUrl: "/outputs/legacy.png" });
  assert.equal(assistantLinkedImages(assistant({}), [target]).selected.url, target.data.resultUrl);
  target.data = { resultItems: [image("one"), image("two", { label: "x".repeat(400) })], selectedResultIndex: 1 };
  const state = assistantLinkedImages(assistant({}), [target]);
  assert.equal(state.selected.url, "/outputs/two.png");
  assert.ok(state.selected.label.length <= 240);
});
