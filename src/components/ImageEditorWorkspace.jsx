import React from "react";
import { useConfirmation, releasePsd } from "./ConfirmationDialog.jsx";
import { createPortal } from "react-dom";
import { Pencil, X, LoaderCircle, Check, RefreshCw, Merge, History, Download, ChevronDown } from "lucide-react";
import ImageLayersWorkspace from "./ImageLayersDialog.jsx";
import "./imageEditStudio.css";
import { useLayersPsdExport } from "./useLayersPsdExport.js";
import { imageLayersApi } from "../api/newtApi.js";
import { workflowContextPayload } from "../workflowContext.js";
import { validateLayerDocument } from "../imageLayers.js";
import { imageEditorSignature, imageEditorOutput, prepareEditorLayerMerge, editorSavedPatch, imageEditorLayerImages } from "../imageEditor.js";
import { resultDownloadFileName } from "../mediaResults.js";

export default function ImageEditorWorkspace({ node, workflowContext, provider, showApiCosts, onUpdate, onClose, onAddImage, historySession, onWorkspaceReady, importError, onRetryImport, background, generating, api = imageLayersApi }) {
  const root = React.useRef(null), token = React.useRef(null);
  const [source] = React.useState(() => structuredClone(node.data.imageEditorDocument));
  const [workspace, setWorkspace] = React.useState(null);
  const [busy, setBusy] = React.useState(false), [toolBusy, setToolBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const scope = JSON.stringify([node.id, workflowContext?.projectId, workflowContext?.workflowPackageId, workflowContext?.workflowPackagePath]);
  const [ask, confirmation] = useConfirmation(scope);
  const current = React.useRef({ node, onUpdate, onAddImage, scope }); current.current = { node, onUpdate, onAddImage, scope };
  const update = patch => current.current.onUpdate(current.current.node.id, patch);
  const psd = useLayersPsdExport({ node, workflowContext, onUpdate, api });
  const blocked = busy || toolBusy || psd.busy;
  const closeBlocked = busy || psd.busy || (toolBusy && !generating);
  const blockedRef = React.useRef(blocked); blockedRef.current = blocked;
  React.useEffect(() => () => { token.current = null; }, []);
  React.useLayoutEffect(() => {
    if (background) return;
    const dialog = root.current;
    dialog.showModal();
    return () => dialog.close();
  }, [background]);
  const context = () => ({ ...workflowContextPayload(workflowContext), nodeId: node.id, nodeTitle: node.data.title || "Image Editor" });
  async function operation(run) {
    if (token.current || blockedRef.current) return;
    const request = {}; token.current = request; setBusy(true); setError("");
    const valid = () => token.current === request && current.current.scope === scope;
    try { await run(valid); }
    catch (failure) { if (valid()) setError(failure.message || "Could not complete the edit."); }
    finally { if (valid()) { token.current = null; setBusy(false); } }
  }
  async function updateOutput(document) {
    await operation(async valid => {
      const { document: saved } = await api.save({ ...context(), document: structuredClone(document) });
      if (valid()) update(editorSavedPatch(current.current.node.data, saved, true));
    });
  }
  async function exportComposition(format) {
    if (token.current || blockedRef.current || !["png", "psd", "imageNode"].includes(format)) return;
    const document = workspace?.getDocument();
    if (!document) return;
    if (format === "psd") { setError(""); await psd.start(document); return; }
    if (format === "imageNode" && !current.current.onAddImage) return;
    await operation(async valid => {
      const { document: saved } = await api.save({ ...context(), document });
      if (!valid()) return;
      const item = imageEditorOutput(saved);
      if (!item) throw new Error("Could not export the full-resolution composition.");
      if (format === "imageNode") current.current.onAddImage(node.id, saved);
      else {
        const link = globalThis.document.createElement("a");
        link.href = item.url; link.download = resultDownloadFileName(item); link.click();
      }
    });
  }
  async function mergeSelected(plan, apply) {
    if (!plan) return;
    await operation(async valid => {
      const { document: saved } = await api.save({ ...context(), document: structuredClone(plan.renderDocument) });
      if (!valid()) return;
      const item = imageEditorOutput(saved);
      if (!item || saved.width !== plan.document.width || saved.height !== plan.document.height) throw new Error("Could not prepare the full-resolution selected layers.");
      const next = { ...plan.document, layers: plan.document.layers.map(layer => layer.id === plan.mergedId ? { ...layer, url: item.url } : layer) };
      if (!apply(next)) throw new Error("Could not add the merged layer. The original layers are unchanged.");
    });
  }
  async function loadVersion(id) {
    if (blocked) return;
    const saved = current.current.node.data.imageEditorVersions?.find(document => document.id === id);
    if (!saved || !await ask({ kind: "restore", title: "Load saved version?", action: "Load Version",
      message: "This replaces the working document. You can undo this change. The published output will stay unchanged." }) || blockedRef.current) return;
    const next = validateLayerDocument(saved);
    workspace?.replaceDocument(next);
  }
  const content = <dialog ref={root} className="image-editor-dialog" aria-label="Image Editor" onCancel={event => { event.preventDefault(); if (!closeBlocked) onClose(); }}
    onKeyDownCapture={event => {
      if (event.key !== "Escape" || event.isComposing || !generating || closeBlocked || event.target.closest("dialog") !== root.current) return;
      event.preventDefault(); event.stopPropagation(); onClose();
    }} onPointerDown={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
    {confirmation}
    <header className="image-editor-header">
      <div className="image-editor-heading"><Pencil size={19} aria-hidden="true" /><strong title={node.data.title || "Image Editor"}>{node.data.title || "Image Editor"}</strong></div>
      <div className="image-editor-header-actions">
        {node.data.imageEditorVersions?.length > 0 && <span className="image-editor-header-select">
          <History className="image-editor-select-icon" size={16} aria-hidden="true" />
          <select aria-label="Saved editor versions" title="Saved versions" value="" disabled={blocked} onChange={event => loadVersion(event.target.value)}><option value="">Versions</option>{node.data.imageEditorVersions.map((doc, index) => <option value={doc.id} key={doc.id}>Version {index + 1}</option>)}</select>
          <ChevronDown className="image-editor-select-chevron" size={14} aria-hidden="true" />
        </span>}
        <span className="image-editor-header-select">
          {busy || psd.busy ? <LoaderCircle className="image-editor-select-icon layers-export-spinner" size={16} aria-label="Saving or exporting" role="status" /> : <Download className="image-editor-select-icon" size={16} aria-hidden="true" />}
          <select aria-label="Export" title="Export composition" value="" disabled={blocked || !workspace?.canImport} onChange={event => void exportComposition(event.target.value)}>
            <option value="" disabled>Export</option>
            <option value="png">PNG Image</option>
            <option value="psd" disabled={Boolean(node.data.layersPsdJob)}>PSD file</option>
            <option value="imageNode" disabled={!onAddImage}>Image Node</option>
          </select>
          <ChevronDown className="image-editor-select-chevron" size={14} aria-hidden="true" />
        </span>
      </div>
      <button type="button" className="image-editor-close" title={generating ? "Close Image Editor and continue in the background" : "Close Image Editor"} aria-label="Close Image Editor" disabled={closeBlocked} onClick={onClose}><X size={20} /></button>
    </header>
    <ImageLayersWorkspace embedded creationTools showHistoryAndZoomButtons={false} document={source} historySession={historySession} onWorkspaceReady={actions => { setWorkspace(actions); onWorkspaceReady?.(actions); }} originalSeparation={node.data.imageEditorOriginal} persistentDraft workflowContext={workflowContext} nodeId={node.id} provider={provider} showApiCosts={showApiCosts}
      originalLayerImages={imageEditorLayerImages(node.data)}
      onEditActivityChange={setToolBusy} saving={busy || psd.busy} exporting={psd.busy} exportPending={Boolean(node.data.layersPsdJob)} psdResult={node.data.layersPsdExport} error={error || psd.error}
      onClose={() => { if (!blockedRef.current) onClose(); }}
      onDraftChange={(layers, changed, folders, currentSource, originals) => {
        const next = { ...currentSource, layers, folders };
        const data = current.current.node.data;
        if (JSON.stringify(data.imageEditorDocument) !== JSON.stringify(next) || JSON.stringify(data.imageEditorLayerImages) !== JSON.stringify(originals)) update({ imageEditorDocument: next, imageEditorLayerImages: originals });
      }}
      layerActions={({ document, selectedIds, disabled, applyDocument }) => {
        let plan, reason;
        try { plan = prepareEditorLayerMerge(document, selectedIds); } catch (failure) { reason = failure.message; }
        return <button type="button" aria-label="Merge Selected Layers" disabled={disabled || !plan} title={reason || "Merge Selected Layers: combine the selection and hide its originals. Other layers stay unchanged."} onClick={() => mergeSelected(plan, applyDocument)}><Merge size={17} /></button>;
      }}
      sidebarHeader={importError && <div className="layers-error" role="alert">{importError}<button type="button" title="Retry adding images" aria-label="Retry adding images" disabled={blocked} onClick={onRetryImport}><RefreshCw size={16} /></button></div>}
      actions={document => <div className="image-editor-delivery">
        <button type="button" className="layers-save" disabled={blocked || imageEditorSignature(document) === imageEditorSignature(node.data.imageEditorPublished)} onClick={() => updateOutput(document)}>{busy ? <LoaderCircle className="layers-export-spinner" size={17} /> : <Check size={17} />}Update Output</button>
        {node.data.layersPsdJob && !psd.busy && <div className="layers-job"><span>PSD export pending</span><button type="button" title="Check PSD export" onClick={psd.check}><RefreshCw size={16} /></button><button type="button" title="Release PSD export" onClick={async () => { if (await ask(releasePsd)) psd.release(); }}><X size={16} /></button></div>}
      </div>} />
  </dialog>;
  return createPortal(content, globalThis.document.body);
}
