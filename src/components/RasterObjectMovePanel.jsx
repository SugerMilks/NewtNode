import React from "react";
import { useConfirmation } from "./ConfirmationDialog.jsx";
import { createPortal } from "react-dom";
import { MoveRight, ScanSearch, RefreshCw, RotateCcw, LoaderCircle, Check, X } from "lucide-react";
import useObjectSelection from "./useObjectSelection.js";
import { useEditorGeneration } from "./useEditorGeneration.js";
import useObjectMove from "./useObjectMove.js";
import { useEditorToolHistory } from "./useEditorUndo.js";
import { useEditorPointer } from "./useEditorPointer.js";
import { loadRasterImage, loadLayerMask } from "../rasterMaskCanvas.js";
import { adjustedRasterImage } from "../rasterAdjustmentCanvas.js";
import { stampWorldToPixel } from "../rasterCloneStamp.js";
import { objectAt } from "../rasterObjectSelection.js";
import { objectMoveBounds, clampObjectMove, objectMoveSource, objectMoveIds } from "../rasterObjectMove.js";
import { managedLayerUrl } from "../imageLayers.js";
import { notifyGenerationTaskComplete } from "../generationChime.js";

const empty = { ids: [], dx: 0, dy: 0, result: null, before: false };
const canvas = (width, height) => { const c = document.createElement("canvas"); c.width = width; c.height = height; return c; };
const Icon = ({ label, children, ...props }) => <button type="button" title={label} aria-label={label} {...props}>{children}</button>;

export default function RasterObjectMovePanel({ layer, nodeId, workflowContext, previewRef, overlayRef, artboardRef, scale, handActive, onReady, onApply, onDiscard, onPainting, onGeneratingChange }) {
  const [ask, confirmation] = useConfirmation(layer.id);
  const objects = useObjectSelection({ ask, layer, nodeId, workflowContext, enabled: true }), moveJob = useObjectMove({ layer, nodeId, workflowContext });
  const [value, setValue] = React.useState(empty), [ready, setReady] = React.useState(false), [overlay, setOverlay] = React.useState(null), [hover, setHover] = React.useState(0), [error, setError] = React.useState("");
  const [dragging, setDragging] = React.useState(false), [resultReady, setResultReady] = React.useState(false);
  const root = React.useRef(null), preview = React.useRef(null), outline = React.useRef(null), assets = React.useRef(null), drag = React.useRef(null), frame = React.useRef(null), events = React.useRef(null), live = React.useRef(false);
  const history = React.useRef({ past: [], future: [] }), received = React.useRef(""), recovered = React.useRef("");
  const analysisId = React.useRef(null);
  const busy = objects.busy || moveJob.busy, active = React.useRef(onGeneratingChange); active.current = onGeneratingChange;
  useEditorGeneration(busy, moveJob.busy ? "Generating object move..." : objects.busy ? objects.progress
    : resultReady ? "Move ready to review" : moveJob.job || error ? "Check object move"
    : objects.map && !objects.error ? "Objects ready" : "Check object analysis");
  React.useEffect(() => { active.current?.(moveJob.busy); return () => active.current?.(false); }, [moveJob.busy]);
  const schedule = () => { if (!frame.current) frame.current = requestAnimationFrame(() => events.current.render()); };
  function commit(next, before = value) {
    if (JSON.stringify(next) === JSON.stringify(before)) return;
    history.current.past = [...history.current.past.slice(-49), { before, after: next }]; history.current.future = []; setValue(next); setError("");
  }
  React.useEffect(() => {
    live.current = true; let cancelled = false;
    const view = canvas(1, 1); view.className = "raster-stamp-preview"; preview.current = view; setOverlay(overlayRef.current);
    async function load() {
      const image = await adjustedRasterImage(await loadRasterImage(layer.url), layer), width = image.naturalWidth, height = image.naturalHeight;
      if (width * height > 24000000) throw new Error("Move Object supports images up to 24 megapixels.");
      const mask = layer.maskUrl && layer.maskEnabled !== false ? await loadLayerMask(layer, { width, height }) : null;
      if (cancelled) return;
      const fit = Math.min(1, 1600 / Math.max(width, height)), base = canvas(Math.max(1, Math.round(width * fit)), Math.max(1, Math.round(height * fit))), ctx = base.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0, base.width, base.height);
      const pixels = ctx.getImageData(0, 0, base.width, base.height);
      if (mask) for (let y = 0; y < base.height; y++) for (let x = 0; x < base.width; x++) {
        const native = Math.min(height - 1, Math.floor((y + .5) * height / base.height)) * width + Math.min(width - 1, Math.floor((x + .5) * width / base.width));
        const i = (y * base.width + x) * 4 + 3; pixels.data[i] = Math.round(pixels.data[i] * mask[native] / 255);
      }
      ctx.putImageData(pixels, 0, 0); view.width = base.width; view.height = base.height;
      assets.current = { base, pixels, width, height, cutout: canvas(base.width, base.height), selectionKey: "", mapUrl: "", result: null };
      previewRef.current?.appendChild(view); setReady(true); onReady(true); schedule();
    }
    load().catch(failure => { if (!cancelled) setError(failure.message); });
    return () => { cancelled = true; live.current = false; cancelAnimationFrame(frame.current); view.remove(); view.width = view.height = 1; if (assets.current) { assets.current.base.width = assets.current.cutout.width = 1; } assets.current = null; onReady(false); onPainting(false); };
  }, []);
  React.useLayoutEffect(() => {
    const id = objects.map?.requestId;
    if (!id) return;
    // Object numbers and placement undo steps belong to one specific scan.
    if (analysisId.current && analysisId.current !== id) {
      history.current = { past: [], future: [] };
      setValue(empty); setHover(0); setError("");
    }
    analysisId.current = id;
  }, [objects.map]);
  React.useEffect(() => {
    const job = moveJob.job, request = job?.request;
    if (!request || objects.busy) return;
    // A completed render is still reviewable after a rescan, but its old IDs
    // must not select different objects or return through Undo.
    const matches = request.analysisRequestId === objects.map?.requestId;
    const placed = matches ? { ...empty, ids: objectMoveIds(request), dx: request.dx, dy: request.dy } : empty;
    if (job.status === "completed" && job.result) {
      if (received.current === job.result.url) return;
      received.current = job.result.url;
      commit({ ...placed, result: job.result }, placed);
      notifyGenerationTaskComplete();
    } else if (matches && recovered.current !== job.requestId) {
      recovered.current = job.requestId;
      setValue(placed);
    }
  }, [moveJob.job, objects.busy, objects.map]);
  React.useEffect(() => {
    let cancelled = false; setResultReady(false); if (assets.current) assets.current.result = null;
    if (!value.result || !ready) { if (assets.current) assets.current.result = null; schedule(); return; }
    async function load() {
      const result = value.result;
      if (!managedLayerUrl(result.url) || JSON.stringify(result.source) !== JSON.stringify(objectMoveSource(layer))) throw new Error("The result does not match this image layer.");
      const image = await loadRasterImage(result.url);
      if (cancelled || !live.current) return;
      if (image.naturalWidth !== assets.current.width || image.naturalHeight !== assets.current.height) throw new Error("The moved image has mismatched dimensions. The original is unchanged.");
      assets.current.result = image; setResultReady(true); schedule();
    }
    load().catch(failure => { if (!cancelled) setError(failure.message); });
    return () => { cancelled = true; };
  }, [value.result?.url, ready]);
  function render() {
    frame.current = null; const a = assets.current, view = preview.current, marks = outline.current;
    if (!a || !view) return;
    const ctx = view.getContext("2d"), width = view.width, height = view.height, map = objects.map;
    ctx.clearRect(0, 0, width, height); ctx.drawImage(a.base, 0, 0);
    if (marks) marks.getContext("2d").clearRect(0, 0, marks.width, marks.height);
    if (value.result) { if (!value.before && a.result) { ctx.clearRect(0, 0, width, height); ctx.drawImage(a.result, 0, 0, width, height); } return; }
    if (!map) return;
    const selected = new Set(value.ids), selectionKey = value.ids.join(",");
    if (a.selectionKey !== selectionKey || a.mapUrl !== map.url) {
      const cut = a.cutout.getContext("2d").createImageData(width, height);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (selected.has(objectAt(map, { x: x + .5, y: y + .5 }, width, height))) {
        const i = (y * width + x) * 4; cut.data.set(a.pixels.data.subarray(i, i + 4), i);
      }
      a.cutout.getContext("2d").putImageData(cut, 0, 0); a.selectionKey = selectionKey; a.mapUrl = map.url;
    }
    const dx = value.dx * width / a.width, dy = value.dy * height / a.height;
    if (value.ids.length && (dx || dy)) {
      ctx.globalCompositeOperation = "destination-out"; ctx.globalAlpha = .8; ctx.drawImage(a.cutout, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(a.cutout, dx, dy);
    }
    if (!marks || handActive) return;
    const mctx = marks.getContext("2d"), colors = mctx.createImageData(width, height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const moved = selected.has(objectAt(map, { x: x + .5 - dx, y: y + .5 - dy }, width, height));
      const id = objectAt(map, { x: x + .5, y: y + .5 }, width, height);
      if (!moved && (!hover || id !== hover || selected.has(id))) continue;
      const sx = Math.floor(moved ? x - dx : x), sy = Math.floor(moved ? y - dy : y);
      if (sx < 0 || sy < 0 || sx >= width || sy >= height || !a.pixels.data[(sy * width + sx) * 4 + 3]) continue;
      const i = (y * width + x) * 4; colors.data[i] = moved ? 56 : 245; colors.data[i + 1] = 214; colors.data[i + 2] = moved ? 232 : 49; colors.data[i + 3] = moved ? 85 : 65;
    }
    mctx.putImageData(colors, 0, 0);
  }
  React.useEffect(schedule, [value, objects.map, hover, handActive, overlay, ready]);
  function point(event) { const rect = artboardRef.current.getBoundingClientRect(); return stampWorldToPixel({ x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale }, layer, assets.current); }
  function hit(p) {
    const a = assets.current; if (!a || !objects.map) return 0;
    const shifted = { x: p.x - value.dx, y: p.y - value.dy };
    const moved = value.ids.includes(objectAt(objects.map, shifted, a.width, a.height));
    const at = moved ? shifted : p, id = objectAt(objects.map, at, a.width, a.height);
    if (!moved && value.ids.includes(id)) return 0;
    const x = Math.floor(at.x * a.base.width / a.width), y = Math.floor(at.y * a.base.height / a.height);
    return x >= 0 && y >= 0 && x < a.base.width && y < a.base.height && a.pixels.data[(y * a.base.width + x) * 4 + 3] ? id : 0;
  }
  function begin(event) {
    if (event.button !== 0 || !ready || busy || !moveJob.canStart || value.result || handActive || drag.current) return;
    event.preventDefault(); event.stopPropagation(); event.currentTarget.focus({ preventScroll: true });
    const p = point(event), id = hit(p);
    if (!id) { if (!event.shiftKey) commit({ ...empty }); return; }
    // A changed selection starts a fresh placement; dragging an existing member keeps the group.
    const next = value.ids.includes(id) ? value : { ...empty, ids: event.shiftKey ? [...value.ids, id].sort((a, b) => a - b) : [id] };
    drag.current = { pointerId: event.pointerId, element: event.currentTarget, start: p, screen: { x: event.clientX, y: event.clientY }, moved: false, clickedId: id, additive: event.shiftKey,
      before: value, initial: next, next, bounds: objectMoveBounds(objects.map, next.ids, assets.current.width, assets.current.height) };
    event.currentTarget.setPointerCapture(event.pointerId); setValue(next); setDragging(true); onPainting(true);
  }
  function move(event) {
    if (!ready || handActive || busy || value.result) return;
    const p = point(event), g = drag.current; setHover(hit(p));
    if (!g || g.pointerId !== event.pointerId) return;
    if (event.type === "pointermove") { event.preventDefault(); event.stopPropagation(); }
    if (!g.moved && Math.hypot(event.clientX - g.screen.x, event.clientY - g.screen.y) < 4) return;
    g.moved = true;
    const delta = clampObjectMove(g.bounds, g.initial.dx + p.x - g.start.x, g.initial.dy + p.y - g.start.y, assets.current.width, assets.current.height, event.shiftKey);
    g.next = { ...g.initial, ...delta }; setValue(g.next);
  }
  function finish(cancel = false) {
    const g = drag.current; if (!g) return; drag.current = null;
    if (g.element.hasPointerCapture(g.pointerId)) g.element.releasePointerCapture(g.pointerId);
    const next = !g.moved && !g.additive ? { ...g.next, ids: [g.clickedId] } : g.next;
    cancel ? setValue(g.before) : commit(next, g.before); setDragging(false); onPainting(false);
  }
  function undo(redo = false) {
    if (busy) return;
    if (drag.current) { finish(true); return; }
    const from = redo ? history.current.future : history.current.past, to = redo ? history.current.past : history.current.future, entry = from.pop();
    if (entry) { to.push(entry); setValue(redo ? entry.after : entry.before); setError(""); }
  }
  useEditorPointer(drag, move, finish);
  useEditorToolHistory(undo, history.current.past.length || dragging, history.current.future.length, busy);
  async function close() {
    finish(true);
    if (moveJob.busy && !await ask({ title: "Close Move Object?", message: "Generation will continue. Reopen this tool to check the same request without generating again.", action: "Close", kind: "warning" })) return;
    onDiscard();
  }
  events.current = { render, finish, close };
  React.useEffect(() => {
    const cancel = () => events.current.finish(true);
    const key = event => { if (event.key === "Escape" && !event.isComposing) { event.preventDefault(); event.stopPropagation(); drag.current ? cancel() : events.current.close(); } };
    const host = root.current.closest(".image-layers-dialog"); host.addEventListener("keydown", key, true);
    return () => host.removeEventListener("keydown", key, true);
  }, []);
  async function generate() {
    if (busy || dragging || !ready || !value.ids.length || !objects.map?.requestId || !value.dx && !value.dy) return;
    setError(""); await moveJob.start({ analysisRequestId: objects.map.requestId,
      ...(value.ids.length === 1 ? { objectId: value.ids[0] } : { objectIds: value.ids }), dx: value.dx, dy: value.dy });
  }
  function apply() { try { onApply(value.result); moveJob.clear(); } catch (failure) { setError(failure.message); } }
  function discardResult() { try { moveJob.clear(); commit({ ...value, result: null, before: false }); } catch (failure) { setError(failure.message); } }
  return <div ref={root} className="raster-layer-edit raster-object-move-panel" aria-label="Move Object" aria-busy={busy}>
    {confirmation}
    <div className="raster-edit-heading"><strong>Move Object</strong><Icon label="Close Move Object" onClick={close}><X size={17} /></Icon></div>
    <span className="raster-edit-name">{layer.name}</span>
    {!value.result ? <>
      <div className="raster-object-status"><span>Nano Banana 3 / Fal</span><small>Variable cost</small></div>
      {!ready && !error && <span role="status"><LoaderCircle className="layers-export-spinner" size={17} />Loading image...</span>}
      {objects.busy && <span role="status"><LoaderCircle className="layers-export-spinner" size={17} />{objects.progress}</span>}
      {(!objects.map || !objects.canStart) && !objects.busy && <button type="button" disabled={!ready || moveJob.busy} onClick={objects.canStart ? objects.start : objects.check}><ScanSearch size={17} />{objects.canStart ? "Find Objects" : "Check Analysis"}</button>}
      {objects.map && <div className="raster-object-status">
        <span>{value.ids.length ? `${value.ids.length} object${value.ids.length === 1 ? "" : "s"} selected` : `${objects.map.objects.length} objects`}</span>
        <div className="layers-actions">
          <Icon label="Reset object position" disabled={!value.dx && !value.dy || busy || dragging} onClick={() => commit({ ...value, dx: 0, dy: 0 })}><RotateCcw size={17} /></Icon>
          <Icon label="Find Objects Again" title="Find objects again (new paid analysis)" disabled={!ready || busy || dragging || !objects.canStart || !moveJob.canStart} onClick={objects.start}><RefreshCw size={17} /></Icon>
        </div>
      </div>}
      {value.ids.length > 0 && <output className="raster-object-offset" aria-label="Object displacement">X {value.dx} px / Y {value.dy} px</output>}
      <button type="button" className="layers-save" disabled={!ready || busy || dragging || !objects.map || !value.ids.length || !moveJob.canStart || !value.dx && !value.dy} onClick={generate}>{moveJob.busy ? <LoaderCircle className="layers-export-spinner" size={17} /> : <MoveRight size={17} />}{moveJob.busy ? "Generating Move..." : "Generate Move"}</button>
      {!moveJob.busy && moveJob.job && !moveJob.canStart && <button type="button" onClick={moveJob.check}><RefreshCw size={17} />Check Move</button>}
    </> : <>
      <div className="layers-actions" role="group" aria-label="Move preview">{[true, false].map(before => <button type="button" key={String(before)} aria-pressed={value.before === before} onClick={() => setValue({ ...value, before })}>{before ? "Original" : "Result"}</button>)}</div>
      <button type="button" className="layers-save" disabled={!resultReady || busy} onClick={apply}><Check size={17} />Apply Move</button>
      <button type="button" disabled={busy} onClick={discardResult}><X size={17} />Discard Move</button>
    </>}
    {[error, objects.error, moveJob.error].filter(Boolean).map((message, index) => <p key={index} className="layers-error" role="alert">{message}</p>)}
    {overlay && createPortal(<div className="raster-mask-surface raster-object-move-surface" role="img" aria-label="Object move area" tabIndex={0} style={{ pointerEvents: handActive || !ready ? "none" : "auto", cursor: busy ? "wait" : value.result ? "default" : dragging ? "grabbing" : hover ? "grab" : "crosshair" }}
      onPointerDown={begin} onPointerMove={move} onPointerLeave={() => setHover(0)}>
      {ready && <canvas ref={outline} className="raster-mask-shape-preview" aria-hidden="true" width={preview.current.width} height={preview.current.height} />}
    </div>, overlay)}
  </div>;
}
