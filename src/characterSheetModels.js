import { creativeImageDefaultModel, imageModelNames } from "./modelOptions.js";
import { openAiImage2Quality } from "./openAiImage2.js";
import { isOpenAiImage26Model, migrateOpenAiImageModel } from "./openAiImage26.js";
import { isSeedream55Model, migrateSeedreamModel } from "./seedream55.js";
import { migrateNanoBananaModel, isNanoBanana3Model } from "./nanoBanana3.js";

export const characterSheetDefaultModel = imageModelNames.nanoBanana3;

export const characterSheetModelOptions = [
  creativeImageDefaultModel,
  imageModelNames.nanoBanana3,
  imageModelNames.nanoBananaPro,
  imageModelNames.openAiImage2,
  imageModelNames.seedream55
];

export function normalizeCharacterSheetModel(value) {
  value = migrateNanoBananaModel(migrateSeedreamModel(migrateOpenAiImageModel(value)));
  // Preserve the implicit model in older saved Character nodes.
  return characterSheetModelOptions.includes(value) ? value : imageModelNames.nanoBananaPro;
}

export function characterSheetGenerationSettings(value, provider = "fal") {
  const model = normalizeCharacterSheetModel(value);
  if (isNanoBanana3Model(model) && !["fal", "krea"].includes(provider)) throw new Error("Nano Banana 3 Character sheets require Fal or Krea.");
  if (isSeedream55Model(model) && !["fal", "atlas"].includes(provider)) throw new Error("Seedream 5.5 requires Fal or Atlas Cloud. Krea does not currently offer it.");
  if (isOpenAiImage26Model(model) && !["fal", "atlas"].includes(provider)) {
    throw new Error("GPT Image 2.6 Character sheets require Fal or Atlas Cloud for protected wardrobe edits. Krea does not accept edit masks. Enable a supported provider or choose another Character model.");
  }
  return {
    model,
    resolution: isSeedream55Model(model) ? "2K" : "4K",
    ...(model === imageModelNames.openAiImage2 || isOpenAiImage26Model(model) ? { quality: openAiImage2Quality } : {})
  };
}
