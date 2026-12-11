import React from "react";
import { editorSourceKey, pendingEditorSources, loadEditorSource, importEditorSources, imageEditorLayerImages } from "../imageEditor.js";
import { editorHistorySnapshot } from "../rasterEditorHistory.js";

// Receipts outlive layers: undo/deletion must not cause a still-connected image to reappear.
export function useImageEditorImports({ node, sources, scope, onUpdate, historySession, workspace, disabled = false }) {
  const cache = React.useMemo(() => ({ loaded: new Map(), accepted: new Set() }), [scope]);
  const [prepared, setPrepared] = React.useState(null), [loading, setLoading] = React.useState(false), [error, setError] = React.useState("");
  const [retry, setRetry] = React.useState(0);
  const pending = pendingEditorSources(sources, node.data.imageEditorSources).filter(source => !cache.accepted.has(editorSourceKey(source)));
  const signature = JSON.stringify(pending.map(editorSourceKey));
  const latest = React.useRef(null); latest.current = { node, sources, onUpdate, workspace, disabled };
  React.useEffect(() => {
    let cancelled = false;
    setPrepared(null); setError(""); setLoading(!disabled && Boolean(pending.length));
    if (disabled || !pending.length) return;
    async function load() {
      const images = [], failures = [];
      if (pending.length > 24) failures.push("Attach up to 24 new image layers at a time.");
      else for (const source of pending) {
        if (cancelled) return;
        const key = editorSourceKey(source);
        if (!cache.loaded.has(key)) cache.loaded.set(key, loadEditorSource(source));
        try { images.push(await cache.loaded.get(key)); }
        catch (failure) { failures.push(failure.message); }
      }
      if (!cancelled) { setPrepared({ scope, signature, images, error: failures.join(" ") }); setLoading(false); }
    }
    load();
    return () => { cancelled = true; };
  }, [scope, signature, retry, disabled]);

  React.useEffect(() => {
    if (!prepared || prepared.scope !== scope || prepared.signature !== signature || disabled) return;
    const { node: live, sources: connected, onUpdate: update, workspace: editor } = latest.current;
    const wanted = new Set(pendingEditorSources(connected, live.data.imageEditorSources).map(editorSourceKey));
    const images = prepared.images.filter(source => wanted.has(editorSourceKey(source)) && !cache.accepted.has(editorSourceKey(source)));
    if (!images.length) { setError(prepared.error); return; }
    // An open editor owns its current draft. Wait for its active tool/gesture/save to finish.
    if (editor === null || editor && !editor.canImport) return;
    try {
      let imported;
      if (editor) imported = editor.appendSources(images, live.data.imageEditorSources || []);
      else {
        const before = live.data.imageEditorDocument;
        imported = importEditorSources(before, live.data.imageEditorSources || [], images);
        if (before) {
          const previous = historySession.resume(editorHistorySnapshot(before, before.layers, before.folders || []));
          const added = imported.document.layers.filter(layer => !before.layers.some(item => item.id === layer.id)).map(layer => layer.id);
          historySession.record(previous, editorHistorySnapshot(imported.document, imported.document.layers, imported.document.folders || [], added));
        }
      }
      if (!imported) return;
      const patch = { imageEditorDocument: imported.document, imageEditorSources: imported.bindings,
        imageEditorLayerImages: imageEditorLayerImages(live.data, imported.document.layers),
        ...(!live.data.imageEditorOriginal ? { imageEditorOriginal: imported.document } : {}) };
      update(live.id, patch);
      images.forEach(source => cache.accepted.add(editorSourceKey(source)));
      setError(prepared.error);
    } catch (failure) { setError(`${failure.message} Existing layers have been kept.`); }
  }, [prepared, scope, signature, node.data.imageEditorDocument, node.data.imageEditorSources, workspace, disabled]);

  return { loading, error, retry: () => { cache.loaded.clear(); setRetry(value => value + 1); } };
}
