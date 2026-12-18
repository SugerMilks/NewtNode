import { useLayoutEffect, useRef } from "react";

// Capture can transfer before release. Keep the gesture owned by its pointer,
// and use the release position even when the browser skipped the last move.
export function useEditorPointer(drag, move, finish) {
  const handlers = useRef(null);
  useLayoutEffect(() => { handlers.current = { move, finish }; });
  useLayoutEffect(() => {
    function handle(event) {
      const gesture = drag.current;
      if (gesture?.pointerId == null || gesture.pointerId !== event.pointerId) return;
      const { move, finish } = handlers.current;
      if (event.type === "pointercancel") return finish(true);
      if (event.type === "pointerup") {
        move?.(event);
        if (drag.current === gesture) finish(false);
        return;
      }
      // Returning to the window after releasing elsewhere must not draw a
      // new line to the cursor. Otherwise let the surface handle normal moves.
      if (event.pointerType === "mouse" && !event.buttons) return finish(false);
      if (move && !gesture.element.contains(event.target)) {
        event.stopPropagation();
        move(event);
      }
    }
    function cancel() {
      if (drag.current?.pointerId != null) handlers.current.finish(true);
    }
    function visibility() { if (document.hidden) cancel(); }
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pointerup", handle, true);
    window.addEventListener("pointercancel", handle, true);
    window.addEventListener("pointermove", handle, true);
    return () => {
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pointerup", handle, true);
      window.removeEventListener("pointercancel", handle, true);
      window.removeEventListener("pointermove", handle, true);
    };
  }, [drag]);
}

// Freehand tools need the path between frames, not just its final point.
export function editorPointerSamples(event) {
  const native = event.nativeEvent || event;
  const samples = native.getCoalescedEvents?.();
  return samples?.length ? samples : [native];
}
