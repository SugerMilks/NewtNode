import React from "react";
import { createPortal } from "react-dom";
import { Download, Save } from "lucide-react";
import {
  fullResolutionContextPreparedAttribute,
  prepareFullResolutionImageForNativeSave,
  restoreFullResolutionImagePreview,
  saveThumbnailImage,
  thumbnailImageForTarget
} from "../mediaAssets.js";

const restoreDelayMs = 60_000;

export function ContextActions({ menu, close, children, label }) {
  const ref = React.useRef(null);
  const returnFocus = React.useRef(document.activeElement);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  React.useLayoutEffect(() => {
    const el = ref.current;
    el.style.left = Math.max(6, Math.min(menu.x, window.innerWidth - el.offsetWidth - 6)) + "px";
    el.style.top = Math.max(6, Math.min(menu.y, window.innerHeight - el.offsetHeight - 6)) + "px";
    el.querySelector("button")?.focus({ preventScroll: true });
  }, [menu, error]);
  React.useEffect(() => {
    const outside = e => { if (!ref.current?.contains(e.target)) close(); };
    const escape = e => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      returnFocus.current?.focus({ preventScroll: true });
      close();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", close);
    };
  }, [close]);
  async function save(saveAs) {
    setBusy(true);
    setError("");
    try {
      await saveThumbnailImage(menu.image, saveAs);
      if (ref.current) {
        returnFocus.current?.focus({ preventScroll: true });
        close();
      }
    } catch (failure) {
      setError(failure.message || "Could not save the image.");
    } finally {
      setBusy(false);
    }
  }
  return createPortal(<div className="node-context-menu node-actions-menu" ref={ref} role="group"
    aria-label={label || (children ? "Node actions" : "Image actions")} onPointerDown={e => e.stopPropagation()}
    onContextMenu={e => e.preventDefault()} onWheel={e => e.stopPropagation()}>
    {children}
    {menu.image && <>
      <button type="button" disabled={busy} onClick={() => save(false)}><Download size={15} />Download</button>
      <button type="button" disabled={busy} onClick={() => save(true)}><Save size={15} />Save As...</button>
      {error && <div role="alert">{error}</div>}
    </>}
  </div>, menu.dialog || document.body);
}

export function FullResolutionImageContextMenu() {
  const [menu, setMenu] = React.useState(null);
  React.useEffect(() => {
    let restoreTimer = 0;

    function restorePreparedImages() {
      window.clearTimeout(restoreTimer);
      restoreTimer = 0;
      document.querySelectorAll(`img[${fullResolutionContextPreparedAttribute}="true"]`).forEach(restoreFullResolutionImagePreview);
    }

    function openImageMenu(event) {
      restorePreparedImages();

      if (!event.shiftKey) {
        // Canvas nodes and the output rail already have their own result actions.
        const dialog = event.target.closest("dialog[open], .group-preview");
        if (!dialog && event.target.closest("[data-node-card-id], .project-output-thumb")) return;
        const image = thumbnailImageForTarget(event.target);
        if (!image || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        setMenu({ image, dialog, x: event.clientX, y: event.clientY });
        return;
      }
      const image = event.target?.closest?.("img[data-full-resolution-url]");
      if (!image) return;

      if (!prepareFullResolutionImageForNativeSave(image)) return;

      // Native Save Image As reads the image's current src. Keep the original
      // attached while the system menu is open, then restore the lightweight
      // preview on the user's next page interaction.
      restoreTimer = window.setTimeout(restorePreparedImages, restoreDelayMs);
    }

    window.addEventListener("contextmenu", openImageMenu, true);
    window.addEventListener("pointerdown", restorePreparedImages, true);
    window.addEventListener("keydown", restorePreparedImages, true);
    window.addEventListener("pagehide", restorePreparedImages);
    return () => {
      window.removeEventListener("contextmenu", openImageMenu, true);
      window.removeEventListener("pointerdown", restorePreparedImages, true);
      window.removeEventListener("keydown", restorePreparedImages, true);
      window.removeEventListener("pagehide", restorePreparedImages);
      restorePreparedImages();
    };
  }, []);

  return menu && <ContextActions menu={menu} close={() => setMenu(null)} />;
}
