import React from "react";
import { editorSourceKey, pendingEditorSources, loadLinkedEditorSource, importEditorSources, imageEditorLayerImages } from "../imageEditor.js";
import { editorHistorySnapshot } from "../rasterEditorHistory.js";

// Receipts outlive layers: undo/deletion must not cause a still-connected image to reappear.
export function useImageEditorImports({ node, sources, scope, onUpdate, historySession, workspace, disabled = false }) {
  const cache = React.useMemo(() => ({ loaded: new Map() }), [scope]);
  const [prepared, setPrepared] = React.useState(null), [loading, setLoading] = React.useState(false), [error, setError] = React.useState("");
  const [retry, setRetry] = React.useState(0);
  const pending = pendingEditorSources(sources, node.data.imageEditorSources, node.data.imageEditorDocument);
  const signature = JSON.stringify(pending.map(editorSourceKey));
  const latest = React.useRef(null); latest.current = { node, sources, onUpdate, workspace, disabled };
  React.useEffect(() => {
    let cancelled = false;
    const wanted = new Set(pending.map(editorSourceKey));
    for (const key of cache.loaded.keys()) if (!wanted.has(key)) cache.loaded.delete(key);
    setPrepared(null); setError(""); setLoading(!disabled && Boolean(pending.length));
    if (disabled || !pending.length) return;
    async function load() {
      const images = [], failures = [];
      if (pending.length > 24) failures.push("Attach up to 24 new image layers at a time.");
      else for (const source of pending) {
        if (cancelled) return;
        const key = editorSourceKey(source);
        if (!cache.loaded.has(key)) cache.loaded.set(key, loadLinkedEditorSource(source, node.data.imageEditorSources));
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
    const wanted = new Set(pendingEditorSources(connected, live.data.imageEditorSources, live.data.imageEditorDocument).map(editorSourceKey));
    const images = prepared.images.filter(source => wanted.has(editorSourceKey(source)));
    if (!images.length) { setError(prepared.error); return; }
    // An open editor owns its current draft. Wait for its active tool/gesture/save to finish.
    if (editor === null || editor && !editor.canImport) return;
    try {
      const before = live.data.imageEditorDocument;
      const imported = editor ? editor.appendSources(images, live.data.imageEditorSources)
        : importEditorSources(before, live.data.imageEditorSources, images);
      if (!imported) return;
      const originals = imageEditorLayerImages(live.data, imported.document.layers, imported.replacements);
      if (!editor && before) {
        const previous = historySession.resume(editorHistorySnapshot(before, before.layers, before.folders || []));
        const added = imported.addedIds.length > 0;
        const after = editorHistorySnapshot(imported.document, imported.document.layers, imported.document.folders || [],
          added ? imported.addedIds : previous.selected, added ? "" : previous.selectedFolder);
        historySession.record({ ...previous, originals: imageEditorLayerImages(live.data) }, { ...after, originals });
      }
      const patch = { imageEditorDocument: imported.document, imageEditorSources: imported.bindings,
        imageEditorLayerImages: originals,
        ...(!live.data.imageEditorOriginal ? { imageEditorOriginal: imported.document } : {}) };
      update(live.id, patch);
      setPrepared(null);
      setError(prepared.error);
    } catch (failure) { setError(`${failure.message} Existing layers have been kept.`); }
  }, [prepared, scope, signature, node.data.imageEditorDocument, node.data.imageEditorSources, workspace, disabled]);

  return { loading, error, retry: () => { cache.loaded.clear(); setRetry(value => value + 1); } };
}
