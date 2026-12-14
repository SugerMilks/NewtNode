import React from "react";
import { X } from "lucide-react";
import { defaultCurvePoints, sortedCurvePoints } from "../imageAdjustments.js";
import { curveChannels, normalizeRasterAdjustments } from "../rasterLayerAdjustments.js";
import { ToneCurveGraph } from "./ToneCurveGraph.jsx";

const labels = { rgb: "RGB", red: "Red", green: "Green", blue: "Blue" };

export function LayerCurvesPanel({ id, layer, disabled, dragging, dragRef, onDragStart, onDragEnd, onChange, onClose }) {
  const [channel, setChannel] = React.useState("rgb");
  const curves = layer.adjustments?.curves || {};
  const name = labels[channel];
  function update(next) {
    const adjustments = normalizeRasterAdjustments({ ...layer.adjustments, curves: next });
    onChange(Object.keys(adjustments).length ? adjustments : undefined);
  }

  return (
    <section className="layers-curves-panel" aria-label="Layer Curves" id={id} data-channel={channel}>
      <div className="layers-curves-heading">
        <strong>Curves</strong>
        <button type="button" title={`Reset ${name} curve`} disabled={disabled || dragging || !curves[channel]}
          onClick={() => update({ ...curves, [channel]: undefined })}>Reset</button>
        <button type="button" title="Reset all four curves" disabled={disabled || dragging || !Object.keys(curves).length}
          onClick={() => update({})}>Reset All</button>
        <button type="button" title="Hide Curves" aria-label="Hide Curves" disabled={dragging} onClick={onClose}><X size={15} /></button>
      </div>
      <div className="layers-curve-channels" role="group" aria-label="Curve channel">
        {curveChannels.map(key => (
          <button key={key} type="button" aria-pressed={channel === key} disabled={dragging}
            data-channel={key} data-edited={Boolean(curves[key])} onClick={() => setChannel(key)}>
            {labels[key]}
          </button>
        ))}
      </div>
      <ToneCurveGraph key={layer.id + ":" + channel} channel={name}
        points={curves[channel] || defaultCurvePoints} dragRef={dragRef} disabled={disabled}
        onDragStart={onDragStart} onDragEnd={onDragEnd}
        onChange={points => update({ ...curves, [channel]: sortedCurvePoints(points) })} />
    </section>
  );
}
