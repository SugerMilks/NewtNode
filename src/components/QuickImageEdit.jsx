import React from "react";
import { Check, Crosshair, LoaderCircle, Pencil, Plus, ScanEye, Trash2, X } from "lucide-react";
import { nodeApi } from "../api/newtApi.js";
import { imageEditSize } from "../imageEdit.js";
import { nanoBanana3ModelName } from "../nanoBanana3.js";
import { appendWorkflowContextFormFields } from "../workflowContext.js";
import { notifyGenerationTaskComplete } from "../generationChime.js";
import { drawQuickEditMarkers, quickEditMarkerLimit, quickEditMarkerPoint, quickEditPrompt } from "../quickImageEdit.js";
import { ComparisonDivider, useComparisonWipe } from "./ComparisonDivider.jsx";
import { useImagePreviewViewport } from "./useImagePreviewViewport.js";
import "./quickImageEdit.css";

export function QuickImageEdit({ item, workflowContext, provider, canApply, onAccept, onClose, showApiCosts = false }) {
  const [base, setBase] = React.useState(item);
  const [prompt, setPrompt] = React.useState("");
  const [markers, setMarkers] = React.useState([]);
  const [marking, setMarking] = React.useState(false);
  const markerHelpId = React.useId();
  const [exampleMarker, setExampleMarker] = React.useState(null);
  const [size, setSize] = React.useState(null);
  const [stageSize, setStageSize] = React.useState({ width: 0, height: 0 });
  const [result, setResult] = React.useState(null);
  const [reviewMode, setReviewMode] = React.useState("edited");
  const wipe = useComparisonWipe();
  const comparing = result && reviewMode === "compare";
  const [busy, setBusy] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [warning, setWarning] = React.useState("");
  const [confirmClose, setConfirmClose] = React.useState(false);
  const rootRef = React.useRef(null), stageRef = React.useRef(null), surfaceRef = React.useRef(null);
  const mounted = React.useRef(false), working = React.useRef(false), nextMarker = React.useRef(1);
  const showMarkerHelp = () => setExampleMarker(markers.at(-1)?.id ?? nextMarker.current);
  const hideMarkerHelp = () => setExampleMarker(null);
  const available = provider === "fal" || provider === "krea";
  const scale = size ? Math.min(1, stageSize.width / size.width, stageSize.height / size.height) : 0;
  const imageSize = { width: (size?.width || 0) * scale, height: (size?.height || 0) * scale };
  const viewport = useImagePreviewViewport({ stageRef, imageSize, enabled: Boolean(size), sourceKey: base.url,
    canPan: !marking || Boolean(result), isEditing: () => Boolean(wipe.wipeGesture.current) });
  // Keep the handle in the visible image and map its position back through zoom and pan.
  const { scale: zoom, x } = viewport.view;
  const visibleImage = { width: Math.min(stageSize.width, imageSize.width * zoom), height: Math.min(stageSize.height, imageSize.height * zoom) };
  const splitX = imageSize.width / 2 + (visibleImage.width * (wipe.split / 100 - 0.5) - x) / zoom;

  React.useEffect(() => {
    mounted.current = true; rootRef.current?.focus();
    return () => { mounted.current = false; };
  }, []);
  React.useLayoutEffect(() => {
    const stage = stageRef.current;
    const measure = () => setStageSize({ width: stage.clientWidth, height: stage.clientHeight });
    measure(); const observer = new ResizeObserver(measure); observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  function close() {
    if (working.current) return;
    if (prompt.trim() || markers.length || result) setConfirmClose(true);
    else onClose();
  }
  function keyboard(event) {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      if (exampleMarker !== null) { hideMarkerHelp(); return; }
      if (viewport.cancelPan()) return;
      if (confirmClose) setConfirmClose(false); else close();
    }
    if (event.key === "Tab") {
      const container = confirmClose ? rootRef.current.querySelector(".quick-edit-confirm") : rootRef.current;
      const controls = [...container.querySelectorAll('button:not(:disabled), textarea:not(:disabled), [tabindex="0"]')].filter(element => element.offsetParent);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !controls.includes(document.activeElement))) { event.preventDefault(); first?.focus(); }
    }
  }
  function placeMarker(event) {
    if (!marking || working.current || result || event.button !== 0 || event.target.closest("button")) return;
    const point = quickEditMarkerPoint(event.clientX, event.clientY, surfaceRef.current.getBoundingClientRect());
    if (!point || markers.length >= quickEditMarkerLimit) return;
    event.preventDefault(); event.stopPropagation();
    const marker = { ...point, id: nextMarker.current++ };
    setMarkers(current => [...current, marker]);
  }
  async function generate() {
    if (working.current || !size || !available || !prompt.trim() || result) return;
    working.current = true; setBusy(true); setError(""); setWarning("");
    try {
      imageEditSize(size.width, size.height, nanoBanana3ModelName);
      const form = new FormData();
      appendWorkflowContextFormFields(form, workflowContext);
      for (const [key, value] of Object.entries({ sourceUrl: base.url, requestId: crypto.randomUUID(), prompt: quickEditPrompt(prompt, markers),
        mode: "edit", model: nanoBanana3ModelName, resolution: "2K", blank: "false", nodeId: item.editContext?.nodeId || "", nodeTitle: "Image Edit" })) form.append(key, value);
      if (markers.length) {
        const canvas = document.createElement("canvas"); canvas.width = size.width; canvas.height = size.height;
        drawQuickEditMarkers(canvas.getContext("2d"), markers, size.width, size.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
        if (!blob) throw new Error("Could not prepare the marker reference. No generation was submitted.");
        form.append("drawing", blob, "markers.png");
      }
      if (!mounted.current) return;
      const response = await nodeApi.editImage(form);
      if (!mounted.current) return;
      if (!response.item?.url) throw new Error("The edit returned no image. Check History before running again.");
      setResult({ ...response.item, before: base.url, editDescription: prompt.trim(), editMethod: "edit", editSource: "quick-edit" });
      setReviewMode("edited"); wipe.setSplit(50); setWarning(response.warning || ""); notifyGenerationTaskComplete();
    } catch (failure) { if (mounted.current) setError(failure.message || "Image edit failed. Check History before running again."); }
    finally { working.current = false; if (mounted.current) setBusy(false); }
  }
  async function accept(action) {
    if (working.current || !result) return;
    working.current = true; setSaving(true); setError("");
    try { await onAccept(item, result, action); if (mounted.current) onClose(); }
    catch (failure) { if (mounted.current) setError(failure.message || "Could not apply the edit."); }
    finally { working.current = false; if (mounted.current) setSaving(false); }
  }
  function continueEditing() {
    setBase(result); setResult(null); setPrompt(""); setMarkers([]); setMarking(false);
    nextMarker.current = 1; setError(""); setWarning("");
  }
  return <section data-editor-history-root ref={rootRef} className="quick-image-edit" role="dialog" aria-modal="true" aria-label="Prompt Edit" aria-busy={busy || saving} tabIndex={-1}
    onKeyDown={keyboard} onPointerDown={event => event.stopPropagation()}>
    <header><strong><Pencil size={18} />Prompt Edit</strong><button type="button" title="Close image editor" aria-label="Close image editor" disabled={busy || saving} onClick={close}><X size={20} /></button></header>
    <div className="quick-edit-toolbar">
      {!result ? <>
        <div className="quick-edit-marker-tool">
          <button type="button" aria-label="Place numbered markers" aria-describedby={markerHelpId} aria-pressed={marking} disabled={busy || !size}
            onMouseEnter={showMarkerHelp} onMouseLeave={hideMarkerHelp} onFocus={showMarkerHelp} onBlur={hideMarkerHelp}
            onClick={() => { hideMarkerHelp(); setMarking(value => !value); }}><Crosshair size={18} /></button>
          <div role="tooltip" id={markerHelpId} className="quick-edit-marker-tip" hidden={exampleMarker === null || busy || !size}>
            <strong>Numbered markers</strong>
            <p>Click the area you want to edit, then use the marker number in your prompt.</p>
            <span>&ldquo;Make the jacket at marker {exampleMarker ?? 1} blue.&rdquo;</span>
          </div>
        </div>
        {markers.length > 0 && <button type="button" title="Clear markers" aria-label="Clear markers" disabled={busy} onClick={() => setMarkers([])}><Trash2 size={18} /></button>}
      </> : <div className="quick-edit-comparison" role="group" aria-label="Compare edit">
        <button type="button" aria-pressed={reviewMode === "original"} onClick={() => setReviewMode("original")}>Original</button>
        <button type="button" title="Compare original and edited images" aria-label="Compare original and edited images" aria-pressed={comparing} onClick={() => setReviewMode(comparing ? "edited" : "compare")}><ScanEye size={18} /></button>
        <button type="button" aria-pressed={reviewMode === "edited"} onClick={() => setReviewMode("edited")}>Edited</button>
      </div>}
    </div>
    <div ref={stageRef} className={`quick-edit-stage output-image-viewport ${marking && !result ? "marking" : ""}`} tabIndex={0} aria-label="Image reference" {...viewport.handlers}>
      <div ref={surfaceRef} className="quick-edit-image" style={{ ...imageSize, transform: `translate(${viewport.view.x}px, ${viewport.view.y}px) scale(${viewport.view.scale})`, "--marker-scale": 1 / viewport.view.scale }} onPointerDown={placeMarker}>
        <img src={base.url} alt="Original image" draggable={false}
          style={{ visibility: result && reviewMode === "edited" ? "hidden" : "visible", clipPath: comparing ? `inset(0 ${imageSize.width - splitX}px 0 0)` : undefined }}
          onLoad={event => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} onError={() => { setSize(null); setError("Could not load the original image."); }} />
        {result && reviewMode !== "original" && <img className="quick-edit-result" src={result.url} alt="Edited result" draggable={false}
          style={{ clipPath: comparing ? `inset(0 0 0 ${splitX}px)` : undefined }} onError={() => setError("Could not load the edited image. The saved result is available in History.")} />}
        {!result && markers.map(marker => <button type="button" key={marker.id} className="quick-edit-marker" style={{ left: `${marker.x * 100}%`, top: `${marker.y * 100}%` }} title={`Remove marker ${marker.id}`} aria-label={`Remove marker ${marker.id}`} disabled={busy} onClick={() => setMarkers(current => current.filter(value => value.id !== marker.id))}>{marker.id}</button>)}
      </div>
      {comparing && <div className="quick-edit-wipe" style={visibleImage}>
        <ComparisonDivider wipe={wipe} label="Prompt Edit comparison divider" leftLabel="original" rightLabel="edited" onDismiss={() => setReviewMode("edited")} />
      </div>}
      {busy && <div className="quick-edit-progress" role="status"><LoaderCircle size={24} />Generating edit...</div>}
    </div>
    <footer>
      {!result && <textarea aria-label="Edit prompt" placeholder="Describe your edit..." rows={3} maxLength={8000} value={prompt} disabled={busy} onChange={event => setPrompt(event.target.value)} />}
      {error && <p className="quick-edit-error" role="alert">{error}</p>}
      {warning && <p className="quick-edit-error" role="status">{warning}</p>}
      {!available && !result && <p className="quick-edit-error">Enable Fal or Krea in Settings to edit with Nano Banana 3.</p>}
      <div className="quick-edit-actions">
        {showApiCosts && !result && <small>Variable API cost</small>}
        {result ? <>
          <button type="button" title="Revise this image" aria-label="Revise this image" disabled={saving} onClick={continueEditing}><Pencil size={18} /></button>
          <button type="button" disabled={saving} onClick={() => accept("copy")}><Plus size={17} />Add Image to Canvas</button>
          {canApply && <button type="button" className="quick-edit-primary" disabled={saving} onClick={() => accept("apply")}><Check size={17} />Apply to Source</button>}
        </> : <button type="button" className="quick-edit-primary" disabled={busy || !size || !available || !prompt.trim()} onClick={generate}>{busy ? <LoaderCircle className="quick-edit-spinner" size={18} /> : <Pencil size={18} />}{busy ? "Generating edit..." : "Generate Edit"}</button>}
      </div>
    </footer>
    {confirmClose && <div className="quick-edit-confirm-backdrop"><div className="quick-edit-confirm" role="alertdialog" aria-modal="true" aria-label="Discard image edit"><p>Close without applying this edit?</p><div><button type="button" autoFocus onClick={() => setConfirmClose(false)}>Keep Editing</button><button type="button" onClick={onClose}>Discard</button></div></div></div>}
  </section>;
}
