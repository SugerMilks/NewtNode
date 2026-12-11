import React from "react";
import { imageLayersApi } from "./api/newtApi.js";
import { validateLayerDocument } from "./imageLayers.js";
import { clearOutputItemDragData } from "./mediaAssets.js";
import { workflowContextPayload } from "./workflowContext.js";

const dragMime = "application/x-newtnode-image-editor";
export const hasImageEditorThumbnailDrag = dataTransfer => Array.from(dataTransfer?.types || []).includes(dragMime);
export const isImageEditorCanvasDropTarget = target => Boolean(target?.closest?.(".node-canvas")) && !target.closest(".node-card, button, input, textarea, select, [role='menu']");

export function useImageEditorThumbnailDrag({ nodesRef, activeCanvasId, workflowContext, onAddImage, onStatus, api = imageLayersApi }) {
  const scope = JSON.stringify([workflowContext?.projectId, workflowContext?.workflowPackageId, workflowContext?.workflowPackagePath]);
  const current = React.useRef(null); current.current = { scope, activeCanvasId, onAddImage, onStatus };
  const drag = React.useRef(null), pending = React.useRef(new Map());
  const [busyIds, setBusyIds] = React.useState(() => new Set());
  React.useEffect(() => {
    setBusyIds(new Set());
    return () => { drag.current = null; pending.current.clear(); };
  }, [scope]);
  const sourceExists = request => nodesRef.current.some(node => node.id === request.nodeId && node.type === "imageEditor" && node.canvasId === request.canvasId);
  function start(event, nodeId) {
    event.stopPropagation();
    drag.current = null;
    const node = nodesRef.current.find(node => node.id === nodeId && node.type === "imageEditor");
    if (!node?.data.imageEditorDocument || pending.current.has(nodeId) || node.canvasId !== current.current.activeCanvasId) { event.preventDefault(); return; }
    try {
      const document = structuredClone(validateLayerDocument(node.data.imageEditorDocument));
      const id = crypto.randomUUID();
      drag.current = { id, nodeId, document, canvasId: node.canvasId, scope, context: { ...workflowContextPayload(workflowContext), nodeId, nodeTitle: node.data.title || "Image Editor" } };
      clearOutputItemDragData();
      event.dataTransfer.clearData(); event.dataTransfer.effectAllowed = "copy"; event.dataTransfer.setData(dragMime, id);
    } catch (error) { drag.current = null; event.preventDefault(); current.current.onStatus(error.message); }
  }
  function end() { drag.current = null; }
  async function drop(event, position) {
    event.preventDefault(); event.stopPropagation();
    const request = drag.current;
    drag.current = null;
    if (!request || event.dataTransfer.getData(dragMime) !== request.id || !position || !isImageEditorCanvasDropTarget(event.target)
      || request.scope !== current.current.scope || request.canvasId !== current.current.activeCanvasId || !sourceExists(request) || pending.current.has(request.nodeId)) return;
    pending.current.set(request.nodeId, request); setBusyIds(new Set(pending.current.keys()));
    current.current.onStatus("Preparing Image from Image Editor...");
    const valid = () => pending.current.get(request.nodeId) === request && current.current.scope === request.scope && sourceExists(request);
    try {
      const { document } = await api.save({ ...request.context, document: request.document });
      if (valid()) current.current.onAddImage(request.nodeId, document, { position });
    } catch (error) {
      if (valid()) current.current.onStatus(error.message || "Could not create the Image node. Your layers are unchanged.");
    } finally {
      if (pending.current.get(request.nodeId) === request) { pending.current.delete(request.nodeId); setBusyIds(new Set(pending.current.keys())); }
    }
  }
  return { start, end, drop, busyIds };
}
