import { nodeApi } from "../api/newtApi.js";
import { repeatedCastingDescription } from "../exploreArtDirection.js";
import { workflowContextPayload } from "../workflowContext.js";
import { normalizeExploreData, exploreModelPlan, exploreRequest, exploreDirectionRequest, validateExplorePlan,
  exploreImagePrompt, exploreSelectionPatch, exploreMaxDirections, exploreSourcePrompt, exploreResumeItems, approveExploreDraft, editedExploreDirection,
  validateExploreEdits, exploreVariationLevel } from "../explore.js";
import { appendedNodeResultState } from "../nodeRunner.js";
import { runImageModelGeneration } from "./mediaModels.js";

export async function runExploreGeneration({ node, prompt, references, style, camera, workflowContext,
  update, shouldStop = () => false, confirmNewBatch = false, plan = nodeApi.planExplore, generate = runImageModelGeneration }) {
  const data = normalizeExploreData(node.data);
  const action = node.data.exploreAction || "explore";
  const parents = (node.data.exploreParentIndexes || []).map(index => data.resultItems[index]).filter(Boolean);
  let queue = data.exploreQueue.map(item => ({ ...item }));
  let directions = [...data.exploreDirections];
  let results = [...data.resultItems];
  let warning = "";
  const initialCount = results.length;
  const resuming = action === "retry" || action === "unsent";
  if (resuming && queue.length > exploreMaxDirections) throw new Error(`Explore supports resuming batches of up to ${exploreMaxDirections} images.`);
  const interrupted = queue.some(item => item.status === "uncertain");
  if (queue.some(item => item.status === "running") || (interrupted && action !== "unsent" && (resuming || !confirmNewBatch))) {
    throw new Error("Check interrupted requests in History and with the provider first. Explore will not automatically repeat them.");
  }
  if (action === "unsent" && !interrupted) throw new Error("The interrupted batch is no longer available.");
  if (action === "render") {
    queue = approveExploreDraft(queue);
    directions.push(...queue.map(item => item.direction));
    update({ exploreDirections: directions, exploreQueue: queue, exploreProgress: "" });
  } else if (queue.some(item => item.status === "draft")) {
    throw new Error("Review or discard the current prompts before starting another run.");
  } else if (!resuming) {
    // Only an explicit More Like This count can repeat a direction, never a legacy multiplier.
    const variations = action === "more" ? data.exploreMoreCount ?? 1 : 1;
    if (!Number.isInteger(variations) || variations < 1 || variations > exploreMaxDirections) {
      throw new Error(`Choose between 1 and ${exploreMaxDirections} generations for More Like This.`);
    }
    const { models, assignments } = exploreModelPlan(data, action === "explore" ? null : parents[0]);
    if (action === "explore" && models.length > data.directionCount) {
      throw new Error(`Choose at least ${models.length} directions or select fewer image models.`);
    }
    const branching = action !== "explore";
    const edited = action === "edit" ? editedExploreDirection(parents[0]?.direction || { name: parents[0]?.label }, data.exploreEditedPrompt) : null;
    const source = branching && !data.exploreUseCurrentBrief && exploreSourcePrompt(parents[0]);
    const request = exploreRequest({ data, prompt: edited?.prompt || source || prompt, references, style, camera, action, parents, note: branching ? data.exploreNote : "" });
    if (branching) {
      // Do not ask for novelty against unrelated batches when developing a specific result.
      request.previousDirections = [];
      if (action === "combine") request.parents.forEach((parent, index) => {
        parent.label = `Direction ${index ? "B" : "A"}: ${parent.label}`;
      });
    }
    const submitPlan = extra => plan({ ...request, ...extra, ...workflowContextPayload(workflowContext), nodeId: node.id, nodeTitle: data.title });
    let planned;
    if (edited) {
      planned = [edited];
    } else if (action === "more") {
      if (!parents[0]?.direction?.prompt) throw new Error("This result has no saved direction. Start a new exploration.");
      planned = [parents[0].direction];
    } else {
      update({ exploreProgress: request.batchDirection ? "Planning batch prompts..." : "Developing art directions..." });
      const response = await submitPlan();
      planned = validateExplorePlan(response, request.count).directions;
      warning = response.warning || "";
    }
    const batchId = crypto.randomUUID();
    planned = planned.map((direction, index) => ({ ...direction, id: `${batchId}:${index}`, parentUrls: parents.map(item => item.url) }));
    const repeated = request.casting && repeatedCastingDescription(request.prompt, planned);
    if (repeated) {
      warning = ["Directions " + repeated.join(" and ") + " repeat the same facial details. Review the prompts before generating images.", warning].filter(Boolean).join(" ");
    }
    const reviewing = (data.reviewPrompts || repeated) && !edited && action !== "more";
    const strength = action === "more" ? exploreVariationLevel(data.exploreVariationStrength).strength : 0;
    let tweaks = [];
    if (strength) {
      const parent = parents[0];
      // The generated direction describes the old result, not a user constraint.
      // Keep the original brief through successive variations of a variation.
      // A directed brief may list other scenes. Use the selected image, not the whole list.
      request.variationBrief = parent.direction.userEdited || data.exploreUseCurrentBrief ? request.prompt
        : parent.exploreBatchDirection ? ""
        : parent.exploreBrief && parent.exploreBrief !== parent.direction.prompt ? parent.exploreBrief : "";
      request.variationStrength = strength;
      const previousVariations = results.filter(item => item.exploreRevision?.action === "more" && item.direction?.parentUrls?.[0] === parent.url)
        .map(item => item.exploreRevision.note).filter(Boolean).slice(-exploreMaxDirections);
      update({ exploreProgress: "Developing variations..." });
      const response = await submitPlan({ count: variations, previousVariations });
      tweaks = validateExploreEdits(response, variations).edits;
      warning = response.warning || "";
      request.smartVariation = true;
    }
    queue = planned.flatMap((direction, index) => {
      const resolved = exploreDirectionRequest(request, index);
      if (["more", "refine", "combine", "edit"].includes(action)) resolved.focusedRevision = true;
      return Array.from({ length: variations }, (_, variation) => ({
        id: `${direction.id}:${variation}`, direction, variation, status: reviewing ? "draft" : "pending",
        request: tweaks[variation] ? { ...resolved, slightVariation: tweaks[variation] } : resolved,
        settings: { model: assignments[index], resolution: data.resolution, aspectRatio: data.aspectRatio, quality: data.quality, background: data.background,
          styleFamily: resolved.styleFamily, gradePreset: resolved.gradePreset, exploreMode: resolved.exploreMode,
          ...(resolved.contrastBrief ? { contrastBrief: resolved.contrastBrief } : {}) }
      }));
    });
    if (reviewing) {
      update({ status: "paused", exploreQueue: queue, exploreProgress: "", exploreAction: "", exploreStopRequested: false, error: warning });
      // Block downstream Run All until the user explicitly approves the prompts.
      return { status: "error", error: new Error("Explore is waiting for prompt review.") };
    }
    directions.push(...planned);
    update({ exploreDirections: directions, exploreQueue: queue });
  }
  const eligible = exploreResumeItems(queue, action);
  if (!eligible.length) throw new Error("No unfinished images are safe to resume. An interrupted request must be checked in History and with the provider before starting another run.");
  let completed = 0;
  for (const item of eligible) {
    if (shouldStop()) break;
    item.status = "running";
    item.error = "";
    update({ exploreQueue: queue.map(value => ({ ...value })), exploreProgress: `Generating ${completed + 1} of ${eligible.length}: ${item.direction.name} (${item.settings.model})` });
    try {
      const imagePromptItems = [...item.request.references, ...item.request.parents.map(parent => ({ ...parent, role: "direction" }))]
        .map((reference, index) => ({ url: reference.url, label: `${index + 1}. ${reference.role}: ${reference.label || "reference"}` }));
      const imagePrompt = exploreImagePrompt(item.request, item.direction, item.variation);
      const generated = await generate({ node: { ...node, data: { ...data, ...item.settings } },
        prompt: imagePrompt, aspectRatio: item.settings.aspectRatio,
        imagePromptItems, workflowContext, index: queue.indexOf(item) });
      if (!Array.isArray(generated) || !generated.length || generated.some(result => !result?.url)) throw new Error("The provider returned no usable image. Check provider History before rerunning.");
      const hasVariations = queue.some(other => other.direction.id === item.direction.id && other.variation > 0);
      const newItems = generated.map(result => ({ ...result, label: `${item.direction.name}${hasVariations ? ` ${item.variation + 1}` : ""}`,
        direction: item.direction, exploreQueueId: item.id, prompt: imagePrompt, exploreBrief: item.request.variationBrief ?? item.request.prompt,
        ...(item.request.batchDirection ? { exploreBatchDirection: item.request.batchDirection } : {}),
        exploreRevision: item.request.action === "explore" ? undefined : { action: item.request.action, note: item.request.slightVariation || item.request.note },
        exploreSettings: item.settings }));
      results = appendedNodeResultState(results, newItems, "image").resultItems;
      item.status = "complete";
      update({ resultItems: results, ...exploreSelectionPatch({ resultItems: results }, initialCount), exploreQueue: queue.map(value => ({ ...value })) });
    } catch (error) {
      item.error = error.message;
      item.status = /interrupted|may still|check.*history|no usable image|submission could not be confirmed|fetch failed|failed to fetch/i.test(error.message) ? "uncertain" : "failed";
      update({ exploreQueue: queue.map(value => ({ ...value })) });
      if (item.status === "uncertain") break;
    }
    completed++;
  }
  const failures = queue.filter(item => ["failed", "uncertain"].includes(item.status));
  const remaining = queue.filter(item => item.status === "pending").length;
  const succeeded = results.length - initialCount;
  const error = [warning, failures.find(item => eligible.includes(item))?.error || failures[0]?.error,
    remaining ? `${remaining} ${remaining === 1 ? "image remains" : "images remain"} unsubmitted.` : ""].filter(Boolean).join(" ");
  update({ status: failures.length ? "error" : remaining ? "paused" : "complete", error,
    exploreProgress: `${succeeded} new image${succeeded === 1 ? "" : "s"} complete${remaining ? `; ${remaining} remaining` : ""}.`,
    exploreAction: "", exploreStopRequested: false, exploreQueue: queue.map(item => ({ ...item })) });
  return { status: failures.length || remaining ? "error" : "complete", error: failures.length || remaining ? new Error(error) : undefined };
}
