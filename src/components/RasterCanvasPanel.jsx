import React from "react";
import { createPortal } from "react-dom";
import { Check, X, Link, Unlink, ArrowUp, Circle, ArrowLeftRight } from "lucide-react";
import { canvasAnchors, canvasSizeRect, reframeRasterCanvas, fitRasterCrop, dragRasterCrop } from "../rasterCanvas.js";
import { useEditorToolHistory } from "./useEditorUndo.js";

function PixelField({ label, value, max = 8192, min = 1, onChange }) {
  const [draft, setDraft] = React.useState(null);
  return <label className="raster-tool-field"><span>{label}</span><input type="number" aria-label={label} min={min} max={max} step="1" value={draft ?? value}
    onChange={event => setDraft(event.target.value)} onBlur={() => {
      if (draft !== null && draft.trim() && Number.isFinite(Number(draft))) onChange(Math.max(min, Math.min(max, Math.round(Number(draft)))));
      setDraft(null);
    }} onKeyDown={event => {
      if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); event.currentTarget.blur(); }
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setDraft(null); }
    }} /></label>;
}

export default function RasterCanvasPanel({ mode, document, artboardRef, scale, handActive, controller, onApply, onDiscard, onPainting, onPreview }) {
  const crop = mode === "crop";
  const [state, setState] = React.useState(() => ({ rect: { x: 0, y: 0, width: document.width, height: document.height }, width: document.width, height: document.height, anchor: 4, ratio: "free", linked: false }));
  const current = React.useRef(state); current.current = state;
  const history = React.useRef({ past: [], future: [] }), drag = React.useRef(null);
  const [revision, setRevision] = React.useState(0), [dragging, setDragging] = React.useState(false);
  const change = next => {
    if (JSON.stringify(next) === JSON.stringify(current.current)) return;
    history.current.past = [...history.current.past.slice(-49), current.current]; history.current.future = [];
    current.current = next; setState(next); setRevision(value => value + 1);
  };
  const ratio = state.ratio === "original" ? document.width / document.height : state.ratio === "free" ? 0 : state.ratio.split(":").map(Number).reduce((a, b) => a / b);
  const rect = crop ? state.rect : canvasSizeRect(document, state.width, state.height, state.anchor);
  let nextDocument, error = "";
  try { nextDocument = reframeRasterCanvas(document, rect, crop); } catch (failure) { error = failure.message; }
  React.useLayoutEffect(() => {
    onPreview(!crop && !error ? rect : null);
    return () => onPreview(null);
  }, [crop, error, rect.x, rect.y, rect.width, rect.height, onPreview]);
  const changed = rect.x !== 0 || rect.y !== 0 || rect.width !== document.width || rect.height !== document.height;
  function finish(cancel = false) {
    const g = drag.current; if (!g) return false;
    drag.current = null; setDragging(false); onPainting(false);
    const after = current.current; current.current = g.before;
    if (cancel) setState(g.before); else change(after);
    if (g.element.hasPointerCapture(g.pointerId)) g.element.releasePointerCapture(g.pointerId);
    return true;
  }
  function undo(redo) {
    if (finish(true)) return;
    const from = redo ? history.current.future : history.current.past, to = redo ? history.current.past : history.current.future;
    const next = from.pop(); if (!next) return;
    to.push(current.current); current.current = next; setState(next); setRevision(value => value + 1);
  }
  useEditorToolHistory(undo, history.current.past.length || dragging, history.current.future.length, false);
  React.useLayoutEffect(() => {
    controller.current = { cancel: () => { if (!finish(true)) onDiscard(); }, apply: () => { if (!drag.current && !error && changed) onApply(nextDocument); } };
    return () => { controller.current = null; };
  });
  React.useEffect(() => {
    const cancel = () => finish(true);
    window.addEventListener("blur", cancel);
    return () => { window.removeEventListener("blur", cancel); onPainting(false); };
  }, []);
  function begin(event, handle) {
    if (event.button !== 0 || handActive || drag.current) return;
    event.preventDefault(); event.stopPropagation(); event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { before: current.current, handle, x: event.clientX, y: event.clientY, pointerId: event.pointerId, element: event.currentTarget, scale };
    setDragging(true); onPainting(true);
  }
  function move(event) {
    const g = drag.current; if (!g || g.pointerId !== event.pointerId) return;
    event.preventDefault(); event.stopPropagation();
    const next = { ...g.before, rect: dragRasterCrop(g.before.rect, g.handle, (event.clientX - g.x) / g.scale, (event.clientY - g.y) / g.scale, document, ratio || (event.shiftKey && g.handle !== "move" ? g.before.rect.width / g.before.rect.height : 0)) };
    current.current = next; setState(next);
  }
  const events = { onPointerMove: move, onPointerUp: event => { if (drag.current?.pointerId === event.pointerId) { move(event); finish(); } }, onPointerCancel: () => finish(true), onLostPointerCapture: () => finish(true) };
  function dimensions(key, value) {
    if (crop) {
      const other = key === "width" ? "height" : "width";
      const sized = { ...state.rect, [key]: value, ...(ratio ? { [other]: key === "width" ? value / ratio : value * ratio } : {}) };
      change({ ...state, rect: fitRasterCrop(sized, document, ratio) });
    } else {
      const other = key === "width" ? "height" : "width", aspect = state.width / state.height;
      change({ ...state, [key]: value, ...(state.linked ? { [other]: Math.max(1, Math.round(key === "width" ? value / aspect : value * aspect)) } : {}) });
    }
  }
  const corners = ratio ? ["nw", "ne", "sw", "se"] : ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
  const overlay = <div className={`raster-canvas-overlay ${handActive ? "panning" : ""}`} aria-label={crop ? "Crop overlay" : "Canvas size preview"}>
    {crop && <div className="raster-crop-shade" style={{ clipPath: `polygon(evenodd, 0 0,100% 0,100% 100%,0 100%,0 0,${rect.x * scale}px ${rect.y * scale}px,${(rect.x + rect.width) * scale}px ${rect.y * scale}px,${(rect.x + rect.width) * scale}px ${(rect.y + rect.height) * scale}px,${rect.x * scale}px ${(rect.y + rect.height) * scale}px,${rect.x * scale}px ${rect.y * scale}px)` }} />}
    {!error && <div className={`raster-canvas-boundary ${crop ? "cropping" : "resizing"}`} style={{ left: rect.x * scale, top: rect.y * scale, width: rect.width * scale, height: rect.height * scale }}
      role={crop ? "group" : undefined} tabIndex={crop ? 0 : undefined} aria-label={crop ? "Move crop" : undefined} onPointerDown={event => crop && begin(event, "move")} {...events}
      onKeyDown={event => {
        if (!crop || !event.key.startsWith("Arrow") || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault(); event.stopPropagation(); const step = event.shiftKey ? 10 : 1;
        change({ ...state, rect: dragRasterCrop(rect, "move", event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0, event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0, document) });
      }}>
      {crop && <><span className="raster-crop-thirds" />{corners.map(handle => <button key={handle} type="button" className={`raster-crop-handle handle-${handle}`} aria-label={`Crop ${handle}`} title={`Resize crop ${handle.toUpperCase()}`} onPointerDown={event => begin(event, handle)} />)}</>}
    </div>}
  </div>;
  return <section className="raster-canvas-panel" data-revision={revision}>
    <div className="raster-edit-heading"><strong>{crop ? "Crop" : "Canvas Size"}</strong><button type="button" aria-label="Cancel canvas changes" title="Cancel" onClick={onDiscard}><X size={17} /></button></div>
    <fieldset className="raster-tool-settings" disabled={dragging}>
      {crop && <label className="raster-tool-field"><span>Aspect Ratio</span><select aria-label="Crop aspect ratio" value={state.ratio} onChange={event => {
        const value = event.target.value, aspect = value === "original" ? document.width / document.height : value === "free" ? 0 : value.split(":").map(Number).reduce((a, b) => a / b);
        change({ ...state, ratio: value, rect: fitRasterCrop(state.rect, document, aspect) });
      }}>{["free", "original", "1:1", "4:3", "3:2", "16:9", "9:16"].map(value => <option key={value} value={value}>{value === "free" ? "Free" : value === "original" ? "Original" : value}</option>)}</select></label>}
      <div className="raster-canvas-dimensions">
        <PixelField label="Width (px)" value={rect.width} max={crop ? document.width : 8192} onChange={value => dimensions("width", value)} />
        <PixelField label="Height (px)" value={rect.height} max={crop ? document.height : 8192} onChange={value => dimensions("height", value)} />
      </div>
      {crop ? <div className="raster-canvas-dimensions"><PixelField label="Left (px)" value={rect.x} min={0} max={document.width - rect.width} onChange={x => change({ ...state, rect: { ...rect, x } })} /><PixelField label="Top (px)" value={rect.y} min={0} max={document.height - rect.height} onChange={y => change({ ...state, rect: { ...rect, y } })} /></div>
        : <>
          <div className="layers-actions"><button type="button" aria-label="Lock canvas aspect ratio" title="Lock aspect ratio" aria-pressed={state.linked} onClick={() => change({ ...state, linked: !state.linked })}>{state.linked ? <Link size={17} /> : <Unlink size={17} />}</button>
            <button type="button" aria-label="Swap canvas dimensions" title="Swap width and height" onClick={() => change({ ...state, width: state.height, height: state.width })}><ArrowLeftRight size={17} /></button></div>
          <div className="raster-tool-field"><span>Anchor</span><div className="raster-canvas-anchors" role="group" aria-label="Canvas anchor">{canvasAnchors.map((name, index) => <button key={name} type="button" aria-label={`Anchor ${name.toLowerCase()}`} title={name} aria-pressed={state.anchor === index} onClick={() => change({ ...state, anchor: index })}>{index === 4 ? <Circle size={12} /> : <ArrowUp size={16} style={{ transform: `rotate(${[-45, 0, 45, -90, 0, 90, -135, 180, 135][index]}deg)` }} />}</button>)}</div></div>
        </>}
    </fieldset>
    {error && <p className="layers-error" role="alert">{error}</p>}
    <button type="button" className="layers-save raster-tool-apply" disabled={Boolean(error) || !changed || dragging} onClick={() => onApply(nextDocument)}><Check size={17} />{crop ? "Apply Crop" : "Apply Canvas Size"}</button>
    {artboardRef.current && createPortal(overlay, artboardRef.current)}
  </section>;
}
