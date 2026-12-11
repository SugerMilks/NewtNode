import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { connectedAudioSpeechInputs, matchSpeakerVoice, resolveAudioSpeakers } from "../src/audioSpeakers.js";
import { audioModelDefaults, normalizeAudioModelData, buildAudioRequest, estimateAudioCost } from "../src/audioModel.js";
import { audioModelApi } from "../src/api/newtApi.js";
import { runAudioModelGeneration } from "../src/nodeRunners/audioModels.js";
import { registerAudioModelRoutes } from "../server/routes/audioModel.js";
import { createElevenLabsClient } from "../server/elevenlabs.js";

const voices = [
  { id: "tray-id", name: "Tray", group: "Mine", fineTuning: {} },
  { id: "jane-id", name: "Jane - Warm and natural", group: "Default", fineTuning: {} },
  { id: "manual-id", name: "Narrator", group: "Default", fineTuning: {} }
];
const turns = [{ name: "Tray", text: "[whispering] Ready?" }, { name: "Jane", text: "Let's go." }, { name: "Tray", text: "After you." }];
const settings = patch => ({ ...audioModelDefaults, voiceId: "manual-id", prompt: "Old local text", ...patch });
const prepare = (patch, catalog = voices) => resolveAudioSpeakers(settings(patch), catalog).data;

test("named Text nodes keep connection order and get fresh titles/text without modifying source nodes", () => {
  const items = [
    { source: { id: "b", type: "plainText", data: { title: "Tray", text: "Hi" } } },
    { source: { id: "a", type: "text", data: { title: "Jane", text: "old", resultText: "Hello" } } },
    { source: { id: "c", type: "plainText", data: { title: "Text 3", text: "Narration" } } }
  ];
  const before = structuredClone(items);
  const read = rows => rows.map(({ source }) => source.data.resultText || source.data.text).join("\n");
  assert.deepEqual(connectedAudioSpeechInputs(items, read), [{ name: "Tray", text: "Hi" }, { name: "Jane", text: "Hello" }, { name: "", text: "Narration" }]);
  assert.deepEqual(items, before);
  items[0].source.data.title = "Jane";
  assert.equal(connectedAudioSpeechInputs(items, read)[0].name, "Jane");
});

test("plain Chat Model titles do not become character voice names", () => {
  for (const title of ["Chat Model", "Chat Model 2", "Chat Model Copy", "Text"]) {
    assert.deepEqual(connectedAudioSpeechInputs([{ source: { type: "text", data: { title } } }], () => "Hello"), [{ name: "", text: "Hello" }]);
  }
});

test("matching prefers exact names, tolerates case/spacing, and never guesses between duplicate voices", () => {
  assert.equal(matchSpeakerVoice("  tRaY ", voices)[0].id, "tray-id");
  assert.equal(matchSpeakerVoice("Jane", voices)[0].id, "jane-id");
  assert.equal(matchSpeakerVoice("Tra", voices).length, 0);
  const duplicate = [...voices, { id: "other", name: "Tray" }];
  assert.throws(() => prepare({ speechInputs: [turns[0]] }, duplicate), /More than one/);
  assert.equal(prepare({ speechInputs: [turns[0]], speakerVoices: { tray: "tray-id" } }, duplicate).voiceId, "tray-id");
});

test("one named TTS speaker changes only the voice, while existing manual flows and inactive modes stay intact", () => {
  const data = prepare({ speechInputs: [turns[0]] });
  const spec = buildAudioRequest(data);
  assert.equal(spec.modelId, "eleven_multilingual_v2");
  assert.equal(spec.endpoint, "/v1/text-to-speech/tray-id");
  assert.equal(spec.body.text, turns[0].text);
  assert.equal(prepare({ speechInputs: [{ name: "Narration notes", text: "Read me" }] }).voiceId, "manual-id");
  assert.equal(prepare({ speechInputs: [{ name: "", text: "Read me" }] }).voiceId, "manual-id");
  for (const audioMode of ["sts", "sfx", "music"]) assert.equal(prepare({ audioMode, speechInputs: turns }).prompt, "Old local text");
  assert.throws(() => prepare({ speechInputs: turns }), /Select Text to Dialogue/);
  assert.throws(() => prepare({ speechInputs: [{ name: "Tray", text: " " }] }), /empty/);
});

test("dialogue binds repeated speakers without speaking labels, uses only documented fields, and preserves literal tags", () => {
  const data = prepare({ audioMode: "dialogue", speechInputs: turns, seed: 0 });
  const spec = buildAudioRequest(data);
  assert.equal(spec.endpoint, "/v1/text-to-dialogue");
  assert.deepEqual(spec.body, { inputs: turns.map((turn, index) => ({ text: turn.text, voice_id: index === 1 ? "jane-id" : "tray-id" })), model_id: "eleven_v4", seed: 0 });
  assert.equal(buildAudioRequest({ ...data, dialogueModel: "eleven_v3" }).modelId, "eleven_v3");
  assert.equal(data.prompt, turns.map(turn => turn.text).join("\n"));
  assert.equal(spec.body.voice_settings, undefined);
  assert.equal(spec.body.text, undefined);
});

test("unresolved, removed and unready voices, excessive conversation lengths, and invalid models cannot submit", () => {
  assert.throws(() => prepare({ audioMode: "dialogue", speechInputs: [{ name: "Missing", text: "Hi" }] }), /Choose an available/);
  assert.throws(() => prepare({ audioMode: "dialogue", speechInputs: turns, speakerVoices: { tray: "removed-id" } }), /Choose an available/);
  assert.throws(() => prepare({ audioMode: "dialogue", speechInputs: turns, speakerVoices: { tray: "../invalid" } }), /valid voice/);
  assert.throws(() => prepare({ audioMode: "dialogue" }), /Connect named Text/);
  assert.throws(() => prepare({ speechInputs: Array(101).fill(turns[0]) }), /100/);
  assert.throws(() => prepare({ speechInputs: [{ name: "Tray", text: {} }] }), /valid Text/);
  const data = prepare({ audioMode: "dialogue", speechInputs: turns });
  assert.throws(() => buildAudioRequest({ ...data, dialogueModel: "eleven_multilingual_v2" }), /not supported/);
  assert.throws(() => buildAudioRequest({ ...data, seed: -1 }), /Seed/);
  assert.throws(() => buildAudioRequest({ ...data, dialogueInputs: [{ text: "x".repeat(2001), voice_id: "tray-id" }] }), /2,000/);
  assert.throws(() => buildAudioRequest({ ...data, dialogueInputs: Array.from({ length: 11 }, (_, index) => ({ text: "Hi", voice_id: `voice-${index}` })) }), /10 different/);
});

test("speaker overrides survive save/reload and price counts only speech, not names or separators", () => {
  const saved = normalizeAudioModelData(settings({ audioMode: "dialogue", speakerVoices: { " TrAY ": "jane-id" }, resultUrl: "/outputs/kept.mp3" }));
  const loaded = normalizeAudioModelData(JSON.parse(JSON.stringify(saved)));
  assert.equal(loaded.speakerVoices.tray, "jane-id");
  assert.equal(loaded.resultUrl, "/outputs/kept.mp3");
  const data = resolveAudioSpeakers({ ...loaded, speechInputs: turns }, voices).data;
  assert(data.dialogueInputs.every(turn => turn.voice_id === "jane-id"));
  const characters = turns.reduce((sum, turn) => sum + [...turn.text].length, 0);
  assert.equal(estimateAudioCost(data).amountUsd, Number((characters * 0.08 / 1000).toFixed(6)));
  assert.equal(estimateAudioCost(data, { customVoiceRate: true }).amountUsd, null);
  assert.equal(estimateAudioCost(data, { rates: {} }).amountUsd, null);
});

test("runner sends current named inputs, checks backend capability and never retries a paid POST", async t => {
  const posts = [];
  let supported = false, interrupt = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).includes("/voices")) return Response.json({ voices });
    if (String(url).endsWith("/api/health")) return Response.json({ routes: { elevenLabsV4: true, elevenLabsDialogue: supported } });
    posts.push(JSON.parse(options.body));
    if (interrupt) throw new TypeError("Disconnected");
    return Response.json({ audio: "/outputs/dialogue.mp3", durationSeconds: 3 });
  });
  const node = { id: "audio", data: settings({ audioMode: "dialogue", title: "Conversation", resultUrl: "/outputs/kept.mp3" }) };
  const run = () => runAudioModelGeneration({ node, prompt: "Ignored stale text", speechInputs: turns, workflowContext: { projectId: "test" }, index: 0 });
  await assert.rejects(run(), /Restart.*No generation/);
  assert.equal(posts.length, 0);
  supported = true;
  const result = await run();
  assert.equal(result.type, "audio"); assert.equal(result.url, "/outputs/dialogue.mp3");
  assert.deepEqual(posts[0].speechInputs, turns);
  assert.equal(posts[0].projectId, "test"); assert.equal(posts[0].resultUrl, undefined);
  interrupt = true;
  await assert.rejects(run(), /not retried/);
  assert.equal(posts.length, 2);
  assert.equal(node.data.resultUrl, "/outputs/kept.mp3");
});

test("real audio route resolves account voices, sends one dialogue POST and records the exact cast and usage", async () => {
  let available = voices, customRate = false;
  const paid = [], histories = [];
  const client = createElevenLabsClient({ fetchImpl: async (url, options) => {
    if (options.method !== "POST") return Response.json({ voices: available.map(voice => ({ voice_id: voice.id, name: voice.name, fine_tuning: { state: voice.fineTuning }, sharing: { rate: customRate ? 1 : 0 } })), has_more: false });
    paid.push({ url, body: JSON.parse(options.body) });
    return new Response(Buffer.from("audio"), { headers: { "content-type": "audio/mpeg", "request-id": "dialogue-test", "character-cost": "35" } });
  } });
  const app = express(); app.use(express.json());
  registerAudioModelRoutes(app, { getKey: () => "test-key", client, readAudio: () => assert.fail("Dialogue cannot read a recording"),
    saveAudio: async () => ({ url: "/outputs/conversation.mp3", fileName: "conversation.mp3", durationSeconds: 4 }), recordHistory: async entry => histories.push(entry) });
  const server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = body => fetch(`${base}/api/node/generate-audio`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings(body)) });
  try {
    const result = await post({ audioMode: "dialogue", speechInputs: turns });
    assert.equal(result.status, 200);
    assert.equal((await result.json()).audio, "/outputs/conversation.mp3");
    assert.equal(paid.length, 1);
    assert.match(paid[0].url, /\/v1\/text-to-dialogue\?output_format=mp3_44100_128$/);
    assert.equal(histories[0].modelName, "eleven_v4");
    assert.deepEqual(histories[0].settings.speakers.map(speaker => speaker.voiceName), ["Tray", "Jane - Warm and natural", "Tray"]);
    assert.equal(histories[0].prompt, turns.map(turn => turn.text).join("\n"));
    assert.equal(histories[0].settings.billedCharacters, 35);
    assert.equal((await post({ audioMode: "dialogue", speechInputs: [{ name: "Unknown", text: "Hello" }] })).status, 400);
    available = voices.map(voice => ({ ...voice, fineTuning: { eleven_v4: "not_ready" } }));
    await fetch(`${base}/api/elevenlabs/voices?refresh=1`);
    assert.equal((await post({ audioMode: "dialogue", speechInputs: turns })).status, 400);
    assert.equal(paid.length, 1);
    available = voices; customRate = true;
    await fetch(`${base}/api/elevenlabs/voices?refresh=1`);
    assert.equal((await post({ audioMode: "dialogue", speechInputs: turns })).status, 200);
    assert.equal(histories.at(-1).cost.amountUsd, null);
    assert.equal((await post({ speechInputs: [turns[0]] })).status, 200);
    assert.match(paid.at(-1).url, /\/text-to-speech\/tray-id\?/);
    assert.equal(paid.at(-1).body.text, turns[0].text);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
