import { isRetiredNanoBanana2Model, isRetiredNanoBanana21Model } from "./retiredImageModels.js";

export const nanoBanana3ModelName = "Nano Banana 3";
export const nanoBanana3FalTextEndpoint = "google/nano-banana-3";
export const nanoBanana3FalEditEndpoint = `${nanoBanana3FalTextEndpoint}/edit`;
export const nanoBanana3KreaEndpoint = "/generate/image/google/nano-banana-3";
export const nanoBanana3LayersEndpoint = `${nanoBanana3FalTextEndpoint}/layer-decomposition`;
export const nanoBanana3ResolutionOptions = ["2K", "1K", "4K", "8K"];
export const nanoBanana3EditResolutions = ["2K", "1K", "4K"];
export const nanoBanana3AspectRatios = ["21:9", "16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3", "4:5", "5:4", "4:1", "1:4", "8:1", "1:8"];
export const nanoBanana3ThinkingLevels = ["minimal", "medium", "high"];
export const nanoBanana3ThinkingDefault = "medium";

export function migrateNanoBananaModel(value) {
  return isRetiredNanoBanana21Model(value) || isRetiredNanoBanana2Model(value) ? nanoBanana3ModelName : value;
}

export function migrateNanoBananaSettings(data) {
  if (!data || typeof data !== "object") return data;
  let result = data;
  // Only future-generation choices migrate. Output provenance and prompts stay untouched.
  for (const key of ["model", "characterSheetModel", "autoAspectModel", "frameItImageModel", "favoriteImageModel"]) {
    const value = migrateNanoBananaModel(data[key]);
    if (value !== data[key]) { if (result === data) result = { ...data }; result[key] = value; }
  }
  return result;
}

export function migrateNanoBananaPreferences(values = {}) {
  const result = {};
  for (const [key, value] of Object.entries(values)) {
    const model = migrateNanoBananaModel(key);
    if (model === key || !Object.hasOwn(values, model)) result[model] = value;
  }
  return result;
}

export function nanoBanana3Ratios(provider = "fal") {
  // Krea's public schema omits 8:1. Do not silently send a different ratio.
  return provider === "krea" ? nanoBanana3AspectRatios.filter(ratio => ratio !== "8:1") : nanoBanana3AspectRatios;
}

export function isNanoBanana3Model(model) {
  return ["nano banana 3", nanoBanana3FalTextEndpoint, nanoBanana3FalEditEndpoint, "gemini-nano-banana-3"].includes(String(model || "").trim().toLowerCase());
}

export function validateNanoBanana3Request({ prompt, images = [], resolution = "2K", aspectRatio = "16:9", provider = "fal", maskUrl, background = "auto", thinkingLevel = nanoBanana3ThinkingDefault } = {}) {
  const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };
  if (!["fal", "krea"].includes(provider)) fail("Enable Fal or Krea in Settings for Nano Banana 3. Atlas Cloud does not currently list a verified Nano Banana 3 API.");
  if (typeof prompt !== "string" || prompt.trim().length < 3 || prompt.trim().length > 50000) fail("Nano Banana 3 needs a prompt between 3 and 50,000 characters.");
  if (!nanoBanana3ResolutionOptions.includes(resolution)) fail("Nano Banana 3 supports 1K, 2K, 4K, or 8K output.");
  if (aspectRatio !== "auto" && !nanoBanana3Ratios(provider).includes(aspectRatio)) fail(`Choose a supported Nano Banana 3 aspect ratio for ${provider === "krea" ? "Krea" : "Fal"}.`);
  if (!Array.isArray(images) || images.length > 14 || images.some(url => typeof url !== "string" || !url.trim())) fail("Nano Banana 3 accepts up to 14 valid image references. Remove extra or missing references before running.");
  if (!["auto", "opaque", "transparent"].includes(background)) fail("Choose Auto, Opaque or Transparent background.");
  if (!nanoBanana3ThinkingLevels.includes(thinkingLevel)) fail("Choose Minimal, Medium or High thinking for Nano Banana 3.");
  if (maskUrl && (!images.length || typeof maskUrl !== "string")) fail("Nano Banana 3 masks require a source image and a PNG selection mask.");
}

export function buildNanoBanana3Input({ prompt, images = [], aspectRatio = "16:9", resolution = "2K", background = "auto", thinkingLevel = nanoBanana3ThinkingDefault, maskUrl, provider = "fal" } = {}) {
  validateNanoBanana3Request({ prompt, images, aspectRatio, resolution, background, thinkingLevel, maskUrl, provider });
  return { prompt: prompt.trim(), ...(provider === "krea" && aspectRatio === "auto" ? {} : { aspect_ratio: aspectRatio }), resolution, background, thinking_level: thinkingLevel,
    ...(provider === "fal" ? { num_images: 1, output_format: "png", limit_generations: true, sync_mode: false } : {}),
    ...(images.length ? { image_urls: images } : {}), ...(maskUrl ? { mask_url: maskUrl } : {}) };
}

export function nanoBanana3Cost({ resolution = "2K", referenceCount = 0, thinkingLevel = nanoBanana3ThinkingDefault, endpoint, provider = "fal" } = {}) {
  if (provider === "krea") return { amountUsd: null, currency: "USD", unit: "image", units: 1, mediaType: "image", model: nanoBanana3ModelName,
    resolution, thinkingLevel, endpoint: nanoBanana3KreaEndpoint, pricingSource: "krea-openapi-2026-12-08",
    pricingBasis: "Krea does not publish a fixed Nano Banana 3 API price in its current schema; the actual charge is unknown." };
  return { amountUsd: null, currency: "USD", unit: "image", units: 1, mediaType: "image", model: nanoBanana3ModelName,
    resolution, thinkingLevel, endpoint: endpoint || (referenceCount ? nanoBanana3FalEditEndpoint : nanoBanana3FalTextEndpoint),
    pricingSource: "fal-token-pricing-2026-12-08",
    pricingBasis: "Fal bills Nano Banana 3 by tokens: input $1.764/M, text/reasoning output $8.823/M, image output $35.294/M. Total varies with resolution, reasoning and outputs; not a fixed per-image quote." };
}
