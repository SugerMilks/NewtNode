import React from "react";
import { createRoot } from "react-dom/client";
import NodeEditor from "../../src/NodeEditor.jsx";
import { nodeDraftStorageKey } from "../../src/useNodeEditorDraft.js";
import "../../src/styles.css";

if (!localStorage.getItem(nodeDraftStorageKey)) {
  const viewport = { x: 0, y: 0, scale: Number(new URLSearchParams(location.search).get("scale")) || 0.8 };
  localStorage.setItem(nodeDraftStorageKey, JSON.stringify({
    projectId: "image-editor-drag-qa", projectName: "Drag QA", activeCanvasId: "canvas-qa", viewport,
    canvases: [{ id: "canvas-qa", name: "Editing", viewport }], nodes: [], edges: [], groups: []
  }));
}
createRoot(document.getElementById("root")).render(<NodeEditor modelPreferencesReady={false} />);
