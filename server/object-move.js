import path from "node:path";
import { readFile, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { writeJsonAtomic } from "./json-store.js";
import { raster, readLayerDownload } from "./image-layers.js";
import { applyLayerAdjustments } from "./image-layer-adjustments.js";
import { applyLayerMask, readLayerMask } from "./image-layer-mask.js";
import { createSingleSubmissionFalClient } from "./fal-single-submission.js";
import { managedLayerUrl } from "../src/imageLayers.js";
import { rasterSourceAppearance } from "../src/rasterLayerAdjustments.js";
import { objectAt, objectMapPixelLimit, objectCountLimit } from "../src/rasterObjectSelection.js";
import { objectMoveEndpoint as endpoint, objectMovePrompt, objectMoveIds } from "../src/rasterObjectMove.js";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const hash = value => createHash("sha256").update(value).digest("hex");
const uuid = value => typeof value === "string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const contextKeys = ["projectId", "projectName", "workflowName", "workflowPackageId", "workflowPackagePath", "nodeId", "nodeTitle"];
const publicJob = job => ({ requestId: job.id, status: job.status, request: job.request, result: job.result, error: job.error || "", noSubmission: job.noSubmission === true });

export function validateObjectMove(body) {
  const ids = objectMoveIds(body);
  if (!managedLayerUrl(body.sourceUrl) || body.sourceUrl.length > 4096 || !uuid(body.analysisRequestId) ||
    body.objectIds !== undefined && (body.objectId !== undefined || !Array.isArray(body.objectIds)) ||
    !Array.isArray(ids) || !ids.length || ids.length > objectCountLimit || new Set(ids).size !== ids.length ||
    ids.some(id => !Number.isInteger(id) || id < 1 || id > objectCountLimit))
    throw fail("Choose a detected object in a saved image.");
  if (![body.dx, body.dy].every(value => Number.isInteger(value) && Math.abs(value) <= 8192) || !body.dx && !body.dy) throw fail("Drag the object to a new position first.");
  if (body.maskUrl !== undefined && !managedLayerUrl(body.maskUrl) || body.maskEnabled !== undefined && (typeof body.maskEnabled !== "boolean" || !body.maskUrl)) throw fail("Invalid source layer mask.");
  const sourceAppearance = body.sourceAppearance === undefined ? undefined : rasterSourceAppearance(body.sourceAppearance);
  return { sourceUrl: body.sourceUrl, ...(sourceAppearance ? { sourceAppearance } : {}), ...(body.maskUrl ? { maskUrl: body.maskUrl, maskEnabled: body.maskEnabled !== false } : {}),
    // Preserve legacy request fingerprints so single-object receipts remain idempotent.
    analysisRequestId: body.analysisRequestId, ...(body.objectIds !== undefined ? { objectIds: [...ids].sort((a, b) => a - b) } : { objectId: body.objectId }), dx: body.dx, dy: body.dy };
}

export async function prepareObjectMove(source, mapBuffer, mapInfo, request) {
  const mapMeta = await sharp(mapBuffer, { limitInputPixels: objectMapPixelLimit }).metadata();
  if (mapMeta.format !== "png" || mapMeta.width !== mapInfo.width || mapMeta.height !== mapInfo.height || source.width !== mapInfo.sourceWidth || source.height !== mapInfo.sourceHeight)
    throw fail("The object map does not match the current image.");
  const map = { width: mapMeta.width, height: mapMeta.height, ids: await sharp(mapBuffer).greyscale().raw().toBuffer() };
  const { width, height } = source, data = await sharp(source.buffer).ensureAlpha().raw().toBuffer(), cutout = Buffer.alloc(data.length), overlay = Buffer.alloc(data.length);
  const selected = new Set(objectMoveIds(request)), visible = new Set();
  const bounds = { left: width, top: height, right: 0, bottom: 0 }; let transparent = false;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    transparent ||= data[i + 3] < 255;
    const id = objectAt(map, { x: x + .5, y: y + .5 }, width, height);
    if (!data[i + 3] || !selected.has(id)) continue;
    visible.add(id);
    bounds.left = Math.min(bounds.left, x); bounds.top = Math.min(bounds.top, y); bounds.right = Math.max(bounds.right, x + 1); bounds.bottom = Math.max(bounds.bottom, y + 1);
    data.copy(cutout, i, i, i + 4); overlay[i] = 56; overlay[i + 1] = 214; overlay[i + 2] = 232; overlay[i + 3] = 150;
  }
  if (visible.size !== selected.size || !visible.size) throw fail("A selected object has no visible pixels in this layer.");
  const { dx, dy } = request;
  if (bounds.left + dx < 0 || bounds.top + dy < 0 || bounds.right + dx > width || bounds.bottom + dy > height) throw fail("Keep the moved object inside the image bounds.");
  for (let y = bounds.top; y < bounds.bottom; y++) for (let x = bounds.left; x < bounds.right; x++) {
    if (!cutout[(y * width + x) * 4 + 3]) continue;
    const i = ((y + dy) * width + x + dx) * 4; overlay[i] = 235; overlay[i + 1] = 72; overlay[i + 2] = 190; overlay[i + 3] = 170;
  }
  const raw = { width, height, channels: 4 };
  return { guide: await sharp(source.buffer).composite([{ input: overlay, raw }]).png().toBuffer(),
    cutout: await sharp(cutout, { raw }).extract({ left: bounds.left, top: bounds.top, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top }).png().toBuffer(),
    bounds, transparent, prompt: objectMovePrompt({ width, height, bounds, dx, dy, transparent, count: selected.size }) };
}

export function createObjectMoveService({ directory, getKey, resolveAsset, createTarget, selectionFor, recordHistory,
  charge = async () => null, readGenerated = readLayerDownload, readReceipt = readFile,
  clientFor = key => createSingleSubmissionFalClient({ credentials: key, endpoint, model: "Move Object" }),
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), waitLimitMs = 20 * 60 * 1000 }) {
  const active = new Map(), reservations = new Map();
  const file = id => { if (!uuid(id)) throw fail("Invalid Move Object request ID."); return path.join(directory, `${id}.json`); };
  const write = job => writeJsonAtomic(file(job.id), job, { mode: 0o600 });
  const read = async id => { try { return JSON.parse(await readReceipt(file(id), "utf8")); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
  async function local(url) {
    const { filePath } = await resolveAsset(url);
    if ((await stat(filePath)).size > 32 * 1024 * 1024) throw fail("Move Object accepts images within 32 MB.");
    return readFile(filePath);
  }
  async function save(context, buffer, kind) { const target = await createTarget(context, kind, ".png"); await writeFile(target.filePath, buffer, { flag: "wx" }); return target.publicPath; }
  const history = (job, status) => recordHistory({ id: job.id, createdAt: job.createdAt, mediaType: "image", provider: "Fal", modelName: "Nano Banana 3", endpoint,
    requestId: job.providerId, mode: "Move Object", prompt: job.prompt,
    project: { id: job.context.projectId, name: job.context.projectName }, node: { id: job.context.nodeId, title: job.context.nodeTitle || "Image Editor" },
    settings: { ...job.request, resolution: "2K", thinking_level: "high" },
    cost: job.charge || { amountUsd: null, currency: "USD", pricingBasis: "Variable token usage; settled Fal charge when available" },
    status, localImage: job.result?.url, error: status === "completed" ? undefined : job.error });
  function launch(job, key, prepared) {
    const task = (async () => {
      try {
        const client = clientFor(key);
        if (prepared) {
          const image_urls = [];
          for (const [name, buffer] of [["original", prepared.source.buffer], ["placement-guide", prepared.guide], ["identity-cutout", prepared.cutout]])
            image_urls.push(await client.storage.upload(new File([buffer], `${name}.png`, { type: "image/png" })));
          job.status = "submitting"; job.attempted = true; await write(job);
          // No silhouette-only mask: old/new cast shadows can extend far outside the object's outline.
          const submitted = await client.queue.submit(endpoint, { abortSignal: AbortSignal.timeout(120000), input: { image_urls, prompt: job.prompt, num_images: 1, resolution: "2K", aspect_ratio: "auto", output_format: "png", thinking_level: "high",
            background: job.transparent ? "transparent" : "opaque", limit_generations: true, sync_mode: false } });
          if (!submitted?.request_id) throw fail("Fal did not confirm the request ID. Check Fal History before generating again.");
          job.providerId = submitted.request_id; job.status = "running"; await write(job);
        }
        if (!job.remote && !job.result) {
          const deadline = Date.now() + waitLimitMs;
          while (true) {
            const status = await client.queue.status(endpoint, { requestId: job.providerId, logs: false, abortSignal: AbortSignal.timeout(60000) });
            if (["FAILED", "CANCELLED", "CANCELED"].includes(status.status)) { job.status = "failed"; job.error = "Fal reported that the move failed. Your original layer is unchanged."; await history(job, "failed"); await write(job); return; }
            if (status.status === "COMPLETED") break;
            if (Date.now() >= deadline) throw fail("Waiting timed out. Check this request to resume without generating again.");
            await sleep(2000);
          }
          const response = await client.queue.result(endpoint, { requestId: job.providerId, abortSignal: AbortSignal.timeout(60000) });
          if (!response.data?.images?.[0]?.url) throw fail("Fal completed without a usable image. Check Fal History.");
          job.remote = response.data.images[0].url; job.status = "saving"; await write(job);
        }
        if (!job.result) {
          const downloaded = await readGenerated(job.remote);
          let result;
          try {
            result = await raster(downloaded);
            if (Math.abs(result.width / result.height / (job.width / job.height) - 1) > .005) throw fail("The generated image changed the framing.");
          } catch (error) {
            job.status = "failed"; job.error = `The completed move could not be used. ${error.message} Your original is unchanged. Review Fal History before generating again.`;
            await history(job, "failed"); await write(job); return;
          }
          const buffer = await sharp(result.buffer).resize(job.width, job.height, { fit: "fill" }).ensureAlpha().png().toBuffer();
          const url = await save(job.context, buffer, "object-move");
          const { sourceUrl, sourceAppearance, maskUrl, maskEnabled } = job.request;
          job.result = { url, alphaUrl: url, type: "image", width: job.width, height: job.height, label: "Object Move", model: "Nano Banana 3",
            source: { sourceUrl, ...(sourceAppearance ? { sourceAppearance } : {}), ...(maskUrl ? { maskUrl, maskEnabled } : {}) } }; await write(job);
        }
        if (!job.charge && key && hash(key) === job.credential) job.charge = await charge(job.providerId, endpoint, key).catch(() => null);
        await history(job, "completed"); job.status = "completed"; job.error = ""; await write(job);
      } catch (e) {
        job.noSubmission = !job.attempted; job.status = job.noSubmission ? "failed" : "uncertain";
        job.error = job.noSubmission ? `No paid move was submitted. ${e.message}` : `${job.remote ? "The move completed, but saving needs attention." : "The move could not confirm completion."} Check this request without generating again. ${e.message}`;
        if (job.attempted) await history(job, job.status).catch(() => {});
        await write(job).catch(() => {});
      } finally { active.delete(job.id); }
    })(); active.set(job.id, task);
  }
  return {
    async start(body = {}) {
      file(body.requestId); const request = validateObjectMove(body);
      const context = Object.fromEntries(contextKeys.map(k => [k, String(body[k] || "").slice(0, k.endsWith("Path") ? 4096 : 200)]));
      const digest = hash(JSON.stringify({ request, context }));
      if (reservations.has(body.requestId)) { const entry = reservations.get(body.requestId); if (entry.digest !== digest) throw fail("This move request belongs to different settings.", 409); return entry.task; }
      const task = (async () => {
        const existing = await read(body.requestId);
        if (existing) { if (existing.digest !== digest) throw fail("This move request belongs to different settings.", 409); return publicJob(existing); }
        if (active.size >= 2) throw fail("Two object moves are already running. Wait for one to finish.", 429);
        active.set(body.requestId, null);
        try {
          const key = String(getKey() || "").trim(); if (!key) throw fail("Enable Fal in Settings for Move Object. No paid move was submitted.");
          const map = await selectionFor({ ...request, ...context });
          if (!objectMoveIds(request).every(id => map.objects.some(object => object.id === id))) throw fail("Choose an object from this image's analysis.");
          let source = await raster(await local(request.sourceUrl));
          if (source.width * source.height > 24000000) throw fail("Move Object supports images up to 24 megapixels.");
          source = await applyLayerAdjustments(source, request.sourceAppearance);
          if (request.maskUrl && request.maskEnabled) source = await applyLayerMask(source, await readLayerMask(await local(request.maskUrl), source));
          const prepared = { ...await prepareObjectMove(source, await local(map.url), map, request), source };
          if ([source.buffer, prepared.guide, prepared.cutout].some(buffer => buffer.length > 32 * 1024 * 1024)) throw fail("This move's references exceed the 32 MB limit.");
          const job = { id: body.requestId, digest, credential: hash(key), request, context, width: source.width, height: source.height, transparent: prepared.transparent,
            prompt: prepared.prompt, createdAt: new Date().toISOString(), status: "preparing" };
          await write(job); launch(job, key, prepared); return publicJob(job);
        } catch (e) { active.delete(body.requestId); throw e; }
      })(); reservations.set(body.requestId, { digest, task });
      try { return await task; } finally { reservations.delete(body.requestId); }
    },
    async inspect(id, { resume = false } = {}) {
      const observedTask = active.get(id);
      let job = await read(id);
      // A finishing task may replace the receipt while this poll reads its previous version.
      if (observedTask && active.get(id) !== observedTask) job = await read(id);
      if (!job) throw fail("This move is not confirmed. Check Fal History before generating again.", 404);
      if (!active.has(id) && !["completed", "failed"].includes(job.status)) {
        if (!resume || (!job.providerId && !job.remote)) return { ...publicJob(job), status: "uncertain", error: job.error || "Waiting was interrupted. Check the existing move; it will not be resubmitted." };
        const key = String(getKey() || "").trim(); if (!job.remote && hash(key) !== job.credential) throw fail("Restore the original Fal key to check this move.", 409);
        if (active.size >= 2) throw fail("Two moves are running. Check again when one finishes.", 429);
        active.set(id, null); job.status = job.remote ? "saving" : "running";
        try { await write(job); launch(job, key); } catch (e) { active.delete(id); throw e; }
      }
      return publicJob(job);
    }
  };
}

export function registerObjectMoveRoutes(app, { service, limiter, sendError }) {
  app.post("/api/node/object-move", limiter, async (req, res) => {
    try { res.status(202).json(await service.start(req.body)); }
    catch (e) { if (e.status !== 409) e.noSubmission = true; sendError(res, e, "Move Object could not start."); }
  });
  app.get("/api/node/object-move/:id", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try { res.json(await service.inspect(req.params.id, { resume: req.query.resume === "true" })); }
    catch (e) { sendError(res, e, "Could not check Move Object. No new generation was submitted."); }
  });
}
