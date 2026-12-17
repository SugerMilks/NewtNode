import React from "react";
import { Check, ChevronLeft, ChevronRight, Copy, ImagePlus, RotateCcw, Undo2 } from "lucide-react";
import { exploreDraftPrompt, exploreSourcePrompt } from "../explore.js";
import { estimateImageRunCost, formatPricedRunLabel } from "../generationPricing.js";

export function ExplorePromptReview({ queue, update, renderImages, busy, showApiCosts, provider }) {
  const [position, setPosition] = React.useState(0);
  const [discarding, setDiscarding] = React.useState(false);
  const index = Math.min(position, queue.length - 1);
  const item = queue[index];
  const included = queue.filter(entry => !entry.excluded);
  const invalid = queue.findIndex(entry => !entry.excluded && !exploreDraftPrompt(entry).trim());
  const change = patch => update({ exploreQueue: queue.map((entry, i) => i === index ? { ...entry, ...patch } : entry) });
  const label = `Generate ${included.length} image${included.length === 1 ? "" : "s"}`;
  const costs = showApiCosts ? included.map(({ settings, request }) => estimateImageRunCost({
    ...settings, provider, referenceCount: request.references.length + request.parents.length
  })) : [];
  const estimate = costs.some(cost => cost == null) ? null : costs.reduce((total, cost) => total + cost, 0);
  const discard = () => update({ exploreQueue: [], exploreProgress: "", error: "", status: "idle" });
  return <fieldset className="explore-review" disabled={busy} aria-label="Review prompts">
    <div className="explore-review-nav">
      <button className="explore-icon" aria-label="Previous prompt" title="Previous prompt" disabled={!index} onClick={() => setPosition(index - 1)}><ChevronLeft size={16} /></button>
      <select aria-label="Planned direction" value={index} onChange={event => setPosition(Number(event.target.value))}>
        {queue.map((entry, i) => <option key={entry.id} value={i}>{i + 1}. {entry.direction.name}{entry.excluded ? " (skipped)" : entry.editedPrompt != null ? " (edited)" : ""}</option>)}
      </select>
      <button className="explore-icon" aria-label="Next prompt" title="Next prompt" disabled={index === queue.length - 1} onClick={() => setPosition(index + 1)}><ChevronRight size={16} /></button>
    </div>
    <div className="explore-toolbar">
      <label className="explore-mode"><input type="checkbox" checked={!item.excluded} onChange={event => change({ excluded: !event.target.checked })} />Include</label>
      <span className="explore-meta">{[item.settings.model, item.settings.aspectRatio, item.settings.resolution, item.settings.styleFamily, item.settings.gradePreset].filter(value => value && !["Auto", "None"].includes(value)).join(" / ")}</span>
      <button title="Restore planned prompt" aria-label="Restore planned prompt" className="explore-icon" disabled={item.editedPrompt == null} onClick={() => change({ editedPrompt: undefined })}><RotateCcw size={15} /></button>
    </div>
    <textarea aria-label="Image prompt" maxLength={5000} value={exploreDraftPrompt(item)}
      onChange={event => change({ editedPrompt: event.target.value === item.direction.prompt ? undefined : event.target.value })} />
    {invalid >= 0 && <div className="explore-error" role="alert">Enter a prompt for direction {invalid + 1} or uncheck Include.</div>}
    {discarding ? <div className="explore-toolbar">
      <span>Discard this plan?</span>
      <button onClick={() => setDiscarding(false)}>Cancel</button><button onClick={discard}>Discard plan</button>
    </div> : <div className="explore-run-row">
      <button onClick={() => setDiscarding(true)}>Discard</button>
      <button className="primary-button explore-run" disabled={!included.length || invalid >= 0} onClick={renderImages}>
        <ImagePlus size={16} />{!showApiCosts ? label : estimate == null ? `${label} (Variable cost)` : formatPricedRunLabel(label, estimate)}
      </button>
    </div>}
  </fieldset>;
}

export function ExploreDirectionDetails({ item, resultText, results, select, busy }) {
  const [copy, setCopy] = React.useState("");
  const prompt = exploreSourcePrompt(item);
  const parents = (item.direction?.parentUrls || []).map(url => results.findIndex(result => result.url === url)).filter(index => index >= 0);
  const copyPrompt = async () => {
    try { await navigator.clipboard.writeText(prompt); setCopy("Copied"); }
    catch { setCopy("Select the prompt to copy it."); }
  };
  return <section className="explore-details" aria-label="Direction details">
    <div className="explore-toolbar">
      <strong>{item.label}</strong>
      {prompt && <button className="explore-icon" title="Copy prompt" aria-label="Copy prompt" onClick={copyPrompt}>{copy === "Copied" ? <Check size={15} /> : <Copy size={15} />}</button>}
    </div>
    {copy && <span className="explore-meta" role="status">{copy}</span>}
    {item.exploreRevision?.note && <p><strong>Revision:</strong> {item.exploreRevision.note}</p>}
    {prompt && <p>{prompt}</p>}
    {item.exploreBatchDirection && <details><summary>Batch direction</summary><p>{item.exploreBatchDirection}</p></details>}
    {parents.map(index => <button key={index} disabled={busy} title="Select source image" onClick={() => select(index)}><Undo2 size={14} />{index + 1}. {results[index].label}</button>)}
    {resultText && <details><summary>Style &amp; grade</summary><p>{resultText}</p></details>}
    {item.direction?.concept && <details><summary>Art direction</summary><p>{[item.direction.concept, item.direction.composition, item.direction.lighting, item.direction.palette, item.direction.treatment].filter(Boolean).join("\n\n")}</p></details>}
    {item.prompt && <details><summary>Full image prompt</summary><p>{item.prompt}</p></details>}
  </section>;
}
