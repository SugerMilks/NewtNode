import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Dna, Download, GitBranch, PanelLeftOpen, PanelLeftClose, MessageSquareText, Pin, PinOff, Plus, Power, PowerOff, X } from "lucide-react";
import { recordedCostAmount } from "../pricingCatalog.js";
import { formatRunCost } from "../generationPricing.js";
import { assistantLimits } from "../assistantConversation.js";
import { fileNameFromLocalUrl, isLocalDraggableMediaUrl, isLocalOutputUrl } from "../mediaAssets.js";
import { canPinResult } from "../nodeActions.js";
import { hasEditableImageRecipe, resultRecipe, recipeInputTitle } from "../generationRecipes.js";
import { historyApi } from "../api/newtApi.js";
import { runAssistantConversation } from "../nodeRunners/assistant.js";
import { Conversation, Composer } from "./AssistantNodeBody.jsx";
import { ContextActions } from "./FullResolutionImageContextMenu.jsx";
import "./nodeActions.css";

export function ActionMenu({ menu, close, act }) {
  const { node, source, item } = menu;
  const pinned = source?.data.pinnedOutput;
  const pin = canPinResult(source, item);
  const recipe = isLocalDraggableMediaUrl(item?.url) && ["image", "video"].includes(item.type) && (item.generationRecipe || isLocalOutputUrl(item.url));
  return <ContextActions menu={menu} close={close}>
    {menu.portGroups?.map(group => <button key={group.id} onClick={() => act("port", group.id)}>
      {group.exposed ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
      {group.exposed ? "Remove Exposure" : "Expose on Group"}{menu.portGroups.length > 1 ? ": " + group.name : ""}
    </button>)}
    {pin && pinned?.url !== item.url && <button onClick={() => act("pin")}><Pin size={15} />{pinned ? "Pin This Output" : "Pin Output"}</button>}
    {pinned && <button onClick={() => act("unpin")}><PinOff size={15} />Unpin Output</button>}
    {recipe && <button onClick={() => act("recipe")}><Dna size={15} />View Recipe</button>}
    {menu.canvasNode && <button type="button" disabled={menu.busy} title={menu.busy ? "Wait for this node to finish" : undefined}
      onClick={() => act("toggle-enabled")}>
      {node.data.nodeDisabled ? <><Power size={15} />Enable Node</> : <><PowerOff size={15} />Disable Node</>}
    </button>}
    {node && <button onClick={() => act("ask")}><MessageSquareText size={15} />Ask Chat Model</button>}
    {node && node.type !== "myNewt" && <button onClick={() => act("branch")}><GitBranch size={15} />Explore Alternative</button>}
    {!menu.image && isLocalDraggableMediaUrl(item?.url) && <a href={item.url} download={fileNameFromLocalUrl(item.url)} onClick={close}><Download size={15} />Download</a>}
  </ContextActions>;
}

function ActionDialog({ title, icon, children, close, chat = false }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    el.showModal();
    el.querySelector("textarea")?.focus();
    return () => el.close();
  }, []);
  const stop = e => e.stopPropagation();
  return createPortal(<dialog ref={ref} aria-label={title} className={"assistant-dialog assistant-ui node-action-dialog " + (chat ? "node-ask" : "node-recipe")}
    onCancel={e => { e.preventDefault(); close(); }} onKeyDown={stop} onKeyUp={stop} onWheel={stop} onContextMenu={stop}
    onPointerDown={stop} onDoubleClick={stop} onClick={stop}>
    <header className="assistant-dialog-header"><h2>{icon}{title}</h2>
      <button type="button" className="assistant-icon-button" aria-label="Close" onClick={close}><X size={18} /></button>
    </header>
    {children}
  </dialog>, document.body);
}

const settingLabel = key => key.charAt(0).toUpperCase() + key.slice(1).replace(/[A-Z]/g, c => " " + c.toLowerCase());
const display = value => typeof value === "boolean" ? (value ? "On" : "Off") : String(value);

export function RecipeDialog({ item, history, projectId, projectName, close, recreate }) {
  const [record, setRecord] = useState(null);
  const lookup = item.type === "image" && !hasEditableImageRecipe(item) && isLocalOutputUrl(item.url);
  React.useEffect(() => {
    if (!lookup) return;
    let active = true;
    historyApi.imageRecipe(item.url, projectId, projectName).then(value => {
      if (active) setRecord(value || {});
    }).catch(() => { if (active) setRecord({}); });
    return () => { active = false; };
  }, [lookup, item.url, projectId, projectName]);
  const loading = lookup && !record;
  const recipe = resultRecipe(item, { ...history, ...record });
  const [error, setError] = useState("");
  const cost = recordedCostAmount(recipe.cost);
  const details = { ...recipe.settings, provider: recipe.provider, batchCount: recipe.batchCount,
    ...(cost !== null ? { [recipe.cost.estimated ? "estimatedCost" : "cost"]: formatRunCost(cost) } : {}) };
  return <ActionDialog title="Generation Recipe" icon={<Dna size={17} />} close={close}>
    <div className="recipe-body">
      {loading && <p className="recipe-note" role="status">Checking History for the original setup...</p>}
      {!loading && recipe.partial && <p className="recipe-note">Partial recipe. Only recorded settings are available. Original connections may be missing.</p>}
      {!recipe.partial && recipe.compiled && <p className="recipe-note">Recreates the final prompt and media references, without the original {recipe.director ? "Director plan" : "workflow"}.</p>}
      <div className="recipe-summary">
        {item.type === "video" ? <video src={item.url} controls playsInline /> : <img alt="Generated result" src={item.thumbnailUrl || item.url} />}
        <dl>{Object.entries(details).filter(([, value]) => value != null && value !== "").map(([key, value]) =>
          <React.Fragment key={key}><dt>{settingLabel(key)}</dt><dd>{display(value)}</dd></React.Fragment>)}</dl>
      </div>
      {recipe.prompt && <><h3>Prompt</h3><p>{recipe.prompt}</p></>}
      {recipe.submitted && recipe.submitted !== recipe.prompt && <details><summary>Submitted prompt</summary><p>{recipe.submitted}</p></details>}
      {recipe.inputs.some(input => !input.grade || recipe.compiled) && <h3>Inputs</h3>}
      {recipe.inputs.filter(input => !input.grade || recipe.compiled).map((input, index) => <div className="recipe-input" key={index}>
        {input.url && !["referenceVideoIn", "referenceAudioIn"].includes(input.port) && <img src={input.url} alt="" loading="lazy" />}
        <div><strong>{recipeInputTitle(input)}</strong>
          {input.url && input.title !== fileNameFromLocalUrl(input.url) && <span>{fileNameFromLocalUrl(input.url)}</span>}
          {input.values && <span>{[input.values.libraryStyle?.name, input.values.stylePreset,
            input.values.gradePreset && "Grade: " + input.values.gradePreset,
            input.values.shotPreset, input.values.lensPreset, input.values.typePreset].filter(Boolean).join(" / ")}</span>}
        </div>
      </div>)}
      {Array.isArray(recipe.missingLabels) && recipe.missingLabels.length > 0 && <p className="recipe-note">References to reconnect: {recipe.missingLabels.map(label => label === "MOOD_BOARD.png" ? "Mood Board" : label).join(", ")}</p>}
      {error && <p className="assistant-error" role="alert">{error}</p>}
    </div>
    {!loading && recipe.canRecreate && <footer><button className="assistant-primary" onClick={() => {
      try { recreate(recipe); } catch (err) { setError(err.message); }
    }}><Plus size={16} />Recreate Setup</button></footer>}
  </ActionDialog>;
}

// Inspection is intentionally isolated from the node's real prompt, result and render permissions.
export function AskNodeDialog({ subject, workflowContext, close }) {
  const { node, context, item, prompt, workspace } = subject;
  const [data, setData] = useState({ assistantConversation: [], assistantMessage: "", assistantBrief: "" });
  const [busy, setBusy] = useState(false);
  const [attach, setAttach] = useState(Boolean(item && ["image", "video"].includes(item.type)));
  const [error, setError] = useState("");
  const update = patch => setData(prev => ({ ...prev, ...patch }));
  const send = async () => {
    if (busy || !data.assistantMessage.trim()) return;
    setBusy(true);
    setError("");
    const media = attach ? [{ type: item.type, url: item.url, label: context.node + " output" }] : [];
    const imageInputs = item?.type === "image" ? media : [];
    const videoInputs = item?.type === "video" ? media : [];
    try {
      const question = data.assistantMessage + "\n\n[About the " + context.node + " node]";
      const result = await runAssistantConversation({
        node: { id: node.id, data: { ...data, title: context.node, resultText: prompt,
          assistantMessage: question.length <= assistantLimits.message ? question : data.assistantMessage,
          text: "Read-only Ask Chat Model about the " + context.node + " node. The attached JSON describes that node, not Chat Model. Give practical steps; this inspection cannot run or modify nodes. Return any draft in the reply.",
          assistantProposePrompt: false } },
        incoming: { textIn: [{ source: { type: "plainText", data: { title: "Inspected node", text: JSON.stringify(context) } } }],
          imageIn: imageInputs, videoIn: videoInputs },
        imageInputs, videoInputs, workflowContext, workspace
      });
      update({ assistantConversation: [...data.assistantConversation, { role: "user", content: data.assistantMessage },
        { role: "assistant", content: result.reply }], assistantMessage: "", assistantBrief: result.brief || data.assistantBrief });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <ActionDialog title={"Ask Chat Model / " + (context.title || context.node)} icon={<MessageSquareText size={17} />} close={close} chat>
    <section className="assistant-dialog-chat">
      <Conversation messages={data.assistantConversation} />
      {attach && <div className="node-ask-attachment">
        {item.type === "video" ? <video muted src={item.url} preload="metadata" /> : <img alt="" src={item.thumbnailUrl || item.url} />}
        <span>{item.label || context.node}</span><button className="assistant-icon-button" title="Remove attachment" disabled={busy} onClick={() => setAttach(false)}><X size={14} /></button>
      </div>}
      {busy && <span role="status">Thinking...</span>}
      {error && <p className="assistant-error" role="alert">{error}</p>}
      <Composer data={data} busy={busy} update={update} send={send} inspect />
    </section>
  </ActionDialog>;
}
