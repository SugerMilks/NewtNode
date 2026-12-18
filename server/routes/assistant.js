import { randomUUID } from "node:crypto";
import { processAssistantConversation } from "../assistant-conversation.js";

export function registerAssistantRoutes(app, deps) {
  app.post("/api/node/assistant-chat", async (req, res) => {
    try {
      const imageInputs = deps.normalizedMediaInputs(req.body.imageInputs, "image");
      const videoInputs = deps.normalizedMediaInputs(req.body.videoInputs, "video");
      for (const [field, normalized] of [["imageInputs", imageInputs], ["videoInputs", videoInputs]]) {
        const original = req.body[field] ?? [];
        if (!Array.isArray(original) || original.length !== normalized.length) {
          return res.status(400).json({ error: "Assistant needs available local references, with at most six images including the selected result. Reconnect missing media or remove extra references." });
        }
      }
      const result = await processAssistantConversation({ ...req.body, imageInputs, videoInputs }, deps);
      const cost = deps.estimateTextProcessingCost({ provider: result.provider, usage: result.usage,
        helperUsages: result.helperUsages, mainMediaType: imageInputs.length || videoInputs.length ? "image" : "text" });
      const usage = result.usage || result.helperUsages?.length ? { request: result.usage || null, helpers: result.helperUsages || [] } : null;
      await deps.appendHistory({ id: randomUUID(), createdAt: new Date().toISOString(), mediaType: "text",
        provider: result.provider, modelName: result.model, endpoint: result.endpoint,
        mode: "Assistant conversation", prompt: req.body.message, submittedPrompt: result.submittedPrompt,
        project: deps.projectFromBody(req.body), node: deps.nodeFromBody(req.body), cost, usage,
        text: result.reply, settings: { action: "conversation", proposedPrompt: result.prompt || "", imageAction: result.imageAction || "none", freshImage: result.freshImage === true,
          ...(result.settingChanges?.length ? { proposedSettings: result.settingChanges } : {}),
          imageJobs: result.imageJobs || [], imageInputCount: imageInputs.length, videoInputCount: videoInputs.length, videoReview: result.videoReview || [] } });
      res.json({ reply: result.reply, prompt: result.prompt, brief: result.brief, imageAction: result.imageAction || "none", freshImage: result.freshImage === true, imageJobs: result.imageJobs || [],
        ...(result.settingChanges?.length ? { settingChanges: result.settingChanges } : {}), model: result.model, provider: result.provider, cost, usage });
    } catch (error) {
      if (error.llmResult) {
        const result = error.llmResult;
        const usage = result.usage || result.usages?.[0] || null;
        const helperUsages = result.usages?.slice(1) || [];
        await deps.appendHistory({ id: randomUUID(), createdAt: new Date().toISOString(), mediaType: "text",
          provider: result.provider, modelName: result.model, endpoint: result.endpoint, mode: "Assistant response error",
          prompt: req.body.message, submittedPrompt: error.submittedPrompt,
          project: deps.projectFromBody(req.body), node: deps.nodeFromBody(req.body),
          cost: deps.estimateTextProcessingCost({ provider: result.provider, usage, helperUsages,
            mainMediaType: req.body.imageInputs?.length || req.body.videoInputs?.length ? "image" : "text" }),
          usage: { request: usage, helpers: helperUsages }, text: "Response could not be read. Previous conversation and prompt preserved.",
          settings: { action: "conversation", error: error.message, videoReview: error.videoReview || [] }
        }).catch(() => {});
      }
      res.status(error.status || 500).json({ error: error.message || "Assistant could not complete the response. Your conversation and prompt are preserved." });
    }
  });
}
