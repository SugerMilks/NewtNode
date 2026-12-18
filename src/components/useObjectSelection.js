import React from "react";
import { objectSelectionApi } from "../api/newtApi.js";
import { workflowContextPayload } from "../workflowContext.js";
import { loadRasterImage } from "../rasterMaskCanvas.js";
import { managedLayerUrl } from "../imageLayers.js";
import { objectSelectVersion, objectMapPixelLimit } from "../rasterObjectSelection.js";

const running = status => ["preparing", "submitting", "running", "saving"].includes(status);

// Share decoded IDs across tools, not masks, selection state or rendered canvases.
// Three native ID planes cost at most 27 MB. Eviction never loses the saved receipt.
const recentMaps = new Map();
function cacheMap(key, map) {
  recentMaps.delete(key);
  recentMaps.set(key, map);
  if (recentMaps.size > 3) recentMaps.delete(recentMaps.keys().next().value);
}

async function decodeMap({ requestId, result }, sourceUrl, current) {
  if (result?.sourceUrl !== sourceUrl || !managedLayerUrl(result.url) || !Array.isArray(result.objects) || !result.objects.length)
    throw new Error("The saved object map does not match this image.");
  const image = await loadRasterImage(result.url);
  if (!current()) return;
  if (image.naturalWidth !== result.width || image.naturalHeight !== result.height || result.width * result.height > objectMapPixelLimit)
    throw new Error("The saved object map has invalid dimensions.");
  const source = await loadRasterImage(sourceUrl);
  if (!current()) return;
  if (source.naturalWidth !== result.sourceWidth || source.naturalHeight !== result.sourceHeight)
    throw new Error("The source image changed. Its object map cannot be applied.");
  const canvas = document.createElement("canvas"); canvas.width = result.width; canvas.height = result.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data, ids = new Uint8Array(canvas.width * canvas.height);
  const allowed = new Set(result.objects.map(object => object.id));
  ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const alpha = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 0; i < ids.length; i++) if (alpha[i * 4 + 3] && allowed.has(pixels[i * 4])) ids[i] = pixels[i * 4];
  canvas.width = canvas.height = 1;
  return { ...result, ids, requestId };
}

export default function useObjectSelection({ ask, layer, nodeId, workflowContext, enabled }) {
  const scope = JSON.stringify([objectSelectVersion, nodeId, workflowContext?.projectId, workflowContext?.workflowPackageId, workflowContext?.workflowPackagePath, layer.url]);
  const key = `newtnode-object-selection:${scope}`;
  const [job, setJob] = React.useState(null), [map, setMap] = React.useState(null), [busy, setBusy] = React.useState(false), [error, setError] = React.useState("");
  const owner = React.useRef(scope), serial = React.useRef(0), timer = React.useRef(null), live = React.useRef(false), locked = React.useRef(false), loaded = React.useRef(false);
  owner.current = scope;
  const read = () => JSON.parse(localStorage.getItem(key) || "null");
  function remember(value, saved = read()) {
    if (value.status !== "preparing" && saved?.requestId !== value.requestId) return;
    // A pending refresh must not replace the last usable map. Never serialize its pixels.
    const completed = value.status === "completed" ? { requestId: value.requestId, result: value.result } : saved?.completed;
    localStorage.setItem(key, JSON.stringify({ requestId: value.requestId, noSubmission: value.noSubmission === true, completed }));
  }
  function valid(token) { return live.current && owner.current === scope && serial.current === token; }
  function publish(map) {
    cacheMap(key, map);
    setMap(map);
  }
  async function accept(value, token) {
    if (!valid(token)) return;
    if (!value?.requestId) throw new Error("Object Select did not return a request receipt. Check Fal History before generating again.");
    setJob(value); setError(value.error || "");
    if (value.status === "completed") {
      const next = await decodeMap(value, layer.url, () => valid(token));
      if (!next || !valid(token)) return;
      publish(next);
      try { remember(value); } catch { /* The saved request ID still supports recovery. */ }
      setBusy(false); locked.current = false;
    } else if (running(value.status)) {
      setBusy(true); timer.current = setTimeout(() => check(value.requestId, false, token), 1800);
    } else { setBusy(false); locked.current = false; }
  }
  function failed(failure, token) {
    if (!valid(token)) return;
    setError(failure.message || "Could not check this analysis. No new analysis was submitted.");
    setJob(value => value ? { ...value, status: "uncertain" } : value); setBusy(false); locked.current = false;
  }
  async function check(id, resume = false, token = serial.current) {
    if (!valid(token)) return;
    locked.current = true; setBusy(true); clearTimeout(timer.current);
    try {
      const data = await objectSelectionApi.job(id, { resume });
      await accept(data, token);
    } catch (failure) { failed(failure, token); }
  }
  async function restore(saved, token) {
    if (!saved?.requestId) return;
    const cached = recentMaps.get(key);
    const completed = saved.completed;
    let restored = cached && (cached.requestId === saved.requestId || cached.requestId === completed?.requestId) ? cached : null;
    if (!restored && completed?.requestId) {
      locked.current = true; setBusy(true); setJob({ requestId: saved.requestId, status: "restoring" });
      try { restored = await decodeMap(completed, layer.url, () => valid(token)); }
      catch { /* Fall back to the original server receipt, never a new submission. */ }
      if (!valid(token)) return;
      locked.current = false; setBusy(false);
    }
    if (restored) publish(restored);
    // Old receipts have only a request ID. New ones can hold both a usable map
    // and a more recent request that still needs to be checked.
    const status = restored?.requestId === saved.requestId ? "completed" : saved.noSubmission ? "failed" : "uncertain";
    setJob({ requestId: saved.requestId, status });
    if (status === "uncertain") await check(saved.requestId, false, token);
  }
  React.useLayoutEffect(() => {
    live.current = true; loaded.current = false; locked.current = false; setJob(null); setMap(null); setError(""); setBusy(false);
    return () => { live.current = false; serial.current++; clearTimeout(timer.current); };
  }, [scope]);
  React.useLayoutEffect(() => {
    if (!enabled || loaded.current) return;
    loaded.current = true;
    try { restore(read(), serial.current); }
    catch { setError("Could not read the saved analysis receipt. No analysis was submitted."); }
  }, [enabled, scope]);
  async function start() {
    if (locked.current || job && !["completed", "failed"].includes(job.status)) return;
    const before = serial.current;
    if (map && !await ask({ kind: "warning", title: "Find objects again?", action: "Analyze Again",
      message: "This starts a new paid analysis. The new objects will replace the saved set for both Layer Mask and Move Object." })) return;
    if (!valid(before) || locked.current) return;
    const token = ++serial.current, pending = { requestId: crypto.randomUUID(), status: "preparing" };
    // Save intent before any network call; reopening never silently resubmits a paid operation.
    try {
      const saved = read();
      if (saved?.requestId && saved.requestId !== job?.requestId) return restore(saved, token);
      remember(pending, saved);
    } catch { setError("Could not save the analysis receipt. No paid analysis was submitted."); return; }
    locked.current = true; setJob(pending); setBusy(true); setError("");
    try {
      const data = await objectSelectionApi.start({ ...workflowContextPayload(workflowContext), nodeId, nodeTitle: "Image Editor", sourceUrl: layer.url, requestId: pending.requestId });
      await accept(data, token);
    } catch (failure) {
      if (failure.noSubmission && valid(token)) {
        const failedJob = { ...pending, status: "failed", noSubmission: true };
        try { remember(failedJob); } catch { /* The original receipt still prevents an automatic resubmission. */ }
        setJob(failedJob); setBusy(false); locked.current = false; setError(failure.message);
      }
      else failed(failure, token);
    }
  }
  const progress = job?.status === "restoring" ? "Loading saved objects..." : job?.status === "uncertain" ? "Checking analysis..." : "Finding objects...";
  return { map, busy, error, progress, start, check: () => job && !locked.current && check(job.requestId, true), canStart: !job || ["completed", "failed"].includes(job.status) };
}
