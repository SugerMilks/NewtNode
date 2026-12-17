export const outputDragMime = "application/x-newtnode-output";
export const outputDragEndEvent = "newtnode-output-drag-end";
export const fullResolutionContextPreparedAttribute = "data-full-resolution-context-prepared";
export const fullResolutionPreviewSourceAttribute = "data-full-resolution-preview-source";
const outputDragWindowKey = "__newtNodeDraggedOutputItem";

const outputMediaTypes = new Set(["image", "video", "audio", "model3d"]);

export function isLocalOutputUrl(value) {
  if (typeof value !== "string") return false;
  return value.startsWith("/outputs/") || /^\/workflow-assets\/[^/]+\/outputs\//.test(value);
}

export function isLocalThumbnailUrl(value) {
  if (typeof value !== "string") return false;
  const clean = value.split("?")[0].split("#")[0];
  return /(?:^|\/)thumbnails\//i.test(clean)
    || /-preview(?:-\d+)?\.(?:jpe?g|webp)$/i.test(clean);
}

export function isLocalDraggableMediaUrl(value) {
  if (typeof value !== "string") return false;
  if (isLocalThumbnailUrl(value)) return false;
  return value.startsWith("/uploads/")
    || value.startsWith("/outputs/")
    || /^\/workflow-assets\/[^/]+\//.test(value);
}

export function outputMediaTypeForUrl(url, fallbackType) {
  const extension = fileNameFromLocalUrl(url).toLowerCase();
  if (/\.(glb|gltf)$/.test(extension)) return "model3d";
  if (/\.(mp4|mov|webm)$/.test(extension)) return "video";
  if (/\.(mp3|wav|m4a|aac|ogg)$/.test(extension)) return "audio";
  if (/\.(png|jpe?g|webp|gif)$/.test(extension)) return "image";
  return outputMediaTypes.has(fallbackType) ? fallbackType : "";
}

export function previewImageUrl(itemOrUrl, thumbnailUrl = "") {
  const item = itemOrUrl && typeof itemOrUrl === "object" ? itemOrUrl : null;
  const explicitThumbnail = String(
    thumbnailUrl
      || item?.thumbnailUrl
      || item?.thumbnailPublicPath
      || ""
  ).trim();
  const sourceUrl = String(
    item?.url
      || item?.localUrl
      || item?.resultUrl
      || itemOrUrl
      || ""
  ).trim();
  const cleanPath = sourceUrl.split("?")[0].split("#")[0];
  const isLocalImage = !isLocalThumbnailUrl(sourceUrl) && outputMediaTypeForUrl(cleanPath, "") === "image"
    && (
      isLocalDraggableMediaUrl(cleanPath)
      || cleanPath.startsWith("/storyboard/")
    );
  const flattenedThumbnail = isLocalImage && /\.(?:png|webp|gif)$/i.test(cleanPath)
    && /\.jpe?g(?:[?#]|$)/i.test(explicitThumbnail);
  if (explicitThumbnail && !flattenedThumbnail) return explicitThumbnail;
  if (!isLocalImage) return sourceUrl;

  return `/api/media-thumbnail?url=${encodeURIComponent(sourceUrl)}`;
}

export function fullResolutionImageUrl(itemOrUrl) {
  const item = itemOrUrl && typeof itemOrUrl === "object" ? itemOrUrl : null;
  return [
    item?.fullResolutionUrl,
    item?.originalUrl,
    item?.resultUrl,
    item?.url,
    item?.localUrl,
    item ? "" : itemOrUrl
  ]
    .map((candidate) => String(candidate || "").trim())
    .find((candidate) => candidate && !isLocalThumbnailUrl(candidate)) || "";
}

export function fullResolutionImageProps(itemOrUrl, fileName = "") {
  const item = itemOrUrl && typeof itemOrUrl === "object" ? itemOrUrl : null;
  const sourceUrl = fullResolutionImageUrl(itemOrUrl);

  if (!sourceUrl) return {};

  return {
    "data-full-resolution-url": sourceUrl,
    "data-full-resolution-file-name": String(
      fileName
        || item?.fileName
        || item?.storedFileName
        || fileNameFromLocalUrl(sourceUrl)
        || "image"
    ).trim()
  };
}

export function imageDownload(item) {
  const url = fullResolutionImageUrl(item);
  if (!url || url.startsWith("/api/media-thumbnail?")) return null;
  const inlineType = /^data:image\/(png|webp|jpeg|gif)[;,]/i.exec(url)?.[1];
  if (inlineType) return { url, fileName: "image." + inlineType };
  const query = new URLSearchParams(url.split("?")[1]);
  const sourceName = fileNameFromLocalUrl(query.get("file") || url);
  const extension = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?|svg)$/i;
  const suffix = sourceName.match(extension)?.[0] || "";
  const name = String(item?.fileName || sourceName).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim();
  const base = (name.replace(extension, "").replace(/^[. ]+|[. ]+$/g, "") || "image").slice(0, 160);
  return { url, fileName: base + (suffix || name.match(extension)?.[0] || "") };
}

export function thumbnailImageForTarget(target) {
  if (target.closest(".image-editor-preview, .editor-clip, .brand-lockup")) return null;
  const img = target.closest("img") || target.closest("button, [data-result-url], .preview-layout-item, .style-collage-cell, .vle-thumbnail")?.querySelector("img:only-of-type");
  if (!img || img.classList.contains("newtnode-logo-fallback")) return null;
  const url = img.dataset.fullResolutionUrl || img.getAttribute("src");
  if (url?.startsWith("blob:") && img.closest(".layers-list-row, .vle-thumbnail")) {
    return { url, fileName: img.closest(".vle-thumbnail") ? "Layer.svg" : "Layer.png" };
  }
  if (!img.dataset.fullResolutionUrl && !isLocalDraggableMediaUrl(url) && !url?.startsWith("/storyboard/")) return null;
  return imageDownload({ url, fileName: img.dataset.fullResolutionFileName });
}

export async function saveThumbnailImage(image, saveAs) {
  // The picker needs the original click's user activation, even for a slow composite.
  let handle;
  if (saveAs) {
    if (!window.showSaveFilePicker) throw new Error('Enable "Ask where to save" in your browser settings, then use Download.');
    try {
      handle = await window.showSaveFilePicker({ suggestedName: image.fileName });
    } catch (error) {
      if (error.name === "AbortError") return;
      throw error;
    }
  }
  const url = image.render ? await image.render() : image.url;
  if (!url) throw new Error("Could not export the full-resolution image.");
  const response = await fetch(url);
  if (!response.ok) throw new Error("Unable to load the original image.");
  const blob = await response.blob();
  if (!blob.size || (blob.type && !blob.type.startsWith("image/") && blob.type !== "application/octet-stream")) {
    throw new Error("The original image is unavailable.");
  }
  if (handle) {
    const writable = await handle.createWritable();
    await blob.stream().pipeTo(writable);
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = image.fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
}

export function prepareFullResolutionImageForNativeSave(image) {
  const fullResolutionUrl = String(
    image?.dataset?.fullResolutionUrl
      || image?.getAttribute?.("data-full-resolution-url")
      || ""
  ).trim();
  const previewSource = String(image?.getAttribute?.("src") || "").trim();
  if (!fullResolutionUrl || !previewSource || previewSource === fullResolutionUrl) return false;

  image.setAttribute(fullResolutionPreviewSourceAttribute, previewSource);
  image.setAttribute(fullResolutionContextPreparedAttribute, "true");
  image.setAttribute("src", fullResolutionUrl);
  return true;
}

export function restoreFullResolutionImagePreview(image) {
  const previewSource = String(image?.getAttribute?.(fullResolutionPreviewSourceAttribute) || "").trim();
  image?.removeAttribute?.(fullResolutionContextPreparedAttribute);
  image?.removeAttribute?.(fullResolutionPreviewSourceAttribute);
  if (!previewSource) return false;
  image.setAttribute("src", previewSource);
  return true;
}

export function hasOutputItemDragData(dataTransfer) {
  const types = Array.from(dataTransfer?.types || []);
  return types.includes(outputDragMime)
    || types.includes("text/uri-list")
    || types.includes("text/plain")
    || types.includes("DownloadURL")
    || types.includes("text/html");
}

export function outputItemFromDataTransfer(dataTransfer) {
  const raw = dataTransfer?.getData(outputDragMime);
  if (raw) {
    try {
      const item = fullResolutionOutputItem(JSON.parse(raw));
      if (item?.url && item?.type) return item;
    } catch {
      // Fall through to URL payloads below.
    }
  }

  const url = localOutputUrlFromDataTransfer(dataTransfer);
  const type = outputMediaTypeForUrl(url, "");
  if (!url || !type) return currentDraggedOutputItem();

  const fileName = fileNameFromLocalUrl(url);
  return {
    id: `dragged-url:${url}`,
    url,
    type,
    label: fileName || `${capitalizeMediaType(type)} output`,
    fileName,
    mimeType: mimeForOutputItem({ url, type })
  };
}

export function setOutputItemDragData(dataTransfer, item, mimeType = outputDragMime) {
  const dragItem = fullResolutionOutputItem(item);
  if (!dragItem?.url || !dragItem?.type) return null;

  if (typeof window !== "undefined") {
    window[outputDragWindowKey] = dragItem;
  }

  dataTransfer.effectAllowed = "copy";
  dataTransfer.setData(mimeType, JSON.stringify(dragItem));
  dataTransfer.setData("text/plain", dragItem.url);
  dataTransfer.setData("text/uri-list", dragItem.url);
  return dragItem;
}

export function clearOutputItemDragData(item) {
  if (typeof window === "undefined") return;
  const current = currentDraggedOutputItem();
  if (!item || current?.id === item.id || current?.url === item.url) {
    window[outputDragWindowKey] = null;
  }
}

export function finishOutputItemDragData(item, event) {
  if (typeof window === "undefined") return;
  const activeItem = currentDraggedOutputItem() || item;
  const clientX = Number(event?.clientX);
  const clientY = Number(event?.clientY);
  if (activeItem?.url && activeItem?.type && Number.isFinite(clientX) && Number.isFinite(clientY)) {
    window.dispatchEvent(new CustomEvent(outputDragEndEvent, {
      detail: {
        item: activeItem,
        clientX,
        clientY
      }
    }));
  }
  clearOutputItemDragData(item || activeItem);
}

export function currentDraggedOutputItem() {
  if (typeof window === "undefined") return null;
  return fullResolutionOutputItem(window[outputDragWindowKey]);
}

export function fullResolutionOutputItem(item) {
  if (!item?.type) return null;
  const candidates = [item.fullResolutionUrl, item.originalUrl, item.resultUrl, item.url];
  const url = candidates
    .map((candidate) => normalizeDroppedLocalOutputUrl(candidate))
    .find(Boolean);
  if (!url) return null;
  return { ...item, url };
}

export function localOutputUrlFromDataTransfer(dataTransfer) {
  const downloadUrl = String(dataTransfer?.getData("DownloadURL") || "").split(":").slice(2).join(":");
  const htmlUrl = localOutputUrlFromHtml(dataTransfer?.getData("text/html"));
  const rawValues = [dataTransfer?.getData("text/uri-list"), dataTransfer?.getData("text/plain"), downloadUrl, htmlUrl];
  for (const rawValue of rawValues) {
    const candidates = String(rawValue || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));

    for (const candidate of candidates) {
      const localUrl = normalizeDroppedLocalOutputUrl(candidate);
      if (localUrl) return localUrl;
    }
  }

  return "";
}

function localOutputUrlFromHtml(html) {
  const source = String(html || "");
  if (!source) return "";
  const match = source.match(/\b(?:src|href)=["']([^"']+)["']/i);
  return match?.[1] || "";
}

export function normalizeDroppedLocalOutputUrl(value) {
  const candidate = String(value || "").trim();
  if (isLocalDraggableMediaUrl(candidate)) return candidate;

  try {
    const parsed = new URL(candidate, window.location.origin);
    if (parsed.origin === window.location.origin && isLocalDraggableMediaUrl(parsed.pathname)) {
      return parsed.pathname;
    }
    const localHosts = new Set(["127.0.0.1", "localhost", "0.0.0.0"]);
    if (localHosts.has(parsed.hostname) && isLocalDraggableMediaUrl(parsed.pathname)) {
      return parsed.pathname;
    }
  } catch {
    return "";
  }

  return "";
}

export function isOutputItemCompatibleWithNode(item, nodeType) {
  if (!item?.type) return false;
  if (nodeType === "model3d") return item.type === "model3d";
  return item.type === nodeType;
}

export function assetFromOutputItem(item) {
  const fullResolutionItem = fullResolutionOutputItem(item);
  if (!fullResolutionItem) return null;
  return {
    fileName: fullResolutionItem.fileName || fileNameFromLocalUrl(fullResolutionItem.url),
    storedFileName: "",
    mimeType: fullResolutionItem.mimeType || mimeForOutputItem(fullResolutionItem),
    mediaType: fullResolutionItem.type,
    localUrl: fullResolutionItem.url,
    thumbnailUrl: fullResolutionItem.thumbnailUrl || ""
  };
}

export function mimeForOutputItem(item) {
  const fileName = fileNameFromLocalUrl(item?.url || item?.fileName || "");
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".glb")) return "model/gltf-binary";
  if (lower.endsWith(".gltf")) return "model/gltf+json";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".aac")) return "audio/aac";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (item?.type === "video") return "video/mp4";
  if (item?.type === "audio") return "audio/mpeg";
  if (item?.type === "model3d") return "model/gltf-binary";
  return "image/png";
}

export function fileNameFromLocalUrl(url) {
  const clean = String(url || "").split("?")[0].split("#")[0];
  const fileName = clean.split("/").pop() || "output";
  try {
    return decodeURIComponent(fileName);
  } catch {
    return fileName;
  }
}

export function capitalizeMediaType(type) {
  if (type === "model3d") return "3D";
  const value = String(type || "Media");
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function mediaAccept(type) {
  if (type === "image") return "image/png,image/jpeg,image/webp";
  if (type === "video") return "video/mp4,video/quicktime,video/webm";
  return "audio/mpeg,audio/wav,audio/mp4";
}

export function allowFileDrop(event) {
  event.preventDefault();
  event.stopPropagation();
}

export function firstAcceptedFile(fileList, type) {
  const files = Array.from(fileList || []);
  if (type === "image") return files.find((file) => file.type.startsWith("image/"));
  if (type === "video") return files.find((file) => file.type.startsWith("video/"));
  if (type === "audio") return files.find((file) => file.type.startsWith("audio/"));
  if (type === "model3d") return files.find(isModel3DFile);
  return files[0];
}

export function hasSupportedDroppedFile(value) {
  return Array.from(value || []).some((item) => {
    if (item.kind && item.kind !== "file") return false;
    if (item.kind === "file") return true;
    if (item.getAsFile) return Boolean(nodeTypeForDroppedFile(item.getAsFile()) || nodeTypeForDroppedFile({ type: item.type || "", name: "" }));
    return Boolean(nodeTypeForDroppedFile(item));
  });
}

export function nodeTypeForDroppedFile(file) {
  if (!file) return "";
  const mimeType = String(file.type || "").toLowerCase();
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (isModel3DFile(file)) return "model3d";
  if (isTextFile(file)) return "plainText";
  return "";
}

export function isModel3DFile(file) {
  const name = String(file?.name || "").toLowerCase();
  const mimeType = String(file?.type || "").toLowerCase();
  return mimeType.startsWith("model/") || /\.(glb|gltf)$/i.test(name);
}

export function isTextFile(file) {
  const name = String(file?.name || "").toLowerCase();
  const mimeType = String(file?.type || "").toLowerCase();
  if (mimeType.startsWith("text/")) return true;
  if (["application/json", "application/xml", "application/yaml", "application/x-yaml"].includes(mimeType)) return true;
  return /\.(txt|md|markdown|json|csv|tsv|xml|yaml|yml|srt|vtt|html|css|js|jsx|ts|tsx|py|sh|bat|ps1|log)$/i.test(name);
}

export function fileBaseName(fileName) {
  return String(fileName || "")
    .replace(/\.[^.]+$/, "")
    .trim();
}

export function displayMediaUrl(itemOrUrl) {
  const value = typeof itemOrUrl === "object" ? itemOrUrl?.url || itemOrUrl?.localUrl || "" : String(itemOrUrl || "");
  return /^\/(?:uploads|outputs|workflow-assets|saved_workflows)\//.test(value) && /\.(?:mov|qt)$/i.test(value)
    ? `/api/video-preview?url=${encodeURIComponent(value)}` : value;
}
