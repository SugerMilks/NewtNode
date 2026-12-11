import { validateLayerDocument, rasterLayerPositionLimit } from "./imageLayers.js";
import { resizeRasterLayer } from "./imageEditLayers.js";
import { normalizeLayerRotation, rotateLayerPoint, rotatedLayerBounds } from "./rasterLayerGeometry.js";
import { rasterLayerLocked, rasterLayerVisible, rasterFolderAncestors, rasterFolderMembers } from "./rasterLayerFolders.js";
import { sameRasterAdjustments } from "./rasterLayerAdjustments.js";
import { rasterBlendMode } from "./rasterLayerBlend.js";
import { sameRasterText } from "./rasterText.js";

export const sameRasterLayers = (left, right) => left.length === right.length && left.every((layer, index) =>
  ["id", "url", "name", "x", "y", "width", "height", "opacity", "visible", "locked", "folderId", "maskUrl"].every(key => layer[key] === right[index][key]) &&
  (layer.maskEnabled !== false) === (right[index].maskEnabled !== false) &&
  rasterBlendMode(layer) === rasterBlendMode(right[index]) &&
  sameRasterAdjustments(layer.adjustments, right[index].adjustments) &&
  sameRasterText(layer.text, right[index].text) &&
  Boolean(layer.flipX) === Boolean(right[index].flipX) && Boolean(layer.flipY) === Boolean(right[index].flipY) &&
  normalizeLayerRotation(layer.rotation || 0) === normalizeLayerRotation(right[index].rotation || 0));

export function selectRasterLayers(layers, selected, id, { toggle = false, keep = false } = {}) {
  const valid = selected.filter(value => layers.some(layer => layer.id === value));
  if (!layers.some(layer => layer.id === id)) return valid;
  if (toggle) return valid.includes(id) ? valid.filter(value => value !== id) : [...valid, id];
  return keep && valid.includes(id) ? valid : [id];
}

export const editableRasterLayers = (layers, ids, folders = []) => layers.filter(layer => ids.includes(layer.id) && !rasterLayerLocked(layer, folders));

export function rasterSelectionBounds(layers, ids, folders = []) {
  const selected = editableRasterLayers(layers, ids, folders).map(rotatedLayerBounds);
  if (!selected.length) return null;
  const x = Math.min(...selected.map(layer => layer.x)), y = Math.min(...selected.map(layer => layer.y));
  return { x, y, width: Math.max(...selected.map(layer => layer.x + layer.width)) - x,
    height: Math.max(...selected.map(layer => layer.y + layer.height)) - y };
}

export function translateRasterLayers(document, ids, dx, dy) {
  const selected = editableRasterLayers(document.layers, ids, document.folders);
  if (!selected.length) return document.layers;
  // Clamp a shared delta so a boundary never pulls the selected layers apart.
  dx = Math.round(Math.max(...selected.map(layer => -rasterLayerPositionLimit - layer.x), Math.min(dx, ...selected.map(layer => rasterLayerPositionLimit - layer.x))));
  dy = Math.round(Math.max(...selected.map(layer => -rasterLayerPositionLimit - layer.y), Math.min(dy, ...selected.map(layer => rasterLayerPositionLimit - layer.y))));
  return document.layers.map(layer => selected.includes(layer) ? { ...layer, x: layer.x + dx, y: layer.y + dy } : layer);
}

export function constrainRasterDrag(dx, dy, shift, axis = "") {
  if (!shift) return { dx, dy, axis: "" };
  if (!axis && (dx || dy)) axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
  return { dx: axis === "x" ? dx : 0, dy: axis === "y" ? dy : 0, axis };
}

export function snapRasterDrag(bounds, canvas, dx, dy, scale, axis = "") {
  const guides = { x: null, y: null };
  if (!bounds || !Number.isFinite(scale) || scale <= 0) return { dx, dy, guides };
  // Work from the gesture's original bounds so snapping releases without accumulated drift.
  const tolerance = 6 / scale;
  const nearest = (start, size, limit, delta) => {
    let match = null;
    for (const edge of [0, limit]) for (const offset of [0, size]) {
      const correction = edge - (start + delta + offset);
      if (Math.abs(correction) <= tolerance && (!match || Math.abs(correction) < Math.abs(match.correction))) match = { edge, correction };
    }
    return match;
  };
  const x = bounds.x + dx, y = bounds.y + dy;
  const horizontal = axis !== "y" && y + bounds.height >= -tolerance && y <= canvas.height + tolerance
    ? nearest(bounds.x, bounds.width, canvas.width, dx) : null;
  const vertical = axis !== "x" && x + bounds.width >= -tolerance && x <= canvas.width + tolerance
    ? nearest(bounds.y, bounds.height, canvas.height, dy) : null;
  if (horizontal) { dx += horizontal.correction; guides.x = horizontal.edge; }
  if (vertical) { dy += vertical.correction; guides.y = vertical.edge; }
  return { dx, dy, guides };
}

export function resizeRasterSelection(document, ids, corner, dx, dy, fromCenter = false, lockAspect = true) {
  const selected = editableRasterLayers(document.layers, ids, document.folders);
  if (selected.length === 1 && (selected[0].rotation || !lockAspect)) {
    const layer = selected[0], delta = rotateLayerPoint(dx, dy, -(layer.rotation || 0));
    const next = resizeRasterLayer(layer, corner, delta.x, delta.y, fromCenter, lockAspect);
    const shift = rotateLayerPoint(next.x + next.width / 2 - layer.x - layer.width / 2, next.y + next.height / 2 - layer.y - layer.height / 2, layer.rotation || 0);
    const resized = { ...layer, width: next.width, height: next.height,
      x: Math.round(layer.x + layer.width / 2 + shift.x - next.width / 2),
      y: Math.round(layer.y + layer.height / 2 + shift.y - next.height / 2) };
    return validateLayerDocument({ ...document, layers: document.layers.map(item => item.id === layer.id ? resized : item) }).layers;
  }
  const bounds = rasterSelectionBounds(document.layers, ids, document.folders);
  if (!bounds) return document.layers;
  const next = resizeRasterLayer(bounds, corner, dx, dy, fromCenter), scaleX = next.width / bounds.width, scaleY = next.height / bounds.height;
  const layers = document.layers.map(layer => selected.includes(layer) ? {
    ...layer, x: Math.round(next.x + (layer.x - bounds.x) * scaleX), y: Math.round(next.y + (layer.y - bounds.y) * scaleY),
    width: Math.max(1, Math.round(layer.width * scaleX)), height: Math.max(1, Math.round(layer.height * scaleY))
  } : layer);
  return validateLayerDocument({ ...document, layers }).layers;
}

export function rotateRasterSelection(document, ids, degrees, snap = false) {
  const selected = editableRasterLayers(document.layers, ids, document.folders), bounds = rasterSelectionBounds(document.layers, ids, document.folders);
  if (!bounds || !Number.isFinite(degrees)) return document.layers;
  const base = selected.length === 1 ? selected[0].rotation || 0 : 0;
  const delta = snap ? Math.round((base + degrees) / 15) * 15 - base : degrees;
  const cx = bounds.x + bounds.width / 2, cy = bounds.y + bounds.height / 2;
  const layers = document.layers.map(layer => {
    if (!selected.includes(layer)) return layer;
    const center = rotateLayerPoint(layer.x + layer.width / 2 - cx, layer.y + layer.height / 2 - cy, delta);
    return { ...layer, x: Math.round(cx + center.x - layer.width / 2), y: Math.round(cy + center.y - layer.height / 2),
      rotation: normalizeLayerRotation(Math.round(((layer.rotation || 0) + delta) * 100) / 100) };
  });
  return validateLayerDocument({ ...document, layers }).layers;
}

export function duplicateRasterSelection(document, ids, createId) {
  const selectedIds = [], layers = document.layers.flatMap(layer => {
    if (!ids.includes(layer.id) || rasterLayerLocked(layer, document.folders)) return [layer];
    const id = createId(); selectedIds.push(id);
    return [layer, { ...layer, id, name: `${layer.name} copy`.slice(0, 100) }];
  });
  return { layers: validateLayerDocument({ ...document, layers }).layers, selectedIds };
}

export function dropRasterSelection(layers, ids, targetId) {
  const selected = editableRasterLayers(layers, ids), target = layers.find(layer => layer.id === targetId);
  if (!target || target.locked || !selected.length || ids.includes(targetId)) return layers;
  const next = layers.filter(layer => !selected.includes(layer));
  const after = layers.indexOf(selected[0]) < layers.indexOf(target);
  next.splice(next.indexOf(target) + Number(after), 0, ...selected);
  return next;
}

export function insertBlankRasterLayer(document, { id, url, selectedIds = [], folderId = "" }) {
  const { layers, folders = [] } = document;
  const active = layers.find(layer => layer.id === selectedIds.at(-1));
  let parentId = folderId || active?.folderId || "", index = layers.length;
  const parent = folders.find(folder => folder.id === parentId);
  if (parentId && (!parent || rasterLayerLocked({ folderId: parentId }, folders) || !rasterLayerVisible({ folderId: parentId }, folders))) parentId = "";
  else if (folderId && parent) index = layers.indexOf(rasterFolderMembers(layers, folders, folderId).at(-1)) + 1;
  else if (active) index = layers.indexOf(active) + 1;
  const layer = { id, url, name: "Blank Layer", x: 0, y: 0, width: document.width, height: document.height,
    opacity: 1, visible: true, locked: false, ...(parentId ? { folderId: parentId } : {}) };
  const ancestors = new Set(rasterFolderAncestors(parentId, folders).map(folder => folder.id));
  return validateLayerDocument({ ...document, layers: [...layers.slice(0, index), layer, ...layers.slice(index)],
    folders: folders.map(folder => ancestors.has(folder.id) ? { ...folder, collapsed: false } : folder) });
}

export function rasterComparisonPercent(clientX, bounds, offset = 0) {
  return Math.max(0, Math.min(100, (clientX - offset - bounds.left) / Math.max(1, bounds.width) * 100));
}
