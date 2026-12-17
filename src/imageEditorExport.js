import { imageEditorOutput } from "./imageEditor.js";
import { validateLayerDocument } from "./imageLayers.js";
import { fileNameFromLocalUrl } from "./mediaAssets.js";
import { estimatedNodeRect, nearbyNodePosition, nonOverlappingPosition } from "./nodeGeometry.js";
import { createNodeId } from "./workflowState.js";

export function imageEditorImageNode(nodes, editorId, document, options = {}) {
  const editor = nodes.find(node => node.id === editorId && node.type === "imageEditor");
  if (!editor) throw new Error("The Image Editor is no longer on this canvas.");
  validateLayerDocument(document);
  const item = imageEditorOutput(structuredClone(document));
  if (!item) throw new Error("The exported composition is missing its image.");
  const rect = options.editorRect || estimatedNodeRect(editor);
  const occupied = options.occupied || nodes.filter(node => node.canvasId === editor.canvasId).map(node => estimatedNodeRect(node));
  const size = { width: 380, height: 400 };
  const position = options.position
    ? nonOverlappingPosition(size, options.position, occupied)
    : nearbyNodePosition(size, { x: rect.right + 80, y: editor.y }, occupied);
  return { id: createNodeId("image"), type: "image", canvasId: editor.canvasId, ...position, data: {
    ...options.imageData, title: "Image", fileName: item.fileName || fileNameFromLocalUrl(item.url), storedFileName: "",
    mimeType: "image/png", mediaType: "image", resultType: "image", resultUrl: item.url,
    thumbnailUrl: item.thumbnailUrl || "", resultItems: [item], selectedResultIndex: 0, status: "complete", error: ""
  } };
}
