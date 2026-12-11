import React from "react";
import { createRoot } from "react-dom/client";
import { NodeBody, createDefaultNodeData } from "virtual:storyboard-qa";
import { audioModelApi } from "../../src/api/newtApi.js";
import { buildAudioRequest, elevenLabsPricing, normalizeAudioModelData } from "../../src/audioModel.js";
import { connectedAudioSpeechInputs, resolveAudioSpeakers } from "../../src/audioSpeakers.js";
import { runAudioModelGeneration } from "../../src/nodeRunners/audioModels.js";
import "../../src/styles.css";
import "../../src/nodeEditor.css";

// All provider operations are local mocks; the isolated QA server also blocks API calls.
const voices = [
  { id: "default-voice", name: "Default Narrator", group: "Default" },
  { id: "my-voice", name: "My Narrator", group: "Mine" },
  { id: "tray-id", name: "Tray", group: "Mine" },
  { id: "jane-id", name: "Jane - Warm and natural", group: "Default" }
];
audioModelApi.voices = async () => ({ pricing: elevenLabsPricing, voices });
let generated;
audioModelApi.generate = async body => {
  generated = buildAudioRequest(resolveAudioSpeakers(body, voices).data);
  return { audio: "/outputs/qa-audio.mp3", fileName: "qa-audio.mp3" };
};
const textInput = (name, text, index) => ({ source: { id: `text-${index}`, type: "plainText", data: { title: name, text } }, edge: { from: { nodeId: `text-${index}`, port: "textOut" }, to: { nodeId: "audio-qa", port: "promptIn" } } });

function Harness() {
  const [width, setWidth] = React.useState(560);
  const [request, setRequest] = React.useState(null);
  const [inputs, setInputs] = React.useState([]);
  const [node, setNode] = React.useState({ id: "audio-qa", type: "audioModel", data: {
    ...createDefaultNodeData("audioModel", "Audio Model", 1), ttsModel: "eleven_v4", voiceId: "my-voice", voiceName: "My Narrator", voiceGroup: "Mine",
    prompt: "[whispering] We made it. [laughing] Finally!", settingsOpen: true, style: 0.6, speed: 0.9
  } });
  return <main style={{ padding: 16 }}>
    <label>Width <select aria-label="Test width" value={width} onChange={event => setWidth(Number(event.target.value))}>
      {[560, 360].map(value => <option key={value}>{value}</option>)}
    </select></label>
    <button onClick={() => setNode(current => ({ ...current, data: normalizeAudioModelData(JSON.parse(JSON.stringify(current.data))) }))}>Simulate project reload</button>
    <button onClick={() => setInputs([textInput("Tray", "[whispering] Ready?", 1)])}>Connect Tray</button>
    <button onClick={() => setInputs([textInput("Tray", "[whispering] Ready?", 1), textInput("Jane", "Let's go.", 2), textInput("Tray", "After you.", 3)])}>Connect conversation</button>
    <button onClick={() => setInputs(current => current.map((input, index) => index ? input : { ...input, source: { ...input.source, data: { ...input.source.data, title: "Jane" } } }))}>Rename first to Jane</button>
    <button onClick={() => setInputs(current => current.map((input, index) => index ? input : { ...input, source: { ...input.source, data: { ...input.source.data, title: "Missing" } } }))}>Rename first to Missing</button>
    <button onClick={() => setInputs([])}>Disconnect text</button>
    <section className="node-card" style={{ position: "relative", width: "100%", maxWidth: width, margin: "16px auto" }}>
      <NodeBody node={node} incoming={{ promptIn: inputs }} incomingByNode={{}} connectedPortKeys={new Set(inputs.length ? ["audio-qa:promptIn"] : [])} showApiCosts={true}
        onUpdate={(_id, patch) => setNode(current => ({ ...current, data: { ...current.data, ...patch } }))}
        onRun={async current => {
          await runAudioModelGeneration({ node: current, prompt: current.data.prompt, speechInputs: connectedAudioSpeechInputs(inputs, rows => rows.map(({ source }) => source.data.text).join("\n")), index: 0 });
          setRequest(generated);
        }} onConnectStart={() => {}} onDisconnectInput={() => {}} onPreviewOpen={() => {}} />
    </section>
    <output aria-label="Test request">{JSON.stringify(request)}</output>
    <output aria-label="Test settings">{JSON.stringify({ model: node.data.ttsModel, voice: node.data.voiceId, style: node.data.style, speed: node.data.speed })}</output>
  </main>;
}
createRoot(document.getElementById("root")).render(<Harness />);
