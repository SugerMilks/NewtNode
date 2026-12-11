import { managedLayerUrl, validateLayerDocument } from "./imageLayers.js";
import { pruneRasterFolders, rasterFolderAncestors, rasterLayerLocked, rasterLayerVisible, rasterStackEntries } from "./rasterLayerFolders.js";
import { normalizeRasterAdjustments, sameRasterAdjustments } from "./rasterLayerAdjustments.js";
import { validateRasterText, sameRasterText } from "./rasterText.js";

export const imageEditorDefaults = () => ({ imageEditorDocument: null, imageEditorOriginal: null, imageEditorSources: [], imageEditorVersions: [], imageEditorPublished: null, resultItems: [], resultUrl: "", resultType: "image" });
const uuid = () => crypto.randomUUID();

// Keep first-seen pixels per layer, outside render documents and undo snapshots.
export function rememberEditorLayerImages(...groups) {
  const images = new Map();
  for (const group of groups) for (const layer of Array.isArray(group) ? group : []) {
    if (!layer || typeof layer.id !== "string" || !layer.id || !managedLayerUrl(layer.url) || images.has(layer.id)) continue;
    try {
      const adjustments = normalizeRasterAdjustments(layer.adjustments);
      images.set(layer.id, { id: layer.id, url: layer.url, ...(Object.keys(adjustments).length ? { adjustments } : {}), ...(layer.text ? { text: validateRasterText(layer.text) } : {}) });
    } catch { /* Ignore invalid legacy backups; a later valid source may supply this layer. */ }
  }
  return [...images.values()];
}

export function imageEditorLayerImages(data, addedLayers = []) {
  return rememberEditorLayerImages(data.imageEditorLayerImages, data.imageEditorOriginal?.layers,
    ...(Array.isArray(data.imageEditorVersions) ? data.imageEditorVersions.map(version => version?.layers) : []),
    data.imageEditorDocument?.layers, addedLayers);
}

export function resetEditorLayerImage(layer, originals) {
  const original = originals.find(image => image.id === layer?.id);
  if (!layer || !original || !managedLayerUrl(original.url) || (layer.url === original.url && sameRasterAdjustments(layer.adjustments, original.adjustments) && sameRasterText(layer.text, original.text))) return layer;
  const { adjustments: _adjustments, text: _text, ...placement } = layer;
  return { ...placement, url: original.url, ...(original.adjustments ? { adjustments: { ...original.adjustments } } : {}), ...(original.text ? { text: validateRasterText(original.text) } : {}) };
}

export function imageEditorSignature(document) {
  if (!document) return "";
  const { width, height, layers, folders = [] } = validateLayerDocument(document);
  return JSON.stringify({ width, height, layers, folders });
}

export function imageEditorOutput(document) {
  const item = document?.items?.[0];
  return item?.url && managedLayerUrl(item.url) ? { ...item, type: "image", label: "Composite", imageLayersDocument: document } : null;
}

export function normalizeImageEditorData(data = {}) {
  const published = data.imageEditorPublished || null, item = imageEditorOutput(published);
  return { ...imageEditorDefaults(), ...data, imageEditorSources: Array.isArray(data.imageEditorSources) ? data.imageEditorSources : [],
    imageEditorVersions: Array.isArray(data.imageEditorVersions) ? data.imageEditorVersions : [],
    resultItems: item ? [item] : [], resultUrl: item?.url || "", resultType: "image", selectedResultIndex: 0 };
}

export const editorSourceKey = source => JSON.stringify([source.key, source.url]);

export function pendingEditorSources(sources, bindings = []) {
  const seen = new Set(bindings.map(editorSourceKey));
  return sources.filter(source => {
    if (!source.url || seen.has(editorSourceKey(source))) return false;
    seen.add(editorSourceKey(source)); return true;
  });
}

export function remapImageEditorBindings(data, idMap) {
  if (!Array.isArray(data.imageEditorSources)) return data;
  return { ...data, imageEditorSources: data.imageEditorSources.map(binding => {
    const sourceId = [...idMap.keys()].find(id => binding.key?.startsWith(`${id}:`));
    return sourceId ? { ...binding, key: `${idMap.get(sourceId)}${binding.key.slice(sourceId.length)}` } : binding;
  }) };
}

export function loadEditorSource(source) {
  if (!managedLayerUrl(source?.url)) return Promise.reject(new Error("Connect a saved image before importing it."));
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = setTimeout(() => finish(new Error("The source image did not load. Your document is unchanged.")), 30000);
    function finish(error) { clearTimeout(timer); image.onload = image.onerror = null; if (error) reject(error); else resolve({ ...source, width: image.naturalWidth, height: image.naturalHeight }); }
    image.onload = () => finish(); image.onerror = () => finish(new Error(`Could not load ${source.label || "the source image"}.`)); image.src = source.url;
  });
}

// All imports are local. Existing layers stay intact, including when an upstream image changes.
export function importEditorSources(document, bindings, sources, makeId = uuid) {
  if (!sources.length) throw new Error("Select at least one source image.");
  for (const source of sources) {
    if (!managedLayerUrl(source.url) || !Number.isInteger(source.width) || !Number.isInteger(source.height) || source.width < 1 || source.height < 1 || source.width > 8192 || source.height > 8192 || source.width * source.height > 36000000) throw new Error("This source is too large for the layer workspace. Use an image up to 8192 px and 36 megapixels.");
  }
  let next = document ? structuredClone(validateLayerDocument(document)) : { id: makeId(), name: "Image Editor", width: sources[0].width, height: sources[0].height, sourceUrl: sources[0].url, layers: [], folders: [] };
  let nextBindings = [...bindings];
  for (const source of sources) {
    // Reopen an existing layered image without flattening it when starting a document.
    const layered = !next.layers.length && sources.length === 1 && source.imageLayersDocument?.items?.[0]?.url === source.url ? validateLayerDocument(source.imageLayersDocument) : null;
    let added;
    if (layered) {
      const ids = new Map([...layered.layers, ...(layered.folders || [])].map(item => [item.id, makeId()]));
      next = { ...layered, id: next.id, sourceUrl: source.url,
        layers: layered.layers.map(layer => ({ ...layer, id: ids.get(layer.id), ...(layer.folderId ? { folderId: ids.get(layer.folderId) } : {}) })),
        folders: (layered.folders || []).map(folder => ({ ...folder, id: ids.get(folder.id), ...(folder.parentId ? { parentId: ids.get(folder.parentId) } : {}) })) };
      added = next.layers;
    } else {
      const fit = Math.min(1, next.width / source.width, next.height / source.height);
      const width = Math.max(1, Math.round(source.width * fit)), height = Math.max(1, Math.round(source.height * fit));
      added = [{ id: makeId(), url: source.url, name: source.label || "Image", x: Math.round((next.width - width) / 2), y: Math.round((next.height - height) / 2), width, height, opacity: 1, visible: true, locked: false }];
      next.layers.push(...added);
    }
    nextBindings = [...nextBindings.filter(item => editorSourceKey(item) !== editorSourceKey(source)), { key: source.key, url: source.url, layerIds: added.map(layer => layer.id) }];
  }
  return { document: validateLayerDocument(next), bindings: nextBindings };
}

export function prepareEditorLayerMerge(document, selectedIds, makeId = uuid) {
  const next = validateLayerDocument(document);
  const ids = new Set(selectedIds), members = next.layers.filter(layer => ids.has(layer.id));
  if (members.length < 2 || members.length !== ids.size) throw new Error("Select at least two layers to merge.");
  if (members.some(layer => rasterLayerLocked(layer, next.folders) || !rasterLayerVisible(layer, next.folders))) throw new Error("Select visible, unlocked layers to merge.");
  if (next.layers.length >= 24) throw new Error("Keep fewer than 24 layers before merging; the originals are retained.");
  const chains = members.map(layer => rasterFolderAncestors(layer.folderId, next.folders));
  const folderId = chains[0].find(folder => chains.every(chain => chain.some(parent => parent.id === folder.id)))?.id;
  // Insert above the highest selected stack entry without splitting a folder or moving other layers.
  const top = members.at(-1), entry = rasterStackEntries(next.layers, next.folders, folderId).find(entry => entry.layer?.id === top.id || entry.layers?.some(layer => layer.id === top.id));
  const anchor = entry.layer || entry.layers.at(-1), mergedId = makeId();
  const openFolders = new Set(rasterFolderAncestors(folderId, next.folders).map(folder => folder.id));
  const layers = next.layers.map(layer => ids.has(layer.id) ? { ...layer, visible: false } : layer);
  layers.splice(next.layers.indexOf(anchor) + 1, 0, { id: mergedId, url: top.url, name: "Merged layers", x: 0, y: 0, width: next.width, height: next.height,
    opacity: 1, visible: true, locked: false, ...(folderId ? { folderId } : {}) });
  return {
    renderDocument: validateLayerDocument({ ...next, layers: members, folders: pruneRasterFolders(members, next.folders) }),
    document: validateLayerDocument({ ...next, layers, folders: next.folders?.map(folder => openFolders.has(folder.id) ? { ...folder, collapsed: false } : folder) }), mergedId
  };
}

export function editorSavedPatch(data, saved, publish = false) {
  validateLayerDocument(saved);
  if (!imageEditorOutput(saved)) throw new Error("The saved composition is missing its image.");
  const versions = [...(data.imageEditorVersions || []).filter(doc => doc.id !== saved.id), saved].slice(-20);
  return { imageEditorVersions: versions, ...(publish ? { imageEditorPublished: saved, resultItems: [imageEditorOutput(saved)], resultUrl: saved.items[0].url, resultType: "image", selectedResultIndex: 0 } : {}) };
}
