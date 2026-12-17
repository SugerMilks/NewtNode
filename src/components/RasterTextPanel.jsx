import React from "react";
import { useConfirmation } from "./ConfirmationDialog.jsx";
import { AlignLeft, AlignCenter, AlignRight, Bold, Italic, Underline, Check, LoaderCircle, RefreshCw, X } from "lucide-react";
import RasterColorControl from "./RasterColorControl.jsx";
import { appleMobileFontNames, rasterTextDefaults, sameRasterText, validRasterFontName } from "../rasterText.js";
import { drawRasterText, loadRasterFontFace } from "../rasterTextCanvas.js";
import { systemApi } from "../api/newtApi.js";
import { textLayerPlacement } from "../rasterTextLayer.js";
import { canvasPng } from "../rasterMaskCanvas.js";
import { uploadRasterCanvas } from "../rasterPaintCanvas.js";
import { useEditorToolHistory } from "./useEditorUndo.js";

export default function RasterTextPanel({ layer, document: doc, workflowContext, onPreview, onApply, onDiscard }) {
  const [ask, confirmation] = useConfirmation(layer?.id);
  const [settings, setSettings] = React.useState(() => ({ ...(layer?.text || rasterTextDefaults) }));
  const [search, setSearch] = React.useState("");
  const [fonts, setFonts] = React.useState(() => appleMobileFontNames.map(name => ({ name, label: name, family: name })));
  const [fontRefresh, setFontRefresh] = React.useState(0), [loadingFonts, setLoadingFonts] = React.useState(true), [fontError, setFontError] = React.useState("");
  const [error, setError] = React.useState(""), [rendering, setRendering] = React.useState(false), [saving, setSaving] = React.useState(false);
  const root = React.useRef(null), raster = React.useRef(null), live = React.useRef(false), submitting = React.useRef(false), events = React.useRef(null);
  const history = React.useRef({ past: [], future: [] }), current = React.useRef(settings); current.current = settings;
  function change(values) {
    if (submitting.current) return;
    const next = { ...current.current, ...values };
    if (JSON.stringify(next) === JSON.stringify(current.current)) return;
    history.current.past.push(current.current); if (history.current.past.length > 80) history.current.past.shift(); history.current.future = [];
    current.current = next; raster.current = null; setSettings(next);
  }
  function undo(redo = false) {
    if (submitting.current) return;
    const from = redo ? history.current.future : history.current.past, to = redo ? history.current.past : history.current.future;
    if (!from.length) return;
    to.push(current.current); const next = from.pop(); current.current = next; raster.current = null; setSettings(next);
  }
  useEditorToolHistory(undo, history.current.past.length, history.current.future.length, saving);
  const changed = layer?.text ? JSON.stringify(settings) !== JSON.stringify(layer.text) : Boolean(settings.content.trim());
  async function discard() { if (!submitting.current && (!changed || await ask({ title: "Discard text changes?", message: "Changes you made to this text will be lost.", action: "Discard" }))) onDiscard(); }
  events.current = { discard };
  React.useEffect(() => {
    let cancelled = false;
    setLoadingFonts(true); setFontError("");
    systemApi.fonts({ refresh: fontRefresh > 0 }).then(result => {
      if (cancelled || !result.supported) return;
      if (!Array.isArray(result.fonts) || !result.fonts.length || result.fonts.length > 20000 || result.fonts.some(font => !validRasterFontName(font?.name) || !validRasterFontName(font?.label) || !validRasterFontName(font?.family))) throw new Error("Could not read installed fonts. Refresh the font list to try again.");
      setFonts(result.fonts);
    }).catch(failure => { if (!cancelled) setFontError(failure.message); })
      .finally(() => { if (!cancelled) setLoadingFonts(false); });
    return () => { cancelled = true; };
  }, [fontRefresh]);
  React.useEffect(() => {
    live.current = true;
    const parent = root.current.closest(".image-layers-dialog");
    const key = e => { if (e.key === "Escape" && !e.isComposing) { e.preventDefault(); e.stopPropagation(); events.current.discard(); } };
    parent.addEventListener("keydown", key, true);
    return () => { live.current = false; parent.removeEventListener("keydown", key, true); onPreview(null); };
  }, []);
  React.useEffect(() => {
    let cancelled = false, url = "", face;
    const canvas = document.createElement("canvas"); raster.current = null; setRendering(Boolean(settings.content.trim())); setError("");
    if (!settings.content.trim()) { onPreview(null); return; }
    const timer = setTimeout(async () => {
      try {
        face = await loadRasterFontFace(settings.font); if (cancelled) return;
        document.fonts.add(face);
        const text = drawRasterText(canvas, settings, face.family), placement = textLayerPlacement(text, layer, doc);
        const blob = await canvasPng(canvas); if (cancelled) return;
        url = URL.createObjectURL(blob); raster.current = { canvas, text, settings };
        onPreview({ url, layer: { ...layer, ...placement, text, opacity: layer?.opacity ?? 1 } });
        setRendering(false);
      } catch (failure) { if (!cancelled) { setError(failure.message); setRendering(false); onPreview(null); } }
    }, 90);
    return () => { cancelled = true; clearTimeout(timer); if (url) URL.revokeObjectURL(url); if (face) document.fonts.delete(face); canvas.width = canvas.height = 1; };
  }, [settings]);
  async function apply() {
    const result = raster.current;
    if (!result || result.settings !== current.current || submitting.current || rendering) return;
    if (layer?.text && sameRasterText(result.text, layer.text)) { onDiscard(); return; }
    submitting.current = true; setSaving(true); setError("");
    try { const url = await uploadRasterCanvas(result.canvas, workflowContext, "text-layer"); if (live.current) await onApply({ url, text: result.text }); }
    catch (failure) { if (live.current) setError(failure.message); }
    finally { if (live.current) { submitting.current = false; setSaving(false); } }
  }
  const selectedFont = fonts.find(font => font.name === settings.font) || { name: settings.font, label: settings.font };
  const query = search.trim().toLowerCase();
  const options = [selectedFont, ...fonts.filter(font => font.name !== settings.font && font.label !== settings.font && [font.name, font.label, font.family].some(value => value.toLowerCase().includes(query)))];
  return <div className="raster-text-panel" ref={root}>
    {confirmation}
    <div className="layers-panel-header"><strong>{layer ? "Edit Text" : "Text"}</strong><button type="button" title="Close text tool" aria-label="Close text tool" disabled={saving} onClick={discard}><X size={18} /></button></div>
    <fieldset className="raster-tool-settings" disabled={saving}>
      <textarea aria-label="Text content" placeholder="Text" value={settings.content} maxLength={2000} rows={4} onChange={e => change({ content: e.target.value })} autoFocus />
      <div className="raster-tool-field"><div className="raster-font-heading"><span>Font {rendering && <LoaderCircle size={13} className="layers-export-spinner" aria-label="Preparing text" />}</span><button type="button" title="Refresh installed fonts" aria-label="Refresh installed fonts" disabled={loadingFonts} onClick={() => setFontRefresh(value => value + 1)}>{loadingFonts ? <LoaderCircle size={15} className="layers-export-spinner" /> : <RefreshCw size={15} />}</button></div><input type="search" aria-label="Find font" placeholder="Find font" value={search} onChange={e => setSearch(e.target.value)} /><select aria-label="Text font" value={settings.font} onChange={e => change({ font: e.target.value })}>{options.map(font => <option key={font.name} value={font.name}>{font.label}</option>)}</select></div>
      {fontError && <p role="alert" className="layers-error">{fontError}</p>}
      <label className="raster-tool-field"><span>Size</span><input aria-label="Text size" type="number" min={1} max={1000} value={settings.size} onChange={e => { const value = e.target.valueAsNumber; if (Number.isFinite(value) && value >= 1 && value <= 1000) change({ size: value }); }} /></label>
      <div className="raster-tool-segments">{[["bold", "Bold", Bold], ["italic", "Italic", Italic], ["underline", "Underline", Underline]].map(([key, title, Icon]) => <button key={key} type="button" aria-label={title} title={title} aria-pressed={settings[key]} onClick={() => change({ [key]: !settings[key] })}><Icon size={17} /></button>)}<span className="raster-tool-divider" />{[["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]].map(([align, Icon]) => <button key={align} type="button" aria-label={`Align text ${align}`} title={`Align text ${align}`} aria-pressed={settings.align === align} onClick={() => change({ align })}><Icon size={17} /></button>)}</div>
      <RasterColorControl label="Text color" value={settings.color} onChange={color => change({ color })} disabled={saving} onError={setError} />
      <details className="raster-text-spacing"><summary>Spacing</summary>{[["lineHeight", "Line height", .5, 4, .05], ["spacing", "Tracking", 0, 100, .1]].map(([key, title, min, max, step]) => <label key={key} className="raster-tool-range" title={key === "spacing" ? "Spacing between text characters, in pixels" : undefined}><span>{title}</span><output>{settings[key]}{key === "spacing" ? " px" : ""}</output><input type="range" aria-label={title} aria-valuetext={key === "spacing" ? `${settings[key]} pixels` : undefined} value={settings[key]} min={min} max={max} step={step} onChange={e => change({ [key]: Number(e.target.value) })} /></label>)}</details>
    </fieldset>
    {error && <p role="alert" className="layers-error">{error}</p>}
    <button type="button" className="layers-save raster-tool-apply" disabled={saving || rendering || !raster.current || !changed || Boolean(error)} onClick={apply}>{saving || rendering ? <LoaderCircle size={17} className="layers-export-spinner" /> : <Check size={17} />}{layer ? "Apply Text" : "Add Text Layer"}</button>
  </div>;
}
