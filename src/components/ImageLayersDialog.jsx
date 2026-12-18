import React from "react";
import { useConfirmation } from "./ConfirmationDialog.jsx";
import { ContextActions } from "./FullResolutionImageContextMenu.jsx";
import "./nodeActions.css";
import { ComparisonDivider, useComparisonWipe } from "./ComparisonDivider.jsx";
import { createPortal } from "react-dom";
import { Eye, EyeOff, Lock, Unlock, Trash2, Undo2, Redo2, X, Save, ZoomIn, ZoomOut, GripVertical, ScanEye, Download, LoaderCircle, Move, Hand, Copy, Plus, AlignHorizontalJustifyCenter, AlignVerticalJustifyCenter, RotateCcw, ChevronUp, ChevronRight, ChevronDown, Pencil, Folder, FolderPlus, FolderMinus, FolderOutput, Layers, Stamp, ChartSpline } from "lucide-react";
import { LayerCurvesPanel } from "./LayerCurvesPanel.jsx";
import { sameRasterLayers, selectRasterLayers, editableRasterLayers, rasterSelectionBounds, translateRasterLayers, constrainRasterDrag, snapRasterDrag, resizeRasterSelection, rotateRasterSelection, duplicateRasterSelection, insertBlankRasterLayer } from "../rasterLayerSelection.js";
import { flipRasterSelection, sizeRasterSelection } from "../rasterLayerTransforms.js";
import { rasterLayerTransform } from "../rasterLayerGeometry.js";
import { validateLayerDocument, managedLayerUrl, rasterLayerPositionLimit } from "../imageLayers.js";
import { layerMaskStyle } from "../rasterLayerMask.js";
import { rasterAdjustmentControls, toggleRasterInvert } from "../rasterLayerAdjustments.js";
import { rasterBlendModes, rasterBlendMode } from "../rasterLayerBlend.js";
import RasterLayerImage from "./RasterLayerImage.jsx";
import RasterMaskPanel from "./RasterMaskPanel.jsx";
import RasterObjectMovePanel from "./RasterObjectMovePanel.jsx";
import { applyObjectMove } from "../rasterObjectMove.js";
import { useImagePreviewViewport } from "./useImagePreviewViewport.js";
import RasterLayerEditPanel from "./RasterLayerEditPanel.jsx";
import RasterLayerSeparationPanel from "./RasterLayerSeparationPanel.jsx";
import RasterCloneStampPanel from "./RasterCloneStampPanel.jsx";
import RasterPaintPanel from "./RasterPaintPanel.jsx";
import RasterTextPanel from "./RasterTextPanel.jsx";
import RasterCanvasPanel from "./RasterCanvasPanel.jsx";
import { PaintBucket, Square, Type, MoveRight, Crop, Scan, Scaling, FlipHorizontal2, FlipVertical2, RotateCw, Link, Unlink } from "lucide-react";
import { textLayerPlacement } from "../rasterTextLayer.js";
import { applyCloneStamp } from "../rasterCloneStamp.js";
import { insertLayerSeparation, layerSeparationKey, readLayerSeparation } from "../rasterLayerSeparation.js";
import { applyRasterLayerEdit } from "../rasterLayerEdit.js";
import { sameRasterFolders, pruneRasterFolders, rasterLayerLocked, rasterLayerVisible, rasterStackEntries, rasterFolderMembers, groupRasterLayers, ungroupRasterFolder, duplicateRasterFolder, moveRasterLayersToFolder, moveRasterStackToRoot, reorderRasterStack } from "../rasterLayerFolders.js";
import "../imageLayers.css";
import { RasterEditorHistory, editorHistorySnapshot } from "../rasterEditorHistory.js";
import { importEditorSources, rememberEditorLayerImages, resetEditorLayerImage } from "../imageEditor.js";
import { useEditorUndoScope, EditorToolHistory } from "./useEditorUndo.js";
import { useEditorPointer } from "./useEditorPointer.js";
import { canvasPng } from "../rasterMaskCanvas.js";
import { appendWorkflowContextFormFields } from "../workflowContext.js";
import { nodeApi } from "../api/newtApi.js";

function AdjustmentValueField({ label, value, mixed, unit, min, max, step, disabled, onCommit }) {
  const [draft, setDraft] = React.useState(null);
  const canceled = React.useRef(false);
  const field = React.useRef(null), selectOnFocus = React.useRef(false);
  React.useLayoutEffect(() => {
    if (selectOnFocus.current) field.current?.select();
    selectOnFocus.current = false;
  }, [draft]);
  const display = mixed ? "" : `${value}${unit ? ` ${unit}` : ""}`;

  function finish(event) {
    const text = event.currentTarget.value.trim();
    setDraft(null);
    if (canceled.current || disabled || !/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text)) return;
    const parsed = Number(text.replace(",", "."));
    if (!Number.isFinite(parsed)) return;
    const bounded = Math.max(min, Math.min(max, parsed));
    const precision = String(step).split(".")[1]?.length || 0;
    const next = Number((min + Math.round((bounded - min) / step) * step).toFixed(precision));
    if (mixed || next !== value) onCommit(next);
  }

  return <input ref={field} type="text" className="layers-adjustment-value" inputMode="decimal"
    aria-label={`Layer ${label.toLowerCase()} value${unit ? ` (${unit})` : ""}`}
    placeholder={mixed ? "Mixed" : undefined} value={draft ?? display} disabled={disabled}
    onFocus={() => { canceled.current = false; selectOnFocus.current = true; setDraft(mixed ? "" : String(value)); }}
    onChange={event => setDraft(event.target.value)}
    onBlur={finish}
    onKeyDown={event => {
      if (event.isComposing || event.nativeEvent.isComposing || !["Enter", "Escape"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      canceled.current = event.key === "Escape";
      event.currentTarget.blur();
    }} />;
}

const Icon = ({ title, children, ...props }) => <button type="button" title={title} aria-label={title} {...props}>{children}</button>;
export default function ImageLayersDialog({ document: initialSource, originalSeparation, originalLayerImages, onClose, onSave, saving, error, onExportPsd, exporting = false, exportPending = false, psdResult, embedded = false, showHistoryAndZoomButtons = true, creationTools = false, toolbarActions, layerActions, sidebarHeader, actions, initialDraft, initialFolders, onDraftChange, workflowContext, nodeId, provider, showApiCosts = false, onEditActivityChange, persistentDraft = false, initialPrompt = "", historySession, onWorkspaceReady }) {
  const [source, setSource] = React.useState(initialSource);
  const dialog = React.useRef(null), viewport = React.useRef(null), artboard = React.useRef(null), gesture = React.useRef(null), dragged = React.useRef(null);
  const journalKey = layerSeparationKey(source, workflowContext, nodeId);
  const [ask, confirmation] = useConfirmation(journalKey);
  const recovered = React.useMemo(() => readLayerSeparation(journalKey, globalThis.localStorage), [journalKey]);
  const [separationTarget, setSeparationTarget] = React.useState(recovered?.target || null);
  const [separationBaseline, setSeparationBaseline] = React.useState(recovered?.baseline || null);
  const [separating, setSeparating] = React.useState(false);
  // A background separation receipt must not roll a saved editor draft back after canvas Undo.
  const recoveredDraft = persistentDraft ? null : recovered?.baseline;
  const initialLayers = recoveredDraft?.layers || initialDraft || source.layers;
  const history = React.useRef(historySession || new RasterEditorHistory());
  const [initial] = React.useState(() => history.current.resume(editorHistorySnapshot(source, initialLayers, recoveredDraft?.folders || initialFolders || source.folders || [], [recovered?.target.id || initialLayers.at(-1)?.id].filter(Boolean))));
  const layerImages = React.useRef(null);
  if (!layerImages.current && originalLayerImages) layerImages.current = rememberEditorLayerImages(originalLayerImages, originalSeparation?.layers, initial.layers);
  const [layers, setLayers] = React.useState(initial.layers), [selected, setSelected] = React.useState(initial.selected);
  const [folders, setFolders] = React.useState(initial.folders), [selectedFolder, setSelectedFolder] = React.useState(initial.selectedFolder);
  const folderRef = React.useRef(folders); folderRef.current = folders;
  const locked = layer => rasterLayerLocked(layer, folders);
  const visible = layer => rasterLayerVisible(layer, folders);
  const changed = source.width !== initialSource.width || source.height !== initialSource.height || source.sourceUrl !== initialSource.sourceUrl ||
    !sameRasterLayers(layers, initialSource.layers) || !sameRasterFolders(folders, initialSource.folders);
  // History can cross a save; compare with the current saved baseline, not an old undo entry.
  const stackDocument = { ...(changed ? source : initialSource), layers, folders };
  const [tool, setTool] = React.useState("move"), [localError, setLocalError] = React.useState("");
  const [transforming, setTransforming] = React.useState(false);
  const [snapGuides, setSnapGuides] = React.useState(null);
  const [draggingLayer, setDraggingLayer] = React.useState(false), [rootDropMarker, setRootDropMarker] = React.useState("");
  const [propertiesOpen, setPropertiesOpen] = React.useState(false);
  const [resetMenu, setResetMenu] = React.useState(null);
  React.useEffect(() => { setResetMenu(null); }, [layers, selected, propertiesOpen]);
  const [sidePanel, setSidePanel] = React.useState(""), [scaleLinked, setScaleLinked] = React.useState(true);
  const transformOpen = sidePanel === "transform";
  const curveDrag = React.useRef(null), curvesId = React.useId();
  const transformId = React.useId();
  const [editTarget, setEditTarget] = React.useState(null), [editPreview, setEditPreview] = React.useState(null), [paintingEdit, setPaintingEdit] = React.useState(false);
  const [generatingEdit, setGeneratingEdit] = React.useState(false);
  const [editMode, setEditMode] = React.useState("edit"), [moveReady, setMoveReady] = React.useState(false);
  const objectMoveActive = Boolean(editTarget && editMode === "move-object"), objectMovePreview = React.useRef(null);
  const [stampTarget, setStampTarget] = React.useState(null), [stampReady, setStampReady] = React.useState(false);
  const [maskTarget, setMaskTarget] = React.useState(null), [maskReady, setMaskReady] = React.useState(false);
  const [paintTarget, setPaintTarget] = React.useState(null), [paintReady, setPaintReady] = React.useState(false);
  const [textTarget, setTextTarget] = React.useState(null), [textPreview, setTextPreview] = React.useState(null);
  const [canvasTool, setCanvasTool] = React.useState("");
  const [canvasPreview, setCanvasPreview] = React.useState(null);
  const canvasController = React.useRef(null);
  const creationActive = Boolean(paintTarget || textTarget);
  const paintPreview = React.useRef(null), paintOverlay = React.useRef(null);
  const [toolHistory, setToolHistory] = React.useState(null);
  const [addingLayer, setAddingLayer] = React.useState(false), blankRequest = React.useRef(null);
  const blankScope = JSON.stringify([nodeId, workflowContext?.projectId, workflowContext?.workflowPackagePath, source.id]);
  const blankOwner = React.useRef(blankScope); blankOwner.current = blankScope;
  React.useEffect(() => { setAddingLayer(false); return () => { blankRequest.current = null; }; }, [blankScope]);
  const maskPreview = React.useRef(null), maskOverlay = React.useRef(null);
  const stampPreview = React.useRef(null), stampOverlay = React.useRef(null);
  const editOverlay = React.useRef(null), paintingRef = React.useRef(false); paintingRef.current = paintingEdit;
  const blocked = saving || addingLayer || creationActive || Boolean(canvasTool || editTarget || separationTarget || stampTarget || maskTarget);
  const editActivity = React.useRef(onEditActivityChange); editActivity.current = onEditActivityChange;
  React.useEffect(() => { editActivity.current?.(Boolean(addingLayer || creationActive || canvasTool || editTarget || separationTarget || stampTarget || maskTarget)); return () => editActivity.current?.(false); }, [Boolean(addingLayer || creationActive || canvasTool || editTarget || separationTarget || stampTarget || maskTarget)]);
  const propertiesId = React.useId();
  const [spaceHeld, setSpaceHeld] = React.useState(false);
  const spaceHeldRef = React.useRef(false);
  const sliderGesture = React.useRef(null);
  const nameGesture = React.useRef(null);
  const [renaming, setRenaming] = React.useState(false);
  const [fit, setFit] = React.useState(1), [compare, setCompare] = React.useState(false);
  const wipe = useComparisonWipe();
  const { split, wipeGesture, endWipe } = wipe;
  const [revision, setRevision] = React.useState(0);
  const current = React.useRef(layers); current.current = layers;
  const handActive = tool === "hand" || spaceHeld;
  const viewLeft = Math.min(0, canvasPreview?.x || 0), viewTop = Math.min(0, canvasPreview?.y || 0);
  const viewWidth = Math.max(source.width, canvasPreview ? canvasPreview.x + canvasPreview.width : 0) - viewLeft;
  const viewHeight = Math.max(source.height, canvasPreview ? canvasPreview.y + canvasPreview.height : 0) - viewTop;
  const imageViewport = useImagePreviewViewport({ stageRef: viewport, imageSize: { width: viewWidth * fit, height: viewHeight * fit }, enabled: true,
    sourceKey: `${source.id}:${source.width}:${source.height}`, canPan: handActive, isEditing: () => Boolean(gesture.current || wipeGesture.current || sliderGesture.current || paintingRef.current) });
  const zoom = imageViewport.view.scale;
  const scale = fit * zoom;
  const selectedLayers = layers.filter(layer => selected.includes(layer.id)), editable = editableRasterLayers(layers, selected, folders);
  const active = layers.find(layer => layer.id === selected.at(-1)), multiple = selectedLayers.length > 1;
  const curveLayer = !selectedFolder && !multiple && active && visible(active) && !locked(active) ? active : null;
  const curvesOpen = sidePanel === "curves" && Boolean(curveLayer) && !blocked;
  const resetImage = layerImages.current ? resetEditorLayerImage(active, layerImages.current) : null;
  const resetMaskConflict = Boolean(active?.maskUrl && resetImage?.text && (active.text?.width !== resetImage.text.width || active.text?.height !== resetImage.text.height));
  const imageResetDisabled = Boolean(selectedFolder) || multiple || !active || locked(active) || resetImage === active || resetMaskConflict;
  const comparisonLayer = layerImages.current && !selectedFolder && !multiple && active && visible(active) && layerImages.current.some(image => image.id === active.id) ? resetImage : null;
  const compareAvailable = !blocked && !transforming && (layerImages.current ? Boolean(comparisonLayer) : Boolean(source.sourceUrl));
  const comparing = compare && compareAvailable;
  React.useEffect(() => { endWipe(true); if (!compareAvailable) setCompare(false); }, [comparisonLayer?.id, compareAvailable, source.id]);
  const blendValues = new Set((editable.length ? editable : selectedLayers).map(rasterBlendMode));
  const selectionBlend = blendValues.size > 1 ? "mixed" : [...blendValues][0] || "normal";
  const separationBlockedReason = active && rasterBlendMode(active) !== "normal" ? "Set the layer blend mode to Normal before separating; apply blend modes to the resulting layers" : active?.maskUrl && active.maskEnabled !== false ? "Disable the layer mask before separating; the original mask is retained with its source" : "";
  const bounds = rasterSelectionBounds(layers, selected, folders);
  const lockScaleAspect = !creationTools || scaleLinked || editable.length !== 1;
  const transformSize = editable.length === 1 ? editable[0] : bounds;
  const selectionBox = editable.length === 1 ? editable[0] : gesture.current?.rotate ? { ...gesture.current.bounds, rotation: gesture.current.angle || 0 } : bounds;
  React.useEffect(() => { if (!embedded) dialog.current.showModal(); return () => { if (!embedded) dialog.current?.close(); }; }, [embedded]);
  const draftCallback = React.useRef(onDraftChange); draftCallback.current = onDraftChange;
  React.useEffect(() => { draftCallback.current?.(layers, changed, folders, source, layerImages.current); }, [layers, changed, folders, source]);
  React.useLayoutEffect(() => { history.current.present = snapshot(); }, [source, layers, folders, selected, selectedFolder]);
  React.useEffect(() => { if (selectedFolder && !folders.some(folder => folder.id === selectedFolder)) setSelectedFolder(""); }, [folders, selectedFolder]);
  React.useEffect(() => {
    const resize = () => { const box = viewport.current?.getBoundingClientRect(); if (box?.width && box?.height) setFit(Math.max(0.01, Math.min((box.width - 72) / viewWidth, (box.height - 72) / viewHeight))); };
    const observer = new ResizeObserver(resize); observer.observe(viewport.current); resize(); return () => observer.disconnect();
  }, [viewWidth, viewHeight]);
  function snapshot(nextLayers = current.current, nextFolders = folderRef.current, selection = { ids: selected, folderId: selectedFolder }, nextSource = source) {
    return editorHistorySnapshot(nextSource, nextLayers, nextFolders, selection.ids, selection.folderId);
  }
  function restore(next) {
    if (next.originals) layerImages.current = rememberEditorLayerImages(next.originals, layerImages.current);
    setSource(next.source); setLayers(next.layers); current.current = next.layers; setFolders(next.folders); folderRef.current = next.folders;
    setSelected(next.selected); setSelectedFolder(next.selectedFolder); setRevision(value => value + 1); setLocalError("");
  }
  function commit(next, before = current.current, applyingEdit = false, nextFolders = folderRef.current, selection, nextSource = source, replacements = []) {
    nextFolders = pruneRasterFolders(next, nextFolders);
    if (saving || ((blankRequest.current || creationActive || canvasTool || editTarget || separationTarget || stampTarget || maskTarget) && !applyingEdit) || (nextSource === source && sameRasterLayers(next, before) && sameRasterFolders(nextFolders, folderRef.current))) return false;
    try { validateLayerDocument({ ...nextSource, layers: next, folders: nextFolders }); }
    catch (error) { setLocalError(error.message); return false; }
    const after = snapshot(next, nextFolders, selection, nextSource);
    if (replacements.length) {
      const previous = { ...snapshot(before), originals: layerImages.current };
      after.originals = rememberEditorLayerImages(replacements, layerImages.current, next);
      history.current.record(previous, after);
    } else {
      if (layerImages.current) layerImages.current = rememberEditorLayerImages(layerImages.current, next);
      if (!sliderGesture.current && !nameGesture.current) history.current.record(snapshot(before), after);
    }
    restore(after);
    return true;
  }
  const patch = (id, values) => commit(current.current.map(layer => {
    if (layer.id !== id || locked(layer)) return layer;
    const next = { ...layer, ...values };
    next.x = Math.round(Math.max(-rasterLayerPositionLimit, Math.min(rasterLayerPositionLimit, next.x)));
    next.y = Math.round(Math.max(-rasterLayerPositionLimit, Math.min(rasterLayerPositionLimit, next.y)));
    next.width = Math.round(Math.max(1, Math.min(8192, next.width)));
    next.height = Math.round(Math.max(1, Math.min(8192, Math.floor(36000000 / next.width), next.height)));
    return next;
  }));
  const patchSelection = values => commit(current.current.map(layer => selected.includes(layer.id) && !locked(layer) ? { ...layer, ...values } : layer));
  function transformSelection(operation) {
    if (blocked || transforming || !editable.length) return;
    try { commit(operation({ ...source, layers: current.current, folders: folderRef.current })); setLocalError(""); }
    catch (error) { setLocalError(error.message); }
  }
  function select(event, id, keep = false) {
    if (blankRequest.current || creationActive || canvasTool || editTarget || separationTarget || stampTarget || maskTarget) return selected;
    setSelectedFolder("");
    const next = selectRasterLayers(current.current, selected, id, { toggle: event.shiftKey || event.metaKey || event.ctrlKey, keep });
    setSelected(next); return next;
  }
  function undo(redo = false) {
    if (saving || separating || blankRequest.current) return;
    if (curveDrag.current) { curveDrag.current.cancel(); return; }
    if (creationActive || canvasTool || editTarget || stampTarget || maskTarget) { toolHistory?.undo(redo); return; }
    if (separationTarget) return;
    end(); endSlider(); endName();
    const next = history.current.undo(redo); if (next) restore(next);
  }
  useEditorUndoScope(dialog, undo);
  const workspaceReady = React.useRef(onWorkspaceReady); workspaceReady.current = onWorkspaceReady;
  const canImport = !blocked && !transforming && !renaming && !nameGesture.current;
  const workspaceActions = React.useRef(null); workspaceActions.current = {
    getDocument: () => {
      if (blocked || transforming || gesture.current || sliderGesture.current || renaming || nameGesture.current) return null;
      return structuredClone({ ...source, layers: current.current, folders: folderRef.current });
    },
    replaceDocument: next => !blocked && commit(next.layers, current.current, false, next.folders || [], { ids: [next.layers.at(-1)?.id], folderId: "" }, next),
    appendSources: (images, bindings) => {
      if (blocked || transforming || gesture.current || sliderGesture.current || renaming || nameGesture.current) return null;
      const imported = importEditorSources({ ...source, layers: current.current, folders: folderRef.current }, bindings, images);
      const selection = imported.addedIds.length ? { ids: imported.addedIds, folderId: "" } : undefined;
      if (sameRasterLayers(imported.document.layers, current.current)) return imported;
      return commit(imported.document.layers, current.current, false, imported.document.folders || [], selection, source, imported.replacements) ? imported : null;
    }
  };
  React.useEffect(() => {
    workspaceReady.current?.({ canImport, getDocument: () => workspaceActions.current.getDocument(), replaceDocument: next => workspaceActions.current.replaceDocument(next), appendSources: (...args) => workspaceActions.current.appendSources(...args) });
    return () => workspaceReady.current?.(null);
  }, [canImport]);
  const close = async () => { if (!blocked && (persistentDraft || !changed || await ask({ title: "Discard layer edits?", message: "The original separation will be kept.", action: "Discard" }))) onClose(); };
  function begin(event, layer, resizing = "") {
    if (event.button !== 0 || blocked || comparing || tool === "hand" || spaceHeldRef.current || gesture.current || sliderGesture.current) return;
    event.stopPropagation(); event.preventDefault();
    dialog.current.focus({ preventScroll: true });
    // Image Editor drags belong to the existing selection. Only a click picks the artwork under the pointer.
    const editorMove = creationTools && !resizing;
    const toggle = event.shiftKey || event.metaKey || event.ctrlKey;
    const keepFolder = selectedFolder && selected.includes(layer?.id) && !toggle;
    const shiftDeselect = !resizing && event.shiftKey && !event.ctrlKey && !event.metaKey && selected.includes(layer.id);
    const clickSelection = !keepFolder && (editorMove || shiftDeselect)
      ? selectRasterLayers(current.current, selected, layer.id, { toggle, keep: true }) : null;
    const ids = resizing || keepFolder || clickSelection ? selected : select(event, layer.id, true);
    if (!editorMove && layer && (!ids.includes(layer.id) || locked(layer))) {
      if (shiftDeselect) select(event, layer.id, true);
      return;
    }
    const box = editorMove ? (editable.some(visible) ? bounds : null) : rasterSelectionBounds(current.current, ids, folders);
    if (!box && !clickSelection) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = artboard.current.getBoundingClientRect();
    const cx = box ? rect.left + (box.x + box.width / 2) * scale : 0, cy = box ? rect.top + (box.y + box.height / 2) * scale : 0;
    gesture.current = { ids, resize: resizing, rotate: resizing === "rotate", bounds: box, cx, cy, lockAspect: lockScaleAspect, clickSelection, dragged: false, axis: "",
      startAngle: Math.atan2(event.clientY - cy, event.clientX - cx),
      startX: event.clientX, startY: event.clientY, clientX: event.clientX, clientY: event.clientY, before: current.current, scale, element: event.currentTarget, pointerId: event.pointerId };
    setSnapGuides(null);
    setTransforming(true);
  }
  function move(event) {
    const g = gesture.current; if (!g || event.pointerId !== g.pointerId) return;
    if (event.type === "pointerup" && event.clientX === g.clientX && event.clientY === g.clientY) return;
    g.clientX = event.clientX; g.clientY = event.clientY;
    if ((!g.resize || g.rotate) && !g.dragged && Math.hypot(event.clientX - g.startX, event.clientY - g.startY) < 3) return;
    g.dragged = true;
    if (!g.bounds) return;
    const dx = (event.clientX - g.startX) / g.scale, dy = (event.clientY - g.startY) / g.scale;
    const constrained = constrainRasterDrag(dx, dy, event.shiftKey, g.axis); g.axis = constrained.axis;
    try {
      const document = { ...source, layers: g.before, folders };
      const degrees = (Math.atan2(event.clientY - g.cy, event.clientX - g.cx) - g.startAngle) * 180 / Math.PI;
      const snapped = !g.resize ? snapRasterDrag(g.bounds, source, constrained.dx, constrained.dy, g.scale, constrained.axis) : null;
      const next = g.rotate ? rotateRasterSelection(document, g.ids, degrees, event.shiftKey)
        : g.resize ? resizeRasterSelection(document, g.ids, g.resize, dx, dy, event.altKey, g.lockAspect || event.shiftKey && g.resize.length === 2) : translateRasterLayers(document, g.ids, snapped.dx, snapped.dy);
      if (g.rotate) g.angle = event.shiftKey ? Math.round(degrees / 15) * 15 : degrees;
      setSnapGuides(snapped?.guides || null);
      current.current = next; setLayers(next);
    } catch { /* Keep the last valid placement at document limits. */ }
  }
  function end(cancel = false) {
    const g = gesture.current; gesture.current = null; if (!g) return;
    if (g.element.hasPointerCapture(g.pointerId)) g.element.releasePointerCapture(g.pointerId);
    setTransforming(false);
    setSnapGuides(null);
    if (cancel) { current.current = g.before; setLayers(g.before); }
    else if (!g.dragged && g.clickSelection) { setSelected(g.clickSelection); setSelectedFolder(""); }
    else commit(current.current, g.before);
  }
  useEditorPointer(gesture, move, end);
  const updateGesture = React.useRef(move); updateGesture.current = move;
  React.useEffect(() => {
    const modifierChanged = event => {
      const g = gesture.current;
      if (!g || !g.dragged) return;
      const resizing = g.resize && !g.rotate;
      if (resizing ? !["Alt", "Shift"].includes(event.key) : event.key !== "Shift") return;
      event.preventDefault(); event.stopPropagation();
      updateGesture.current({ pointerId: g.pointerId, clientX: g.clientX, clientY: g.clientY,
        shiftKey: event.key === "Shift" ? event.type === "keydown" : event.shiftKey,
        altKey: event.key === "Alt" ? event.type === "keydown" : event.altKey });
    };
    window.addEventListener("keydown", modifierChanged, true); window.addEventListener("keyup", modifierChanged, true);
    return () => { window.removeEventListener("keydown", modifierChanged, true); window.removeEventListener("keyup", modifierChanged, true); };
  }, []);
  function beginSlider(event) {
    if (blocked || sliderGesture.current) return;
    sliderGesture.current = { before: current.current, element: event?.currentTarget, pointerId: event?.pointerId }; setTransforming(true);
    if (event?.pointerId !== undefined) event.currentTarget.setPointerCapture(event.pointerId);
  }
  function endSlider(cancel = false) {
    const g = sliderGesture.current; sliderGesture.current = null;
    if (!g) return;
    if (g.element?.hasPointerCapture(g.pointerId)) g.element.releasePointerCapture(g.pointerId);
    setTransforming(false);
    if (cancel) { current.current = g.before; setLayers(g.before); } else commit(current.current, g.before);
  }
  useEditorPointer(sliderGesture, null, endSlider);
  const sliderEvents = {
    onPointerDown: event => {
      if (event.button !== 0 || event.ctrlKey) return;
      beginSlider(event);
    },
    onBlur: () => endSlider(),
    onKeyDown: event => {
      if (event.key === "Escape" && sliderGesture.current) { event.stopPropagation(); event.preventDefault(); endSlider(true); }
      else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) beginSlider();
    },
    onKeyUp: event => { if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) endSlider(); }
  };
  function beginName(selection) { if (!blocked && !nameGesture.current) { nameGesture.current = snapshot(current.current, folderRef.current, selection); setRevision(value => value + 1); } }
  function endName(cancel = false) {
    const before = nameGesture.current; nameGesture.current = null; if (!before) return;
    if (cancel) restore(before); else { history.current.record(before, snapshot()); setRevision(value => value + 1); }
  }
  const nameEvents = selection => ({
    "data-editor-history-field": true, draggable: false,
    onFocus: () => { endLayerDrag(); setRenaming(true); setSelected(selection.ids); setSelectedFolder(selection.folderId); beginName(selection); },
    onBlur: () => { endName(); setRenaming(false); },
    onPointerDown: event => {
      event.stopPropagation();
      // Unfocused modifier-clicks select layers; a focused name keeps native text selection.
      if (event.currentTarget !== globalThis.document.activeElement && (event.shiftKey || event.metaKey || event.ctrlKey)) event.preventDefault();
    },
    onClick: event => { if (event.currentTarget === globalThis.document.activeElement) event.stopPropagation(); },
    onDoubleClick: event => event.stopPropagation(),
    onDragStart: event => event.stopPropagation(),
    onKeyDown: event => {
      if (event.isComposing || event.nativeEvent.isComposing) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); endName(true); event.currentTarget.blur(); }
      else if (event.key === "Enter") { event.preventDefault(); endName(); event.currentTarget.blur(); }
    }
  });
  React.useEffect(() => {
    const releaseSpace = event => {
      if ((event.code === "Space" || event.key === " ") && spaceHeldRef.current) {
        event.preventDefault(); event.stopPropagation();
        spaceHeldRef.current = false; setSpaceHeld(false); imageViewport.endPan();
      }
    };
    const cancel = () => { end(true); imageViewport.cancelPan(); endWipe(true); endSlider(true); endLayerDrag(); spaceHeldRef.current = false; setSpaceHeld(false); };
    const visibility = () => { if (globalThis.document.hidden) cancel(); };
    window.addEventListener("blur", cancel); window.addEventListener("keyup", releaseSpace, true); globalThis.document.addEventListener("visibilitychange", visibility);
    return () => { window.removeEventListener("blur", cancel); window.removeEventListener("keyup", releaseSpace, true); globalThis.document.removeEventListener("visibilitychange", visibility); endWipe(); };
  }, []);
  const remove = () => { if (editable.length && editable.length < layers.length) commit(layers.filter(layer => !selected.includes(layer.id) || locked(layer))); };
  const duplicate = () => {
    if (selectedFolder) {
      const next = duplicateRasterFolder(stackDocument, selectedFolder, () => crypto.randomUUID());
      commitFolder(next, { ids: next.selectedIds, folderId: next.selectedFolderId });
      return;
    }
    try { const next = duplicateRasterSelection(stackDocument, selected, () => crypto.randomUUID()); commit(next.layers, current.current, false, folders, { ids: next.selectedIds, folderId: "" }); setLocalError(""); }
    catch (error) { setLocalError(error.message); }
  };
  const translate = (dx, dy) => commit(translateRasterLayers(stackDocument, selected, dx, dy));
  async function addBlankLayer() {
    if (blocked || transforming || blankRequest.current || gesture.current || sliderGesture.current) return;
    endName();
    const request = {}; blankRequest.current = request; setAddingLayer(true); setLocalError("");
    const valid = () => blankRequest.current === request && blankOwner.current === blankScope;
    let canvas;
    try {
      const before = { ...source, layers: current.current, folders: folderRef.current }, id = crypto.randomUUID();
      // Validate placement and render budgets before allocating or writing the blank asset.
      const next = insertBlankRasterLayer(before, { id, url: before.layers[0].url, selectedIds: selected, folderId: selectedFolder });
      canvas = globalThis.document.createElement("canvas"); canvas.width = source.width; canvas.height = source.height;
      const blob = await canvasPng(canvas);
      if (!valid()) return;
      const form = new FormData(); form.append("asset", blob, `blank-layer-${id}.png`); appendWorkflowContextFormFields(form, workflowContext);
      const { response, data } = await nodeApi.uploadAsset(form, "Create blank layer");
      if (!valid()) return;
      if (!response.ok || !managedLayerUrl(data?.asset?.localUrl)) throw new Error(data?.error || "Could not save the blank layer. Existing layers are unchanged.");
      if (!sameRasterLayers(current.current, before.layers) || !sameRasterFolders(folderRef.current, before.folders)) throw new Error("The document changed. Add the blank layer again.");
      const nextLayers = next.layers.map(layer => layer.id === id ? { ...layer, url: data.asset.localUrl } : layer);
      if (!commit(nextLayers, current.current, true, next.folders || [], { ids: [id], folderId: "" })) throw new Error("Could not add the blank layer. Existing layers are unchanged.");
      endWipe(); setCompare(false); setTool("move");
    } catch (failure) { if (valid()) setLocalError(failure.message || "Could not create the blank layer."); }
    finally { if (canvas) canvas.width = canvas.height = 1; if (valid()) { blankRequest.current = null; setAddingLayer(false); } }
  }
  function commitFolder(next, selection) {
    if (blocked || transforming) return false;
    return commit(next.layers, current.current, false, next.folders || [], selection);
  }
  const group = () => {
    const id = crypto.randomUUID();
    commitFolder(groupRasterLayers(stackDocument, selected, id), { ids: selected, folderId: id });
  };
  const ungroup = () => { if (selectedFolder) commitFolder(ungroupRasterFolder(stackDocument, selectedFolder)); };
  const patchFolder = (id, values) => commitFolder({ ...stackDocument, folders: folders.map(folder => folder.id === id ? { ...folder, ...values } : folder) });
  function selectFolder(event, folder) {
    if (blocked || transforming) return;
    const ids = rasterFolderMembers(layers, folders, folder.id).map(layer => layer.id);
    const toggle = event.shiftKey || event.metaKey || event.ctrlKey;
    setSelected(toggle ? (ids.every(id => selected.includes(id)) ? selected.filter(id => !ids.includes(id)) : [...selected.filter(id => !ids.includes(id)), ...ids]) : ids);
    setSelectedFolder(toggle ? "" : folder.id);
    if (!event.target.closest("input,button")) dialog.current.focus({ preventScroll: true });
  }
  function drop(event, targetId, intoFolder = false) {
    event.preventDefault(); event.stopPropagation();
    const moving = dragged.current; endLayerDrag();
    if (!moving || blocked || transforming) return;
    const next = intoFolder && !moving.folderId ? moveRasterLayersToFolder(stackDocument, moving.ids, targetId)
      : reorderRasterStack(stackDocument, moving.ids, targetId, moving.folderId);
    commitFolder(next);
  }
  function endLayerDrag() { dragged.current = null; setDraggingLayer(false); setRootDropMarker(""); }
  function rootDragOver(event, marker) {
    if (blocked || transforming || !dragged.current) return;
    event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = "move"; setRootDropMarker(marker);
  }
  function dropAtRoot(event, placement) {
    event.preventDefault(); event.stopPropagation();
    const moving = dragged.current; endLayerDrag();
    if (!moving || blocked || transforming) return;
    commitFolder(moveRasterStackToRoot(stackDocument, moving.ids, { ...placement, folderId: moving.folderId }), { ids: moving.ids, folderId: moving.folderId || "" });
  }
  const rootDropZone = (anchorId = "", name = "") => {
    const marker = anchorId || "bottom";
    return <div role="separator" aria-label={anchorId ? `Main layers above ${name}` : "Main layers bottom"} title="Move to main layers" className={`layers-root-drop ${rootDropMarker === marker ? "active" : ""}`}
      onDragOver={event => rootDragOver(event, marker)} onDragLeave={() => setRootDropMarker("")}
      onDrop={event => dropAtRoot(event, { edge: anchorId ? "above" : "bottom", anchorId })} />;
  };
  const reset = () => {
    if (layerImages.current) {
      if (blocked || transforming || imageResetDisabled) return;
      commit(current.current.map(layer => layer.id === active.id ? resetImage : layer));
      return;
    }
    if (!originalSeparation || blocked || transforming) return;
    commit(originalSeparation.layers.map(layer => ({ ...layer })), current.current, false, originalSeparation.folders || [], { ids: [originalSeparation.layers.at(-1)?.id], folderId: "" });
  };
  const discardEdit = () => { setEditTarget(null); setEditPreview(null); setMoveReady(false); setLocalError(""); dialog.current?.focus({ preventScroll: true }); };
  const allowRasterize = () => ask({ kind: "warning", title: "Rasterize text?", action: "Continue",
    message: "Applying this tool turns the text into pixels. Undo restores editable text." });
  async function openPaint(mode) {
    if (blocked || transforming || !active || !visible(active) || locked(active) || (active?.text && !await allowRasterize())) return;
    endWipe(); setCompare(false); setTool("move"); setPropertiesOpen(false); setLocalError(""); setPaintTarget({ layer: { ...active }, mode });
  }
  function closeCreation() { setPaintTarget(null); setPaintReady(false); setTextTarget(null); setTextPreview(null); setLocalError(""); dialog.current?.focus({ preventScroll: true }); }
  function applyPaint(url) {
    const target = paintTarget.layer, present = current.current.find(layer => layer.id === target.id);
    if (!present || locked(present) || !sameRasterLayers([present], [target]) || !managedLayerUrl(url)) throw new Error("This layer changed. Reopen the paint tool before applying.");
    const { adjustments, text, ...original } = present;
    if (!commit(current.current.map(layer => layer.id === target.id ? { ...original, url } : layer), current.current, true)) throw new Error("Could not apply the paint. Your changes are still available.");
    closeCreation();
  }
  function openText(layer = null) {
    if (!creationTools || blocked || transforming || layer && (locked(layer) || !visible(layer) || layer.maskUrl)) return;
    endWipe(); setCompare(false); setTool("move"); setPropertiesOpen(false); setLocalError(""); setTextTarget({ layer: layer ? { ...layer } : null });
  }
  function applyText({ url, text }) {
    if (!managedLayerUrl(url)) throw new Error("The text image could not be saved.");
    const target = textTarget.layer, before = { ...source, layers: current.current, folders: folderRef.current };
    if (target && !sameRasterLayers([target], [before.layers.find(layer => layer.id === target.id) || {}])) throw new Error("This text layer changed. Reopen the Text tool.");
    const id = target?.id || crypto.randomUUID();
    const next = target ? before : insertBlankRasterLayer(before, { id, url });
    next.layers = next.layers.map(layer => layer.id === id ? { ...layer, url, text, ...textLayerPlacement(text, target, source), name: target?.name || text.content.trim().split("\n")[0].slice(0, 100) } : layer);
    if (!commit(next.layers, current.current, true, next.folders || [], { ids: [id], folderId: "" })) throw new Error("Could not apply text. Check its dimensions; your draft is still available.");
    closeCreation();
  }
  function openMask(layer) {
    if (blocked || transforming || !visible(layer) || locked(layer)) return;
    endWipe(); setCompare(false); setTool("move"); setPropertiesOpen(false); setLocalError(""); setSelected([layer.id]); setSelectedFolder(""); setMaskTarget({ ...layer });
  }
  const discardMask = () => { setMaskTarget(null); setMaskReady(false); setLocalError(""); dialog.current?.focus({ preventScroll: true }); };
  function applyMask(values) {
    const target = current.current.find(layer => layer.id === maskTarget.id);
    if (!target || locked(target) || !sameRasterLayers([target], [maskTarget])) throw new Error("This layer changed. Reopen mask tools before applying.");
    if (values && !managedLayerUrl(values.maskUrl)) throw new Error("The mask could not be saved. Your original layer is unchanged.");
    const { maskUrl, maskEnabled, ...original } = target;
    const next = { ...original, ...(values || {}) };
    if (sameRasterLayers([target], [next])) return target;
    if (!commit(current.current.map(layer => layer.id === target.id ? next : layer), current.current, true)) throw new Error("Could not apply the mask. Check the document size limit; your mask is still available.");
    return next;
  }
  function extractObjects(values) {
    const target = current.current.find(layer => layer.id === maskTarget.id);
    if (!target || locked(target) || !sameRasterLayers([target], [maskTarget]) || !managedLayerUrl(values?.maskUrl)) throw new Error("This layer changed. Reopen Object Select before extracting.");
    // Share the immutable source pixels and appearance; only the new layer receives the selection mask.
    const { text, ...pixels } = target;
    const copy = { ...pixels, ...values, id: crypto.randomUUID(), name: `${target.name} objects`.slice(0, 100), locked: false };
    const index = current.current.findIndex(layer => layer.id === target.id), next = [...current.current]; next.splice(index + 1, 0, copy);
    if (!commit(next, current.current, true, folderRef.current, { ids: [copy.id], folderId: "" })) throw new Error("Could not extract the objects. The original layer is unchanged.");
  }
  const applyEdit = result => {
    try { if (commit(applyRasterLayerEdit(current.current, editTarget, result), current.current, true)) discardEdit(); }
    catch (error) { setLocalError(error.message); }
  };
  const applyMove = result => {
    const present = current.current.find(layer => layer.id === editTarget.id);
    if (!present || locked(present)) throw new Error("This layer is locked or no longer available. The original is unchanged.");
    if (!commit(applyObjectMove(current.current, editTarget, result), current.current, true)) throw new Error("Could not apply the move. The result is still available.");
    discardEdit();
  };
  const discardStamp = () => { setStampTarget(null); setStampReady(false); setLocalError(""); dialog.current?.focus({ preventScroll: true }); };
  const applyStamp = url => {
    if (!commit(applyCloneStamp(current.current, stampTarget, url), current.current, true)) throw new Error("Could not apply the stamp. Your strokes are still available.");
    discardStamp();
  };
  const applySeparation = result => {
    const id = `separated-${result.id}`;
    const next = insertLayerSeparation({ ...source, layers: current.current, folders: folderRef.current }, separationTarget, result, id);
    if (!commit(next.layers, current.current, true, next.folders, { ids: next.layers.filter(layer => layer.folderId === id).map(layer => layer.id), folderId: id })) return false;
    setLocalError(""); return true;
  };
  function patchAdjustment(key, value) {
    commit(current.current.map(layer => selected.includes(layer.id) && !locked(layer)
      ? { ...layer, adjustments: { ...layer.adjustments, [key]: value } } : layer));
  }
  const renderLayer = (layer, depth = 0) => <div role="listitem" key={layer.id} data-layer-id={layer.id} style={{ marginLeft: depth * 12 }} className={`layers-list-row ${layer.maskUrl ? "has-mask" : ""} ${layer.folderId ? "layers-folder-child" : ""} ${selected.includes(layer.id) ? "selected" : ""}`} onClick={event => { select(event, layer.id); if (event.shiftKey || event.metaKey || event.ctrlKey || !event.target.closest("input,button")) dialog.current.focus({ preventScroll: true }); }} onDoubleClick={event => { if (layer.text && !event.target.closest("input,button")) openText(layer); }}
    draggable={!blocked && !transforming && !renaming && !locked(layer)} onDragStart={event => {
      if (renaming || nameGesture.current || event.target.closest("input,button")) { event.preventDefault(); return; }
      const ids = selectRasterLayers(layers, selected, layer.id, { keep: true });
      dragged.current = { ids, folderId: "" }; setDraggingLayer(true); setSelected(ids); setSelectedFolder(""); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", ids.join(","));
    }} onDragOver={event => { setRootDropMarker(""); if (!blocked && dragged.current && !locked(layer)) { event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = "move"; } }} onDrop={event => drop(event, layer.id)} onDragEnd={endLayerDrag}>
    <GripVertical size={13} className="layers-grip" /><RasterLayerImage layer={layer} src={layer.url} alt="" draggable={false} />
    {layer.maskUrl && <button type="button" className={`layers-mask-thumbnail ${layer.maskEnabled === false ? "disabled-mask" : ""}`} aria-label={`Edit mask for ${layer.name}`} title="Edit mask; Shift-click to enable or disable" disabled={blocked || transforming || locked(layer) || !visible(layer)} onClick={event => { event.stopPropagation(); if (event.shiftKey) patch(layer.id, { maskEnabled: layer.maskEnabled === false }); else openMask(layer); }}><img src={layer.maskUrl} alt="" draggable={false} /></button>}
    <input {...nameEvents({ ids: [layer.id], folderId: "" })} aria-label={`Name ${layer.name}`} value={layer.name} disabled={blocked || locked(layer)} maxLength={100} onChange={event => { beginName(); patch(layer.id, { name: event.target.value }); }} />
    <Icon title={`${layer.visible ? "Hide" : "Show"} ${layer.name}`} disabled={blocked || locked(layer)} onClick={event => { event.stopPropagation(); patch(layer.id, { visible: !layer.visible }); }}>{layer.visible ? <Eye size={16} /> : <EyeOff size={16} />}</Icon>
    <Icon title={`${layer.locked ? "Unlock" : "Lock"} ${layer.name}`} disabled={blocked || rasterLayerLocked({ folderId: layer.folderId }, folders)} onClick={event => { event.stopPropagation(); commit(layers.map(item => item.id === layer.id ? { ...item, locked: !item.locked } : item)); }}>{locked(layer) ? <Lock size={15} /> : <Unlock size={15} />}</Icon>
  </div>;
  const renderEntries = (parentId = "", depth = 0) => rasterStackEntries(layers, folders, parentId).reverse().map(entry => <React.Fragment key={entry.layer?.id || entry.folder.id}>
    {!parentId && rootDropZone(entry.layer?.id || entry.folder.id, entry.layer?.name || entry.folder.name)}
    {entry.layer ? renderLayer(entry.layer, depth) : <>
    <div role="listitem" className={`layers-folder-row ${selectedFolder === entry.folder.id ? "selected" : ""}`} style={{ marginLeft: depth * 12 }} data-folder-id={entry.folder.id} onClick={event => selectFolder(event, entry.folder)}
      draggable={!blocked && !transforming && !renaming && entry.layers.every(layer => !locked(layer))}
      onDragStart={event => { if (renaming || nameGesture.current || event.target.closest("input,button")) { event.preventDefault(); return; } const ids = entry.layers.map(layer => layer.id); dragged.current = { ids, folderId: entry.folder.id }; setDraggingLayer(true); setSelected(ids); setSelectedFolder(entry.folder.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", entry.folder.id); }}
      onDragOver={event => { setRootDropMarker(""); if (!blocked && dragged.current && !rasterLayerLocked({ folderId: entry.folder.id }, folders)) { event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = "move"; } }} onDrop={event => drop(event, entry.folder.id, true)} onDragEnd={endLayerDrag}>
      <Icon title={`${entry.folder.collapsed ? "Expand" : "Collapse"} ${entry.folder.name}`} aria-expanded={!entry.folder.collapsed} disabled={blocked || transforming} onClick={event => { event.stopPropagation(); patchFolder(entry.folder.id, { collapsed: !entry.folder.collapsed }); }}>{entry.folder.collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}</Icon>
      <Folder size={18} className="layers-folder-symbol" /><input {...nameEvents({ ids: entry.layers.map(layer => layer.id), folderId: entry.folder.id })} aria-label={`Folder name ${entry.folder.name}`} value={entry.folder.name} maxLength={100} disabled={blocked || rasterLayerLocked({ folderId: entry.folder.id }, folders)} onChange={event => { beginName(); patchFolder(entry.folder.id, { name: event.target.value }); }} />
      <Icon title={`${entry.folder.visible ? "Hide" : "Show"} folder ${entry.folder.name}`} disabled={blocked || transforming || rasterLayerLocked({ folderId: entry.folder.id }, folders)} onClick={event => { event.stopPropagation(); patchFolder(entry.folder.id, { visible: !entry.folder.visible }); }}>{entry.folder.visible ? <Eye size={16} /> : <EyeOff size={16} />}</Icon>
      <Icon title={`${entry.folder.locked ? "Unlock" : "Lock"} folder ${entry.folder.name}`} disabled={blocked || transforming || rasterLayerLocked({ folderId: entry.folder.parentId }, folders)} onClick={event => { event.stopPropagation(); patchFolder(entry.folder.id, { locked: !entry.folder.locked }); }}>{entry.folder.locked ? <Lock size={16} /> : <Unlock size={16} />}</Icon>
    </div>{!entry.folder.collapsed && renderEntries(entry.folder.id, depth + 1)}</>}
  </React.Fragment>);
  const Container = embedded ? "section" : "dialog";
  const extensions = { document: stackDocument, selectedIds: selected, disabled: blocked || transforming, applyDocument: next => {
    const added = next.layers.filter(layer => !current.current.some(existing => existing.id === layer.id)).map(layer => layer.id);
    return commit(next.layers, current.current, true, next.folders || [], added.length ? { ids: added, folderId: "" } : undefined);
  } };
  const toolActive = creationActive || Boolean(canvasTool || editTarget || stampTarget || maskTarget);
  const historyBlocked = saving || addingLayer || Boolean(separationTarget);
  const canUndo = !historyBlocked && (toolActive ? toolHistory?.canUndo : history.current.past.length || transforming || nameGesture.current);
  const canRedo = !historyBlocked && (toolActive ? toolHistory?.canRedo : history.current.future.length);
  const content = <Container data-editor-history-root className={`image-layers-dialog ${embedded ? "ies-layer-workspace" : ""}`} ref={dialog} tabIndex={-1} aria-label="Edit Layers" onCancel={event => { event.preventDefault(); if (canvasTool) canvasController.current?.cancel(); else if (wipeGesture.current) endWipe(true); else if (gesture.current) end(true); else if (!imageViewport.cancelPan()) close(); }}
    onKeyDownCapture={event => {
      if (event.target.closest(".newt-confirmation, .node-actions-menu")) return;
      if ((event.code !== "Space" && event.key !== " ") || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,textarea,select,summary,.raster-layer-edit button,.raster-paint-panel button,.raster-text-panel button,.raster-canvas-panel button,.layers-transform-panel button,.layers-curves-panel button,[contenteditable="true"],[role="textbox"],.layers-adjustments-toggle')) return;
      event.preventDefault(); event.stopPropagation();
      if (!gesture.current && !wipeGesture.current && !sliderGesture.current && !paintingRef.current) { spaceHeldRef.current = true; setSpaceHeld(true); }
    }}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) { spaceHeldRef.current = false; setSpaceHeld(false); imageViewport.cancelPan(); } }}
    onPointerDown={event => event.stopPropagation()} onKeyDown={event => {
      event.stopPropagation();
      if (curveDrag.current) {
        if (event.key === "Escape") { event.preventDefault(); curveDrag.current.cancel(); }
        return;
      }
      if (event.isComposing) return;
      if (canvasTool) {
        if (event.key === "Escape") { event.preventDefault(); if (!imageViewport.cancelPan()) canvasController.current?.cancel(); }
        else if (event.key === "Enter" && !event.target.closest("button,input,select")) { event.preventDefault(); canvasController.current?.apply(); }
        return;
      }
      if (addingLayer || creationActive || editTarget || separationTarget || stampTarget || maskTarget) return;
      if (event.key === "Escape" && gesture.current) { event.preventDefault(); end(true); return; }
      if (gesture.current) return;
      if (event.key === "Escape" && imageViewport.cancelPan()) { event.preventDefault(); return; }
      if (event.key === "Escape" && curvesOpen) { event.preventDefault(); setSidePanel(""); return; }
      if (event.key === "Escape" && embedded) { event.preventDefault(); onClose?.(); return; }
      if (/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable) return;
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "i") {
        event.preventDefault();
        if (!event.repeat && !blocked && !transforming && !comparing && !imageViewport.panning && !sliderGesture.current && !nameGesture.current && !selectedFolder && !multiple && active && !locked(active))
          commit(current.current.map(layer => layer.id === active.id ? toggleRasterInvert(layer) : layer));
        return;
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey && ["+", "=", "-", "0"].includes(event.key)) { event.preventDefault(); event.key === "0" ? imageViewport.reset() : imageViewport.zoom(event.key === "-" ? 1 / 1.2 : 1.2); return; }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") { event.preventDefault(); if (!saving) duplicate(); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "g") { event.preventDefault(); event.shiftKey ? ungroup() : group(); }
      else if (!event.ctrlKey && !event.metaKey && !event.altKey && ["v", "h"].includes(event.key.toLowerCase())) { event.preventDefault(); setTool(event.key.toLowerCase() === "h" ? "hand" : "move"); }
      else if (["Delete", "Backspace"].includes(event.key)) { event.preventDefault(); if (!saving) remove(); }
      else if (event.key.startsWith("Arrow") && editable.length && !saving && !comparing) { event.preventDefault(); const n = event.shiftKey ? 10 : 1; translate(event.key === "ArrowRight" ? n : event.key === "ArrowLeft" ? -n : 0, event.key === "ArrowDown" ? n : event.key === "ArrowUp" ? -n : 0); }
    }}>
    {confirmation}
    <header>{!embedded && <strong>Edit Layers</strong>}<div className="layers-actions">
      <button type="button" title="Edit one visible, unlocked layer with AI while preserving its transparency" disabled={blocked || transforming || Boolean(selectedFolder) || multiple || !active || !visible(active) || locked(active)} onClick={async () => { if (active.text && !await allowRasterize()) return; endWipe(); setCompare(false); setTool("move"); setPropertiesOpen(false); setLocalError(""); setEditMode("edit"); setEditTarget({ ...active }); }}><Pencil size={17} />AI Edit Layer</button>
      <button type="button" className="layers-separate-action" title={separationBlockedReason || "Separate into a new folder; keep the original hidden and locked underneath"} disabled={blocked || transforming || Boolean(selectedFolder) || multiple || !active || !visible(active) || locked(active) || Boolean(separationBlockedReason)} onClick={() => { endWipe(); setCompare(false); setPropertiesOpen(false); setLocalError(""); setSeparationBaseline(stackDocument); setSeparationTarget({ ...active }); }}><Layers size={17} />Separate Layer</button>
      <Icon title="Move tool (V); hold Shift to constrain horizontal or vertical movement" aria-label="Move tool (V)" aria-pressed={!handActive && !canvasTool && !stampTarget && !maskTarget && !creationActive && !objectMoveActive} disabled={creationActive || Boolean(canvasTool || stampTarget || maskTarget || objectMoveActive)} onClick={() => setTool("move")}><Move size={18} /></Icon>
      <Icon title="Hand tool (H); hold Space to pan temporarily" aria-label="Hand tool (H)" aria-pressed={handActive} onClick={() => setTool("hand")}><Hand size={18} /></Icon>
      {creationTools && <Icon title="Transform" aria-expanded={transformOpen && !blocked} aria-controls={transformId} aria-pressed={transformOpen && !blocked} disabled={blocked || transforming} onClick={() => { setSidePanel(transformOpen ? "" : "transform"); setTool("move"); setCompare(false); }}><Scaling size={18} /></Icon>}
      {creationTools && <Icon title="Curves" aria-expanded={curvesOpen} aria-controls={curvesId} aria-pressed={curvesOpen}
        disabled={blocked || transforming || !curveLayer} onClick={() => {
          setSidePanel(curvesOpen ? "" : "curves");
          setPropertiesOpen(false);
        }}><ChartSpline size={18} /></Icon>}
      {creationTools && [["crop", "Crop", Crop], ["size", "Canvas Size", Scan]].map(([mode, title, ToolIcon]) => <Icon key={mode} title={title} aria-pressed={canvasTool === mode && !handActive} disabled={canvasTool === mode ? false : blocked || transforming || renaming} onClick={() => {
        if (canvasTool === mode) { setTool("move"); return; }
        endWipe(); setCompare(false); setTool("move"); setPropertiesOpen(false); setLocalError(""); setCanvasTool(mode);
      }}><ToolIcon size={18} /></Icon>)}
      <Icon title="Clone Stamp; Option/Alt-click to sample" aria-label="Clone Stamp" aria-pressed={Boolean(stampTarget) && !handActive} disabled={stampTarget ? false : blocked || transforming || Boolean(selectedFolder) || multiple || !active || !visible(active) || locked(active)} onClick={async () => { if (!stampTarget && active.text && !await allowRasterize()) return; endWipe(); setCompare(false); setTool("move"); setPropertiesOpen(false); setLocalError(""); if (!stampTarget) setStampTarget({ ...active }); }}><Stamp size={18} /></Icon>
      {creationTools && <>
        {[["bucket", "Paint Bucket", PaintBucket], ["gradient", "Gradient", Square]].map(([mode, title, IconImage]) => <Icon key={mode} title={title} aria-pressed={paintTarget?.mode === mode && !handActive} disabled={paintTarget?.mode === mode ? false : blocked || transforming || Boolean(selectedFolder) || multiple || !active || !visible(active) || locked(active)} onClick={() => { if (paintTarget?.mode === mode) setTool("move"); else openPaint(mode); }}><IconImage size={18} className={mode === "gradient" ? "layers-gradient-icon" : undefined} /></Icon>)}
        <Icon title={active?.text && active.maskUrl ? "Remove this text layer's mask before changing its text" : "Text: add a text layer or edit the selected text"} aria-label="Text" aria-pressed={Boolean(textTarget)} disabled={blocked || transforming || (active?.text && !multiple && !selectedFolder ? Boolean(active.maskUrl) || locked(active) || !visible(active) : layers.length >= 24)} onClick={() => openText(!multiple && !selectedFolder && active?.text ? active : null)}><Type size={18} /></Icon>
      </>}
      <Icon title="Layer Mask" aria-pressed={Boolean(maskTarget) && !handActive} disabled={maskTarget ? false : blocked || transforming || Boolean(selectedFolder) || multiple || !active || !visible(active) || locked(active)} onClick={() => { if (maskTarget) setTool("move"); else openMask(active); }}><span className="layers-mask-icon" aria-hidden="true" /></Icon>
      <Icon title="Move Object: relocate a detected object with AI" aria-label="Move Object" aria-pressed={objectMoveActive && !handActive} disabled={objectMoveActive ? false : blocked || transforming || Boolean(selectedFolder) || multiple || !active || !visible(active) || locked(active)} onClick={async () => {
        if (objectMoveActive) { setTool("move"); return; }
        if (active.text && !await allowRasterize()) return;
        endWipe(); setCompare(false); setTool("move"); setPropertiesOpen(false); setLocalError(""); setEditMode("move-object"); setEditTarget({ ...active });
      }}><MoveRight size={18} /></Icon>
      {showHistoryAndZoomButtons && <>
        <Icon title="Undo (Command/Ctrl Z)" disabled={!canUndo} onClick={() => undo()}><Undo2 size={18} /></Icon>
        <Icon title="Redo (Command/Ctrl Shift Z)" disabled={!canRedo} onClick={() => undo(true)}><Redo2 size={18} /></Icon>
      </>}
      {!layerImages.current && <Icon title="Reset to original layers" disabled={blocked || transforming || !originalSeparation || (sameRasterLayers(layers, originalSeparation.layers) && sameRasterFolders(folders, originalSeparation.folders))} onClick={reset}><RotateCcw size={18} /></Icon>}
      <Icon title="Center layer horizontally" disabled={blocked || transforming || !bounds} onClick={() => translate(Math.round((source.width - bounds.width) / 2) - bounds.x, 0)}><AlignHorizontalJustifyCenter size={18} /></Icon>
      <Icon title="Center layer vertically" disabled={blocked || transforming || !bounds} onClick={() => translate(0, Math.round((source.height - bounds.height) / 2) - bounds.y)}><AlignVerticalJustifyCenter size={18} /></Icon>
      {showHistoryAndZoomButtons && <>
        <Icon title="Zoom out" disabled={zoom <= 1} onClick={() => imageViewport.zoom(1 / 1.2)}><ZoomOut size={18} /></Icon>
        <Icon title="Zoom in" disabled={zoom >= 8} onClick={() => imageViewport.zoom(1.2)}><ZoomIn size={18} /></Icon>
      </>}
      <Icon title={layerImages.current ? "Compare selected layer: original pixels and adjustments, with current placement and mask" : "Compare original image"} aria-label={layerImages.current ? "Compare selected layer" : "Compare original image"} aria-pressed={comparing} disabled={!compareAvailable} onClick={() => { endWipe(); setCompare(!compare); }}><ScanEye size={18} /></Icon>
      {typeof toolbarActions === "function" ? toolbarActions(extensions) : toolbarActions}
      {onExportPsd && <button type="button" title="Export the current edits as editable Photoshop layers" disabled={blocked || exportPending || transforming} onClick={() => onExportPsd(stackDocument)}>{exporting ? <LoaderCircle className="layers-export-spinner" size={17} /> : <Download size={17} />}Export PSD</button>}
      {onSave && <button type="button" className="layers-save" disabled={blocked || transforming} onClick={() => onSave({ ...stackDocument, name: "Edited" })}><Save size={17} />{saving && !exporting ? "Saving..." : "Save Version"}</button>}
      {layerImages.current && <Icon aria-label="Reset Layer Image" title={resetMaskConflict ? "Remove this layer's mask before restoring its original text pixels" : "Reset Layer Image: restore original pixels and image adjustments; keep placement and mask"} disabled={blocked || transforming || imageResetDisabled} onClick={reset}><RotateCcw size={18} /></Icon>}
      {!embedded && <Icon title="Close layer editor" disabled={blocked} onClick={close}><X size={20} /></Icon>}
    </div></header>
    <div className="layers-editor-grid">
      <div ref={viewport} className={`layers-viewport ${handActive ? "layers-hand" : ""} ${imageViewport.panning ? "layers-panning" : ""}`} tabIndex={0} aria-label="Layers image viewport" data-image-viewport="" {...imageViewport.handlers}>
        <div className="layers-artboard-space">
          {/* Center in layout: fractional transform origins can expose a checkerboard fringe on opaque images. */}
          <div ref={artboard} className={`layers-artboard ${comparing ? "layers-comparing" : ""} ${canvasTool ? "layers-canvas-editing" : ""} ${canvasPreview ? "layers-canvas-preview" : ""}`} data-revision={revision} style={{ width: source.width * scale, height: source.height * scale,
            left: `calc(50% + ${imageViewport.view.x - (viewLeft + viewWidth / 2) * scale}px)`, top: `calc(50% + ${imageViewport.view.y - (viewTop + viewHeight / 2) * scale}px)` }}>
            {canvasPreview && <div className="raster-canvas-expansion" style={{ left: canvasPreview.x * scale, top: canvasPreview.y * scale, width: canvasPreview.width * scale, height: canvasPreview.height * scale }} />}
            <div className="layers-artboard-content" style={canvasPreview ? { overflow: "visible", clipPath: `inset(${canvasPreview.y * scale}px ${(source.width - canvasPreview.x - canvasPreview.width) * scale}px ${(source.height - canvasPreview.y - canvasPreview.height) * scale}px ${canvasPreview.x * scale}px)` } : undefined}>{layers.filter(visible).map(original => {
              const layer = textTarget?.layer?.id === original.id && textPreview ? { ...original, ...textPreview.layer, url: textPreview.url } : original;
              const displayLayer = canvasPreview ? { ...layer, x: layer.x - canvasPreview.x, y: layer.y - canvasPreview.y } : layer;
              return <div key={layer.id} className={`layers-object ${selected.includes(layer.id) ? "selected" : ""} ${locked(layer) ? "locked" : ""}`}
              style={{ left: layer.x * scale, top: layer.y * scale, width: layer.width * scale, height: layer.height * scale, transform: rasterLayerTransform(layer), mixBlendMode: rasterBlendMode(layer) }}
              aria-label={layer.name} data-layer-id={layer.id} onPointerDown={event => begin(event, layer)} onPointerMove={move}>
              <RasterLayerImage canvasSize={canvasPreview || source} layer={editTarget?.id === layer.id && editPreview ? { ...displayLayer, adjustments: undefined } : displayLayer} src={editTarget?.id === layer.id && editPreview ? editPreview.url : layer.url} style={{ ...layerMaskStyle(layer), opacity: layer.opacity, visibility: stampTarget?.id === layer.id && stampReady || maskTarget?.id === layer.id && maskReady || paintTarget?.layer.id === layer.id && paintReady || objectMoveActive && editTarget.id === layer.id && moveReady ? "hidden" : undefined }} alt="" draggable={false} />
              {objectMoveActive && editTarget.id === layer.id && <div ref={objectMovePreview} className="raster-stamp-preview-host" style={{ opacity: layer.opacity }} />}
              {stampTarget?.id === layer.id && <div ref={stampPreview} className="raster-stamp-preview-host" style={{ ...layerMaskStyle(layer), opacity: layer.opacity }} />}
              {maskTarget?.id === layer.id && <div ref={maskPreview} className="raster-stamp-preview-host" style={{ opacity: layer.opacity }} />}
              {paintTarget?.layer.id === layer.id && <div ref={paintPreview} className="raster-stamp-preview-host" style={{ ...layerMaskStyle(layer), opacity: layer.opacity }} />}
            </div>; })}
            {textTarget && !textTarget.layer && textPreview && <div className="layers-object" style={{ left: textPreview.layer.x * scale, top: textPreview.layer.y * scale, width: textPreview.layer.width * scale, height: textPreview.layer.height * scale, pointerEvents: "none" }}><img src={textPreview.url} alt="Text preview" /></div>}</div>
            {editTarget && <div ref={editOverlay} className="raster-edit-overlay" style={{ left: editTarget.x * scale, top: editTarget.y * scale, width: editTarget.width * scale, height: editTarget.height * scale, transform: rasterLayerTransform(editTarget) }} />}
            {stampTarget && <div ref={stampOverlay} className="raster-stamp-overlay" />}
            {paintTarget && <div ref={paintOverlay} className="raster-stamp-overlay" />}
            {maskTarget && <div ref={maskOverlay} className="raster-edit-overlay" style={{ left: maskTarget.x * scale, top: maskTarget.y * scale, width: maskTarget.width * scale, height: maskTarget.height * scale, transform: rasterLayerTransform(maskTarget) }} />}
            {selectionBox && !canvasTool && !creationActive && !editTarget && !separationTarget && !stampTarget && !maskTarget && !comparing && !handActive && <div className="layers-selection-box" style={{ left: selectionBox.x * scale, top: selectionBox.y * scale, width: selectionBox.width * scale, height: selectionBox.height * scale, transform: `rotate(${selectionBox.rotation || 0}deg)` }}
              onPointerMove={move}>
              <button type="button" className="layers-rotate" aria-label="Rotate selected layers" title="Drag to rotate; hold Shift for 15-degree steps" disabled={saving} onPointerDown={event => begin(event, null, "rotate")}
                onKeyDown={event => {
                  if (gesture.current) return;
                  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
                  event.preventDefault(); event.stopPropagation();
                  try { commit(rotateRasterSelection(stackDocument, selected, (["ArrowLeft", "ArrowDown"].includes(event.key) ? -1 : 1) * (event.shiftKey ? 15 : 1))); }
                  catch (error) { setLocalError(error.message); }
                }}><RotateCcw size={14} /></button>
              {(lockScaleAspect ? ["nw", "ne", "sw", "se"] : ["nw", "n", "ne", "e", "se", "s", "sw", "w"]).map(corner => <button key={corner} className={`layers-resize layers-resize-${corner}`} aria-label={`Resize ${multiple ? "selection" : active?.name}${corner === "se" ? "" : ` ${corner}`}`} title={`${lockScaleAspect ? "Resize proportionally" : "Stretch layer; hold Shift on a corner to preserve proportions"}; hold Option/Alt to scale from the center`} onPointerDown={event => begin(event, null, corner)} />)}
            </div>}
            {snapGuides?.x != null && <div className="layers-snap-guide layers-snap-guide-x" aria-hidden="true" style={{ left: snapGuides.x * scale }} />}
            {snapGuides?.y != null && <div className="layers-snap-guide layers-snap-guide-y" aria-hidden="true" style={{ top: snapGuides.y * scale }} />}
            {comparing && <>
              <div className="layers-wipe-original" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
                {comparisonLayer ? <div className="layers-artboard-content" aria-hidden="true">{layers.filter(visible).map(currentLayer => {
                  const layer = currentLayer.id === comparisonLayer.id ? comparisonLayer : currentLayer;
                  return <div key={layer.id} className="layers-object" style={{ left: layer.x * scale, top: layer.y * scale, width: layer.width * scale, height: layer.height * scale, transform: rasterLayerTransform(layer), mixBlendMode: rasterBlendMode(layer) }}>
                    <RasterLayerImage canvasSize={source} layer={layer} src={layer.url} style={{ ...layerMaskStyle(layer), opacity: layer.opacity }} alt="" draggable={false} />
                  </div>;
                })}</div> : <img className="layers-original" src={source.sourceUrl} alt="Original" draggable={false} />}
              </div>
              <span className="layers-compare-label layers-compare-before">Original</span><span className="layers-compare-label layers-compare-after">Edited</span>
              <ComparisonDivider wipe={wipe} label="Layers comparison divider" leftLabel="original" rightLabel="edited"
                spaceHeldRef={spaceHeldRef} onDismiss={() => setCompare(false)} />
            </>}
          </div>
        </div>
        {editTarget && generatingEdit && <div className="raster-edit-progress" role="status" aria-label={objectMoveActive ? "Generating object move" : "Generating layer edit"} title={objectMoveActive ? "Generating object move" : "Generating layer edit"}><LoaderCircle className="layers-export-spinner" size={22} aria-hidden="true" /></div>}
        {separationTarget && separating && <div className="raster-edit-progress" role="status" aria-label="Separating selected layer" title="Separating selected layer"><LoaderCircle className="layers-export-spinner" size={22} aria-hidden="true" /></div>}
      </div>
      <aside>{!canvasTool && !creationActive && !editTarget && !separationTarget && !stampTarget && !maskTarget && (typeof sidebarHeader === "function" ? sidebarHeader(extensions) : sidebarHeader)}
        {canvasTool ? <RasterCanvasPanel key={canvasTool} mode={canvasTool} document={stackDocument} artboardRef={artboard} scale={scale} handActive={handActive} controller={canvasController} onPainting={setPaintingEdit} onPreview={setCanvasPreview} onDiscard={() => setCanvasTool("")} onApply={next => {
          if (commit(next.layers, current.current, true, next.folders || [], undefined, next)) { setCanvasTool(""); imageViewport.reset(); }
        }} />
          : textTarget ? <RasterTextPanel key={textTarget.layer?.id || "new-text"} layer={textTarget.layer} document={stackDocument} workflowContext={workflowContext} onPreview={setTextPreview} onApply={applyText} onDiscard={closeCreation} />
          : paintTarget ? <RasterPaintPanel key={paintTarget.layer.id + paintTarget.mode} layer={paintTarget.layer} mode={paintTarget.mode} previewRef={paintPreview} overlayRef={paintOverlay} artboardRef={artboard} scale={scale} handActive={handActive} workflowContext={workflowContext} onReady={setPaintReady} onApply={applyPaint} onDiscard={closeCreation} onPainting={setPaintingEdit} />
          : maskTarget ? <RasterMaskPanel key={maskTarget.id + maskTarget.url + JSON.stringify(workflowContext)} layer={maskTarget} previewRef={maskPreview} overlayRef={maskOverlay} artboardRef={artboard} scale={scale} handActive={handActive} workflowContext={workflowContext} nodeId={nodeId} onReady={setMaskReady} onApply={applyMask} onExtract={extractObjects} onDiscard={discardMask} onPainting={setPaintingEdit} />
          : stampTarget ? <RasterCloneStampPanel key={stampTarget.id + stampTarget.url + JSON.stringify(workflowContext)} layer={stampTarget} document={stackDocument} previewRef={stampPreview} overlayRef={stampOverlay} artboardRef={artboard} scale={scale} handActive={handActive} workflowContext={workflowContext} onReady={setStampReady} onApply={applyStamp} onDiscard={discardStamp} onPainting={setPaintingEdit} />
          : separationTarget ? <RasterLayerSeparationPanel key={separationTarget.id} target={separationTarget} baseline={separationBaseline} journalKey={journalKey} workflowContext={workflowContext} nodeId={nodeId} onApply={applySeparation} onClose={() => { setSeparationTarget(null); setSeparating(false); }} onGeneratingChange={setSeparating} showApiCosts={showApiCosts} />
          : objectMoveActive ? <RasterObjectMovePanel key={editTarget.id + editTarget.url + JSON.stringify(workflowContext)} layer={editTarget} previewRef={objectMovePreview} overlayRef={editOverlay} artboardRef={artboard} scale={scale} handActive={handActive} workflowContext={workflowContext} nodeId={nodeId} onReady={setMoveReady} onApply={applyMove} onDiscard={discardEdit} onPainting={setPaintingEdit} onGeneratingChange={setGeneratingEdit} />
          : editTarget ? <RasterLayerEditPanel key={editTarget.id + editTarget.url} initialPrompt={initialPrompt} layer={editTarget} overlayRef={editOverlay} artboardRef={artboard} scale={scale} handActive={handActive} workflowContext={workflowContext} nodeId={nodeId} provider={provider} showApiCosts={showApiCosts} onPreview={setEditPreview} onApply={applyEdit} onDiscard={discardEdit} onPainting={setPaintingEdit} onGeneratingChange={setGeneratingEdit} />
          : <><div className={`layers-panel-header ${rootDropMarker === "top" ? "layers-root-highlight" : ""}`} onDragOver={event => rootDragOver(event, "top")} onDragLeave={() => setRootDropMarker("")} onDrop={event => dropAtRoot(event, { edge: "top" })}><strong>{multiple ? `${selectedLayers.length} selected` : "Layers"}</strong><div className="layers-actions">
          <Icon title="Group selected layers (Command/Ctrl G)" disabled={blocked || transforming || !selectedLayers.length || editable.length !== selectedLayers.length} onClick={group}><FolderPlus size={17} /></Icon>
          {selectedFolder && <Icon title="Ungroup folder (Command/Ctrl Shift G)" disabled={blocked || transforming || folders.find(folder => folder.id === selectedFolder)?.locked} onClick={ungroup}><FolderMinus size={17} /></Icon>}
          {!selectedFolder && selectedLayers.some(layer => layer.folderId) && <Icon title="Move selected layers out of folder" disabled={blocked || transforming || editable.length !== selectedLayers.length} onClick={() => commitFolder(moveRasterLayersToFolder(stackDocument, selected))}><FolderOutput size={17} /></Icon>}
          {typeof layerActions === "function" ? layerActions(extensions) : layerActions}
          <Icon title="Duplicate layer (Command/Ctrl D)" disabled={blocked || transforming || !editable.length || (selectedFolder && editable.length !== selectedLayers.length) || layers.length + editable.length > 24} onClick={duplicate}><Copy size={17} /></Icon>
          <Icon title="Add blank layer" aria-busy={addingLayer} disabled={blocked || transforming || layers.length >= 24} onClick={addBlankLayer}>{addingLayer ? <LoaderCircle className="layers-export-spinner" size={17} /> : <Plus size={17} />}</Icon>
          <Icon title="Delete selected layer" disabled={blocked || transforming || !editable.length || editable.length === layers.length} onClick={remove}><Trash2 size={17} /></Icon></div></div>
        {creationTools && curvesOpen && <LayerCurvesPanel id={curvesId} layer={curveLayer} disabled={transforming && !curveDrag.current}
          dragging={transforming} dragRef={curveDrag} onDragStart={beginSlider} onDragEnd={endSlider}
          onChange={adjustments => patchSelection({ adjustments })} onClose={() => setSidePanel("")} />}
        {creationTools && transformOpen && <fieldset id={transformId} className="layers-transform-panel" disabled={blocked || transforming || !editable.length}>
          <div className="layers-transform-heading"><strong>Transform</strong><Icon title="Hide Transform" onClick={() => setSidePanel("")}><X size={15} /></Icon></div>
          <div className="layers-actions">
            <Icon title="Flip horizontal" onClick={() => transformSelection(doc => flipRasterSelection(doc, selected, "x"))}><FlipHorizontal2 size={18} /></Icon>
            <Icon title="Flip vertical" onClick={() => transformSelection(doc => flipRasterSelection(doc, selected, "y"))}><FlipVertical2 size={18} /></Icon>
            <Icon title="Rotate 90 degrees counterclockwise" onClick={() => transformSelection(doc => rotateRasterSelection(doc, selected, -90))}><RotateCcw size={18} /></Icon>
            <Icon title="Rotate 90 degrees clockwise" onClick={() => transformSelection(doc => rotateRasterSelection(doc, selected, 90))}><RotateCw size={18} /></Icon>
          </div>
          <div className="layers-transform-size">
            {["width", "height"].map(dimension => <label key={dimension}><span>{dimension === "width" ? "Width" : "Height"}</span><AdjustmentValueField key={JSON.stringify([source.id, selected])} label={dimension} value={Math.round(transformSize?.[dimension] || 1)} min={1} max={8192} step={1} unit="px" disabled={blocked || transforming || !editable.length}
              onCommit={value => transformSelection(doc => sizeRasterSelection(doc, selected, dimension, value, lockScaleAspect))} /></label>)}
            <Icon title={editable.length !== 1 ? "Group scaling keeps proportions; select one layer to stretch" : "Link width and height"} aria-label="Link transform dimensions" aria-pressed={lockScaleAspect} disabled={editable.length !== 1} onClick={() => setScaleLinked(value => !value)}>{lockScaleAspect ? <Link size={17} /> : <Unlink size={17} />}</Icon>
          </div>
          {editable.length === 1 && <label className="layers-transform-angle"><span>Rotation</span><AdjustmentValueField key={editable[0].id} label="rotation" value={editable[0].rotation || 0} min={-180} max={180} step={.1} unit="deg" disabled={blocked || transforming}
            onCommit={value => transformSelection(doc => rotateRasterSelection(doc, selected, value - (editable[0].rotation || 0)))} /></label>}
        </fieldset>}
        <label className="layers-blend-mode"><span>Blend Mode</span><select aria-label="Layer blend mode" title="Blend mode for selected layers" value={selectionBlend} disabled={blocked || transforming || !editable.length} onChange={event => patchSelection({ blendMode: event.target.value })}>
          {selectionBlend === "mixed" && <option value="mixed" disabled>Mixed</option>}{rasterBlendModes.map(mode => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
        </select></label>
        <div className={`layers-list ${draggingLayer ? "layers-dragging" : ""} ${rootDropMarker === "space" ? "layers-root-highlight" : ""}`} role="list" aria-label="Layer stack"
          onDragOver={event => { if (event.target === event.currentTarget) rootDragOver(event, "space"); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setRootDropMarker(""); }}
          onDrop={event => { if (event.target === event.currentTarget) dropAtRoot(event, { edge: "bottom" }); }}>{renderEntries()}{rootDropZone()}</div>
        {selectedLayers.length > 0 && <div className="layers-adjustments">
          <div id={propertiesId} className={`layers-properties-reveal ${propertiesOpen ? "open" : ""}`} aria-hidden={!propertiesOpen} inert={!propertiesOpen}>
            <div className="layers-properties-clip"><div className="layers-properties" onScroll={() => setResetMenu(null)}>
              <div className="layers-sliders">{[{ key: "opacity", label: "Opacity", min: 0, max: 1, step: .01, unit: "%", title: "Adjust the layer's transparency" }, ...rasterAdjustmentControls].map(({ key, label, min, max, step, unit, title }) => {
                const isOpacity = key === "opacity", read = layer => isOpacity ? layer?.opacity ?? 1 : layer?.adjustments?.[key] || 0;
                const value = read(editable.at(-1) || active), mixed = editable.some(layer => read(layer) !== value);
                const valueText = mixed ? "Mixed" : `${isOpacity ? Math.round(value * 100) : value}${unit ? ` ${unit}` : ""}`;
                const change = value => isOpacity ? patchSelection({ opacity: value }) : patchAdjustment(key, value);
                const disabled = !propertiesOpen || blocked || !editable.length;
                const neutral = isOpacity ? 1 : 0;
                const canReset = !disabled && !transforming && (mixed || value !== neutral);
                const reset = () => change(neutral);
                const displayValue = isOpacity ? Math.round(value * 100) : value;
                return <div className="layers-slider-row" key={key} title={title} onContextMenu={event => {
                  event.stopPropagation();
                  if (event.defaultPrevented || !canReset) return;
                  event.preventDefault();
                  const row = event.currentTarget;
                  setResetMenu({ key, x: event.clientX, y: event.clientY, dialog: row.closest("dialog[open]"), slider: row.querySelector('input[type="range"]') });
                }}>
                  <span>{label}</span>
                  <input type="range" aria-label={`Layer ${label.toLowerCase()}`} aria-valuetext={valueText} value={value} min={min} max={max} step={step} disabled={disabled} {...sliderEvents} onDoubleClick={reset} onChange={event => change(Number(event.target.value))} />
                  <AdjustmentValueField key={JSON.stringify([source.id, editable.map(layer => layer.id)])}
                    label={label} value={displayValue} mixed={mixed} unit={unit} min={isOpacity ? 0 : min}
                    max={isOpacity ? 100 : max} step={isOpacity ? 1 : step} disabled={disabled || transforming}
                    onCommit={next => change(isOpacity ? next / 100 : next)} />
                  {canReset && resetMenu?.key === key && <ContextActions label="Adjustment actions" menu={resetMenu} close={() => setResetMenu(null)}>
                    <button type="button" onKeyDown={event => event.stopPropagation()} onClick={() => {
                      reset(); setResetMenu(null); resetMenu.slider.focus({ preventScroll: true });
                    }}><RotateCcw size={15} />Reset {label}</button>
                  </ContextActions>}
                </div>;
              })}</div>
            </div></div>
          </div>
          <button type="button" className="layers-adjustments-toggle" aria-label="Layer adjustments" aria-expanded={propertiesOpen} aria-controls={propertiesId} title={propertiesOpen ? "Hide layer adjustments" : "Show layer adjustments"} onClick={() => setPropertiesOpen(open => !open)}><span>Adjustments</span><ChevronUp size={15} /></button>
        </div>}{typeof actions === "function" ? actions(stackDocument, changed) : actions}</>}
      </aside>
    </div>
    {(error || localError) && <div className="layers-error" role="alert">{error || localError}</div>}
    {psdResult?.url && <footer className="layers-psd-status" role="status"><a href={psdResult.url} download={psdResult.fileName} title={psdResult.savedFilePath || "Download the completed PSD"}><Download size={14} />{psdResult.savedFilePath ? "Saved: " : "Download: "}{psdResult.fileName}</a></footer>}
  </Container>;
  const workspace = <EditorToolHistory.Provider value={setToolHistory}>{content}</EditorToolHistory.Provider>;
  return embedded ? workspace : createPortal(workspace, globalThis.document.body);
}
