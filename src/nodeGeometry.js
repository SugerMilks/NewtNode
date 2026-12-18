import { isReframeNode } from "./cameraCoverage.js";
import { isLayersNode } from "./imageLayers.js";

export const contextMenuSize = { width: 190, height: 420, inset: 8 };
export const outputDrawerWidthLimits = { default: 116, min: 116, max: 480 };

export function outputDrawerMaxWidth(workspaceWidth) {
  return Math.floor(clamp(positiveDimension(workspaceWidth, 1200) * 0.4, outputDrawerWidthLimits.min, outputDrawerWidthLimits.max));
}

export function normalizeOutputDrawerWidth(value, maxWidth = outputDrawerWidthLimits.max) {
  const limit = clamp(positiveDimension(maxWidth, outputDrawerWidthLimits.max), outputDrawerWidthLimits.min, outputDrawerWidthLimits.max);
  return Math.round(clamp(positiveDimension(value, outputDrawerWidthLimits.default), outputDrawerWidthLimits.min, limit));
}

export function normalizeEditorNodeWidth(value) {
  return Math.round(clamp(positiveDimension(value, 1100), 720, 3200));
}
export const plainTextNodeSizeLimits = {
  defaultWidth: 310,
  defaultHeight: 206,
  minWidth: 240,
  minHeight: 176,
  maxWidth: 1200,
  maxHeight: 1200
};

export function normalizePlainTextNodeSize(data = {}, fallback = {}) {
  const width = Number(data.textNodeWidth);
  const height = Number(data.textNodeHeight);
  return {
    width: clamp(
      Number.isFinite(width) ? width : positiveDimension(fallback.width, plainTextNodeSizeLimits.defaultWidth),
      plainTextNodeSizeLimits.minWidth,
      plainTextNodeSizeLimits.maxWidth
    ),
    height: clamp(
      Number.isFinite(height) ? height : positiveDimension(fallback.height, plainTextNodeSizeLimits.defaultHeight),
      plainTextNodeSizeLimits.minHeight,
      plainTextNodeSizeLimits.maxHeight
    )
  };
}

export function resizePlainTextNode(startSize = {}, delta = {}) {
  const normalizedStart = normalizePlainTextNodeSize({}, startSize);
  return {
    width: Math.round(clamp(normalizedStart.width + (Number(delta.x) || 0), plainTextNodeSizeLimits.minWidth, plainTextNodeSizeLimits.maxWidth)),
    height: Math.round(clamp(normalizedStart.height + (Number(delta.y) || 0), plainTextNodeSizeLimits.minHeight, plainTextNodeSizeLimits.maxHeight))
  };
}

export function estimatedNodeWidth(type) {
  if (type === "imageEditor") return 430;
  if (type === "text") return 680;
  if (type === "imageLayers") return 580;
  if (type === "cameraCoverage") return 780;
  if (type === "output") return 420;
  if (type === "vector") return 900;
  if (type === "editor") return 1100;
  if (type === "explore") return 650;
  if (type === "myNewt") return 410;
  if (type === "frameIt") return 980;
  if (type === "autoAspect") return 390;
  if (type === "coverage") return 390;
  if (type === "skillDirector") return 760;
  if (type === "storyboard") return 920;
  if (type === "imageModel" || type === "videoModel" || type === "audioModel" || type === "utility" || type === "model3d") return 370;
  if (type === "character") return 760;
  if (type === "camera" || type === "style") return 360;
  if (type === "transfer" || type === "preview") return 335;
  return 310;
}

export function estimatedNodeHeight(type) {
  if (type === "imageEditor") return 430;
  if (type === "text") return 300;
  if (type === "imageLayers") return 880;
  if (type === "cameraCoverage") return 1040;
  if (type === "output") return 590;
  if (type === "vector") return 1020;
  if (type === "editor") return 470;
  if (type === "explore") return 680;
  if (type === "myNewt") return 650;
  if (type === "frameIt") return 700;
  if (type === "character") return 520;
  if (type === "composer") return 410;
  if (type === "skillDirector") return 940;
  if (type === "audioModel") return 750;
  if (type === "imageModel" || type === "videoModel" || type === "utility" || type === "model3d" || type === "autoAspect" || type === "coverage") return 430;
  if (type === "transfer" || type === "preview") return 360;
  if (type === "camera") return 380;
  if (type === "style") return 520;
  return 270;
}

export const batchFooterHeight = 38 + 12; // Run All and the grid gap above it.

export function estimatedNodeRect(node, padding = 0) {
  const geometryType = isReframeNode(node) ? "cameraCoverage" : isLayersNode(node) ? "imageLayers" : node?.type;
  const plainTextSize = node?.type === "plainText" ? normalizePlainTextNodeSize(node.data) : null;
  const slots = node?.type === "batch" ? node.data?.batchSlots : null;
  const batchHeight = slots ? 68 + new Set(slots.map(slot => slot.kind)).size * 46 + slots.length * 36 + batchFooterHeight : 0;
  const storyboardScale = node?.type === "storyboard" ? Math.max(1, Number(node.data?.storyboardScale) || 1) : 1;
  return {
    left: Number(node?.x || 0) - padding,
    top: Number(node?.y || 0) - padding,
    right: Number(node?.x || 0) + (node?.type === "editor" ? normalizeEditorNodeWidth(node.data?.editorNodeWidth) : plainTextSize?.width || estimatedNodeWidth(geometryType) * storyboardScale) + padding,
    bottom: Number(node?.y || 0) + (batchHeight || plainTextSize?.height || estimatedNodeHeight(geometryType)) + padding
  };
}

export function graphBoundsForNodes(nodes = []) {
  const rects = nodes.map((node) => estimatedNodeRect(node));
  if (!rects.length) return { left: 0, top: 0, right: 0, bottom: 0 };
  return {
    left: Math.min(...rects.map((rect) => rect.left)),
    top: Math.min(...rects.map((rect) => rect.top)),
    right: Math.max(...rects.map((rect) => rect.right)),
    bottom: Math.max(...rects.map((rect) => rect.bottom))
  };
}

export function rectsOverlap(first, second) {
  return first.left < second.right && first.right > second.left && first.top < second.bottom && first.bottom > second.top;
}

// Automatically created results should stay close to their source. Expand each
// obstacle into the rectangle of forbidden top-left positions for the new card.
export function nearbyNodePosition(size, preferred, occupied = [], gap = 80) {
  const width = positiveDimension(size.width, 370);
  const height = positiveDimension(size.height, 520);
  const { x, y } = preferred;
  const blocked = occupied.map(rect => ({
    left: rect.left - width - gap, right: rect.right + gap,
    top: rect.top - height - gap, bottom: rect.bottom + gap
  }));
  const covers = (r, col, row) => col > r.left && col < r.right && row > r.top && row < r.bottom;
  if (!blocked.some(r => covers(r, x, y))) return { x, y };

  // The closest free point is on the preferred row or a boundary. Sweep in
  // both directions on each row so chains of overlapping obstacles are skipped.
  const rightward = [...blocked].sort((a, b) => a.left - b.left);
  const leftward = [...blocked].sort((a, b) => b.right - a.right);
  const rows = new Set([y, ...blocked.flatMap(r => [r.bottom, r.top])]);
  let best = { x, y }, distance = Infinity;
  for (const row of rows) {
    // Favor aligned neighbors when the difference is at most one gutter.
    const rowPenalty = row === y ? 0 : gap;
    if (Math.abs(row - y) + rowPenalty >= distance) continue;
    let right = x, left = x;
    for (const r of rightward) if (covers(r, right, row)) right = r.right;
    for (const r of leftward) if (covers(r, left, row)) left = r.left;
    const col = right - x <= x - left ? right : left;
    const score = Math.hypot(col - x, row - y) + rowPenalty;
    if (score < distance) {
      best = { x: col, y: row };
      distance = score;
    }
  }
  return best;
}

// Grid workflows deliberately preserve the row and advance only to the right.
export function nonOverlappingPosition(size, preferred, occupied = [], gap = 80) {
  const width = positiveDimension(size.width, 370);
  const height = positiveDimension(size.height, 520);
  let x = Number.isFinite(preferred?.x) ? preferred.x : 0;
  const y = Number.isFinite(preferred?.y) ? preferred.y : 0;
  const spacing = Math.max(0, Number(gap) || 0);
  for (let step = 0; step <= occupied.length; step++) {
    const candidate = { left: x - spacing, top: y - spacing, right: x + width + spacing, bottom: y + height + spacing };
    const collisions = occupied.filter((rect) => rectsOverlap(candidate, rect));
    if (!collisions.length) return { x, y };
    x = Math.max(...collisions.map((rect) => rect.right)) + spacing;
  }
  return { x, y };
}

export function normalizeRect(start, current) {
  return {
    left: Math.min(start.x, current.x),
    top: Math.min(start.y, current.y),
    right: Math.max(start.x, current.x),
    bottom: Math.max(start.y, current.y)
  };
}

export function rectsIntersect(first, second) {
  return first.left <= second.right && first.right >= second.left && first.top <= second.bottom && first.bottom >= second.top;
}

export function pointInRect(rect, point) {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
}

export function localPortPointFromRects(portRect, nodeRect, renderedScale = 1, clipRect = null) {
  const scale = Number.isFinite(renderedScale) && renderedScale > 0 ? renderedScale : 1;
  let x = portRect.left + portRect.width / 2;
  let y = portRect.top + portRect.height / 2;
  // Clipped ports retain an anchor at the visible scroll edge, never at the
  // hidden element's off-node coordinates. Work in screen pixels before scaling.
  if (clipRect) {
    const insetX = Math.min(portRect.width / 2, Math.max(0, clipRect.right - clipRect.left) / 2);
    const insetY = Math.min(portRect.height / 2, Math.max(0, clipRect.bottom - clipRect.top) / 2);
    x = clamp(x, clipRect.left + insetX, clipRect.right - insetX);
    y = clamp(y, clipRect.top + insetY, clipRect.bottom - insetY);
  }
  return {
    x: (x - nodeRect.left) / scale,
    y: (y - nodeRect.top) / scale
  };
}

export function scenePortPoint(node, localPoint) {
  return {
    x: Number(node?.x || 0) + Number(localPoint?.x || 0),
    y: Number(node?.y || 0) + Number(localPoint?.y || 0)
  };
}

export function groupToRect(group) {
  return {
    left: group.x,
    top: group.y,
    right: group.x + group.width,
    bottom: group.y + group.height
  };
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function clampContextMenuPosition(x, y, rect, menuSize = contextMenuSize) {
  const width = positiveDimension(menuSize.width, contextMenuSize.width);
  const height = positiveDimension(menuSize.height, contextMenuSize.height);
  const maxX = Math.max(contextMenuSize.inset, rect.width - width - contextMenuSize.inset);
  const maxY = Math.max(contextMenuSize.inset, rect.height - height - contextMenuSize.inset);

  return {
    x: clamp(x, contextMenuSize.inset, maxX),
    y: clamp(y, contextMenuSize.inset, maxY)
  };
}

export function positiveDimension(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

export function positiveModulo(value, divisor) {
  if (!divisor) return 0;
  return ((value % divisor) + divisor) % divisor;
}
