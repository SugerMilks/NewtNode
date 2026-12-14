import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { nodeMenuEntries, nodeTypeDefinitions, nodeTypeLabel } from "../src/nodeRegistry.js";
import { utilityImageModelNames, utilityModelDescriptions } from "../src/modelOptions.js";
import { myNewtDefaults, myNewtSavedDefaults, myNewtSettings } from "../src/myNewt/contract.js";
import { clearStaleRunningState } from "../src/workflowState.js";
import { migrateOpenAiImageSettings } from "../src/openAiImage26.js";
import { migrateSeedreamSettings } from "../src/seedream55.js";
import { migrateNanoBananaSettings } from "../src/nanoBanana3.js";

test("Newt is first in the shared sidebar and context-menu catalog with its existing type", async () => {
  assert.deepEqual(nodeTypeDefinitions[0], { type: "myNewt", label: "Newt" });
  assert.equal(nodeTypeDefinitions.filter(({ type }) => type === "myNewt").length, 1);
  assert.equal(nodeTypeLabel("myNewt"), "Newt");
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  assert.match(editor, /const nodeCatalog = nodeTypeDefinitions\.map/);
  assert.match(editor, /nodeMenuEntries\(nodeCatalog, nodePreferences\)/);
  assert.equal(editor.match(/\{visibleNodeCatalog\.map\(\(item\) =>/g)?.length, 2);
});

test("only fresh Newt nodes enable automation by default; saved permissions, titles and tasks survive", async () => {
  const editor = await readFile(new URL("../src/NodeEditor.jsx", import.meta.url), "utf8");
  const load = (name) => {
    const start = editor.indexOf(`function ${name}(`);
    assert.ok(start >= 0);
    const end = editor.indexOf("\nfunction ", start + 1);
    assert.ok(end > start);
    return new Function("nodeTypeLabel", "myNewtDefaults", "myNewtSavedDefaults", "clearStaleRunningState", "migrateOpenAiImageSettings", "migrateSeedreamSettings", "migrateNanoBananaSettings", `${editor.slice(start, end)}\nreturn ${name};`)(nodeTypeLabel, myNewtDefaults, myNewtSavedDefaults, clearStaleRunningState, migrateOpenAiImageSettings, migrateSeedreamSettings, migrateNanoBananaSettings);
  };
  const create = load("createDefaultNodeData"), normalize = load("normalizeCurrentNode");
  const fresh = create("myNewt", "My Newt", 1);
  assert.deepEqual(fresh, { title: "Newt", ...myNewtDefaults });
  for (const key of ["allowExisting", "allowImages", "allowVideos", "autoReview", "allowUnpricedGenerations"]) {
    assert.equal(myNewtSettings(fresh)[key], true, key);
    assert.equal(myNewtSettings(normalize({ type: "myNewt", data: {} }).data)[key], false, key);
    const custom = { ...fresh, [key]: false };
    assert.deepEqual(normalize({ type: "myNewt", data: custom }).data, custom);
  }
  for (const title of [undefined, "", "My Newt", "Newt", "My Newt Assistant", "Studio Assistant"]) {
    const node = { id: "existing-agent", type: "myNewt", x: 123, y: 456, data: { title, budget: 12, jobId: "saved-task", myNewtSummary: { status: "paused" }, brief: "Original request" } };
    const original = structuredClone(node);
    const expectedTitle = !title || title === "My Newt" ? "Newt" : title;
    const result = normalize(node);
    assert.deepEqual(result, { ...node, data: { ...myNewtSavedDefaults, ...node.data, title: expectedTitle } });
    assert.deepEqual(normalize(result), result);
    assert.deepEqual(node, original);
  }
});

test("Coverage lives in Utility Image and Composer is removed from all node menus", () => {
  assert.equal(nodeTypeDefinitions.some(({ type }) => type === "coverage" || type === "composer"), false);
  assert.equal(utilityImageModelNames.coverage, "Coverage");
  assert.match(utilityModelDescriptions.Coverage, /nine camera angles/);
});

test("the Film Director node is presented as Director", () => {
  assert.equal(nodeTypeDefinitions.find(({ type }) => type === "skillDirector")?.label, "Director");
});

test("Image Editor follows Director in the shared node menus", () => {
  for (const myNewt of [true, false]) {
    const menu = nodeMenuEntries(nodeTypeDefinitions, { myNewt });
    const directorIndex = menu.findIndex(({ type }) => type === "skillDirector");
    assert.ok(directorIndex >= 0);
    assert.deepEqual(menu[directorIndex + 1], { type: "imageEditor", label: "Image Editor" });
    assert.deepEqual(menu[directorIndex + 2], { type: "editor", label: "Video Editor" });
    assert.equal(menu.filter(({ type }) => type === "imageEditor").length, 1);
  }
});

test("Auto Aspect lives inside Utility Image instead of the node catalog", () => {
  assert.equal(nodeTypeDefinitions.some(({ type }) => type === "autoAspect"), false);
  assert.equal(utilityImageModelNames.autoAspect, "Auto Aspect");
  assert.match(utilityModelDescriptions[utilityImageModelNames.autoAspect], /aspect ratios/i);
});

test("Frame It and 3D live inside Utility Image instead of the node catalog", () => {
  assert.equal(nodeTypeDefinitions.some(({ type }) => type === "frameIt"), false);
  assert.equal(nodeTypeDefinitions.some(({ type }) => type === "model3d"), false);
  assert.equal(utilityImageModelNames.frameIt, "Frame It");
  assert.equal(utilityImageModelNames.model3d, "3D");
  assert.match(utilityModelDescriptions[utilityImageModelNames.frameIt], /poseable/i);
  assert.match(utilityModelDescriptions[utilityImageModelNames.model3d], /GLB 3D model/i);
});
