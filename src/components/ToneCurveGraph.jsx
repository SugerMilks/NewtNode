import React from "react";
import { clampCurveNumber, curveGeometry, maxCurvePoints, moveCurveHandle, sortedCurvePoints } from "../imageAdjustments.js";
import "./toneCurveGraph.css";

function curvePath(anchors) {
  const parts = ["M", anchors[0].x, anchors[0].y];
  for (let i = 1; i < anchors.length; i += 1) {
    const { right } = anchors[i - 1];
    const { left, x, y } = anchors[i];
    parts.push("C", right.x, right.y, left.x, left.y, x, y);
  }
  return parts.join(" ");
}

function reposition(points, index, side, target, independent) {
  if (side) return moveCurveHandle(points, index, side, target, independent);
  const next = sortedCurvePoints(points);
  const point = next[index];
  if (index > 0 && index < next.length - 1) {
    point.x = clampCurveNumber(target.x, next[index - 1].x + 1, next[index + 1].x - 1);
  }
  point.y = clampCurveNumber(target.y, 0, 100);
  return next;
}

export function ToneCurveGraph({ points, onChange, onCommit, dragRef, disabled, channel = "RGB", onDragStart, onDragEnd }) {
  const plotRef = React.useRef(null);
  const [selection, setSelection] = React.useState(null);
  const selected = selection?.count === points.length ? selection.index : null;
  const anchors = curveGeometry(points);
  const active = anchors[selected];
  const handles = ["left", "right"].filter(side => active?.[side]);

  React.useEffect(() => {
    const cancel = () => dragRef.current?.cancel();
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("blur", cancel);
      dragRef.current = null;
    };
  }, [dragRef]);

  function begin(event, index, side) {
    if (event.button !== 0 || disabled || dragRef.current) return;
    event.stopPropagation();
    event.preventDefault();
    const rect = plotRef.current.getBoundingClientRect();
    const { currentTarget, pointerId, clientX, clientY } = event;
    let start = points;
    let origin;
    if (index === undefined) {
      const x = (clientX - rect.left) * 100 / rect.width;
      const y = (clientY - rect.top) * 100 / rect.height;
      if (points.length >= maxCurvePoints || points.some(p => Math.abs(p.x - x) < 1)) return;
      start = sortedCurvePoints([...points, { x, y }]);
      index = start.findIndex(p => p.x === x);
      origin = start[index];
    } else {
      origin = side ? anchors[index][side] : anchors[index];
    }
    setSelection({ index, count: start.length });
    currentTarget.setPointerCapture(pointerId);
    onDragStart?.();
    if (start !== points) onChange(start);
    // Use the initial pointer offset throughout the drag. The hit area is
    // deliberately wider than the visible point.
    const drag = {
      pointerId,
      latest: start,
      move(e) {
        const dx = (e.clientX - clientX) * 100 / rect.width;
        const dy = (e.clientY - clientY) * 100 / rect.height;
        drag.latest = dx || dy
          ? reposition(start, index, side, { x: origin.x + dx, y: origin.y + dy }, e.altKey)
          : start;
        onChange(drag.latest);
      },
      finish(cancelled) {
        dragRef.current = null;
        if (currentTarget.hasPointerCapture(pointerId)) currentTarget.releasePointerCapture(pointerId);
        if (cancelled) {
          onChange(points);
          setSelection(selection);
        } else if (JSON.stringify(points) !== JSON.stringify(drag.latest)) {
          onCommit?.(points);
        }
        onDragEnd?.(cancelled);
      },
      cancel() { drag.finish(true); }
    };
    dragRef.current = drag;
  }

  function restoreControl(index, side) {
    if (disabled || dragRef.current) return;
    const point = points[index];
    if (side) {
      if (!point.inHandle && !point.outHandle) return;
      onChange(points.map((p, i) => i === index ? { x: p.x, y: p.y } : p));
    } else {
      if (!index || index === points.length - 1) return;
      setSelection(null);
      onChange(points.filter((_, i) => i !== index));
    }
    onCommit?.(points);
  }

  function control(index, side) {
    const point = side ? anchors[index][side] : anchors[index];
    const interior = index > 0 && index < anchors.length - 1;
    return (
      <button
        key={side || index}
        type="button"
        className={side ? "curve-handle" : "curve-anchor"}
        aria-label={side ? `${side} curve handle` : `Curve point ${index + 1}`}
        aria-pressed={side ? undefined : index === selected}
        title={side ? "Option/Alt-drag to adjust one side. Double-click for automatic handles."
          : interior ? "Drag point or double-click to remove" : "Drag to adjust output level"}
        style={{ left: point.x + "%", top: point.y + "%" }}
        disabled={disabled}
        onPointerDown={event => begin(event, index, side)}
        onFocus={() => setSelection({ index, count: points.length })}
        onDoubleClick={() => restoreControl(index, side)}
        onKeyDown={event => {
          if (dragRef.current) return;
          if (event.key === "Delete" || event.key === "Backspace") {
            event.preventDefault();
            event.stopPropagation();
            restoreControl(index, side);
            return;
          }
          const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
          if (!delta) return;
          event.preventDefault();
          event.stopPropagation();
          const step = event.shiftKey ? 5 : 1;
          const target = { x: point.x + delta[0] * step, y: point.y + delta[1] * step };
          const next = reposition(points, index, side, target, event.altKey);
          if (JSON.stringify(points) !== JSON.stringify(next)) {
            onCommit?.(points);
            onChange(next);
          }
        }}
      />
    );
  }

  function currentDrag(event) {
    const drag = dragRef.current;
    return drag?.pointerId === event.pointerId ? drag : null;
  }

  return (
    <div className="output-curves-graph" role="group" aria-label={channel + " curve editor"}>
      <div
        ref={plotRef}
        className="curves-plot"
        onPointerDown={event => begin(event)}
        onPointerMove={event => currentDrag(event)?.move(event)}
        onPointerUp={event => currentDrag(event)?.finish(false)}
        onPointerCancel={event => currentDrag(event)?.cancel()}
        onLostPointerCapture={event => currentDrag(event)?.cancel()}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {[25, 50, 75].map(position => (
            <React.Fragment key={position}>
              <line x1={position} y1="0" x2={position} y2="100" />
              <line x1="0" y1={position} x2="100" y2={position} />
            </React.Fragment>
          ))}
          <path className="curves-reference-line" d="M 0 100 L 100 0" />
          <path className="curves-active-line" d={curvePath(anchors)} />
          {handles.map(side => (
            <line key={side} className="curve-tangent" x1={active.x} y1={active.y} x2={active[side].x} y2={active[side].y} />
          ))}
        </svg>
        {handles.map(side => control(selected, side))}
        {anchors.map((_, index) => control(index))}
      </div>
    </div>
  );
}
