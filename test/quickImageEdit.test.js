import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { quickEditMarkerPoint, quickEditPrompt } from "../src/quickImageEdit.js";
import { prepareImageEdit } from "../server/image-edit.js";
import { assistantEditedImagePatch } from "../src/assistantGraph.js";

test("marker positions follow the actual image bounds, including zoom/pan, and reject letterboxing", () => {
  assert.deepEqual(quickEditMarkerPoint(350, 220, { left: 150, top: 120, width: 800, height: 400 }), { x: .25, y: .25 });
  assert.equal(quickEditMarkerPoint(20, 220, { left: 150, top: 120, width: 800, height: 400 }), null);
  assert.equal(quickEditMarkerPoint(0, 0, { left: 0, top: 0, width: 0, height: 0 }), null);
});

test("marker instructions preserve stable numbers and never become a paint mask", () => {
  assert.equal(quickEditPrompt(" Make it blue ", []), "Make it blue");
  const prompt = quickEditPrompt("Make the shirt at marker 3 blue", [{ id: 3, x: .25, y: .6 }]);
  assert.match(prompt, /Marker 3: 25% from the left, 60% from the top/);
  assert.match(prompt, /not masks/); assert.match(prompt, /Do not draw the dots/);
  assert.throws(() => quickEditPrompt("", []), /Describe/);
});

test("quick edits submit the clean original first and a separate marker guide second", async () => {
  const source = await sharp({ create: { width: 120, height: 80, channels: 4, background: "#335577" } }).png().toBuffer();
  const drawing = await sharp({ create: { width: 120, height: 80, channels: 4, background: "#00000000" } }).composite([
    { input: await sharp({ create: { width: 4, height: 4, channels: 4, background: "#e6cf35" } }).png().toBuffer(), left: 30, top: 40 }
  ]).png().toBuffer();
  const prepared = await prepareImageEdit({ source, drawing, mode: "edit", model: "Nano Banana 3", prompt: quickEditPrompt("Change the object at marker 1", [{ id: 1, x: .25, y: .5 }]) });
  assert.equal(prepared.images.length, 2); assert.equal(Boolean(prepared.mask), false);
  const pixels = async buffer => sharp(buffer).ensureAlpha().raw().toBuffer();
  assert.deepEqual(await pixels(prepared.images[0]), await pixels(source));
  assert.notDeepEqual(await pixels(prepared.images[1]), await pixels(source));
  assert.match(prepared.submittedPrompt, /Remove every guide mark/);
});

test("accepted quick edits remain conversation context with their original user note", () => {
  const source = { url: "/outputs/original.png", editContext: { imageId: "original" } };
  const patch = assistantEditedImagePatch({ assistantImages: [{ id: "original", url: source.url, label: "Version 1" }], assistantConversation: [] }, source,
    { url: "/outputs/edited.png", editSource: "quick-edit", editDescription: "Make marker 1 blue", model: "Nano Banana 3" }, { runId: "run", createdAt: "2026-12-10" });
  assert.match(patch.assistantConversation.at(-1).content, /Image Edit.*Make marker 1 blue/);
  assert.equal(patch.assistantImages.at(-1).parentImageId, "original");
});
