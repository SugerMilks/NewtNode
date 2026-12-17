import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// Exercise the server's actual copy, URL rewrite and resolution paths without
// starting the server or registering a test workflow in the user's library.
const server = await readFile(new URL("../server/index.js", import.meta.url), "utf8");
const section = (start, end) => server.slice(server.indexOf(start), server.indexOf(end, server.indexOf(start)));
const source = [
  section("function safeRelativeAssetPath(", "function workflowPackagePathFromSaveRequest("),
  section("function workflowPackageManifestPath(", "async function selectFolderWithDialog("),
  section("async function resolveLocalAssetPath(", "async function restoreGeneratedOutputFromHistory("),
  section("function localAssetFilePath(", "async function workflowAssetFallbackFilePath(")
].join("\n");

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "newt-package-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const uploadsDir = path.join(root, "uploads");
  const original = path.join(root, "original");
  const destination = path.join(root, "destination");
  await mkdir(uploadsDir);
  for (const dir of [original, destination]) {
    for (const group of ["outputs", "inputs", "dependencies", "thumbnails", ".newtnode"]) await mkdir(path.join(dir, group), { recursive: true });
  }
  const counts = { copies: 0, scans: 0, remoteStats: 0, listings: 0 };
  const helpers = {
    path, uploadsDir, workflowAssetsPrefix: "/workflow-assets",
    workflowPackageInputDirName: "inputs", workflowPackageOutputDirName: "outputs",
    workflowPackageDependencyDirName: "dependencies", workflowPackageThumbnailDirName: "thumbnails",
    workflowPackageMetadataDirName: ".newtnode", workflowPackageManifestFileName: "manifest.json",
    localPublicPathFromUrl: value => value.startsWith("/") ? value : "",
    readJsonFile: async file => JSON.parse(await readFile(file, "utf8").catch(() => "null")),
    findRegisteredWorkflowPackage: () => { counts.scans++; },
    workflowAssetFallbackFilePath: () => "",
    httpError: (_, message) => new Error(message),
    readdir: (...args) => { counts.listings++; return readdir(...args); },
    existsSync: file => { if (!file.startsWith(uploadsDir)) counts.remoteStats++; return existsSync(file); },
    stat: file => { if (!file.startsWith(uploadsDir)) counts.remoteStats++; return stat(file); },
    copyFile: (...args) => { counts.copies++; return copyFile(...args); }
  };
  const { copyWorkflowAssetsToPackage: save, rewriteWorkflowAssetUrls, openWorkflowPackageGraph } = new Function(
    ...Object.keys(helpers), source + "\nreturn { copyWorkflowAssetsToPackage, rewriteWorkflowAssetUrls, openWorkflowPackageGraph };"
  )(...Object.values(helpers));
  const registry = [{ id: "test", packagePath: original }];
  return { original, destination, uploadsDir, counts, rewriteWorkflowAssetUrls, openWorkflowPackageGraph,
    save: (urls, dir = original) => save(urls, "test", dir, registry) };
}

test("in-place package saves reuse the registry and one listing per directory, even for large graphs", async t => {
  const { original, counts, save } = await fixture(t);
  const urls = Array.from({ length: 759 }, (_, i) => "/workflow-assets/test/outputs/" + i + ".png");
  for (let i = 0; i < urls.length; i++) await writeFile(path.join(original, "outputs", i + ".png"), "media");
  const result = await save([...urls, ...urls]);
  assert.deepEqual(result.manifest.map(asset => asset.url), urls);
  assert.deepEqual(counts, { copies: 0, scans: 0, remoteStats: 0, listings: 4 });
});

test("Save As copies from the registered source and preserves collisions, missing files and manifest order", async t => {
  const { original, destination, uploadsDir, counts, save } = await fixture(t);
  await writeFile(path.join(original, "inputs", "frame.png"), "original");
  await writeFile(path.join(destination, "inputs", "frame.png"), "existing");
  await writeFile(path.join(uploadsDir, "frame.png"), "local");
  const urls = ["/workflow-assets/test/inputs/frame.png", "/uploads/frame.png", "/uploads/missing.png"];
  const { manifest, urlMap } = await save(urls, destination);
  assert.deepEqual(manifest.map(asset => asset.source), urls);
  assert.equal(await readFile(path.join(destination, "inputs", "frame.png"), "utf8"), "existing");
  assert.equal(await readFile(path.join(destination, manifest[0].relativePath), "utf8"), "original");
  assert.equal(await readFile(path.join(destination, manifest[1].relativePath), "utf8"), "local");
  assert.equal(manifest[2].missing, true);
  assert.equal(urlMap.has(urls[2]), false);
  assert.equal(counts.scans, 0);
  await writeFile(path.join(destination, ".newtnode", "manifest.json"), JSON.stringify({ assets: manifest }));
  counts.remoteStats = 0;
  const next = await save([urls[1]], destination);
  assert.equal(next.urlMap.get(urls[1]), urlMap.get(urls[1]));
  assert.equal(counts.remoteStats, 0);
  assert.equal(counts.copies, 2);
  await rm(path.join(destination, manifest[1].relativePath));
  const restored = await save([urls[1]], destination);
  assert.equal(await readFile(path.join(destination, restored.manifest[0].relativePath), "utf8"), "local");
  assert.equal(counts.copies, 3);
});

test("Director notes follow their exact media version on save and when reopening older packages", async t => {
  const { original, uploadsDir, save, rewriteWorkflowAssetUrls, openWorkflowPackageGraph } = await fixture(t);
  const url = "/uploads/portrait.png";
  await writeFile(path.join(uploadsDir, "portrait.png"), "source");
  const originalNotes = { ["node:" + url]: "Lead", "node:/uploads/older.png": "Previous" };
  const graph = { nodes: [
    { type: "image", data: { resultUrl: url } },
    { type: "skillDirector", data: { skillReferenceNotes: originalNotes, skillDirectorScenes: [{ snapshot: { skillReferenceNotes: originalNotes } }] } }
  ] };
  const { manifest, urlMap } = await save(graph);
  const packaged = rewriteWorkflowAssetUrls(graph, urlMap);
  const expected = { ["node:" + urlMap.get(url)]: "Lead", "node:/uploads/older.png": "Previous" };
  assert.deepEqual(packaged.nodes[1].data.skillReferenceNotes, expected);
  assert.deepEqual(packaged.nodes[1].data.skillDirectorScenes[0].snapshot.skillReferenceNotes, expected);
  await writeFile(path.join(original, ".newtnode", "manifest.json"), JSON.stringify({ assets: manifest }));
  const reopened = await openWorkflowPackageGraph({ nodes: [packaged.nodes[0], graph.nodes[1]] }, "test", original);
  assert.deepEqual(reopened.nodes[1].data.skillReferenceNotes, expected);
  assert.equal(originalNotes["node:" + url], "Lead");
});
