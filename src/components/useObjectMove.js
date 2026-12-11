import React from "react";
import { objectMoveApi } from "../api/newtApi.js";
import { workflowContextPayload } from "../workflowContext.js";
import { objectMoveSource } from "../rasterObjectMove.js";

export default function useObjectMove({ layer, nodeId, workflowContext }) {
  const source = objectMoveSource(layer), scope = JSON.stringify([nodeId, layer.id, workflowContext?.projectId, workflowContext?.workflowPackageId, workflowContext?.workflowPackagePath, source]);
  const key = `newtnode-object-move:${scope}`;
  const [job, setJob] = React.useState(null), [busy, setBusy] = React.useState(false), [error, setError] = React.useState("");
  const owner = React.useRef(scope), live = React.useRef(false), serial = React.useRef(0), timer = React.useRef(null), locked = React.useRef(false);
  owner.current = scope;
  const valid = token => live.current && owner.current === scope && token === serial.current;
  const remember = value => localStorage.setItem(key, JSON.stringify({ requestId: value.requestId, request: value.request, noSubmission: value.noSubmission === true }));
  function accept(value, token) {
    if (!valid(token)) return;
    if (!value?.requestId) throw new Error("The move did not return a receipt. Check Fal History before generating again.");
    setJob(value); setError(value.error || "");
    if (["preparing", "submitting", "running", "saving"].includes(value.status)) {
      setBusy(true); timer.current = setTimeout(() => check(value.requestId, false, token), 1800);
    } else { setBusy(false); locked.current = false; }
  }
  function failed(failure, token) {
    if (!valid(token)) return;
    setError(failure.message); setJob(value => value ? { ...value, status: "uncertain" } : value); setBusy(false); locked.current = false;
  }
  async function check(id, resume = false, token = serial.current) {
    if (!valid(token)) return;
    locked.current = true; setBusy(true); clearTimeout(timer.current);
    try { accept(await objectMoveApi.job(id, { resume }), token); }
    catch (failure) { failed(failure, token); }
  }
  React.useEffect(() => {
    live.current = true; locked.current = false; setJob(null); setError(""); setBusy(false);
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (saved?.requestId) { setJob({ ...saved, status: saved.noSubmission ? "failed" : "uncertain" }); if (!saved.noSubmission) check(saved.requestId); }
    } catch { setError("Could not read the saved move receipt. No generation was started."); }
    return () => { live.current = false; serial.current++; clearTimeout(timer.current); };
  }, [scope]);
  async function start(placement) {
    if (locked.current || job && !["completed", "failed"].includes(job.status)) return;
    const request = { ...source, ...placement }, pending = { requestId: crypto.randomUUID(), request, status: "preparing" }, token = ++serial.current;
    try { remember(pending); } catch { setError("Could not save the request receipt. No paid move was submitted."); return; }
    locked.current = true; setBusy(true); setJob(pending); setError("");
    try { accept(await objectMoveApi.start({ ...workflowContextPayload(workflowContext), ...request, nodeId, nodeTitle: `Move Object: ${layer.name}`, requestId: pending.requestId }), token); }
    catch (failure) {
      if (failure.noSubmission && valid(token)) {
        const next = { ...pending, status: "failed", noSubmission: true };
        try { remember(next); } catch { /* Keep the original receipt if storage is unavailable. */ }
        setJob(next); setBusy(false); locked.current = false; setError(failure.message);
      } else failed(failure, token);
    }
  }
  function clear() { if (locked.current) return; localStorage.removeItem(key); setJob(null); setError(""); }
  return { job, busy, error, start, clear, check: () => job && !locked.current && check(job.requestId, true), canStart: !job || ["completed", "failed"].includes(job.status) };
}
