import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { filmDirectorApproachOptions } from "../src/filmDirectorApproaches.js";
import { directorFreedom } from "../src/filmDirectorDirection.js";
import { filmDirectorPlan } from "../src/filmDirectorPlan.js";
import { addFilmDirectorScene, filmDirectorReferenceVideoModes } from "../src/filmDirectorScenes.js";

const compiled = buildSync({ entryPoints: [fileURLToPath(new URL("../src/components/NodeBodies.jsx", import.meta.url))], bundle: true, write: false, platform: "node", format: "cjs", packages: "external", jsx: "automatic", loader: { ".css": "empty" }, define: { "import.meta.env": "{}" }, external: ["/newt-mark.png"] });
const module = { exports: {} };
new Function("require", "module", "exports", compiled.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const config = { input: ["characterIn", "locationIn", "imageIn", "styleIn", "referenceVideoIn", "musicIn"].map(id => ({ id, label: id, color: "#ffd800" })), output: [{ id: "directorOut", label: "Director", color: "#ffd800" }] };
const attr = (node, name) => node?.attrs?.find(item => item.name === name)?.value;
const hasClass = (node, name) => (attr(node, "class") || "").split(" ").includes(name);
function find(node, predicate) {
  if (predicate(node)) return node;
  for (const child of node.childNodes || []) { const match = find(child, predicate); if (match) return match; }
}
function render(data = {}, props = {}) {
  return parseFragment(renderToStaticMarkup(React.createElement(module.exports.SkillDirectorNodeBody, {
    node: { id: "director", data: { sceneName: "Scene 1", skillVideoModel: "Seedance 2.5", skillResolution: "1080p", ...data } },
    config, outputPort: config.output[0], incoming: {}, connectedPortKeys: new Set(), ...props
  })));
}
const getSwitch = tree => find(tree, node => attr(node, "aria-label") === "Director Draft mode");

test("Director separates manual edit decisions from lock notices before building", () => {
  const data = { sceneOverview: "A fresh action.", styleDirection: "Ink", motionDirection: "Locked-off throughout.",
    shotList: "CUT 1: A previous action.", skillDirectorStaleStages: { motion: true, shotList: true, shotListEdited: true } };
  const manual = render(data);
  const buildButton = node => hasClass(node, "run-node-button");
  assert.notEqual(attr(find(manual, buildButton), "disabled"), undefined);
  for (const label of ["Keep edits", "Refresh on build"]) {
    assert.ok(find(manual, node => node.tagName === "button" && node.childNodes[0]?.value === label));
  }
  const locked = render({ ...data, skillDirectorLocks: { shotList: true } });
  assert.equal(attr(find(locked, buildButton), "disabled"), undefined);
  assert.ok(find(locked, node => node.value?.includes("Keeping locked:")));
});

test("Video help compares all three modes and gives each Approach a distinct example", () => {
  const incoming = { referenceVideoIn: [{ source: { data: { resultUrl: "/outputs/clip.mp4" } } }] };
  const group = node => attr(node, "aria-label") === "Reference video options";
  const examples = new Set();
  for (const { value: skillApproach, label } of filmDirectorApproachOptions) {
    for (const mode of filmDirectorReferenceVideoModes) {
      const tree = render({ skillApproach, skillDirectorReferenceVideoOptions: { [mode]: true } }, { incoming });
      const options = find(tree, group);
      const tip = find(options, node => attr(node, "role") === "tooltip");
      assert.notEqual(attr(tip, "hidden"), undefined);
      assert.equal(attr(tip, "data-mode"), mode);
      const title = find(tip, node => node.tagName === "strong").childNodes[0].value;
      assert.equal(title, mode[0].toUpperCase() + mode.slice(1) + ": " + label);
      examples.add(find(tip, node => node.tagName === "p").childNodes[0].value);
      const labels = options.childNodes.filter(node => node.tagName === "label");
      assert.equal(labels.length, 3);
      for (const option of labels) {
        const input = find(option, node => node.tagName === "input");
        const detail = find(tip, node => attr(node, "id") === attr(input, "aria-describedby"));
        assert.equal(detail.tagName, "dd");
        assert.equal(attr(input, "checked") !== undefined, hasClass(detail.parentNode, "current"));
      }
    }
  }
  assert.equal(examples.size, filmDirectorApproachOptions.length * filmDirectorReferenceVideoModes.length);
  const empty = find(render(), group);
  assert.notEqual(attr(find(empty, node => node.tagName === "input"), "disabled"), undefined);
  const pending = find(render({}, { incoming: { referenceVideoIn: [{ source: { data: {} } }] } }), group);
  for (const options of [empty, pending]) {
    assert.equal(find(options, node => attr(node, "role") === "tooltip"), undefined);
    assert.equal(find(options, node => attr(node, "aria-describedby") !== undefined), undefined);
  }
  const pinned = find(render({}, { incoming: { referenceVideoIn: [{ url: "/outputs/clip.mp4", source: { data: {} } }] } }), group);
  assert.ok(find(pinned, node => attr(node, "role") === "tooltip"));
});

test("Continue Previous Scene compares plan continuity with Extend and explains an unfinished previous scene", () => {
  const control = node => attr(node, "aria-label") === "Continue Previous Scene";
  const next = addFilmDirectorScene({ skillDirectorBuilt: true, resultText: "End on the platform." });
  assert.equal(find(render(), control), undefined);
  assert.equal(find(render({ ...next, skillDirectorReferenceVideoOptions: { extend: true } }), control), undefined);
  const examples = new Set();
  for (const { value: skillApproach, label } of filmDirectorApproachOptions) {
    const tree = render({ ...next, skillApproach, skillDirectorContinue: true });
    const toggle = find(tree, control);
    assert.equal(attr(toggle, "disabled"), undefined);
    const tip = find(tree, node => attr(node, "id") === attr(toggle, "aria-describedby"));
    assert.equal(attr(tip, "role"), "tooltip");
    assert.notEqual(attr(tip, "hidden"), undefined);
    assert.equal(find(tip, node => node.tagName === "strong").childNodes[0].value, "Continue Previous Scene: " + label);
    const rows = find(tip, node => node.tagName === "dl").childNodes;
    assert.deepEqual(rows.map(row => find(row, node => node.tagName === "dt").childNodes[0].value), ["Off", "On", "Extend"]);
    assert.ok(hasClass(rows[1], "current"));
    examples.add(find(rows[1], node => node.tagName === "dd").childNodes[0].value);
    assert.match(find(rows[2], node => node.tagName === "dd").childNodes[0].value, /attached video.*takes priority/);
  }
  assert.equal(examples.size, filmDirectorApproachOptions.length);
  const unfinished = render(addFilmDirectorScene({}));
  const toggle = find(unfinished, control);
  assert.notEqual(attr(toggle, "disabled"), undefined);
  const tip = find(unfinished, node => attr(node, "id") === attr(toggle, "aria-describedby"));
  assert.match(find(tip, node => node.tagName === "p").childNodes[0].value, /Build the previous scene's Final Prompt/);
});

test("a blank Style can lock its default without a board and Camera previews the selected Approach", () => {
  const tree = render({ skillApproach: "animation" });
  const styleLock = node => attr(node, "aria-label") === "Lock style direction";
  assert.match(attr(find(tree, styleLock), "title"), /default style/);
  assert.equal(attr(find(tree, styleLock), "disabled"), undefined);
  assert.match(attr(find(tree, node => attr(node, "aria-label") === "Director camera direction"), "placeholder"), /virtual-camera/);
  const incoming = { styleIn: [{ source: { id: "board", data: { resultUrl: "/board.png" } } }] };
  assert.notEqual(attr(find(render({}, { incoming }), styleLock), "disabled"), undefined);
});

test("Scene Setup only offers automatic Style for a ready board and a pending, editable style", () => {
  const board = { source: { id: "board", type: "transfer", data: { activated: true, resultUrl: "/paint.png" } } };
  const hint = (data, styleIn = [board], running = false) => {
    const tree = render(data, { incoming: { styleIn }, running });
    return attr(find(tree, node => /^(Lock|Unlock) scene setup$/.test(attr(node, "aria-label"))), "title");
  };
  for (const skillDirectorVisualStyle of [false, true]) {
    assert.match(hint({ skillDirectorVisualStyle }), /generate Style Direction from the Mood Board/);
  }
  assert.equal(hint({}, []), undefined);
  assert.equal(hint({}, [board, { ...board, url: "" }]), undefined);
  assert.equal(hint({}, [board], true), undefined);
  assert.equal(hint({ skillDirectorLocks: { setup: true } }), undefined);
  const data = { styleDirection: "Pastel", ...filmDirectorPlan({ styleDirection: "Pastel" }, { styleIn: [board] }).patch };
  const changed = [{ ...board, url: "/ink.png" }];
  assert.equal(hint(data), undefined);
  assert.match(hint(data, changed), /generate Style Direction/);
  assert.equal(hint({ ...data, skillDirectorLocks: { style: true } }, changed), undefined);
  assert.equal(hint({ ...data, skillDirectorStaleStages: { styleEdited: true } }, changed), undefined);
});

test("Visual Style compares written and visual guidance for the selected Approach only with a Mood Board", () => {
  const board = { id: "board", type: "transfer", data: { title: "Paint", resultUrl: "/outputs/paint.png" } };
  const incoming = { styleIn: [{ source: board }] };
  const control = node => attr(node, "aria-label") === "Visual Style";
  assert.equal(find(render(), control), undefined);
  const descriptions = new Set();
  for (const { value: skillApproach, label } of filmDirectorApproachOptions) {
    for (const enabled of [false, true]) {
      const tree = render({ skillApproach, skillDirectorVisualStyle: enabled, skillDirectorLocks: { setup: enabled } }, { incoming });
      const toggle = find(tree, control);
      const tip = find(tree, node => attr(node, "id") === attr(toggle, "aria-describedby"));
      assert.equal(attr(toggle, "aria-checked"), String(enabled));
      assert.equal(attr(toggle, "disabled") !== undefined, enabled);
      assert.equal(attr(tip, "role"), "tooltip");
      assert.notEqual(attr(tip, "hidden"), undefined);
      assert.equal(find(tip, node => node.tagName === "strong").childNodes[0].value, "Visual Style: " + label);
      const active = find(tip, node => hasClass(node, "current"));
      assert.equal(find(active, node => node.tagName === "dt").childNodes[0].value, enabled ? "On" : "Off");
      const detail = find(active, node => node.tagName === "dd").childNodes[0].value;
      if (enabled) {
        assert.match(detail, /restyle every character, prop and location/);
        descriptions.add(detail);
      } else assert.match(detail, /without the board image/);
    }
  }
  assert.equal(descriptions.size, filmDirectorApproachOptions.length);
});

test("Directorial Freedom defaults to Balanced and keeps examples available when locked", () => {
  const tree = render({ skillDirectorLocks: { setup: true } });
  const slider = find(tree, node => attr(node, "type") === "range");
  const label = find(tree, node => attr(node, "for") === attr(slider, "id"));
  assert.equal(label.childNodes[0].value, "Directorial Freedom");
  assert.equal(attr(slider, "value"), "1");
  assert.equal(attr(slider, "aria-valuetext"), "Balanced");
  assert.notEqual(attr(slider, "disabled"), undefined);
  const help = find(tree, node => attr(node, "aria-label") === "Directorial Freedom examples");
  const examples = find(tree, node => attr(node, "role") === "tooltip");
  assert.equal(attr(help, "disabled"), undefined);
  assert.equal(attr(help, "aria-describedby"), attr(examples, "id"));
  assert.notEqual(attr(examples, "hidden"), undefined);
});

test("each Approach explains the current level and compares all three directing choices", () => {
  for (const { value: skillApproach, label } of filmDirectorApproachOptions) {
    const summaries = new Set(), examples = new Set();
    for (const skillDirectorFreedom of directorFreedom) {
      const tree = render({ skillApproach, skillDirectorFreedom });
      const slider = find(tree, node => attr(node, "type") === "range");
      const summary = find(tree, node => attr(node, "id") === attr(slider, "aria-describedby"));
      summaries.add(summary.childNodes[0].value);
      const tip = find(tree, node => attr(node, "role") === "tooltip");
      assert.equal(find(tip, node => node.tagName === "strong").childNodes[0].value, label + " examples");
      const active = find(tip, node => hasClass(node, "current"));
      assert.equal(find(active, node => node.tagName === "dt").childNodes[0].value.toLowerCase(), skillDirectorFreedom);
      examples.add(find(active, node => node.tagName === "dd").childNodes[0].value);
    }
    assert.equal(summaries.size, 3);
    assert.equal(examples.size, 3);
  }
});

test("Director Draft is a compact header switch beside the lock, not a ninth grid field", () => {
  const tree = render(), actions = find(tree, node => hasClass(node, "skill-director-setup-actions"));
  const toggle = getSwitch(actions);
  assert.equal(toggle.tagName, "button");
  assert.equal(attr(toggle, "role"), "switch");
  assert.equal(attr(toggle, "aria-checked"), "false");
  assert.ok(hasClass(toggle, "node-toggle"));
  assert.ok(find(actions, node => attr(node, "aria-label") === "Lock scene setup"));
  const grid = find(tree, node => hasClass(node, "skill-director-grid"));
  assert.equal(grid.childNodes.filter(node => node.tagName === "label").length, 8);
  assert.equal(getSwitch(grid), undefined);
  assert.equal(find(tree, node => node.tagName === "input" && attr(node, "aria-label") === "Director Draft mode"), undefined);
});

test("Draft remains usable in locked/built scenes, preserves 1080p and displays 480p only while enabled", () => {
  for (const enabled of [false, true]) {
    const data = { skillSeedanceDraft: enabled, skillResolution: "1080p", skillDirectorLocks: { setup: true }, skillDirectorBuilt: true, resultText: "Saved plan" };
    const tree = render(data), toggle = getSwitch(tree);
    assert.equal(attr(toggle, "disabled"), undefined);
    assert.equal(attr(toggle, "aria-checked"), String(enabled));
    assert.equal(hasClass(toggle, "enabled"), enabled);
    const resolution = find(tree, node => node.tagName === "select" && node.childNodes.some(child => attr(child, "value") === "480p"));
    assert.equal(attr(find(resolution, node => node.tagName === "option" && attr(node, "selected") !== undefined), "value"), enabled ? "480p" : "1080p");
    assert.equal(data.skillResolution, "1080p");
    assert.equal(data.resultText, "Saved plan");
  }
});

test("Director Draft keeps provider, running-state and model guards with provider-specific hints", () => {
  for (const generationProvider of ["fal", "atlas", "krea", "unavailable"]) {
    for (const running of [false, true]) for (const enabled of [false, true]) {
      const toggle = getSwitch(render({ skillSeedanceDraft: enabled }, { generationProvider, running }));
      assert.equal(attr(toggle, "disabled") !== undefined, running || (!enabled && generationProvider === "unavailable"));
      assert.match(attr(toggle, "title"), generationProvider === "krea" ? /4K availability depends on Krea account access/ : /each stage is billed separately/);
      if (generationProvider !== "unavailable") assert.match(attr(toggle, "title"), generationProvider === "fal" ? /1080p or 4K within 14 days/ : /1080p or 4K within 7 days/);
    }
  }
  assert.ok(getSwitch(render({ skillVideoModel: "" })));
  assert.equal(getSwitch(render({ skillVideoModel: "Seedance 2.0", skillSeedanceDraft: true })), undefined);
});
