import React from "react";
import { MoveHorizontal } from "lucide-react";
import { comparisonPercent } from "../mediaPreviewLayout.js";
import "./comparisonDivider.css";

export function useComparisonWipe() {
  const [split, setSplit] = React.useState(50);
  const wipeGesture = React.useRef(null);
  const endWipe = React.useCallback((cancel = false) => {
    const drag = wipeGesture.current;
    if (!drag) return;
    wipeGesture.current = null;
    if (cancel) setSplit(drag.split);
    if (drag.element.hasPointerCapture(drag.pointerId)) drag.element.releasePointerCapture(drag.pointerId);
  }, []);
  return { split, setSplit, wipeGesture, endWipe };
}

// Mount directly inside the image bounds so canvas zoom and pan are already accounted for.
export function ComparisonDivider({ wipe, label, leftLabel, rightLabel, spaceHeldRef, onDismiss }) {
  const { split, setSplit, wipeGesture, endWipe } = wipe;
  React.useEffect(() => {
    const cancel = () => endWipe(true);
    window.addEventListener("blur", cancel);
    return () => { window.removeEventListener("blur", cancel); cancel(); };
  }, [endWipe]);

  function begin(event) {
    if (spaceHeldRef?.current || event.button !== 0 || wipeGesture.current) return;
    event.preventDefault();
    event.stopPropagation();
    const element = event.currentTarget;
    element.focus({ preventScroll: true });
    const rect = element.parentElement.getBoundingClientRect();
    wipeGesture.current = { element, pointerId: event.pointerId, split, offset: event.clientX - rect.left - rect.width * split / 100 };
    element.setPointerCapture(event.pointerId);
  }

  function move(event) {
    event.stopPropagation();
    const drag = wipeGesture.current;
    if (drag?.pointerId !== event.pointerId) return;
    setSplit(comparisonPercent(event.clientX, drag.element.parentElement.getBoundingClientRect(), drag.offset));
  }

  function finish(event) {
    event.stopPropagation();
    if (wipeGesture.current?.pointerId === event.pointerId) endWipe(event.type !== "pointerup");
  }

  function keyDown(event) {
    event.stopPropagation();
    const step = event.shiftKey ? 10 : 1;
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      setSplit(value => event.key === "Home" ? 0 : event.key === "End" ? 100 : Math.max(0, Math.min(100, value + (event.key === "ArrowLeft" ? -step : step))));
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (wipeGesture.current) endWipe(true);
      else onDismiss?.();
    }
  }

  return <div className="comparison-divider" role="slider" tabIndex={0} aria-label={label} aria-orientation="horizontal"
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split)}
    aria-valuetext={`${Math.round(split)}% ${leftLabel}, ${100 - Math.round(split)}% ${rightLabel}`}
    title={`Drag to compare ${leftLabel} and ${rightLabel}`} style={{ left: `${split}%` }}
    onPointerDown={begin} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}
    onLostPointerCapture={finish} onBlur={() => endWipe(true)} onKeyDown={keyDown}>
    <span className="comparison-handle" aria-hidden="true"><MoveHorizontal size={18} /></span>
  </div>;
}
