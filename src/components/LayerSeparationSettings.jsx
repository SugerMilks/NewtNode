import React from "react";
import { layersModelOptions, layersSettings, normalizeLayersData } from "../imageLayers.js";

export default function LayerSeparationSettings({ data, onChange, disabled, maximum = 24 }) {
  const normalized = normalizeLayersData(data), model = normalized.layersModel, settings = layersSettings(model);
  const limit = Math.min(maximum, settings.maximum);
  return <fieldset disabled={disabled} className="layer-separation-settings">
    <label>Model<select aria-label="Layers model" value={model} onChange={event => {
      const next = layersSettings(event.target.value);
      onChange({ layersModel: event.target.value, layersLimit: Math.min(maximum, next.limit), layersResolution: next.resolution });
    }}>{layersModelOptions.map(value => <option key={value} disabled={maximum < layersSettings(value).minimum} value={value}>{value} ({layersSettings(value).provider})</option>)}</select></label>
    <label>Separation instructions<textarea aria-label="Separation instructions" maxLength={4000} rows={4} placeholder="Automatic, or specify elements to separate" value={data.layersPrompt || ""} onChange={event => onChange({ layersPrompt: event.target.value })} /></label>
    <label>Layer limit<input aria-label="Layer limit" type="number" min={settings.minimum} max={limit} value={Math.min(limit, normalized.layersLimit)} onChange={event => onChange({ layersLimit: Math.min(limit, Math.max(settings.minimum, Math.trunc(Number(event.target.value)) || settings.limit)) })} /></label>
    <label>Resolution<select aria-label="Layers resolution" value={normalized.layersResolution} onChange={event => onChange({ layersResolution: event.target.value })}>{settings.resolutions.map(value => <option key={value} value={value}>{value === "auto" ? "Auto" : value.toUpperCase()}</option>)}</select></label>
  </fieldset>;
}
