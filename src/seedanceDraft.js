import { isSeedance25Model } from "./seedance25.js";

export const seedanceDraftCompletionEndpoint = "bytedance/seedance-2.5/draft/complete";
export const seedanceAtlasDraftCompletionEndpoint = "bytedance/seedance-2.5/draft-complete";
export const seedanceKreaDraftCompletionEndpoint = "/generate/video/bytedance/seedance-2-5";
const dayMs = 24 * 60 * 60 * 1000;
export const seedanceDraftLifetimeDays = (provider = "fal") => provider === "fal" ? 14 : 7;
export const seedanceDraftLifetimeMs = provider => seedanceDraftLifetimeDays(provider) * dayMs;
export const supportsSeedanceDraft = provider => ["fal", "atlas", "krea"].includes(provider);
export const seedanceDraftProviderName = provider => ({ fal: "Fal", atlas: "Atlas Cloud", krea: "Krea" })[provider || "fal"] || "original provider";
export const seedanceDraftCompletionResolutions = (provider = "fal") => supportsSeedanceDraft(provider) ? ["1080p", "4k"] : ["1080p"];
export const seedanceDraftResolutionLabel = resolution => resolution === "4k" ? "4K" : "1080p";
export const seedanceDraftHint = provider => `480p preview. Finish selected drafts at ${seedanceDraftCompletionResolutions(provider).map(seedanceDraftResolutionLabel).join(" or ")} within ${seedanceDraftLifetimeDays(provider)} days using the same provider and key; each stage is billed separately.${provider === "krea" ? " 4K availability depends on Krea account access. Older preview-only results cannot be finished." : ""}`;

export function seedanceDraftExpiresAt(draft = {}) {
  const created = Date.parse(draft.createdAt), expires = Date.parse(draft.expiresAt);
  // Upgrade only our former Fal seven-day deadline, anchored to original creation.
  // Keep other providers and explicit/custom deadlines unchanged.
  if ((draft.provider || "fal") === "fal" && Number.isFinite(created) && expires === created + 7 * dayMs) {
    return new Date(created + seedanceDraftLifetimeMs("fal")).toISOString();
  }
  return draft.expiresAt;
}

export function seedanceFinishedResult(data, receiptId, resolution = "1080p") {
  return (data.resultItems || []).find(item => item.seedanceDraftSource === receiptId
    && (item.seedanceDraftResolution || "1080p") === resolution);
}

export function validateSeedanceDraft({ model, seedanceDraft, provider } = {}) {
  if (seedanceDraft !== undefined && typeof seedanceDraft !== "boolean") {
    throw Object.assign(new Error("Draft mode must be on or off."), { status: 400 });
  }
  if (!seedanceDraft) return false;
  if (!isSeedance25Model(model) || !supportsSeedanceDraft(provider)) {
    throw Object.assign(new Error("Draft mode requires Seedance 2.5 with an enabled Fal, Atlas Cloud, or Krea key."), { status: 400 });
  }
  return true;
}

export function seedanceDraftCost(stage = "preview", provider = "fal") {
  return { amountUsd: null, currency: "USD", estimated: true, mediaType: "video", pricingStatus: "unavailable",
    pricingBasis: `Seedance draft ${stage} is billed separately by ${seedanceDraftProviderName(provider)}; no verified estimate is available.` };
}

export function selectedSeedanceDraft(data = {}) {
  const items = data.resultItems || [];
  const item = items[data.selectedResultIndex || 0];
  return item?.seedanceDraft?.receiptId ? item : null;
}

export function finishedSeedanceDraftState(data, receiptId, item) {
  const items = [...(data.resultItems || [])];
  const existing = seedanceFinishedResult(data, receiptId, item.seedanceDraftResolution || "1080p");
  let index = existing ? items.indexOf(existing) : -1;
  if (index < 0) { index = items.length; items.push(item); }
  return { resultItems: items, resultUrl: items[index].url, selectedResultIndex: index, resultType: "video" };
}
