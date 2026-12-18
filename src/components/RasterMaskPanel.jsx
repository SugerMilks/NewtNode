import React from "react";
import { useConfirmation } from "./ConfirmationDialog.jsx";
import { createPortal } from "react-dom";
import { Brush, Check, Circle, Contrast, Eye, EyeOff, Lasso, LoaderCircle, PenTool, RotateCcw, Scan, ScanSearch, Square, Trash2, X, Layers2, RefreshCw } from "lucide-react";
import { RasterMaskPixels } from "../rasterLayerMask.js";
import { loadRasterImage, loadLayerMask, maskCanvas, canvasPng, maskShapeCoverage, maskShapePointLimit, traceMaskShape } from "../rasterMaskCanvas.js";
import { adjustedRasterImage } from "../rasterAdjustmentCanvas.js";
import { stampWorldToPixel } from "../rasterCloneStamp.js";
import { appendWorkflowContextFormFields } from "../workflowContext.js";
import { nodeApi } from "../api/newtApi.js";
import { useEditorToolHistory } from "./useEditorUndo.js";
import { editorPointerSamples, useEditorPointer } from "./useEditorPointer.js";
import useObjectSelection from "./useObjectSelection.js";
import { useEditorGeneration } from "./useEditorGeneration.js";
import { objectAt, selectObject, objectSelectionMask } from "../rasterObjectSelection.js";
import { RasterMaskPen, maskPenPointLimit, traceMaskPen } from "../rasterMaskPen.js";

const Icon = ({ label, children, ...props }) => <button type="button" title={label} aria-label={label} {...props}>{children}</button>;

export default function RasterMaskPanel({ layer, previewRef, overlayRef, artboardRef, scale, handActive, workflowContext, nodeId, onReady, onApply, onExtract, onDiscard, onPainting }) {
  const [reveal, setReveal] = React.useState(false), [size, setSize] = React.useState(60), [hardness, setHardness] = React.useState(75), [opacity, setOpacity] = React.useState(100);
  const [tool, setTool] = React.useState("brush");
  const [maskView, setMaskView] = React.useState(false), [ready, setReady] = React.useState(false), [busy, setBusy] = React.useState(false), [painting, setPainting] = React.useState(false);
  const [error, setError] = React.useState(""), [overlay, setOverlay] = React.useState(null), [, refresh] = React.useReducer(n => n + 1, 0);
  const root = React.useRef(null), engine = React.useRef(null), source = React.useRef(null), preview = React.useRef(null), brushCursor = React.useRef(null);
  const shapePreview = React.useRef(null), previewDirty = React.useRef(true);
  const pen = React.useRef(new RasterMaskPen()), penHover = React.useRef(null);
  const drag = React.useRef(null), live = React.useRef(false), submitting = React.useRef(false), events = React.useRef(null), frame = React.useRef(null);
  const state = engine.current?.state;
  const [ask, confirmation] = useConfirmation(layer.id);
  const objects = useObjectSelection({ ask, layer, nodeId, workflowContext, enabled: tool === "object" });
  useEditorGeneration(objects.busy, objects.busy ? objects.progress : objects.map && !objects.error ? "Objects ready" : "Check object analysis");
  const [hovered, setHovered] = React.useState(0);
  const selected = objects.map && state?.objectMapUrl === objects.map.url ? state.objectIds || [] : [];
  function render() {
    frame.current = null;
    const outline = shapePreview.current, g = drag.current;
    if (outline) {
      const context = outline.getContext("2d"); context.clearRect(0, 0, outline.width, outline.height);
      if (tool === "object" && objects.map && !handActive) {
        const map = objects.map, selectedIds = new Set(selected), pixels = context.createImageData(outline.width, outline.height);
        for (let y = 0; y < outline.height; y++) for (let x = 0; x < outline.width; x++) {
          const id = objectAt(map, { x: x + .5, y: y + .5 }, outline.width, outline.height);
          if (!id || (!selectedIds.has(id) && id !== hovered)) continue;
          const p = (y * outline.width + x) * 4;
          const mx = Math.min(engine.current.width - 1, Math.floor((x + .5) * engine.current.width / outline.width)), my = Math.min(engine.current.height - 1, Math.floor((y + .5) * engine.current.height / outline.height));
          if (state.exists && state.enabled && !state.mask[my * engine.current.width + mx]) continue;
          const isSelected = selectedIds.has(id);
          pixels.data[p] = isSelected ? 56 : 245; pixels.data[p + 1] = 214; pixels.data[p + 2] = isSelected ? 232 : 49;
          const edge = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => objectAt(map, { x: x + .5 + dx, y: y + .5 + dy }, outline.width, outline.height) !== id);
          pixels.data[p + 3] = edge ? 235 : isSelected ? 100 : 65;
        }
        context.putImageData(pixels, 0, 0);
      }
      if (tool === "pen" && pen.current.points.length) {
        const points = pen.current.points, pixel = engine.current.width / (layer.width * scale);
        context.save(); context.scale(outline.width / engine.current.width, outline.height / engine.current.height);
        const path = !g && penHover.current && !handActive && points.length < maskPenPointLimit ? [...points, penHover.current] : points;
        if (traceMaskPen(context, path)) {
          context.lineWidth = 3 * pixel; context.strokeStyle = "#111"; context.stroke();
          context.lineWidth = pixel; context.strokeStyle = "#fff"; context.stroke();
        }
        const last = points.at(-1);
        if (last.in && last.out) {
          context.beginPath(); context.moveTo(last.in.x, last.in.y); context.lineTo(last.out.x, last.out.y);
          context.strokeStyle = "#e6cf35"; context.lineWidth = pixel; context.stroke();
          for (const handle of [last.in, last.out]) { context.beginPath(); context.arc(handle.x, handle.y, 3 * pixel, 0, Math.PI * 2); context.fillStyle = "#e6cf35"; context.fill(); }
        }
        for (const [index, point] of points.entries()) {
          context.fillStyle = index === points.length - 1 ? "#e6cf35" : "#fff"; context.strokeStyle = "#111"; context.lineWidth = pixel;
          context.fillRect(point.x - 3 * pixel, point.y - 3 * pixel, 6 * pixel, 6 * pixel); context.strokeRect(point.x - 3 * pixel, point.y - 3 * pixel, 6 * pixel, 6 * pixel);
        }
        context.restore();
      } else if (g && g.tool !== "brush") {
        context.save(); context.scale(outline.width / engine.current.width, outline.height / engine.current.height);
        if (traceMaskShape(context, g.tool, g.points, g.constrain)) {
          const pixel = engine.current.width / (layer.width * scale);
          context.lineWidth = 3 * pixel; context.strokeStyle = "#111"; context.stroke();
          context.lineWidth = pixel; context.strokeStyle = "#fff"; context.setLineDash([5 * pixel, 4 * pixel]); context.stroke();
        }
        context.restore();
      }
    }
    if (!previewDirty.current) return;
    previewDirty.current = false;
    const e = engine.current, canvas = preview.current;
    if (!e || !canvas || !source.current) return;
    const { width, height } = canvas, ctx = canvas.getContext("2d", { willReadFrequently: true }), mask = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = y * width + x, p = Math.min(e.height - 1, Math.floor((y + .5) * e.height / height)) * e.width + Math.min(e.width - 1, Math.floor((x + .5) * e.width / width));
      const value = e.state.exists && e.state.enabled ? e.state.mask[p] : 255;
      mask.data[i * 4] = mask.data[i * 4 + 1] = mask.data[i * 4 + 2] = maskView ? e.state.mask[p] : 255; mask.data[i * 4 + 3] = maskView ? 255 : value;
    }
    ctx.putImageData(mask, 0, 0);
    if (!maskView) { ctx.globalCompositeOperation = "source-in"; ctx.drawImage(source.current, 0, 0, width, height); ctx.globalCompositeOperation = "source-over"; }
  }
  const schedule = (pixels = true) => { previewDirty.current ||= pixels; if (!frame.current) frame.current = requestAnimationFrame(() => events.current.render()); };
  React.useEffect(() => {
    live.current = true; let cancelled = false;
    const canvas = document.createElement("canvas"); canvas.className = "raster-stamp-preview"; preview.current = canvas;
    setOverlay(overlayRef.current);
    async function load() {
      const image = await adjustedRasterImage(await loadRasterImage(layer.url), layer), width = image.naturalWidth, height = image.naturalHeight;
      const e = new RasterMaskPixels(width, height);
      const pixels = await loadLayerMask(layer, { width, height });
      if (cancelled) return;
      engine.current = pixels ? new RasterMaskPixels(width, height, pixels, layer.maskEnabled !== false) : e; source.current = image;
      const fit = Math.min(1, 1600 / Math.max(width, height)); canvas.width = Math.max(1, Math.round(width * fit)); canvas.height = Math.max(1, Math.round(height * fit));
      previewRef.current?.appendChild(canvas); setReady(true); onReady(true); schedule();
    }
    load().catch(failure => { if (!cancelled) setError(failure.message); });
    return () => { cancelled = true; live.current = false; cancelAnimationFrame(frame.current); engine.current?.cancel(); canvas.remove(); canvas.width = canvas.height = 1; engine.current = source.current = null; onPainting(false); onReady(false); };
  }, []);
  React.useEffect(schedule, [maskView, overlay, ready]);
  React.useEffect(() => { schedule(false); }, [tool, objects.map, hovered, handActive, scale]);
  function point(event, rect = artboardRef.current.getBoundingClientRect()) {
    return stampWorldToPixel({ x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale }, layer, engine.current);
  }
  function finish(cancel = false) {
    if (cancel && pen.current.active) {
      const g = drag.current; drag.current = null; pen.current.cancel(); penHover.current = null;
      if (g?.element.hasPointerCapture(g.pointerId)) g.element.releasePointerCapture(g.pointerId);
      setPainting(false); onPainting(false); refresh(); schedule(false); return;
    }
    const g = drag.current; if (!g) return; drag.current = null;
    if (g.element.hasPointerCapture(g.pointerId)) g.element.releasePointerCapture(g.pointerId);
    try {
      if (g.tool === "pen") pen.current.finish();
      else if (g.tool === "brush") cancel ? engine.current.cancel() : engine.current.finish();
      else if (!cancel) {
        const coverage = maskShapeCoverage(engine.current.width, engine.current.height, g.tool, g.points, g.constrain);
        if (coverage) engine.current.fill(coverage, g);
      }
    } catch (failure) { setError(failure.message); }
    setPainting(false); onPainting(false); refresh(); schedule();
  }
  function closePen() {
    if (!ready || submitting.current || drag.current || pen.current.points.length < 3) return;
    try {
      const coverage = maskShapeCoverage(engine.current.width, engine.current.height, "pen", pen.current.points);
      if (coverage) engine.current.fill(coverage, { opacity: opacity / 100, reveal });
      pen.current.cancel(); penHover.current = null; refresh(); schedule();
    } catch (failure) { setError(failure.message); }
  }
  function changeTool(value) { if (tool !== value) { finish(true); setTool(value); penHover.current = null; schedule(false); } }
  function begin(event) {
    if (event.button !== 0 || handActive || !ready || submitting.current || drag.current) return;
    event.stopPropagation(); event.preventDefault(); event.currentTarget.focus({ preventScroll: true });
    const p = point(event);
    if (tool === "pen") {
      const first = pen.current.points[0], distance = 7 * engine.current.width / (layer.width * scale);
      if (first && pen.current.points.length >= 3 && Math.hypot(first.x - p.x, first.y - p.y) <= distance) { closePen(); return; }
      try {
        if (!pen.current.begin(p)) return;
        drag.current = { pointerId: event.pointerId, element: event.currentTarget, tool, startX: event.clientX, startY: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId); setPainting(true); onPainting(true); setError(""); penHover.current = null; refresh(); schedule(false);
      } catch (failure) { setError(failure.message); }
      return;
    }
    if (tool === "object") {
      const id = objectAt(objects.map, p, engine.current.width, engine.current.height);
      if (!objects.map || objects.busy) return;
      const pixel = Math.floor(p.y) * engine.current.width + Math.floor(p.x);
      if (id && state.exists && state.enabled && !state.mask[pixel]) return;
      const ids = selectObject(selected, id, event);
      if (JSON.stringify(ids) !== JSON.stringify(selected)) change(() => engine.current.commit({ ...state, objectIds: ids, objectMapUrl: objects.map.url }));
      return;
    }
    drag.current = { pointerId: event.pointerId, element: event.currentTarget, tool, points: [p], constrain: event.shiftKey, opacity: opacity / 100, reveal };
    event.currentTarget.setPointerCapture(event.pointerId); setPainting(true); onPainting(true); setError("");
    if (tool === "brush") { engine.current.begin({ size, hardness: hardness / 100, opacity: opacity / 100, reveal }); engine.current.paint(p); }
    schedule(tool === "brush");
  }
  function move(event) {
    if (!ready || handActive) return;
    const rect = artboardRef.current.getBoundingClientRect();
    const p = point(event, rect), cursor = brushCursor.current;
    if (tool === "pen") {
      const g = drag.current;
      if (g?.pointerId === event.pointerId) {
        if (event.type === "pointermove") { event.preventDefault(); event.stopPropagation(); }
        if (Math.hypot(event.clientX - g.startX, event.clientY - g.startY) >= 3) {
          try { pen.current.curve(p); } catch (failure) { finish(true); setError(failure.message); }
        }
      } else penHover.current = p;
      schedule(false); return;
    }
    if (tool === "object") { setHovered(objectAt(objects.map, p, engine.current.width, engine.current.height)); return; }
    if (cursor) { cursor.style.left = `${p.x / engine.current.width * 100}%`; cursor.style.top = `${p.y / engine.current.height * 100}%`; }
    const g = drag.current; if (g?.pointerId !== event.pointerId) return;
    if (event.type === "pointermove") { event.preventDefault(); event.stopPropagation(); }
    if (g.tool === "brush" || g.tool === "lasso") {
      for (const sample of editorPointerSamples(event)) {
        const at = point(sample, rect);
        if (g.tool === "brush") { engine.current.paint(at); continue; }
        const last = g.points.at(-1);
        if (Math.hypot(at.x - last.x, at.y - last.y) < 1) continue;
        if (g.points.length >= maskShapePointLimit) { finish(true); setError("This lasso is too long. Draw a smaller area or use several shapes."); return; }
        g.points.push(at);
      }
    } else g.points = [g.points[0], p];
    g.constrain = event.shiftKey;
    schedule(g.tool === "brush");
  }
  useEditorPointer(drag, move, finish);
  function change(run) { if (!ready || submitting.current || drag.current || pen.current.active) return; run(); setError(""); refresh(); schedule(); }
  function undo(redo = false) {
    if (!ready || submitting.current) return;
    finish();
    if (pen.current.active) { pen.current.undo(redo); penHover.current = null; refresh(); schedule(false); }
    else change(() => engine.current.undo(redo));
  }
  useEditorToolHistory(undo, pen.current.active ? pen.current.past.length || painting : engine.current?.past.length || painting,
    pen.current.active ? pen.current.future.length : engine.current?.future.length, !ready || busy);
  async function discard() { if (submitting.current) return; finish(true); if (!engine.current?.state.changed || await ask({ title: "Discard mask changes?", message: "Your original layer will be kept.", action: "Discard" })) onDiscard(); }
  events.current = { render, finish, discard, schedule, closePen, undo };
  React.useEffect(() => {
    const host = root.current.closest(".image-layers-dialog");
    const cancel = () => events.current.finish(true), visibility = () => { if (document.hidden) cancel(); };
    const key = event => {
      if (event.isComposing || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable) return;
      if (event.key === "Shift" && drag.current && ["circle", "rectangle"].includes(drag.current.tool)) { drag.current.constrain = event.type === "keydown"; events.current.schedule(false); }
      if (pen.current.active && event.type === "keydown" && !event.metaKey && !event.ctrlKey && !event.altKey && ["Enter", "Backspace", "Delete"].includes(event.key)) {
        event.preventDefault(); event.stopPropagation(); event.key === "Enter" ? events.current.closePen() : events.current.undo();
      }
      if (event.key === "Escape" && event.type === "keydown") { event.preventDefault(); event.stopPropagation(); drag.current || pen.current.active ? cancel() : events.current.discard(); }
    };
    host.addEventListener("keydown", key, true); host.addEventListener("keyup", key, true); window.addEventListener("blur", cancel); document.addEventListener("visibilitychange", visibility);
    return () => { host.removeEventListener("keydown", key, true); host.removeEventListener("keyup", key, true); window.removeEventListener("blur", cancel); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  function makeObjectMask() {
    try {
      const mask = objectSelectionMask(objects.map, selected, engine.current.width, engine.current.height, state);
      change(() => engine.current.commit({ ...state, mask, objectIds: [], exists: true, enabled: true, changed: true }));
      setTool("brush"); setHovered(0); setMaskView(false);
    } catch (failure) { setError(failure.message); }
  }
  React.useEffect(() => { setHovered(0); }, [objects.map]);
  async function accept(extract = false) {
    if (submitting.current || !ready || drag.current || pen.current.active || (extract ? !selected.length || !objects.map : !state.changed)) return;
    submitting.current = true; setBusy(true); setError("");
    try {
      if (state.changed || extract) {
        let patch = null;
        if (state.exists || extract) {
          const pixels = extract ? objectSelectionMask(objects.map, selected, engine.current.width, engine.current.height, state) : state.mask;
          const canvas = maskCanvas(pixels, engine.current.width, engine.current.height), blob = await canvasPng(canvas); canvas.width = canvas.height = 1;
          if (!live.current) return;
          const form = new FormData(); form.append("asset", blob, `layer-mask-${crypto.randomUUID()}.png`); appendWorkflowContextFormFields(form, workflowContext);
          const { response, data } = await nodeApi.uploadAsset(form, "Save layer mask");
          if (!live.current) return;
          if (!response.ok || !data?.asset?.localUrl) throw new Error(data?.error || "Could not save the mask. Your changes are still here.");
          patch = { maskUrl: data.asset.localUrl, maskEnabled: extract || state.enabled };
        }
        extract ? onExtract(patch) : onApply(patch);
      }
      if (!live.current) return;
      onDiscard();
    } catch (failure) { if (live.current) setError(failure.message); }
    finally { submitting.current = false; if (live.current) setBusy(false); }
  }
  const disabled = !ready || busy || painting;
  return <div className="raster-layer-edit raster-mask-panel" ref={root} aria-label="Layer Mask" aria-busy={busy}>
    {confirmation}
    <div className="raster-edit-heading"><strong>Layer Mask</strong><Icon label="Close mask tools" disabled={busy} onClick={discard}><X size={17} /></Icon></div>
    <span className="raster-edit-name">{layer.name}</span>
    <fieldset disabled={disabled}>
      <div className="raster-mask-toolbar">
        <div className="raster-mask-segment" role="group" aria-label="Mask tools">{[["brush", Brush, "Brush mask", "Brush mask"], ["circle", Circle, "Circle mask", "Circle/ellipse mask; hold Shift for a circle"], ["rectangle", Square, "Rectangle mask", "Rectangle mask; hold Shift for a square"], ["lasso", Lasso, "Lasso mask", "Freehand lasso mask"], ["pen", PenTool, "Pen mask", "Pen mask: click points, drag for curves; click the first point or press Enter to close; Escape cancels"], ["object", ScanSearch, "Object Select", "Object Select; Shift adds, Option/Alt subtracts"]].map(([value, ToolIcon, label, title]) => <Icon key={value} label={label} title={title} aria-pressed={tool === value} onClick={() => changeTool(value)}><ToolIcon size={17} /></Icon>)}</div>
        {tool !== "object" && <div className="raster-mask-segment raster-mask-behavior" role="group" aria-label="Mask behavior"><Icon label="Hide" disabled={pen.current.active} aria-pressed={!reveal} onClick={() => setReveal(false)}><EyeOff size={17} /></Icon><Icon label="Reveal" disabled={pen.current.active} aria-pressed={reveal} onClick={() => setReveal(true)}><Eye size={17} /></Icon></div>}
      </div>
      {tool === "object" && <div className="raster-object-controls">
        <div className="raster-object-status"><span>{objects.map ? `${objects.map.objects.length} objects / ${selected.length} selected` : "Nano Banana 3 / Fal"}</span>{objects.map ? <Icon label="Find Objects Again" title="Find objects again (new paid analysis)" disabled={objects.busy || !objects.canStart} onClick={objects.start}><RefreshCw size={17} /></Icon> : <small>Variable cost</small>}</div>
        {objects.busy ? <span role="status"><LoaderCircle className="layers-export-spinner" size={17} />{objects.progress}</span>
          : !objects.canStart ? <button type="button" onClick={objects.check}><RefreshCw size={17} />Check Request</button>
          : !objects.map && <button type="button" title="Analyze this layer once; variable Fal usage charge" onClick={objects.start}><ScanSearch size={17} />Find Objects</button>}
        {objects.map && <div className="raster-object-actions"><button type="button" disabled={!selected.length || objects.busy} onClick={makeObjectMask}><Scan size={17} />Make Mask</button><button type="button" disabled={!selected.length || objects.busy || !onExtract} title="Copy the selected pixels into a new masked layer; keep the original unchanged" onClick={() => accept(true)}><Layers2 size={17} />Extract to Layer</button></div>}
        {objects.error && <p className="layers-error" role="alert">{objects.error}</p>}
      </div>}
      {tool !== "object" && [...(tool === "brush" ? [{ name: "Size", label: "Mask brush size", value: size, set: setSize, min: 1, max: 1000, unit: "px" }, { name: "Hardness", label: "Mask brush hardness", value: hardness, set: setHardness, min: 0, max: 100, unit: "%" }] : []), { name: "Opacity", label: "Mask opacity", value: opacity, set: setOpacity, min: 1, max: 100, unit: "%" }].map(control => <label className="raster-stamp-slider" key={control.name}><span>{control.name}</span><output>{control.value}{control.unit}</output><input aria-label={control.label} type="range" min={control.min} max={control.max} value={control.value} disabled={pen.current.active} onChange={event => control.set(Number(event.target.value))} /></label>)}
      <details className="raster-edit-settings"><summary>Mask Settings</summary><div className="layers-actions raster-mask-settings">
        <Icon label={state?.enabled ? "Disable mask" : "Enable mask"} disabled={!state?.exists || pen.current.active} onClick={() => change(() => engine.current.action("toggle"))}>{state?.enabled ? <Eye size={17} /> : <EyeOff size={17} />}</Icon>
        <Icon label="View mask" aria-pressed={maskView} onClick={() => setMaskView(value => !value)}><Scan size={17} /></Icon>
        <Icon label="Invert mask" disabled={pen.current.active} onClick={() => change(() => engine.current.action("invert"))}><Contrast size={17} /></Icon>
        <Icon label="Reset mask to reveal all" disabled={pen.current.active} onClick={() => change(() => engine.current.action("reset"))}><RotateCcw size={17} /></Icon>
        <Icon label="Remove mask" disabled={!state?.exists || pen.current.active} onClick={() => change(() => engine.current.action("remove"))}><Trash2 size={17} /></Icon>
      </div></details>
    </fieldset>
    {!ready && !error && <span role="status"><LoaderCircle className="layers-export-spinner" size={17} />Loading layer...</span>}
    {error && <p className="layers-error" role="alert">{error}</p>}
    {(tool !== "object" || state?.changed) && <button type="button" className="layers-save" disabled={disabled || pen.current.active || !state?.changed} onClick={() => accept()}>{busy ? <LoaderCircle className="layers-export-spinner" size={17} /> : <Check size={17} />}Apply Mask</button>}
    {overlay && createPortal(<div className="raster-mask-surface" role="img" aria-label="Layer mask painting area" tabIndex={0} style={{ pointerEvents: handActive || busy || !ready ? "none" : "auto", cursor: tool === "object" ? "crosshair" : undefined }} onPointerDown={begin} onPointerMove={move} onPointerLeave={() => { setHovered(0); penHover.current = null; schedule(false); }}>
      {ready && <canvas ref={shapePreview} className="raster-mask-shape-preview" aria-hidden="true" width={preview.current.width} height={preview.current.height} />}
      {tool === "brush" && !handActive && ready && <span ref={brushCursor} className="raster-mask-cursor" style={{ width: `${size / engine.current.width * 100}%`, height: `${size / engine.current.height * 100}%` }} />}
    </div>, overlay)}
  </div>;
}
