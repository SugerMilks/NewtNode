import React from "react";
import { ImagePlus, LoaderCircle, Pencil, RefreshCw } from "lucide-react";
import { NodeRow, OutputPortRow } from "./NodePorts.jsx";
import { normalizeImageEditorData, imageEditorSignature } from "../imageEditor.js";
import { useImageEditorImports } from "./useImageEditorImports.js";
import { rasterLayerVisible } from "../rasterLayerFolders.js";
import { layerMaskStyle } from "../rasterLayerMask.js";
import RasterLayerImage from "./RasterLayerImage.jsx";
import { rasterBlendMode } from "../rasterLayerBlend.js";
import { rasterLayerTransform } from "../rasterLayerGeometry.js";
import { managedLayerUrl, validateLayerDocument } from "../imageLayers.js";
import { allowFileDrop, mediaAccept, outputItemFromDataTransfer } from "../mediaAssets.js";
import { nodeApi } from "../api/newtApi.js";
import { appendWorkflowContextFormFields } from "../workflowContext.js";
import { hasImageEditorThumbnailDrag } from "../useImageEditorThumbnailDrag.js";
import "../imageEditor.css";

import { RasterEditorHistory } from "../rasterEditorHistory.js";
import { EditorGeneration } from "./useEditorGeneration.js";
const Workspace = React.lazy(() => import("./ImageEditorWorkspace.jsx"));

export function ImageEditorNodeBody({ node, config, sources = [], onUpdate, onAddImage, thumbnailDrag, workflowContext, provider, showApiCosts, onConnectStart, onDisconnectInput, connectedPortKeys, api }) {
  const data = normalizeImageEditorData(node.data);
  let document = null, documentError = "";
  try { if (data.imageEditorDocument) document = validateLayerDocument(data.imageEditorDocument); }
  catch (error) { documentError = `${error.message} The saved document has been preserved.`; }
  const [session, setSession] = React.useState(null), [workspace, setWorkspace] = React.useState(null);
  const [generation, setGeneration] = React.useState(null);
  const scope = JSON.stringify([node.id, workflowContext?.projectId, workflowContext?.workflowPackageId, workflowContext?.workflowPackagePath]);
  const signature = imageEditorSignature(document);
  // A canvas undo or project change can replace the draft while the dialog is hidden.
  const open = session?.scope === scope && Boolean(document) && (!session.background || session.signature === signature);
  const background = open && session.background;
  React.useEffect(() => { if (session && !open) setSession(null); }, [session, open]);
  const historySession = React.useMemo(() => new RasterEditorHistory(), [scope]);
  const dropSession = React.useMemo(() => ({ active: true, uploading: false }), [scope]);
  const currentSession = React.useRef(dropSession); currentSession.current = dropSession;
  const fileInput = React.useRef(null);
  const [dropState, setDropState] = React.useState(null), [dragOver, setDragOver] = React.useState(false);
  const drop = dropState?.scope === scope ? dropState : null;
  React.useEffect(() => {
    dropSession.active = true;
    setWorkspace(null); setDragOver(false);
    return () => { dropSession.active = false; };
  }, [dropSession]);
  const imports = useImageEditorImports({ node: { ...node, data }, sources: drop?.source ? [...sources, drop.source] : sources, scope, onUpdate, historySession, workspace: open ? workspace : undefined, disabled: Boolean(documentError) });
  const pendingDrop = drop?.source && !data.imageEditorSources.some(source => source.key === drop.source.key && source.url === drop.source.url);
  const addingImage = Boolean(drop?.uploading || imports.loading || (pendingDrop && !imports.error));
  const exportingImage = Boolean(thumbnailDrag?.busyIds.has(node.id));
  async function addImage(files, item) {
    if (documentError || addingImage || dropSession.uploading) return;
    const isCurrent = () => dropSession.active && currentSession.current === dropSession;
    try {
      if (document?.layers.length >= 24) throw new Error("The editor supports up to 24 image layers. Remove a layer before adding another image.");
      let source;
      if (item) {
        if (item.type !== "image" || !managedLayerUrl(item.url)) throw new Error("Drop a saved image from NewtNode or a PNG, JPEG or WebP file.");
        source = { ...item, label: item.label || item.fileName || "Image" };
      } else {
        if (files.length !== 1) throw new Error("Add one image at a time.");
        const file = files[0];
        if (!mediaAccept("image").split(",").includes(file.type) && !(!file.type && /\.(png|jpe?g|webp)$/i.test(file.name))) throw new Error("Choose a PNG, JPEG or WebP image.");
        if (file.size > 200 * 1024 * 1024) throw new Error("Choose an image smaller than 200 MB.");
        dropSession.uploading = true;
        setDropState({ scope, uploading: true });
        const form = new FormData();
        appendWorkflowContextFormFields(form, workflowContext);
        form.append("nodeType", "image"); form.append("asset", file);
        const { response, data: uploaded } = await nodeApi.uploadAsset(form, "Image Editor image upload");
        if (!isCurrent()) return;
        if (!response.ok || !managedLayerUrl(uploaded.asset?.localUrl)) throw new Error(uploaded.error || "The image could not be uploaded. Please try again.");
        source = { url: uploaded.asset.localUrl, label: uploaded.asset.fileName || file.name };
      }
      if (isCurrent()) setDropState({ scope, source: { ...source, key: `drop:${crypto.randomUUID()}` } });
    } catch (error) {
      if (isCurrent()) setDropState({ scope, error: error.message });
    } finally { dropSession.uploading = false; }
  }
  function handleDrop(event) {
    allowFileDrop(event); setDragOver(false);
    if (hasImageEditorThumbnailDrag(event.dataTransfer)) return;
    if (documentError || addingImage || dropSession.uploading) return;
    const files = Array.from(event.dataTransfer.files || []);
    const item = files.length ? null : outputItemFromDataTransfer(event.dataTransfer);
    if (!files.length && !item) { setDropState({ scope, error: "Drop a saved image from NewtNode or a PNG, JPEG or WebP file." }); return; }
    void addImage(files, item);
  }
  const ports = { node, onConnectStart, onDisconnectInput, connectedPortKeys };
  let unpublished = Boolean(document);
  try { unpublished = Boolean(document) && signature !== imageEditorSignature(data.imageEditorPublished); } catch { /* Show the saved error when opening an invalid document. */ }
  const openEditor = () => {
    if (!document || documentError) return;
    if (!open) setWorkspace(null);
    setSession({ scope, background: false });
  };
  const closeEditor = () => setSession(generation?.running ? { scope, background: true, signature } : null);
  return <div className="node-body image-editor-body" onPointerDown={event => {
    if (event.button !== 0 || event.target.closest("button, input, textarea, select, a, label, summary, details, [contenteditable], dialog")) event.stopPropagation();
  }}>
    <NodeRow {...ports} label="Images" inputPort={config.input[0]}>{sources.length > 0 && <span>{sources.length} connected</span>}</NodeRow>
    <input ref={fileInput} type="file" accept={mediaAccept("image")} hidden aria-label="Add Image Editor image" onChange={event => { const files = Array.from(event.target.files || []); event.target.value = ""; if (files.length) void addImage(files, null); }} />
    <button type="button" className={`image-editor-preview${dragOver ? " drag-over" : ""}`} aria-label={document ? "Open Image Editor" : "Add image"} title={document ? "Open Image Editor; drag onto the canvas to create an Image node" : "Add image"} aria-busy={addingImage || exportingImage} aria-disabled={Boolean(documentError || (!document && addingImage))}
      draggable={Boolean(document && !documentError && !addingImage && !exportingImage && thumbnailDrag)}
      onDragStart={event => thumbnailDrag?.start(event, node.id)} onDragEnd={event => { event.stopPropagation(); thumbnailDrag?.end(); }}
      onClick={() => { if (document) openEditor(); else if (!addingImage && !documentError) fileInput.current?.click(); }}
      onDragOver={event => { allowFileDrop(event); const accepted = !hasImageEditorThumbnailDrag(event.dataTransfer) && !addingImage && !documentError; event.dataTransfer.dropEffect = accepted ? "copy" : "none"; setDragOver(accepted); }}
      onDragLeave={event => { event.stopPropagation(); if (!event.currentTarget.contains(event.relatedTarget)) setDragOver(false); }} onDrop={handleDrop}
      style={{ aspectRatio: document ? `${document.width} / ${document.height}` : "16 / 9", width: document ? `min(100%, ${320 * document.width / document.height}px)` : "100%" }}>
      {document ? <span className="image-editor-preview-layers">{document.layers.filter(layer => rasterLayerVisible(layer, document.folders)).map(layer => <RasterLayerImage key={layer.id} layer={layer} src={layer.url} alt="" draggable={false} style={{ ...layerMaskStyle(layer), left: `${layer.x / document.width * 100}%`, top: `${layer.y / document.height * 100}%`, width: `${layer.width / document.width * 100}%`, height: `${layer.height / document.height * 100}%`, opacity: layer.opacity, transform: rasterLayerTransform(layer), mixBlendMode: rasterBlendMode(layer) }} />)}</span> : addingImage ? <LoaderCircle className="layers-export-spinner" size={30} /> : <ImagePlus size={30} />}
      {exportingImage && <span className="image-editor-drag-progress" role="status" aria-label="Preparing Image node"><LoaderCircle className="layers-export-spinner" size={20} /></span>}
    </button>
    <div className="image-editor-node-actions"><button type="button" className="run-node-button" disabled={!document} onClick={openEditor}>{addingImage || (background && generation?.running) ? <LoaderCircle className="layers-export-spinner" size={17} /> : <Pencil size={17} />}Open Editor</button>
      {background ? <small role="status">{generation?.status || "Check editor"}</small> : document && <small>{unpublished ? "Unpublished changes" : "Output current"}</small>}
    </div>
    <OutputPortRow {...ports} port={config.output[0]} label="Image output" />
    {(drop?.error || imports.error || documentError) && <div role="alert" className="layers-error">{documentError || drop?.error || imports.error}{!documentError && !drop?.error && <button type="button" aria-label="Retry adding images" title="Retry adding images" onClick={imports.retry}><RefreshCw size={16} /></button>}</div>}
    {open && <React.Suspense fallback={<div role="status">Opening editor...</div>}>
      <EditorGeneration.Provider value={{ background, report: setGeneration }}>
        <Workspace key={scope} historySession={historySession} node={node} workflowContext={workflowContext} provider={provider} showApiCosts={showApiCosts}
          background={background} generating={generation?.running} onUpdate={onUpdate} onAddImage={onAddImage} onClose={closeEditor}
          onWorkspaceReady={setWorkspace} importError={imports.error} onRetryImport={imports.retry} api={api} />
      </EditorGeneration.Provider>
    </React.Suspense>}
  </div>;
}
