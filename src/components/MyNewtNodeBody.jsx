import { Check, ChevronDown, Pause, Play, RefreshCw, Send, ShieldCheck, Square, Undo2, Unlock } from "lucide-react";
import { CollapsedInputPorts, NodeRow } from "./NodePorts.jsx";
import { myNewtBudgetLabels, myNewtSettings } from "../myNewt/contract.js";
import { myNewtIntelligenceLevels, myNewtReasoningModes } from "../myNewt/intelligence.js";
import { useMyNewtVoice } from "../myNewt/useMyNewtVoice.js";
import { applyMyNewtVoiceTranscript } from "../myNewt/voiceCommands.js";
import { useRef, useState } from "react";
import { MyNewtVoiceButton } from "./MyNewtVoiceButton.jsx";
import { MyNewtTaskDetails } from "./MyNewtTaskDetails.jsx";
import { MyNewtRemoteSettings } from "./MyNewtRemoteSettings.jsx";
import { imageModelOptions, videoModelOptions } from "../modelOptions.js";
import { NewtSkillsEditor } from "./NewtSkillsEditor.jsx";
import { NewtLearningControls } from "./NewtLearningControls.jsx";

function NewtBudgets({ settings, patch, usage, projectUsage }) {
  const overall = usage?.overall || projectUsage;
  return <details className="my-newt-budgets">
    <summary>Budgets</summary>
    <div className="my-newt-budget-grid">
      <div><span>Scope</span><span>Remaining</span><span>Limit ($)</span></div>
      {Object.entries({ ...myNewtBudgetLabels, overall: "Overall" }).map(([key, label]) => {
        const project = key === "overall";
        const limit = project ? settings.budget : settings.taskBudgets[key];
        const entry = project ? overall : usage?.[key];
        const remaining = Math.max(0, limit - (entry?.spent || 0) - (entry?.reserved || 0));
        const scope = project ? "project" : "task";
        return <label key={key} title={entry ? `$${entry.spent.toFixed(2)} spent, $${entry.reserved.toFixed(2)} reserved` : undefined}>
          <span>{label} <small>{scope}</small></span>
          <output>{!entry && project ? "-" : `$${remaining.toFixed(2)}`}</output>
          <input aria-label={`${label} ${scope} budget`} type="number" min="0" max="1000" step="0.01" value={limit}
            onChange={event => {
              const amount = Number(event.target.value);
              patch(project ? { budget: amount } : { taskBudgets: { ...settings.taskBudgets, [key]: amount } });
            }} />
        </label>;
      })}
    </div>
    {settings.allowUnpricedGenerations && <p className="my-newt-message" role="status">Unknown charges are not included in the budget. Total spend may exceed it.</p>}
  </details>;
}

export function MyNewtNodeBody({ node, config, incoming, onUpdate, onConnectStart, onDisconnectInput, connectedPortKeys, controller, hidden }) {
  const [drawer, setDrawer] = useState("closed");
  const settingsOpen = drawer !== "closed";
  const referencesOpen = drawer === "references";
  const collapsedInputs = config.input.length > 0 && !referencesOpen && <CollapsedInputPorts node={node} ports={config.input}
    connectedPortKeys={connectedPortKeys} onExpand={() => setDrawer("references")} />;
  const [voiceMessage, setVoiceMessage] = useState({ scope: "", text: "" });
  const voiceDraft = useRef(null);
  const note = node.data.myNewtNote || "";
  const setNote = (value) => {
    const next = typeof value === "function" ? value(voiceDraft.current.note) : value;
    voiceDraft.current.note = next;
    onUpdate(node.id, { myNewtNote: next });
  };
  const { job, error, busy, control, projectId, projectName, history = [], selectTask, focusNode, localPreview, protectedNodes = [], releaseProtection } = controller || {};
  const summary = job?.id === node.data.jobId && job?.nodeId === node.id ? job : node.data.myNewtSummary;
  const status = summary?.status || "ready";
  const terminal = !node.data.jobId || ["complete", "stopped"].includes(status);
  const completedBrief = job?.status === "complete" && node.data.brief?.trim() === job.brief?.trim();
  const voiceTarget = terminal && !job ? "brief" : "note";
  const voiceScope = JSON.stringify([projectId, node.canvasId, node.id, node.data.jobId, terminal, voiceTarget]);
  voiceDraft.current = { scope: voiceScope, note };
  const running = status === "running";
  const settings = myNewtSettings(node.data);
  const unpricedWarning = !settings.localOnly && localPreview?.route !== "local" && settings.allowUnpricedGenerations
    && (settings.allowImages || settings.allowVideos)
    ? `${settings.autoReview ? "Auto Review can run unpriced generations without approval." : "Unpriced generations are allowed."} Unknown charges can exceed task and project limits.`
    : undefined;
  const intelligenceIndex = myNewtIntelligenceLevels.findIndex((level) => level.value === settings.intelligence);
  const patch = (value) => onUpdate(node.id, value);
  const voice = useMyNewtVoice({
    scope: voiceScope,
    context: { projectId, projectName, nodeId: node.id },
    disabled: busy || settings.localOnly || hidden,
    onTranscript: (text, intent) => {
      const target = voiceTarget;
      void applyMyNewtVoiceTranscript({ transcript: text, intent, current: target === "brief" ? node.data.brief : note,
        target, terminal, busy, control, setDraft: (value) => target === "brief" ? patch({ brief: value }) : setNote(value),
        clearDraft: (expected) => { if (voiceDraft.current.scope === voiceScope && voiceDraft.current.note === expected) setNote(""); }
      }).then((text) => setVoiceMessage({ scope: voiceScope, text })).catch((err) => setVoiceMessage({ scope: voiceScope, text: err.message || "Direction saved. Could not submit the task." }));
    }
  });
  return <div className="node-body my-newt-body">
    <div className="my-newt-brief voice-entry">
      <textarea aria-label="Newt brief" placeholder="What would you like to create?" value={node.data.brief || ""}
        onChange={(event) => patch({ brief: event.target.value })} readOnly={!terminal} disabled={voice.active && voiceTarget === "brief"} />
      {voiceTarget === "brief" && !settings.localOnly && <MyNewtVoiceButton voice={voice} disabled={busy} sendLabel="Start task with voice" />}
    </div>
    {terminal && !completedBrief && localPreview?.route === "blocked" && <p className="my-newt-message error" role="status">{localPreview.error}</p>}
    {voice.error && <p className="my-newt-message error" role="alert">{voice.error}</p>}
    {!voice.active && voiceMessage.scope === voiceScope && voiceMessage.text && <p className="my-newt-message" role="status">{voiceMessage.text}</p>}
    <MyNewtTaskDetails job={job} focusNode={focusNode} />
    <div className="my-newt-controls">
      {terminal ? <button className="node-run" title={unpricedWarning} disabled={busy || voice.active || !node.data.brief?.trim() || localPreview?.route === "blocked"} onClick={() => control("start")}><Play size={15} />Start task</button>
        : running ? <button className="node-run" disabled={busy} onClick={() => control("pause")}><Pause size={15} />Pause</button>
          : <button className="node-run" disabled={busy || voice.active || !job || (status === "approval" && !job.pending?.preview && !note.trim())} onClick={async () => { if (await control(status === "plan-approval" ? "approve-plan" : status === "approval" ? "approve" : "resume", note)) setNote(""); }}>{["approval", "plan-approval"].includes(status) ? <Check size={15} /> : <Play size={15} />}{note.trim() ? "Update direction" : status === "plan-approval" ? "Approve plan" : status === "approval" ? "Approve run" : "Resume"}</button>}
      {!terminal && <button className="my-newt-icon" title="Stop task" aria-label="Stop Newt task" disabled={busy} onClick={() => control("stop")}><Square size={15} /></button>}
      {error && !job && node.data.jobId && <button className="my-newt-icon" title="Clear unavailable task connection" aria-label="Clear unavailable Newt task" onClick={() => patch({ jobId: "", myNewtSummary: null })}><RefreshCw size={15} /></button>}
      {job?.checkpoint && !running && <button className="my-newt-icon" title={`Restore checkpoint: ${job.checkpoint.name}`} aria-label="Restore task checkpoint" disabled={busy} onClick={() => control("restore")}><Undo2 size={15} /></button>}
    </div>
    {(error || summary?.message) && <p className={error ? "my-newt-message error" : "my-newt-message"} role="status">{error || summary.message}</p>}
    {voiceTarget === "note" && <div className="my-newt-note voice-entry">
      <textarea aria-label="Newt additional direction" placeholder={terminal ? "Continue this task..." : "Add a note..."}
        value={note} onChange={(event) => setNote(event.target.value)} disabled={voice.active} />
      {!settings.localOnly && <MyNewtVoiceButton voice={voice} disabled={busy} sendLabel={terminal ? "Continue task with voice" : "Send voice note"} />}
      {!voice.active && <button className="my-newt-icon" title={terminal ? "Continue task with a new budget allowance" : "Send note"}
        aria-label={terminal ? "Continue Newt task" : "Send Newt note"} disabled={busy || !note.trim()}
        onClick={async () => { if (await control(terminal ? "continue" : "note", note)) setNote(""); }}><Send size={15} /></button>}
    </div>}
    <div className="my-newt-disclosure">
      {!settingsOpen && collapsedInputs}
      <button type="button" aria-expanded={settingsOpen} aria-controls={`${node.id}-settings`}
        onClick={() => setDrawer(settingsOpen ? "closed" : "settings")}><ChevronDown size={15} />Settings</button>
    </div>
    <div className="my-newt-settings" id={`${node.id}-settings`} hidden={!settingsOpen}>
      <div className="my-newt-disclosure">
        {settingsOpen && collapsedInputs}
        <button type="button" aria-expanded={referencesOpen} aria-controls={`${node.id}-references`}
          onClick={() => setDrawer(referencesOpen ? "settings" : "references")}><ChevronDown size={15} />References</button>
      </div>
      <div className="my-newt-inputs" id={`${node.id}-references`} hidden={!referencesOpen}>
        {referencesOpen && config.input.map(port => {
          const names = (incoming[port.id] || []).map(item => item.source?.data?.characterName || item.source?.data?.title || "Asset").join(", ");
          return <NodeRow key={port.id} node={node} inputPort={port} label={port.label} onConnectStart={onConnectStart}
            onDisconnectInput={onDisconnectInput} connectedPortKeys={connectedPortKeys}>
            <span className="my-newt-asset-label" title={names}>{names || "0"}</span>
          </NodeRow>;
        })}
      </div>
      {!!history.length && <label className="my-newt-history">Task history<select aria-label="Newt task history" value={node.data.jobId || ""} disabled={busy || !terminal} onChange={(event) => selectTask(event.target.value)}><option value="">New task</option>{history.map((item) => <option key={item.id} value={item.id}>{new Date(item.startedAt).toLocaleDateString()} - {item.brief.slice(0, 80)}</option>)}</select></label>}
      <NewtLearningControls key={projectId} learning={controller?.learning} />
      {!!protectedNodes.length && <div className="my-newt-approved" aria-label="Approved work">
        <strong>Approved work</strong>
        {protectedNodes.map((item) => <div key={item.id} className="my-newt-approved-row">
          <ShieldCheck size={15} aria-hidden="true" />
          <span title={item.data.title || item.type}>{item.data.title || item.type}</span>
          <button type="button" className="my-newt-icon" title="Release protection from Newt" aria-label={`Release protection for ${item.data.title || item.type}`} disabled={busy || !["ready", "paused", "waiting", "complete", "stopped"].includes(status)} onClick={() => releaseProtection(item.id)}><Unlock size={15} /></button>
        </div>)}
      </div>}
      <label title="Only exact local shortcuts may run. Unsupported or creative requests stay in the draft; no paid AI fallback."><input type="checkbox" checked={settings.localOnly} onChange={(event) => patch({ localOnly: event.target.checked })} />Local actions only</label>
      <label>Reasoning mode<select aria-label="Newt reasoning mode" value={settings.reasoningMode} title="Auto uses Luna for routine tasks, Sol for creative work and Astra for complex planning, visual review and troubleshooting. Economy stays on Luna. Best uses GPT-6.3 Astra (GPT-6 Astra on Atlas)." onChange={(event) => patch({ reasoningMode: event.target.value })}>{myNewtReasoningModes.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}</select></label>
      {job?.profile && <div className="my-newt-model" title={job.profile.reason}>{job.profile.model} - {job.profile.effort}</div>}
      <label className="my-newt-intelligence" htmlFor={`${node.id}-intelligence`}>
        <span>Creative reasoning <output>{myNewtIntelligenceLevels[intelligenceIndex].label}</output></span>
        <input id={`${node.id}-intelligence`} aria-label="Newt intelligence" type="range" min="0" max="4" step="1" value={intelligenceIndex} disabled={settings.reasoningMode === "economy"} aria-valuetext={myNewtIntelligenceLevels[intelligenceIndex].label} title="Sets reasoning effort for Sol and Astra. Routine and Economy operations use Luna Medium. Image/video quality settings remain unchanged." onChange={(event) => patch({ intelligence: myNewtIntelligenceLevels[Number(event.target.value)].value })} />
      </label>
      {[["allowExisting", "Edit existing nodes"], ["allowImages", "Generate images"], ["allowVideos", "Generate videos"], ["allowMediaInspection", "Inspect attached media"]].map(([key, label]) => <label key={key}><input type="checkbox" checked={settings[key]} onChange={(event) => patch({ [key]: event.target.checked })} />{label}</label>)}
      <NewtBudgets settings={settings} patch={patch} usage={job?.budgetUsage} projectUsage={controller?.projectUsage} />
      <label>Step limit<input type="number" min="1" max="100" value={settings.maxSteps} onChange={(event) => patch({ maxSteps: Number(event.target.value) })} /></label>
      <label>Time limit (minutes)<input type="number" min="1" max="240" value={settings.maxMinutes} onChange={(event) => patch({ maxMinutes: Number(event.target.value) })} /></label>
      <MyNewtRemoteSettings remote={controller?.remote} />
      <details className="my-newt-advanced"><summary>Advanced</summary><div className="my-newt-review-settings">
        <NewtSkillsEditor />
        {[["favoriteImageModel", "Favorite image model", imageModelOptions, controller?.modelOptions?.image], ["favoriteVideoModel", "Favorite video model", videoModelOptions, controller?.modelOptions?.video]].map(([key, label, models, enabledModels = models]) => <label className="my-newt-favorite-model" key={key} title="Preferred for new compatible nodes and preset copies created by Newt. Saved presets and existing nodes stay unchanged. Explicitly requested models take priority.">
          <span>{label}</span><select aria-label={label} value={settings[key]} onChange={(event) => patch({ [key]: event.target.value })}>
            <option value="">No preference</option>
            {models.map((model) => <option key={model} value={model} disabled={!enabledModels.includes(model)}>{model}{enabledModels.includes(model) ? "" : " (disabled)"}</option>)}
          </select>
        </label>)}
        <label title="Automatically proceed through plans and runs within your budget and permissions. Missing requirements and uncertain provider charges still pause the task."><input type="checkbox" checked={settings.autoReview} onChange={(event) => patch({ autoReview: event.target.checked })} />Auto Review</label>
        <label title="Allow image and video requests without a price estimate. Unknown charges are tracked separately, so the total budget cannot be guaranteed. Known-cost limits and interrupted-run protections still apply."><input type="checkbox" checked={settings.allowUnpricedGenerations} onChange={(event) => patch({ allowUnpricedGenerations: event.target.checked })} />Allow Unpriced Generations</label>
        {[["approvePlan", "Approve workflow plan"], ["approveRuns", "Approve each node run"]].map(([key, label]) => <label key={key} className={settings.autoReview ? "my-newt-review-disabled" : undefined}><input type="checkbox" checked={!settings.autoReview && settings[key]} disabled={settings.autoReview} onChange={(event) => patch({ [key]: event.target.checked })} />{label}</label>)}
      </div></details>
    </div>
    {!!job?.activity?.length && <details><summary>Activity ({job.steps} steps)</summary><ol className="my-newt-activity">{job.activity.map((item) => <li key={item.id}><time>{new Date(item.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>{item.text}</li>)}</ol></details>}
  </div>;
}
