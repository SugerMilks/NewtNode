import React from "react";
import { useConfirmation } from "./ConfirmationDialog.jsx";
import { Compass, Pencil, Pause, Play, Star, Trash2, ChevronDown, ChevronLeft, ChevronRight, Info, LoaderCircle, SlidersHorizontal, ListChecks } from "lucide-react";
import { ExplorePromptReview, ExploreDirectionDetails } from "./ExplorePrompts.jsx";
import { CanvasThumbnail } from "./MediaViews.jsx";
import { NodeRow, OutputPortRow, CollapsedInputPorts } from "./NodePorts.jsx";
import { exploreTasks, exploreInfluences, exploreModels, exploreGrades, exploreStylesForTask, exploreMaxDirections, exploreDirectionLimit, normalizeExploreData, exploreModelPlan, exploreSourcePrompt, exploreSelectionPatch, exploreReferenceDescription, exploreResumeItems, exploreVariationLevel } from "../explore.js";
import { characterDesignTask, realisticCharacterTask, isOpenCasting } from "../exploreArtDirection.js";
import { estimateImageRunCost, formatPricedRunLabel } from "../generationPricing.js";
import "../explore.css";

const revisionActions = { more: "More Like This", refine: "Refine", edit: "Edit Prompt", push: "Push Further", combine: "Combine" };
const defaultRangeHelp = "Lower: restrained variations. 55 (default): distinct looks grounded in your brief. Higher: bolder camera angles, framing, lighting, palettes and art direction. Guides creative planning, not image quality or resolution. Image / Product references keep their content and composition unless your brief requests changes. Turn Explore Mode on for broader exploration.";

export function handleExploreGalleryWheel(event, gallery) {
  if (event.ctrlKey || event.metaKey || event.altKey || !gallery) return;
  // A native listener consumes the gesture before the canvas's native pan listener.
  event.preventDefault();
  event.stopPropagation();
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  const unit = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? gallery.clientWidth : 1;
  gallery.scrollLeft = Math.max(0, Math.min(gallery.scrollWidth - gallery.clientWidth, gallery.scrollLeft + delta * unit));
}

function sharedFormats(models, modelOptions) {
  const formats = models.map(modelOptions);
  const shared = key => {
    const lists = formats.map(format => format[key]).filter(list => list.length);
    return (lists[0] || []).filter(value => lists.every(list => list.includes(value)));
  };
  return { ratios: shared("ratios"), resolutions: shared("resolutions"), qualities: shared("qualities") };
}

export function ExploreNodeBody({ node, config, incoming, prompt, onUpdate, onRun, onPreviewOpen,
  onConnectStart, onDisconnectInput, connectedPortKeys, imageModels, modelOptions, modelPatch,
  provider, showApiCosts = false }) {
  const data = normalizeExploreData(node.data);
  const casting = data.creativeTask === realisticCharacterTask || isOpenCasting(data.creativeTask, prompt);
  const [revise, setRevise] = React.useState(false);
  const [revisionAction, setRevisionAction] = React.useState("more");
  const [drafts, setDrafts] = React.useState({});
  const [details, setDetails] = React.useState(false);
  const [choosingModels, setChoosingModels] = React.useState(false);
  const [referencesOpen, setReferencesOpen] = React.useState(false);
  const galleryRef = React.useRef(null);
  const galleryBrowserRef = React.useRef(null);
  const [galleryScroll, setGalleryScroll] = React.useState({ left: 0, maximum: 0 });
  const syncGalleryScroll = React.useCallback(() => {
    const gallery = galleryRef.current;
    if (!gallery) return;
    const maximum = Math.max(0, gallery.scrollWidth - gallery.clientWidth);
    const left = Math.max(0, Math.min(maximum, gallery.scrollLeft));
    setGalleryScroll(current => current.left === left && current.maximum === maximum ? current : { left, maximum });
  }, []);
  React.useEffect(() => {
    const gallery = galleryRef.current;
    const browser = galleryBrowserRef.current;
    if (!gallery || !browser) return;
    const wheel = event => handleExploreGalleryWheel(event, gallery);
    browser.addEventListener("wheel", wheel, { passive: false });
    const observer = new ResizeObserver(syncGalleryScroll);
    observer.observe(gallery);
    syncGalleryScroll();
    return () => { browser.removeEventListener("wheel", wheel); observer.disconnect(); };
  }, [data.resultItems.length, syncGalleryScroll]);
  const scrollGallery = direction => {
    const gallery = galleryRef.current;
    if (!gallery) return;
    gallery.scrollLeft += direction * Math.max(168, gallery.clientWidth - 178);
    syncGalleryScroll();
  };
  React.useEffect(() => {
    const gallery = galleryRef.current;
    const item = gallery?.children[data.selectedResultIndex];
    if (!item) return;
    const frame = gallery.getBoundingClientRect();
    const bounds = item.getBoundingClientRect();
    const scale = frame.width / gallery.offsetWidth || 1;
    const left = (bounds.left - frame.left) / scale;
    const right = (bounds.right - frame.left) / scale;
    const offset = left < 3 ? left - 3 : right > gallery.clientWidth - 3 ? right - gallery.clientWidth + 3 : 0;
    if (offset) gallery.scrollTo({ left: gallery.scrollLeft + offset });
  }, [data.selectedResultIndex, data.resultItems.length]);
  const busy = data.status === "running";
  const selected = data.resultItems[data.selectedResultIndex];
  const update = patch => onUpdate(node.id, patch);
  const ports = { node, onConnectStart, onDisconnectInput, connectedPortKeys };
  const { models, assignments } = exploreModelPlan(data);
  const reviewing = data.exploreQueue.some(item => item.status === "draft");
  const revising = revise && Boolean(selected) && !reviewing;
  const directed = !revising && Boolean(data.batchDirection.trim());
  const creativeRangeHelp = directed
    ? "Lower: follow your Direction closely. Higher: take more creative chances within the changes you asked for. Fixed details stay consistent."
    : casting
    ? "Lower: closely matched candidates. 55: different people for the same role. Higher: stronger differences in faces, hair, skin tones and builds. Your brief and Character or Image references keep specified traits fixed."
    : data.creativeTask === characterDesignTask
    ? "Lower: closely related designs. Higher: bolder differences in silhouettes, faces, wardrobe and posture. Character references keep identity and wardrobe. Image / Product references also keep the pose and composition."
    : defaultRangeHelp;
  const action = !revising ? "explore" : revisionAction === "more" && !selected.direction?.prompt ? "refine" : revisionAction;
  const sourcePrompt = exploreSourcePrompt(selected);
  const draftKey = selected?.url;
  const draft = drafts[draftKey] || {};
  const changeDraft = patch => setDrafts(current => ({ ...current, [draftKey]: { ...current[draftKey], ...patch } }));
  const second = data.resultItems.findIndex(item => item.url === draft.secondUrl && item.url !== draftKey);
  const noteKey = action === "combine" ? `combine:${draft.secondUrl}` : action;
  const note = draft[noteKey] || "";
  const direct = action === "more" || action === "edit";
  const editedPrompt = draft.editedPrompt ?? sourcePrompt;
  const useCurrent = !sourcePrompt || Boolean(!direct && draft.useCurrent && prompt?.trim());
  const brief = revising && !useCurrent ? sourcePrompt : prompt;
  const branchModel = selected && (draft.model || exploreModelPlan(data, selected).assignments[0]);
  const activeModels = revising ? [branchModel] : models;
  const mixing = choosingModels || models.length > 1;
  const enabledModels = imageModels.filter(model => exploreModels.includes(model) && !modelOptions(model).issue);
  const choices = [...new Set([...enabledModels, ...activeModels])];
  const unavailable = activeModels.find(model => !enabledModels.includes(model));
  const { ratios, resolutions, qualities } = sharedFormats(activeModels, modelOptions);
  const settingsValid = !unavailable && ratios.includes(data.aspectRatio) && resolutions.includes(data.resolution)
    && (!qualities.length || qualities.includes(data.quality));
  const chooseModels = next => {
    const formats = sharedFormats(next, modelOptions);
    const patch = modelPatch(next[0]);
    const supported = (key, options, fallback) => options.includes(data[key]) ? data[key]
      : options.includes(patch[key]) ? patch[key] : fallback;
    update({ ...patch, exploreExtraModels: next.slice(1),
      aspectRatio: supported("aspectRatio", formats.ratios, "16:9"),
      resolution: supported("resolution", formats.resolutions, "2K"),
      quality: formats.qualities.length ? supported("quality", formats.qualities, "high") : data.quality });
  };
  const count = !revising ? data.directionCount : action === "more" ? draft.moreCount ?? 1 : 1;
  const variation = exploreVariationLevel(draft.variationStrength);
  const variationLabel = variation.strength ? `${variation.label} ${variation.strength}` : variation.label;
  const variationHelp = "Off: standard More Like This. Low: small details. Moderate: one visible change. Strong to Bold: " + (incoming.imageIn?.length
    ? "relight the image and change contrast or texture. Image / Product keeps content and framing fixed."
    : incoming.characterIn?.length ? "change pose and expression while keeping the connected character and wardrobe."
    : data.creativeTask === characterDesignTask ? "go beyond expression or posture to explore different silhouettes, costume shapes and poses of the same character."
    : ["Brand / Logo", "Abstract", "Illustration"].includes(data.creativeTask) ? "vary shapes, negative space and visual weight while keeping text and brand marks intact."
    : "explore distinct lighting, contrast and surface treatments while keeping the same subject and framing.");
  const tooFew = !revising && count < models.length;
  const counts = new Map(models.map(model => [model, assignments.filter(value => value === model).length]));
  const referenceCount = ["imageIn", "characterIn", "transferIn"].reduce((sum, key) => sum + (incoming[key]?.length || 0), 0);
  const parents = !revising ? [] : action === "combine" ? [data.selectedResultIndex, second] : [data.selectedResultIndex];
  const tooMany = referenceCount + parents.length > 8;
  const smartVariations = action === "more" && variation.strength > 0;
  const reviewFirst = data.reviewPrompts && !direct;
  const costs = showApiCosts && !tooFew && !reviewing ? activeModels.map(model => estimateImageRunCost({
    ...data, model, batchCount: revising ? count : counts.get(model), provider, referenceCount: referenceCount + parents.length
  })) : [];
  const imageCost = costs.some(cost => cost == null) ? null : costs.reduce((sum, cost) => sum + cost, 0);
  const imageLabel = `${count} image${count === 1 ? "" : "s"}${activeModels.length > 1 ? ` across ${activeModels.length} models` : ""}`;
  const primaryLabel = reviewFirst ? revising ? "Plan revision" : `Plan ${count} prompt${count === 1 ? "" : "s"}`
    : action === "edit" ? "Generate 1 image" : revising ? `${revisionActions[action]} (${imageLabel})` : `Explore ${imageLabel}`;
  const runLabel = !showApiCosts ? primaryLabel : direct && !smartVariations && imageCost != null
    ? formatPricedRunLabel(primaryLabel, imageCost) : `${primaryLabel} (Variable cost)`;
  const runTitle = reviewFirst ? "Plan only. Review and approve prompts before generating images."
    : smartVariations ? `One visual plan for ${imageLabel} using the selected image. Planning is billed separately.`
    : direct ? `Generate ${imageLabel} without a new planning call`
    : showApiCosts ? `${imageCost == null ? "Image cost varies." : `Estimated images: $${imageCost.toFixed(2)}.`} Planning is billed separately; total cost varies.`
    : revising ? `One revision using ${branchModel}` : imageLabel;
  const missingNote = ["refine", "combine"].includes(action) && !note.trim();
  const hasPrompt = (action === "edit" ? editedPrompt : brief)?.trim() || directed;
  const blocked = busy || !hasPrompt || !settingsValid || tooFew || tooMany || missingNote
    || (action === "combine" && second < 0) || (action === "more" && !selected?.direction?.prompt);
  const uncertain = data.exploreQueue.filter(item => item.status === "uncertain");
  const falIssue = uncertain.length === 1 && uncertain[0].settings?.model && /submission could not be confirmed\. Check Fal history/i.test(uncertain[0].error);
  const interruptionNotice = falIssue
    ? `Fal didn't confirm image ${data.exploreQueue.indexOf(uncertain[0]) + 1} (${uncertain[0].settings.model}). Check Fal history before starting a new batch.`
    : `${uncertain.length === 1 ? "One request is" : `${uncertain.length} requests are`} unconfirmed. Check provider history before starting a new batch.`;
  const resumeAction = uncertain.length ? "unsent" : "retry";
  const pending = exploreResumeItems(data.exploreQueue, resumeAction);
  const unsentLabel = `Generate ${pending.length} unsent image${pending.length === 1 ? "" : "s"}`;
  const unsentCosts = showApiCosts && uncertain.length ? pending.map(({ settings, request }) => estimateImageRunCost({
    ...settings, provider, referenceCount: (request?.references?.length || 0) + (request?.parents?.length || 0)
  })) : [];
  const unsentCost = unsentCosts.some(cost => cost == null) ? null : unsentCosts.reduce((sum, cost) => sum + cost, 0);
  const [ask, confirmation] = useConfirmation(node.data.exploreQueue);
  const run = async operation => {
    if (busy) return;
    const newBatch = uncertain.length > 0 && operation === action;
    if (newBatch && !await ask({ kind: "warning", title: "Start a new batch?", action: "Start Batch",
      message: "A previous request may still be running. Starting a new batch replaces the old queue and may duplicate charges." })) return;
    const branch = revising && operation === action;
    onRun({ ...node, data: { ...node.data,
      ...(branch ? { model: branchModel, exploreExtraModels: [] } : {}),
      exploreAction: operation, exploreParentIndexes: branch ? parents : [], exploreNote: branch ? note : "",
      exploreEditedPrompt: branch && action === "edit" ? editedPrompt : undefined,
      exploreMoreCount: branch && action === "more" ? count : undefined,
      exploreVariationStrength: branch && action === "more" ? variation.strength : undefined,
      exploreUseCurrentBrief: branch && useCurrent, exploreStopRequested: false } }, newBatch ? "explore-new-batch" : undefined);
  };
  const row = (label, control, title) => <label className="explore-setting" title={title}><span>{label}</span>{control}</label>;
  const select = (field, options) => <select aria-label={{ creativeTask: "Creative task", styleFamily: "Style family", referenceInfluence: "Reference influence", gradePreset: "Grade" }[field]} value={data[field]} onChange={event => update({ [field]: event.target.value })}>{options.map(option => <option key={option}>{option}</option>)}</select>;
  const referencePorts = config.input.filter(port => port.id !== "promptIn");
  const imageOutput = config.output.find(port => port.id === "imageOut");
  return <div className="node-body explore-body">
    {confirmation}
    {data.resultItems.length > 0 && <section ref={galleryBrowserRef} className="explore-gallery-browser" aria-label="Creative directions" onPointerDown={event => event.stopPropagation()}>
      <div ref={galleryRef} className="explore-gallery" onScroll={syncGalleryScroll}>
      {data.resultItems.map((item, index) => <article key={`${item.url}:${index}`} className={`explore-result ${index === data.selectedResultIndex ? "selected" : ""}`}>
        <button className="explore-image" aria-label={`Select ${item.label}`} aria-pressed={index === data.selectedResultIndex} disabled={busy}
          onClick={() => update(exploreSelectionPatch(data, index))} onDoubleClick={() => onPreviewOpen?.(item)}>
          <CanvasThumbnail data-result-url={item.url} item={item} alt={item.label} />
        </button>
        <div className="explore-result-label"><span title={item.label}>{item.label}</span>
          {item.exploreSettings?.model && <small title={item.exploreSettings.model}>{item.exploreSettings.model}</small>}
          <span className="explore-index">{index + 1}</span>
          <button className="explore-icon explore-favorite" title={item.favorite ? "Unmark favorite" : "Mark favorite"} aria-label={`Favorite ${item.label}`} aria-pressed={Boolean(item.favorite)} disabled={busy}
            onClick={() => update({ resultItems: data.resultItems.map((value, i) => i === index ? { ...value, favorite: !value.favorite } : value) })}><Star size={14} fill={item.favorite ? "currentColor" : "none"} /></button>
        </div>
      </article>)}
      </div>
      {galleryScroll.maximum > 1 && <div className="explore-gallery-navigation" onKeyDown={event => event.stopPropagation()}>
        <button className="explore-gallery-arrow" aria-label="Scroll thumbnails left" title="Scroll thumbnails left" disabled={galleryScroll.left <= 1} onClick={() => scrollGallery(-1)}><ChevronLeft size={18} /></button>
        <input className="explore-gallery-scroll" type="range" aria-label="Scroll thumbnails" title="Scroll thumbnails" min="0" max={galleryScroll.maximum} step="1" value={galleryScroll.left}
          aria-valuetext={`${Math.round(galleryScroll.left / galleryScroll.maximum * 100)}% through thumbnails`}
          onChange={event => { galleryRef.current.scrollLeft = Number(event.target.value); syncGalleryScroll(); }} />
        <button className="explore-gallery-arrow" aria-label="Scroll thumbnails right" title="Scroll thumbnails right" disabled={galleryScroll.left >= galleryScroll.maximum - 1} onClick={() => scrollGallery(1)}><ChevronRight size={18} /></button>
      </div>}
    </section>}
    {imageOutput && <div className="explore-image-output" title="Connect to Preview for all images. Other image inputs use the selected image.">
      <OutputPortRow {...ports} port={imageOutput} label={`Images output${data.resultItems.length ? ` (${data.resultItems.length})` : ""}`} />
    </div>}

    {selected && !reviewing && <>
      <div className="explore-toolbar">
        <div className="explore-tabs" role="group" aria-label="Workspace">
          <button aria-pressed={!revising} disabled={busy} onClick={() => { setRevise(false); setRevisionAction("more"); }}><Compass size={15} />Explore</button>
          <button aria-pressed={revising} disabled={busy} onClick={() => setRevise(true)}><Pencil size={15} />Revise</button>
        </div>
        <span className="explore-current" title={selected.label}>{data.selectedResultIndex + 1}. {selected.label}</span>
        <button className="explore-icon" title="Direction details and prompt" aria-label="Direction details" aria-expanded={details} onClick={() => setDetails(!details)}><Info size={16} /></button>
        <button className="explore-icon" title="Remove selected result from this node; keep the local file" aria-label="Remove selected result" disabled={busy} onClick={() => {
          const resultItems = data.resultItems.filter((_, i) => i !== data.selectedResultIndex);
          update({ resultItems, ...exploreSelectionPatch({ resultItems }, Math.max(0, data.selectedResultIndex - 1)) });
          if (!resultItems.length) { setRevise(false); setDetails(false); }
          if (!resultItems.length || (resultItems.length < 2 && revisionAction === "combine")) setRevisionAction("more");
        }}><Trash2 size={16} /></button>
      </div>
      {details && <ExploreDirectionDetails key={selected.url} item={selected} resultText={data.resultText} results={data.resultItems}
        busy={busy} select={index => update(exploreSelectionPatch(data, index))} />}
    </>}

    <div className={revising || reviewing ? "explore-source" : "explore-brief"}>
      <NodeRow {...ports} label="Brief" inputPort={config.input[0]}>
        {reviewing ? <span title={data.exploreQueue[0].request.prompt}>{data.exploreQueue[0].request.prompt || "From Direction"}</span>
          : revising ? <div className="explore-source-choice">
            {sourcePrompt && prompt?.trim() && sourcePrompt !== prompt.trim() && !direct &&
              <select aria-label="Revision context" disabled={busy} value={useCurrent ? "current" : "source"} onChange={event => changeDraft({ useCurrent: event.target.value === "current" })}>
                <option value="source">Selected prompt</option><option value="current">Current brief</option>
              </select>}
            <span title={brief}>{brief || "No brief"}</span>
          </div>
          : <textarea aria-label="Creative brief" value={prompt || ""} readOnly={Boolean(incoming.promptIn?.length)} disabled={busy} maxLength={7999}
            placeholder={incoming.promptIn?.length ? "Waiting for connected text" : "What are we exploring?"} onChange={event => update({ prompt: event.target.value })} />}
      </NodeRow>
    </div>
    {!revising && (!reviewing || data.exploreQueue[0].request.batchDirection) && <div className={reviewing ? "explore-source" : "explore-brief"}>
      <NodeRow label="Direction">
        {reviewing ? <span title={data.exploreQueue[0].request.batchDirection}>{data.exploreQueue[0].request.batchDirection}</span>
          : <textarea aria-label="Direction" value={data.batchDirection} disabled={busy} maxLength={exploreDirectionLimit}
            placeholder="Optional: Same character, different locations and actions, like a film montage."
            title="What should change across the batch, and what should stay the same?"
            onChange={event => update({ batchDirection: event.target.value })} />}
      </NodeRow>
    </div>}
    {reviewing ? <ExplorePromptReview queue={data.exploreQueue} update={update} busy={busy} renderImages={() => run("render")} provider={provider} showApiCosts={showApiCosts} />
      : <>
      {revising ? <fieldset className="explore-settings" disabled={busy}>
        {row("Revision", <select aria-label="Revision" value={action} onChange={event => setRevisionAction(event.target.value)}>
          {Object.entries(revisionActions).map(([value, label]) => <option key={value} value={value}
            disabled={value === "combine" && data.resultItems.length < 2 || value === "more" && !selected.direction?.prompt}>{label}</option>)}
        </select>)}
        {row("Image Model", <select aria-label="Revision image model" value={branchModel} onChange={event => changeDraft({ model: event.target.value })}>
          {choices.map(model => <option key={model} disabled={!enabledModels.includes(model)}>{model}</option>)}
        </select>)}
        {action === "more" && row("Generations", <select aria-label="Generations" value={count} onChange={event => changeDraft({ moreCount: Number(event.target.value) })}>
          {Array.from({ length: exploreMaxDirections }, (_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}
        </select>)}
        {action === "more" && row("Variation Strength", <div className="explore-range explore-variation">
          <input type="range" aria-label="Variation strength" aria-description={variationHelp} aria-valuetext={variationLabel}
            min="0" max="100" step="5" value={variation.strength}
            onChange={event => changeDraft({ variationStrength: Number(event.target.value) })} />
          <output>{variationLabel}</output>
        </div>, variationHelp)}
        {action === "combine" && <>
          {row("Direction A", <select aria-label="Direction A" value={data.selectedResultIndex} onChange={event => update(exploreSelectionPatch(data, Number(event.target.value)))}>
            {data.resultItems.map((item, i) => <option key={i} value={i}>{i + 1}. {item.label}</option>)}
          </select>)}
          {row("Direction B", <select aria-label="Direction B" value={second} onChange={event => changeDraft({ secondUrl: data.resultItems[event.target.value].url })}>
            <option disabled value="-1">Choose a second image</option>
            {data.resultItems.map((item, i) => item.url !== selected.url && <option key={i} value={i}>{i + 1}. {item.label}</option>)}
          </select>)}
        </>}
        {action === "edit" && <textarea className="explore-note explore-edit" aria-label="Edit image prompt" value={editedPrompt} maxLength={5000}
          placeholder="Image prompt" onChange={event => changeDraft({ editedPrompt: event.target.value })} />}
        {!direct && <textarea className="explore-note" aria-label="Revision note" value={note} maxLength={2000}
          placeholder={action === "combine" ? "What should come from A and B?" : action === "push" ? "What should go further? (optional)" : "What should change? What should stay the same?"}
          onChange={event => changeDraft({ [noteKey]: event.target.value })} />}
      </fieldset> : <fieldset className="explore-settings explore-quick" disabled={busy}>
        <div className={`explore-setting explore-models${mixing ? " mixing" : ""}`}>
          <div className="explore-model-heading">
            <span>{mixing ? "Image Models" : "Image Model"}</span>
            <label className="explore-mode" title={mixing ? `Turn off to keep only ${data.model}` : "Split the same number of directions across multiple image models"}>
              <input type="checkbox" checked={mixing} onChange={event => {
                setChoosingModels(event.target.checked);
                if (!event.target.checked && models.length > 1) chooseModels([data.model]);
              }} />Mix Models
            </label>
          </div>
          {mixing ? <div className="explore-model-list" role="group" aria-label="Explore image models">
            {choices.map(model => {
              const checked = counts.has(model);
              const available = enabledModels.includes(model);
              return <label key={model} className="explore-model-choice" title={!available ? modelOptions(model).issue || "Disabled in Settings" : model}>
                <input type="checkbox" aria-label={model} checked={checked} disabled={checked ? models.length === 1 : !available}
                  onChange={() => {
                    setChoosingModels(true);
                    chooseModels(checked ? models.filter(value => value !== model) : [...models, model]);
                  }} />
                <span>{model}</span>
                {checked && <output>{counts.get(model)} {counts.get(model) === 1 ? "image" : "images"}</output>}
              </label>;
            })}
          </div> : <select aria-label="Explore image model" value={data.model} onChange={event => chooseModels([event.target.value])}>
            {choices.map(model => <option key={model} disabled={!enabledModels.includes(model)}>{model}</option>)}
          </select>}
        </div>
        {row("Batch Size", <input aria-label="Batch size" type="number" min="1" max={exploreMaxDirections} value={data.directionCount} onChange={event => update({ directionCount: Number(event.target.value) })} />)}
      </fieldset>}
      <div className="explore-run-row">
        <button className="primary-button explore-run" disabled={blocked} title={runTitle} onClick={() => run(action)}>
          {busy ? <LoaderCircle size={17} className="explore-spinner" /> : reviewFirst ? <ListChecks size={17} /> : revising ? <Pencil size={16} /> : <Compass size={17} />}
          {busy ? "Working..." : runLabel}
        </button>
        {busy && <button className="explore-icon" title="Stop after the current request finishes" aria-label="Stop remaining generations" disabled={data.exploreStopRequested} onClick={() => update({ exploreStopRequested: true })}><Pause size={18} /></button>}
        {!busy && pending.length > 0 && !uncertain.length && <button title="Resume only unsubmitted or failed images using the saved plan and settings" onClick={() => run("retry")}><Play size={15} />Resume {pending.length}</button>}
      </div>
      {!busy && uncertain.length > 0 && <>
        <div className="explore-error" role="alert">{interruptionNotice}</div>
        {pending.length > 0 && <button title="Use the saved settings for unsent images only. Skip all previously attempted requests." onClick={() => run("unsent")}>
          <Play size={15} />{!showApiCosts ? unsentLabel : unsentCost == null ? `${unsentLabel} (Variable cost)` : formatPricedRunLabel(unsentLabel, unsentCost)}
        </button>}
      </>}
      {tooFew && <div className="explore-error" role="alert">Choose at least {models.length} directions or select fewer image models.</div>}
      {tooMany && <div className="explore-error" role="alert">Choose up to eight references, including selected directions.</div>}
      {!settingsValid && <div className="explore-error" role="alert">{unavailable
        ? modelOptions(unavailable).issue || `Enable ${unavailable} in Settings or choose another model.`
        : "Choose a supported format in Advanced."}</div>}
      <div className="explore-settings-heading">
        <button aria-expanded={data.settingsOpen} onClick={() => update({ settingsOpen: !data.settingsOpen })}><ChevronDown size={15} />Advanced</button>
        {!data.settingsOpen && <span className="explore-meta">{[data.creativeTask !== "Auto" && data.creativeTask, data.styleFamily !== "Auto" && data.styleFamily, data.gradePreset !== "None" && data.gradePreset, data.aspectRatio, data.resolution].filter(Boolean).join(" / ")}</span>}
        {!direct && <label className="explore-mode" title="Plan first, then edit or skip prompts before paying for images">
          <input type="checkbox" disabled={busy} checked={data.reviewPrompts} onChange={event => update({ reviewPrompts: event.target.checked })} />Review prompts
        </label>}
      </div>
      {data.settingsOpen && <fieldset className="explore-settings explore-advanced" disabled={busy}>
        <div className="explore-group">
          <strong><SlidersHorizontal size={14} />Art Direction</strong>
          <label className="explore-mode" title={directed ? "On: bolder interpretations of your Direction. Off: restrained changes. Both follow the batch instructions." : casting ? "On: broader casting within the brief. Off: closer matches to the role. Character and Image references preserve identity." : "On: contrasting camera, framing, palette, lighting and art direction within the chosen style. Off: restrained variations. Image / Product content and composition stay fixed unless the brief explicitly changes them."}>
            <input aria-label="Explore Mode" type="checkbox" checked={data.exploreMode} disabled={busy} onChange={event => update({ exploreMode: event.target.checked })} />Explore Mode
          </label>
        </div>
        {row("Creative Task", select("creativeTask", exploreTasks), "Realistic Character casts different people for one photographic role. Character Design explores silhouettes and costumes. Attach a Character to keep the same person.")}
        {row("Style Family", select("styleFamily", exploreStylesForTask(data.creativeTask)))}
        {row("Grade", select("gradePreset", exploreGrades))}
        {row("Reference Influence", select("referenceInfluence", exploreInfluences))}
        {row("Creative Range", <div className="explore-range"><input aria-label="Creative range" aria-description={creativeRangeHelp} type="range" min="0" max="100" step="5" value={data.creativeRange} onChange={event => update({ creativeRange: Number(event.target.value) })} /><output>{data.creativeRange}</output></div>, creativeRangeHelp)}
        <div className="explore-group"><strong>Output</strong></div>
        {row("Aspect Ratio", <select aria-label="Aspect ratio" value={data.aspectRatio} onChange={event => update({ aspectRatio: event.target.value })}>{!ratios.includes(data.aspectRatio) && <option disabled>{data.aspectRatio}</option>}{ratios.map(ratio => <option key={ratio}>{ratio}</option>)}</select>)}
        {row("Resolution", <select aria-label="Resolution" value={data.resolution} onChange={event => update({ resolution: event.target.value })}>{!resolutions.includes(data.resolution) && <option disabled>{data.resolution}</option>}{resolutions.map(value => <option key={value}>{value}</option>)}</select>)}
        {qualities.length > 0 && row(mixing && !revising ? "OpenAI Quality" : "Quality", <select aria-label="Quality" value={data.quality} onChange={event => update({ quality: event.target.value })}>{!qualities.includes(data.quality) && <option disabled>{data.quality}</option>}{qualities.map(value => <option key={value}>{value}</option>)}</select>)}
      </fieldset>}
    </>}
    {data.exploreProgress && (busy || data.status !== "complete") && <div className="explore-progress" role="status">{data.exploreStopRequested ? "Stopping after the current request..." : data.exploreProgress}</div>}
    {data.error && !(falIssue && data.error.startsWith(uncertain[0].error)) && <div className="explore-error" role="alert">{data.error}</div>}
    <section className="explore-references" aria-label="References">
      <div className="explore-settings-heading explore-reference-heading">
        {!referencesOpen && <CollapsedInputPorts node={node} ports={referencePorts} connectedPortKeys={connectedPortKeys} onExpand={() => setReferencesOpen(true)} />}
        <button aria-expanded={referencesOpen} onClick={() => setReferencesOpen(!referencesOpen)}><ChevronDown size={15} />References</button>
        <span className="explore-meta">{referencePorts.filter(port => incoming[port.id]?.length).map(port => port.label).join(" / ")}</span>
      </div>
      {referencesOpen && <div className="explore-inputs">{referencePorts.map(port => <NodeRow key={port.id} {...ports} label={port.label} inputPort={port}>
        <textarea readOnly rows={2} aria-label={`${port.label} reference`} disabled={!incoming[port.id]?.length}
          placeholder={port.label} value={exploreReferenceDescription(port.id, incoming[port.id])} />
      </NodeRow>)}</div>}
    </section>
  </div>;
}
