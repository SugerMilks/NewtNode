// Provider schemas verified 2026-12-08. Generation only; edit/extend are separate contracts.
import { applyPricingQuote, getPricingCatalog } from "./pricingCatalog.js";

export const happyWanModels = ["HappyWan", "HappyWan Prime"];
export const happyWanDurationOptions = Array.from({ length: 44 }, (_, i) => `${i + 2} seconds`);
export const happyWanResolutionOptions = ["1080p", "720p", "480p"];
export const happyWanAspectRatioOptions = ["Adaptive", "16:9", "9:16", "1:1", "21:9", "4:3", "3:4"];
export const isHappyWanModel = model => happyWanModels.includes(model);
const fail = message => { throw Object.assign(new Error(`HappyWan: ${message}`), { status: 400 }); };

export function happyWanEndpoint(model = "HappyWan", provider = "fal", route = "text") {
  const prime = model === "HappyWan Prime";
  if (provider === "krea") return `/generate/video/alibaba/happywan${prime ? "-prime" : ""}`;
  return `${provider === "atlas" ? `alibaba/happywan${prime ? "-prime" : ""}` : `alibaba/happy-wan${prime ? "/prime" : ""}`}/${route}-to-video`;
}

export function validateHappyWanRequest({ model = "HappyWan", provider = "fal", prompt,
  duration = "5 seconds", resolution = "1080p", aspectRatio = "16:9", generateAudio = true,
  startFrames = [], endFrames = [], images = [], videos = [], audio = [] } = {}) {
  if (!isHappyWanModel(model) || !["fal", "krea", "atlas"].includes(provider)) fail("choose a supported model and provider.");
  if (typeof prompt !== "string" || !prompt.trim()) fail("a prompt is required.");
  const limit = provider === "atlas" ? 20000 : 25000;
  if (prompt.length > limit) fail(`the complete prompt must not exceed ${limit.toLocaleString("en-US")} characters. Nothing has been truncated.`);
  const seconds = /^(\d+)(?: seconds?)?$/.exec(String(duration))?.[1];
  if (!seconds || Number(seconds) < 2 || Number(seconds) > 45) fail("duration must be a whole number from 2 to 45 seconds.");
  if (!happyWanResolutionOptions.includes(resolution)) fail("choose 480p, 720p or 1080p.");
  const ratio = String(aspectRatio).toLowerCase().replace(/\s+\([^)]*\)$/, "");
  if (!happyWanAspectRatioOptions.map(value => value.toLowerCase()).includes(ratio)) fail("choose a supported aspect ratio.");
  if (typeof generateAudio !== "boolean") fail("Generate Audio must be on or off.");
  for (const [label, list, max] of [["Start Frame", startFrames, 1], ["End Frame", endFrames, 1],
    ["Reference Images and Characters", images, 50], ["Reference Videos", videos, 10], ["Reference Audio", audio, 10]]) {
    if (!Array.isArray(list) || list.some(url => typeof url !== "string" || !url.trim())) fail(`${label} must contain valid media URLs.`);
    if (list.length > max) fail(`${label} accepts at most ${max} file${max === 1 ? "" : "s"}. No references have been discarded.`);
  }
  const hasReferences = images.length || videos.length || audio.length;
  if ((startFrames.length || endFrames.length) && hasReferences) fail("Start/End Frame cannot be combined with reference inputs. Move the frames to Reference Images or disconnect the references; no inputs have been discarded.");
  return { durationSeconds: Number(seconds), resolution, aspectRatio: ratio, generateAudio,
    routeKind: hasReferences ? "reference" : startFrames.length || endFrames.length ? "image" : "text" };
}

export function buildHappyWanInput(options = {}) {
  const settings = validateHappyWanRequest(options);
  const { model = "HappyWan", provider = "fal", startFrames = [], endFrames = [], images = [], videos = [], audio = [] } = options;
  const endpoint = happyWanEndpoint(model, provider, settings.routeKind);
  const input = { prompt: options.prompt.trim(), duration: settings.durationSeconds, resolution: settings.resolution,
    aspect_ratio: provider === "atlas" && settings.aspectRatio === "adaptive" ? "auto" : settings.aspectRatio };
  if (provider === "fal") {
    input.audio = settings.generateAudio;
    if (startFrames.length) input.start_image_url = startFrames[0];
    if (endFrames.length) input.end_image_url = endFrames[0];
    if (images.length) input.reference_image_urls = images;
    if (videos.length) input.reference_video_urls = videos;
    if (audio.length) input.reference_audio_urls = audio;
  } else {
    input.generate_audio = settings.generateAudio;
    if (provider === "atlas") Object.assign(input, { model: endpoint, output_format: "mp4", watermark: false });
    else input.task = "generate";
    if (startFrames.length) input[provider === "atlas" ? "image" : "start_image"] = startFrames[0];
    if (endFrames.length) input[provider === "atlas" ? "last_image" : "end_image"] = endFrames[0];
    if (images.length) input.reference_images = images;
    if (videos.length) input.reference_videos = videos;
    if (audio.length) input.reference_audios = audio;
  }
  if (provider === "krea" && [...startFrames, ...endFrames, ...images, ...videos, ...audio].some(url => url.length > 1024 || !/^https?:\/\//i.test(url))) fail("Krea requires uploaded media URLs no longer than 1,024 characters.");
  return { endpoint, input };
}

export function rewriteHappyWanMentions(prompt, { images = [], videos = [], audio = [], provider = "fal" } = {}) {
  const names = new Map();
  for (const [kind, items, atlas] of [["Image", images, "\u56fe"], ["Video", videos, "\u89c6\u9891"], ["Audio", audio, "\u97f3\u9891"]]) {
    items.forEach((item, index) => {
      const target = provider === "atlas" ? `${atlas}${index + 1}` : `${kind} ${index + 1}`;
      for (const label of [`${kind}${index + 1}`, item.label, ...(item.aliases || [])]) {
        const name = String(label || "").trim().replace(/^@+/, "").toLowerCase();
        if (!name) continue;
        if (names.has(name) && names.get(name) !== target) fail(`reference @${name} is ambiguous. Give the connected assets unique names.`);
        names.set(name, target);
      }
    });
  }
  // Match supplied names before generic tags, and replace only once so aliases cannot cascade.
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const alternatives = [...names.keys()].sort((a, b) => b.length - a.length).map(escape);
  const pattern = `(?<![\\p{L}\\p{N}._%+-])@(${alternatives.length ? `${alternatives.join("|")}|` : ""}[\\p{L}\\p{N}_-]+)(?![\\p{L}\\p{N}_-])`;
  return String(prompt).replace(new RegExp(pattern, "giu"), (tag, name) => {
    const target = names.get(name.toLowerCase());
    if (!target) fail(`reference ${tag} has no matching supplied asset. Reconnect it or correct the tag.`);
    return target;
  });
}

export function estimateHappyWanCost({ model = "HappyWan", provider = "fal", duration = "5 seconds", resolution = "1080p",
  hasVideoReference = false, referenceVideoDurationSeconds = null, endpoint = "" } = {}) {
  const seconds = Number(String(duration).match(/^(\d+)(?: seconds?)?$/)?.[1]);
  const rate = (model === "HappyWan Prime" ? { "480p": 0.068, "720p": 0.14, "1080p": 0.28 } : { "480p": 0.05, "720p": 0.1, "1080p": 0.2 })[resolution];
  const inputSeconds = hasVideoReference ? referenceVideoDurationSeconds : 0;
  const inputRate = rate * (model === "HappyWan Prime" ? 0.6 : 1);
  const known = ["fal", "krea"].includes(provider) && isHappyWanModel(model) && seconds >= 2 && seconds <= 45 && rate
    && inputSeconds != null && Number.isFinite(inputSeconds) && inputSeconds >= 0;
  const cost = { amountUsd: known ? Math.round((seconds * rate + inputSeconds * inputRate) * 1e6) / 1e6 : null,
    currency: "USD", estimated: true, pricingStatus: known ? "bundled" : "unavailable",
    unit: "second", units: seconds, unitRateUsd: provider === "atlas" ? null : rate,
    referenceVideoDurationSeconds: inputSeconds, referenceVideoUnitRateUsd: provider === "atlas" ? null : inputRate,
    mediaType: "video", durationSeconds: seconds, resolution, endpoint: endpoint || happyWanEndpoint(model, provider, hasVideoReference ? "reference" : "text"),
    pricingCheckedAt: "2026-12-08T00:00:00Z",
    pricingSource: provider === "atlas" ? `https://www.atlascloud.ai/models/${happyWanEndpoint(model, provider, "reference")}`
      : provider === "krea" ? "https://api.krea.ai/openapi.json" : `https://fal.ai/models/${happyWanEndpoint(model, provider, "reference")}`,
    pricingBasis: provider === "atlas" ? "Atlas HappyWan requires a request-specific quote; the advertised starting rate is not a full resolution-specific tariff."
      : "Published output-second plus reference-video-second estimate, before temporary promotions; not a settled charge. Reference images and audio have no additional charge." };
  if (provider !== "krea") return cost;
  const kreaEndpoint = happyWanEndpoint(model, "krea");
  // Krea's live price table covers output only, not input-video seconds.
  if (hasVideoReference) return getPricingCatalog()?.entries?.[`krea:${kreaEndpoint}`]
    ? { ...cost, amountUsd: null, pricingStatus: "unavailable", pricingBasis: "Krea's current table does not quote reference-video charges." } : cost;
  return applyPricingQuote(cost, "krea", kreaEndpoint, { duration: seconds, resolution });
}
