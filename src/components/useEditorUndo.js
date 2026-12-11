import React from "react";
export const EditorToolHistory = React.createContext(null);

export function editorUndoDirection(event) {
  if (event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey)) return null;
  const key = event.key?.toLowerCase();
  return key === "z" ? Boolean(event.shiftKey) : key === "y" ? true : null;
}

export function nativeTextUndo(target) {
  if (target?.closest?.("[data-editor-history-field]")) return false;
  return Boolean(target?.isContentEditable || target?.closest?.('textarea,[contenteditable="true"],[role="textbox"]') ||
    target?.tagName === "INPUT" && ["text", "search", "email", "url", "tel", "password", "number"].includes(target.type));
}

export function activeEditorHistoryRoot(document) {
  const visible = element => element.getClientRects().length && !element.closest("[hidden]");
  const modal = [...document.querySelectorAll('dialog[open],[role="dialog"][aria-modal="true"],[role="alertdialog"]')].filter(visible).at(-1);
  return [...(modal || document).querySelectorAll("[data-editor-history-root]")].filter(visible).at(-1) || (modal?.matches("[data-editor-history-root]") ? modal : null);
}

// A popup owns the shortcut even when clicking a disabled control leaves focus on body.
export function useEditorUndoScope(root, undo) {
  const current = React.useRef(undo); current.current = undo;
  React.useEffect(() => {
    const key = event => {
      const direction = editorUndoDirection(event);
      if (direction === null || activeEditorHistoryRoot(document) !== root.current || nativeTextUndo(event.target)) return;
      event.preventDefault(); event.stopImmediatePropagation(); current.current(direction);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);
}

// Keep the toolbar and keyboard on the same local tool history without stale callbacks.
export function useEditorToolHistory(undo, canUndo, canRedo, blocked) {
  const onChange = React.useContext(EditorToolHistory);
  const action = React.useRef(undo); action.current = undo;
  React.useLayoutEffect(() => {
    onChange?.({ undo: redo => action.current(redo), canUndo: Boolean(canUndo && !blocked), canRedo: Boolean(canRedo && !blocked) });
    return () => onChange?.(null);
  }, [onChange, Boolean(canUndo && !blocked), Boolean(canRedo && !blocked)]);
}
