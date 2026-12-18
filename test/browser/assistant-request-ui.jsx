import React from "react";
import { createAssistantRunQa } from "virtual:assistant-node-qa";
import { assistantEditedImagePatch } from "../../src/assistantGraph.js";

const initial = [
  { id: "assistant", type: "text", canvasId: "qa", data: { title: "Assistant", assistantMessage: "Make them face each other",
    resultText: "Two people by a window", assistantConversation: [], assistantSelectedImageId: "original",
    assistantImages: [{ id: "original", type: "image", label: "Version 1", url: "/storyboard/MOOD_BOARD.png" }] } },
  { id: "model", type: "imageModel", canvasId: "qa", data: { model: "Nano Banana Pro", aspectRatio: "16:9", batchCount: 4 } },
  { id: "preview", type: "preview", canvasId: "qa", data: {} },
  { id: "brief", type: "plainText", canvasId: "qa", data: { text: "A tree by a lake" } },
  { id: "reference", type: "image", canvasId: "qa", data: { resultUrl: "/storyboard/MOOD_BOARD.png" } },
  { id: "look", type: "style", canvasId: "qa", data: { stylePreset: "None", libraryStyle: { prompt: "Hand-painted gouache" }, gradePreset: "Cool Grade" } },
  { id: "camera", type: "camera", canvasId: "qa", data: { shotPreset: "CU", lensPreset: "85mm", typePreset: "Profile" } },
  { id: "board", type: "transfer", canvasId: "qa", data: { activated: true, locked: true, resultUrl: "/uploads/board-first.png" } },
  { id: "character", type: "character", canvasId: "qa", data: { characterName: "Alex", locked: true, activated: true,
    activeCharacterSheetId: "custom:first", characterCustomSheets: [{ id: "first", localUrl: "/uploads/alex-first.png" }, { id: "second", localUrl: "/uploads/alex-second.png" }] } }
];
const edges = [
  { id: "prompt", from: { nodeId: "assistant", port: "promptOut" }, to: { nodeId: "model", port: "promptIn" } },
  { id: "output", from: { nodeId: "model", port: "imageOut" }, to: { nodeId: "preview", port: "sourceIn" } },
  { id: "text", from: { nodeId: "brief", port: "promptOut" }, to: { nodeId: "assistant", port: "textIn" } },
  { id: "image", from: { nodeId: "reference", port: "imageOut" }, to: { nodeId: "assistant", port: "imageIn" } },
  { id: "style", from: { nodeId: "look", port: "styleOut" }, to: { nodeId: "model", port: "styleIn" } },
  { id: "camera", from: { nodeId: "camera", port: "cameraOut" }, to: { nodeId: "model", port: "cameraIn" } },
  { id: "board", from: { nodeId: "board", port: "transferOut" }, to: { nodeId: "model", port: "transferIn" } },
  { id: "character", from: { nodeId: "character", port: "characterOut" }, to: { nodeId: "model", port: "characterIn" } }
];
const delay = () => new Promise(resolve => setTimeout(resolve, 30));

export function AssistantRequestHarness() {
  const params = new URLSearchParams(location.search);
  const [nodes, setProjectNodes] = React.useState(() => params.has("noModel")
    ? [initial[0], { id: "agent", type: "myNewt", canvasId: "qa", data: { favoriteImageModel: "Seedream 5.5" } }]
    : params.has("attached")
    ? initial.map(node => node.id === "assistant" ? { ...node, data: { ...node.data,
      assistantImages: [], assistantSelectedImageId: "" } } : node)
    : initial);
  const [outcome, setOutcome] = React.useState(null);
  const [fail, setFail] = React.useState(false);
  const nodesRef = React.useRef(nodes), edgesRef = React.useRef(params.has("noModel") ? [] : params.has("emptyControls")
    ? edges.filter(edge => !["cameraIn", "styleIn"].includes(edge.to.port)) : edges);
  const assistantScopeRef = React.useRef("qa-project"), assistantRunsRef = React.useRef(new Set());
  const calls = React.useRef([]);
  const chats = React.useRef([]);
  React.useEffect(() => { nodesRef.current = nodes; }, [nodes]);
  // Match the canvas's real deferred React setter, not a synchronous mock updateNode.
  const setNodes = React.useCallback(value => setProjectNodes(current => {
    const next = typeof value === "function" ? value(current) : value;
    nodesRef.current = next;
    return next;
  }), []);
  const controller = createAssistantRunQa({ nodesRef, edgesRef, assistantScopeRef, assistantRunsRef, setNodes,
    workflowRequestContext: () => ({ projectId: "qa-project" }), loadOutputHistory() {},
    runAssistantConversation: async request => {
      chats.current.push({ message: request.node.data.assistantMessage, canRevise: request.canRevise, canGenerate: request.canGenerate,
        look: request.generationContext.look, controls: request.generationContext.controls });
      await delay();
      if (request.node.data.assistantMessage === "Use a warm grade") return {
        reply: "Settings", prompt: "", brief: "", imageAction: "none", settingChanges: [
          { target: "style1", field: "gradePreset", value: "Warm Grade", quote: "warm grade" }
        ]
      };
      if (request.node.data.assistantMessage === "Set 2K and a 50mm lens") return {
        reply: "Settings", prompt: "", brief: "", imageAction: "none", settingChanges: [
          { target: "image", field: "resolution", value: "2K", quote: "2K" },
          { target: "camera1", field: "lensPreset", value: "50mm", quote: "50mm" }
        ]
      };
      if (request.node.data.assistantMessage === "create a desert at night") return {
        reply: "A new scene.", prompt: "A desert at night.", brief: "Night desert", imageAction: "generate", freshImage: true, imageJobs: []
      };
      if (request.node.data.assistantMessage === "A futuristic glass pavilion") return {
        reply: "I will create a pavilion.", prompt: "A futuristic glass pavilion at sunrise.", brief: "", imageAction: "generate", imageJobs: []
      };
      if (request.node.data.assistantMessage === "Create three separate close-up portraits") return {
        reply: "I will create three separate portraits.", prompt: "", brief: "Preserve identity and wardrobe", imageAction: "create_set",
        imageJobs: ["Alex", "Sam", "Chris"].map(name => ({ label: `${name} portrait`, prompt: `Close-up of ${name} alone, consistent lighting and wardrobe.` }))
      };
      return { reply: "I'll turn them toward each other.", prompt: "Have the two people face each other.", brief: "Preserve their outfits", imageAction: "revise" };
    },
    runImageModelGeneration: async request => {
      calls.current.push({ sourceUrl: request.imagePromptItems[0]?.url, references: request.imagePromptItems, prompt: request.prompt,
        model: request.node.data.model, recipeCharacterCount: request.recipeContext.incoming.characterIn?.length });
      await delay();
      if (fail) throw new Error("Simulated image failure; not retried");
      return [{ type: "image", url: `/outputs/mock-revision-${calls.current.length}.png` }];
    }
  });
  const acceptEdit = () => {
    const node = nodesRef.current[0], original = node.data.assistantImages[0];
    const patch = assistantEditedImagePatch(node.data, { ...original, editContext: { imageId: original.id } },
      { type: "image", url: "/uploads/assistant-edited-qa.png", editDescription: "Change their outfits" }, { runId: "accepted-edit" });
    controller.update(node.id, patch);
  };
  const run = async () => {
    setOutcome(null);
    controller.update("assistant", { assistantMessage: "Make them face each other" });
    setOutcome(await controller.run(nodesRef.current[0], "assistant-chat"));
  };
  const runShortcut = async action => {
    setOutcome(null);
    controller.update("assistant", { assistantMessage: "A tree by a lake", assistantAutoPublish: false, assistantProposePrompt: false });
    setOutcome(await controller.run(nodesRef.current[0], action));
  };
  const runSet = async () => {
    setOutcome(null);
    controller.update("assistant", { assistantMessage: "Create three separate close-up portraits", assistantProposePrompt: true });
    setOutcome(await controller.run(nodesRef.current[0], "assistant-chat"));
  };
  window.assistantRequestQa = { nodes, edges: edgesRef.current, outcome: outcome ? { status: outcome.status } : null, imageCalls: calls.current, chats: chats.current };
  return <main style={{ padding: 20 }}>
    <h1>Assistant request lifecycle</h1>
    <button onClick={acceptEdit}>Accept simulated Advanced Edit</button>
    <button onClick={run} disabled={nodes[0].data.status === "running"}>Send image revision</button>
    <button onClick={runSet} disabled={nodes[0].data.status === "running"}>Send image set</button>
    {["Switch to Seedream 5.5", "Use Seedream 5.5 to create a desert at night", "create a desert at night", "Switch to Nano Banana 3", "Set 2K and a 50mm lens", "Use a warm grade"].map(message =>
      <button key={message} onClick={async () => {
        setOutcome(null);
        controller.update("assistant", { assistantMessage: message, assistantProposePrompt: true });
        setOutcome(await controller.run(nodesRef.current[0], "assistant-chat"));
      }}>{message}</button>)}
    <button onClick={async () => {
      setOutcome(null);
      controller.update("assistant", { assistantMessage: "A futuristic glass pavilion", assistantProposePrompt: true });
      setOutcome(await controller.run(nodesRef.current[0], "assistant-chat"));
    }}>Send new image</button>
    <button onClick={async () => {
      setOutcome(null);
      controller.update("assistant", { assistantMessage: "", assistantProposal: "", resultText: "A futuristic glass pavilion at sunrise." });
      setOutcome(await controller.run(nodesRef.current[0], "assistant-generate-prompt"));
    }}>Generate Prompt output</button>
    <button onClick={() => {
      const target = nodesRef.current.find(node => node.id === "model");
      controller.update("model", { resultUrl: "/outputs/external-model-result.png",
        resultItems: [...target.data.resultItems, { type: "image", url: "/outputs/external-model-result.png" }] });
    }}>Add external model result</button>
    <button onClick={() => {
      controller.update("look", { libraryStyle: { prompt: "Sculpted clay surfaces" }, gradePreset: "Warm Grade" });
      controller.update("camera", { shotPreset: "WS", lensPreset: "18mm", typePreset: "Low Angle" });
      controller.update("board", { resultUrl: "/uploads/board-second.png" });
      controller.update("character", { activeCharacterSheetId: "custom:second" });
    }}>Change connected inputs</button>
    <button onClick={() => runShortcut("assistant-describe")} disabled={nodes[0].data.status === "running"}>Run Describe</button>
    <button onClick={() => runShortcut("assistant-improve-prompt")} disabled={nodes[0].data.status === "running"}>Run Improve Prompt</button>
    <label><input type="checkbox" checked={fail} onChange={event => setFail(event.target.checked)} />Simulate image failure</label>
    <pre>{JSON.stringify(window.assistantRequestQa, null, 2)}</pre>
  </main>;
}
