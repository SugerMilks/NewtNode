import React from "react";
import { useConfirmation } from "./ConfirmationDialog.jsx";
import { createPortal } from "react-dom";
import { ArrowLeftRight, Check, LoaderCircle, X } from "lucide-react";
import RasterColorControl from "./RasterColorControl.jsx";
import { bucketPixels, checkPaintImage, constrainGradient, RasterPaintHistory } from "../rasterPaint.js";
import { gradientPixels, uploadRasterCanvas } from "../rasterPaintCanvas.js";
import { loadRasterImage, loadLayerMask } from "../rasterMaskCanvas.js";
import { adjustedRasterImage } from "../rasterAdjustmentCanvas.js";
import { stampWorldToPixel, stampPixelToWorld } from "../rasterCloneStamp.js";
import { useEditorToolHistory } from "./useEditorUndo.js";

export default function RasterPaintPanel({ layer, mode, previewRef, overlayRef, artboardRef, scale, handActive, workflowContext, onReady, onApply, onDiscard, onPainting }) {
  const [ask, confirmation] = useConfirmation(layer.id);
  const [ready, setReady] = React.useState(false), [error, setError] = React.useState(""), [saving, setSaving] = React.useState(false);
  const [color, setColor] = React.useState("#ffffff"), [endColor, setEndColor] = React.useState("#000000");
  const [toTransparent, setToTransparent] = React.useState(false), [reverse, setReverse] = React.useState(false);
  const [tolerance, setTolerance] = React.useState(24), [opacity, setOpacity] = React.useState(100), [contiguous, setContiguous] = React.useState(true);
  const [lockAlpha, setLockAlpha] = React.useState(false), [radial, setRadial] = React.useState(false), [overlay, setOverlay] = React.useState(null);
  const [painting, setPainting] = React.useState(false), [line, setLine] = React.useState(null), [, refresh] = React.useReducer(n => n + 1, 0);
  const canvas = React.useRef(null), history = React.useRef(null), mask = React.useRef(null), drag = React.useRef(null), raf = React.useRef(null);
  const live = React.useRef(false), submitting = React.useRef(false), root = React.useRef(null), events = React.useRef(null);
  React.useEffect(() => {
    let cancelled = false; live.current = true;
    const preview = document.createElement("canvas"); canvas.current = preview; preview.className = "raster-stamp-preview"; setOverlay(overlayRef.current);
    (async () => {
      const image = await adjustedRasterImage(await loadRasterImage(layer.url), layer);
      if (cancelled) return;
      const width = image.naturalWidth, height = image.naturalHeight;
      checkPaintImage({ width, height, data: { length: width * height * 4 } });
      mask.current = layer.maskUrl && layer.maskEnabled !== false ? await loadLayerMask(layer, { width, height }) : null;
      if (cancelled) return;
      preview.width = width; preview.height = height;
      const ctx = preview.getContext("2d", { willReadFrequently: true }); ctx.drawImage(image, 0, 0);
      history.current = new RasterPaintHistory(ctx.getImageData(0, 0, width, height));
      previewRef.current?.appendChild(preview); setReady(true); onReady(true);
    })().catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; live.current = false; cancelAnimationFrame(raf.current); preview.remove(); preview.width = preview.height = 1; history.current = null; onReady(false); onPainting(false); };
  }, []);
  function flush(image = history.current?.image) { if (image) canvas.current.getContext("2d").putImageData(new ImageData(image.data, image.width, image.height), 0, 0); }
  function finish(cancel = false) {
    const g = drag.current; if (!g) return;
    cancelAnimationFrame(raf.current); drag.current = null;
    if (!cancel) try { history.current.replace(gradientPixels(history.current.image, g.start, g.end, g.settings)); } catch (e) { setError(e.message); }
    flush(); if (g.element.hasPointerCapture(g.id)) g.element.releasePointerCapture(g.id);
    setPainting(false); onPainting(false); setLine(null); refresh();
  }
  function undo(redo = false) { if (!ready || submitting.current) return; finish(true); history.current.undo(redo); flush(); refresh(); }
  async function discard() { if (!submitting.current) { finish(true); if (!history.current?.changed || await ask({ title: "Discard paint changes?", message: "Your original layer will be kept.", action: "Discard" })) onDiscard(); } }
  useEditorToolHistory(undo, history.current?.past.length || painting, history.current?.future.length, !ready || saving);
  events.current = { finish, discard };
  React.useEffect(() => {
    const cancel = () => events.current.finish(true), visibility = () => { if (document.hidden) cancel(); };
    const key = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); drag.current ? cancel() : events.current.discard(); } };
    const parent = root.current.closest(".image-layers-dialog"); parent.addEventListener("keydown", key, true); window.addEventListener("blur", cancel); document.addEventListener("visibilitychange", visibility);
    return () => { parent.removeEventListener("keydown", key, true); window.removeEventListener("blur", cancel); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  const settings = { color, endColor, tolerance, opacity: opacity / 100, contiguous, lockAlpha, radial, mask: mask.current, toTransparent, reverse };
  function point(e) { const rect = artboardRef.current.getBoundingClientRect(); const world = { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale }; return { world, pixel: stampWorldToPixel(world, layer, history.current.image) }; }
  function begin(e) {
    if (e.button !== 0 || handActive || !ready || submitting.current || drag.current) return;
    e.preventDefault(); e.stopPropagation(); e.currentTarget.focus({ preventScroll: true }); setError("");
    const p = point(e);
    if (mode === "bucket") { try { history.current.replace(bucketPixels(history.current.image, p.pixel, settings)); flush(); refresh(); } catch (reason) { setError(reason.message); } return; }
    drag.current = { start: p.pixel, end: p.pixel, world: p.world, settings, element: e.currentTarget, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId); setPainting(true); onPainting(true);
  }
  function move(e) {
    const g = drag.current; if (!g || g.id !== e.pointerId) return;
    e.preventDefault(); e.stopPropagation(); const p = point(e); g.end = constrainGradient(g.start, p.pixel, e.shiftKey);
    setLine({ start: g.world, end: stampPixelToWorld(g.end, layer, history.current.image) });
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => { if (drag.current !== g) return; try { flush(gradientPixels(history.current.image, g.start, g.end, g.settings)); } catch (reason) { setError(reason.message); finish(true); } });
  }
  async function apply() {
    if (submitting.current || !history.current?.changed || drag.current) return;
    submitting.current = true; setSaving(true); setError("");
    try { const url = await uploadRasterCanvas(canvas.current, workflowContext, mode); if (live.current) await onApply(url); }
    catch (e) { if (live.current) setError(e.message); }
    finally { if (live.current) { submitting.current = false; setSaving(false); } }
  }
  const disabled = saving || painting || !ready;
  return <div ref={root} className="raster-paint-panel">
    {confirmation}
    <div className="layers-panel-header"><strong>{mode === "bucket" ? "Paint Bucket" : "Gradient"}</strong><button type="button" title="Close paint tool" aria-label="Close paint tool" disabled={saving} onClick={discard}><X size={18} /></button></div>
    <fieldset disabled={disabled} className="raster-tool-settings">
      <RasterColorControl label={mode === "bucket" ? "Fill color" : "Start color"} value={color} onChange={setColor} disabled={disabled} onError={setError} />
      {mode === "gradient" && <>
        <label className="raster-tool-check"><input type="checkbox" checked={toTransparent} onChange={e => { setToTransparent(e.target.checked); setReverse(false); }} />Color to Transparent</label>
        {!toTransparent && <RasterColorControl label="End color" value={endColor} onChange={setEndColor} disabled={disabled} onError={setError} />}
        <div className="raster-tool-segments"><button type="button" aria-pressed={!radial} onClick={() => setRadial(false)}>Linear</button><button type="button" aria-pressed={radial} onClick={() => setRadial(true)}>Radial</button><button type="button" aria-label="Reverse gradient" title="Reverse gradient" aria-pressed={toTransparent ? reverse : undefined} onClick={() => { if (toTransparent) setReverse(value => !value); else { setColor(endColor); setEndColor(color); } }}><ArrowLeftRight size={17} /></button></div>
      </>}
      <label className="raster-tool-range"><span>Opacity</span><output>{opacity}%</output><input aria-label="Paint opacity" type="range" min="1" max="100" value={opacity} onChange={e => setOpacity(Number(e.target.value))} /></label>
      {mode === "bucket" && <><label className="raster-tool-range"><span>Tolerance</span><output>{tolerance}</output><input aria-label="Fill tolerance" type="range" min="0" max="255" value={tolerance} onChange={e => setTolerance(Number(e.target.value))} /></label><label className="raster-tool-check"><input type="checkbox" checked={contiguous} onChange={e => setContiguous(e.target.checked)} />Contiguous</label></>}
      <label className="raster-tool-check"><input type="checkbox" checked={lockAlpha} onChange={e => setLockAlpha(e.target.checked)} />Lock transparency</label>
    </fieldset>
    {!ready && !error && <span role="status"><LoaderCircle size={18} className="layers-export-spinner" />Loading layer...</span>}
    {error && <p className="layers-error" role="alert">{error}</p>}
    <button type="button" className="layers-save raster-tool-apply" disabled={disabled || !history.current?.changed} onClick={apply}>{saving ? <LoaderCircle className="layers-export-spinner" size={17} /> : <Check size={17} />}Apply {mode === "bucket" ? "Fill" : "Gradient"}</button>
    {overlay && createPortal(<div className="raster-stamp-surface" role="img" aria-label={`${mode === "bucket" ? "Paint Bucket" : "Gradient"} image`} tabIndex={0} style={{ pointerEvents: handActive || saving || !ready ? "none" : "auto" }} onPointerDown={begin} onPointerMove={move} onPointerUp={e => { if (drag.current?.id === e.pointerId) finish(); }} onPointerCancel={() => finish(true)} onLostPointerCapture={() => finish(true)}>
      {line && <span className="raster-gradient-line" style={{ left: line.start.x * scale, top: line.start.y * scale, width: Math.hypot(line.end.x - line.start.x, line.end.y - line.start.y) * scale, transform: `rotate(${Math.atan2(line.end.y - line.start.y, line.end.x - line.start.x)}rad)` }} />}
    </div>, overlay)}
  </div>;
}
