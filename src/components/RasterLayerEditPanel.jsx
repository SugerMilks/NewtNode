import React from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Brush, Check, Circle, Crosshair, Eraser, LoaderCircle, Pencil, Redo2, Scan, Square, Trash2, Type, Undo2, X } from "lucide-react";
import { nodeApi } from "../api/newtApi.js";
import { imageEditDefaultModel, imageEditModels, imageEditColors, imageEditSize, drawImageEditMarks, imageEditHasPixels, imageEditArrowTips } from "../imageEdit.js";
import { ideogramImageEditModel, ideogramImageEditQualityOptions } from "../ideogramImageEdit.js";
import { openAiImage26QualityOptions, openAiImage26PlanningOptions } from "../openAiImage26.js";
import { nanoBanana3EditResolutions, isNanoBanana3Model } from "../nanoBanana3.js";
import { appendWorkflowContextFormFields } from "../workflowContext.js";
import { rasterLayerEditPoint } from "../rasterLayerEdit.js";
import { drawQuickEditMarkers, quickEditMarkerLimit, quickEditPrompt } from "../quickImageEdit.js";
import { notifyGenerationTaskComplete } from "../generationChime.js";
import { loadLayerMask } from "../rasterMaskCanvas.js";
import { rasterSourceAppearance } from "../rasterLayerAdjustments.js";
import { useEditorToolHistory } from "./useEditorUndo.js";
import { editorPointerSamples, useEditorPointer } from "./useEditorPointer.js";
import { useEditorGeneration } from "./useEditorGeneration.js";

const png = canvas => new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not prepare the layer selection.")), "image/png"));

export default function RasterLayerEditPanel({ layer, overlayRef, artboardRef, scale, handActive, workflowContext, nodeId, provider, showApiCosts, onPreview, onApply, onDiscard, onPainting, onGeneratingChange, initialPrompt = "" }) {
  const [prompt, setPrompt] = React.useState(initialPrompt), [model, setModel] = React.useState(imageEditDefaultModel);
  const [quality, setQuality] = React.useState("high"), [resolution, setResolution] = React.useState("2K");
  const [planningEffort, setPlanningEffort] = React.useState("high");
  const [mode, setMode] = React.useState("edit"), [markLayer, setMarkLayer] = React.useState("selection");
  const [painting, setPainting] = React.useState(false), [tool, setTool] = React.useState("pen"), [brush, setBrush] = React.useState(.5);
  const [color, setColor] = React.useState(imageEditColors[2]), [opacity, setOpacity] = React.useState(100), [note, setNote] = React.useState("");
  const [marks, setMarks] = React.useState([]), [stroke, setStroke] = React.useState(null);
  const [markers, setMarkers] = React.useState([]);
  const nextMarker = React.useRef(1);
  const marking = tool === "marker";
  const activeMarkers = mode === "edit" ? markers : [];
  const history = React.useRef({ past: [], future: [] });
  const [size, setSize] = React.useState(null), [busy, setBusy] = React.useState(false), [result, setResult] = React.useState(null);
  const [error, setError] = React.useState(""), [warning, setWarning] = React.useState(""), [before, setBefore] = React.useState(false);
  const [overlay, setOverlay] = React.useState(null);
  const mounted = React.useRef(true), submitting = React.useRef(false), drag = React.useRef(null), drawingRef = React.useRef(null), selectionRef = React.useRef(null), promptRef = React.useRef(null);
  const layerMask = React.useRef(null);
  const generationActivity = React.useRef(onGeneratingChange); generationActivity.current = onGeneratingChange;
  useEditorGeneration(busy, busy ? "Generating layer edit..." : result ? "Edit ready to review" : "Check layer edit");
  React.useEffect(() => { generationActivity.current?.(busy); return () => generationActivity.current?.(false); }, [busy]);
  const nano = isNanoBanana3Model(model), ideogram = model === ideogramImageEditModel;
  const pointCount = marks.reduce((sum, mark) => sum + mark.points.length, 0);
  const available = provider === undefined || provider === "fal" || (provider === "krea" && isNanoBanana3Model(model));
  const hasDrawing = marks.some(mark => mark.layer === "drawing" && mark.tool !== "eraser");
  const hasSelection = marks.some(mark => mark.layer === "selection" && mark.tool !== "eraser");
  const canGenerate = mode === "remove" ? hasSelection : Boolean(prompt.trim()) || (mode === "sketch" && hasDrawing);
  React.useLayoutEffect(() => { setOverlay(overlayRef.current); promptRef.current?.focus(); }, []);
  React.useEffect(() => {
    mounted.current = true;
    const image = new Image();
    image.onload = async () => {
      try {
        const dimensions = { width: image.naturalWidth, height: image.naturalHeight };
        const mask = layer.maskUrl && layer.maskEnabled !== false ? await loadLayerMask(layer, dimensions) : null;
        if (!mounted.current) return;
        layerMask.current = mask;
        setSize(dimensions);
      } catch (failure) { if (mounted.current) setError(failure.message); }
    };
    image.onerror = () => { if (mounted.current) setError("Could not load the original layer."); };
    image.src = layer.url;
    return () => { mounted.current = false; image.onload = image.onerror = null; };
  }, [layer.url]);
  const previewScale = size ? Math.min(1, 1600 / Math.max(size.width, size.height)) : 1;
  React.useLayoutEffect(() => {
    for (const [name, ref] of [["drawing", drawingRef], ["selection", selectionRef]]) {
      const canvas = ref.current;
      if (canvas) drawImageEditMarks(canvas.getContext("2d"), stroke ? [...marks, stroke] : marks, canvas.width, canvas.height, name);
    }
  }, [size, marks, stroke, overlay, result, mode]);
  function snapshot() { return { marks, markers, mode, markLayer, painting, tool, brush, result, before }; }
  function restore(next) {
    setMarks(next.marks); setMarkers(next.markers); setMode(next.mode); setMarkLayer(next.markLayer); setPainting(next.painting); setTool(next.tool); setBrush(next.brush);
    setResult(next.result); setBefore(next.before); onPreview(next.before ? null : next.result); setError("");
  }
  function commitState(values) {
    const previous = snapshot(), next = { ...previous, ...values };
    history.current.past = [...history.current.past.slice(-49), { before: previous, after: next }]; history.current.future = [];
    restore(next);
  }
  const commitMarks = next => commitState({ marks: next });
  function undo(redo = false) {
    if (submitting.current) return;
    end();
    const from = redo ? history.current.future : history.current.past, to = redo ? history.current.past : history.current.future;
    const entry = from.pop(); if (!entry) return;
    to.push(entry); restore(redo ? entry.after : entry.before);
  }
  useEditorToolHistory(undo, history.current.past.length || stroke, history.current.future.length, busy);
  function changeMethod(value) {
    if (busy || drag.current || value === mode) return;
    commitState({ mode: value, markLayer: value === "sketch" ? "drawing" : "selection", painting: value !== "edit", tool: "pen", brush: value === "edit" ? .5 : value === "sketch" ? 1 : 6 });
  }
  function appendPoint(event) {
    const gesture = drag.current;
    if (!gesture || gesture.pointerId !== event.pointerId || gesture.mark.tool === "text") return;
    if (event.type === "pointermove") event.stopPropagation();
    const { mark, rect, scale } = gesture;
    const shape = mark.tool === "rectangle" || mark.tool === "ellipse";
    const points = shape ? [mark.points[0]] : mark.points.slice();
    for (const sample of shape ? [event] : editorPointerSamples(event)) {
      const point = rasterLayerEditPoint(sample.clientX, sample.clientY, layer, rect, scale);
      const last = points.at(-1);
      if (point.x === last.x && point.y === last.y) continue;
      if (pointCount + points.length >= 20000) {
        setError("This selection is full. Clear it or undo strokes before adding more.");
        break;
      }
      points.push(point);
    }
    if (!shape && points.length === mark.points.length) return;
    gesture.mark = { ...mark, points };
    if (event.type === "pointermove") setStroke(gesture.mark);
  }
  function end(cancel = false) {
    const gesture = drag.current; drag.current = null;
    if (!gesture) return;
    if (gesture.element.hasPointerCapture(gesture.pointerId)) gesture.element.releasePointerCapture(gesture.pointerId);
    if (!cancel) commitMarks([...marks, gesture.mark]);
    setStroke(null); onPainting(false);
  }
  useEditorPointer(drag, appendPoint, end);
  React.useEffect(() => () => onPainting(false), []);
  async function generate() {
    if (submitting.current || !size || !available || !canGenerate || drag.current) return;
    submitting.current = true; setBusy(true); setError(""); setWarning("");
    try {
      imageEditSize(size.width, size.height, model);
      const form = new FormData(); appendWorkflowContextFormFields(form, workflowContext);
      const sourceAppearance = rasterSourceAppearance(layer);
      if (sourceAppearance) form.append("sourceAppearance", JSON.stringify(sourceAppearance));
      const brief = activeMarkers.length
        ? quickEditPrompt(prompt, activeMarkers) + "\nMatch each numbered instruction to its marker. If it only names an object, add it there, matching the scene's scale, style and lighting."
        : prompt;
      for (const [key, value] of Object.entries({ sourceUrl: layer.url, requestId: crypto.randomUUID(), prompt: brief, mode, model, preserveAlpha: "true", nodeId: nodeId || "", nodeTitle: `Layer Edit: ${layer.name}`, ...(nano ? { resolution } : { quality }), ...(ideogram ? { editPrecision: "high" } : {}) })) form.append(key, value);
      if (!ideogram && !nano) form.append("planningEffort", planningEffort);
      for (const name of mode === "remove" ? ["selection"] : ["drawing", "selection"]) {
        const selectionMaskOnly = name === "selection" && mode === "sketch";
        const hasMarks = !selectionMaskOnly && marks.some(mark => mark.layer === name);
        if (!hasMarks && !(name === "selection" ? layerMask.current : activeMarkers.length)) continue;
        const canvas = document.createElement("canvas"); canvas.width = size.width; canvas.height = size.height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        drawImageEditMarks(context, selectionMaskOnly ? [] : marks, size.width, size.height, name);
        if (name === "selection" && layerMask.current) {
          if (!hasMarks) form.append("selectionSource", "layerMask");
          const pixels = context.getImageData(0, 0, size.width, size.height);
          for (let i = 0; i < layerMask.current.length; i++) {
            pixels.data[i * 4] = pixels.data[i * 4 + 1] = pixels.data[i * 4 + 2] = 255;
            // Visible mask coverage clips the edit region; the persisted mask is applied separately on display.
            pixels.data[i * 4 + 3] = layerMask.current[i] ? hasMarks ? pixels.data[i * 4 + 3] : 255 : 0;
          }
          context.putImageData(pixels, 0, 0);
        }
        if (name === "drawing" && mode === "edit") {
          const tips = imageEditArrowTips(marks, context);
          if (tips.length) form.append("arrowTips", JSON.stringify(tips));
          if (activeMarkers.length) drawQuickEditMarkers(context, activeMarkers, size.width, size.height, { overlay: true });
        }
        if (!imageEditHasPixels(context, size.width, size.height)) {
          if (name === "selection" || (mode === "sketch" && !prompt.trim())) throw new Error(`The ${name === "selection" ? "painted selection" : "sketch"} is empty. Paint an area or clear the marks before generating.`);
          continue;
        }
        form.append(name, await png(canvas), `${name}.png`);
      }
      const response = await nodeApi.editImage(form);
      if (!mounted.current) return;
      const item = response.item;
      if (!item?.url || item.preserveAlpha !== true || item.alphaUrl !== item.url || item.width !== size.width || item.height !== size.height)
        throw new Error("The edit could not be verified as a matching transparent layer. The original is unchanged. Check History before generating again.");
      commitState({ result: item, before: false, painting: false }); setWarning(response.warning || "");
      notifyGenerationTaskComplete();
    } catch (failure) { if (mounted.current) setError(failure.message || "Layer edit failed. The original is unchanged."); }
    finally { submitting.current = false; if (mounted.current) setBusy(false); }
  }
  const discard = () => { if (!submitting.current) { end(true); onDiscard(); } };
  function keyboard(event) {
    event.stopPropagation();
    if (event.key === "Escape") { event.preventDefault(); if (drag.current) end(true); else discard(); }
  }
  return <div className="raster-layer-edit" aria-label="Edit selected layer" aria-busy={busy} onKeyDown={keyboard}>
    <div className="raster-edit-heading"><strong>Edit Layer</strong><button type="button" title="Discard layer edit" aria-label="Discard layer edit" disabled={busy} onClick={discard}><X size={17} /></button></div>
    {!result ? <>
      <fieldset disabled={busy}>
        <label>Method<select aria-label="Layer edit method" value={mode} disabled={Boolean(stroke)} onChange={event => changeMethod(event.target.value)}><option value="edit">Edit</option><option value="remove">Remove Selected</option><option value="sketch">Generate from Sketch</option></select></label>
        <label>Prompt<textarea ref={promptRef} aria-label="Layer edit prompt" rows={4} maxLength={8000} placeholder={mode === "remove" ? "Additional direction (optional)" : mode === "sketch" ? "Describe the finished sketch..." : "Change her dress to deep red..."} value={prompt} onChange={event => setPrompt(event.target.value)} /></label>
        <div className="layers-actions" role="group" aria-label="Layer edit selection tools">
          {mode === "edit" && <>
            <button type="button" aria-label="Place numbered markers" title={`Click to place a numbered marker. Reference it in the prompt, e.g. "Add a lamp at marker ${markers.at(-1)?.id ?? nextMarker.current}." Click a marker to remove it.`}
              aria-pressed={marking} onClick={() => { setMarkLayer(marking ? "selection" : "drawing"); setPainting(!marking); setTool(marking ? "pen" : "marker"); }}><Crosshair size={17} /></button>
            <button type="button" title="Draw editing instructions" aria-label="Draw edit guide" aria-pressed={painting && markLayer === "drawing" && !marking} onClick={() => { setMarkLayer("drawing"); setPainting(true); setTool("pen"); }}><Pencil size={17} /></button>
            <button type="button" title="Paint an optional selection to protect everything outside it" aria-label="Paint edit selection" aria-pressed={painting && markLayer === "selection" && tool !== "eraser"} onClick={() => { setPainting(value => !value || markLayer !== "selection" || tool === "eraser"); setMarkLayer("selection"); setTool("pen"); }}><Scan size={17} /></button>
          </>}
          {!marking && <>
            {(mode !== "edit" || markLayer === "drawing") && <button type="button" title="Brush" aria-label="Layer edit brush" aria-pressed={tool === "pen"} onClick={() => { setPainting(true); setTool("pen"); }}><Brush size={17} /></button>}
            {mode === "edit" && markLayer === "drawing" && [["arrow", ArrowUpRight, "Arrow"], ["ellipse", Circle, "Circle"], ["rectangle", Square, "Rectangle"], ["text", Type, "Text note"]].map(([value, Icon, label]) => <button type="button" key={value} title={label} aria-label={`Layer edit ${label.toLowerCase()}`} aria-pressed={tool === value} onClick={() => { setPainting(true); setTool(value); }}><Icon size={17} /></button>)}
            <button type="button" title="Erase marks" aria-label="Erase edit selection" aria-pressed={painting && tool === "eraser"} onClick={() => { setPainting(true); setTool("eraser"); }}><Eraser size={17} /></button>
          </>}
          <button type="button" title="Undo stroke" aria-label="Undo selection stroke" disabled={!history.current.past.length} onClick={() => undo()}><Undo2 size={17} /></button>
          <button type="button" title="Redo stroke" aria-label="Redo edit stroke" disabled={!history.current.future.length} onClick={() => undo(true)}><Redo2 size={17} /></button>
          {marking
            ? <button type="button" title="Clear markers" aria-label="Clear markers" disabled={!markers.length} onClick={() => commitState({ markers: [] })}><Trash2 size={17} /></button>
            : <button type="button" title="Clear marks on the current drawing or selection" aria-label="Clear edit selection" disabled={!marks.some(mark => mark.layer === markLayer)} onClick={() => commitMarks(marks.filter(mark => mark.layer !== markLayer))}><Trash2 size={17} /></button>}
        </div>
        {painting && !marking && <label>Brush size<output>{brush.toFixed(1)}</output><input aria-label="Layer edit brush size" type="range" min={.2} max={30} step={.1} value={brush} onChange={event => setBrush(Number(event.target.value))} /></label>}
        {markLayer === "drawing" && !marking && <><div className="raster-edit-colors">{imageEditColors.map(value => <button type="button" key={value} style={{ background: value }} aria-label={`Drawing color ${value}`} title={value} aria-pressed={color === value} onClick={() => setColor(value)} />)}<input type="color" aria-label="Layer drawing color" value={color} onChange={event => setColor(event.target.value)} /></div><label>Drawing opacity<input aria-label="Layer drawing opacity" type="range" min={10} max={100} value={opacity} onChange={event => setOpacity(Number(event.target.value))} /></label></>}
        {tool === "text" && <label>Text note<textarea aria-label="Layer edit text note" rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></label>}
        <details className="raster-edit-settings"><summary>Model Settings</summary>
        <label>Model<select aria-label="Layer edit model" value={model} onChange={event => { setModel(event.target.value); setQuality("high"); }}>{imageEditModels.map(value => <option key={value}>{value}</option>)}</select></label>
        {nano ? <label>Resolution<select aria-label="Layer edit resolution" value={resolution} onChange={event => setResolution(event.target.value)}>{nanoBanana3EditResolutions.map(value => <option key={value}>{value}</option>)}</select></label>
          : <label>Quality<select aria-label="Layer edit quality" value={quality} onChange={event => setQuality(event.target.value)}>{(ideogram ? ideogramImageEditQualityOptions : openAiImage26QualityOptions).map(value => <option key={value} value={value}>{({ auto: "Auto", very_low: "Very Low", low: "Low", medium: "Medium", high: "High", xhigh: "Extra High", max: "Maximum" })[value] || value}</option>)}</select></label>}
        {!ideogram && !nano && <label title="Planning before rendering. Higher effort can help complex layouts and text, but takes longer.">Planning<select aria-label="Layer edit planning effort" value={planningEffort} onChange={event => setPlanningEffort(event.target.value)}>{openAiImage26PlanningOptions.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></label>}
        </details>
      </fieldset>
      <button type="button" className="layers-save" disabled={busy || !size || !canGenerate || !available || Boolean(stroke)} onClick={generate}>{busy ? <LoaderCircle className="layers-export-spinner raster-edit-button-spinner" size={17} aria-hidden="true" /> : <Brush size={17} />}{busy ? "Generating edit..." : "Generate Edit"}</button>
      {showApiCosts && <small>Variable API cost</small>}
      {!available && <p className="layers-error" role="status">Enable {isNanoBanana3Model(model) ? "Fal or Krea" : "Fal"} in Settings for layer editing.</p>}
    </> : <>
      <div className="layers-actions" role="group" aria-label="Layer edit preview">{[true, false].map(original => <button type="button" key={String(original)} aria-pressed={before === original} onClick={() => { setBefore(original); onPreview(original ? null : result); }}>{original ? "Original Layer" : "Edited Layer"}</button>)}</div>
      <button type="button" className="layers-save" onClick={() => onApply(result)}><Check size={17} />Apply Layer Edit</button>
      <button type="button" onClick={discard}><X size={17} />Discard</button>
    </>}
    {error && <p className="layers-error" role="alert">{error}</p>}{warning && <p className="layers-error" role="status">{warning}</p>}
    {overlay && size && !result && createPortal(<>{(mode === "sketch" ? ["drawing"] : mode === "remove" ? ["selection"] : ["drawing", "selection"]).map(name => <canvas key={name} ref={name === "drawing" ? drawingRef : selectionRef} className={`raster-edit-mask ${name === "drawing" ? "raster-edit-drawing" : ""} ${painting && name === markLayer && !handActive && !busy ? "painting" : ""}`} tabIndex={painting && name === markLayer ? 0 : -1} aria-label={`Layer edit ${name} canvas`}
      width={Math.round(size.width * previewScale)} height={Math.round(size.height * previewScale)} style={{ maskImage: `url("${layer.url}")` }} onKeyDown={keyboard}
      onPointerDown={event => {
        if (event.button !== 0 || busy || drag.current || !painting || name !== markLayer || handActive || (tool === "text" && !note.trim())) return;
        event.stopPropagation(); event.preventDefault(); event.currentTarget.focus({ preventScroll: true });
        const rect = artboardRef.current.getBoundingClientRect();
        const point = rasterLayerEditPoint(event.clientX, event.clientY, layer, rect, scale);
        if (marking) {
          if (markers.length >= quickEditMarkerLimit) { setError(`Remove a marker before adding more. Up to ${quickEditMarkerLimit} markers can be active.`); return; }
          commitState({ markers: [...markers, { ...point, id: nextMarker.current++ }] });
          return;
        }
        if (marks.length >= 500 || pointCount >= 20000) { setError("This selection is full. Clear it or undo strokes before adding more."); return; }
        const mark = { tool, layer: markLayer, color, opacity: opacity / 100, text: note, size: brush / 100, points: [point] };
        drag.current = { element: event.currentTarget, pointerId: event.pointerId, mark, rect, scale }; event.currentTarget.setPointerCapture(event.pointerId); setStroke(mark); onPainting(true);
      }} onPointerMove={appendPoint} />)}
      {activeMarkers.map(marker => <button type="button" className="raster-edit-marker" key={marker.id}
        style={{ left: `${marker.x * 100}%`, top: `${marker.y * 100}%`, transform: `translate(-50%, -50%) scale(${layer.flipX ? -1 : 1}, ${layer.flipY ? -1 : 1}) rotate(${-(layer.rotation || 0)}deg)` }}
        disabled={!marking || handActive || busy} title={`Remove marker ${marker.id}`} aria-label={`Remove marker ${marker.id}`}
        onPointerDown={event => event.stopPropagation()} onClick={() => commitState({ markers: markers.filter(item => item.id !== marker.id) })}>{marker.id}</button>)}
    </>, overlay)}
  </div>;
}
