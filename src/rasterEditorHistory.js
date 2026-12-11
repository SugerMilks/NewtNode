import { sameRasterLayers } from "./rasterLayerSelection.js";
import { sameRasterFolders } from "./rasterLayerFolders.js";

export const sameEditorDocument = (a, b) => Boolean(a && b && a.source.width === b.source.width && a.source.height === b.source.height &&
  a.source.sourceUrl === b.source.sourceUrl && sameRasterLayers(a.layers, b.layers) && sameRasterFolders(a.folders, b.folders));

export function editorHistorySnapshot(source, layers, folders, selected = [], selectedFolder = "") {
  const ids = selected.filter(id => layers.some(layer => layer.id === id));
  return { source, layers, folders, selected: ids.length ? ids : layers.slice(-1).map(layer => layer.id),
    selectedFolder: folders.some(folder => folder.id === selectedFolder) ? selectedFolder : "" };
}

export class RasterEditorHistory {
  constructor() { this.past = []; this.future = []; this.present = null; }
  resume(snapshot) {
    if (!sameEditorDocument(snapshot, this.present)) { this.past = []; this.future = []; this.present = snapshot; }
    return this.present;
  }
  record(before, after) {
    if (sameEditorDocument(before, after)) return false;
    this.past = [...this.past.slice(-49), { before, after }]; this.future = []; this.present = after; return true;
  }
  undo(redo = false) {
    const from = redo ? this.future : this.past, to = redo ? this.past : this.future, step = from.pop();
    if (!step) return null;
    to.push(step); this.present = redo ? step.after : step.before; return this.present;
  }
}
