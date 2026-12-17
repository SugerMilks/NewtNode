import { normalizeNodePreferences } from "./nodePreferences.js";

export const nodeTypeDefinitions = [
  { type: "myNewt", label: "Newt" },
  { type: "batch", label: "Batch" },
  { type: "plainText", label: "Text" },
  { type: "text", label: "Chat Model" },
  { type: "imageModel", label: "Image Model" },
  { type: "vector", label: "Vector Model" },
  { type: "videoModel", label: "Video Model" },
  { type: "audioModel", label: "Audio Model" },
  { type: "preview", label: "Preview" },
  { type: "explore", label: "Explore" },
  { type: "style", label: "Style" },
  { type: "transfer", label: "Mood Board" },
  { type: "character", label: "Character" },
  { type: "camera", label: "Camera" },
  { type: "skillDirector", label: "Director" },
  { type: "imageEditor", label: "Image Editor" },
  { type: "editor", label: "Video Editor" },
  { type: "storyboard", label: "Storyboard" },
  { type: "image", label: "Image" },
  { type: "video", label: "Video" },
  { type: "audio", label: "Audio" },
  { type: "output", label: "Output" },
  { type: "utility", label: "Utility" }
];

const nodeTypeMap = new Map(nodeTypeDefinitions.map((definition) => [definition.type, definition]));

export function nodeMenuEntries(catalog, preferences) {
  const { myNewt } = normalizeNodePreferences(preferences);
  return catalog.filter((entry) => entry.type !== "batch" && (entry.type !== "myNewt" || myNewt));
}

export function nodeTypeDefinition(type) {
  return nodeTypeMap.get(type) || null;
}

export function nodeTypeLabel(type, fallback = "Node") {
  return nodeTypeDefinition(type)?.label || fallback;
}

export function copiedNodeTitle(node) {
  const label = nodeTypeLabel(node.type, node.type || "Node");
  const title = typeof node.data?.title === "string" ? node.data.title : "";
  if (!title.trim()) return label;
  // Only remove old automatic suffixes from a default title, never an authored name.
  return title.startsWith(label) && /^(?: \d+| Copy)*$/.test(title.slice(label.length)) ? label : title;
}

export function nodeTypeForOutputItem(item) {
  if (item?.type === "image") return "image";
  if (item?.type === "video") return "video";
  if (item?.type === "audio") return "audio";
  if (item?.type === "model3d") return "model3d";
  return "";
}
