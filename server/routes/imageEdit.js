import multer from "multer";
import { buildImageEditPrompt, imageEditModels, maxImageEditArrowTips } from "../../src/imageEdit.js";
import { ideogramImageEditModel, ideogramImageEditCost, validateIdeogramImageEditRequest } from "../../src/ideogramImageEdit.js";
import { createHash, randomUUID } from "node:crypto";
import { prepareImageEdit, finishImageEdit } from "../image-edit.js";
import { raster } from "../image-layers.js";
import { applyLayerAdjustments } from "../image-layer-adjustments.js";
import { rasterSourceAppearance } from "../../src/rasterLayerAdjustments.js";
import { openAiImage26Cost, openAiImage26Models, openAiImage26QualityOptions, openAiImage26PlanningOptions, migrateOpenAiImageModel } from "../../src/openAiImage26.js";
import { migrateNanoBananaModel, isNanoBanana3Model, nanoBanana3Cost, nanoBanana3EditResolutions, nanoBanana3ThinkingDefault, nanoBanana3ThinkingLevels } from "../../src/nanoBanana3.js";

export function registerImageEditRoutes(app, { limiter, hasFal, getProvider, readSource, generate, readGenerated = readImageEditResult, save, recordHistory, sendError }) {
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 24 * 1024 * 1024, files: 2, fields: 18, fieldSize: 100000 } });
  const jobs = new Map();
  app.post("/api/node/edit-image", limiter, upload.fields([{ name: "drawing", maxCount: 1 }, { name: "selection", maxCount: 1 }]), async (req, res) => {
    try {
      const { sourceUrl, requestId, prompt = "", mode = "edit", quality: requestedQuality = "high", model: requestedModel = openAiImage26Models.sunburst, editPrecision = "regular", resolution = "2K" } = req.body;
      const model = migrateNanoBananaModel(migrateOpenAiImageModel(requestedModel));
      const quality = requestedQuality;
      const ideogram = model === ideogramImageEditModel;
      const nano3 = isNanoBanana3Model(model);
      if (req.body.preserveAlpha !== undefined && !["true", "false"].includes(req.body.preserveAlpha)) throw Object.assign(new Error("Invalid layer transparency option."), { status: 400 });
      const preserveAlpha = req.body.preserveAlpha === "true";
      const layerMaskOnly = req.body.selectionSource === "layerMask";
      if (req.body.selectionSource !== undefined && (!layerMaskOnly || !preserveAlpha || mode === "remove" || !req.files?.selection?.[0]))
        throw Object.assign(new Error("Invalid layer mask selection."), { status: 400 });
      let arrowTips = [];
      if (req.body.arrowTips !== undefined) {
        try { arrowTips = JSON.parse(req.body.arrowTips); } catch { arrowTips = null; }
        if (!preserveAlpha || mode !== "edit" || !req.files?.drawing?.[0] || !Array.isArray(arrowTips) || arrowTips.length > maxImageEditArrowTips ||
            !arrowTips.every(tip => [tip?.x, tip?.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)))
          throw Object.assign(new Error("Invalid layer edit arrow locations."), { status: 400 });
      }
      let sourceAppearance;
      if (req.body.sourceAppearance !== undefined) {
        if (!preserveAlpha) throw Object.assign(new Error("Image adjustments require a layer edit."), { status: 400 });
        try { sourceAppearance = rasterSourceAppearance(JSON.parse(req.body.sourceAppearance)); }
        catch { throw Object.assign(new Error("Invalid layer image adjustments."), { status: 400 }); }
      }
      if (preserveAlpha && req.body.blank === "true") throw Object.assign(new Error("Layer edits cannot use a blank canvas."), { status: 400 });
      if (!imageEditModels.includes(model)) throw Object.assign(new Error("Choose Ideogram 4.5, Nano Banana 3 or Image 2.6 Sunburst for image editing."), { status: 400 });
      // getProvider applies global precedence; an unsupported selected provider returns "".
      const provider = getProvider ? getProvider() : hasFal?.() ? "fal" : "";
      if (ideogram && provider !== "fal") throw Object.assign(new Error("Enable Fal in Settings for Ideogram 4.5 image editing. This model is not supported through Krea or Atlas Cloud in the editor."), { status: 400 });
      const kreaNano3 = nano3 && provider === "krea";
      if (nano3 && provider !== "fal" && !kreaNano3) throw Object.assign(new Error(`Enable Fal or Krea in Settings for ${model} in Draw and Edit. Atlas Cloud is not supported for this model in the editor.`), { status: 400 });
      if (provider !== "fal" && !kreaNano3) throw Object.assign(new Error("Enable Fal in Settings for Image 2.6 in Draw and Edit. Krea does not accept edit masks for this model; Atlas Cloud image generation is available in the Image Model node, not this editor."), { status: 400 });
      if (!/^[a-z0-9-]{16,80}$/i.test(requestId || "")) throw Object.assign(new Error("An edit request ID is required."), { status: 400 });
      if (ideogram) {
        const submittedPrompt = (() => {
          try { return buildImageEditPrompt({ prompt, mode, model, preserveAlpha, arrowTips, blank: req.body.blank === "true", hasDrawing: Boolean(req.files?.drawing?.[0]), hasSelection: !layerMaskOnly && Boolean(req.files?.selection?.[0]) }); }
          catch (error) { throw Object.assign(error, { status: 400 }); }
        })();
        validateIdeogramImageEditRequest({ prompt: submittedPrompt, quality, editPrecision });
      }
      if (nano3 && !nanoBanana3EditResolutions.includes(resolution)) throw Object.assign(new Error(`${model} editing supports 1K, 2K, or 4K resolution.`), { status: 400 });
      if (nano3 && !nanoBanana3ThinkingLevels.includes(req.body.thinkingLevel ?? nanoBanana3ThinkingDefault)) throw Object.assign(new Error("Choose Minimal, Medium or High thinking."), { status: 400 });
      if (!ideogram && !nano3 && !openAiImage26QualityOptions.includes(quality)) throw Object.assign(new Error("Choose a valid image quality."), { status: 400 });
      if (!ideogram && !nano3 && !openAiImage26PlanningOptions.includes(req.body.planningEffort ?? "high")) throw Object.assign(new Error("Choose Low, Medium or High planning effort."), { status: 400 });
      const key = `${req.body.projectId || ""}:${requestId}`;
      const hash = createHash("sha256").update(JSON.stringify(Object.entries(req.body).sort(([a], [b]) => a.localeCompare(b))));
      for (const name of ["drawing", "selection"]) hash.update(name).update(req.files?.[name]?.[0]?.buffer || "");
      const fingerprint = hash.digest("hex");
      for (const [id, job] of jobs) if (job.finished && Date.now() - job.finished > 3600000) jobs.delete(id);
      if (!jobs.has(key)) {
        if (jobs.size >= 100) throw Object.assign(new Error("The image editor is busy. Try again later."), { status: 429 });
        const job = { fingerprint };
        job.promise = run(req, { sourceUrl, prompt, mode, quality, provider, model, editPrecision, resolution, sourceAppearance, arrowTips, layerMaskOnly }).finally(() => { job.finished = Date.now(); });
        jobs.set(key, job);
      }
      if (jobs.get(key).fingerprint !== fingerprint) throw Object.assign(new Error("This edit request ID has already been used for a different edit."), { status: 409 });
      res.json(await jobs.get(key).promise);
    } catch (error) { sendError(res, error, "Image edit failed."); }
  });

  async function run(req, { sourceUrl, prompt, mode, quality, provider, model, editPrecision, resolution, sourceAppearance, arrowTips, layerMaskOnly }) {
    const nano3 = isNanoBanana3Model(model);
    let source = await readSource(sourceUrl);
    if (sourceAppearance) source = await applyLayerAdjustments(await raster(source.buffer), sourceAppearance);
    const prepared = await prepareImageEdit({ source: source.buffer, drawing: req.files?.drawing?.[0]?.buffer,
      selection: req.files?.selection?.[0]?.buffer, prompt, mode, model, arrowTips, layerMaskOnly, blank: req.body.blank === "true", preserveAlpha: req.body.preserveAlpha === "true" })
      .catch((error) => { throw Object.assign(error, { status: 400 }); });
    let generation;
    let generationProvider = provider === "krea" ? "Krea" : provider === "atlas" ? "Atlas Cloud" : "fal.ai";
    try {
      generation = await generate({ provider, model, ...(nano3 ? { resolution } : { quality }), ...(model === ideogramImageEditModel ? { editPrecision } : !nano3 ? { planningEffort: req.body.planningEffort ?? "high" } : {}), size: `${prepared.size.width}x${prepared.size.height}`, prompt: prepared.submittedPrompt,
        images: prepared.images, mask: prepared.mask, ...(nano3 ? { thinkingLevel: req.body.thinkingLevel ?? nanoBanana3ThinkingDefault } : {}) });
      generationProvider = generation.provider || generationProvider;
      const bytes = await finishImageEdit(prepared, await readGenerated(generation.remoteImage.url));
      const output = await save(req, bytes);
      const costOptions = { model, provider: generationProvider, endpoint: generation.endpoint, quality, editPrecision, size: `${prepared.size.width}x${prepared.size.height}` };
      const cost = generation.cost ?? (nano3 ? { ...nanoBanana3Cost({ provider, endpoint: generation.endpoint, resolution, referenceCount: prepared.images.length, thinkingLevel: req.body.thinkingLevel }), provider: generationProvider }
        : model === ideogramImageEditModel ? ideogramImageEditCost(costOptions) : openAiImage26Cost(costOptions));
      const modelSettings = nano3 ? { resolution, thinkingLevel: req.body.thinkingLevel ?? nanoBanana3ThinkingDefault } : model === ideogramImageEditModel ? { editPrecision, ...(Number.isInteger(generation.seed) ? { seed: generation.seed } : {}) } : { planningEffort: req.body.planningEffort ?? "high" };
      const item = { url: output.url, thumbnailUrl: output.thumbnailUrl, fileName: output.fileName, type: "image", mimeType: "image/png",
        label: prepared.preserveAlpha ? "Layer Edit" : "Image Edit", model, ...modelSettings, provider: generationProvider, sourceUrl, width: prepared.width, height: prepared.height, cost,
        ...(prepared.preserveAlpha ? { preserveAlpha: true, alphaUrl: output.url, editMethod: mode } : {}), ...(sourceAppearance ? { sourceAppearance } : {}) };
      let warning = "";
      try {
        await recordHistory({ id: randomUUID(), createdAt: new Date().toISOString(), mediaType: "image", provider: generationProvider, modelName: model,
          endpoint: generation.endpoint, mode: prepared.preserveAlpha ? "Layer Edit" : `Image Edit: ${mode}`, prompt, submittedPrompt: prepared.submittedPrompt,
          project: { id: req.body.projectId || "node-workspace", name: req.body.projectName || "Node workspace" },
          node: { id: req.body.nodeId, title: req.body.nodeTitle || "Image Edit" },
          settings: { ...(!nano3 ? { quality } : {}), ...modelSettings, sourceUrl, ...(sourceAppearance ? { sourceAppearance } : {}), maskedEdit: Boolean(prepared.mask), ...(prepared.preserveAlpha ? { preserveAlpha: true, editMethod: mode } : {}), blank: req.body.blank === "true", imageSize: `${prepared.size.width}x${prepared.size.height}` },
          localImage: item.url, localThumbnail: item.thumbnailUrl, outputFileName: item.fileName, cost });
      } catch { warning = "Image saved, but this run could not be added to History."; }
      return { item, warning };
    } catch (error) {
      if (generation) throw Object.assign(new Error(`The model completed the edit, but NewtNode could not save it. Check ${generationProvider === "fal.ai" ? "Fal" : generationProvider} history before rerunning. ${error.message}`), { status: 502 });
      throw error;
    }
  }
}

async function readImageEditResult(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok || !response.body) throw new Error("Could not download the generated edit.");
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 48 * 1024 * 1024) throw new Error("The generated edit exceeds the download size limit.");
      chunks.push(Buffer.from(value));
    }
  } finally { await reader.cancel().catch(() => {}); }
  return Buffer.concat(chunks);
}
