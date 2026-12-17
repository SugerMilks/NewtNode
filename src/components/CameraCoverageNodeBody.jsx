import React from "react";
import { useConfirmation } from "./ConfirmationDialog.jsx";
import { Camera, Play, CirclePlay, Pause, SkipBack, SkipForward, Trash2, ChevronLeft, ChevronRight, ChevronDown, Download, ScanEye, Sparkles, ArrowUpRight, RefreshCw, LoaderCircle, Aperture, X } from "lucide-react";
import { NodeRow, OutputPortRow } from "./NodePorts.jsx";
import { useCameraCoverage } from "./useCameraCoverage.js";
import { cameraCoverageModels, coverageShotItem, coverageOutputPatch, coverageRefineRatio,
  coverageLensOptions, coverageLensFramings, coverageLensSettings, coverageLensSource, coverageLensLabel, isCoverageImageJob } from "../cameraCoverage.js";
import { estimateImageRunCost, formatPricedRunLabel } from "../generationPricing.js";
import { setOutputItemDragData, finishOutputItemDragData, fullResolutionImageProps } from "../mediaAssets.js";
import "../cameraCoverage.css";

const IconButton = ({ title, children, ...props }) => <button type="button" className="coverage-icon" title={title} aria-label={title} {...props}>{children}</button>;
const timeLabel = time => `${Math.floor(time / 60).toString().padStart(2, "0")}:${(time % 60).toFixed(2).padStart(5, "0")}`;

export function CameraCoverageNodeBody({ node, config, sources = [], connected = false, onUpdate, workflowContext, onPreviewOpen,
  onConnectStart, onDisconnectInput, connectedPortKeys, imageModels = cameraCoverageModels, ratios = ["16:9", "1:1"], resolutions = ["2K"], qualities = [],
  modelPatch = model => ({ model }), provider = "fal", showApiCosts = false, api, refine, renderToolSwitcher }) {
  const [ask, confirmation] = useConfirmation(node.id);
  const enabledModels = imageModels.filter(model => cameraCoverageModels.includes(model));
  const { data, update, working, upscale, check, capture, refineShot, changeLens, release } = useCameraCoverage({ node, onUpdate, workflowContext, api, refine,
    refineOptions: { models: enabledModels, ratios, resolutions } });
  const videoRef = React.useRef(null), galleryRef = React.useRef(null);
  const [time, setTime] = React.useState(0), [duration, setDuration] = React.useState(0), [playing, setPlaying] = React.useState(false);
  const [scroll, setScroll] = React.useState({ left: 0, max: 0 });
  const [compare, setCompare] = React.useState(false);
  const master = connected ? sources[0] : data.masterImage;
  const pass = data.coveragePasses.find(p => p.id === data.coveragePassId) || data.coveragePasses.at(-1);
  const shot = data.coverageShots.find(s => s.id === data.coverageShotId), item = coverageShotItem(shot);
  const lensSettings = coverageLensSettings(shot), lensSource = coverageLensSource(shot);
  const view = data.coverageView === "shot" && shot ? "shot"
    : data.coverageView === "master" && master ? "master" : pass ? "pass" : shot ? "shot" : "master";
  const shotBusy = data.coverageShotJobs.some(job => job.shotId === shot?.id);
  const activeShotJobs = new Map(data.coverageShotJobs.filter(job => ["submitting", "queued", "running", "saving"].includes(job.status)).map(job => [job.shotId, job]));
  const jobs = [data.coverageJob, ...data.coverageShotJobs].filter(Boolean);
  const validRefine = enabledModels.includes(data.model) && resolutions.includes(data.resolution);
  const ports = { node, onConnectStart, onDisconnectInput, connectedPortKeys };
  const price = (label, amount) => showApiCosts ? amount == null ? `${label} (Variable cost)` : formatPricedRunLabel(label, amount) : label;
  const editShots = (shots, selected = data.coverageShotId) => update(coverageOutputPatch(shots, selected));
  const patchShot = patch => editShots(data.coverageShots.map(s => s.id === shot.id ? { ...s, ...patch } : s));
  const seek = value => { if (!videoRef.current) return; videoRef.current.currentTime = Math.max(0, Math.min(Math.max(0, duration - 1 / (pass?.fps || 24)), value)); setTime(videoRef.current.currentTime); };
  const togglePlay = () => { const video = videoRef.current; if (video) video.paused ? video.play().catch(e => update({ error: e.message })) : video.pause(); };
  const selectShot = id => { setCompare(false); update({ ...coverageOutputPatch(data.coverageShots, id), coverageView: "shot" }); };
  const syncScroll = () => { const el = galleryRef.current; if (el) setScroll({ left: el.scrollLeft, max: Math.max(0, el.scrollWidth - el.clientWidth) }); };
  React.useEffect(() => { setTime(0); setPlaying(false); setDuration(pass?.duration || 0); }, [pass?.id]);
  React.useEffect(() => {
    const el = galleryRef.current; if (!el) return;
    const observer = new ResizeObserver(syncScroll); observer.observe(el); syncScroll();
    return () => observer.disconnect();
  }, [data.coverageShots.length]);
  const closestRatio = () => coverageRefineRatio(shot, ratios);
  const dragProps = media => ({ draggable: Boolean(media?.url),
    onDragStart: event => { event.stopPropagation(); setOutputItemDragData(event.dataTransfer, media); },
    onDragEnd: event => finishOutputItemDragData(media, event) });
  const displayedItem = view === "shot" ? compare ? { ...item, url: shot?.originalUrl } : item : { ...master, type: "image" };
  return <div className="node-body camera-coverage-body" tabIndex={0} onKeyDown={event => {
    if (/INPUT|TEXTAREA|SELECT|BUTTON|A/.test(event.target.tagName) || event.metaKey || event.ctrlKey || event.altKey) return;
    if (view === "pass" && pass && [" ", "ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault(); event.stopPropagation();
      if (event.key === " ") togglePlay(); else seek(time + (event.key === "ArrowRight" ? 1 : -1) / (pass.fps || 24));
    }
  }}>
    {confirmation}
    {renderToolSwitcher?.(jobs.length > 0 || Object.values(working).some(Boolean))}
    <div className="coverage-source-row">
      <NodeRow label="Master image" inputPort={config.input[0]} {...ports}>
        <span className="coverage-source-name" title={master?.label}>{master?.label || (connected ? "Waiting for connected image" : "No image")}</span>
      </NodeRow>
    </div>
    <div className="coverage-monitor-toolbar">
      <div className="coverage-tabs" role="tablist" aria-label="Coverage monitor">
        {[["master", "Master"], ["pass", "Pass"], ["shot", "Shot"]].map(([key, label]) => <button key={key} role="tab" aria-selected={view === key} disabled={key === "shot" ? !shot : key === "pass" ? !pass : !master}
          onClick={() => { videoRef.current?.pause(); update({ coverageView: key }); }}>{label}</button>)}
      </div>
      {view === "pass" && pass && <select aria-label="Camera pass" value={pass.id} onChange={e => update({ coveragePassId: e.target.value, ...(e.target.value === data.coverageReadyPassId ? { coverageReadyPassId: "" } : {}) })}>{data.coveragePasses.map(p => <option key={p.id} value={p.id}>{p.label}{p.id === data.coverageReadyPassId ? " (new)" : ""}</option>)}</select>}
      {data.coverageReadyPassId && <IconButton title="View newly completed camera pass" onClick={() => update({ coveragePassId: data.coverageReadyPassId, coverageView: "pass", coverageReadyPassId: "" })}><CirclePlay size={17} /></IconButton>}
      {view === "shot" && item && <IconButton title="Compare original (hold)" aria-pressed={compare} onPointerDown={e => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); setCompare(true); }} onPointerUp={() => setCompare(false)} onPointerCancel={() => setCompare(false)} onKeyDown={e => { if (e.key === " ") setCompare(true); }} onKeyUp={() => setCompare(false)}><ScanEye size={17} /></IconButton>}
      <span className="coverage-spacer" />
      {(view === "pass" ? pass?.url : view === "master" ? master?.url : item?.url) && <a className="coverage-icon" title="Download displayed media" aria-label="Download displayed media" href={view === "pass" ? pass.url : view === "master" ? master.url : item.url} download><Download size={17} /></a>}
    </div>
    <div className="coverage-monitor" tabIndex={0} aria-label="Camera monitor" onPointerDown={e => { e.stopPropagation(); e.currentTarget.focus({ preventScroll: true }); }}>
      {view === "pass" && pass ? <video key={pass.id} ref={videoRef} src={pass.url} playsInline preload="metadata" muted
        onLoadedMetadata={e => setDuration(e.target.duration)} onTimeUpdate={e => setTime(e.target.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onClick={togglePlay} onError={() => update({ error: "This pass could not be played. Check that its saved video is available." })} />
        : (view === "shot" ? item?.url : master?.url) ? <img src={displayedItem.url} alt={view === "shot" ? shot.label : "Master image"} {...dragProps(displayedItem)}
          onDoubleClick={() => onPreviewOpen?.(view === "shot" ? { ...item, url: compare ? shot.originalUrl : item.url } : master)} />
          : <Camera size={42} aria-label="No camera pass yet" />}
    </div>
    {view === "pass" && pass && <div className="coverage-transport" onPointerDown={e => e.stopPropagation()}>
      <IconButton title={playing ? "Pause (Space)" : "Play (Space)"} onClick={togglePlay}>{playing ? <Pause size={18} /> : <Play size={18} />}</IconButton>
      <IconButton title="Previous frame (Left arrow)" onClick={() => seek(time - 1 / (pass.fps || 24))}><SkipBack size={16} /></IconButton>
      <input aria-label="Camera pass playhead" type="range" min="0" max={Math.max(0, duration - 1 / (pass.fps || 24))} step={1 / (pass.fps || 24)} value={Math.min(time, Math.max(0, duration - 1 / (pass.fps || 24)))} onChange={e => { videoRef.current?.pause(); seek(Number(e.target.value)); }} />
      <IconButton title="Next frame (Right arrow)" onClick={() => seek(time + 1 / (pass.fps || 24))}><SkipForward size={16} /></IconButton>
      <output>{timeLabel(time)}</output>
      <IconButton title="Capture full-resolution PNG at playhead" disabled={Boolean(working.capture) || !duration} onClick={() => { videoRef.current?.pause(); capture(pass, Math.min(time, duration - 1 / (pass.fps || 24))); }}><Camera size={19} /></IconButton>
    </div>}
    <div className="coverage-auto-refine"><label title="After each capture, run one billed refinement with the selected model. The original is always saved first. Existing shots are not rerun.">
      <button type="button" role="switch" aria-label="Auto Refine" aria-checked={data.coverageAutoRefine} onClick={() => update({ coverageAutoRefine: !data.coverageAutoRefine })}><span /></button>
      <span>Auto Refine</span></label><span className="coverage-muted">{data.model}</span>
      {showApiCosts && data.coverageAutoRefine && <span className="coverage-muted">{price("Per capture", estimateImageRunCost({ ...data, aspectRatio: closestRatio(), provider, referenceCount: 1, batchCount: 1 }))}</span>}
    </div>
    <div className="coverage-shot-heading"><span>Shots <span className="coverage-muted">{data.coverageShots.length}</span></span><OutputPortRow port={config.output[0]} label="Selected shot" {...ports} /></div>
    {data.coverageShots.length > 0 && <>
      <div className="coverage-gallery" ref={galleryRef} onScroll={syncScroll} onPointerDown={e => e.stopPropagation()}>
        {data.coverageShots.map(s => {
          const job = activeShotJobs.get(s.id), progress = job ? `${job.kind === "upscale" ? "Upscaling" : job.kind === "lens" ? "Changing lens for" : "Refining"} ${s.label}` : "";
          return <button key={s.id} className={s.id === shot?.id ? "selected" : ""} aria-label={`Select ${s.label}`} aria-pressed={s.id === shot?.id} aria-busy={Boolean(job)} title={progress || s.label} onClick={() => selectShot(s.id)} {...dragProps(coverageShotItem(s))}>
            <span className="coverage-thumbnail">
              <img {...fullResolutionImageProps(coverageShotItem(s))} src={coverageShotItem(s)?.thumbnailUrl || coverageShotItem(s)?.url} alt={s.label} draggable={false} loading="lazy" />
              {job && <span className="coverage-shot-progress" role="img" aria-label={progress}><LoaderCircle size={16} className="coverage-shot-spinner" aria-hidden="true" /></span>}
            </span>
            <span className="coverage-shot-label">{s.label}</span>
          </button>;
        })}
      </div>
      <div className="coverage-gallery-scroll" onPointerDown={e => e.stopPropagation()}>
        <IconButton title="Scroll shots left" disabled={scroll.left <= 0} onClick={() => { galleryRef.current.scrollLeft -= 250; }}><ChevronLeft size={16} /></IconButton>
        <input type="range" aria-label="Scroll saved shots" min="0" max={scroll.max} value={Math.min(scroll.left, scroll.max)} disabled={!scroll.max} onChange={e => { galleryRef.current.scrollLeft = Number(e.target.value); }} />
        <IconButton title="Scroll shots right" disabled={scroll.left >= scroll.max - 1} onClick={() => { galleryRef.current.scrollLeft += 250; }}><ChevronRight size={16} /></IconButton>
      </div>
    </>}
    {shot && <div className="coverage-shot-controls">
      <div className="coverage-shot-tools">
        <input aria-label="Shot name" value={shot.label} maxLength={120} onChange={e => patchShot({ label: e.target.value })} onBlur={() => { if (!shot.label.trim()) patchShot({ label: "Shot" }); }} />
        <select aria-label="Shot version" value={shot.versionId} onChange={e => patchShot({ versionId: e.target.value })}>{shot.versions.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}</select>
        {[-1, 1].map(direction => <IconButton key={direction} title={direction < 0 ? "Move shot earlier" : "Move shot later"} disabled={data.coverageShots.indexOf(shot) + direction < 0 || data.coverageShots.indexOf(shot) + direction >= data.coverageShots.length} onClick={() => {
          const shots = [...data.coverageShots], index = shots.indexOf(shot); [shots[index], shots[index + direction]] = [shots[index + direction], shots[index]]; editShots(shots);
        }}>{direction < 0 ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}</IconButton>)}
        <IconButton title="Remove shot from node only; saved files are kept" disabled={shotBusy} onClick={() => editShots(data.coverageShots.filter(s => s.id !== shot.id))}><Trash2 size={16} /></IconButton>
      </div>
      <div className="coverage-enhance">
        <select aria-label="Upscale factor" value={data.upscaleFactor} onChange={e => update({ upscaleFactor: Number(e.target.value) })}><option value="2">2x</option><option value="4">4x</option></select>
        <button title="Fal Topaz High Fidelity V2. No face reconstruction. Keeps the original as a separate version." disabled={shotBusy} onClick={() => upscale(item.url, shot.id)}><ArrowUpRight size={16} />{price("Upscale", null)}</button>
        <button title="Improve realism and detail with the selected image model. AI may alter details; compare with the preserved original." disabled={shotBusy || !validRefine} onClick={() => refineShot(shot, closestRatio())}><Sparkles size={16} />{price("Refine", estimateImageRunCost({ ...data, aspectRatio: closestRatio(), provider, referenceCount: 1, batchCount: 1 }))}</button>
      </div>
      <div className="coverage-lens-controls" onPointerDown={e => e.stopPropagation()}>
        <label title="AI lens interpretation in full-frame equivalents, not calibrated optics. 8mm Fisheye adds intentional curved-edge distortion; other lenses are rectilinear. Original leaves the selected version unchanged; use Shot version to return to an earlier image.">Lens
          <select aria-label="Shot lens" value={lensSettings.lensTarget} onChange={e => patchShot({ lensTarget: e.target.value })}>
            <option value="original">Original</option>{coverageLensOptions.map(mm => <option key={mm} value={mm}>{coverageLensLabel(mm)}</option>)}
          </select>
        </label>
        <label title="Keep Camera Position changes the field of view without camera travel. Keep Subject Size also moves the virtual camera to retain subject framing, changing perspective. Newly exposed areas are inferred by AI.">Framing
          <select aria-label="Lens framing" value={lensSettings.lensFraming} disabled={lensSettings.lensTarget === "original"} onChange={e => patchShot({ lensFraming: e.target.value })}>
            {Object.entries(coverageLensFramings).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button title={`Create a new lens interpretation from this shot's first original refinement, or its original capture if unrefined, using ${data.model}. Never builds on a previous lens edit. One billed image edit; originals are kept. AI can alter details. This does not change the saved camera pass.`}
          disabled={shotBusy || !validRefine || !lensSource || lensSettings.lensTarget === "original"} onClick={() => changeLens(shot)}>
          <Aperture size={16} />{price("Change Lens", estimateImageRunCost({ ...data, aspectRatio: coverageRefineRatio(shot, ratios, lensSource), provider, referenceCount: 1, batchCount: 1 }))}
        </button>
      </div>
    </div>}
    <button className="coverage-settings-toggle" aria-expanded={data.settingsOpen} onClick={() => update({ settingsOpen: !data.settingsOpen })}><ChevronDown size={16} />Settings</button>
    {data.settingsOpen && <div className="coverage-settings">
      <div className="coverage-setting-grid coverage-refine-settings">
        <label>Refinement model<select aria-label="Refinement model" value={data.model} onChange={e => update(modelPatch(e.target.value))}>{!enabledModels.includes(data.model) && <option value={data.model}>{data.model} (disabled)</option>}{enabledModels.map(m => <option key={m}>{m}</option>)}</select></label>
        <label>Refinement size<select aria-label="Refinement size" value={data.resolution} onChange={e => update({ resolution: e.target.value })}>{resolutions.map(r => <option key={r}>{r}</option>)}</select></label>
        {qualities.length > 0 && <label>Quality<select value={qualities.includes(data.quality) ? data.quality : "high"} onChange={e => update({ quality: e.target.value })}>{qualities.map(q => <option key={q}>{q}</option>)}</select></label>}
      </div>
    </div>}
    {jobs.map(job => <div key={job.id} className="coverage-job-entry" data-job-id={job.id}>
      <div className="coverage-job"><span role="status">{job.kind === "pass" ? "Camera pass" : `${data.coverageShots.find(s => s.id === job.shotId)?.label || "Shot"} - ${job.kind === "refine" ? "Refine" : job.kind === "lens" ? "Change Lens" : "Upscale"}`}: {job.status}</span>
        {!isCoverageImageJob(job) && <IconButton title="Check existing request; never submits again" disabled={job.status === "submitting"} onClick={() => check(job.id)}><RefreshCw size={16} /></IconButton>}
        {(!isCoverageImageJob(job) || ["failed", "interrupted"].includes(job.status)) && <IconButton title="Release this job from the node. Does not cancel the provider request." onClick={async () => { if (await ask({ title: "Release this job?", kind: "warning", action: "Release", message: "This does not cancel the provider request or its charge. Check History and the provider before starting another." })) release(job.id); }}><X size={16} /></IconButton>}
      </div>
      {job.error && <div className="node-error" role="alert">{job.error}</div>}
    </div>)}
    {working.capture && <div className="coverage-muted" role="status">Saving full-resolution frame...</div>}
    {data.error && <div className="node-error" role="alert">{data.error}</div>}
  </div>;
}
