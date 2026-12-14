import { assistantLimits, normalizeAssistantRequest, buildAssistantPrompt, assistantInstructions, parseAssistantResponse } from "../src/assistantConversation.js";
import { assistantKnowledge } from "./assistant-knowledge.js";
import { creativeFinalOutputText } from "./creative-llm.js";
import { resolveSmartTextFalModel, resolveSmartTextOpenAiModel } from "../src/smartTextModel.js";

function validatedVideoReview(review, inputs) {
  const invalid = () => { throw new Error("Assistant video review did not complete. Existing conversation and prompt have been kept."); };
  if (!Array.isArray(review?.frames) || !Array.isArray(review?.videos) || review.videos.length !== inputs.length) invalid();
  let offset = 0;
  const frames = [], videos = [];
  for (const [index, input] of inputs.entries()) {
    const video = review.videos[index];
    if (video?.url !== input.url || !Number.isFinite(video.duration) || video.duration <= 0
      || !Array.isArray(video.sampleTimes) || video.sampleTimes.length < 1 || video.sampleTimes.length > assistantLimits.framesPerVideo
      || video.frameCount !== video.sampleTimes.length) invalid();
    const label = `Video ${index + 1} (${input.label})`;
    for (const [sample, time] of video.sampleTimes.entries()) {
      if (!Number.isFinite(time) || time < 0 || time >= video.duration || (sample > 0 && time <= video.sampleTimes[sample - 1])) invalid();
      const frame = review.frames[offset++];
      if (frame?.type !== "image" || !Buffer.isBuffer(frame.asset?.buffer) || !frame.asset.buffer.length
        || frame.asset.buffer.length > 4 * 1024 * 1024 || frame.asset.mimeType !== "image/jpeg") invalid();
      frames.push({ type: "image", label: `${label}, sample ${sample + 1}/${video.frameCount}, ${time.toFixed(3)}s of ${video.duration.toFixed(3)}s`,
        asset: { buffer: frame.asset.buffer, fileName: `clip-${index + 1}-frame-${sample + 1}.jpg`, mimeType: "image/jpeg" } });
    }
    videos.push({ url: input.url, label, duration: video.duration, sampleTimes: [...video.sampleTimes], frameCount: video.frameCount });
  }
  if (offset !== review.frames.length) invalid();
  return { frames, videos };
}

/** One conversational request through the same injected Sol adapters as Smart Text. */
export async function processAssistantConversation(request, {
  runTextLlm, runMediaDescriptionLlm, sampleVideos,
  falTextModel = resolveSmartTextFalModel(process.env), openAiTextModel = resolveSmartTextOpenAiModel(process.env)
}) {
  request = normalizeAssistantRequest(request);
  const needsVision = request.imageInputs.length > 0 || request.videoInputs.length > 0;
  if (typeof (needsVision ? runMediaDescriptionLlm : runTextLlm) !== "function") throw new Error("Assistant LLM adapter is unavailable.");
  if (request.videoInputs.length && typeof sampleVideos !== "function") throw new Error("Assistant video sampling is unavailable. No request was submitted.");
  const review = request.videoInputs.length
    ? validatedVideoReview(await sampleVideos(request.videoInputs), request.videoInputs)
    : { frames: [], videos: [] };
  const prompt = buildAssistantPrompt(request, review.frames);
  const options = {
    prompt, systemPrompt: assistantInstructions(await assistantKnowledge(request)), falModel: falTextModel, openAiModel: openAiTextModel,
    responseMimeType: "application/json", reasoningEffort: "low",
    route: "assistant-chat"
  };
  const inputs = [...request.imageInputs, ...review.frames];
  const result = inputs.length
    ? await runMediaDescriptionLlm({ ...options, inputs, mediaType: "image" })
    : await runTextLlm(options);
  try {
    if (typeof result?.text !== "string" || result.error || result.partial || result.refusal
      || (result.status && result.status !== "completed")
      || ["length", "content_filter"].includes(result.finish_reason)
      || result.choices?.some(choice => ["length", "content_filter"].includes(choice.finish_reason) || choice.message?.refusal)
      || result.output?.some(item => item.content?.some(content => content.type === "refusal"))) {
      throw Object.assign(new Error("Assistant returned an incomplete or refused response. Existing conversation and prompt have been kept."), { status: 502 });
    }
    return {
      ...parseAssistantResponse(creativeFinalOutputText(result.text), request.abilities),
      ...(request.turnMode === "advice" ? { brief: "" } : {}),
      model: result.model, provider: result.provider, endpoint: result.endpoint,
      submittedPrompt: prompt, usage: result.usage || result.usages?.[0] || null,
      videoReview: review.videos, helperUsages: result.usages?.slice(1) || []
    };
  } catch (error) {
    // The route can record billed malformed output without another paid request.
    error.llmResult = result;
    error.submittedPrompt = prompt;
    error.videoReview = review.videos;
    throw error;
  }
}
