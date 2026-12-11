import path from "node:path";
import { readFile, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { writeJsonAtomic } from "./json-store.js";
import { readLayerDownload, raster } from "./image-layers.js";
import { createSingleSubmissionFalClient } from "./fal-single-submission.js";
import { objectSelectEndpoint as endpoint, objectSelectInput, objectMapPixelLimit, objectCountLimit } from "../src/rasterObjectSelection.js";
import { managedLayerUrl } from "../src/imageLayers.js";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const hash = value => createHash("sha256").update(value).digest("hex");
const publicJob = job => ({ requestId: job.id, status: job.status, result: job.result, error: job.error || "", noSubmission: job.noSubmission === true });

// Decode the provider's flat-color map, never infer a mask from a generated cutout.
// libimagequant removes tiny antialias color variations; nearby palette entries share an ID.
export async function decodeObjectMap(buffer, source) {
  if (!Buffer.isBuffer(buffer) || buffer.length > 32 * 1024 * 1024) throw fail("The object map exceeds the file size limit.");
  const options = { limitInputPixels: objectMapPixelLimit, failOn: "error" };
  const meta = await sharp(buffer, options).metadata();
  if (meta.format !== "png" || (meta.pages || 1) !== 1 || !meta.width || !meta.height) throw fail("Object Select requires a lossless PNG map.");
  const width = meta.width, height = meta.height;
  if (Math.abs(width / height / (source.width / source.height) - 1) > .005) throw fail("The object map does not match the image framing. No mask was applied.");
  const original = await sharp(buffer, options).removeAlpha().toColourspace("srgb").raw().toBuffer();
  const quantized = await sharp(buffer, options).removeAlpha().png({ palette: true, colours: 64, dither: 0 }).toBuffer();
  const pixels = await sharp(quantized, options).removeAlpha().toColourspace("srgb").raw().toBuffer();
  const counts = new Map(); let error = 0;
  const colorAt = (data, i) => data[i] * 65536 + data[i + 1] * 256 + data[i + 2];
  const rgb = color => [color >> 16, color >> 8 & 255, color & 255];
  for (let i = 0; i < pixels.length; i += 3) {
    const color = colorAt(pixels, i); counts.set(color, (counts.get(color) || 0) + 1);
    for (let c = 0; c < 3; c++) error += (pixels[i + c] - original[i + c]) ** 2;
  }
  if (Math.sqrt(error / pixels.length) > 5) throw fail("The provider returned a textured image instead of a flat object map. No mask was applied.");
  const minimum = Math.max(8, Math.ceil(width * height * .0002)), colors = [], lookup = new Map();
  for (const [color, count] of [...counts].sort((a, b) => b[1] - a[1])) {
    const channels = rgb(color);
    if (Math.max(...channels) < 28) { lookup.set(color, 0); continue; }
    const similar = colors.find(entry => Math.hypot(...channels.map((value, i) => value - entry.rgb[i])) < 26);
    if (similar) { lookup.set(color, similar.id); continue; }
    if (count < minimum) { lookup.set(color, 0); continue; }
    if (colors.length >= objectCountLimit) throw fail("The object map is too fragmented. No mask was applied.");
    const entry = { id: colors.length + 1, rgb: channels }; colors.push(entry); lookup.set(color, entry.id);
  }
  const ids = Buffer.alloc(width * height), objects = colors.map(({ id }) => ({ id, name: `Object ${id}`, pixels: 0 }));
  for (let i = 0; i < ids.length; i++) { ids[i] = lookup.get(colorAt(pixels, i * 3)) || 0; if (ids[i]) objects[ids[i] - 1].pixels++; }
  if (!objects.length) throw fail("No distinct objects were found. Your image is unchanged.");
  return { width, height, objects, buffer: await sharp(ids, { raw: { width, height, channels: 1 } }).png().toBuffer() };
}

export function createObjectSelectionService({ directory, getKey, resolveAsset, createTarget, recordHistory,
  charge = async () => null, readGenerated = readLayerDownload, readReceipt = readFile,
  clientFor = key => createSingleSubmissionFalClient({ credentials: key, endpoint, model: "Object Select" }),
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), waitLimitMs = 20 * 60 * 1000 }) {
  const active = new Map(), reservations = new Map();
  const file = id => { if (typeof id !== "string" || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) throw fail("Invalid Object Select request ID."); return path.join(directory, `${id}.json`); };
  const write = job => writeJsonAtomic(file(job.id), job, { mode: 0o600 });
  const read = async id => { try { return JSON.parse(await readReceipt(file(id), "utf8")); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
  const history = (job, status) => recordHistory({ id: job.id, createdAt: job.createdAt, mediaType: "image", provider: "Fal", modelName: "Nano Banana 3", endpoint,
    requestId: job.providerId, mode: "Object Select", prompt: objectSelectInput("").prompt,
    project: { id: job.context.projectId, name: job.context.projectName }, node: { id: job.context.nodeId, title: job.context.nodeTitle || "Image Editor" },
    settings: { sourceUrl: job.sourceUrl, task: "instance_segmentation", resolution: "2K", thinking_level: "high" },
    cost: job.charge || { amountUsd: null, currency: "USD", pricingBasis: "Variable token usage; settled Fal charge when available" },
    status, error: status === "completed" ? undefined : job.error });
  function launch(job, key, source) {
    const task = (async () => {
      try {
        const client = clientFor(key);
        if (source) {
          const imageUrl = await client.storage.upload(new File([source.buffer], "object-reference.png", { type: "image/png" }));
          job.status = "submitting"; job.attempted = true; await write(job);
          const submitted = await client.queue.submit(endpoint, { input: objectSelectInput(imageUrl) });
          if (!submitted?.request_id) throw fail("Fal did not confirm the request ID. Check Fal History before starting again.");
          job.providerId = submitted.request_id; job.status = "running"; await write(job);
        }
        if (!job.remote && !job.result) {
          const deadline = Date.now() + waitLimitMs;
          while (true) {
            const state = await client.queue.status(endpoint, { requestId: job.providerId, logs: false, abortSignal: AbortSignal.timeout(60000) });
            if (["FAILED", "CANCELLED", "CANCELED"].includes(state.status)) { job.status = "failed"; job.error = "Fal reported that object detection failed. No image was changed."; await history(job, "failed"); await write(job); return; }
            if (state.status === "COMPLETED") break;
            if (Date.now() >= deadline) throw fail("Waiting timed out. Check this request to continue without generating again.");
            await sleep(2000);
          }
          const response = await client.queue.result(endpoint, { requestId: job.providerId, abortSignal: AbortSignal.timeout(60000) });
          if (response.data?.task !== "instance_segmentation" || !response.data?.image?.url) throw fail("Fal did not return a usable object map. Check Fal History.");
          job.remote = response.data.image.url; job.status = "saving"; await write(job);
        }
        if (!job.result) {
          const buffer = await readGenerated(job.remote);
          let map;
          try { map = await decodeObjectMap(buffer, job.source); }
          catch (e) { e.invalidObjectMap = true; throw e; }
          const target = await createTarget(job.context, "object-selection-map", ".png");
          await writeFile(target.filePath, map.buffer, { flag: "wx" });
          job.result = { url: target.publicPath, width: map.width, height: map.height, objects: map.objects, sourceUrl: job.sourceUrl, sourceWidth: job.source.width, sourceHeight: job.source.height };
          await write(job);
        }
        if (!job.charge && key && hash(key) === job.credential) job.charge = await charge(job.providerId, endpoint, key).catch(() => null);
        await history(job, "completed"); job.status = "completed"; job.error = ""; await write(job);
      } catch (e) {
        job.noSubmission = !job.attempted; job.status = job.noSubmission || e.invalidObjectMap ? "failed" : "uncertain";
        job.error = job.noSubmission ? `No paid analysis was submitted. ${e.message}` : e.invalidObjectMap ? `Analysis completed, but its map could not be used. Your layer is unchanged. ${e.message}` : `${job.remote ? "Object detection completed, but local saving needs attention." : "Object detection could not confirm completion."} Check this request without generating again. ${e.message}`;
        if (job.attempted) await history(job, job.status).catch(() => {});
        await write(job).catch(() => {});
      } finally { active.delete(job.id); }
    })();
    active.set(job.id, task);
  }
  return {
    async selectionFor(body) {
      const job = await read(body.analysisRequestId);
      const keys = ["projectId", "workflowPackageId", "workflowPackagePath", "nodeId"];
      if (!job || job.status !== "completed" || !job.result || job.sourceUrl !== body.sourceUrl || keys.some(key => String(body[key] || "") !== job.context[key]))
        throw fail("Find objects for this image in the current project before moving one.");
      return job.result;
    },
    async start(body = {}) {
      file(body.requestId);
      if (!managedLayerUrl(body.sourceUrl) || body.sourceUrl.length > 4096) throw fail("Choose a saved image layer.");
      const context = Object.fromEntries(["projectId", "projectName", "workflowName", "workflowPackageId", "workflowPackagePath", "nodeId", "nodeTitle"].map(k => [k, String(body[k] || "").slice(0, k.endsWith("Path") ? 4096 : 200)]));
      const digest = hash(JSON.stringify({ sourceUrl: body.sourceUrl, context }));
      if (reservations.has(body.requestId)) {
        const entry = reservations.get(body.requestId);
        if (entry.digest !== digest) throw fail("This request belongs to a different image.", 409);
        return entry.task;
      }
      const task = (async () => {
        const existing = await read(body.requestId);
        if (existing) { if (existing.digest !== digest) throw fail("This request belongs to a different image.", 409); return publicJob(existing); }
        if (active.size >= 2) throw fail("Two object analyses are already running. Wait for one to finish.", 429);
        active.set(body.requestId, null);
        try {
          const key = String(getKey() || "").trim(); if (!key) throw fail("Enable Fal in Settings to use Object Select. No paid analysis was submitted.");
          const { filePath } = await resolveAsset(body.sourceUrl);
          if ((await stat(filePath)).size > 32 * 1024 * 1024) throw fail("Choose an image within 32 MB.");
          const source = await raster(await readFile(filePath));
          if (source.width * source.height > 24000000 || source.buffer.length > 32 * 1024 * 1024) throw fail("Object Select supports layers up to 24 megapixels and 32 MB.");
          const job = { id: body.requestId, digest, credential: hash(key), context, sourceUrl: body.sourceUrl, source: { width: source.width, height: source.height }, createdAt: new Date().toISOString(), status: "preparing" };
          await write(job); launch(job, key, source); return publicJob(job);
        } catch (e) { active.delete(body.requestId); throw e; }
      })();
      reservations.set(body.requestId, { digest, task });
      try { return await task; } finally { reservations.delete(body.requestId); }
    },
    async inspect(id, { resume = false } = {}) {
      const observedTask = active.get(id);
      let job = await read(id);
      // An atomic replacement can finish while a poll is still reading the previous receipt.
      if (observedTask && active.get(id) !== observedTask) job = await read(id);
      if (!job) throw fail("This analysis is not confirmed. Check Fal History before generating again.", 404);
      if (!active.has(id) && !["completed", "failed"].includes(job.status)) {
        if (!resume || (!job.providerId && !job.remote)) return { ...publicJob(job), status: "uncertain", error: job.error || "Waiting was interrupted. Check the existing request; it will not be resubmitted." };
        const key = String(getKey() || "").trim();
        if (!job.remote && hash(key) !== job.credential) throw fail("Restore the original Fal key to check this request.", 409);
        if (active.size >= 2) throw fail("Two object analyses are running. Check again when one finishes.", 429);
        job.status = job.remote ? "saving" : "running";
        active.set(id, null);
        try { await write(job); launch(job, key); } catch (e) { active.delete(id); throw e; }
      }
      return publicJob(job);
    }
  };
}

export function registerObjectSelectionRoutes(app, { service, limiter, sendError }) {
  app.post("/api/node/object-selection", limiter, async (req, res) => {
    try { res.status(202).json(await service.start(req.body)); }
    catch (e) { if (e.status !== 409) e.noSubmission = true; sendError(res, e, "Object Select could not start."); }
  });
  app.get("/api/node/object-selection/:id", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try { res.json(await service.inspect(req.params.id, { resume: req.query.resume === "true" })); }
    catch (e) { sendError(res, e, "Could not check Object Select. No new analysis was submitted."); }
  });
}
