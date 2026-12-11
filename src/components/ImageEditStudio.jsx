import React from "react";
import { ArrowUpRight, Brush, Check, Circle, Download, Eraser, Hand, LoaderCircle, Maximize, Minus, MoveHorizontal, Pencil, Plus, Redo2, Scan, Square, Trash2, Type, Undo2, X } from "lucide-react";
import { drawImageEditMarks, imageEditColors, imageEditDefaultModel, imageEditModels, imageEditHasPixels, imageEditPoint, imageEditSize } from "../imageEdit.js";
import { nodeApi } from "../api/newtApi.js";
import { openAiImage26Models, openAiImage26QualityOptions, openAiImage26PlanningOptions } from "../openAiImage26.js";
import { ideogramImageEditModel, ideogramImageEditQualityOptions, ideogramImageEditPrecisionOptions } from "../ideogramImageEdit.js";
import { nanoBanana3EditResolutions, isNanoBanana3Model } from "../nanoBanana3.js";
import { appendWorkflowContextFormFields } from "../workflowContext.js";
import { notifyGenerationTaskComplete } from "../generationChime.js";
import { useEditorUndoScope } from "./useEditorUndo.js";
import "./imageEditStudio.css";
const ImageEditLayers = React.lazy(() => import("./ImageEditLayers.jsx"));

const tools = [["pen", Pencil, "Draw"], ["arrow", ArrowUpRight, "Arrow"], ["ellipse", Circle, "Circle"], ["rectangle", Square, "Rectangle"], ["text", Type, "Text note"], ["eraser", Eraser, "Erase marks"], ["hand", Hand, "Pan"]];
const blobOf = (canvas) => new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not prepare the drawing.")), "image/png"));
const emptyHistory = { past: [], marks: [], future: [] };
const qualityLabels = { auto: "Auto", very_low: "Very Low", low: "Low", medium: "Medium", high: "High", xhigh: "Extra High", max: "Maximum" };
const modelLabel = (model) => model === openAiImage26Models.sunburst ? "Image 2.6 Sunburst" : model;

function IconButton({ icon: Icon, label, active = false, ...props }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={active} className={`ies-icon ${active ? "active" : ""}`} {...props}><Icon size={18} /></button>;
}

export function ImageEditStudio({ item, workflowContext, falAvailable, provider = falAvailable ? "fal" : "", canApply, onAccept, onClose, showApiCosts = false, initialPrompt = "", acceptLabel = "Add Image to Canvas" }) {
  const [base, setBase] = React.useState(item);
  const [size, setSize] = React.useState(null);
  const [history, setHistory] = React.useState(emptyHistory);
  const [draft, setDraft] = React.useState(null);
  const [tool, setTool] = React.useState("pen");
  const [layer, setLayer] = React.useState("drawing");
  const [color, setColor] = React.useState(imageEditColors[2]);
  const [brushSizeOverride, setBrushSize] = React.useState(null);
  const [opacity, setOpacity] = React.useState(100);
  const [note, setNote] = React.useState("");
  const [prompt, setPrompt] = React.useState(initialPrompt);
  const [mode, setMode] = React.useState("edit");
  const brushSize = brushSizeOverride ?? (mode === "edit" ? 0.5 : 6);
  const [layersVisited, setLayersVisited] = React.useState(false);
  const [layerActivity, setLayerActivity] = React.useState({ busy: false, dirty: false });
  const [blank, setBlank] = React.useState(false);
  const [model, setModel] = React.useState(imageEditDefaultModel);
  const [quality, setQuality] = React.useState("high");
  const [planningEffort, setPlanningEffort] = React.useState("high");
  const [resolution, setResolution] = React.useState("2K");
  const [editPrecision, setEditPrecision] = React.useState("regular");
  const [zoom, setZoom] = React.useState(1);
  const [pan, setPan] = React.useState({ x: 0, y: 0 });
  const [viewport, setViewport] = React.useState({ width: 700, height: 600 });
  const [versions, setVersions] = React.useState([]);
  const [resultIndex, setResultIndex] = React.useState(-1);
  const [view, setView] = React.useState("result");
  const [split, setSplit] = React.useState(50);
  const [busy, setBusy] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [warning, setWarning] = React.useState("");
  const [elapsed, setElapsed] = React.useState(0);
  const [confirmClose, setConfirmClose] = React.useState(false);
  const [cursor, setCursor] = React.useState(null);
  const drawingRef = React.useRef(null), selectionRef = React.useRef(null), stageRef = React.useRef(null), surfaceRef = React.useRef(null);
  const dragRef = React.useRef(null), busyRef = React.useRef(false), rootRef = React.useRef(null);
  const compareDragRef = React.useRef(null);
  const result = versions[resultIndex];
  const reviewing = Boolean(result);
  const selectionAvailable = mode !== "sketch";
  const visibleTools = tools.filter(([id]) => {
    if (reviewing) return id === "hand";
    if (mode === "sketch" && ["arrow", "ellipse", "rectangle"].includes(id)) return false;
    return layer !== "selection" || !["text", "arrow"].includes(id);
  });
  const marks = draft ? [...history.marks, draft] : history.marks;
  const hasDrawing = history.marks.some((mark) => mark.layer === "drawing" && mark.tool !== "eraser");
  const hasSelection = history.marks.some((mark) => mark.layer === "selection" && mark.tool !== "eraser");
  const dirty = history.marks.length || prompt.trim() || layerActivity.dirty;
  const isIdeogram = model === ideogramImageEditModel;
  const isNano = isNanoBanana3Model(model);
  const qualityOptions = isIdeogram ? ideogramImageEditQualityOptions : openAiImage26QualityOptions;
  const providerAvailable = provider === "fal" || (provider === "krea" && isNanoBanana3Model(model));
  const providerLabel = (isIdeogram || isNano) && !providerAvailable ? isNanoBanana3Model(model) ? "Fal or Krea required" : "Fal required" : provider === "atlas" ? "Atlas Cloud" : provider === "fal" ? "Fal" : provider === "krea" ? "Krea" : "Unavailable";
  const resultProvider = result?.provider || result?.cost?.provider;

  React.useEffect(() => { rootRef.current?.focus(); }, []);
  React.useEffect(() => {
    const stage = stageRef.current;
    const observer = new ResizeObserver(() => setViewport({ width: stage.clientWidth, height: stage.clientHeight }));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);
  React.useEffect(() => {
    const stage = stageRef.current;
    const wheel = (event) => {
      event.preventDefault(); event.stopPropagation();
      if (compareDragRef.current) return;
      if (event.ctrlKey || event.metaKey) setZoom((value) => Math.max(0.5, Math.min(5, value * Math.exp(-event.deltaY * 0.008))));
      else setPan((value) => ({ x: value.x - event.deltaX, y: value.y - event.deltaY }));
    };
    stage.addEventListener("wheel", wheel, { passive: false });
    return () => stage.removeEventListener("wheel", wheel);
  }, []);
  React.useEffect(() => {
    const cancel = () => finishComparison(true);
    window.addEventListener("blur", cancel);
    return () => { window.removeEventListener("blur", cancel); finishComparison(); };
  }, [reviewing, view, resultIndex]);
  React.useEffect(() => {
    if (!busy) return;
    const start = Date.now(); setElapsed(0);
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  React.useLayoutEffect(() => {
    if (!size || reviewing) return;
    for (const [ref, targetLayer] of [[drawingRef, "drawing"], [selectionRef, "selection"]]) {
      const canvas = ref.current;
      if (!canvas) continue;
      drawImageEditMarks(canvas.getContext("2d"), marks, canvas.width, canvas.height, targetLayer);
    }
  }, [marks, size, reviewing, selectionAvailable]);

  function commit(nextMarks) {
    setHistory((current) => ({ past: [...current.past.slice(-59), current.marks], marks: nextMarks, future: [] }));
  }
  function undo() {
    if (busyRef.current || dragRef.current || reviewing) return;
    setHistory((s) => !s.past.length ? s : ({ past: s.past.slice(0, -1), marks: s.past.at(-1), future: [s.marks, ...s.future] }));
  }
  function redo() {
    if (busyRef.current || dragRef.current || reviewing) return;
    setHistory((s) => !s.future.length ? s : ({ past: [...s.past, s.marks], marks: s.future[0], future: s.future.slice(1) }));
  }
  function close() { if (!busyRef.current && !saving && !layerActivity.busy) dirty ? setConfirmClose(true) : onClose(); }
  useEditorUndoScope(rootRef, forward => { if (!confirmClose && mode !== "layers") forward ? redo() : undo(); });
  function keyboard(event) {
    if (event.target.closest(".ies-layer-workspace") && event.key !== "Tab") return;
    event.stopPropagation();
    if (event.key === "Escape") { event.preventDefault(); compareDragRef.current ? finishComparison(true) : close(); return; }
    if (event.key === "Tab") {
      const container = confirmClose ? rootRef.current.querySelector(".ies-confirm") : rootRef.current;
      const controls = [...container.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [role="slider"][tabindex="0"]')].filter((element) => element.offsetParent && !element.matches(":disabled"));
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !controls.includes(document.activeElement))) { event.preventDefault(); first?.focus(); }
    }
    if (event.target.closest(".ies-split-line")) { comparisonKeyboard(event); return; }
  }
  function point(event) { return imageEditPoint(event.clientX, event.clientY, surfaceRef.current.getBoundingClientRect()); }
  function startComparison(event) {
    event.stopPropagation();
    if (event.button !== 0 || busy || dragRef.current || compareDragRef.current) return;
    event.preventDefault();
    const rect = surfaceRef.current.getBoundingClientRect();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    compareDragRef.current = { pointerId: event.pointerId, element: event.currentTarget, split,
      offset: event.clientX - (rect.left + rect.width * split / 100) };
  }
  function moveComparison(event) {
    event.stopPropagation();
    const drag = compareDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const rect = surfaceRef.current.getBoundingClientRect();
    setSplit(imageEditPoint(event.clientX - drag.offset, event.clientY, rect).x * 100);
  }
  function finishComparison(cancel = false) {
    const drag = compareDragRef.current;
    if (!drag) return;
    compareDragRef.current = null;
    if (cancel) setSplit(drag.split);
    if (drag.element.hasPointerCapture(drag.pointerId)) drag.element.releasePointerCapture(drag.pointerId);
  }
  function endComparison(event) {
    event.stopPropagation();
    if (compareDragRef.current?.pointerId !== event.pointerId) return;
    if (event.type === "pointerup") moveComparison(event);
    finishComparison(event.type !== "pointerup");
  }
  function comparisonKeyboard(event) {
    if (compareDragRef.current || event.metaKey || event.ctrlKey || event.altKey) return;
    const step = event.shiftKey ? 10 : 1;
    const change = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step }[event.key];
    if (change === undefined && !["Home", "End"].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    setSplit(value => event.key === "Home" ? 0 : event.key === "End" ? 100 : Math.max(0, Math.min(100, value + change)));
  }
  function pointerDown(event) {
    if (event.button !== 0 || busy || !size || dragRef.current || compareDragRef.current) return;
    event.preventDefault(); event.stopPropagation();
    const start = point(event);
    if (!reviewing && tool === "text" && !note.trim()) { setError("Enter a text note first, then place it on the image."); return; }
    event.currentTarget.setPointerCapture(event.pointerId);
    const mark = { tool: reviewing ? "hand" : tool, layer, color, opacity: opacity / 100, size: brushSize / 100, points: [start], text: note.slice(0, 500) };
    dragRef.current = { pointerId: event.pointerId, mark, clientX: event.clientX, clientY: event.clientY, pan };
    if (mark.tool !== "hand") setDraft(mark);
    setError("");
  }
  function pointerMove(event) {
    if (size) setCursor(point(event));
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    if (drag.mark.tool === "hand") { setPan({ x: drag.pan.x + event.clientX - drag.clientX, y: drag.pan.y + event.clientY - drag.clientY }); return; }
    const p = point(event);
    if (["pen", "eraser"].includes(drag.mark.tool)) {
      const last = drag.mark.points.at(-1);
      if (Math.hypot(last.x - p.x, last.y - p.y) < 0.0005 || drag.mark.points.length >= 12000) return;
      drag.mark = { ...drag.mark, points: [...drag.mark.points, p] };
    } else drag.mark = { ...drag.mark, points: [drag.mark.points[0], p] };
    setDraft(drag.mark);
  }
  function pointerUp(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.mark.tool !== "hand" && event.type !== "pointercancel") commit([...history.marks, drag.mark]);
    dragRef.current = null; setDraft(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  async function renderLayer(targetLayer) {
    const canvas = document.createElement("canvas"); canvas.width = size.width; canvas.height = size.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    drawImageEditMarks(ctx, history.marks, size.width, size.height, targetLayer);
    return imageEditHasPixels(ctx, size.width, size.height) ? blobOf(canvas) : null;
  }
  async function generate() {
    if (busyRef.current || !size || !providerAvailable) return;
    busyRef.current = true; setBusy(true); setError(""); setWarning("");
    try {
      imageEditSize(size.width, size.height, model);
      const drawing = await renderLayer("drawing"), selection = selectionAvailable && !blank ? await renderLayer("selection") : null;
      if (mode === "remove" && !selection) throw new Error("Paint a selection over the area to remove.");
      if (blank && !drawing) throw new Error("Draw a sketch first.");
      const form = new FormData();
      appendWorkflowContextFormFields(form, workflowContext);
      for (const [key, value] of Object.entries({ sourceUrl: base.url, requestId: crypto.randomUUID(), prompt, mode, model, ...(isNano ? { resolution } : { quality }), blank: String(blank), nodeId: item.editContext?.nodeId || "", nodeTitle: item.label || "Image Edit" })) form.append(key, value);
      if (isIdeogram) form.append("editPrecision", editPrecision);
      if (!isIdeogram && !isNano) form.append("planningEffort", planningEffort);
      if (drawing) form.append("drawing", drawing, "drawing.png");
      if (selection) form.append("selection", selection, "selection.png");
      const data = await nodeApi.editImage(form);
      if (!data.item?.url) throw new Error("The edit returned no image. Check History before running again.");
      setVersions((old) => [...old, { ...data.item, model: data.item.model || model, before: base.url,
        editDescription: prompt.trim(), editMethod: mode }]);
      setResultIndex(versions.length); setView("split"); setSplit(50); setWarning(data.warning || "");
      notifyGenerationTaskComplete();
    } catch (failure) { setError(failure.message || "Image edit failed."); }
    finally { busyRef.current = false; setBusy(false); }
  }
  async function accept(action) {
    if (busyRef.current || !result) return;
    busyRef.current = true; setSaving(true); setError("");
    try { await onAccept(item, result, action); onClose(); }
    catch (failure) { setError(failure.message || "Could not apply the edit."); }
    finally { busyRef.current = false; setSaving(false); }
  }
  function continueEditing() {
    setBase(result); setResultIndex(-1); setHistory(emptyHistory); setPrompt(""); setBlank(false); setMode("edit"); setError(""); setZoom(1); setPan({ x: 0, y: 0 });
  }
  function changeMethod(value) {
    if (busyRef.current || saving || layerActivity.busy || dragRef.current) return;
    setMode(value);
    if (value === "layers") setLayersVisited(true);
    if (value !== "sketch") setBlank(false);
    if (value === "remove") { setActiveLayer("selection"); setTool("pen"); }
    if (value === "sketch") {
      setActiveLayer("drawing");
      if (["arrow", "ellipse", "rectangle"].includes(tool)) setTool("pen");
    }
  }
  const methodControl = <label className="ies-method">Method<select aria-label="Edit method" value={mode} disabled={busy || saving || layerActivity.busy} onChange={event => changeMethod(event.target.value)}><option value="edit">Edit image</option><option value="sketch">Generate from Sketch</option><option value="remove">Remove selected</option><option value="layers">Layers</option></select></label>;
  const scale = size ? Math.min(1, (viewport.width - 40) / size.width, (viewport.height - 40) / size.height) : 1;
  const displaySize = size ? { width: size.width * scale, height: size.height * scale } : { width: 300, height: 300 };
  const previewScale = size ? Math.min(1, 1600 / Math.max(size.width, size.height)) : 1;
  const setActiveLayer = (value) => { setLayer(value); if (value === "selection" && ["text", "arrow"].includes(tool)) setTool("pen"); };

  return <section data-editor-history-root ref={rootRef} tabIndex={-1} className="image-edit-studio" aria-label="Image Edit" role="dialog" aria-modal="true" onKeyDownCapture={keyboard} onPointerDown={(event) => event.stopPropagation()}>
    <header className="ies-header"><span><Pencil size={18} /><strong>Image Edit</strong></span>{methodControl}<small title={item.label || item.fileName || "Image"}>{item.label || item.fileName || "Image"}</small><IconButton icon={X} label="Close image editor" onClick={close} disabled={busy || saving || layerActivity.busy} /></header>
    {layersVisited && <div className="ies-layers-host" hidden={mode !== "layers"}><React.Suspense fallback={<div role="status">Loading Layers...</div>}><ImageEditLayers key={JSON.stringify([(result || base).url, workflowContext?.projectId, workflowContext?.workflowPackagePath])}
      item={{ ...(result || base), editContext: item.editContext }} workflowContext={workflowContext} provider={provider} showApiCosts={showApiCosts} canApply={canApply} onActivityChange={setLayerActivity} acceptLabel={acceptLabel}
      onClose={close} onAccept={async (result, action) => { await onAccept(item, result, action); onClose(); }}
      onContinue={result => { setBase(result); setResultIndex(-1); setHistory(emptyHistory); setPrompt(""); setBlank(false); setMode("edit"); setError(""); setZoom(1); setPan({ x: 0, y: 0 }); }} /></React.Suspense></div>}
    <div className="ies-workspace" hidden={mode === "layers"}>
      <div className="ies-main">
        <div className="ies-toolbar" role="toolbar" aria-label="Drawing tools">
          {!reviewing && mode === "edit" && <div className="ies-segment" role="group" aria-label="Editing layer"><IconButton icon={Pencil} label="Drawing layer" active={layer === "drawing"} disabled={busy} onClick={() => setActiveLayer("drawing")} /><IconButton icon={Scan} label="Selection layer" active={layer === "selection"} disabled={busy} onClick={() => setActiveLayer("selection")} /></div>}
          {visibleTools.map(([id, Icon, label]) => <IconButton key={id} icon={Icon} label={label} active={reviewing ? id === "hand" : tool === id} disabled={busy} onClick={() => setTool(id)} />)}
          {!reviewing && <><div className="ies-divider" />
            <IconButton icon={Undo2} label="Undo stroke" onClick={undo} disabled={busy || !history.past.length} /><IconButton icon={Redo2} label="Redo stroke" onClick={redo} disabled={busy || !history.future.length} />
            <IconButton icon={Trash2} label="Clear active layer" onClick={() => commit(history.marks.filter((mark) => mark.layer !== layer))} disabled={busy || !history.marks.some((mark) => mark.layer === layer)} />
          </>}
        </div>
        <div className="ies-stage" ref={stageRef}>
          <div ref={surfaceRef} className={`ies-surface ${tool === "hand" || reviewing ? "panning" : ""}`} style={{ ...displaySize, transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerLeave={() => setCursor(null)} onPointerUp={pointerUp} onPointerCancel={pointerUp} onLostPointerCapture={pointerUp}>
            <img src={reviewing ? result.before : base.url} alt="Original image" draggable={false} style={{ visibility: blank && !reviewing ? "hidden" : "visible" }} onLoad={(event) => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} onError={() => setError("Could not load the original full-resolution image.")} />
            {!reviewing && size && <><canvas ref={drawingRef} aria-label="Drawing canvas" width={Math.round(size.width * previewScale)} height={Math.round(size.height * previewScale)} />{selectionAvailable && <canvas ref={selectionRef} aria-label="Selection canvas" className="ies-selection" width={Math.round(size.width * previewScale)} height={Math.round(size.height * previewScale)} />}</>}
            {reviewing && view !== "original" && <img className="ies-result" src={result.url} alt="Edited result" draggable={false} style={{ clipPath: view === "split" ? `inset(0 0 0 ${split}%)` : undefined }} />}
            {reviewing && view === "split" && <div className="ies-split-line" role="slider" tabIndex={0} aria-label="Comparison divider" aria-orientation="horizontal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split)} aria-valuetext={`${Math.round(split)}% original, ${100 - Math.round(split)}% edited`} title="Drag to compare original and edit"
              style={{ left: `${split}%`, "--ies-compare-scale": 1 / zoom }} onPointerDown={startComparison} onPointerMove={moveComparison} onPointerUp={endComparison} onPointerCancel={endComparison} onLostPointerCapture={endComparison} onBlur={() => finishComparison(true)}>
              <span className="ies-split-handle" aria-hidden="true"><MoveHorizontal size={18} /></span>
            </div>}
            {cursor && !reviewing && !busy && ["pen", "eraser"].includes(tool) && <div className="ies-brush-cursor" style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%`, width: Math.max(3, brushSize / 100 * Math.min(displaySize.width, displaySize.height)), aspectRatio: "1", borderColor: tool === "eraser" ? "#fff" : layer === "selection" ? "#72efd8" : color }} />}
          </div>
          {busy && <div className="ies-progress" role="status"><LoaderCircle size={22} className="ies-spinning" /><span>Generating edit</span><time>{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</time></div>}
          {!size && !error && <div className="ies-progress" role="status"><LoaderCircle className="ies-spinning" size={22} />Loading image</div>}
        </div>
        <div className="ies-viewbar">
          <span>{size ? `${size.width} x ${size.height}` : ""}</span>
          {reviewing && <div className="ies-review-controls"><div className="ies-segment">{["original", "split", "result"].map((value) => <button type="button" key={value} className={view === value ? "active" : ""} onClick={() => setView(value)}>{value === "split" ? "Compare" : value === "result" ? "Edit" : "Original"}</button>)}</div></div>}
          <div className="ies-zoom"><IconButton icon={Minus} label="Zoom out" onClick={() => setZoom((v) => Math.max(0.5, v - 0.25))} /><output>{Math.round(zoom * 100)}%</output><IconButton icon={Plus} label="Zoom in" onClick={() => setZoom((v) => Math.min(5, v + 0.25))} /><IconButton icon={Maximize} label="Fit image" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} /></div>
        </div>
      </div>
      <aside className="ies-sidebar">
        {!reviewing && <fieldset disabled={busy || saving}>
          <label>Model<select aria-label="Edit model" value={model} onChange={(e) => { setModel(e.target.value); setQuality("high"); setError(""); }}>{imageEditModels.map(value => <option key={value} value={value}>{modelLabel(value)}</option>)}</select></label>
          {mode === "sketch" && <label className="ies-checkbox"><input type="checkbox" checked={blank} onChange={(e) => { setBlank(e.target.checked); if (e.target.checked) setActiveLayer("drawing"); }} />Blank canvas</label>}
          {layer === "drawing" && <div className="ies-color-row" aria-label="Drawing color">{imageEditColors.map((value) => <button type="button" key={value} aria-label={`Color ${value}`} title={value} aria-pressed={color === value} className={`ies-swatch ${color === value ? "active" : ""}`} style={{ background: value }} onClick={() => setColor(value)} />)}<input aria-label="Custom drawing color" type="color" value={color} onChange={(e) => setColor(e.target.value)} /></div>}
          <label className="ies-slider">{tool === "text" ? "Text size" : "Brush size"}<output>{brushSize.toFixed(1)}</output><input aria-label="Brush size" type="range" min="0.2" max="12" step="0.1" value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} /></label>
          {layer === "drawing" && <label className="ies-slider">Opacity<output>{opacity}%</output><input aria-label="Drawing opacity" type="range" min="10" max="100" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /></label>}
          {tool === "text" && <label>Text note<textarea aria-label="Text note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>}
          <label>Prompt<textarea className="ies-prompt" aria-label="Edit prompt" rows={5} maxLength={isIdeogram ? 10000 : 16000} placeholder={mode === "remove" ? "Additional direction (optional)" : "Describe the change..."} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></label>
          {isNano ? <label>Resolution<select aria-label="Edit resolution" value={resolution} onChange={(e) => setResolution(e.target.value)}>{nanoBanana3EditResolutions.map(value => <option key={value} value={value}>{value}</option>)}</select></label> : <label>Quality<select aria-label="Edit quality" value={quality} onChange={(e) => setQuality(e.target.value)}>{qualityOptions.map((value) => <option key={value} value={value}>{qualityLabels[value]}</option>)}</select></label>}
          {!isIdeogram && !isNano && <label title="Planning before rendering. Higher effort can help complex layouts and text, but takes longer.">Planning<select aria-label="Edit planning effort" value={planningEffort} onChange={event => setPlanningEffort(event.target.value)}>{openAiImage26PlanningOptions.map(value => <option key={value} value={value}>{qualityLabels[value]}</option>)}</select></label>}
          {isIdeogram && <label>Precision<select aria-label="Edit precision" value={editPrecision} onChange={(e) => setEditPrecision(e.target.value)}>{ideogramImageEditPrecisionOptions.map((value) => <option key={value} value={value}>{value === "high" ? "High" : "Regular"}</option>)}</select></label>}
        </fieldset>}
        <div className="ies-run-section">
          <small>{modelLabel(result?.model || result?.cost?.model || model)} <span>{resultProvider === "fal.ai" ? "Fal" : resultProvider || providerLabel}</span></small>
          {!reviewing && <button className="ies-primary" type="button" onClick={generate} disabled={busy || !size || !providerAvailable || (mode === "remove" ? !hasSelection : !prompt.trim() && !(mode === "sketch" && hasDrawing))}><Brush size={17} />{busy ? "Generating..." : "Generate Edit"}</button>}
          {!reviewing && showApiCosts && <small className="ies-cost">Variable API cost</small>}
          {!reviewing && !providerAvailable && <p role="status" className="ies-warning">Enable {isNanoBanana3Model(model) ? "Fal or Krea" : "Fal"} in Settings to use {model} image editing.{!isNanoBanana3Model(model) && " Atlas Cloud and Krea are not supported for this model in Draw and Edit."}</p>}
        </div>
        {versions.length > 0 && <label>Versions<select aria-label="Edit version" value={resultIndex} disabled={busy || saving} onChange={(e) => { setResultIndex(Number(e.target.value)); setView("split"); }}><option value="-1">Current draft</option>{versions.map((version, i) => <option key={version.url} value={i}>Edit {i + 1}</option>)}</select></label>}
        {reviewing && <div className="ies-result-actions">
          <button className="ies-primary" type="button" disabled={saving} onClick={() => accept("copy")}><Plus size={17} />{acceptLabel}</button>
          {canApply && <button type="button" disabled={saving} onClick={() => accept("apply")}><Check size={17} />Apply to Source</button>}
          <button type="button" disabled={saving} onClick={continueEditing}><Pencil size={17} />Continue Editing</button>
          <a href={result.url} download={result.fileName}><Download size={17} />Download</a>
        </div>}
        {error && <p className="ies-error" role="alert">{error}</p>}{warning && <p className="ies-warning" role="status">{warning}</p>}
      </aside>
    </div>
    {confirmClose && <div className="ies-confirm"><div role="alertdialog" aria-label="Discard edit draft"><h3>{layerActivity.dirty ? "Close this edit?" : "Discard this draft?"}</h3><p>{layerActivity.dirty ? "Layer changes have not been added to the canvas. Unsaved drawing marks will be discarded." : "Generated edits are kept in History. Unsaved drawing marks will be discarded."}</p><div><button onClick={() => setConfirmClose(false)}>Keep Editing</button><button className="ies-primary" onClick={onClose}>{layerActivity.dirty ? "Close Editor" : "Discard Draft"}</button></div></div></div>}
  </section>;
}
