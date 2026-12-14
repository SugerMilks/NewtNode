import { cloneEdge, cloneNode, createNodeId, resetCopiedNodeRuntime } from "./workflowState.js";
import { copiedNodeTitle, nodeTypeLabel } from "./nodeRegistry.js";
import { isLocalDraggableMediaUrl } from "./mediaAssets.js";
import { existingResultItemsForNode } from "./mediaResults.js";

const mediaTypes = { imageModel: "image", videoModel: "video", audioModel: "audio", explore: "image", vector: "image",
  image: "image", video: "video", audio: "audio" };

export function nodeMediaResult(node, url = "") {
  if (!node) return null;
  const type = mediaTypes[node.type] || node.data.resultType;
  const items = existingResultItemsForNode(node, type);
  const selected = url || node.data.resultUrl;
  const item = items.find(item => item.url === selected) || (url ? null : items[node.data.selectedResultIndex || 0]);
  if (item?.url) return item;
  return url && url === node.data.pinnedOutput?.url ? node.data.pinnedOutput : null;
}

export function canPinResult(node, item) {
  return Boolean(node && item?.type && mediaTypes[node.type] === item.type && isLocalDraggableMediaUrl(item.url));
}

// Only the wire sees this projection. The source keeps its live batch, selection and controls.
export function publishedSource(node) {
  const item = node.data?.pinnedOutput;
  if (!item || !canPinResult(node, item)) return node;
  return { ...node, data: { ...node.data, resultItems: [item], selectedResultIndex: 0,
    resultUrl: item.url, resultText: item.text || "", thumbnailUrl: item.thumbnailUrl || "" } };
}

export function alternativeGraph(node, edges, position) {
  if (!node || node.type === "myNewt") throw new Error("Choose a node other than Newt.");
  const next = cloneNode(node);
  next.id = createNodeId(node.type);
  Object.assign(next, position);
  next.data = resetCopiedNodeRuntime(next.data);
  next.data.title = copiedNodeTitle(node);
  delete next.data.pinnedOutput;
  if (node.type === "text") next.data.assistantTargetId = "";
  const incoming = edges.filter(edge => edge.to.nodeId === node.id && edge.from.nodeId !== node.id)
    .map(edge => ({ ...cloneEdge(edge), id: createNodeId("edge"), to: { ...edge.to, nodeId: next.id } }));
  return { nodes: [next], edges: incoming };
}

// Trace only the ancestors of the wire's source and descendants of its destination.
// A sibling sharing an input isn't on this path. A cycle must not trap the cursor.
export function connectionPath(edges, id) {
  const focus = edges.find(edge => edge.id === id);
  const result = new Set();
  if (!focus) return result;
  result.add(id);
  function walk(start, direction, next) {
    const branches = new Map();
    for (const edge of edges) {
      const key = edge[direction].nodeId;
      if (!branches.has(key)) branches.set(key, []);
      branches.get(key).push(edge);
    }
    const seen = new Set([start]);
    for (const key of seen) {
      for (const edge of branches.get(key) || []) {
        result.add(edge.id);
        seen.add(edge[next].nodeId);
      }
    }
  }
  walk(focus.from.nodeId, "to", "from");
  walk(focus.to.nodeId, "from", "to");
  return result;
}

const helpFields = ["model", "aspectRatio", "resolution", "duration", "quality", "batchCount", "generateAudio",
  "seedanceTask", "seedanceDraft", "thinkingLevel", "planningEffort", "utilityMode", "utilityImageModel",
  "utilityVideoModel", "audioMode", "vectorModel", "vectorMode", "creativeTask", "creativeRange", "directionCount",
  "exploreMode", "referenceInfluence", "reviewPrompts", "styleFamily", "stylePreset", "gradePreset", "shotPreset",
  "lensPreset", "typePreset", "locked", "activated", "storyboardApproach", "storyboardPacing", "frameCount",
  "useStoryboardStyle", "skillApproach", "skillVideoModel", "skillDurationSeconds", "status"];

// Never send the raw node, project graph, filesystem paths, job records or prior conversations.
export function nodeQuestionContext(node, nodes, edges, portLabel, item) {
  const describe = n => nodeTypeLabel(n.type) || n.type;
  const other = new Map(nodes.filter(n => n.canvasId === node.canvasId).map(n => [n.id, n]));
  const settings = n => Object.fromEntries(helpFields.filter(key => ["string", "boolean", "number"].includes(typeof n.data[key])
    && String(n.data[key]).length <= 120).map(key => [key, n.data[key]]));
  const links = [];
  for (const { from, to } of edges) {
    if (links.length === 30) break;
    const input = to.nodeId === node.id;
    if (!input && from.nodeId !== node.id) continue;
    const adjacent = other.get(input ? from.nodeId : to.nodeId);
    if (!adjacent) continue;
    const endpoint = input ? to : from;
    links.push({ [input ? "input" : "output"]: portLabel(node, endpoint.port), node: describe(adjacent),
      port: portLabel(adjacent, input ? from.port : to.port),
      ...(input && ["camera", "style", "character", "transfer"].includes(adjacent.type) ? { settings: settings(adjacent) } : {}),
      ...(adjacent.data.pinnedOutput ? { pinned: true } : {}) });
  }
  const data = node.data;
  return { node: describe(node), title: String(data.title || "").slice(0, 120), settings: settings(node), links,
    pinned: Boolean(data.pinnedOutput), selectedIsPinned: Boolean(item?.url && data.pinnedOutput?.url === item.url),
    results: data.resultItems?.length || (data.resultUrl ? 1 : 0),
    ...(node.type === "imageEditor" ? { layers: data.imageEditorDocument?.items?.length || 0, published: Boolean(data.imageEditorPublished) } : {}),
    ...(node.type === "storyboard" ? { panels: data.storyboardFrames?.length || 0 } : {}) };
}
