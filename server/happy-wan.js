import { buildHappyWanInput, estimateHappyWanCost, happyWanEndpoint, rewriteHappyWanMentions, validateHappyWanRequest } from "../src/happyWan.js";
import { extractKreaJobResultUrl } from "../src/kreaApi.js";
import { createSingleSubmissionFalClient } from "./fal-single-submission.js";

const fail = message => { throw Object.assign(new Error(`HappyWan: ${message}`), { status: 400 }); };
const list = (value, label) => {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(`${label} must be a list.`);
  return value;
};
const references = (urls, labels, label) => list(urls, label).map((url, i) => ({ url, label: labels?.[i] || "" }));
function uniqueReferences(items) {
  const byUrl = new Map();
  for (const item of items) {
    if (!item || typeof item.url !== "string" || !item.url.trim()) fail("invalid reference. Reconnect the asset; no inputs have been discarded.");
    const previous = byUrl.get(item.url);
    byUrl.set(item.url, { ...item, aliases: [...new Set([previous?.label, ...(previous?.aliases || []), item.label, ...(item.aliases || [])].filter(Boolean))] });
  }
  return [...byUrl.values()];
}

export async function validateHappyWanMedia(request, inspectAsset) {
  let referenceVideoDurationSeconds = 0;
  let audioSeconds = 0;
  for (const [kind, urls] of [["image", [...request.startFrames, ...request.endFrames, ...request.images]], ["video", request.videos], ["audio", request.audio]]) {
    for (const [index, url] of urls.entries()) {
      const asset = await inspectAsset(url, kind);
      const label = `${kind} reference ${index + 1}`;
      if (!asset?.mimeType?.startsWith(`${kind}/`) || !(asset.bytes > 0)) fail(`${label} could not be inspected as a valid ${kind} file.`);
      const maxBytes = (kind === "image" ? 30 : kind === "audio" ? 15 : request.provider === "atlas" ? 200 : 100) * 1024 * 1024;
      if (asset.bytes > maxBytes) fail(`${label} exceeds the ${maxBytes / 1024 / 1024} MiB file limit.`);
      if (kind !== "audio") {
        const maxSize = kind === "image" ? 8000 : 4096;
        if (!(asset.width >= 240 && asset.height >= 240 && asset.width <= maxSize && asset.height <= maxSize)) fail(`${label} needs width and height between 240 and ${maxSize} pixels.`);
        const ratio = asset.width / asset.height;
        if (ratio < 1 / 8 || ratio > 8) fail(`${label} needs an aspect ratio between 1:8 and 8:1.`);
      }
      if (kind !== "image") {
        if (!(asset.duration >= 2 && asset.duration <= 45.05)) fail(`${label} must be between 2 and 45 seconds.`);
        if (kind === "video") {
          if (!["video/mp4", "video/quicktime"].includes(asset.mimeType)) fail(`${label} must be MP4 or MOV.`);
          if (!(asset.fps >= 23.9 && asset.fps <= 60.05)) fail(`${label} needs a frame rate between 24 and 60 fps.`);
          referenceVideoDurationSeconds += asset.duration;
        } else {
          if (!["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav"].includes(asset.mimeType)) fail(`${label} must be WAV or MP3.`);
          audioSeconds += asset.duration;
        }
      }
    }
  }
  if (referenceVideoDurationSeconds > 45.05 || audioSeconds > 45.05) fail("video references and audio references must each total no more than 45 seconds. No references have been discarded.");
  return { referenceVideoDurationSeconds };
}

export function createHappyWanGenerator({ isLocalAssetUrl, inspectAsset, uploadToFal, uploadToKrea, uploadToAtlas,
  subscribeFal, runKreaGeneration, runAtlasGeneration, quoteAtlasInput = async () => null,
  readFalCharge = async () => null,
  createClient = createSingleSubmissionFalClient }) {
  return async function generate(body, credentials = {}) {
    // Pin the provider/key before uploads. Never switch provider or replay an uncertain paid submission.
    const keys = { fal: String(credentials.falKey || "").trim(), krea: String(credentials.kreaKey || "").trim(), atlas: String(credentials.atlasKey || "").trim() };
    const provider = ["fal", "krea", "atlas"].find(name => keys[name]);
    if (!provider) fail("enable Fal, Krea or Atlas Cloud in Settings.");
    const key = keys[provider];
    const director = list(body.directorReferences, "Director references");
    if (director.some(item => !["image", "character", "prop", "location", "video", "audio"].includes(item?.type))) fail("unsupported Director reference type.");
    const imageReferences = uniqueReferences([
      ...references(body.referenceImageUrls, body.referenceImageLabels, "image references"),
      ...references(body.characterReferenceUrls, body.characterReferenceLabels, "Character references"),
      ...director.filter(item => ["image", "character", "prop", "location"].includes(item.type)).map(item => ({ url: item.url, label: item.tag || item.label }))
    ]);
    const videoReferences = uniqueReferences([
      ...references(body.referenceVideoUrls, body.referenceVideoLabels, "video references"),
      ...director.filter(item => item.type === "video").map(item => ({ url: item.url, label: item.tag || item.label }))
    ]);
    const audioReferences = uniqueReferences([
      ...references(body.referenceAudioUrls, body.referenceAudioLabels, "audio references"),
      ...director.filter(item => item.type === "audio").map(item => ({ url: item.url, label: item.tag || item.label }))
    ]);
    const request = { model: body.model, provider, prompt: body.prompt, duration: body.duration, resolution: body.resolution,
      aspectRatio: body.aspectRatio, generateAudio: body.generateAudio,
      startFrames: list(body.startFrameUrls, "start frames"), endFrames: list(body.endFrameUrls, "end frames"),
      images: imageReferences.map(item => item.url), videos: videoReferences.map(item => item.url), audio: audioReferences.map(item => item.url) };
    if (body.seedanceTask === "edit" || body.happyWanTask && body.happyWanTask !== "generate") fail("this integration supports generation, not editing or extending an existing video.");
    validateHappyWanRequest(request);
    for (const url of [...request.startFrames, ...request.endFrames, ...request.images, ...request.videos, ...request.audio]) {
      if (!isLocalAssetUrl(url)) fail("use managed local reference assets. Upload or reconnect the source before generating.");
    }
    request.prompt = rewriteHappyWanMentions(request.prompt, { images: imageReferences, videos: videoReferences, audio: audioReferences, provider });
    const prepared = validateHappyWanRequest(request);
    const { referenceVideoDurationSeconds } = await validateHappyWanMedia(request, inspectAsset);
    const endpoint = happyWanEndpoint(body.model, provider, prepared.routeKind);
    let cost = estimateHappyWanCost({ ...request, endpoint, hasVideoReference: request.videos.length > 0, referenceVideoDurationSeconds });
    const client = provider === "fal" ? createClient({ credentials: key, endpoint, model: body.model }) : null;
    const uploaded = new Map();
    const upload = async url => {
      if (!uploaded.has(url)) uploaded.set(url, provider === "fal" ? uploadToFal(url, client) : provider === "krea" ? uploadToKrea(url, key) : uploadToAtlas(url, key));
      return uploaded.get(url);
    };
    const remote = {};
    for (const name of ["startFrames", "endFrames", "images", "videos", "audio"]) {
      remote[name] = [];
      for (const url of request[name]) remote[name].push(await upload(url));
    }
    const { input } = buildHappyWanInput({ ...request, ...remote });
    if (provider === "atlas") {
      try { const quote = await quoteAtlasInput(input, key); if (quote) cost = { ...cost, ...quote }; }
      catch { /* A failed price lookup must not replay or cancel a generation. */ }
    }
    const result = provider === "fal"
      ? await subscribeFal(endpoint, { input, logs: true }, { route: "generate-video", model: body.model }, client, key)
      : provider === "krea" ? await runKreaGeneration({ endpoint, input, label: body.model, apiKey: key, waitUntilTerminal: true })
        : await runAtlasGeneration({ mediaType: "video", input, key });
    const videoUrl = provider === "fal" ? result?.data?.video?.url : provider === "krea" ? extractKreaJobResultUrl(result?.job) : result?.url;
    if (!videoUrl) throw Object.assign(new Error(`${body.model} completed but returned no video URL. Check provider history before rerunning.`), { status: 502 });
    if (provider === "fal" && result?.requestId) {
      try { const charge = await readFalCharge(result.requestId, endpoint, key); if (charge) cost = { ...cost, ...charge }; }
      catch { /* Billing records can arrive later; keep the submitted estimate. */ }
    }
    return { endpoint, provider: { fal: "fal.ai", krea: "Krea", atlas: "Atlas Cloud" }[provider],
      requestId: result?.requestId || result?.request_id || "", submittedPrompt: request.prompt, cost,
      remoteVideo: provider === "fal" ? result.data.video : { url: videoUrl, content_type: "video/mp4", file_name: "happywan.mp4" },
      settings: { duration: String(prepared.durationSeconds), resolution: prepared.resolution, aspectRatio: prepared.aspectRatio,
        generateAudio: prepared.generateAudio, routeKind: prepared.routeKind, runtimeProvider: provider,
        startFrameCount: request.startFrames.length, endFrameCount: request.endFrames.length,
        referenceImageCount: request.images.length, referenceVideoCount: request.videos.length, referenceAudioCount: request.audio.length,
        referenceVideoDurationSeconds, referenceImageNames: imageReferences.map(item => item.label),
        referenceVideoNames: videoReferences.map(item => item.label), referenceAudioNames: audioReferences.map(item => item.label),
        ...(body.filmDirector ? { directorPromptMode: "compiled narrative" } : {}) } };
  };
}
