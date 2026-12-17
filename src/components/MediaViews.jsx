import React from "react";
import { applyCurveToImageData, applyImageAdjustmentsToCanvas, clampCurveNumber, defaultCurvePoints, defaultToneAdjustments, normalizedToneAdjustments, sortedCurvePoints } from "../imageAdjustments.js";
import { ToneCurveGraph } from "./ToneCurveGraph.jsx";
import { ArrowLeftRight, Box, Check, ChevronLeft, ChevronRight, Crop, Download, FileAudio, FileImage, Film, FlipHorizontal, FlipVertical, ImagePlus, PanelRightClose, Pencil, Plus, RotateCw, Sun, Type, Video, X } from "lucide-react";
import { capitalizeMediaType, displayMediaUrl, finishOutputItemDragData, fullResolutionImageProps, fullResolutionImageUrl, outputDragMime as defaultOutputDragMime, previewImageUrl, setOutputItemDragData } from "../mediaAssets.js";
import { clampCropRect, containedMediaSize, moveCropRect, previewComparison, resizeCropRect } from "../mediaPreviewLayout.js";
import { normalizedResultItems, resultDownloadFileName } from "../mediaResults.js";
import { ComparisonDivider, useComparisonWipe } from "./ComparisonDivider.jsx";
import { OutputDrawerResizeHandle } from "./OutputDrawerResizeHandle.jsx";
import { useImagePreviewViewport } from "./useImagePreviewViewport.js";

const LazyModel3DViewer = React.lazy(() => import("./Model3DViewer.jsx").then((module) => ({ default: module.Model3DViewer })));
const LazyQuickImageEdit = React.lazy(() => import("./QuickImageEdit.jsx").then((module) => ({ default: module.QuickImageEdit })));

export function MediaPreview({ node, onPreviewOpen }) {
  if (!node.data.resultUrl) {
    return (
      <div className="media-preview empty">
        <UploadIcon type={node.type} />
        <span>No upload yet</span>
      </div>
    );
  }

  const dragItem = {
    ...(node.type === "image" ? normalizedResultItems(node.data.resultItems, node.data.resultUrl, "image").find(item => item.url === node.data.resultUrl) : {}),
    id: `${node.id}:${node.data.resultUrl}`,
    url: node.data.resultUrl,
    type: node.type,
    label: node.data.fileName || capitalizeMediaType(node.type),
    fileName: node.data.fileName || "",
    mimeType: node.data.mimeType || ""
  };
  function startPreviewDrag(event) {
    setOutputItemDragData(event.dataTransfer, dragItem, defaultOutputDragMime);
  }

  function endPreviewDrag(event) {
    finishOutputItemDragData(dragItem, event);
  }

  if (node.type === "image") {
    const itemIndex = Math.max(0, normalizedResultItems(node.data.resultItems, node.data.resultUrl, "image").findIndex((item) => item.url === node.data.resultUrl));
    return (
      <div
        className="media-preview image"
        draggable
        onPointerDown={(event) => event.stopPropagation()}
        onDragStart={startPreviewDrag}
        onDragEnd={endPreviewDrag}
        onDoubleClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onPreviewOpen?.({
            ...dragItem,
            type: "image",
            editContext: {
              type: "nodeResult",
              nodeId: node.id,
              itemIndex
            }
          });
        }}
        title="Drag image into another node or double-click to edit"
      >
        <img {...fullResolutionImageProps(node.data.resultUrl, node.data.fileName)} src={previewImageUrl(node.data.resultUrl, node.data.thumbnailUrl)} alt={node.data.fileName || "Uploaded image"} draggable={false} loading="lazy" decoding="async" onError={useNewtNodeImageFallback} />
      </div>
    );
  }

  if (node.type === "video") {
    return (
      <div className="media-preview" draggable onDragStart={startPreviewDrag} onDragEnd={endPreviewDrag} title="Drag video into another node">
        <video src={displayMediaUrl(node.data.resultUrl)} controls muted loop playsInline preload="metadata" draggable={false} onError={useNewtNodeVideoFallback} />
      </div>
    );
  }

  return (
    <div className="media-preview audio" draggable onDragStart={startPreviewDrag} onDragEnd={endPreviewDrag} title="Drag audio into another node">
      <FileAudio size={28} />
      <audio src={node.data.resultUrl} controls />
    </div>
  );
}

export function PreviewImageDownload({ item, label, className = "" }) {
  const url = fullResolutionImageUrl(item);
  if (!url) return null;
  return (
    <a className={`preview-download ${className}`} href={url} download={resultDownloadFileName({ url, type: "image" })}
      title={label} aria-label={label} draggable={false} target="_blank" rel="noopener noreferrer"
      onPointerDown={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}
      onClick={event => { event.stopPropagation(); if (event.detail > 1) event.preventDefault(); }}>
      <Download size={14} />
    </a>
  );
}

export function PreviewCompare({ active, sources, layoutItems, currentItem, handleScale, children }) {
  const [pair, setPair] = React.useState([]);
  const wipe = useComparisonWipe();
  const comparison = React.useMemo(() => active ? previewComparison(sources, layoutItems, currentItem, pair) : null,
    [active, sources, layoutItems, currentItem, pair]);
  if (!comparison) return null;

  const { choices, left, right } = comparison;
  const swap = () => setPair([right.url, left.url]);
  function picker(side, image, other) {
    return (
      <select className="connected-field" aria-label={`${side} image`} value={image.url} title={image.fileName || image.label}
        onChange={event => {
          const url = event.target.value;
          if (url === other.url) swap();
          else setPair(side === "Left" ? [url, other.url] : [other.url, url]);
        }}>
        {choices.map(item => <option key={item.url} value={item.url}>{item.label}</option>)}
      </select>
    );
  }

  if (!left || !right) return (
    <>
      <div className="node-row"><span className="node-row-label">{children}Source</span>
        <span>{choices.length === 1 ? "1 image" : "No images"}</span>
      </div>
      <div className="preview-stage"><span>Two images needed to compare</span></div>
    </>
  );

  return (
    <>
      <div className="preview-compare-controls" onPointerDown={event => event.stopPropagation()}>
        {children}
        <PreviewImageDownload item={left} label="Download left image" />
        {picker("Left", left, right)}
        <button type="button" aria-label="Swap images" title="Swap images" onClick={swap}><ArrowLeftRight size={15} /></button>
        {picker("Right", right, left)}
        <PreviewImageDownload item={right} label="Download right image" />
      </div>
      <div className="preview-compare-stage" style={{ "--comparison-scale": handleScale }}>
        {[left, right].map((item, index) => (
          <img key={item.url} {...fullResolutionImageProps(item)} src={item.url} alt={item.label} draggable={false}
            onError={useNewtNodeImageFallback}
            style={{ clipPath: index === 0 ? `inset(0 ${100 - wipe.split}% 0 0)` : `inset(0 0 0 ${wipe.split}%)` }} />
        ))}
        <ComparisonDivider wipe={wipe} label="Preview comparison divider" leftLabel="left image" rightLabel="right image" />
      </div>
    </>
  );
}

export function UploadIcon({ type }) {
  if (type === "image") return <FileImage size={22} />;
  if (type === "video") return <Video size={22} />;
  if (type === "audio") return <FileAudio size={22} />;
  return <Plus size={22} />;
}

export const ProjectOutputDrawer = React.memo(function ProjectOutputDrawer({ items, width, onResize, onClose, onPreviewOpen, onItemMenu, scope, onScopeChange, outputDragMime = defaultOutputDragMime }) {
  const listId = React.useId();
  const startDrag = React.useCallback((event, item) => {
    setOutputItemDragData(event.dataTransfer, item, outputDragMime);
  }, [outputDragMime]);

  return (
    <aside className="project-output-drawer">
      <OutputDrawerResizeHandle width={width} onResize={onResize} controlsId={listId} />
      <div className="output-drawer-header">
        <div className="output-drawer-actions">
          <button onClick={onClose} title="Hide project outputs" aria-label="Hide project outputs">
            <PanelRightClose size={16} />
          </button>
        </div>
      </div>
      {onScopeChange && <div className="project-output-scope" role="group" aria-label="Asset scope">
        <button aria-pressed={scope === "canvas"} onClick={() => onScopeChange("canvas")}>Canvas</button>
        <button aria-pressed={scope === "project"} onClick={() => onScopeChange("project")}>Project</button>
      </div>}
      <div id={listId} className="project-output-list">
        {items.length ? (
          items.map((item) => (
            <ProjectOutputThumb
              key={item.id}
              item={item}
              onItemMenu={onItemMenu}
              onDragStart={startDrag}
              onDragEnd={(item, event) => finishOutputItemDragData(item, event)}
              onPreviewOpen={onPreviewOpen}
            />
          ))
        ) : (
          <div className="project-output-empty">
            <ImagePlus size={22} />
          </div>
        )}
      </div>
    </aside>
  );
});

const ProjectOutputThumb = React.memo(function ProjectOutputThumb({ item, onDragStart, onDragEnd, onPreviewOpen, onItemMenu }) {
  const thumbRef = React.useRef(null);
  const mediaSrc = useLazyRailMediaSrc(thumbRef, item.type === "image" ? previewImageUrl(item) : item.thumbnailUrl || item.url);
  const KindIcon = item.type === "video" ? Film : item.type === "audio" ? FileAudio : item.type === "model3d" ? Box : FileImage;

  return (
    <div
      ref={thumbRef}
      onContextMenu={event => onItemMenu?.(event, item)}
      className={`project-output-thumb ${item.type}`}
      draggable
      onDragStart={(event) => onDragStart(event, item)}
      onDragEnd={(event) => onDragEnd(item, event)}
      onDoubleClick={() => onPreviewOpen?.(item)}
      title={`${item.label || item.fileName || "Output"}\nDrag to canvas or double-click to preview`}
    >
      {item.type === "image" && mediaSrc && <img {...fullResolutionImageProps(item)} src={mediaSrc} alt={item.label || item.fileName || "Generated output"} draggable={false} loading="lazy" decoding="async" onError={useNewtNodeImageFallback} />}
      {item.type === "video" && mediaSrc && <video src={displayMediaUrl(mediaSrc)} muted playsInline preload="metadata" draggable={false} onError={useNewtNodeVideoFallback} />}
      {(item.type === "model3d" || item.type === "audio" || !mediaSrc) && (
        <div className="project-output-placeholder">
          <KindIcon size={22} />
        </div>
      )}
      <span className="project-output-kind">
        <KindIcon size={12} />
      </span>
    </div>
  );
});

// Keep the original URL on the element for native Save Image and drag handlers.
// A clipped gallery can contain hundreds of results even at overview zoom.
export function CanvasThumbnail({ item, alt, ...props }) {
  const ref = React.useRef(null);
  const original = fullResolutionImageUrl(item) || item.url;
  const src = useLazyRailMediaSrc(ref, previewImageUrl(original));
  return <img {...props} {...fullResolutionImageProps(item)} ref={ref} src={src || undefined}
    alt={alt} draggable={false} decoding="async" style={src ? undefined : { visibility: "hidden" }}
    onError={event => {
      const image = event.currentTarget;
      if (original && image.getAttribute("src") === src && src !== original) image.src = original;
      else useNewtNodeImageFallback(event);
    }} />;
}

// Keyed by original URL: zoom may change resolution, but edits must never show a stale image.
export function PreviewLayoutImage({ item, alt, framePixelWidth, onDimensions }) {
  const ref = React.useRef(null);
  const [nearby, setNearby] = React.useState(false);
  const [src, setSrc] = React.useState("");
  const original = fullResolutionImageUrl(item);
  const measured = Boolean(item.width && item.height);
  const thumbnail = measured && Math.max(item.width, item.height) > 640 ? previewImageUrl(original) : original;
  // Keep the current resolution near the threshold to avoid toggling on tiny zoom changes.
  const edge = measured ? framePixelWidth * Math.max(1, item.height / item.width) : 0;
  const target = nearby && edge > (src === original ? 512 : 640) ? original : thumbnail;

  React.useEffect(() => {
    if (!window.IntersectionObserver) {
      setNearby(true);
      return;
    }
    const observer = new IntersectionObserver(entries => setNearby(entries.at(-1).isIntersecting), { rootMargin: "180px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (src === target || (!nearby && !src)) return;
    // During zoom-out, newly visible frames still have the previous committed zoom.
    // Show their thumbnails now and wait until the gesture settles before upgrading.
    let cancelled = false;
    let timer;
    function load() {
      if (target === original && thumbnail !== original && ref.current?.closest(".node-canvas.is-navigating")) {
        if (!src) setSrc(thumbnail);
        else timer = window.setTimeout(load, 150);
        return;
      }
      if (!src) {
        setSrc(target);
        return;
      }
      const next = new Image();
      next.src = target;
      next.decode().then(() => {
        if (!cancelled) setSrc(target);
      }, () => { /* Keep the displayed resolution if the replacement is unavailable. */ });
    }
    load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [nearby, original, src, target, thumbnail]);

  return <img ref={ref} {...fullResolutionImageProps(item)} src={src || undefined} alt={alt}
    draggable={false} decoding="async" style={src ? undefined : { visibility: "hidden" }}
    onLoad={event => {
      const image = event.currentTarget;
      if (!measured && image.getAttribute("src") === original) onDimensions(item.id, image);
    }}
    onError={event => {
      if (src !== original) setSrc(original);
      else useNewtNodeImageFallback(event);
    }} />;
}

function useLazyRailMediaSrc(ref, url) {
  const [loadedUrl, setLoadedUrl] = React.useState("");

  React.useEffect(() => {
    if (!url) {
      setLoadedUrl("");
      return undefined;
    }
    if (loadedUrl === url) return undefined;
    const element = ref.current;
    if (!element || typeof window === "undefined" || !("IntersectionObserver" in window)) {
      setLoadedUrl(url);
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setLoadedUrl(url);
        observer.disconnect();
      },
      { rootMargin: "180px", scrollMargin: "0px 240px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, loadedUrl, url]);

  return loadedUrl === url ? url : "";
}

const defaultCropRect = { x: 8, y: 8, width: 84, height: 84 };
const textOverlayFonts = ["Inter", "Arial", "Helvetica", "Comic Sans MS", "Georgia", "Times New Roman", "Courier New", "Impact", "Trebuchet MS", "Verdana", "Avenir Next"];
const defaultTextOverlay = {
  text: "",
  x: 50,
  y: 50,
  size: 7,
  color: "#f4f0e8",
  font: "Inter"
};
const curvePreviewMaxEdge = 1400;

function normalizedTextOverlay(overlay = defaultTextOverlay) {
  const color = String(overlay?.color || defaultTextOverlay.color);
  return {
    text: String(overlay?.text || "").slice(0, 220),
    x: clampCurveNumber(overlay?.x ?? defaultTextOverlay.x, 0, 100),
    y: clampCurveNumber(overlay?.y ?? defaultTextOverlay.y, 0, 100),
    size: clampCurveNumber(overlay?.size ?? defaultTextOverlay.size, 2, 24),
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : defaultTextOverlay.color,
    font: textOverlayFonts.includes(overlay?.font) ? overlay.font : defaultTextOverlay.font
  };
}

function loadPreviewImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load image preview."));
    image.src = url;
  });
}

async function createCurvesPreviewUrl(url, points = defaultCurvePoints) {
  const image = await loadPreviewImage(url);
  const sourceWidth = image.naturalWidth || image.width || 1;
  const sourceHeight = image.naturalHeight || image.height || 1;
  const scale = Math.min(1, curvePreviewMaxEdge / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Could not preview curves.");
  context.drawImage(image, 0, 0, width, height);
  applyCurveToImageData(context, width, height, points);
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((nextBlob) => {
      if (nextBlob) resolve(nextBlob);
      else reject(new Error("Could not preview curves."));
    }, "image/png");
  });
  return URL.createObjectURL(blob);
}

async function createTonePreviewUrl(url, adjustments = defaultToneAdjustments, points = defaultCurvePoints) {
  const image = await loadPreviewImage(url);
  const sourceWidth = image.naturalWidth || image.width || 1;
  const sourceHeight = image.naturalHeight || image.height || 1;
  const scale = Math.min(1, curvePreviewMaxEdge / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Could not preview adjustments.");
  context.drawImage(image, 0, 0, width, height);
  applyImageAdjustmentsToCanvas(context, width, height, adjustments, points);
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((nextBlob) => {
      if (nextBlob) resolve(nextBlob);
      else reject(new Error("Could not preview adjustments."));
    }, "image/png");
  });
  return URL.createObjectURL(blob);
}

export function OutputPreviewLightbox({ item, onClose, onApplyImageEdit, onRestoreImageEdit, onAcceptAiEdit, workflowContext, falAvailable = false, imageEditProvider, showApiCosts = false }) {
  const [aiMode, setAiMode] = React.useState(false);
  const imageEditorRef = React.useRef(null);
  const lightboxStageRef = React.useRef(null);
  const cropDragRef = React.useRef(null);
  const textDragRef = React.useRef(null);
  const curveDragRef = React.useRef(null);
  const curvePreviewUrlRef = React.useRef("");
  const tonePreviewUrlRef = React.useRef("");
  const toneSliderSnapshotRef = React.useRef(null);
  const textChangeSnapshotRef = React.useRef(null);
  const editUndoStackRef = React.useRef([]);
  const editRedoStackRef = React.useRef([]);
  const committedUndoStackRef = React.useRef([]);
  const committedRedoStackRef = React.useRef([]);
  const activeItemRef = React.useRef(item);
  const [cropMode, setCropMode] = React.useState(false);
  const [cropRect, setCropRect] = React.useState(defaultCropRect);
  const [toneMode, setToneMode] = React.useState(false);
  const [toneAdjustments, setToneAdjustments] = React.useState(defaultToneAdjustments);
  const [curvesMode, setCurvesMode] = React.useState(false);
  const [curvePoints, setCurvePoints] = React.useState(defaultCurvePoints);
  const [textMode, setTextMode] = React.useState(false);
  const [textOverlay, setTextOverlay] = React.useState(defaultTextOverlay);
  const [curvePreviewUrl, setCurvePreviewUrl] = React.useState("");
  const [tonePreviewUrl, setTonePreviewUrl] = React.useState("");
  const [displayItem, setDisplayItem] = React.useState(item);
  const [imageNaturalSize, setImageNaturalSize] = React.useState({ width: 0, height: 0 });
  const [containedImageSize, setContainedImageSize] = React.useState({ width: 0, height: 0 });
  const [editBusy, setEditBusy] = React.useState(false);
  const [editError, setEditError] = React.useState("");
  const KindIcon = displayItem.type === "video" ? Film : displayItem.type === "audio" ? FileAudio : displayItem.type === "model3d" ? Box : FileImage;
  const label = displayItem.label || displayItem.fileName || `${capitalizeMediaType(displayItem.type)} preview`;
  const canEditImage = displayItem.type === "image" && ["previewLayout", "storyboardFrame", "nodeResult"].includes(displayItem.editContext?.type) && typeof onApplyImageEdit === "function";
  const imageViewport = useImagePreviewViewport({ stageRef: lightboxStageRef, imageSize: containedImageSize,
    enabled: displayItem.type === "image" && !aiMode, sourceKey: displayItem.url,
    canPan: !cropMode && !textMode && !editBusy, isEditing: () => Boolean(cropDragRef.current || textDragRef.current) });

  React.useEffect(() => {
    activeItemRef.current = displayItem;
  }, [displayItem]);

  React.useLayoutEffect(() => {
    if (displayItem.type !== "image" || !imageNaturalSize.width || !imageNaturalSize.height) {
      setContainedImageSize({ width: 0, height: 0 });
      return undefined;
    }

    const stage = lightboxStageRef.current;
    if (!stage) return undefined;
    const updateSize = () => {
      const styles = window.getComputedStyle(stage);
      const availableWidth = stage.clientWidth
        - (Number.parseFloat(styles.paddingLeft) || 0)
        - (Number.parseFloat(styles.paddingRight) || 0);
      const availableHeight = stage.clientHeight
        - (Number.parseFloat(styles.paddingTop) || 0)
        - (Number.parseFloat(styles.paddingBottom) || 0);
      const nextSize = containedMediaSize({
        naturalWidth: imageNaturalSize.width,
        naturalHeight: imageNaturalSize.height,
        availableWidth,
        availableHeight
      });
      setContainedImageSize((current) => (
        Math.abs(current.width - nextSize.width) < 0.5 && Math.abs(current.height - nextSize.height) < 0.5
          ? current
          : nextSize
      ));
    };

    updateSize();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(updateSize) : null;
    observer?.observe(stage);
    window.addEventListener("resize", updateSize);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateSize);
    };
  }, [displayItem.type, imageNaturalSize.width, imageNaturalSize.height, curvesMode, toneMode, textMode, aiMode]);

  function currentEditSnapshot() {
    return {
      cropRect: { ...cropRect },
      toneAdjustments: normalizedToneAdjustments(toneAdjustments),
      curvePoints: normalizedCurvePoints(curvePoints),
      textOverlay: normalizedTextOverlay(textOverlay)
    };
  }

  function restoreEditSnapshot(snapshot) {
    if (!snapshot) return;
    setCropRect(clampCropRect(snapshot.cropRect || defaultCropRect));
    setToneAdjustments(normalizedToneAdjustments(snapshot.toneAdjustments || defaultToneAdjustments));
    setCurvePoints(normalizedCurvePoints(snapshot.curvePoints || defaultCurvePoints));
    setTextOverlay(normalizedTextOverlay(snapshot.textOverlay || defaultTextOverlay));
    setEditError("");
  }

  function pushEditUndoSnapshot(snapshot = currentEditSnapshot()) {
    editUndoStackRef.current = [...editUndoStackRef.current.slice(-39), snapshot];
    editRedoStackRef.current = [];
  }

  async function restoreCommittedPreviewItem(nextItem, mode) {
    if (!nextItem || editBusy || typeof onRestoreImageEdit !== "function") return false;
    const currentItem = activeItemRef.current;
    setEditBusy(true);
    setEditError("");
    try {
      const restoredItem = await onRestoreImageEdit(nextItem);
      const displayNext = restoredItem || nextItem;
      if (mode === "undo") {
        committedRedoStackRef.current = [...committedRedoStackRef.current.slice(-39), currentItem];
      } else {
        committedUndoStackRef.current = [...committedUndoStackRef.current.slice(-39), currentItem];
      }
      activeItemRef.current = displayNext;
      setDisplayItem(displayNext);
      setCropMode(false);
      setToneMode(false);
      setCurvesMode(false);
      setTextMode(false);
      setCropRect(defaultCropRect);
      setToneAdjustments(defaultToneAdjustments);
      setCurvePoints(defaultCurvePoints);
      setTextOverlay(defaultTextOverlay);
      return true;
    } catch (error) {
      setEditError(error.message || "Could not restore layout image.");
      return false;
    } finally {
      setEditBusy(false);
    }
  }

  async function undoPreviewEdit() {
    const previous = editUndoStackRef.current.pop();
    if (previous) {
      editRedoStackRef.current = [...editRedoStackRef.current.slice(-39), currentEditSnapshot()];
      restoreEditSnapshot(previous);
      return true;
    }
    const committedPrevious = committedUndoStackRef.current.pop();
    if (!committedPrevious) return false;
    const restored = await restoreCommittedPreviewItem(committedPrevious, "undo");
    if (!restored) committedUndoStackRef.current = [...committedUndoStackRef.current, committedPrevious];
    return restored;
  }

  async function redoPreviewEdit() {
    const next = editRedoStackRef.current.pop();
    if (next) {
      editUndoStackRef.current = [...editUndoStackRef.current.slice(-39), currentEditSnapshot()];
      restoreEditSnapshot(next);
      return true;
    }
    const committedNext = committedRedoStackRef.current.pop();
    if (!committedNext) return false;
    const restored = await restoreCommittedPreviewItem(committedNext, "redo");
    if (!restored) committedRedoStackRef.current = [...committedRedoStackRef.current, committedNext];
    return restored;
  }

  function previewEditorKeyTargetIsTyping(target) {
    return Boolean(target?.closest?.("input, textarea, select, [contenteditable='true'], [contenteditable=''], [role='slider']"));
  }

  function applyActivePreviewTool() {
    if (!canEditImage || editBusy) return false;
    if (cropMode) {
      applyEdit({ type: "crop", cropRect: clampCropRect(cropRect) });
      return true;
    }
    if (textMode) {
      const overlay = normalizedTextOverlay(textOverlay);
      if (!overlay.text.trim()) return false;
      applyEdit({ type: "text", overlay });
      return true;
    }
    if (toneMode) {
      applyEdit({
        type: "tone",
        adjustments: normalizedToneAdjustments(toneAdjustments),
        points: normalizedCurvePoints(curvePoints)
      });
      return true;
    }
    return false;
  }

  React.useEffect(() => {
    if (aiMode) return undefined;
    function handleKeyDown(event) {
      const commandKey = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (curveDragRef.current && (key === "escape" || key === "enter" || (commandKey && (key === "z" || key === "y")))) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (key !== "enter") curveDragRef.current.cancel();
        return;
      }
      if (event.key === "Escape") {
        if (imageViewport.cancelPan()) { event.preventDefault(); event.stopImmediatePropagation(); return; }
        // Do not let this Escape cancel the native conversation restored by onClose.
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
        return;
      }
      if (
        event.key === "Enter" &&
        !commandKey &&
        !event.altKey &&
        !event.shiftKey &&
        !previewEditorKeyTargetIsTyping(event.target) &&
        applyActivePreviewTool()
      ) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        return;
      }
      if (!canEditImage || !commandKey || (key !== "z" && key !== "y")) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      if ((key === "z" && event.shiftKey) || key === "y") {
        redoPreviewEdit();
      } else {
        undoPreviewEdit();
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [canEditImage, cropMode, cropRect, curvePoints, curvesMode, editBusy, onClose, onRestoreImageEdit, textMode, textOverlay, toneAdjustments, toneMode, aiMode]);

  React.useEffect(() => {
    setAiMode(false);
    setCropMode(false);
    setCropRect(defaultCropRect);
    setToneMode(false);
    setToneAdjustments(defaultToneAdjustments);
    setCurvesMode(false);
    setCurvePoints(defaultCurvePoints);
    setTextMode(false);
    setTextOverlay(defaultTextOverlay);
    setCurvePreviewUrl("");
    setTonePreviewUrl("");
    setDisplayItem(item);
    setImageNaturalSize({ width: 0, height: 0 });
    setContainedImageSize({ width: 0, height: 0 });
    activeItemRef.current = item;
    setEditBusy(false);
    setEditError("");
    editUndoStackRef.current = [];
    editRedoStackRef.current = [];
    committedUndoStackRef.current = [];
    committedRedoStackRef.current = [];
    toneSliderSnapshotRef.current = null;
    textChangeSnapshotRef.current = null;
  }, [item?.editContext?.nodeId, item?.editContext?.itemId, item?.editContext?.imageId]);

  React.useEffect(() => {
    if (!curvesMode || displayItem.type !== "image" || !displayItem.url) {
      if (curvePreviewUrlRef.current) {
        URL.revokeObjectURL(curvePreviewUrlRef.current);
        curvePreviewUrlRef.current = "";
      }
      setCurvePreviewUrl("");
      return undefined;
    }

    let canceled = false;
    const previewPoints = normalizedCurvePoints(curvePoints);
    const timeout = window.setTimeout(() => {
      createCurvesPreviewUrl(displayItem.url, previewPoints)
        .then((url) => {
          if (canceled) {
            URL.revokeObjectURL(url);
            return;
          }
          if (curvePreviewUrlRef.current) URL.revokeObjectURL(curvePreviewUrlRef.current);
          curvePreviewUrlRef.current = url;
          setCurvePreviewUrl(url);
        })
        .catch(() => {
          if (!canceled) setCurvePreviewUrl("");
        });
    }, 35);

    return () => {
      canceled = true;
      window.clearTimeout(timeout);
    };
  }, [curvesMode, curvePoints, displayItem.type, displayItem.url]);

  React.useEffect(() => {
    if (!toneMode || displayItem.type !== "image" || !displayItem.url) {
      if (tonePreviewUrlRef.current) {
        URL.revokeObjectURL(tonePreviewUrlRef.current);
        tonePreviewUrlRef.current = "";
      }
      setTonePreviewUrl("");
      return undefined;
    }

    let canceled = false;
    const previewAdjustments = normalizedToneAdjustments(toneAdjustments);
    const timeout = window.setTimeout(() => {
      createTonePreviewUrl(displayItem.url, previewAdjustments, normalizedCurvePoints(curvePoints))
        .then((url) => {
          if (canceled) {
            URL.revokeObjectURL(url);
            return;
          }
          if (tonePreviewUrlRef.current) URL.revokeObjectURL(tonePreviewUrlRef.current);
          tonePreviewUrlRef.current = url;
          setTonePreviewUrl(url);
        })
        .catch(() => {
          if (!canceled) setTonePreviewUrl("");
        });
    }, 35);

    return () => {
      canceled = true;
      window.clearTimeout(timeout);
    };
  }, [toneMode, toneAdjustments, curvePoints, displayItem.type, displayItem.url]);

  React.useEffect(() => () => {
    if (curvePreviewUrlRef.current) URL.revokeObjectURL(curvePreviewUrlRef.current);
    if (tonePreviewUrlRef.current) URL.revokeObjectURL(tonePreviewUrlRef.current);
  }, []);

  function cropPointerPoint(event) {
    const bounds = imageEditorRef.current?.getBoundingClientRect();
    if (!bounds?.width || !bounds?.height) return null;
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * 100,
      y: ((event.clientY - bounds.top) / bounds.height) * 100
    };
  }

  function startCropDrag(event, mode) {
    if (event.button !== 0 || cropDragRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const point = cropPointerPoint(event);
    if (!point) return;
    cropDragRef.current = {
      mode,
      pointerId: event.pointerId,
      captureTarget: event.currentTarget,
      startPoint: point,
      startRect: cropRect
    };
    pushEditUndoSnapshot();
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleCropPointerMove(event) {
    const drag = cropDragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const point = cropPointerPoint(event);
    if (!point) return;
    const deltaX = point.x - drag.startPoint.x;
    const deltaY = point.y - drag.startPoint.y;

    if (drag.mode === "resize") {
      const bounds = imageEditorRef.current?.getBoundingClientRect();
      setCropRect(resizeCropRect({
        startRect: drag.startRect,
        pointer: point,
        startPoint: drag.startPoint,
        editorWidth: bounds?.width,
        editorHeight: bounds?.height,
        lockAspect: event.shiftKey
      }));
      return;
    }

    setCropRect(moveCropRect(drag.startRect, deltaX, deltaY));
  }

  function stopCropDrag(event) {
    const drag = cropDragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    cropDragRef.current = null;
    if (drag.captureTarget.hasPointerCapture?.(drag.pointerId)) {
      drag.captureTarget.releasePointerCapture(drag.pointerId);
    }
  }

  function normalizedCurvePoints(points = curvePoints) {
    return sortedCurvePoints(points);
  }

  function resetCurves() {
    if (JSON.stringify(curvePoints) !== JSON.stringify(defaultCurvePoints)) pushEditUndoSnapshot();
    setCurvePoints(defaultCurvePoints);
  }

  function sameToneAdjustments(a, b) {
    const left = normalizedToneAdjustments(a);
    const right = normalizedToneAdjustments(b);
    return left.brightness === right.brightness && left.contrast === right.contrast && left.saturation === right.saturation;
  }

  function startToneSliderChange() {
    if (toneSliderSnapshotRef.current) return;
    toneSliderSnapshotRef.current = currentEditSnapshot();
  }

  function finishToneSliderChange() {
    const before = toneSliderSnapshotRef.current;
    toneSliderSnapshotRef.current = null;
    if (!before || sameToneAdjustments(before.toneAdjustments, toneAdjustments)) return;
    pushEditUndoSnapshot(before);
  }

  function updateToneAdjustment(key, value) {
    setToneAdjustments((current) => normalizedToneAdjustments({
      ...current,
      [key]: value
    }));
  }

  function resetToneAdjustments() {
    if (!sameToneAdjustments(toneAdjustments, defaultToneAdjustments)) pushEditUndoSnapshot();
    setToneAdjustments(defaultToneAdjustments);
  }

  function resetToneAdjustment(key) {
    const current = normalizedToneAdjustments(toneAdjustments);
    if (!Object.prototype.hasOwnProperty.call(current, key) || current[key] === 0) return;
    pushEditUndoSnapshot();
    setToneAdjustments((value) => normalizedToneAdjustments({ ...value, [key]: 0 }));
  }

  function sameTextOverlays(a, b) {
    const left = normalizedTextOverlay(a);
    const right = normalizedTextOverlay(b);
    return left.text === right.text &&
      Math.abs(left.x - right.x) < 0.01 &&
      Math.abs(left.y - right.y) < 0.01 &&
      Math.abs(left.size - right.size) < 0.01 &&
      left.color === right.color &&
      left.font === right.font;
  }

  function startTextOverlayChange() {
    if (textChangeSnapshotRef.current) return;
    textChangeSnapshotRef.current = currentEditSnapshot();
  }

  function finishTextOverlayChange() {
    const before = textChangeSnapshotRef.current;
    textChangeSnapshotRef.current = null;
    if (!before || sameTextOverlays(before.textOverlay, textOverlay)) return;
    pushEditUndoSnapshot(before);
  }

  function updateTextOverlay(patch) {
    setTextOverlay((current) => normalizedTextOverlay({ ...current, ...patch }));
  }

  function resetTextOverlay() {
    if (!sameTextOverlays(textOverlay, defaultTextOverlay)) pushEditUndoSnapshot();
    setTextOverlay(defaultTextOverlay);
  }

  function startTextDrag(event) {
    event.preventDefault();
    event.stopPropagation();
    const point = cropPointerPoint(event);
    if (!point) return;
    textDragRef.current = {
      pointerId: event.pointerId,
      startPoint: point,
      startOverlay: normalizedTextOverlay(textOverlay)
    };
    pushEditUndoSnapshot();
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function handleTextDrag(event) {
    const drag = textDragRef.current;
    if (!drag) return;
    event.preventDefault();
    event.stopPropagation();
    const point = cropPointerPoint(event);
    if (!point) return;
    updateTextOverlay({
      x: drag.startOverlay.x + point.x - drag.startPoint.x,
      y: drag.startOverlay.y + point.y - drag.startPoint.y
    });
  }

  function stopTextDrag(event) {
    const drag = textDragRef.current;
    if (!drag) return;
    event.preventDefault();
    event.stopPropagation();
    textDragRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(drag.pointerId)) {
      event.currentTarget.releasePointerCapture(drag.pointerId);
    }
  }

  async function applyEdit(edit) {
    if (!canEditImage || editBusy) return;
    setEditBusy(true);
    setEditError("");
    try {
      const previousItem = activeItemRef.current;
      const editedItem = await onApplyImageEdit(previousItem, edit);
      const nextItem = editedItem || activeItemRef.current;
      committedUndoStackRef.current = [...committedUndoStackRef.current.slice(-39), previousItem];
      committedRedoStackRef.current = [];
      activeItemRef.current = nextItem;
      setDisplayItem(nextItem);
      editUndoStackRef.current = [];
      editRedoStackRef.current = [];
      setCropRect(defaultCropRect);
      setToneAdjustments(defaultToneAdjustments);
      setCurvePoints(defaultCurvePoints);
      setTextOverlay(defaultTextOverlay);
      setCropMode(false);
      setToneMode(false);
      setCurvesMode(false);
      setTextMode(false);
    } catch (error) {
      setEditError(error.message || "Could not update layout image.");
    } finally {
      setEditBusy(false);
    }
  }

  if (aiMode) return <div className="output-lightbox-backdrop quick-edit-backdrop" role="presentation" onPointerDown={(event) => event.stopPropagation()}>
    <React.Suspense fallback={<div className="image-edit-loading" role="status">Loading image editor...</div>}>
      <LazyQuickImageEdit key={JSON.stringify([displayItem.url, displayItem.editContext, workflowContext])} item={displayItem} workflowContext={workflowContext} provider={imageEditProvider ?? (falAvailable ? "fal" : "")} showApiCosts={showApiCosts}
        canApply={canEditImage || displayItem.editContext?.type === "assistantImage"} onAccept={async (source, result, action) => {
          await onAcceptAiEdit(source, result, action);
          if (action === "apply" && source.editContext?.type !== "assistantImage") {
            const nextItem = { ...source, ...result, editContext: source.editContext };
            committedUndoStackRef.current = [...committedUndoStackRef.current.slice(-39), source];
            committedRedoStackRef.current = [];
            activeItemRef.current = nextItem;
            setDisplayItem(nextItem);
          }
          setAiMode(false);
        }} onClose={() => setAiMode(false)} />
    </React.Suspense>
  </div>;

  return (
    <div className="output-lightbox-backdrop" role="presentation" onPointerDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={`output-lightbox ${displayItem.type} ${curvesMode || toneMode || textMode ? "curves-open" : ""}`} role="dialog" aria-modal="true" aria-label={label} onPointerDown={(event) => event.stopPropagation()}>
        <header>
          <span>
            <KindIcon size={15} />
            {label}
          </span>
          <div className="output-lightbox-header-actions">
            {displayItem.type === "image" && onAcceptAiEdit && <button type="button" className="output-lightbox-advanced-edit" onClick={() => setAiMode(true)} disabled={editBusy || cropMode || toneMode || curvesMode || textMode} title="Edit with a prompt and optional markers" aria-label="Prompt Edit"><Pencil size={15} />Prompt Edit</button>}
            {canEditImage && (
              <div className="output-lightbox-tools" aria-label="Layout image editing tools">
                <button type="button" className={cropMode ? "active" : ""} onClick={() => {
                  setCurvesMode(false);
                  setToneMode(false);
                  setTextMode(false);
                  setCropMode((value) => !value);
                }} disabled={editBusy} title="Crop image" aria-label="Crop image">
                  <Crop size={15} />
                </button>
                <button type="button" onClick={() => applyEdit({ type: "flipHorizontal" })} disabled={editBusy || cropMode || curvesMode || toneMode || textMode} title="Flip horizontal" aria-label="Flip horizontal">
                  <FlipHorizontal size={15} />
                </button>
                <button type="button" onClick={() => applyEdit({ type: "flipVertical" })} disabled={editBusy || cropMode || curvesMode || toneMode || textMode} title="Flip vertical" aria-label="Flip vertical">
                  <FlipVertical size={15} />
                </button>
                <button type="button" onClick={() => applyEdit({ type: "rotateClockwise" })} disabled={editBusy || cropMode || curvesMode || toneMode || textMode} title="Rotate 90 degrees clockwise" aria-label="Rotate 90 degrees clockwise">
                  <RotateCw size={15} />
                </button>
                <button type="button" className={textMode ? "active" : ""} onClick={() => {
                  setCropMode(false);
                  setCurvesMode(false);
                  setToneMode(false);
                  setTextMode((value) => !value);
                }} disabled={editBusy} title="Text overlay" aria-label="Text overlay">
                  <Type size={15} />
                </button>
                <button type="button" className={toneMode ? "active" : ""} onClick={() => {
                  setCropMode(false);
                  setCurvesMode(false);
                  setTextMode(false);
                  setToneMode((value) => !value);
                }} disabled={editBusy} title="Adjust brightness, contrast, saturation, and curves" aria-label="Adjust brightness, contrast, saturation, and curves">
                  <Sun size={15} />
                </button>
                {cropMode && (
                  <>
                    <button type="button" className="crop-apply" onClick={() => applyEdit({ type: "crop", cropRect: clampCropRect(cropRect) })} disabled={editBusy} title="Apply crop" aria-label="Apply crop">
                      <Check size={15} />
                    </button>
                    <button type="button" onClick={() => {
                      setCropMode(false);
                      setCropRect(defaultCropRect);
                    }} disabled={editBusy} title="Cancel crop" aria-label="Cancel crop">
                      <X size={15} />
                    </button>
                  </>
                )}
                {textMode && (
                  <>
                    <button type="button" className="crop-apply" onClick={() => applyEdit({ type: "text", overlay: normalizedTextOverlay(textOverlay) })} disabled={editBusy || !normalizedTextOverlay(textOverlay).text.trim()} title="Apply text overlay" aria-label="Apply text overlay">
                      <Check size={15} />
                    </button>
                    <button type="button" onClick={() => {
                      setTextMode(false);
                      resetTextOverlay();
                    }} disabled={editBusy} title="Cancel text overlay" aria-label="Cancel text overlay">
                      <X size={15} />
                    </button>
                  </>
                )}
                {toneMode && (
                  <>
                    <button type="button" className="crop-apply" onClick={() => applyEdit({
                      type: "tone",
                      adjustments: normalizedToneAdjustments(toneAdjustments),
                      points: normalizedCurvePoints(curvePoints)
                    })} disabled={editBusy} title="Apply adjustments" aria-label="Apply adjustments">
                      <Check size={15} />
                    </button>
                    <button type="button" onClick={() => {
                      setToneMode(false);
                      resetToneAdjustments();
                      resetCurves();
                    }} disabled={editBusy} title="Cancel adjustments" aria-label="Cancel adjustments">
                      <X size={15} />
                    </button>
                  </>
                )}
              </div>
            )}
            <button type="button" onClick={onClose} title="Close preview" aria-label="Close preview">
              <X size={15} />
            </button>
          </div>
        </header>
        {canEditImage && toneMode && (
          <div className="output-adjust-panel">
            <div className="output-curves-panel">
              <div className="output-curves-topline">
                <span>Channel: RGB</span>
                <button type="button" onClick={resetCurves} disabled={editBusy}>Reset</button>
              </div>
              <ToneCurveGraph
                points={curvePoints}
                disabled={editBusy}
                dragRef={curveDragRef}
                onChange={setCurvePoints}
                onCommit={previous => pushEditUndoSnapshot({ ...currentEditSnapshot(), curvePoints: previous })}
              />
            </div>
            <div className="output-tone-panel">
              {["brightness", "contrast", "saturation"].map((key) => {
                const labelText = key.charAt(0).toUpperCase() + key.slice(1);
                const value = toneAdjustments[key] ?? 0;
                return (
                  <div className="output-tone-slider" key={key}>
                    <button type="button" onClick={() => resetToneAdjustment(key)} disabled={editBusy || value === 0}>Reset</button>
                    <span>{labelText}</span>
                    <input
                      type="range"
                      min="-100"
                      max="100"
                      step="1"
                      aria-label={labelText}
                      value={value}
                      onPointerDown={startToneSliderChange}
                      onPointerUp={finishToneSliderChange}
                      onPointerCancel={finishToneSliderChange}
                      onKeyDown={startToneSliderChange}
                      onKeyUp={finishToneSliderChange}
                      onChange={(event) => updateToneAdjustment(key, event.target.value)}
                      disabled={editBusy}
                    />
                    <output>{value > 0 ? `+${value}` : value}</output>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {canEditImage && textMode && (
          <div className="output-text-panel">
            <label className="output-text-copy">
              <span>Text</span>
              <textarea
                value={textOverlay.text}
                placeholder="Type overlay text"
                rows={2}
                maxLength={220}
                onFocus={startTextOverlayChange}
                onBlur={finishTextOverlayChange}
                onChange={(event) => updateTextOverlay({ text: event.target.value })}
                disabled={editBusy}
              />
            </label>
            <label className="output-text-control">
              <span>Font</span>
              <select
                value={textOverlay.font}
                onFocus={startTextOverlayChange}
                onBlur={finishTextOverlayChange}
                onChange={(event) => updateTextOverlay({ font: event.target.value })}
                disabled={editBusy}
              >
                {textOverlayFonts.map((font) => (
                  <option key={font} value={font}>{font}</option>
                ))}
              </select>
            </label>
            <label className="output-text-control compact">
              <span>Color</span>
              <input
                type="color"
                value={textOverlay.color}
                onFocus={startTextOverlayChange}
                onBlur={finishTextOverlayChange}
                onChange={(event) => updateTextOverlay({ color: event.target.value })}
                disabled={editBusy}
              />
            </label>
            <label className="output-text-slider">
              <span>Scale</span>
              <input
                type="range"
                min="2"
                max="24"
                step="0.5"
                value={textOverlay.size}
                onPointerDown={startTextOverlayChange}
                onPointerUp={finishTextOverlayChange}
                onPointerCancel={finishTextOverlayChange}
                onKeyDown={startTextOverlayChange}
                onKeyUp={finishTextOverlayChange}
                onChange={(event) => updateTextOverlay({ size: event.target.value })}
                disabled={editBusy}
              />
              <output>{Math.round(textOverlay.size)}</output>
            </label>
            <button type="button" onClick={resetTextOverlay} disabled={editBusy}>Reset</button>
          </div>
        )}
        <div className={`output-lightbox-stage ${imageViewport.panning ? "panning" : ""}`} ref={lightboxStageRef}
          data-image-viewport={displayItem.type === "image" ? "" : undefined}
          data-pannable={displayItem.type === "image" && !cropMode && !textMode && imageViewport.view.scale > 1 ? "" : undefined}
          role={displayItem.type === "image" ? "region" : undefined}
          tabIndex={displayItem.type === "image" ? 0 : undefined} aria-label={displayItem.type === "image" ? "Image preview" : undefined}
          {...(displayItem.type === "image" ? imageViewport.handlers : {})}>
          {displayItem.type === "image" && (
            <div
              className={`output-lightbox-image-editor ${containedImageSize.width && containedImageSize.height ? "sized" : ""} ${cropMode ? "cropping" : ""} ${textMode ? "texting" : ""}`}
              ref={imageEditorRef}
              style={containedImageSize.width && containedImageSize.height ? {
                width: `${containedImageSize.width}px`,
                height: `${containedImageSize.height}px`,
                transform: `translate3d(${imageViewport.view.x}px, ${imageViewport.view.y}px, 0) scale(${imageViewport.view.scale})`
              } : undefined}
            >
              <img
                src={toneMode && tonePreviewUrl ? tonePreviewUrl : displayItem.url}
                alt={label}
                draggable={false}
                onLoad={(event) => {
                  if (toneMode && tonePreviewUrl) return;
                  setImageNaturalSize({
                    width: event.currentTarget.naturalWidth || 0,
                    height: event.currentTarget.naturalHeight || 0
                  });
                }}
                onError={useNewtNodeImageFallback}
              />
              {textMode && normalizedTextOverlay(textOverlay).text.trim() && (
                <div
                  className="output-text-overlay"
                  style={{
                    left: `${textOverlay.x}%`,
                    top: `${textOverlay.y}%`,
                    color: textOverlay.color,
                    fontFamily: `"${textOverlay.font}", Arial, sans-serif`,
                    fontSize: `clamp(13px, ${textOverlay.size * 0.36}vw, 190px)`
                  }}
                  onPointerDown={startTextDrag}
                  onPointerMove={handleTextDrag}
                  onPointerUp={stopTextDrag}
                  onPointerCancel={stopTextDrag}
                >
                  {textOverlay.text}
                </div>
              )}
              {cropMode && (
                <div
                  className="output-crop-box"
                  style={{
                    left: `${cropRect.x}%`,
                    top: `${cropRect.y}%`,
                    width: `${cropRect.width}%`,
                    height: `${cropRect.height}%`
                  }}
                  onPointerDown={(event) => startCropDrag(event, "move")}
                  onPointerMove={handleCropPointerMove}
                  onPointerUp={stopCropDrag}
                  onPointerCancel={stopCropDrag}
                  onLostPointerCapture={stopCropDrag}
                >
                  <span
                    className="output-crop-handle"
                    onPointerDown={(event) => startCropDrag(event, "resize")}
                    title="Resize crop; hold Shift to lock aspect ratio"
                  />
                </div>
              )}
            </div>
          )}
          {displayItem.type === "video" && <video src={displayMediaUrl(displayItem.url)} controls loop playsInline onError={useNewtNodeVideoFallback} />}
          {displayItem.type === "model3d" && <Model3DViewer url={displayItem.url} label={label} />}
          {displayItem.type === "audio" && (
            <div className="output-lightbox-audio">
              <FileAudio size={34} />
              <audio src={displayItem.url} controls />
            </div>
          )}
          {editError && <small className="output-lightbox-error">{editError}</small>}
        </div>
      </section>
    </div>
  );
}

export function ResultPane({ label, resultUrl, resultItems = [], selectedIndex = 0, type, status, error, onSelectResult, onPreviewOpen, editContext }) {
  const items = normalizedResultItems(resultItems, resultUrl, type);
  const activeIndex = Math.min(Math.max(Number(selectedIndex) || 0, 0), Math.max(items.length - 1, 0));
  const activeItem = items[activeIndex];

  function selectOffset(offset) {
    if (!items.length) return;
    const nextIndex = (activeIndex + offset + items.length) % items.length;
    onSelectResult?.(nextIndex, items[nextIndex]);
  }

  function downloadActiveItem() {
    if (!activeItem?.url) return;
    const link = document.createElement("a");
    link.href = activeItem.url;
    link.download = resultDownloadFileName(activeItem);
    link.click();
  }

  function startResultDrag(event) {
    if (!activeItem?.url || !activeItem?.type) return;
    const dragItem = {
      id: activeItem.id || `result:${activeItem.url}`,
      url: activeItem.url,
      type: activeItem.type,
      label: activeItem.label || activeItem.fileName || `Generated ${activeItem.type}`,
      fileName: activeItem.fileName || resultDownloadFileName(activeItem),
      mimeType: activeItem.mimeType || ""
    };
    setOutputItemDragData(event.dataTransfer, dragItem, defaultOutputDragMime);
  }

  return (
    <div className={`result-pane ${items.length ? "has-result" : ""} ${items.length > 1 ? "multi-result" : ""}`}>
      {activeItem && (
        <div className="result-carousel" onPointerDown={(event) => event.stopPropagation()}>
          <div
            className="result-item"
            data-result-url={activeItem.url}
            draggable
            onDragStart={startResultDrag}
            onDragEnd={(event) => finishOutputItemDragData(activeItem, event)}
            onDoubleClick={(event) => {
              if (activeItem.type !== "image") return;
              event.preventDefault();
              event.stopPropagation();
              onPreviewOpen?.({
                ...activeItem,
                fileName: activeItem.fileName || resultDownloadFileName(activeItem),
                mimeType: activeItem.mimeType || "",
                editContext: editContext ? { ...editContext, itemIndex: activeIndex } : undefined
              });
            }}
            title={activeItem.type === "image" ? `Drag result to canvas or double-click to ${editContext ? "edit" : "preview"}` : "Drag result to canvas"}
          >
            {activeItem.type === "image" && (
              <StableResultImage
                item={activeItem}
                src={previewImageUrl(activeItem)}
                alt={activeItem.label || `Generated image ${activeIndex + 1}`}
              />
            )}
            {activeItem.type === "video" && <video src={displayMediaUrl(activeItem.url)} controls loop playsInline preload="metadata" draggable={false} onError={useNewtNodeVideoFallback} />}
            {activeItem.type === "audio" && <div className="result-audio"><FileAudio size={30} /><audio key={activeItem.url} src={activeItem.url} controls preload="metadata" draggable={false} /></div>}
            {activeItem.type === "model3d" && <Model3DViewer url={activeItem.url} label={activeItem.label || `3D model ${activeIndex + 1}`} />}
          </div>
          <button type="button" className="result-download-button" onClick={downloadActiveItem} title={`Download ${activeItem.type === "model3d" ? "3D model" : "result"}`} aria-label="Download result">
            <Download size={14} />
          </button>
          {items.length > 1 && (
            <div className="result-cycle-controls" onPointerDown={(event) => event.stopPropagation()}>
              <button type="button" onClick={() => selectOffset(-1)} title="Previous generation">
                <ChevronLeft size={15} />
              </button>
              <span>{activeIndex + 1}/{items.length}</span>
              <button type="button" onClick={() => selectOffset(1)} title="Next generation">
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      )}
      {!items.length && <span>{status === "running" ? "Running..." : label}</span>}
      {error && <small>{error}</small>}
    </div>
  );
}

function StableResultImage({ item, src, alt }) {
  const [displaySrc, setDisplaySrc] = React.useState(src);

  React.useEffect(() => {
    if (!src || src === displaySrc) return undefined;
    if (typeof window === "undefined" || typeof window.Image !== "function") {
      setDisplaySrc(src);
      return undefined;
    }

    let cancelled = false;
    const nextImage = new window.Image();
    const reveal = () => {
      if (!cancelled) setDisplaySrc(src);
    };
    nextImage.onload = reveal;
    nextImage.onerror = reveal;
    nextImage.src = src;
    if (nextImage.complete) reveal();

    return () => {
      cancelled = true;
      nextImage.onload = null;
      nextImage.onerror = null;
    };
  }, [src, displaySrc]);

  return (
    <img
      {...fullResolutionImageProps(item)}
      src={displaySrc || src}
      alt={alt}
      draggable={false}
      loading="eager"
      decoding="async"
      onError={useNewtNodeImageFallback}
    />
  );
}

export function useNewtNodeImageFallback(event) {
  const image = event.currentTarget;
  if (image.src.endsWith("/newtnode-logo.png")) return;
  image.classList.add("newtnode-logo-fallback");
  image.src = "/newtnode-logo.png";
}

export function useNewtNodeVideoFallback(event) {
  const video = event.currentTarget;
  if (!video.getAttribute("src") && video.poster.endsWith("/newtnode-logo.png")) return;
  video.classList.add("newtnode-logo-fallback", "newtnode-video-fallback");
  video.poster = "/newtnode-logo.png";
  video.removeAttribute("src");
  video.load();
}

export function Model3DViewer({ url, label }) {
  return (
    <React.Suspense fallback={<Model3DViewerFallback label={label} />}>
      <LazyModel3DViewer url={url} label={label} />
    </React.Suspense>
  );
}

function Model3DViewerFallback({ label }) {
  return (
    <div className="model-3d-viewer loading" aria-label={label || "3D model viewer"} onPointerDown={(event) => event.stopPropagation()}>
      <div className="model-3d-canvas-host" />
      <span>Loading 3D...</span>
    </div>
  );
}
