import { remapGroupPorts } from "./canvasGroups.js";
import { coverageJobState, isReframeNode } from "./cameraCoverage.js";
import { isLayersNode } from "./imageLayers.js";
import { remapImageEditorBindings } from "./imageEditor.js";
import { remapDirectorInputs } from "./nodeAvailability.js";

export function cloneGraphState(state) {
  return {
    nodes: (state.nodes || []).map(cloneNode),
    edges: (state.edges || []).map(cloneEdge),
    groups: (state.groups || []).map(cloneGroup),
    viewport: { ...(state.viewport || { x: 0, y: 0, scale: 1 }) },
    selectedNodeIds: [...(state.selectedNodeIds || [])],
    selectedEdgeId: state.selectedEdgeId || null
  };
}

export function workflowStateFingerprint(state = {}) {
  return JSON.stringify({
    nodes: (state.nodes || []).map((node) => {
      const copy = cloneNode(node);
      // Newt progress is journaled separately; finishing a Save must not dirty the canvas.
      if (node.type === "myNewt") delete copy.data.myNewtSummary;
      return copy;
    }),
    edges: (state.edges || []).map(cloneEdge),
    groups: (state.groups || []).map(cloneGroup),
    projectName: String(state.projectName || "Untitled node project").trim() || "Untitled node project",
    ...(state.canvases ? { canvases: state.canvases.map(({ id, name }) => ({ id, name })) } : {}),
    projectPackagePath: state.projectPackagePath || ""
  });
}

export function cloneNode(node) {
  return {
    ...node,
    data: JSON.parse(JSON.stringify(node?.data || {}))
  };
}

export function createNodeId(type, suffix = "") {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return [type, Date.now(), suffix, randomPart].filter(Boolean).join("-");
}

export function resetCopiedNodeRuntime(data = {}) {
  const next = clearStaleRunningState({ data }).data;
  const copy = { ...next };
  delete copy.myNewtProtection;
  delete copy.myNewtRunRecords;
  if (data.editorExportJob) copy.editorExportJob = null;
  if (data.vectorJob) { copy.vectorJob = null; copy.status = copy.resultUrl ? "complete" : "ready"; copy.error = ""; }
  if (data.layersJob) { copy.layersJob = null; copy.status = copy.resultUrl ? "complete" : "ready"; copy.error = ""; }
  if (data.layersPsdJob) copy.layersPsdJob = null;
  if (data.coverageJob) copy.coverageJob = null;
  if (data.coverageEnhancing) copy.coverageEnhancing = null;
  if (copy.coverageShotJobs) copy.coverageShotJobs = [];
  if (data.outputSettings) {
    copy.outputSettings = { ...data.outputSettings, autoExport: false };
    copy.outputJob = null; copy.outputReceipts = []; copy.status = "ready"; copy.error = "";
  }
  return data.jobId ? { ...copy, jobId: "", myNewtSummary: null } : copy;
}

export function sameStringList(first = [], second = []) {
  if (first.length !== second.length) return false;
  return first.every((value, index) => value === second[index]);
}

export function sameEdgeList(first = [], second = []) {
  if (first.length !== second.length) return false;
  return first.every((edge, index) => {
    const nextEdge = second[index];
    return (
      edge.id === nextEdge?.id &&
      edge.from?.nodeId === nextEdge.from?.nodeId &&
      edge.from?.port === nextEdge.from?.port &&
      edge.to?.nodeId === nextEdge.to?.nodeId &&
      edge.to?.port === nextEdge.to?.port &&
      edge.color === nextEdge.color
    );
  });
}

export function dedupeEdges(edges) {
  const seen = new Set();
  return edges.filter((edge) => {
    const key = `${edge.from.nodeId}:${edge.from.port}->${edge.to.nodeId}:${edge.to.port}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function clearStaleRunningState(node) {
  const original = node.data || {};
  let data = clearInterruptedMediaJob(original);
  if (original.assistantRequestId || original.assistantBusy || original.assistantSetProgress) data = { ...data, assistantRequestId: "", assistantBusy: false, assistantSetProgress: null, assistantSetStop: false,
    error: "Assistant work was interrupted. Check History before running again; no request was replayed." };
  if (original.coverageEnhancing) data = { ...data, coverageEnhancing: null,
    error: "Refinement was interrupted. Check History and the provider before running it again; no request was replayed." };
  if (original.coverageJob || original.coverageEnhancing || original.coverageShotJobs?.length) data = { ...data, ...coverageJobState(original, true) };
  if (Array.isArray(original.exploreQueue)) {
    data = { ...data, exploreAction: "", exploreStopRequested: false,
      exploreQueue: original.exploreQueue.map(item => item.status === "running" ? { ...item, status: "uncertain", error: "Request interrupted. Check History and the provider before regenerating." } : item) };
  }
  for (const field of ["storyboardFrames", "storyboardCharacters"]) {
    if (!Array.isArray(original[field])) continue;
    const items = original[field].map(clearInterruptedMediaJob);
    if (items.some((item, index) => item !== original[field][index])) {
      data = { ...data, [field]: items };
    }
  }
  return data === original ? node : { ...node, data };
}

function clearInterruptedMediaJob(data) {
  if (!["running", "compiling", "uploading", "planning", "revising", "reviewing-sequence", "reviewing", "queued", "compiling-characters", "compiling-board"].includes(data?.status)) return data;
  return {
    ...data,
    status: data.status === "compiling" ? "ready" : data.resultUrl ? "complete" : "ready",
    ...(data.status === "compiling" || data.characterBatchProgress ? { characterBatchProgress: null } : {})
  };
}

export function remapImportedGraph(graph = {}, offset = {}, stamp = Date.now()) {
  const idMap = new Map();
  const safeOffset = {
    x: Number(offset.x) || 0,
    y: Number(offset.y) || 0
  };
  const nodes = graph.nodes || [];
  const edges = graph.edges || [];
  const groups = graph.groups || [];

  const remappedNodes = nodes.map((node, index) => {
    const nextId = createNodeId(node.type, `import-${stamp}-${index}`);
    idMap.set(node.id, nextId);
    return {
      ...cloneNode(node),
      data: node.type === "myNewt" ? { ...node.data, jobId: "", myNewtSummary: null } : (["text", "editor", "imageEditor", "output", "vector"].includes(node.type) || node.data?.assistantRequestId || isReframeNode(node) || isLayersNode(node) || node.data?.layersJob || node.data?.coveragePoses) ? resetCopiedNodeRuntime(cloneNode(node).data) : cloneNode(node).data,
      id: nextId,
      x: Math.round(node.x + safeOffset.x),
      y: Math.round(node.y + safeOffset.y)
    };
  });

  const remappedEdges = edges
    .filter((edge) => idMap.has(edge.from.nodeId) && idMap.has(edge.to.nodeId))
    .map((edge, index) => ({
      ...cloneEdge(edge),
      id: `edge-import-${stamp}-${index}`,
      from: {
        ...edge.from,
        nodeId: idMap.get(edge.from.nodeId)
      },
      to: {
        ...edge.to,
        nodeId: idMap.get(edge.to.nodeId)
      }
    }));

  const remappedGroups = groups.map((group, index) => ({
    ...cloneGroup(group),
    ...remapGroupPorts(group, idMap),
    id: `group-import-${stamp}-${index}`,
    x: Math.round(group.x + safeOffset.x),
    y: Math.round(group.y + safeOffset.y),
    nodeIds: (group.nodeIds || []).map((nodeId) => idMap.get(nodeId)).filter(Boolean)
  }));

  return {
    nodes: remappedNodes.map(node => node.type === "skillDirector" ? { ...node, data: remapDirectorInputs(node.data, idMap) }
      : node.type === "imageEditor" ? { ...node, data: remapImageEditorBindings(node.data, idMap) } : node.type === "text"
      ? { ...node, data: { ...node.data, assistantTargetId: idMap.get(node.data.assistantTargetId) || "",
        ...(node.data.assistantLinkedSelection ? { assistantLinkedSelection: { ...node.data.assistantLinkedSelection,
          targetId: idMap.get(node.data.assistantLinkedSelection.targetId) || "" } } : {}) } } : node),
    edges: remappedEdges,
    groups: remappedGroups
  };
}

export function cloneEdge(edge) {
  return {
    ...edge,
    from: { ...edge.from },
    to: { ...edge.to }
  };
}

export function cloneGroup(group) {
  return {
    ...group,
    ...(group.exposedPorts ? { exposedPorts: group.exposedPorts.map(ref => ({ ...ref })) } : {}),
    nodeIds: [...(group.nodeIds || [])]
  };
}
