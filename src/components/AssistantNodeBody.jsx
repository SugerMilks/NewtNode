import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, Check, ChevronDown, Download, LoaderCircle, Maximize2, MessageSquareText, PanelRightClose, PanelRightOpen, ScanEye, Settings, Square, WandSparkles, X } from "lucide-react";
import { fullResolutionImageProps } from "../mediaAssets.js";
import { assistantLimits } from "../assistantConversation.js";
import { assistantTitle, assistantTarget, assistantLinkedImages, assistantLinkedImagePatch } from "../assistantGraph.js";
import { assistantQuickActions, revisionNoteLimit } from "../assistantQuickActions.js";
import { useMyNewtVoice } from "../myNewt/useMyNewtVoice.js";
import { appendDictation } from "../myNewt/voiceConfig.js";
import { MyNewtVoiceButton } from "./MyNewtVoiceButton.jsx";
import { OutputPortRow, PortHandle } from "./NodePorts.jsx";
import "../assistant.css";

const stopPropagation = event => event.stopPropagation();
const textValue = value => typeof value === "string" ? value : "";

function IconButton({ title, children, ...props }) {
  return <button type="button" className="assistant-icon-button" title={title} aria-label={title} {...props}>{children}</button>;
}

function AssistantSwitch({ label, checked, onChange, title, disabled = false }) {
  return <div className="assistant-switch-row">
    <span>{label}</span>
    <button type="button" className="assistant-switch" role="switch" aria-label={label} aria-checked={checked}
      title={title} disabled={disabled} onClick={() => onChange(!checked)}><span /></button>
  </div>;
}

function Disclosure({ label, children, className = "" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <section className={`assistant-disclosure ${className}`}>
    <button type="button" className="assistant-disclosure-toggle" aria-expanded={open} aria-controls={id}
      title={`${open ? "Collapse" : "Expand"} ${label.toLowerCase()}`} onClick={() => setOpen(value => !value)}>
      <ChevronDown size={14} aria-hidden="true" /><span>{label}</span>
    </button>
    <div id={id} className="assistant-disclosure-content" hidden={!open}>{children}</div>
  </section>;
}

function AssetImage({ item, onPreview, className = "" }) {
  const [failedUrl, setFailedUrl] = useState("");
  const failed = failedUrl === item.url;
  const canPreview = Boolean(onPreview && !failed);
  const preview = () => { if (canPreview) onPreview({ ...item, type: "image" }); };
  return <div className={`assistant-asset ${className}`} role={canPreview ? "button" : undefined}
    tabIndex={canPreview ? 0 : undefined} aria-label={canPreview ? `Preview ${item.label || "generated image"}` : undefined}
    aria-haspopup={canPreview ? "dialog" : undefined} title={canPreview ? "Double-click to preview full image" : item.label}
    onDoubleClick={event => { event.stopPropagation(); preview(); }}
    onKeyDown={event => {
      if (canPreview && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); event.stopPropagation(); preview(); }
    }}>
    {failed ? <span className="assistant-empty" role="status">Image unavailable</span>
      : <img src={item.url} alt={item.label || "Generated image"} {...fullResolutionImageProps(item)}
        loading="lazy" decoding="async" draggable={false} onError={() => setFailedUrl(item.url)} />}
  </div>;
}

export function Conversation({ messages, onPreview }) {
  const list = useRef(null);
  const follow = useRef(true);
  const last = messages.at(-1);
  useEffect(() => {
    if (follow.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages.length, last?.id, last?.content, last?.imageUrl]);
  return <div ref={list} className="assistant-conversation" role="log"
    aria-label="Conversation messages" aria-live="polite" aria-relevant="additions text" tabIndex={0}
    onScroll={event => {
      const element = event.currentTarget;
      follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48;
    }}>
    {!messages.length && <p className="assistant-empty">No messages yet</p>}
    {messages.map((message, index) => <article key={message.id || index} className={`assistant-message ${message.role === "user" ? "user" : "assistant"}`}>
      <span className="assistant-message-role">{message.role === "user" ? "You" : "Chat Model"}</span>
      {message.content && <p>{message.content}</p>}
      {message.prompt && <details className="assistant-message-prompt"><summary>Prompt</summary><p>{message.prompt}</p></details>}
      {message.imageUrl && <AssetImage item={{ id: message.imageId, url: message.imageUrl, label: message.imageLabel || "Generated image", prompt: message.generationPrompt || message.prompt }} onPreview={onPreview} />}
    </article>)}
  </div>;
}

export function Composer({ data, busy, update, send, canGeneratePrompt, autoImageModel, inspect = false, voice }) {
  const message = textValue(data.assistantMessage);
  const directGeneration = !message.trim() && canGeneratePrompt;
  const canSend = !busy && !voice?.active && message.length <= assistantLimits.message && (Boolean(message.trim()) || directGeneration);
  return <form className="assistant-composer voice-entry" onSubmit={event => { event.preventDefault(); event.stopPropagation(); if (canSend) send(); }}>
      <textarea aria-label="Message Chat Model" placeholder="Message Chat Model..." rows={2} maxLength={assistantLimits.message} value={message} disabled={voice?.active}
        onChange={event => update({ assistantMessage: event.target.value })}
        onKeyDown={event => {
          event.stopPropagation();
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (canSend) send();
          }
        }} />
      {voice && <MyNewtVoiceButton chat voice={voice} disabled={busy} sendLabel="Send voice message" />}
      {!voice?.active && <button type="submit" className="assistant-icon-button assistant-primary" aria-label={directGeneration ? "Generate from Prompt output" : "Send message"}
        title={autoImageModel ? (directGeneration ? `Connect ${autoImageModel} and generate one paid image from Prompt.`
          : `An image request can connect ${autoImageModel} and generate paid images. Questions and prompt-only requests stay in chat.`)
          : directGeneration ? "Generate the current Prompt output with the connected Image Model's settings and generation count. Each image is billed separately."
          : inspect ? "Send question to Chat Model" : "Send to Chat Model. Visual prompts and explicit image requests can generate paid images with the connected model; questions and prompt-only requests stay in chat."}
        disabled={!canSend}><ArrowUp size={17} aria-hidden="true" /></button>}
  </form>;
}

function PromptRevisions({ data, update, busy, revise }) {
  const note = textValue(data.assistantRevisionNote);
  const canSubmit = !busy && Boolean(note.trim()) && note.length <= revisionNoteLimit;
  return <Disclosure label="Revisions" className="assistant-node-revisions">
    <form className="assistant-composer" onSubmit={event => {
      event.preventDefault();
      event.stopPropagation();
      if (canSubmit) revise();
    }}>
      <textarea aria-label="Revision note" placeholder="What should change in the prompt?" rows={2}
        maxLength={revisionNoteLimit} value={note} onChange={event => update({ assistantRevisionNote: event.target.value })}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (canSubmit) event.currentTarget.form.requestSubmit();
          }
        }} />
      <button type="submit" className="assistant-icon-button assistant-primary" aria-label="Revise Prompt"
        title="Apply this note to the current prompt. Text-analysis charges apply, but no image is generated." disabled={!canSubmit}>
        <ArrowUp size={17} aria-hidden="true" />
      </button>
    </form>
  </Disclosure>;
}

function PromptProposal({ data, update, busy }) {
  const proposal = textValue(data.assistantProposal);
  if (!proposal.trim()) return null;
  return <section className="assistant-proposal">
    <label className="assistant-field"><span>Proposed prompt</span>
      <textarea aria-label="Proposed prompt" rows={3} maxLength={assistantLimits.prompt} value={proposal} onChange={event => update({ assistantProposal: event.target.value })} />
    </label>
    <div className="assistant-proposal-actions">
      <IconButton title="Dismiss proposed prompt" disabled={busy} onClick={() => update({ assistantProposal: "" })}><X size={15} aria-hidden="true" /></IconButton>
      <button type="button" className="assistant-action" disabled={busy} title="Replace the approved prompt with this proposal. Local only; no image generation or paid request."
        onClick={() => update({ resultText: proposal, assistantProposal: "" })}><Check size={15} aria-hidden="true" />Apply Prompt</button>
    </div>
  </section>;
}

function ResultGallery({ images, selected, update, onPreview }) {
  if (!images.length) return null;
  return <section className="assistant-results" aria-label="Generated images">
    <div className="assistant-section-heading"><span>Results</span><span>{images.length}</span></div>
    {selected && <>
      <AssetImage item={selected} onPreview={onPreview} className="assistant-result-preview" />
      <div className="assistant-result-caption"><span>{selected.label || "Generated image"}</span>
        <a className="assistant-icon-button" href={selected.url} download title="Download selected image" aria-label="Download selected image"><Download size={16} aria-hidden="true" /></a>
        {onPreview && <IconButton title="Preview selected image" onClick={() => onPreview({ ...selected, type: "image" })}><Maximize2 size={16} aria-hidden="true" /></IconButton>}
      </div>
    </>}
    <div className="assistant-thumbnails" role="group" aria-label="Select generated image">
      {images.map((item, index) => <button key={item.id} type="button" className="assistant-thumbnail"
        aria-label={`Select ${item.label || `image ${index + 1}`}`} aria-pressed={selected?.id === item.id}
        title={item.label || `Image ${index + 1}`} onClick={() => update({ assistantSelectedImageId: item.id })}
        onDoubleClick={event => { event.stopPropagation(); onPreview?.({ ...item, type: "image" }); }}>
        <img src={item.url} alt={item.label || `Image ${index + 1}`} {...fullResolutionImageProps(item)} loading="lazy" decoding="async" draggable={false} />
      </button>)}
    </div>
  </section>;
}

function ConnectedModel({ data, targets, target, busy, update, modelControl }) {
  const savedTargetId = textValue(data.assistantTargetId);
  const missingTarget = savedTargetId && !targets.some(item => item.id === savedTargetId);
  const modelName = item => [item.data?.title || "Image Model", item.data?.model].filter(Boolean).join(" / ");
  return <div className="assistant-connected-model">
    {targets.length > 1 ? <label className="assistant-field"><span>Connected model</span>
          <select aria-label="Connected model" value={target?.id || savedTargetId} disabled={busy || !targets.length}
            title="Image generation uses this connected Image Model and its settings, with a separate image-generation charge."
            onChange={event => update({ assistantTargetId: event.target.value })}>
            <option value="">{targets.length ? "Choose connected model" : "No connected Image Model"}</option>
            {missingTarget && <option value={savedTargetId} disabled>Disconnected Image Model</option>}
            {targets.map(item => <option key={item.id} value={item.id}>{modelName(item)}</option>)}
          </select>
        </label> : target && modelControl ? null : <div className="assistant-field"><span>{modelControl?.autoImageModel ? "On request" : "Connected model"}</span>
          <p className="assistant-model-name">{missingTarget ? "Disconnected Image Model" : target ? modelName(target) : modelControl?.autoImageModel || "No connected Image Model"}</p>
          {missingTarget && targets.length === 1 && <button type="button" className="assistant-action" disabled={busy}
            title={`Use ${modelName(targets[0])}`} onClick={() => update({ assistantTargetId: targets[0].id })}>
            <Check size={14} aria-hidden="true" />Use connected model
          </button>}
        </div>}
    {target && modelControl && <label className="assistant-field"><span>Image model</span>
      <select aria-label="Image model" value={target.data.model}
        title={target.modelLocked ? "Unlock the group to change this model" : `Change the model on ${target.data.title || "Image Model"}`}
        disabled={busy || target.modelLocked || target.data.status === "running" || target.data.outpaintBusy}
        onChange={event => modelControl.change(target, event.target.value)}>
        {!modelControl.options.includes(target.data.model) && <option disabled>{target.data.model}</option>}
        {modelControl.options.map(model => <option key={model}>{model}</option>)}
      </select>
    </label>}
  </div>;
}

function SettingsPanel({ id, open, data, targets, target, busy, update, modelControl }) {
  return <div id={id} className="assistant-settings-panel" data-open={open} inert={!open} aria-hidden={!open}>
    <div className="assistant-settings-clip">
      <div className="assistant-settings-content" role="region" aria-label="Chat Model settings">
        <section className="assistant-settings-group" aria-label="Chat Context">
          <h3>Chat Context</h3>
          <AssistantSwitch label="Use connected references" checked={data.assistantUseReferences !== false} disabled={busy}
            title="Include connected Text, Image and Video context. The Image Model's own references remain unchanged."
            onChange={value => update({ assistantUseReferences: value })} />
          <AssistantSwitch label="Review selected image" checked={data.assistantReviewResult !== false} disabled={busy}
            title="Include the selected generated image in conversation. Does not generate or edit images."
            onChange={value => update({ assistantReviewResult: value })} />
        </section>
        <section className="assistant-settings-group" aria-label="Image Actions">
          <h3>Image Actions</h3>
          <AssistantSwitch label="Generate images" checked={data.assistantGenerateImages !== false} disabled={busy}
            title="An image request generates a paid image. If no Image Model is connected, Chat can add one using your Newt Favorite or the default model."
            onChange={value => update({ assistantGenerateImages: value })} />
          <AssistantSwitch label="Revise images" checked={data.assistantAutoRevise !== false} disabled={busy}
            title="Edit the selected result, or a single attached image before any result is selected. Direct edit requests generate one paid revision with the connected model. Questions and prompt-only edits stay in chat."
            onChange={value => update({ assistantAutoRevise: value })} />
          <AssistantSwitch label="Create image sets" checked={data.assistantImageSets !== false} disabled={busy}
            title="Explicit requests create 2-6 separately prompted images with the same source references. Each image is billed separately. Questions and prompt-only requests do not generate."
            onChange={value => update({ assistantImageSets: value })} />
          <ConnectedModel data={data} targets={targets} target={target} busy={busy} update={update} modelControl={modelControl} />
        </section>
        <section className="assistant-settings-group" aria-label="Prompt settings">
          <h3>Prompt</h3>
          <AssistantSwitch label="Create prompt text" checked={data.assistantProposePrompt !== false} disabled={busy}
            title="Allow requested descriptions and prompt revisions. Off keeps replies in the conversation only."
            onChange={value => update({ assistantProposePrompt: value })} />
          <AssistantSwitch label="Automatically update Prompt" checked={data.assistantAutoPublish !== false} disabled={busy}
            title="Send completed descriptions and revised prompts to the output automatically. Off requires Apply Prompt. Neither starts image generation."
            onChange={value => update({ assistantAutoPublish: value })} />
        </section>
      </div>
    </div>
  </div>;
}

function BusyStatus({ data, busy, update }) {
  if (!busy) return null;
  const progress = data.assistantSetProgress;
  const label = progress ? data.assistantSetStop ? "Stopping after current image" : `Rendering ${progress.completed + 1} of ${progress.total}: ${progress.label}`
    : data.assistantBusy ? "Rendering image" : "Chat Model working";
  return <div className="assistant-run-status">
    <span className="assistant-busy" role="status" aria-label={label} title={label}><LoaderCircle size={16} aria-hidden="true" /><span>{label}</span></span>
    {progress && <IconButton title="Stop after current image" disabled={data.assistantSetStop}
      onClick={() => update({ assistantSetStop: true })}><Square size={14} aria-hidden="true" /></IconButton>}
  </div>;
}

function AssistantContext({ data, update, incoming }) {
  return <Disclosure label="Context" className="assistant-node-context">
    <div className="assistant-context-counts">{[["textIn", "Text"], ["imageIn", "Images"], ["videoIn", "Videos"]].map(([key, label]) =>
      <span key={key}>{label}: {incoming[key]?.length || 0}</span>)}</div>
    <div className="assistant-context-briefs">
      <label className="assistant-field"><span>Original brief</span>
        <textarea aria-label="Original brief" rows={3} maxLength={assistantLimits.originalBrief} value={textValue(data.text)} onChange={event => update({ text: event.target.value })} />
      </label>
      {textValue(data.assistantBrief) && <label className="assistant-field"><span>Working brief</span>
        <textarea aria-label="Working brief" rows={3} maxLength={assistantLimits.brief} value={data.assistantBrief} onChange={event => update({ assistantBrief: event.target.value })} />
      </label>}
    </div>
  </Disclosure>;
}

function ConversationDialog({ data, messages, images, selectedImage, targets, target, busy, update, send, canGeneratePrompt, onPreview, onClose, suspended, voiceContext, modelControl }) {
  const dialogRef = useRef(null);
  const panelToggleRef = useRef(null);
  const settingsToggleRef = useRef(null);
  const panelId = useId();
  const settingsId = useId();
  const [panelOpen, setPanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [compact, setCompact] = useState(() => window.matchMedia("(max-width: 700px)").matches);
  const voice = useMyNewtVoice({
    scope: voiceContext.nodeId,
    context: voiceContext,
    disabled: busy || suspended || (compact && panelOpen),
    onTranscript: (text, intent) => {
      const draft = appendDictation(textValue(data.assistantMessage), text);
      if (intent === "send" && draft.length <= assistantLimits.message) send(draft);
      else update({ assistantMessage: draft });
    }
  });
  useEffect(() => {
    const media = window.matchMedia("(max-width: 700px)");
    const sync = () => setCompact(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const closePanel = () => { setPanelOpen(false); panelToggleRef.current?.focus(); };
  // The mobile drawer covers chat, so move focus out of the newly inert region.
  useEffect(() => {
    if (compact && panelOpen && dialogRef.current.querySelector(".assistant-dialog-chat")?.contains(document.activeElement)) panelToggleRef.current?.focus();
  }, [compact, panelOpen]);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (suspended) { if (dialog.open) dialog.close(); }
    else if (!dialog.open) dialog.showModal();
    // This instance owns modal cleanup, including preview suspension and unmount.
    return () => { if (dialog.open) dialog.close(); };
  }, [suspended]);
  useEffect(() => {
    const dialog = dialogRef.current;
    const messageList = dialog.querySelector('[role="log"]');
    if (messageList) messageList.scrollTop = messageList.scrollHeight;
    dialog.querySelector('[aria-label="Message Chat Model"]')?.focus();
  }, []);
  return createPortal(<dialog ref={dialogRef} className="assistant-dialog assistant-ui nodrag nowheel" aria-label="Chat Model conversation"
    onCancel={event => { event.preventDefault(); if (settingsOpen) { setSettingsOpen(false); settingsToggleRef.current?.focus(); } else if (panelOpen) closePanel(); else onClose(); }}
    onKeyDown={stopPropagation} onKeyUp={stopPropagation} onPointerDown={stopPropagation} onClick={stopPropagation}
    onDoubleClick={stopPropagation} onWheel={stopPropagation} onContextMenu={stopPropagation}>
    <header className="assistant-dialog-header"><h2><MessageSquareText size={18} aria-hidden="true" />{assistantTitle(data.title)}</h2>
      <BusyStatus data={data} busy={busy} update={update} />
      <IconButton ref={panelToggleRef} title={panelOpen ? "Hide results" : "Show results"}
        aria-expanded={panelOpen} aria-controls={panelId} onClick={() => setPanelOpen(value => !value)}>
        {panelOpen ? <PanelRightClose size={18} aria-hidden="true" /> : <PanelRightOpen size={18} aria-hidden="true" />}
      </IconButton>
      <IconButton ref={settingsToggleRef} title={settingsOpen ? "Hide settings" : "Show settings"}
        aria-expanded={settingsOpen} aria-controls={settingsId} onClick={() => setSettingsOpen(value => !value)}>
        <Settings size={18} aria-hidden="true" />
      </IconButton>
      <IconButton title="Close conversation" onClick={onClose}><X size={18} aria-hidden="true" /></IconButton>
    </header>
    <SettingsPanel id={settingsId} open={settingsOpen} data={data} targets={targets} target={target} busy={busy} update={update} modelControl={modelControl} />
    <div className="assistant-dialog-columns" data-panel-open={panelOpen}>
      <section className="assistant-dialog-chat" aria-label="Conversation" inert={compact && panelOpen} aria-hidden={compact && panelOpen ? true : undefined}>
        <Conversation messages={messages} onPreview={onPreview} />
        <PromptProposal data={data} busy={busy} update={update} />
        <Composer data={data} busy={busy} update={update} send={send} canGeneratePrompt={canGeneratePrompt} autoImageModel={modelControl?.autoImageModel} voice={voice} />
        {voice.error && <p className="assistant-error" role="alert">{voice.error}</p>}
        {textValue(data.assistantMessage).length > assistantLimits.message && <p className="assistant-error" role="alert">Shorten your message to {assistantLimits.message} characters before sending.</p>}
        {data.error && <p className="assistant-error" role="alert">{data.error}</p>}
      </section>
      <div id={panelId} className="assistant-dialog-drawer" inert={!panelOpen} aria-hidden={!panelOpen}>
        <section className="assistant-dialog-result" aria-label="Conversation results">
          <ResultGallery images={images} selected={selectedImage} update={update} onPreview={onPreview} />
          {!images.length && <p className="assistant-empty">No images yet</p>}
        </section>
      </div>
    </div>
  </dialog>, document.body);
}

export function AssistantNodeBody(props) {
  // Scope disclosure/modal state to the node, not its changing data or callbacks.
  const context = props.workflowContext || {};
  const scope = JSON.stringify([context.projectId || "", context.workflowPackageId || "",
    context.workflowPackagePath || context.projectPackagePath || "", props.node.canvasId || "", props.node.id]);
  return <AssistantBody key={scope} {...props} />;
}

function AssistantBody({ node, config, outputPort, incoming = {}, onUpdate, onRun, running, workflowContext, modelControl,
  onConnectStart, onDisconnectInput, connectedPortKeys = new Set(), targets = [], onPreview, hidden = false }) {
  const [conversationOpen, setConversationOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (hidden) setConversationOpen(false); }, [hidden]);
  const data = node.data;
  const busy = Boolean(running || data.assistantBusy);
  const messages = Array.isArray(data.assistantConversation) ? data.assistantConversation.filter(Boolean) : [];
  const { images, selected: selectedImage } = assistantLinkedImages(node, targets);
  const target = assistantTarget(node, targets);
  const inputPorts = ["textIn", "imageIn", "videoIn"].map(id => config.input.find(port => port.id === id)).filter(Boolean);
  const update = patch => {
    const chosen = images.find(item => item.id === patch.assistantSelectedImageId);
    onUpdate(node.id, { ...(chosen ? assistantLinkedImagePatch(node, targets, chosen) : {}), ...patch });
  };
  const adopt = chosen => {
    if (busy) return;
    const patch = assistantLinkedImagePatch(node, targets, chosen);
    if (Object.keys(patch).length) onUpdate(node.id, patch);
  };
  const canGeneratePrompt = Boolean((modelControl?.autoImageModel || (target && target.data.status !== "running" && !target.data.outpaintBusy))
    && textValue(data.resultText).trim() && !textValue(data.assistantProposal).trim());
  const send = voiceDraft => {
    if (voiceDraft && !busy) return onRun(node, "assistant-chat", voiceDraft);
    if (!busy && (textValue(data.assistantMessage).trim() || canGeneratePrompt)) {
      onRun(node, textValue(data.assistantMessage).trim() ? "assistant-chat" : "assistant-generate-prompt");
    }
  };
  const quickActions = assistantQuickActions(incoming, data);
  const runQuickAction = action => { if (!busy && quickActions.some(item => item.action === action && !item.disabled)) onRun(node, action); };
  const ports = { node, onConnectStart, onDisconnectInput, connectedPortKeys };
  return <div className="node-body assistant-node-body assistant-ui nodrag nowheel" onPointerDown={stopPropagation}
    onKeyDown={stopPropagation}
    onKeyUp={stopPropagation} onDoubleClick={stopPropagation} onWheel={stopPropagation} onContextMenu={stopPropagation}>
    <div className="assistant-node-overview">
      <div className="assistant-input-ports" aria-label="Chat Model context inputs">
        {inputPorts.map(port => <span className="assistant-input-port" key={port.id} title={`${port.label}${incoming[port.id]?.length ? ` (${incoming[port.id].length} connected)` : ""}`}>
          <PortHandle {...ports} port={port} side="input" /><span>{port.label}</span>
        </span>)}
      </div>
      <div className="assistant-node-summary">
        <div className="assistant-node-actions" role="group" aria-label="Chat Model actions">
          <button type="button" className="assistant-action assistant-open" aria-label="Open Chat" title="Open the full chat and results" onClick={() => { adopt(); setPreviewOpen(false); setConversationOpen(true); }}>
            {busy ? <span className="assistant-busy" role="status" aria-label="Chat Model working"><LoaderCircle size={16} aria-hidden="true" /></span>
              : <MessageSquareText size={16} aria-hidden="true" />}Open Chat
          </button>
          {quickActions.map(({ action, label, title, disabled }) => <button key={action} type="button" className="assistant-action"
            title={title} disabled={busy || disabled} onClick={() => runQuickAction(action)}>
            {action === "assistant-describe" ? <ScanEye size={16} aria-hidden="true" /> : <WandSparkles size={16} aria-hidden="true" />}{label}
          </button>)}
        </div>
      </div>
    </div>
    <AssistantContext data={data} update={update} incoming={incoming} />
    <section className="assistant-output-section" aria-label="Prompt">
      {outputPort && <OutputPortRow {...ports} port={outputPort} label="Prompt" />}
      <textarea className="assistant-output-text" aria-label="Prompt" rows={3} maxLength={assistantLimits.prompt}
        value={textValue(data.resultText)} onChange={event => update({ resultText: event.target.value })} />
    </section>
    {textValue(data.resultText).trim() && <PromptRevisions data={data} update={update} busy={busy}
      revise={() => onRun(node, "assistant-revise-prompt")} />}
    {data.error && <p className="assistant-error" role="alert">{data.error}</p>}
    {conversationOpen && !hidden && <ConversationDialog data={data} messages={messages} images={images} selectedImage={selectedImage}
      voiceContext={{ projectId: workflowContext?.projectId, projectName: workflowContext?.projectName, nodeId: node.id, source: "chat" }}
      targets={targets} target={target} busy={busy} update={update} send={send} canGeneratePrompt={canGeneratePrompt} modelControl={modelControl}
      suspended={previewOpen}
      onPreview={onPreview ? item => {
        const version = images.find(image => image.id === item.id) || images.find(image => image.url === item.url);
        if (version) adopt(version);
        setPreviewOpen(true);
        onPreview({ ...item, ...(version ? { ...version, editContext: { type: "assistantImage", nodeId: node.id, imageId: version.id } } : {}),
          type: "image", onReturnToConversation: () => { if (mounted.current) setPreviewOpen(false); } });
      } : undefined} onClose={() => setConversationOpen(false)} />}
  </div>;
}
