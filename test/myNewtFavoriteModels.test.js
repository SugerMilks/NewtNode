import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import * as models from "../src/modelOptions.js";
import { isCoverageNode } from "../src/coveragePresets.js";
import { isSeedance25Model } from "../src/seedance25.js";
import { isMiniMaxH3Model } from "../src/minimaxH3.js";
import { isKling4Model } from "../src/kling4.js";
import * as happyWan from "../src/happyWan.js";
import { myNewtSettings, myNewtDefaults, myNewtSnapshot } from "../src/myNewt/contract.js";
import { normalizeMyNewtFavoriteModels, myNewtFavoriteCreationPatch, myNewtPresetModelChoices, applyMyNewtPresetModelChoices } from "../src/myNewt/favoriteModels.js";
import { myNewtPlannedModelError, normalizeMyNewtPlan } from "../src/myNewt/plan.js";
import { newtPresetDetails, newtPresetSummary, newtPresetRevision } from "../server/newt-preset-discovery.js";
import { estimateImageRunCost } from "../src/generationPricing.js";
import { buildMyNewtLocalWorkflow, myNewtLocalAction } from "../src/myNewt/localActions.js";
import { instantiateNewtPreset } from "../src/myNewt/presets.js";
import { buildMyNewtDuplicateGraph } from "../src/myNewt/localCopies.js";
import { MyNewtService } from "../server/my-newt.js";

const favorites = { favoriteImageModel: "Nano Banana Pro", favoriteVideoModel: "Kling O3 Pro" };
const catalog = [
  { type: "imageModel", options: { model: models.imageModelOptions }, ports: { input: [{ id: "promptIn" }], output: [{ id: "imageOut" }] } },
  { type: "videoModel", options: { model: models.videoModelOptions }, ports: { input: [{ id: "promptIn" }, { id: "directorIn" }], output: [{ id: "videoOut" }] } },
  { type: "coverage", options: { model: ["OpenAI Image 2", "Nano Banana Pro", "OpenAI Image 2.6 Flare"] } },
  { type: "character", options: { characterSheetModel: ["Nano Banana Pro", "Nano Banana Pro", "OpenAI Image 2"] } },
  { type: "skillDirector", options: { skillVideoModel: models.videoModelOptions }, ports: { input: [], output: [{ id: "directorOut" }] } },
  { type: "plainText", ports: { input: [], output: [{ id: "promptOut" }] } },
  { type: "preview", ports: { input: [{ id: "sourceIn" }], output: [] } }
].map((item) => ({ ...item, label: item.type }));

test("favorite models are optional, normalized, and retained with other saved settings", () => {
  assert.equal(myNewtDefaults.favoriteImageModel, ""); assert.equal(myNewtDefaults.favoriteVideoModel, "");
  assert.deepEqual(normalizeMyNewtFavoriteModels(), { favoriteImageModel: "", favoriteVideoModel: "" });
  for (const value of [null, 1, {}, "unknown", "Seedream 4.5", "Luma Dream Machine"]) {
    assert.deepEqual(normalizeMyNewtFavoriteModels({ favoriteImageModel: value, favoriteVideoModel: value }), { favoriteImageModel: "", favoriteVideoModel: "" });
  }
  const saved = myNewtSettings(JSON.parse(JSON.stringify({ ...favorites, autoReview: true, budget: 20, allowImages: true })));
  assert.equal(saved.favoriteImageModel, favorites.favoriteImageModel); assert.equal(saved.favoriteVideoModel, favorites.favoriteVideoModel);
  assert.equal(saved.autoReview, true); assert.equal(saved.budget, 20); assert.equal(saved.allowImages, true);
  assert.equal(myNewtSettings({ ...saved, favoriteImageModel: "" }).favoriteImageModel, "");
});

test("favorites apply only to supported fresh node choices and explicit models win", () => {
  for (const type of ["imageModel", "coverage", "character", "videoModel", "skillDirector"]) {
    const field = type === "character" ? "characterSheetModel" : type === "skillDirector" ? "skillVideoModel" : "model";
    const model = ["videoModel", "skillDirector"].includes(type) ? favorites.favoriteVideoModel : favorites.favoriteImageModel;
    assert.deepEqual(myNewtFavoriteCreationPatch(type, favorites, catalog), { [field]: model });
    assert.deepEqual(myNewtFavoriteCreationPatch(type, favorites, catalog, { [field]: "Explicit model" }), {});
  }
  for (const type of ["storyboard", "text", "utility", "composer", "myNewt", "preview"]) assert.deepEqual(myNewtFavoriteCreationPatch(type, favorites, catalog), {});
  assert.deepEqual(myNewtFavoriteCreationPatch("character", { favoriteImageModel: "OpenAI Image 2.6 Flare" }, catalog), {});
  assert.deepEqual(myNewtFavoriteCreationPatch("coverage", { favoriteImageModel: "OpenAI Image 2.6 Sunburst" }, catalog), {});
  assert.deepEqual(myNewtFavoriteCreationPatch("imageModel", {}, catalog), {});
});

test("disabled favorites stay saved but are not selected, even in secondary image tools", () => {
  const disabled = catalog.map((entry) => entry.type === "imageModel" ? { ...entry, options: { model: ["OpenAI Image 2"] } } : entry);
  for (const type of ["imageModel", "coverage", "character"]) assert.deepEqual(myNewtFavoriteCreationPatch(type, favorites, disabled), {});
  assert.equal(myNewtSettings(favorites).favoriteImageModel, "Nano Banana Pro");
  assert.deepEqual(myNewtFavoriteCreationPatch("imageModel", favorites, []), {});
});

test("music workflows do not select a favorite that cannot accept the track", () => {
  for (const type of ["skillDirector", "videoModel"]) assert.deepEqual(myNewtFavoriteCreationPatch(type, favorites, catalog, {}, { musicRequired: true }), {});
  assert.deepEqual(myNewtFavoriteCreationPatch("skillDirector", favorites, catalog, { skillApproach: "music-video" }), {});
  assert.deepEqual(myNewtFavoriteCreationPatch("skillDirector", { favoriteVideoModel: "MiniMax H3" }, catalog, {}, { musicRequired: true }), { skillVideoModel: "MiniMax H3" });
});

const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
function editorFunctionSource(name) {
  const start = editor.indexOf(`function ${name}(`), end = editor.indexOf("\nfunction ", start + 1);
  assert.ok(start >= 0 && end > start); return editor.slice(start, end);
}
function createDataFactory(settings = favorites) {
  const start = editor.indexOf("  const newtCreationData ="), end = editor.indexOf("  const myNewtTaskController =", start);
  assert.ok(start >= 0 && end > start);
  const deps = { ...models, ...happyWan, isCoverageNode, isSeedance25Model, isMiniMaxH3Model, isKling4Model, myNewtFavoriteCreationPatch,
    nodesRef: { current: [{ type: "myNewt", data: settings }] }, myNewtCatalog: catalog, generationProvider: "fal",
    validateMyNewtOptions: (type, patch) => { const choices = catalog.find((entry) => entry.type === type)?.options || {}; for (const [key, value] of Object.entries(patch)) if (choices[key]) assert.ok(choices[key].includes(value)); },
    imageModelSelectionPatch: (data, model) => ({ model, resolution: data.resolution || "2K", quality: data.quality || "high" }),
    normalizeImageModelResolutionForModel: (value) => value || "2K", normalizeImageModelAspectRatio: (value) => value || "16:9"
  };
  const functions = ["isKlingO3Model", "isKlingO34kModel", "videoModelSelectionPatch"].map(editorFunctionSource).join("\n");
  return new Function(...Object.keys(deps), `${functions}\n${editor.slice(start, end)}\nreturn newtCreationData;`)(...Object.values(deps));
}

test("actual Newt creation uses favorite selections and normalizes dependent video settings", () => {
  const create = createDataFactory();
  const data = { model: "Seedance 2.0", resolution: "720p", duration: "30 seconds", aspectRatio: "21:9", prompt: "Keep this", generateAudio: false };
  const original = structuredClone(data);
  const next = create("videoModel", data);
  assert.equal(next.model, "Kling O3 Pro"); assert.equal(next.resolution, "1080p"); assert.equal(next.duration, "15 seconds");
  assert.equal(next.aspectRatio, "16:9"); assert.equal(next.generateAudio, false); assert.equal(next.prompt, "Keep this");
  assert.deepEqual(data, original);
  assert.equal(create("imageModel", { model: "OpenAI Image 2" }).model, "Nano Banana Pro");
  const explicit = create("videoModel", data, { model: "MiniMax H3", duration: "8 seconds", resolution: "2K" });
  assert.equal(explicit.model, "MiniMax H3"); assert.equal(explicit.duration, "8 seconds");
  assert.deepEqual(createDataFactory({})("videoModel", data), data);
});

test("Kling 4 favorites normalize newly created video settings and never enable music workflows", () => {
  const preference = { favoriteVideoModel: "Kling 4" };
  assert.equal(normalizeMyNewtFavoriteModels(preference).favoriteVideoModel, "Kling 4");
  const created = createDataFactory(preference)("videoModel", { model: "Seedance 2.5", duration: "15 seconds", resolution: "4K", aspectRatio: "4:3" });
  assert.equal(created.model, "Kling 4");
  assert.equal(created.duration, "5 seconds");
  assert.equal(created.resolution, "1080p");
  assert.equal(created.aspectRatio, "16:9");
  assert.deepEqual(myNewtFavoriteCreationPatch("videoModel", preference, catalog, {}, { musicRequired: true }), {});
});

test("fresh free workflows use favorites without modifying existing nodes, presets or duplicates", () => {
  const create = createDataFactory();
  const options = { catalog, nodeWidth: () => 300, createData: (type, title) => create(type, { title, model: type === "videoModel" ? "Seedance 2.0" : "OpenAI Image 2" }) };
  for (const id of ["image", "video", "director"]) {
    const graph = buildMyNewtLocalWorkflow(id, options);
    const modelNode = graph.nodes.find((node) => node.type === (id === "image" ? "imageModel" : "videoModel"));
    assert.equal(modelNode.data.model, id === "image" ? favorites.favoriteImageModel : favorites.favoriteVideoModel);
    if (id === "director") assert.equal(graph.nodes[0].data.skillVideoModel, favorites.favoriteVideoModel);
  }
  const graph = { nodes: [{ id: "image", type: "imageModel", x: 0, y: 0, data: { title: "Saved image", model: "OpenAI Image 2.6 Flare", resolution: "2K" } }], edges: [], groups: [] };
  const original = structuredClone(graph);
  const copy = instantiateNewtPreset(graph, { x: 10, y: 10 }); assert.equal(copy.nodes[0].data.model, "OpenAI Image 2.6 Flare");
  const duplicate = buildMyNewtDuplicateGraph(graph, ["image"], 1); assert.equal(duplicate.nodes[0].data.model, "OpenAI Image 2.6 Flare");
  assert.deepEqual(graph, original);
  const action = myNewtLocalAction('Set "Saved image" model to OpenAI Image 2', { ...graph, catalog }, { ...favorites, allowExisting: true });
  assert.equal(action.route, "local"); assert.equal(action.action.payload.patch.model, "OpenAI Image 2");
  const update = editor.slice(editor.indexOf("    update: (id, patch) => {"), editor.indexOf("    create: (type, request) => {"));
  assert.doesNotMatch(update, /newtCreationData|Favorite/);
});

test("the planner receives favorites for new copies while protecting existing models and the library", async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "newt-favorites-"));
  let request;
  const service = new MyNewtService({ directory, getKey: () => "mock", invoke: async (body) => {
    request = body;
    return { usage: { input_tokens: 100, output_tokens: 100 }, output: [{ type: "function_call", name: "project_action", call_id: "plan", arguments: JSON.stringify({ operation: "plan", payload: JSON.stringify({ summary: "Image setup", steps: [{ title: "Create setup" }], deliverables: [{ kind: "workflow", label: "Setup", count: 1 }], runs: [] }), reason: "Plan" }) }] };
  } });
  await service.ready;
  t.after(async () => { await Promise.all([...service.queues.values()]); await rm(directory, { recursive: true, force: true }); });
  const owner = { projectId: "favorite-test", nodeId: "newt" };
  const graph = myNewtSnapshot({ ...owner, catalog, nodes: [{ id: "newt", type: "myNewt", data: {} }], edges: [] });
  const started = await service.start({ ...owner, brief: "Design a new image layout for this campaign", settings: favorites, snapshot: graph });
  for (let i = 0; i < 1000 && service.loops.size; i++) await new Promise((resolve) => setTimeout(resolve, 3));
  assert.equal(service.loops.size, 0); assert.equal(service.jobs.get(started.id).status, "plan-approval");
  const context = JSON.parse(request.input.findLast((item) => item.content?.startsWith?.("Current project data")).content.split("\n").slice(1).join("\n"));
  assert.equal(context.permissions.favoriteImageModel, favorites.favoriteImageModel);
  assert.equal(context.permissions.favoriteVideoModel, favorites.favoriteVideoModel);
  assert.match(request.instructions, /defaults for NEW nodes and NEW workflow copies/);
  assert.match(request.instructions, /Never change those models just to match a favorite/);
  assert.match(request.instructions, /copyModelChoices/);
  const stored = JSON.parse(await readFile(path.join(directory, `${started.id}.json`), "utf8"));
  assert.equal(stored.settings.favoriteVideoModel, favorites.favoriteVideoModel);
  await service.control(started.id, { ...owner, action: "settings", settings: { ...stored.settings, favoriteImageModel: "OpenAI Image 2.6 Flare" } });
  assert.equal(service.jobs.get(started.id).settings.favoriteImageModel, "OpenAI Image 2.6 Flare");
  assert.deepEqual(service.jobs.get(started.id).snapshot, graph);
});

const flare = "OpenAI Image 2.6 Flare";
const stillPreset = () => ({ id: "standard", name: "Standard Workflow", graph: {
  nodes: [{ id: "image", type: "imageModel", x: 20, y: 40, data: {
    title: "Museum sculpture", model: "OpenAI Image 2", resolution: "2K", aspectRatio: "16:9", quality: "high", prompt: "A museum sculpture", batchCount: "1"
  } }, { id: "style", type: "style", data: { stylePreset: "Cinematic Standard", gradePreset: "Custom", customGradeImage: "/uploads/grade.png" } }],
  edges: [{ from: { nodeId: "style", port: "styleOut" }, to: { nodeId: "image", port: "styleIn" } }], groups: []
} });
const favoriteCatalog = catalog.map(entry => ({ ...entry, modelControls: entry.type === "imageModel" ? {
  [flare]: { resolution: ["1K", "2K", "4K"], aspectRatio: ["16:9", "1:1"], quality: ["low", "medium", "high"] }
} : entry.type === "videoModel" ? {
  "Seedance 2.5": { resolution: ["720p", "1080p", "4K"], duration: ["5 seconds", "15 seconds"], aspectRatio: ["16:9 (Landscape)"] }
} : {} }));

test("new automatic preset copies use Flare without changing the library, manual copies or existing output metadata", () => {
  const preset = stillPreset();
  preset.graph.nodes[0].data.resultItems = [{ url: "/outputs/previous.png", model: "OpenAI Image 2" }];
  const original = structuredClone(preset), settings = { favoriteImageModel: flare };
  const choices = myNewtPresetModelChoices(preset.graph, settings, favoriteCatalog);
  assert.deepEqual(choices, { patches: [{ nodeId: "image", patch: { model: flare } }], skipped: [] });
  const adapted = applyMyNewtPresetModelChoices(preset.graph, choices.patches, createDataFactory(settings));
  const copied = instantiateNewtPreset(adapted);
  assert.equal(copied.nodes[0].data.model, flare);
  for (const field of ["quality", "resolution", "aspectRatio", "prompt", "batchCount", "resultItems"]) assert.deepEqual(copied.nodes[0].data[field], original.graph.nodes[0].data[field]);
  assert.deepEqual(copied.nodes[1].data, original.graph.nodes[1].data);
  assert.deepEqual(preset, original);
  assert.equal(instantiateNewtPreset(preset.graph).nodes[0].data.model, "OpenAI Image 2");
  assert.equal(buildMyNewtDuplicateGraph(preset.graph, ["image"], 1).nodes[0].data.model, "OpenAI Image 2");
  assert.match(editor, /options\.agent && options\.modelPatches\?\.length/);
});

test("explicit preset model requests win, and invalid overrides cannot silently select a favorite", () => {
  const preset = stillPreset(), settings = { favoriteImageModel: flare };
  assert.deepEqual(myNewtPresetModelChoices(preset.graph, settings, favoriteCatalog, { overrides: { image: "OpenAI Image 2" } }).patches, []);
  assert.deepEqual(myNewtPresetModelChoices(preset.graph, settings, favoriteCatalog, { overrides: { image: "Nano Banana Pro" } }).patches[0].patch, { model: "Nano Banana Pro" });
  for (const overrides of [{ missing: flare }, { style: flare }, { image: "Unknown" }, { image: null }, { image: "" }]) {
    assert.throws(() => myNewtPresetModelChoices(preset.graph, settings, favoriteCatalog, { overrides }));
  }
  assert.throws(() => applyMyNewtPresetModelChoices(preset.graph, [{ nodeId: "missing", patch: { model: flare } }], createDataFactory()));
});

test("disabled, unavailable, locked, protected and incompatible favorites do not alter preset production settings", () => {
  const settings = { favoriteImageModel: flare };
  const disabled = favoriteCatalog.map(entry => entry.type === "imageModel" ? { ...entry, options: { model: ["OpenAI Image 2"] } } : entry);
  assert.equal(myNewtPresetModelChoices(stillPreset().graph, settings, disabled).skipped.length, 1);
  assert.equal(myNewtPresetModelChoices(stillPreset().graph, settings, favoriteCatalog, { provider: "atlas" }).patches[0].patch.model, flare);
  assert.match(myNewtPresetModelChoices(stillPreset().graph, { favoriteImageModel: "Nano Banana 3" }, favoriteCatalog, { provider: "atlas" }).skipped[0].reason, /provider/);
  for (const change of [{ locked: true }, { myNewtProtection: { approved: true } }, { resolution: "8K" }, { aspectRatio: "3:1" }, { quality: "max" }]) {
    const preset = stillPreset(); Object.assign(preset.graph.nodes[0].data, change);
    const choices = myNewtPresetModelChoices(preset.graph, settings, favoriteCatalog);
    assert.equal(choices.patches.length, 0); assert.equal(choices.skipped.length, 1);
  }
});

test("video favorites preserve compatible saved settings and defer model-specific or Director-controlled inputs", () => {
  const graph = { nodes: [{ id: "v", type: "videoModel", data: { model: "Seedance 2.0", resolution: "1080p", aspectRatio: "16:9", duration: "5 seconds" } }], edges: [] };
  const settings = { favoriteVideoModel: "Seedance 2.5" };
  const choices = myNewtPresetModelChoices(graph, settings, favoriteCatalog);
  const copy = applyMyNewtPresetModelChoices(graph, choices.patches, createDataFactory(settings));
  assert.equal(copy.nodes[0].data.model, "Seedance 2.5"); assert.equal(copy.nodes[0].data.duration, "5 seconds");
  assert.equal(copy.nodes[0].data.resolution, "1080p"); assert.equal(copy.nodes[0].data.aspectRatio, "16:9 (Landscape)");
  for (const port of ["directorIn", "referenceAudioIn", "startFrameIn"]) {
    const choices = myNewtPresetModelChoices({ ...graph, edges: [{ from: { nodeId: "source", port: "out" }, to: { nodeId: "v", port } }] }, settings, favoriteCatalog);
    assert.equal(choices.patches.length, 0); assert.equal(choices.skipped.length, 1);
  }
});

test("preset inspection exposes effective model choices without changing its revision or saved settings", () => {
  const preset = stillPreset(), revision = newtPresetRevision(preset);
  const details = newtPresetDetails(preset, {}, { settings: { favoriteImageModel: flare }, catalog: favoriteCatalog, provider: "fal" });
  assert.equal(details.revision, revision); assert.equal(details.nodes[0].data.model, "OpenAI Image 2");
  assert.equal(details.copyModelChoices.patches[0].patch.model, flare);
  const overridden = newtPresetDetails(preset, { nodeIds: ["image"], modelOverrides: { image: "Nano Banana Pro" } }, { settings: { favoriteImageModel: flare }, catalog: favoriteCatalog });
  assert.equal(overridden.copyModelChoices.patches[0].patch.model, "Nano Banana Pro");
  const styleOnly = newtPresetDetails(preset, { nodeIds: ["style"] }, { settings: { favoriteImageModel: flare }, catalog: favoriteCatalog });
  assert.deepEqual(styleOnly.copyModelChoices, { patches: [], skipped: [] });
});

test("planned model checks match the intended new deliverable, not unrelated intermediate nodes", () => {
  const node = stillPreset().graph.nodes[0];
  const plan = { deliverables: [{ kind: "image", nodeTitle: node.data.title, settings: { model: flare } }] };
  assert.equal(myNewtPlannedModelError(plan, node, flare), "");
  assert.match(myNewtPlannedModelError(plan, node, "OpenAI Image 2"), /No generation was submitted/);
  assert.equal(myNewtPlannedModelError(plan, { ...node, data: { title: "Other image" } }, "OpenAI Image 2"), "");
  assert.equal(myNewtPlannedModelError(plan, { ...node, type: "storyboard" }, "OpenAI Image 2"), "");
});

test("the preset hook carries agent model choices but leaves manual insertion and duplication alone", async () => {
  const hook = await readFile(new URL("../src/myNewt/useNewtPresets.js", import.meta.url), "utf8");
  const calls = [], preset = { ...stillPreset(), revision: "current" };
  const deps = {
    useRef: current => ({ current }), useState: value => [value, () => {}], useEffect() {},
    newtPresetsApi: { get: async () => structuredClone(preset) }
  };
  const usePresets = new Function(...Object.keys(deps), `${hook.slice(hook.indexOf("export function ")).replace("export function", "function")}\nreturn useNewtPresets;`)(...Object.values(deps));
  const adapter = { projectId: "project", canvasId: "canvas", onStatus() {}, insert: async (...args) => { calls.push(args); return { createdIds: ["copy"] }; } };
  const controller = usePresets(adapter), patches = [{ nodeId: "image", patch: { model: flare } }];
  await controller.insertForAgent(preset.id, {}, "current", patches);
  assert.deepEqual(calls[0][2], { agent: true, modelPatches: patches });
  await controller.insert(preset.id, {});
  assert.equal(calls[1][2], undefined);
  await controller.insertGraphForAgent(preset.graph, { preserveIncoming: true });
  assert.equal(calls[2][2].modelPatches, undefined);
  await assert.rejects(controller.insertForAgent(preset.id, {}, "old", patches), /changed after Newt inspected/);
  assert.equal(calls.length, 3);
});

test("preparation stops a stale approved model before any provider submission", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "newt-favorite-plan-")), owner = { projectId: "project", nodeId: "newt" };
  const node = { ...stillPreset().graph.nodes[0], data: { ...stillPreset().graph.nodes[0].data, model: flare } };
  const plan = { summary: "Make an image", steps: [{ id: "run", title: "Generate" }], deliverables: [{ kind: "image", nodeId: node.id, settings: { model: "OpenAI Image 2" } }] };
  let stage = 0, submissions = 0;
  const service = new MyNewtService({ directory, getKey: () => "mock", relay: async () => { submissions++; }, invoke: async () => {
    const [operation, payload] = ++stage === 1 ? ["plan", plan] : stage === 2 ? ["run", { nodeId: node.id }] : ["ask", { message: "Replan with the correct model." }];
    return { usage: { input_tokens: 1, output_tokens: 1 }, output: [{ type: "function_call", name: "project_action", call_id: crypto.randomUUID(), arguments: JSON.stringify({ operation, payload: JSON.stringify(payload) }) }] };
  } });
  const settle = async () => { for (let i = 0; i < 1000 && service.loops.size; i++) await new Promise(resolve => setTimeout(resolve, 3)); assert.equal(service.loops.size, 0); };
  t.after(async () => { await settle(); await Promise.all([...service.queues.values()]); await rm(directory, { recursive: true, force: true }); });
  const started = await service.start({ ...owner, brief: "Generate an image", settings: { autoReview: true, allowImages: true }, snapshot: myNewtSnapshot({ ...owner, nodes: [node], edges: [] }) });
  await settle(); const job = service.jobs.get(started.id); job.newIds = [node.id];
  const actionId = job.pending.id;
  await service.prepare(job.id, { ...owner, actionId, preview: { model: flare, estimatedCost: 0.2 } });
  await settle();
  assert.equal(await service.claim(job.id, { ...owner, actionId, clientId: "test" }), null);
  assert.ok(job.activity.some(item => /approved deliverable names another model/.test(item.text)));
  assert.equal(submissions, 0); assert.deepEqual(job.receipts, {});
});

test("local named-preset commands also receive favorites without an LLM or media call", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "newt-local-favorite-")), preset = stillPreset();
  const service = new MyNewtService({ directory, presetStore: { get: async () => ({ ...preset, revision: newtPresetRevision(preset) }) },
    invoke: () => assert.fail("Local insertion must not call an LLM"), relay: () => assert.fail("No media generation") });
  t.after(async () => { await Promise.all([...service.queues.values()]); await rm(directory, { recursive: true, force: true }); });
  const snapshot = myNewtSnapshot({ nodes: [], edges: [], catalog: favoriteCatalog, presets: [newtPresetSummary(preset)] });
  const task = await service.start({ projectId: "local", nodeId: "newt", brief: 'Insert preset "Standard Workflow"', snapshot,
    settings: { favoriteImageModel: flare, autoReview: true } });
  for (let i = 0; i < 1000 && service.loops.size; i++) await new Promise(resolve => setTimeout(resolve, 3));
  const job = service.jobs.get(task.id);
  assert.equal(job.execution, "local"); assert.equal(job.spent, 0);
  assert.equal(job.pending.payload.presetModelPatches[0].patch.model, flare);
  assert.equal(job.pending.payload.presetRevision, newtPresetRevision(preset));
});

test("the reported Standard Workflow task carries Flare from inspection through plan, insertion and one mocked paid request", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "newt-favorite-copy-"));
  const preset = stillPreset(), original = structuredClone(preset), calls = [], owner = { projectId: "museum", nodeId: "newt" };
  const settings = { favoriteImageModel: flare, autoReview: true, allowImages: true, allowUnpricedGenerations: true, budget: 20 };
  const chosen = { ...preset.graph.nodes[0].data, model: flare, kind: "image" };
  const plan = { summary: "A museum sculpture", workflowBasis: { mode: "presets", presetIds: [preset.id], reason: "Use Standard Workflow with the favorite model in its new copy." },
    steps: [{ id: "create", title: "Build" }, { id: "run", title: "Generate" }], deliverables: [{ kind: "image", nodeTitle: chosen.title, settings: { model: flare }, count: 1 }], runs: [chosen] };
  let stage = 0, targetId;
  const response = (operation, payload) => ({ output: [{ type: "function_call", name: "project_action", call_id: crypto.randomUUID(),
    arguments: JSON.stringify({ operation, payload: JSON.stringify(payload), reason: operation }) }], usage: { input_tokens: 10, output_tokens: 10 } });
  const service = new MyNewtService({ directory, getKey: () => "mock", provider: () => "fal",
    presetStore: { list: async () => [newtPresetSummary(preset)], get: async () => ({ ...structuredClone(preset), revision: newtPresetRevision(preset) }) },
    invoke: async body => {
      switch (++stage) {
        case 1: return response("read", { presetId: preset.id });
        case 2: {
          const read = body.input.filter(item => item.type === "function_call_output").map(item => JSON.parse(item.output)).find(item => item.copyModelChoices);
          assert.equal(read.copyModelChoices.patches[0].patch.model, flare);
          return response("plan", plan);
        }
        case 3: return response("preset", { presetId: preset.id, stepId: "create" });
        case 4: return response("run", { nodeId: targetId, stepId: "run" });
        default: return response("finish", { message: "Image created with the favorite." });
      }
    }, relay: async (route, body) => {
      calls.push({ route, body }); return { status: 200, data: { image: { localUrl: "/outputs/mock-favorite.png" }, cost: { amountUsd: 0.3 } } };
    }
  });
  const settle = async () => { for (let i = 0; i < 1000 && service.loops.size; i++) await new Promise(resolve => setTimeout(resolve, 3)); assert.equal(service.loops.size, 0); };
  t.after(async () => { await settle(); await Promise.all([...service.queues.values()]); await rm(directory, { recursive: true, force: true }); });
  const live = myNewtSnapshot({ ...owner, nodes: [{ id: "newt", type: "myNewt", data: {} }], edges: [], catalog: favoriteCatalog });
  const started = await service.start({ ...owner, brief: "Create an image of a giant sculpture in a modern museum.", settings, snapshot: live });
  await settle(); const job = service.jobs.get(started.id);
  assert.equal(job.plan.runs[0].model, flare);
  assert.equal(job.plan.estimatedGenerationCost, estimateImageRunCost(chosen));
  let actionId = job.pending.id;
  const action = await service.claim(job.id, { ...owner, actionId, clientId: "test" });
  const inserted = instantiateNewtPreset(applyMyNewtPresetModelChoices(preset.graph, action.payload.presetModelPatches, createDataFactory(settings)));
  targetId = inserted.nodes.find(node => node.type === "imageModel").id;
  live.nodes.push(...inserted.nodes); live.edges.push(...inserted.edges);
  await service.complete(job.id, { ...owner, actionId, clientId: "test", result: { createdIds: inserted.nodes.map(node => node.id) }, snapshot: structuredClone(live) });
  await settle(); actionId = job.pending.id;
  await service.prepare(job.id, { ...owner, actionId, preview: { ...chosen, count: 1, estimatedCost: estimateImageRunCost(chosen) } });
  assert.ok(await service.claim(job.id, { ...owner, actionId, clientId: "test" }));
  const request = { ...owner, actionId, clientId: "test", sequence: 1, route: "/api/node/generate-image", body: { ...chosen, nodeId: targetId } };
  await service.request(job.id, request); await service.request(job.id, request);
  Object.assign(live.nodes.find(node => node.id === targetId).data, { status: "complete", resultUrl: "/outputs/mock-favorite.png" });
  await service.complete(job.id, { ...owner, actionId, clientId: "test", result: { nodeId: targetId, status: "complete" }, snapshot: structuredClone(live) });
  await settle(); assert.equal(job.status, "complete"); assert.equal(calls.length, 1); assert.equal(calls[0].body.model, flare);
  assert.deepEqual(preset, original);
});
