import test from "node:test";
import assert from "node:assert/strict";
import { alternativeGraph, canPinResult, connectionPath, nodeMediaResult, nodeQuestionContext, publishedSource } from "../src/nodeActions.js";
import { historyImageRecipe, imageRecipe, projectRecipeItem, recreateRecipe, resultRecipe, videoRecipe } from "../src/generationRecipes.js";
import { characterOutputReference } from "../src/characterSheetLibrary.js";
import { activeFilmStillGrade } from "../src/filmStillGrade.js";
import { imageCameraInstruction, moodBoardAspectInstruction, stylePresetPrompts, transferPromptSuffix } from "../src/modelOptions.js";
import { styleGradePresetPrompts } from "../src/styleGrade.js";

const node = (id, type, data = {}) => ({ id, type, data, canvasId: "c" });
const link = (id, source, target, port = "imagePromptIn") => ({
  id, from: { nodeId: source, port: "imageOut" }, to: { nodeId: target, port }, color: "blue"
});
const setup = {
  canvasId: "c", createData: () => ({}), outputPort: type => ({ id: type + "Out", color: "blue" }),
  position: () => ({ x: 10, y: 5 })
};
const image = { type: "image", url: "/outputs/first.png", label: "First" };
const next = { type: "image", url: "/outputs/next.png", label: "Next" };

test("a pin publishes only that result without overwriting the active batch or its selection", () => {
  const source = node("n", "imageModel", { resultItems: [image, next], resultUrl: next.url, selectedResultIndex: 1 });
  assert.equal(publishedSource(source), source);
  source.data.pinnedOutput = nodeMediaResult(source, image.url);
  assert.equal(nodeMediaResult(source).url, next.url);
  assert.deepEqual(publishedSource(source).data.resultItems, [image]);
  assert.equal(publishedSource(source).data.selectedResultIndex, 0);
  assert.equal(source.data.selectedResultIndex, 1);
  source.data.resultItems = [next];
  assert.equal(nodeMediaResult(source, image.url).url, image.url);
  assert.equal(publishedSource(structuredClone(source)).data.resultUrl, image.url);
  source.data.pinnedOutput = null;
  assert.equal(publishedSource(source).data.resultUrl, next.url);
  assert.equal(nodeMediaResult(source, image.url), null);
  assert.equal(canPinResult(source, { ...image, type: "audio" }), false);
  assert.equal(canPinResult(source, { ...image, url: "https://example.org/image.png" }), false);
  assert.equal(canPinResult(node("s", "style"), {}), false);
  assert.equal(canPinResult(node("v", "videoModel"), { type: "video", url: "/outputs/movie.mp4" }), true);
});

test("Explore Alternative clones independent state and incoming wires, never outbound wires or live tasks", () => {
  const original = node("subject", "text", { title: "Draft", pinnedOutput: image, jobId: "running-id",
    assistantTargetId: "model", assistantConversation: [{ role: "user", content: "a" }] });
  const input = link("in", "ref", "subject", "imageIn");
  const output = link("out", "subject", "model", "promptIn");
  const graph = alternativeGraph(original, [input, output], { x: 400, y: 210 });
  const [copy] = graph.nodes;
  assert.notEqual(copy.id, original.id);
  assert.equal(copy.x, 400);
  assert.equal(copy.data.pinnedOutput, undefined);
  assert.equal(copy.data.assistantTargetId, "");
  assert.equal(copy.data.jobId, "");
  assert.equal(graph.edges.length, 1);
  assert.notEqual(graph.edges[0].id, "in");
  assert.deepEqual(graph.edges[0].from, input.from);
  assert.deepEqual(graph.edges[0].to, { ...input.to, nodeId: copy.id });
  copy.data.assistantConversation[0].content = "b";
  assert.equal(original.data.assistantConversation[0].content, "a");
  assert.equal(original.data.pinnedOutput, image);
  assert.throws(() => alternativeGraph(node("n", "myNewt"), [], {}), /Newt/);
});

test("wire trace follows the path in both directions, skips siblings and terminates on cycles", () => {
  const edges = [link("a", "source", "left"), link("b", "left", "right"), link("c", "right", "end"),
    link("d", "source", "sibling"), link("e", "end", "right"), link("f", "unrelated", "right")];
  assert.deepEqual(connectionPath(edges, "b"), new Set(["a", "b", "c", "e"]));
  assert.equal(connectionPath(edges, "gone").size, 0);
});

test("Ask Chat Model includes relevant settings and adjacent ports, not unrelated content or job data", () => {
  const director = node("n", "skillDirector", { skillVideoModel: "Seedance 2.5", skillDurationSeconds: "15",
    jobId: "secret", prompt: "secret", apiKey: "secret", savedState: "secret" });
  const camera = node("cam", "camera", { shotPreset: "Close Up", prompt: "secret" });
  const other = { ...node("other", "style", { stylePreset: "secret" }), canvasId: "different" };
  const context = nodeQuestionContext(director, [director, camera, other],
    [link("a", "cam", "n", "cameraIn"), link("b", "other", "n", "styleIn")], (_, id) => id);
  assert.equal(context.settings.skillVideoModel, "Seedance 2.5");
  assert.equal(context.settings.skillDurationSeconds, "15");
  assert.equal(context.links.length, 1);
  assert.equal(context.links[0].settings.shotPreset, "Close Up");
  assert.doesNotMatch(JSON.stringify(context), /secret/);
});

test("image recipes freeze style, grade and camera, without duplicating the grade or nesting prior recipes", () => {
  const style = node("s", "style", { gradePreset: "Custom", stylePreset: "Painterly 3D",
    customPalettePreviewUrl: "/uploads/grade.png", customPaletteColors: ["#abcdef"], resultItems: [image] });
  const camera = node("c", "camera", { lensPreset: "35mm" });
  const model = node("m", "imageModel", { model: "Nano Banana 3", quality: "other", resolution: "2K", batchCount: "4" });
  const captured = imageRecipe({ node: model, prompt: "A foggy coast. 35mm.", aspectRatio: "16:9",
    imagePromptItems: [{ ...next, generationRecipe: { prompt: "previous" } }, { url: "/uploads/grade.png", label: "Grade" }],
    recipeContext: { provider: "fal", originalPrompt: "A foggy coast.", incoming: {
      styleIn: [{ source: style }], cameraIn: [{ source: camera }] } } });
  style.data.customPaletteColors[0] = "#000000";
  assert.doesNotMatch(JSON.stringify(captured), /previous|first.png/);
  const recipe = resultRecipe({ ...image, generationRecipe: captured });
  assert.equal(recipe.settings.quality, undefined);
  assert.equal(recipe.settings.thinkingLevel, "medium");
  assert.equal(recipe.submitted, "A foggy coast. 35mm.");
  const { nodes, edges } = recreateRecipe(recipe, setup);
  assert.equal(nodes[0].data.prompt, "A foggy coast.");
  assert.equal(nodes[0].data.batchCount, "1");
  assert.equal(nodes.find(n => n.type === "style").data.customPaletteColors[0], "#abcdef");
  assert.equal(nodes.find(n => n.type === "camera").data.lensPreset, "35mm");
  assert.deepEqual(edges.map(edge => edge.to.port), ["cameraIn", "styleIn", "imagePromptIn"]);
  assert.ok(nodes.every(n => n.data.status === "ready" && n.canvasId === "c"));
});

test("image setup round trips from local History with editable prompt sources, look, active wardrobe and board", () => {
  const still = "/uploads/still.png";
  const colors = Array.from({ length: 10 }, (_, index) => "#00000" + index);
  const grade = { version: 1, colors, imageUrl: still };
  const brief = node("t", "plainText", { title: "Action", text: "@Ada jumps." });
  const chat = node("chat", "text", { title: "Lighting", resultText: "At sunset.", assistantConversation: [{ content: "private" }] });
  const actor = node("a", "character", { title: "Lead", characterName: "Ada", characterTraits: ["Bold"],
    characterWardrobes: [{ id: "coat", localUrl: "/uploads/outfit.png" }], activeCharacterSheetId: "generated:coat",
    characterSheetVariants: [{ wardrobeId: "other", generated: { url: "/outputs/unused.png" } },
      { wardrobeId: "coat", generated: image }], characterVoices: [{ localUrl: "/uploads/private.wav" }] });
  const board = node("b", "transfer", { title: "Texture", resultUrl: next.url, hiddenPrompt: "Lighting only.",
    transferImages: [{ id: "source", localUrl: "/uploads/texture.jpg" }] });
  const style = node("s", "style", { gradePreset: "Custom", stylePreset: "Painterly 3D",
    customPalettePreviewUrl: still, filmStillGrade: grade });
  const incoming = { promptIn: [{ source: brief }, { source: chat }], styleIn: [{ source: style }],
    imagePromptIn: [{ source: node("location", "image", { title: "Park", resultUrl: image.url }) }],
    characterIn: [{ source: actor }], transferIn: [{ source: board }] };
  const prompt = "@Ada jumps.\nAt sunset.";
  const items = [image, { ...image, referenceSourceId: "a" }, { ...next, referenceSourceId: "b" }, { url: still }];
  const captured = imageRecipe({ node: node("m", "imageModel", { title: "Wide", model: "Nano Banana 3" }),
    prompt: "Compiled hidden instructions", imagePromptItems: items, recipeContext: { incoming, originalPrompt: prompt } });
  board.data.transferImages[0].localUrl = "/uploads/new.jpg";
  actor.data.characterTraits[0] = "Shy";
  const body = { generationRecipe: captured, prompt: captured.submitted, model: captured.settings.model, imagePromptUrls: items.map(i => i.url) };
  assert.equal(historyImageRecipe({ ...body, prompt: "different" }), undefined);
  assert.equal(historyImageRecipe({ ...body, imagePromptUrls: [] }), undefined);
  const frozen = JSON.parse(JSON.stringify(historyImageRecipe(body)));
  assert.doesNotMatch(JSON.stringify(frozen), /unused|private|Compiled hidden/);
  const recipe = resultRecipe({ type: "image" }, { generationRecipe: frozen, prompt: captured.submitted });
  const restored = recreateRecipe(recipe, setup);
  const byType = type => restored.nodes.find(n => n.type === type).data;
  assert.equal(byType("imageModel").title, "Wide");
  assert.equal(byType("imageModel").prompt, "");
  assert.equal(byType("plainText").text, "@Ada jumps.");
  assert.equal(byType("text").resultText, "At sunset.");
  assert.equal(byType("image").title, "Park");
  assert.equal(byType("character").activeCharacterSheetId, "generated:coat");
  assert.equal(characterOutputReference(byType("character")).url, image.url);
  assert.deepEqual(byType("character").characterTraits, ["Bold"]);
  assert.equal(byType("transfer").transferImages[0].localUrl, "/uploads/texture.jpg");
  assert.deepEqual(activeFilmStillGrade(byType("style")), grade);
  assert.deepEqual(restored.edges.map(e => e.to.port), ["promptIn", "promptIn", "styleIn", "imagePromptIn", "characterIn", "transferIn"]);
  assert.ok(restored.edges.every(e => e.to.nodeId === restored.nodes[0].id));
  assert.ok(recreateRecipe(recipe, setup).nodes.every(n => !restored.nodes.some(other => other.id === n.id)));
});

test("shared image files keep distinct roles and @reference names", () => {
  const actor = node("a", "character", { title: "Lead", resultUrl: image.url });
  const saved = imageRecipe({ node: node("m", "imageModel", { model: "Nano Banana 3" }), prompt: "Compiled",
    imagePromptItems: [{ ...image, sourceTitle: "Original" }, { ...image, referenceSourceId: "a" }],
    recipeContext: { incoming: { characterIn: [{ source: actor }] }, originalPrompt: "Use @Original." } });
  const { nodes, edges } = recreateRecipe(resultRecipe({ ...image, generationRecipe: saved }), setup);
  assert.deepEqual(nodes.slice(1).map(n => n.data.title), ["Original", "Lead"]);
  assert.deepEqual(edges.map(e => e.to.port), ["imagePromptIn", "characterIn"]);
});

test("Chat image sets restore the chosen job, not the conversation or a sibling prompt", () => {
  const source = node("chat", "text", { title: "Chat Model", resultText: "Other output" });
  const saved = imageRecipe({ node: node("m", "imageModel", { model: "Nano Banana 3" }), prompt: "Hidden set instructions",
    imagePromptItems: [], recipeContext: { incoming: { promptIn: [{ source }] }, originalPrompt: "Close shot",
      job: { nodeId: source.id, prompt: "Close shot" } } });
  const { nodes } = recreateRecipe(resultRecipe({ ...image, generationRecipe: saved }), setup);
  assert.equal(nodes[1].type, "text");
  assert.equal(nodes[1].data.resultText, "Close shot");
  assert.doesNotMatch(JSON.stringify(nodes), /Hidden set|Other output/);
});

test("a legacy thumbnail restores matching text wires only for the exact original result", () => {
  const source = node("t", "plainText", { text: "Original" });
  const old = { ...image, generationRecipe: { version: 1, type: "imageModel", compiled: false,
    prompt: "Original", settings: { model: "Nano Banana 3" }, inputs: [] } };
  const model = node("m", "imageModel", { resultItems: [old, next], resultUrl: next.url });
  const resolve = item => projectRecipeItem(item, [model], { m: { promptIn: [{ source }] } });
  assert.equal(resolve(image).generationRecipe.inputs[0].text, "Original");
  assert.equal(resolve(next).generationRecipe, undefined);
  source.data.text = "Changed since generation";
  assert.deepEqual(resolve(image).generationRecipe.inputs, []);
  old.generationRecipe.compiled = true;
  assert.equal(resolve(image).generationRecipe.compiled, true);
});

test("legacy Batch prompts match the recorded row even after reordering or changing the original text", () => {
  const batch = node("b", "batch", { title: "Batch", batchSlots: ["second", "first"].map(id => ({ id, kind: "prompt" })) });
  const source = node("first", "plainText", { title: "Location", text: "A coastline" });
  const old = { ...image, generationRecipe: { version: 1, type: "imageModel", compiled: false,
    prompt: "A coastline", settings: { model: "Nano Banana 3" }, inputs: [{ port: "cameraIn", values: { lensPreset: "35mm" } }] } };
  const model = node("m", "imageModel", { resultItems: [old, next], resultUrl: next.url });
  const graph = { m: { promptIn: [{ source: batch, edge: { from: { port: "promptOut" }, to: { nodeId: "m", port: "promptIn" } } }] },
    b: { first: [{ source, edge: link("1", "first", "b", "first") }],
      second: [{ source: node("second", "plainText", { text: "A forest" }), edge: link("2", "second", "b", "second") }] } };
  const restore = () => recreateRecipe(resultRecipe(projectRecipeItem(image, [model], graph)), setup);
  const { nodes, edges } = restore();
  assert.deepEqual(nodes.map(n => n.type), ["imageModel", "plainText", "camera"]);
  assert.equal(nodes[1].data.title, "Location");
  assert.equal(nodes[2].data.lensPreset, "35mm");
  assert.equal(edges.length, 2);
  source.data.text = "A replacement brief";
  assert.equal(restore().nodes[1].data.text, "A coastline");
});

test("a complete batch receipt wins over a compiled thumbnail and restores the inline brief once", () => {
  const settings = { model: "Nano Banana 3", prompt: "Coast", batchCount: "4" };
  const recipe = imageRecipe({ node: node("m", "imageModel", settings), imagePromptItems: [], prompt: "Coast with instructions",
    recipeContext: { batch: true, originalPrompt: "Coast", incoming: { cameraIn: [{ source: node("c", "camera", { lensPreset: "85mm" }) }] } } });
  const captured = historyImageRecipe({ generationRecipe: recipe, prompt: recipe.submitted, model: settings.model });
  const thumbnail = { ...image, generationRecipe: { version: 1, type: "imageModel", settings, compiled: true, inputs: [], prompt: recipe.submitted } };
  const { nodes } = recreateRecipe(resultRecipe(thumbnail, { generationRecipe: captured }), setup);
  assert.deepEqual(nodes.map(n => n.type), ["imageModel", "plainText", "camera"]);
  assert.equal(nodes[0].data.prompt, "");
  assert.equal(nodes[0].data.batchCount, "1");
  assert.equal(nodes[1].data.text, "Coast");
  assert.equal(nodes[2].data.lensPreset, "85mm");
});

test("partial history separates exact standard instructions, never guessing the missing Mood Board", () => {
  const camera = { shotPreset: "CU", lensPreset: "35mm", typePreset: "Low Angle" };
  const text = "First line.\n\nA portrait with a wide view.";
  const prompt = [text, stylePresetPrompts["Photography Film"], styleGradePresetPrompts["Cool Grade"], transferPromptSuffix,
    moodBoardAspectInstruction("16:9", "MOOD_BOARD.png"), imageCameraInstruction(camera)].join("\n\n");
  const settings = { model: "Seedream 5.5", aspectRatio: "16:9", imagePromptCount: 1, imagePromptLabels: ["MOOD_BOARD.png"] };
  const recipe = resultRecipe(image, { prompt, settings });
  assert.equal(recipe.partial, true);
  assert.equal(recipe.submitted, prompt);
  assert.deepEqual(recipe.missingLabels, ["MOOD_BOARD.png"]);
  const { nodes } = recreateRecipe(recipe, setup);
  assert.deepEqual(nodes.map(n => n.type), ["imageModel", "plainText", "camera", "style"]);
  assert.equal(nodes[1].data.text, text);
  for (const [key, value] of Object.entries(camera)) assert.equal(nodes[2].data[key], value);
  assert.equal(nodes[3].data.stylePreset, "Photography Film");
  assert.equal(nodes[3].data.gradePreset, "Cool Grade");
  const prose = prompt + " but not quite.";
  const partial = resultRecipe(image, { prompt: prose, settings });
  assert.equal(partial.prompt, prose);
  assert.equal(partial.inputs.length, 1);
});

test("compiled video recipes restore frame and audio inputs, not the live Director or paid job", () => {
  const saved = videoRecipe({ model: "Seedance 2.5", duration: "8", prompt: "Track left",
    filmDirector: { secret: "private plan" }, startFrameUrls: [image.url], referenceAudioUrls: ["/uploads/music.wav"],
    referenceVideoUrls: ["/uploads/clip.mp4"], jobId: "123" }, { seed: 0, cost: { provider: "fal" } });
  const recipe = resultRecipe({ type: "video", generationRecipe: saved });
  const { nodes, edges } = recreateRecipe(recipe, setup);
  assert.equal(recipe.provider, "fal");
  assert.equal(nodes[0].type, "videoModel");
  assert.equal(nodes[0].data.seed, 0);
  assert.equal(nodes[0].data.jobId, undefined);
  assert.doesNotMatch(JSON.stringify(saved), /private plan/);
  assert.deepEqual(edges.map(edge => edge.to.port), ["startFrameIn", "referenceVideoIn", "referenceAudioIn"]);
  assert.deepEqual(nodes.slice(1).map(n => n.type), ["image", "video", "audio"]);
});

test("history is explicitly partial; missing or malformed recipes cannot add arbitrary inputs", () => {
  const prior = resultRecipe(image, { modelName: "Nano Banana 3", prompt: "Historic", seed: 5 });
  assert.equal(prior.partial, true);
  assert.equal(prior.settings.seed, 5);
  assert.equal(recreateRecipe(prior, setup).nodes[0].data.prompt, "Historic");
  for (const bad of [null, { port: "unknown", url: next.url }, { port: "imagePromptIn", url: "https://example.org/invalid" }]) {
    const partial = resultRecipe({ ...image, generationRecipe: { version: 1, type: "imageModel",
      settings: { model: "Nano Banana 3" }, prompt: "x", inputs: [bad] } });
    assert.equal(partial.partial, true);
    assert.deepEqual(partial.inputs, []);
    assert.throws(() => recreateRecipe(partial, setup), /No supported/);
  }
});
