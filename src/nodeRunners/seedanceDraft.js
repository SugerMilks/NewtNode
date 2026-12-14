import { nodeApi } from "../api/newtApi.js";
import { workflowContextPayload } from "../workflowContext.js";
import { normalizeVideoGenerationResult } from "./videoModels.js";
import { selectedSeedanceDraft, finishedSeedanceDraftState, seedanceFinishedResult, seedanceDraftCompletionResolutions } from "../seedanceDraft.js";

export async function finishSeedanceDraft({ node, workflowContext, getCurrent, update, blockedReason = "", complete = nodeApi.completeSeedanceDraft }) {
  const draft = selectedSeedanceDraft(node.data);
  if (!draft || node.data.status === "running") return { status: "skipped" };
  const receiptId = draft.seedanceDraft.receiptId;
  const choices = seedanceDraftCompletionResolutions(draft.seedanceDraft.provider);
  const resolution = choices.includes(node.data.seedanceFinishResolution) ? node.data.seedanceFinishResolution : "1080p";
  const finished = seedanceFinishedResult(node.data, receiptId, resolution);
  if (finished) {
    update(finishedSeedanceDraftState(node.data, receiptId, finished));
    return { status: "complete" };
  }
  if (blockedReason) return { status: "error", error: new Error(blockedReason) };
  const operation = crypto.randomUUID();
  update({ status: "running", seedanceFinishing: operation, seedanceFinishingResolution: resolution, error: "" });
  const current = () => {
    const next = getCurrent();
    return next?.data.seedanceFinishing === operation && next.data.status === "running"
      && next.data.resultItems?.some(item => item.seedanceDraft?.receiptId === receiptId) ? next : null;
  };
  try {
    const result = await complete({ receiptId, resolution, ...workflowContextPayload(workflowContext), nodeId: node.id, nodeTitle: node.data.title });
    if (current()) update({ ...finishedSeedanceDraftState(current().data, receiptId, normalizeVideoGenerationResult(result, 0)),
      status: "complete", seedanceFinishing: "", error: "" });
    return { status: "complete" };
  } catch (error) {
    if (current()) update({ status: "error", seedanceFinishing: "", error: error.message });
    return { status: "error", error };
  }
}
