import test from "node:test";
import assert from "node:assert/strict";
import { createLocalFontCatalog } from "../server/local-fonts.js";
import { registerLocalFontRoutes } from "../server/routes/localFonts.js";
import { loadRasterFontFace } from "../src/rasterTextCanvas.js";
import { rasterTextDefaults, validateRasterText } from "../src/rasterText.js";
import { fetchJsonApi, systemApi } from "../src/api/newtApi.js";

test("installed font discovery is bounded, cached, deduplicated and returns names only", async () => {
  let calls = 0, time = 0;
  const list = createLocalFontCatalog({ platform: "darwin", now: () => time, run: async (binary, args, options) => {
    calls++; assert.equal(binary, "/usr/bin/osascript"); assert.deepEqual(args.slice(0, 3), ["-l", "JavaScript", "-e"]);
    assert.ok(options.timeout <= 15000 && options.maxBuffer <= 8 * 1024 * 1024);
    return { stdout: JSON.stringify([{ name: "Custom-Bold", label: "Custom Bold", family: "Custom", path: "/private/font.otf", bytes: "never return" },
      { name: "Custom-Bold", label: "Custom Bold", family: "Custom" }, { name: "AFont", label: "A Font", family: "A" }, { name: "bad\nfont" }]) };
  } });
  const [a, b] = await Promise.all([list(), list()]); assert.equal(calls, 1); assert.deepEqual(a, b);
  assert.deepEqual(a, { supported: true, fonts: [{ name: "AFont", label: "A Font", family: "A" }, { name: "Custom-Bold", label: "Custom Bold", family: "Custom" }] });
  await list(); assert.equal(calls, 1); await list({ refresh: true }); assert.equal(calls, 2);
  time = 300001; await list(); assert.equal(calls, 3);
});

test("failed discovery is retryable and unsupported platforms retain their fallback", async () => {
  let calls = 0;
  const list = createLocalFontCatalog({ platform: "darwin", run: async () => {
    calls++; if (calls === 1) throw new Error("native failure");
    return { stdout: JSON.stringify([{ name: "Custom", label: "Custom", family: "Custom" }]) };
  } });
  await assert.rejects(list(), /native failure/); assert.equal((await list()).fonts.length, 1);
  const unsupported = createLocalFontCatalog({ platform: "linux", run: () => { throw Error("must not launch Mac command"); } });
  assert.deepEqual(await unsupported(), { supported: false, fonts: [] });
  for (const stdout of ["not json", "{}", "[]", JSON.stringify(Array(20001).fill({ name: "Font" }))]) {
    await assert.rejects(createLocalFontCatalog({ platform: "darwin", run: async () => ({ stdout }) })());
  }
});

test("font route rejects remote/origin requests and hides native errors", async () => {
  let handler, calls = 0;
  registerLocalFontRoutes({ get: (route, callback) => { assert.equal(route, "/api/system/fonts"); handler = callback; } }, { list: async options => { calls++; return { fonts: [], refresh: options.refresh }; } });
  const request = async ({ address = "127.0.0.1", origin = "http://127.0.0.1:5176", host = "127.0.0.1:3336", refresh } = {}) => {
    const response = { code: 200, headers: {}, setHeader(key, value) { this.headers[key] = value; }, status(code) { this.code = code; return this; }, json(data) { this.data = data; return this; } };
    await handler({ socket: { remoteAddress: address }, get: key => ({ origin, host })[key], query: { refresh } }, response);
    return response;
  };
  for (const input of [{ address: "192.168.1.2" }, { origin: "https://example.com" }, { origin: "null" }, { origin: undefined, host: "evil.example" }]) assert.equal((await request(input)).code, 403);
  assert.equal(calls, 0); const ok = await request({ refresh: "true" }); assert.equal(ok.code, 200); assert.equal(ok.data.refresh, true); assert.equal(ok.headers["Cache-Control"], "no-store");
  registerLocalFontRoutes({ get: (_route, callback) => { handler = callback; } }, { list: async () => { throw new Error("secret local path"); } });
  const failure = await request(); assert.equal(failure.code, 503); assert.doesNotMatch(failure.data.error, /secret/);
});

test("selected local fonts load on demand, safely quoted, with no silent fallback or permanent failed cache", async t => {
  const sources = []; let available = false;
  const original = globalThis.FontFace;
  t.after(() => { if (original === undefined) delete globalThis.FontFace; else globalThis.FontFace = original; });
  globalThis.FontFace = function(name, source) {
    sources.push(source);
    return { family: name, load: async () => { if (!available) throw Error("missing"); return { family: name }; } };
  };
  const name = 'Custom "Quoted" Font';
  await assert.rejects(loadRasterFontFace(name), /not available/);
  available = true; const face = await loadRasterFontFace(name); assert.ok(face.family.startsWith("NewtRasterFont"));
  await loadRasterFontFace(name); assert.equal(sources.length, 2); assert.ok(sources[0].includes(`local(${JSON.stringify(name)})`)); assert.doesNotMatch(sources[0], /url\(/);
  await assert.rejects(loadRasterFontFace("bad\nfont"), /valid font/);
  const text = { ...rasterTextDefaults, font: name, content: "Hello", width: 10, height: 10 };
  assert.deepEqual(validateRasterText(JSON.parse(JSON.stringify(text))), text);
});

test("non-legacy fonts require the new backend before writes, while old fonts remain compatible", async t => {
  let enabled = false, writes = 0, lists = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).endsWith("/api/health")) return Response.json({ routes: { imageLayers: true, imageLayersPsd: true, imageLayerText: true, imageLayerLocalFonts: enabled } });
    if (String(url).includes("/api/system/fonts")) { lists++; return Response.json({ supported: true, fonts: [] }); }
    if (options?.method === "POST") writes++;
    return Response.json({ ok: true });
  });
  const options = font => ({ method: "POST", body: JSON.stringify({ document: { layers: [{ text: { ...rasterTextDefaults, font, content: "Hello", width: 1, height: 1 } }] } }) });
  for (const route of ["image-layers-save", "image-layers-psd"]) await assert.rejects(fetchJsonApi(`/api/node/${route}`, options("Custom Font")), error => error.noSubmission && /installed fonts/.test(error.message));
  await assert.rejects(systemApi.fonts(), /Restart/); assert.equal(writes, 0); assert.equal(lists, 0);
  await fetchJsonApi("/api/node/image-layers-save", options("Helvetica Neue")); assert.equal(writes, 1);
  enabled = true; await fetchJsonApi("/api/node/image-layers-save", options("Custom Font")); await systemApi.fonts({ refresh: true });
  assert.equal(writes, 2); assert.equal(lists, 1);
});
