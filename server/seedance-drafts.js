import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { seedanceDraftCompletionEndpoint, seedanceAtlasDraftCompletionEndpoint, seedanceKreaDraftCompletionEndpoint, seedanceDraftCompletionResolutions, seedanceDraftProviderName, seedanceDraftLifetimeMs, seedanceDraftExpiresAt, seedanceDraftCost } from "../src/seedanceDraft.js";
import { extractKreaJobResultUrl } from "../src/kreaApi.js";

const failure = (status, message) => Object.assign(new Error(message), { status });
const fingerprint = key => createHash("sha256").update(key).digest("hex");

// Receipts are server-owned and survive reloads/copies. Persist intent BEFORE a
// paid submit; an ambiguous submission is never retried as a new generation.
export function createSeedanceDraftStore({ directory, getKey, createClient, atlasClient, kreaClient, download, history, now = Date.now }) {
  const active = new Map();
  const file = id => {
    if (!/^[a-f0-9-]{36}$/.test(String(id))) throw failure(400, "Invalid draft receipt.");
    return path.join(directory, `${id}.json`);
  };
  async function save(record) {
    await mkdir(directory, { recursive: true });
    const target = file(record.id), temporary = `${target}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(record), { mode: 0o600 });
    await rename(temporary, target);
  }
  async function read(id) {
    try { return JSON.parse(await readFile(file(id), "utf8")); }
    catch (error) {
      if (error.code === "ENOENT") throw failure(404, "This draft's receipt is on the NewtNode installation that created it. Finish it there using the original provider key.");
      throw error;
    }
  }
  async function recordDraft({ draftId, key, startedAt, original, provider = "fal" }) {
    if (!["fal", "atlas", "krea"].includes(provider)) throw failure(400, "This provider does not support finishing drafts.");
    if (typeof draftId !== "string" || !draftId.trim()) return null;
    const record = { id: randomUUID(), draftId, provider, keyFingerprint: fingerprint(key),
      createdAt: new Date(startedAt).toISOString(), expiresAt: new Date(startedAt + seedanceDraftLifetimeMs(provider)).toISOString(),
      original, state: "ready" };
    await save(record);
    return { receiptId: record.id, draftId, provider, createdAt: record.createdAt, expiresAt: record.expiresAt, resolution: "480p" };
  }
  async function execute(id, req, resolution) {
    const record = await read(id);
    // Receipts made before multi-provider support belong to Fal.
    const provider = record.provider || "fal";
    if (!["fal", "atlas", "krea"].includes(provider)) throw failure(400, "This provider does not support finishing drafts.");
    if (!seedanceDraftCompletionResolutions(provider).includes(resolution)) throw failure(400, `${seedanceDraftProviderName(provider)} draft completion supports ${seedanceDraftCompletionResolutions(provider).join(" or ")} only. No generation was submitted.`);
    record.expiresAt = seedanceDraftExpiresAt(record);
    // Older receipts have one 1080p job at the root. Preserve even an uncertain
    // submission when adding separate, idempotent jobs for each resolution.
    if (!record.completions) {
      record.completions = {};
      if (record.state !== "ready" || record.result) record.completions["1080p"] = Object.fromEntries(
        ["state", "requestId", "initialJob", "remote", "output", "result"].filter(key => record[key] !== undefined).map(key => [key, record[key]])
      );
    }
    const job = record.completions[resolution] ||= { state: "ready" };
    if (job.result) return job.result;
    const name = seedanceDraftProviderName(provider);
    const providerName = provider === "atlas" ? "Atlas Cloud" : provider === "krea" ? "Krea" : "fal.ai";
    const endpoint = provider === "atlas" ? seedanceAtlasDraftCompletionEndpoint : provider === "krea" ? seedanceKreaDraftCompletionEndpoint : seedanceDraftCompletionEndpoint;
    const key = String(getKey(provider) || "").trim();
    if (!key || fingerprint(key) !== record.keyFingerprint) throw failure(400, `Enable the original ${name} API key used for this draft before finishing it. Drafts cannot be transferred to another account or provider.`);
    const client = provider === "atlas" ? atlasClient : provider === "krea" ? kreaClient : createClient(key, endpoint);
    if (!client) throw failure(503, "Restart NewtNode to enable this draft provider. No finishing request was submitted.");
    if (!job.remote) {
      if (job.state === "ready") {
        const deadline = Date.parse(record.expiresAt);
        if (!Number.isFinite(deadline)) throw failure(400, "This draft has no valid finishing deadline. Its preview is still available; no generation was submitted.");
        if (now() >= deadline) throw failure(410, "This draft's finishing window has expired. Its preview is still available.");
        job.state = "submitting";
        await save(record);
        const submitted = provider === "atlas"
          ? await client.submit({ mediaType: "video", key, input: { model: endpoint, draft_id: record.draftId, resolution } })
          : provider === "krea"
            ? await client.submit({ endpoint, apiKey: key, input: { draft_job_id: record.draftId, resolution } })
            : await client.queue.submit(endpoint, { input: { draft_id: record.draftId, resolution, codec: "auto" } });
        job.requestId = provider === "fal" ? submitted.request_id : submitted.requestId;
        if (!job.requestId) throw failure(502, `${name} did not confirm the finishing request. Check ${name} history; NewtNode will not submit it again.`);
        if (provider === "atlas") job.initialJob = submitted.job;
        job.state = "queued";
        await save(record);
      }
      if (!job.requestId) throw failure(409, `The finishing submission could not be confirmed. Check ${name} history before taking further action; NewtNode will not submit it again.`);
      // Recovery only polls the original request; there is no local job deadline.
      if (provider === "atlas") {
        const result = await client.waitForResult({ mediaType: "video", model: endpoint, requestId: job.requestId, key, job: job.initialJob });
        job.remote = { video: { url: result.url, content_type: "video/mp4" }, seed: result.job?.seed ?? null };
      } else if (provider === "krea") {
        const result = await client.waitForResult({ requestId: job.requestId, apiKey: key });
        job.remote = { video: { url: extractKreaJobResultUrl(result), content_type: "video/mp4" }, seed: result?.seed ?? null };
      } else {
        await client.queue.subscribeToStatus(endpoint, { requestId: job.requestId, logs: true, mode: "polling" });
        const result = await client.queue.result(endpoint, { requestId: job.requestId });
        job.remote = result.data;
      }
      if (!job.remote?.video?.url) throw failure(502, `${name} returned no finished video. The preview has been preserved.`);
      job.state = "rendered";
      await save(record);
    }
    if (!job.output) {
      job.output = await download(req, job.remote.video.url, { removeAudio: record.original.settings.generateAudio === false });
      await save(record);
    }
    const cost = seedanceDraftCost("completion", provider), output = job.output;
    await history({ ...record.original, id: job.requestId, createdAt: new Date(now()).toISOString(), mediaType: "video",
      provider: providerName, modelName: "Seedance 2.5", endpoint, mode: "Draft completion",
      settings: { ...record.original.settings, resolution, seedanceDraft: false, seedanceDraftSource: id, seed: job.remote.seed },
      cost, remoteVideo: job.remote.video, localVideo: output.publicPath, outputFileName: output.fileName, outputBytes: output.bytes });
    job.result = { requestId: job.requestId, provider: providerName, modelName: "Seedance 2.5", endpoint, seed: job.remote.seed, cost,
      seedanceDraftSource: id, seedanceDraftResolution: resolution, video: { ...job.remote.video, localUrl: output.publicPath, fileName: output.fileName } };
    job.state = "complete";
    await save(record);
    return job.result;
  }
  function complete(id, req) {
    const resolution = String(req.body?.resolution ?? "1080p").toLowerCase();
    const running = active.get(id);
    if (running) return running.resolution === resolution ? running.pending
      : Promise.reject(failure(409, "This draft is already finishing at another resolution. Wait for it to finish before starting another render."));
    const pending = execute(id, req, resolution).finally(() => active.delete(id));
    active.set(id, { pending, resolution });
    return pending;
  }
  return { recordDraft, complete, activeCount: () => active.size };
}

export function registerSeedanceDraftRoutes(app, { store, sendApiError }) {
  app.post("/api/node/seedance-draft/complete", async (req, res) => {
    try { res.json(await store.complete(req.body.receiptId, req)); }
    catch (error) { sendApiError(res, error, "Could not finish this draft. Its preview has been preserved."); }
  });
}
