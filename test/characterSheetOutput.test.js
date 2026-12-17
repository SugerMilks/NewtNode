import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { characterSheetChoices, characterOutputReference, characterOutputState, assertCharacterOutputReferences, generatedCharacterSheetId, characterDefaultWardrobeId } from "../src/characterSheetLibrary.js";
import { preferredCharacterReferenceForVideo } from "../src/characterVideoSheets.js";
import { runSkillDirectorNode } from "../src/nodeRunners/skillDirector.js";
import { syncDirectorWardrobes } from "../src/filmDirectorPlan.js";
import { runImageModelGeneration } from "../src/nodeRunners/mediaModels.js";
import { nodeApi } from "../src/api/newtApi.js";
import { cloneNode } from "../src/workflowState.js";

const source = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
const compiled = buildSync({ stdin: { contents: `${source}\nexport { NodeBody, normalizeCurrentNode, connectedOutputItem, connectedImagePromptItems, imageReferenceConnectionsForModel, imageInstructionSourcesForModel, buildEffectiveImagePrompt, connectedCharacterReferences, directorPackageForVideo, storyboardCharacterReferenceItems };`, resolveDir: fileURLToPath(new URL("../src", import.meta.url)), loader: "jsx" }, bundle: true, write: false, platform: "node", format: "cjs", packages: "external", jsx: "automatic", define: { "import.meta.env": "{}" }, external: ["/newt-mark.png"], loader: { ".css": "empty" } });
const module = { exports: {} };
new Function("require", "module", "exports", compiled.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const editor = module.exports;

function character(patch = {}) {
  return { id: "emma", type: "character", data: {
    title: "Character", characterName: "Emma", locked: true, activated: true,
    characterTab: "sheet", activeCharacterSheetId: generatedCharacterSheetId(characterDefaultWardrobeId),
    cuVideoGeneration: true,
    resultUrl: "/base.png", resultItems: [{ url: "/base.png", type: "image" }],
    characterBaseSheet: { url: "/base.png" }, characterBaseVideoSheet: { url: "/base-cu.png" },
    characterSheetVariants: [
      { wardrobeId: characterDefaultWardrobeId, isBase: true, generated: { url: "/base.png" }, videoGenerated: { url: "/base-cu.png" } },
      { wardrobeId: "blue", wardrobeFileName: "Blue jacket", generated: { localUrl: "/blue.png" }, videoGenerated: { localUrl: "/blue-cu.png" } },
      { wardrobeId: "red", generated: { url: "/red.png" }, videoGenerated: { url: "/red-cu.png" } }
    ],
    characterCustomSheets: [{ id: "client", localUrl: "/client.png", fileName: "Client.png" }],
    ...patch
  } };
}
const edge = { from: { nodeId: "emma", port: "characterOut" }, to: { nodeId: "target", port: "characterIn" } };

test("Base is inspectable but regular and CU output always use the next completed sheet", () => {
  const node = character(), before = structuredClone(node);
  assert.deepEqual(characterSheetChoices(node.data).map((choice) => choice.tabLabel), ["Base", "Sheet 1", "Sheet 2", "Sheet 3"]);
  assert.equal(characterOutputReference(node.data).url, "/blue.png");
  assert.equal(preferredCharacterReferenceForVideo(node).url, "/blue-cu.png");
  assert.deepEqual(node, before);
});

test("explicit sheet choices stay authoritative and CU falls back only to the same regular wardrobe", () => {
  const red = character({ activeCharacterSheetId: generatedCharacterSheetId("red") });
  assert.equal(characterOutputReference(red.data).url, "/red.png");
  assert.equal(preferredCharacterReferenceForVideo(red).url, "/red-cu.png");
  delete red.data.characterSheetVariants[2].videoGenerated;
  assert.equal(preferredCharacterReferenceForVideo(red).url, "/red.png");
  assert.equal(preferredCharacterReferenceForVideo(red).usesCuVideoSheet, false);
  const custom = character({ activeCharacterSheetId: "custom:client" });
  assert.equal(preferredCharacterReferenceForVideo(custom).url, "/client.png");
  assert.equal(preferredCharacterReferenceForVideo(character({ cuVideoGeneration: false })).url, "/blue.png");
});

test("base-only nodes have no outgoing reference even with stale resultUrl or CU state", () => {
  const node = character();
  node.data.characterSheetVariants = node.data.characterSheetVariants.slice(0, 1);
  node.data.characterCustomSheets = [];
  assert.equal(characterOutputReference(node.data), null);
  assert.equal(preferredCharacterReferenceForVideo(node), null);
  const state = characterOutputState(node.data);
  assert.equal(state.resultUrl, "");
  assert.deepEqual(state.resultItems, []);
  assert.throws(() => assertCharacterOutputReferences([{ source: node, edge }]), /non-base sheet/);
  assert.equal(node.data.locked, true);
  assert.equal(node.data.characterBaseSheet.url, "/base.png");
});

test("known base URLs cannot leak through custom aliases or a stale CU wardrobe result", () => {
  const node = character({ activeCharacterSheetId: "custom:base-copy" });
  node.data.characterCustomSheets.unshift({ id: "base-copy", localUrl: "/base.png" });
  assert.notEqual(characterOutputReference(node.data).url, "/base.png");
  node.data.activeCharacterSheetId = generatedCharacterSheetId("blue");
  node.data.characterSheetVariants[1].videoGenerated = { url: "/base-cu.png" };
  assert.equal(preferredCharacterReferenceForVideo(node).url, "/blue.png");
});

test("fallback skips incomplete and explicitly marked bases, wraps, and supports custom-only sheets", () => {
  const node = character({ characterCustomSheets: [] });
  node.data.characterSheetVariants.unshift(node.data.characterSheetVariants.pop());
  node.data.characterSheetVariants[2].isBase = true;
  assert.equal(characterOutputReference(node.data).url, "/red.png");
  node.data.characterSheetVariants[0].generated = null;
  assert.equal(characterOutputReference(node.data), null);
  node.data.characterCustomSheets = [{ id: "client", localUrl: "/client.png" }];
  assert.equal(characterOutputReference(node.data).url, "/client.png");
  assert.equal(characterOutputReference({ resultUrl: "/legacy-complete.png" }).url, "/legacy-complete.png");
});

test("saved projects retain Base preview selection but normalize outgoing output to a wardrobe", () => {
  const node = character();
  const restored = editor.normalizeCurrentNode(JSON.parse(JSON.stringify(node)));
  assert.equal(restored.data.resultUrl, "/blue.png");
  assert.equal(restored.data.activeCharacterSheetId, node.data.activeCharacterSheetId);
  assert.equal(restored.data.characterTab, "sheet");
  assert.deepEqual(restored.data.characterBaseSheet, node.data.characterBaseSheet);
  const baseOnly = character({ characterCustomSheets: [] });
  baseOnly.data.characterSheetVariants = baseOnly.data.characterSheetVariants.slice(0, 1);
  const first = editor.normalizeCurrentNode(baseOnly);
  const reopened = editor.normalizeCurrentNode(JSON.parse(JSON.stringify(first)));
  assert.equal(reopened.data.resultUrl, "");
  assert.equal(reopened.data.characterTab, "sheet");
  assert.equal(reopened.data.locked, true);
});

test("custom-only characters keep their output after save, copy and repeated reopening without a wardrobe", () => {
  let node = character({ characterPortrait: null, characterWardrobes: [], characterSheetVariants: [],
    characterBaseSheet: null, characterBaseVideoSheet: null, activeCharacterSheetId: "custom:client",
    resultUrl: "/client.png", resultItems: [{ url: "/client.png", type: "image" }] });
  for (let i = 0; i < 3; i++) {
    if (i === 2) node = cloneNode(node);
    node = editor.normalizeCurrentNode(JSON.parse(JSON.stringify(node)));
    assert.equal(node.data.resultUrl, "/client.png");
    assert.equal(node.data.characterBaseSheet, null);
    assert.deepEqual(node.data.characterSheetVariants, []);
    assert.deepEqual(characterSheetChoices(node.data).map(choice => choice.tabLabel), ["Sheet 1"]);
    assert.equal(editor.connectedOutputItem(node, edge).url, "/client.png");
    assert.equal(preferredCharacterReferenceForVideo(node).url, "/client.png");
    assert.doesNotThrow(() => assertCharacterOutputReferences([{ source: node, edge }]));
    const html = renderToStaticMarkup(React.createElement(editor.NodeBody, { node, incoming: {}, incomingByNode: {}, connectedPortKeys: new Set() }));
    assert.match(html, /data-port-id="characterOut"/);
  }
});

test("a legacy single custom sheet is preserved without manufacturing a Base", () => {
  const node = character({ characterSheetVariants: [], characterCustomSheets: [], characterBaseSheet: null, characterBaseVideoSheet: null,
    customCharacterSheet: { localUrl: "/legacy-client.png", fileName: "Legacy.png" }, useCustomCharacterSheet: true,
    activeCharacterSheetId: "", resultUrl: "/legacy-client.png" });
  const restored = editor.normalizeCurrentNode(node);
  assert.equal(restored.data.resultUrl, "/legacy-client.png");
  assert.equal(restored.data.characterBaseSheet, null);
  assert.equal(restored.data.activeCharacterSheetId, "custom:legacy-custom-sheet");
  assert.deepEqual(restored.data.characterSheetVariants, []);
});

test("reopening repairs the specific old custom-sheet migration without changing real bases", () => {
  const custom = { localUrl: "/client.png", fileName: "Client.png" };
  const node = character({ activeCharacterSheetId: "custom:client", resultUrl: "", resultItems: [],
    characterBaseSheet: custom, characterBaseVideoSheet: null, characterBaseSignature: "",
    characterSheetVariants: [{ wardrobeId: characterDefaultWardrobeId, wardrobeUrl: "", wardrobeFileName: "Existing wardrobe", generated: custom }] });
  const restored = editor.normalizeCurrentNode(node);
  assert.equal(restored.data.resultUrl, "/client.png");
  assert.equal(restored.data.characterBaseSheet, null);
  assert.deepEqual(restored.data.characterSheetVariants, []);
  for (const proof of [{ isBase: true }, { baseSignature: "known-generation" }]) {
    const genuine = structuredClone(node);
    Object.assign(genuine.data.characterSheetVariants[0], proof);
    assert.equal(editor.normalizeCurrentNode(genuine).data.resultUrl, "");
    assert.equal(editor.normalizeCurrentNode(genuine).data.characterBaseSheet.localUrl, "/client.png");
  }
  const signed = structuredClone(node); signed.data.characterBaseSignature = "known-generation";
  assert.equal(editor.normalizeCurrentNode(signed).data.resultUrl, "");
});

test("actual image, video, Director package and Storyboard connections all exclude Base", () => {
  const node = character(), items = [{ source: node, edge }];
  assert.equal(editor.connectedOutputItem(node, edge).url, "/blue.png");
  assert.deepEqual(editor.connectedImagePromptItems(items).map((item) => item.url), ["/blue.png"]);
  assert.deepEqual(editor.connectedCharacterReferences(items).map((item) => item.url), ["/blue-cu.png"]);
  assert.deepEqual(editor.storyboardCharacterReferenceItems({ data: { useInternalStoryboardCharacters: false } }, items).map((item) => item.url), ["/blue.png"]);
  const director = { id: "director", type: "skillDirector", data: { skillDirectorBuilt: true, resultText: "@Emma walks home", skillDirectorActiveReferenceTags: ["Emma"] } };
  assert.deepEqual(editor.directorPackageForVideo(director, { director: { characterIn: items } }).references.map((item) => item.url), ["/blue-cu.png"]);
});

test("Image Model casts the named lead from the selected sheet before the Mood Board, including after sheet changes", async t => {
  const generate = t.mock.method(nodeApi, "generateImage", async () => ({
    response: { ok: true }, data: { image: { localUrl: "/outputs/result.png" } }
  }));
  const source = character({ characterName: "Woman" });
  const incoming = {
    transferIn: [{ source: { id: "board", type: "transfer", data: { activated: true, resultUrl: "/board.png" } } }],
    characterIn: [{ source, edge }]
  };
  for (const [model, promptText, selected, url] of [
    ["Nano Banana Pro", "A @Woman laughing with friends", generatedCharacterSheetId("red"), "/red.png"],
    ["Seedream 5.5", "The @WOMAN laughing with friends", "custom:client", "/client.png"]
  ]) {
    source.data.activeCharacterSheetId = selected;
    const node = { id: "target", type: "imageModel", data: { model, aspectRatio: "16:9" } };
    const references = editor.imageReferenceConnectionsForModel(model, incoming);
    const items = editor.connectedImagePromptItems(references, {}, { prompt: promptText });
    const instructions = editor.imageInstructionSourcesForModel(model, incoming);
    const prompt = editor.buildEffectiveImagePrompt(promptText, instructions, "16:9", {}, items);
    await runImageModelGeneration({ node, prompt, imagePromptItems: items, index: 0, recipeContext: { incoming, originalPrompt: promptText } });
    const payload = generate.mock.calls.at(-1).arguments[0];
    assert.deepEqual(payload.imagePromptUrls, [url, "/board.png"]);
    assert.deepEqual(payload.imagePromptLabels, ["Woman Character Sheet", "MOOD_BOARD.png"]);
    assert.ok(payload.prompt.startsWith('The character from Image 1 ("Woman Character Sheet") laughing with friends'));
    assert.match(payload.prompt, /one character across all views.*lead performing.*Image 2 \(MOOD_BOARD.png\).*Ignore its cast/s);
    assert.doesNotMatch(payload.prompt, /@woman|A the character|the the character/i);
  }
  assert.equal(generate.mock.callCount(), 2);
});

test("Image Model preserves an edit source and binds an untagged lead even if a voice edge is present", () => {
  const source = character();
  const incoming = {
    imagePromptIn: [{ source: { id: "background", type: "image", data: { title: "Scene", resultUrl: "/scene.png" } },
      edge: { from: { port: "imageOut" }, to: { port: "imagePromptIn" } } }],
    characterIn: [{ source, edge }, { source, edge: { ...edge, from: { ...edge.from, port: "voiceOut" } } }]
  };
  const refs = editor.connectedImagePromptItems(editor.imageReferenceConnectionsForModel("Nano Banana 3", incoming));
  const instructions = editor.imageInstructionSourcesForModel("Nano Banana 3", incoming);
  const prompt = editor.buildEffectiveImagePrompt("Laughing in @Scene with @EmmaLee.", instructions, "16:9", {}, refs);
  assert.deepEqual(refs.map(ref => ref.url), ["/scene.png", "/blue.png"]);
  assert.match(prompt, /reference labeled "@Scene" with @EmmaLee/);
  assert.match(prompt, /Image 2 \("Emma Character Sheet"\)/);
  assert.equal(prompt.match(/CHARACTER REFERENCE:/g).length, 1);
});

test("Director LLM receives the usable sheet, never the selected base", async (t) => {
  const call = t.mock.method(nodeApi, "runSkillDirector", async () => ({ response: { ok: true }, data: { text: "@Emma walks home" } }));
  await runSkillDirectorNode({ node: { id: "director", data: { sceneOverview: "@Emma walks home", skillDirectorAction: "build" } }, incoming: { characterIn: [{ source: character(), edge }] }, sourceLabel: () => "Emma" });
  assert.equal(call.mock.calls[0].arguments[0].characterInputs[0].url, "/blue.png");
});

test("actual Character tabs are Base, Sheet 1 onward and clicking Base preserves safe output", () => {
  let node = character();
  let director = { id: "target", type: "skillDirector", data: {
    skillDirectorBuilt: true, resultText: "@Emma smiles.", skillDirectorLocks: { shotList: true },
    shotList: "CUT 1: @Emma smiles.", shotListNotes: "Continuity ledger: @Emma wears a blue jacket."
  } };
  const updateSource = source.slice(source.indexOf("  function updateNode("), source.indexOf("  async function uploadMediaAsset("));
  const nodesRef = { current: [node] };
  const deps = {
    nodesRef, edgesRef: { current: [edge] }, characterOutputState, syncDirectorWardrobes,
    setNodes: (update) => { [node, director] = update([node, director]); },
    syncConnectedPreviewNodes: (nodes) => nodes
  };
  const updateNode = new Function(...Object.keys(deps), `${updateSource}\nreturn updateNode;`)(...Object.values(deps));
  const props = () => ({ node, incoming: {}, incomingByNode: {}, connectedPortKeys: new Set(), onUpdate: updateNode });
  const html = renderToStaticMarkup(React.createElement(editor.NodeBody, props()));
  assert.match(html, />Base<\/button>/);
  assert.match(html, />Sheet 1<\/button>/);
  assert.match(html, />Sheet 3<\/button>/);
  assert.doesNotMatch(html, />Sheet 4<\/button>/);
  function buttons(element) {
    if (!element || typeof element !== "object") return [];
    return [...(element.type === "button" && element.props.role === "tab" ? [element] : []),
      ...React.Children.toArray(element.props?.children).flatMap(buttons)];
  }
  function renderTree() {
    let tree;
    function Capture() { tree = editor.NodeBody(props()); return tree; }
    renderToStaticMarkup(React.createElement(Capture));
    return tree;
  }
  const tabs = buttons(renderTree());
  tabs.find((button) => button.props.children === "Sheet 2").props.onClick();
  assert.equal(node.data.resultUrl, "/red.png");
  assert.equal(director.data.skillDirectorOutputStale, true);
  assert.equal(director.data.shotListNotes, "Continuity ledger: @Emma wears the outfit from the selected character sheet.");
  assert.equal(director.data.skillDirectorLocks.shotList, true);
  buttons(renderTree()).find((button) => button.props.children === "Base").props.onClick();
  assert.equal(node.data.activeCharacterSheetId, generatedCharacterSheetId(characterDefaultWardrobeId));
  assert.equal(node.data.resultUrl, "/blue.png");
  assert.equal(nodesRef.current[0].data.resultUrl, "/blue.png");
  updateNode(node.id, { characterSheetVariants: node.data.characterSheetVariants.slice(0, 1), characterCustomSheets: [] });
  assert.equal(node.data.resultUrl, "");
  assert.equal(node.data.locked, true);
  assert.equal(editor.connectedOutputItem(node, edge), null);
});
