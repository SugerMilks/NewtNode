import React from "react";
import { createRoot } from "react-dom/client";
import { AssistantNodeBody } from "../../src/components/AssistantNodeBody.jsx";
import { FullResolutionImageContextMenu } from "../../src/components/FullResolutionImageContextMenu.jsx";
import { assistantCompletionPatch } from "../../src/assistantConversation.js";
import { assistantEditedImagePatch } from "../../src/assistantGraph.js";
import { isAssistantQuickAction, prepareAssistantQuickAction, assistantQuickActionCompletionPatch } from "../../src/assistantQuickActions.js";
import "../../src/styles.css";
import "../../src/nodeEditor.css";

const integrated = new URLSearchParams(location.search).has("integrated")
  ? await import("virtual:assistant-node-qa") : null;
const IntegratedNodeCard = integrated?.NodeCard;
const IntegratedPreview = integrated?.OutputPreviewLightbox;

// Isolated UI contract fixture: no backend, project storage, or provider requests.
const simulatedEdits = [];
globalThis.fetch = async (url, options) => {
  if (String(url).endsWith("/api/health")) return Response.json({ routes: { nanoBanana3: true, nanoBanana3Krea: true } });
  if (String(url).endsWith("/api/node/edit-image") && options?.method === "POST") {
    simulatedEdits.push({ prompt: options.body.get("prompt"), sourceUrl: options.body.get("sourceUrl") });
    return Response.json({ item: { type: "image", url: "/uploads/assistant-edited-qa.png", fileName: "assistant-edited-qa.png" } });
  }
  throw new Error("API access is disabled in Assistant UI QA.");
};
const config = {
  input: [{ id: "textIn", label: "Text", color: "#ddc631" }, { id: "imageIn", label: "Image", color: "#3d85ff" }, { id: "videoIn", label: "Video", color: "#54c96a" }],
  output: [{ id: "promptOut", label: "Prompt", color: "#ddc631" }]
};
const initial = { id: "assistant-qa", canvasId: "qa-canvas", type: "text", x: 0, y: 0, data: { title: "Chat Model", text: "A quiet studio portrait", assistantConversation: [], assistantImages: [] } };
const target = { id: "image-qa", type: "imageModel", data: { title: "Portrait", model: "Nano Banana Pro", batchCount: "1", status: "ready" } };
const initialIncoming = { textIn: [{ source: { type: "plainText", data: { text: "A quiet studio portrait" } } }], imageIn: [{}], videoIn: [{}] };

function Harness() {
  const [node, setNode] = React.useState(initial);
  const [targets, setTargets] = React.useState([target]);
  const [mount, setMount] = React.useState(0);
  const [preview, setPreview] = React.useState(null);
  const [runs, setRuns] = React.useState([]);
  const [patches, setPatches] = React.useState([]);
  const [canvasKeys, setCanvasKeys] = React.useState([]);
  const [portEvents, setPortEvents] = React.useState([]);
  const contextEvents = React.useRef([]);
  const canvasContextEvents = React.useRef([]);
  const [workflowContext, setWorkflowContext] = React.useState({ projectId: "qa-project", workflowPackagePath: "" });
  const [hidden, setHidden] = React.useState(false);
  const [incoming, setIncoming] = React.useState(initialIncoming);
  const closePreview = () => { setPreview(null); preview?.onReturnToConversation?.(); };
  const update = (id, patch) => {
    setPatches(values => [...values, { id, patch }]);
    if (id !== node.id) setTargets(values => values.map(item => item.id === id ? { ...item, data: { ...item.data, ...patch } } : item));
    setNode(value => value.id === id ? { ...value, data: { ...value.data, ...patch } } : value);
  };
  React.useEffect(() => {
    const record = event => setCanvasKeys(values => [...values, event.key]);
    const recordContextMenu = event => setTimeout(() => contextEvents.current.push({
      prevented: event.defaultPrevented, selection: window.getSelection()?.toString() || ""
    }), 0);
    document.addEventListener("keydown", record);
    window.addEventListener("contextmenu", recordContextMenu, true);
    return () => {
      document.removeEventListener("keydown", record);
      window.removeEventListener("contextmenu", recordContextMenu, true);
    };
  }, []);
  window.assistantUiQa = {
    node, targets, runs, patches, canvasKeys, portEvents, contextEvents: contextEvents.current, canvasContextEvents: canvasContextEvents.current,
    preview, setWorkflowContext, setHidden, simulatedEdits, incoming, setIncoming,
    patch: patch => update(node.id, patch),
    complete: result => update(node.id, runs.at(-1).prepared
      ? assistantQuickActionCompletionPatch(runs.at(-1).prepared, node, result) : assistantCompletionPatch(runs.at(-1).node, node, result)),
    setTargets,
    remount: () => { setNode(JSON.parse(JSON.stringify(node))); setMount(value => value + 1); },
    replace: () => { setNode({ ...initial, id: "new-project-assistant", canvasId: "new-project-canvas" }); setRuns([]); },
    reset: () => { setNode(initial); setTargets([target]); setIncoming(initialIncoming); setMount(value => value + 1); setRuns([]); setPatches([]); }
  };
  const bodyProps = { node, config, outputPort: config.output[0], incoming, imageModelOptions: ["Nano Banana Pro", "Seedream 5.5"], generationProvider: "fal",
    onUpdate: update, onRun: (submitted, action) => setRuns(values => [...values, { node: submitted, action,
      prepared: isAssistantQuickAction(action) ? prepareAssistantQuickAction(submitted, action, incoming) : null }]),
    running: node.data.status === "running", targets, onPreview: setPreview, workflowContext, hidden,
    onConnectStart: (_event, nodeId, portId) => setPortEvents(values => [...values, { nodeId, portId, action: "connect" }]),
    onDisconnectInput: (_event, nodeId, portId) => setPortEvents(values => [...values, { nodeId, portId, action: "disconnect" }]),
    connectedPortKeys: new Set(config.input.map(port => `${node.id}:${port.id}`)) };
  const canvasContextMenu = integrated?.createAssistantContextMenuQa((x, y) => canvasContextEvents.current.push({ x, y }));
  return <main style={{ padding: 16 }} onContextMenu={canvasContextMenu}>
    <FullResolutionImageContextMenu />
    {IntegratedNodeCard ? <IntegratedNodeCard key={mount} {...bodyProps} incomingByNode={{ [node.id]: incoming }} assistantTargets={targets} onPreviewOpen={setPreview}
      autoImageModel={new URLSearchParams(location.search).has("onRequest") ? "Seedream 5.5" : undefined}
      onDragStart={() => {}} onRemove={() => {}} selected={false} /> : <article className="node-card text" style={{ position: "relative" }}>
      <header className="node-title" style={{ padding: "12px 18px" }}>Chat Model</header>
      <AssistantNodeBody key={mount} {...bodyProps} />
    </article>}
    {preview && (IntegratedPreview ? <IntegratedPreview item={preview} onClose={closePreview} falAvailable
      onAcceptAiEdit={(source, result) => {
        const patch = assistantEditedImagePatch(node.data, source, result, { runId: "qa-edit" });
        update(node.id, patch);
        setPreview({ ...patch.assistantImages.at(-1), onReturnToConversation: source.onReturnToConversation,
          editContext: { ...source.editContext, imageId: patch.assistantSelectedImageId } });
      }} /> : <section role="dialog" aria-label="Shared preview" style={{ position: "fixed", inset: 24, padding: 16, zIndex: 1000, background: "#111" }}>
      <button type="button" onClick={closePreview}>Close preview</button>
      <img src={preview.url} alt={preview.label} style={{ width: "100%", height: "85%", objectFit: "contain" }} />
    </section>)}
  </main>;
}

const Root = new URLSearchParams(location.search).has("requests")
  ? (await import("./assistant-request-ui.jsx")).AssistantRequestHarness : Harness;
createRoot(document.getElementById("root")).render(<React.StrictMode><Root /></React.StrictMode>);
