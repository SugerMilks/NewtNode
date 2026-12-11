import React from "react";
import { createRoot } from "react-dom/client";
import { ImageEditorNodeBody } from "../../src/components/ImageEditorNodeBody.jsx";
import { imageEditorDefaults } from "../../src/imageEditor.js";
import "../../src/styles.css";
import "../../src/nodeEditor.css";

function Harness() {
  const [data, setData] = React.useState(() => JSON.parse(localStorage.getItem("qa-image-editor") || "null") || imageEditorDefaults());
  const portrait = new URLSearchParams(location.search).has("portrait");
  const [sources, setSources] = React.useState(() => new URLSearchParams(location.search).has("empty") ? [] : [{ key: "bg:imageOut", label: "Background", url: portrait ? "/uploads/editor-portrait.png" : "/uploads/editor-bg.png" }, ...(portrait ? [] : [{ key: "subject:imageOut", label: "Subject", url: "/uploads/editor-subject.png" }])]);
  const [projectId, setProjectId] = React.useState("editor-qa");
  React.useEffect(() => {
    window.editorQa = {
      attach: source => setSources(previous => [...previous.filter(item => item.key !== source.key), source]),
      disconnect: key => setSources(previous => previous.filter(source => source.key !== key)),
      project: () => { setProjectId("other-editor-qa"); setSources([]); setData(imageEditorDefaults()); }
    };
    return () => { delete window.editorQa; };
  }, []);
  const onUpdate = (_id, patch) => setData(previous => { const next = { ...previous, ...patch }; localStorage.setItem("qa-image-editor", JSON.stringify(next)); return next; });
  const config = { input: [{ id: "imageIn", label: "Images", color: "#3785ff" }], output: [{ id: "imageOut", label: "Image output", color: "#3785ff", disabled: !data.resultUrl, disabledReason: "Update Output first" }] };
  return <main style={{ padding: 16 }}><h1>Image Editor QA</h1><button onClick={() => setSources(previous => previous.map(source => source.key === "subject:imageOut" ? { ...source, url: "/uploads/editor-updated.png" } : source))}>Change upstream image</button><article className="node-card imageEditor" style={{ position: "relative", marginTop: 20, maxWidth: "100%" }}><header className="node-header">Image Editor</header>
    <ImageEditorNodeBody node={{ id: "editor-qa", type: "imageEditor", data }} config={config} sources={sources} onUpdate={onUpdate} workflowContext={{ projectId }} provider="fal" connectedPortKeys={new Set()} onConnectStart={() => {}} onDisconnectInput={() => {}} />
    </article><pre aria-label="Editor state" style={{ display: "none" }}>{JSON.stringify(data)}</pre></main>;
}
createRoot(document.getElementById("root")).render(<Harness />);
