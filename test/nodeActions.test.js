import test from "node:test";
import assert from "node:assert/strict";
import { alternativeGraph, canPinResult, connectionPath, nodeMediaResult, nodeQuestionContext, publishedSource } from "../src/nodeActions.js";
import { imageRecipe, recreateRecipe, resultRecipe, videoRecipe } from "../src/generationRecipes.js";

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
