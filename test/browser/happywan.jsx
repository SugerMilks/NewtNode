import React from "react";
import { createRoot } from "react-dom/client";
import { NodeBody, createDefaultNodeData, normalizeCurrentNode, directorPackageForVideo } from "virtual:storyboard-qa";
import { videoModelOptions } from "../../src/modelOptions.js";
import { buildVideoGenerationRequest } from "../../src/nodeRunners/videoModels.js";
import "../../src/styles.css";
import "../../src/nodeEditor.css";

function Harness() {
  const [provider, setProvider] = React.useState("fal");
  const [attached, setAttached] = React.useState(false);
  const [showDirector, setShowDirector] = React.useState(false);
  const [request, setRequest] = React.useState(null);
  const [node, setNode] = React.useState({ id: "video", type: "videoModel", data: {
    ...createDefaultNodeData("videoModel", "Video Model", 1), prompt: "A dancer in a sunlit studio", settingsOpen: true } });
  const [director, setDirector] = React.useState({ id: "director", type: "skillDirector", data: {
    ...createDefaultNodeData("skillDirector", "Director", 1), skillDirectorBuilt: true, resultText: "Complete scene prompt",
    skillDirectorLocks: { setup: false, style: true, motion: true, scene: true, shotList: true } } });
  const shared = { incomingByNode: {}, connectedPortKeys: new Set(), videoModelOptions, generationProvider: provider, showApiCosts: true,
    onConnectStart() {}, onDisconnectInput() {}, onPreviewOpen() {} };
  return <main style={{ padding: 12 }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
      <select aria-label="Provider" value={provider} onChange={event => setProvider(event.target.value)}>{["fal", "krea", "atlas"].map(value => <option key={value}>{value}</option>)}</select>
      <label><input type="checkbox" checked={attached} onChange={event => setAttached(event.target.checked)} />Attach Director</label>
      <label><input type="checkbox" checked={showDirector} onChange={event => setShowDirector(event.target.checked)} />Show Director</label>
      <button onClick={() => setNode(normalizeCurrentNode(JSON.parse(JSON.stringify(node))))}>Reload saved node</button>
    </div>
    {showDirector && <section data-testid="director" className="node-card" style={{ position: "relative", width: "100%", maxWidth: 900, margin: "16px auto" }}>
      <NodeBody {...shared} node={director} incoming={{}} onUpdate={(_id, patch) => setDirector(current => ({ ...current, data: { ...current.data, ...patch } }))} onRun={() => {}} />
    </section>}
    <section data-testid="video" className="node-card" style={{ position: "relative", width: "100%", maxWidth: 540, margin: "16px auto" }}>
      <NodeBody {...shared} node={node} incoming={attached ? { directorIn: [{ source: director, edge: { from: { nodeId: director.id, port: "directorOut" } } }] } : {}}
        onUpdate={(_id, patch) => setNode(current => ({ ...current, data: { ...current.data, ...patch } }))}
        onRun={() => setRequest(buildVideoGenerationRequest({ node, prompt: node.data.prompt, filmDirector: attached ? directorPackageForVideo(director, {}) : null }))} />
    </section>
    <output aria-label="Saved settings" style={{ display: "none" }}>{JSON.stringify({ data: node.data, director: director.data, request })}</output>
  </main>;
}
createRoot(document.getElementById("root")).render(<Harness />);
