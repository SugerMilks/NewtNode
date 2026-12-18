import React from "react";
import { useConfirmation } from "./ConfirmationDialog.jsx";
import { canvasLayerBlend } from "../rasterLayerBlend.js";
import { createPortal } from "react-dom";
import { Check, Crosshair, LoaderCircle, Redo2, Stamp, Undo2, X } from "lucide-react";
import { CloneStampPixels, cloneStampPixelLimit, stampPixelToWorld, stampWorldToPixel } from "../rasterCloneStamp.js";
import { rasterLayerVisible } from "../rasterLayerFolders.js";
import { appendWorkflowContextFormFields } from "../workflowContext.js";
import { nodeApi } from "../api/newtApi.js";
import { loadLayerMask, maskedRasterImage } from "../rasterMaskCanvas.js";
import { adjustedRasterImage } from "../rasterAdjustmentCanvas.js";
import { useEditorToolHistory } from "./useEditorUndo.js";
import { editorPointerSamples, useEditorPointer } from "./useEditorPointer.js";

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load a layer for sampling. Your original layers are unchanged."));
    image.src = url;
  });
}
const png = canvas => new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not prepare the stamped layer.")), "image/png"));

export default function RasterCloneStampPanel({ layer, document: doc, previewRef, overlayRef, artboardRef, scale, handActive, workflowContext, onReady, onApply, onDiscard, onPainting }) {
  const [ask, confirmation] = useConfirmation(layer.id);
  const [ready, setReady] = React.useState(false), [error, setError] = React.useState("");
  const [sampleMode, setSampleMode] = React.useState("layer"), [sampleReady, setSampleReady] = React.useState(false);
  const [size, setSize] = React.useState(40), [hardness, setHardness] = React.useState(75), [opacity, setOpacity] = React.useState(100);
  const [aligned, setAligned] = React.useState(true), [lockAlpha, setLockAlpha] = React.useState(false);
  const [picking, setPicking] = React.useState(false), [anchor, setAnchor] = React.useState(null), [cursor, setCursor] = React.useState(null);
  const [optionHeld, setOptionHeld] = React.useState(false);
  const [painting, setPainting] = React.useState(false), [saving, setSaving] = React.useState(false), [, refresh] = React.useReducer(value => value + 1, 0);
  const engine = React.useRef(null), preview = React.useRef(null), images = React.useRef(new Map()), drag = React.useRef(null), offset = React.useRef(null);
  const masks = React.useRef(new Map());
  const live = React.useRef(false), submitting = React.useRef(false), events = React.useRef(null), keyboardRoot = React.useRef(null);
  const [overlay, setOverlay] = React.useState(null);
  const contextKey = JSON.stringify(workflowContext || {});

  React.useEffect(() => {
    let cancelled = false; live.current = true;
    const canvas = document.createElement("canvas");
    preview.current = canvas; canvas.className = "raster-stamp-preview";
    setOverlay(overlayRef.current);
    loadImage(layer.url).then(image => adjustedRasterImage(image, layer)).then(async image => {
      if (cancelled) return;
      if (image.naturalWidth * image.naturalHeight > cloneStampPixelLimit) throw new Error("This layer exceeds Clone Stamp's 36-megapixel limit.");
      const mask = layer.maskUrl && layer.maskEnabled !== false ? await loadLayerMask(layer, { width: image.naturalWidth, height: image.naturalHeight }) : null;
      if (cancelled) return;
      if (mask) masks.current.set(layer.id, mask);
      canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      engine.current = new CloneStampPixels(ctx.getImageData(0, 0, canvas.width, canvas.height));
      previewRef.current?.appendChild(canvas);
      setReady(true); onReady(true);
    }).catch(reason => { if (!cancelled) setError(reason.message); });
    return () => {
      cancelled = true; live.current = false; engine.current?.cancel(); engine.current = null;
      canvas.remove(); canvas.width = canvas.height = 1; images.current.clear(); masks.current.clear(); onPainting(false); onReady(false);
    };
  }, [layer.url, layer.id, contextKey]);

  React.useEffect(() => {
    let cancelled = false;
    setSampleReady(false);
    if (sampleMode !== "visible") return;
    const visible = doc.layers.filter(item => item.id !== layer.id && rasterLayerVisible(item, doc.folders));
    async function prepare() {
      if (doc.width * doc.height > cloneStampPixelLimit) throw new Error("All Visible Layers sampling supports documents up to 36 megapixels.");
      for (const item of visible) {
        if (!images.current.has(item.id)) {
          const image = await adjustedRasterImage(await loadImage(item.url), item);
          if (cancelled) return;
          images.current.set(item.id, image);
        }
        if (item.maskUrl && item.maskEnabled !== false && !masks.current.has(item.id)) {
          const image = images.current.get(item.id);
          const mask = await loadLayerMask(item, { width: image.naturalWidth, height: image.naturalHeight });
          if (cancelled) return;
          masks.current.set(item.id, mask);
        }
      }
      if (!cancelled) setSampleReady(true);
    }
    prepare().catch(reason => { if (!cancelled) setError(reason.message); });
    return () => { cancelled = true; };
  }, [sampleMode, doc.layers, doc.folders, layer.id]);

  function flush() {
    const pixels = engine.current, bounds = pixels?.dirty;
    if (bounds) {
      preview.current.getContext("2d").putImageData(pixels.image, 0, 0, bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top);
      pixels.dirty = null;
    }
  }
  function finish(cancel = false) {
    const gesture = drag.current; if (!gesture) return;
    drag.current = null;
    const pixels = engine.current;
    if (cancel) pixels?.cancel();
    else pixels?.finish();
    flush();
    if (gesture.element.hasPointerCapture(gesture.pointerId)) gesture.element.releasePointerCapture(gesture.pointerId);
    onPainting(false); setPainting(false); refresh();
  }
  async function discard() {
    if (submitting.current) return;
    finish(true);
    if (!engine.current?.changed || await ask({ title: "Discard stamp strokes?", message: "Your original layer will be kept.", action: "Discard" })) onDiscard();
  }
  function undo(redo = false) {
    if (submitting.current) return;
    finish();
    engine.current?.undo(redo); flush(); refresh();
  }
  useEditorToolHistory(undo, engine.current?.past.length || painting, engine.current?.future.length, !ready || saving);
  useEditorPointer(drag, move, finish);
  events.current = { finish, discard, undo };
  React.useEffect(() => {
    const cancel = () => { setOptionHeld(false); setCursor(null); };
    const visibility = () => { if (document.hidden) cancel(); };
    const root = keyboardRoot.current.closest(".image-layers-dialog");
    const modifiers = event => setOptionHeld(event.altKey && !event.ctrlKey && !event.metaKey);
    const focusOut = event => { if (!root.contains(event.relatedTarget)) setOptionHeld(false); };
    const key = event => {
      if (event.isComposing) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); drag.current ? events.current.finish(true) : events.current.discard(); return; }
    };
    root.addEventListener("keydown", key, true);
    root.addEventListener("focusout", focusOut);
    window.addEventListener("keydown", modifiers, true); window.addEventListener("keyup", modifiers, true);
    window.addEventListener("blur", cancel); document.addEventListener("visibilitychange", visibility);
    return () => {
      root.removeEventListener("keydown", key, true); root.removeEventListener("focusout", focusOut);
      window.removeEventListener("keydown", modifiers, true); window.removeEventListener("keyup", modifiers, true);
      window.removeEventListener("blur", cancel); document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  function worldPoint(event, rect = artboardRef.current.getBoundingClientRect()) {
    return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
  }
  function snapshot() {
    const pixels = engine.current.image;
    if (sampleMode === "layer") return { width: pixels.width, height: pixels.height, data: pixels.data.slice() };
    const canvas = document.createElement("canvas"); canvas.width = doc.width; canvas.height = doc.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    for (const item of doc.layers.filter(item => rasterLayerVisible(item, doc.folders))) {
      let image = item.id === layer.id ? preview.current : images.current.get(item.id);
      if (!image) throw new Error("A sample layer is still loading. Please try again.");
      const masked = masks.current.get(item.id) ? maskedRasterImage(image, masks.current.get(item.id)) : null;
      if (masked) image = masked;
      ctx.save(); ctx.globalCompositeOperation = canvasLayerBlend(item); ctx.globalAlpha = item.opacity; ctx.translate(item.x + item.width / 2, item.y + item.height / 2);
      ctx.rotate((item.rotation || 0) * Math.PI / 180); ctx.scale(item.flipX ? -1 : 1, item.flipY ? -1 : 1);
      ctx.drawImage(image, -item.width / 2, -item.height / 2, item.width, item.height); ctx.restore();
      if (masked) masked.width = masked.height = 1;
    }
    const result = ctx.getImageData(0, 0, canvas.width, canvas.height); canvas.width = canvas.height = 1; return result;
  }
  function begin(event) {
    if (event.button !== 0 || handActive || submitting.current || !ready || drag.current) return;
    event.preventDefault(); event.stopPropagation(); event.currentTarget.focus({ preventScroll: true });
    const world = worldPoint(event); setCursor(world);
    const samplingModifier = event.altKey && !event.ctrlKey && !event.metaKey;
    setOptionHeld(samplingModifier);
    if (samplingModifier || picking) { setAnchor(world); offset.current = null; setPicking(false); setError(""); return; }
    if (!anchor) { setPicking(true); return; }
    if (sampleMode === "visible" && !sampleReady) return;
    try {
      const source = snapshot(), dimensions = engine.current.image;
      if (!aligned || !offset.current) offset.current = { x: anchor.x - world.x, y: anchor.y - world.y };
      const delta = { ...offset.current };
      const sampleAt = point => {
        const at = stampPixelToWorld(point, layer, dimensions), sample = { x: at.x + delta.x, y: at.y + delta.y };
        return sampleMode === "layer" ? stampWorldToPixel(sample, layer, dimensions) : sample;
      };
      // Resolve the transform once, not twice per sampled pixel in a large brush.
      const origin = sampleAt({ x: 0, y: 0 }), unitX = sampleAt({ x: 1, y: 0 }), unitY = sampleAt({ x: 0, y: 1 });
      engine.current.begin({ source, size, hardness: hardness / 100, opacity: opacity / 100, lockAlpha, map: point => ({
        x: origin.x + (unitX.x - origin.x) * point.x + (unitY.x - origin.x) * point.y,
        y: origin.y + (unitX.y - origin.y) * point.x + (unitY.y - origin.y) * point.y
      }) });
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { pointerId: event.pointerId, element: event.currentTarget };
      onPainting(true); setPainting(true); setError("");
      engine.current.paint(stampWorldToPixel(world, layer, dimensions)); flush();
    } catch (reason) { finish(true); engine.current?.cancel(); setError(reason.message); }
  }
  function move(event) {
    if (event.pointerType !== "touch") setOptionHeld(event.altKey && !event.ctrlKey && !event.metaKey);
    if (handActive) return;
    const rect = artboardRef.current.getBoundingClientRect();
    setCursor(worldPoint(event, rect));
    if (drag.current?.pointerId !== event.pointerId || event.type === "pointerenter") return;
    if (event.type === "pointermove") { event.preventDefault(); event.stopPropagation(); }
    for (const sample of editorPointerSamples(event)) {
      engine.current.paint(stampWorldToPixel(worldPoint(sample, rect), layer, engine.current.image));
    }
    if (event.type !== "pointerup") flush();
  }
  async function apply() {
    if (submitting.current || drag.current || !engine.current?.changed) return;
    submitting.current = true; setSaving(true); setError("");
    try {
      const blob = await png(preview.current);
      if (!live.current) return;
      const form = new FormData(); form.append("asset", blob, `clone-stamp-${crypto.randomUUID()}.png`);
      appendWorkflowContextFormFields(form, workflowContext);
      const { response, data } = await nodeApi.uploadAsset(form, "Save stamped layer");
      if (!live.current) return;
      if (!response.ok || !data?.asset?.localUrl) throw new Error(data?.error || "Could not save the stamped layer. Your strokes are still here; try Apply again.");
      onApply(data.asset.localUrl);
    } catch (reason) { if (live.current) setError(reason.message); }
    finally { submitting.current = false; if (live.current) setSaving(false); }
  }
  const disabled = !ready || saving || painting;
  const sourcePicking = (picking || optionHeld) && !painting;
  const sourcePoint = sourcePicking ? cursor : anchor && (cursor && offset.current && (aligned || painting) ? { x: cursor.x + offset.current.x, y: cursor.y + offset.current.y } : anchor);
  const dimensions = engine.current?.image;
  return <div className="raster-layer-edit raster-clone-stamp" ref={keyboardRoot}>
    {confirmation}
    <div className="raster-edit-heading"><strong><Stamp size={17} />Clone Stamp</strong><button type="button" title="Close Clone Stamp" aria-label="Close Clone Stamp" onClick={discard} disabled={saving}><X size={17} /></button></div>
    <div className="raster-edit-name" title={layer.name}>{layer.name}</div>
    <fieldset disabled={disabled}>
      <label>Sample<select aria-label="Stamp sample" value={sampleMode} onChange={event => { setSampleMode(event.target.value); offset.current = null; setError(""); }}><option value="layer">Current Layer</option><option value="visible">All Visible Layers</option></select></label>
      <div className="layers-actions"><button type="button" aria-label="Choose stamp source" title="Choose a source, or Option/Alt-click the image" aria-pressed={sourcePicking} onClick={() => setPicking(value => !value)}><Crosshair size={18} /></button><span className="raster-stamp-source-status" role="status">{sourcePicking ? "Choose source" : anchor ? "Source set" : "No source"}</span></div>
      {[{ label: "Size", value: size, set: setSize, min: 1, max: 500, unit: "px" }, { label: "Hardness", value: hardness, set: setHardness, min: 0, max: 100, unit: "%" }, { label: "Opacity", value: opacity, set: setOpacity, min: 1, max: 100, unit: "%" }].map(control => <label key={control.label} className="raster-stamp-slider"><span>{control.label}</span><output>{control.value}{control.unit}</output><input type="range" aria-label={`Stamp ${control.label.toLowerCase()}`} min={control.min} max={control.max} value={control.value} onChange={event => control.set(Number(event.target.value))} /></label>)}
      <label className="raster-stamp-toggle" title="Keep the source offset between strokes"><input type="checkbox" checked={aligned} onChange={event => { setAligned(event.target.checked); offset.current = null; }} />Aligned</label>
      <label className="raster-stamp-toggle" title="Preserve the layer's existing transparent edges"><input type="checkbox" checked={lockAlpha} onChange={event => setLockAlpha(event.target.checked)} />Lock Transparency</label>
    </fieldset>
    <div className="layers-actions"><button type="button" aria-label="Undo stamp stroke" title="Undo stamp stroke (Command/Ctrl Z)" disabled={disabled || !engine.current?.past.length} onClick={() => undo()}><Undo2 size={18} /></button><button type="button" aria-label="Redo stamp stroke" title="Redo stamp stroke (Command/Ctrl Shift Z)" disabled={disabled || !engine.current?.future.length} onClick={() => undo(true)}><Redo2 size={18} /></button></div>
    {(!ready && !error || sampleMode === "visible" && !sampleReady && !error) && <span role="status"><LoaderCircle size={18} className="layers-export-spinner" />Loading layers...</span>}
    {error && <p role="alert" className="layers-error">{error}</p>}
    <button type="button" className="layers-save" disabled={disabled || !engine.current?.changed} onClick={apply}>{saving ? <LoaderCircle size={17} className="layers-export-spinner" /> : <Check size={17} />}Apply Stamp</button>
    {overlay && createPortal(<div className={`raster-stamp-surface ${sourcePicking ? "picking" : ""}`} role="img" aria-label="Clone Stamp image" tabIndex={0} style={{ pointerEvents: handActive || saving || !ready ? "none" : "auto" }}
      onPointerDown={begin} onPointerEnter={move} onPointerMove={move} onPointerLeave={() => { if (!drag.current) setCursor(null); }}>
      {!handActive && !saving && cursor && dimensions && !sourcePicking && <span className="raster-stamp-brush" style={{ left: cursor.x * scale, top: cursor.y * scale, width: size / dimensions.width * layer.width * scale, height: size / dimensions.height * layer.height * scale, transform: `translate(-50%, -50%) rotate(${layer.rotation || 0}deg)` }} />}
      {!handActive && !saving && sourcePoint && <Crosshair className={`raster-stamp-source ${sourcePicking ? "raster-stamp-target" : ""}`} size={20} style={{ left: sourcePoint.x * scale, top: sourcePoint.y * scale }} />}
    </div>, overlay)}
  </div>;
}
