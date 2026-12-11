import { nanoBanana3ModelName, nanoBanana3AspectRatios, nanoBanana3ThinkingLevels } from "./nanoBanana3.js";

export const nanoBananaVectorModel = nanoBanana3ModelName;
export const nanoBananaVectorEndpoint = "google/nano-banana-3/svg-layering";
export const nanoBananaVectorResolutions = Object.freeze(["1K", "2K", "4K"]);
export const nanoBananaVectorRatios = Object.freeze(["auto", ...nanoBanana3AspectRatios]);
export const isNanoBananaVectorModel = model => model === nanoBananaVectorModel;
const invalid = message => { throw Object.assign(new Error(message), { status: 400 }); };

export function validateNanoBananaVectorRequest(body = {}) {
  if (!isNanoBananaVectorModel(body.model)) invalid("Choose Nano Banana 3 for layered SVG generation.");
  if ((body.mode ?? "generate") !== "generate") invalid("Nano Banana 3 creates layered SVG artwork. Use Ideogram to vectorize an image.");
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if ([...prompt].length < 3 || [...prompt].length > 50000) invalid("Nano Banana 3 needs a design brief of 3 to 50,000 characters, including design direction and references.");
  const images = body.images ?? [];
  if (!Array.isArray(images) || images.length > 5) invalid("Use at most five references, including Mood Boards, font and layout.");
  const references = images.map(image => {
    if (typeof image?.url !== "string" || !/^\/(uploads|outputs|workflow-assets|saved_workflows)\//.test(image.url)) invalid("Connect a saved local image before generating layered SVG artwork.");
    return { url: image.url, label: String(image.label || "Image").slice(0, 200) };
  });
  const resolution = body.resolution ?? "2K", thinkingLevel = body.thinkingLevel ?? "medium", aspectRatio = body.aspectRatio ?? "1:1";
  if (!nanoBananaVectorResolutions.includes(resolution)) invalid("Choose 1K, 2K or 4K for the layered SVG workspace.");
  if (!nanoBanana3ThinkingLevels.includes(thinkingLevel)) invalid("Choose Minimal, Medium or High thinking.");
  if (!nanoBananaVectorRatios.includes(aspectRatio)) invalid("Choose a supported Nano Banana 3 aspect ratio.");
  const hasSeed = body.seed !== "" && body.seed != null;
  if (hasSeed && (!["number", "string"].includes(typeof body.seed) || !String(body.seed).trim() || !Number.isInteger(Number(body.seed)) || Number(body.seed) < 0 || Number(body.seed) > 2147483647)) invalid("Seed must be a whole number from 0 to 2147483647, or blank for random.");
  return { model: nanoBananaVectorModel, mode: "generate", prompt, images: references, resolution, thinkingLevel, aspectRatio, ...(hasSeed ? { seed: Number(body.seed) } : {}) };
}

export function nanoBananaVectorProviderInput(body, imageUrls = []) {
  const request = validateNanoBananaVectorRequest(body);
  if (imageUrls.length !== request.images.length) invalid("Every SVG reference must be prepared before generation.");
  return { prompt: request.prompt, resolution: request.resolution, thinking_level: request.thinkingLevel, aspect_ratio: request.aspectRatio, sync_mode: false,
    system_prompt: "Return one self-contained layered SVG. Keep vector shapes and text editable, with concise English group names. Raster elements may be embedded only as base64 PNG or JPEG images. Use inline presentation attributes and local fonts, without stylesheets, remote resources, scripts, animation or foreignObject. Prefer direct shapes and groups over linked use elements; use only simple blur/merge filters when needed. Do not put layer labels into the artwork.",
    ...(imageUrls.length ? { image_urls: imageUrls } : {}), ...(request.seed != null ? { seed: request.seed } : {}) };
}

export function nanoBananaVectorCost() {
  return { amountUsd: null, currency: "USD", provider: "fal.ai", model: nanoBananaVectorModel, unit: "svg",
    pricingSource: `https://fal.ai/models/${nanoBananaVectorEndpoint}/api`, checkedAt: "2026-12-09",
    pricingBasis: "Token-based layered SVG generation. Cost varies with references, resolution and thinking; the settled Fal charge is recorded when available." };
}
