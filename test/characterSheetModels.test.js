import test from "node:test";
import assert from "node:assert/strict";
import {
  characterSheetGenerationSettings,
  characterSheetDefaultModel,
  characterSheetModelOptions,
  normalizeCharacterSheetModel
} from "../src/characterSheetModels.js";
import { imageModelNames } from "../src/modelOptions.js";

test("new character sheets default to Nano Banana 3 at 4K, without Flare", () => {
  assert.equal(characterSheetDefaultModel, imageModelNames.nanoBanana3);
  assert.deepEqual(characterSheetGenerationSettings(characterSheetDefaultModel), {
    model: imageModelNames.nanoBanana3,
    resolution: "4K"
  });
  assert.ok(!characterSheetModelOptions.includes(imageModelNames.openAiImage26Flare));
  assert.ok(characterSheetModelOptions.includes(imageModelNames.nanoBanana3));
  assert.ok(characterSheetModelOptions.includes(imageModelNames.openAiImage2));
});

test("legacy Character nodes without a saved model keep Nano Banana Pro", () => {
  for (const value of [undefined, "", "unknown-model"]) {
    assert.equal(normalizeCharacterSheetModel(value), imageModelNames.nanoBananaPro);
    assert.deepEqual(characterSheetGenerationSettings(value), { model: imageModelNames.nanoBananaPro, resolution: "4K" });
  }
});

test("explicit saved Character models are preserved", () => {
  for (const model of characterSheetModelOptions) {
    assert.equal(normalizeCharacterSheetModel(model), model);
    if (model !== imageModelNames.openAiImage26Sunburst) assert.equal(characterSheetGenerationSettings(model).model, model);
  }
  assert.deepEqual(characterSheetGenerationSettings(imageModelNames.openAiImage26Sunburst), {
    model: imageModelNames.openAiImage26Sunburst, resolution: "4K", quality: "high"
  });
});

test("Krea Character sheets reject unsupported Sunburst fidelity before generation", () => {
  assert.throws(() => characterSheetGenerationSettings(imageModelNames.openAiImage26Sunburst, "krea"), /require Fal/);
  assert.deepEqual(characterSheetGenerationSettings(imageModelNames.openAiImage26Sunburst, "atlas"), { model: imageModelNames.openAiImage26Sunburst, resolution: "4K", quality: "high" });
  assert.deepEqual(characterSheetGenerationSettings(imageModelNames.nanoBanana3, "krea"), { model: imageModelNames.nanoBanana3, resolution: "4K" });
});

test("character sheets support Nano Banana Pro at 4K", () => {
  assert.ok(characterSheetModelOptions.includes(imageModelNames.nanoBananaPro));
  assert.deepEqual(characterSheetGenerationSettings(imageModelNames.nanoBananaPro), {
    model: imageModelNames.nanoBananaPro,
    resolution: "4K"
  });
});

test("character sheets support OpenAI Image 2 at 4K", () => {
  assert.ok(characterSheetModelOptions.includes(imageModelNames.openAiImage2));
  assert.deepEqual(characterSheetGenerationSettings(imageModelNames.openAiImage2), {
    model: imageModelNames.openAiImage2,
    resolution: "4K",
    quality: "high"
  });
});
