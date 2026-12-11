export const speakerKey = name => String(name || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const voiceIdPattern = /^[a-zA-Z0-9_-]{1,128}$/;

export function connectedAudioSpeechInputs(items = [], readText) {
  return items.map(item => {
    const source = item.source;
    const title = String(source?.data?.title || "").trim();
    const namedText = ["plainText", "text"].includes(source?.type) && !/^(?:Text|Smart Text(?: Model)?|Text Model|Assistant|Chat Model)(?: \d+)?(?: Copy)*$/i.test(title);
    return { name: namedText ? title : "", text: String(readText([item]) || "") };
  });
}

export function normalizeSpeakerVoices(value) {
  return Object.fromEntries(Object.entries(value && typeof value === "object" && !Array.isArray(value) ? value : {})
    .filter(([name, id]) => name.length <= 200 && typeof id === "string" && voiceIdPattern.test(id))
    .slice(0, 100).map(([name, id]) => [speakerKey(name), id]));
}

export function validateSpeechInputs(inputs) {
  if (!Array.isArray(inputs) || inputs.length > 100 || inputs.some(input => !input || typeof input.name !== "string" || input.name.length > 200 || typeof input.text !== "string")) {
    throw new Error("Connect up to 100 valid Text nodes for speech.");
  }
  if (inputs.some(input => !input.text.trim())) throw new Error("A connected Text node is empty. Add its lines or disconnect it before running audio.");
  return inputs;
}

export function matchSpeakerVoice(name, voices) {
  const key = speakerKey(name);
  if (!key) return [];
  const exact = voices.filter(voice => speakerKey(voice.name) === key);
  if (exact.length) return exact;
  // Account voice names often append a description after a dash.
  return voices.filter(voice => speakerKey(voice.name.split(/\s+[-\u2013\u2014]\s+/u)[0]) === key);
}

export function resolveAudioSpeakers(data, voices) {
  if (!["tts", "dialogue"].includes(data.audioMode)) return { data, speakers: [] };
  const inputs = validateSpeechInputs(data.speechInputs || []);
  if (!inputs.length) {
    if (data.audioMode === "dialogue") throw new Error("Connect named Text nodes to build a conversation.");
    return { data, speakers: [] };
  }
  if (data.speakerVoices != null && (typeof data.speakerVoices !== "object" || Array.isArray(data.speakerVoices) || Object.keys(data.speakerVoices).length > 100 || Object.entries(data.speakerVoices).some(([name, id]) => name.length > 200 || typeof id !== "string" || !voiceIdPattern.test(id)))) {
    throw new Error("Choose a valid voice for each connected speaker before running audio.");
  }
  const assignments = normalizeSpeakerVoices(data.speakerVoices);
  const speakers = inputs.map((input, index) => {
    const key = speakerKey(input.name);
    const explicit = Object.hasOwn(assignments, key) ? assignments[key] : "";
    const matches = explicit ? [] : matchSpeakerVoice(input.name, voices);
    const label = input.name || `Text ${index + 1}`;
    if (!explicit && matches.length > 1) throw new Error(`More than one voice matches "${label}". Choose its voice before running audio.`);
    // Preserve the manually selected voice for existing TTS flows with unmatched node titles.
    const id = explicit || matches[0]?.id || (data.audioMode === "tts" || !key ? data.voiceId : "");
    const voice = voices.find(item => item.id === id);
    if (!voice) throw new Error(`Choose an available ElevenLabs voice for "${label}". No generation was submitted.`);
    return { ...input, voice, automatic: !explicit && matches.length === 1 };
  });
  const ids = new Set(speakers.map(speaker => speaker.voice.id));
  if (data.audioMode === "tts" && ids.size > 1) throw new Error("These Text nodes use different voices. Select Text to Dialogue mode to generate their conversation.");
  return { speakers, data: { ...data, prompt: inputs.map(input => input.text).join("\n"),
    ...(data.audioMode === "tts" ? { voiceId: speakers[0].voice.id, voiceName: speakers[0].voice.name } : {
      dialogueInputs: speakers.map(speaker => ({ text: speaker.text.trim(), voice_id: speaker.voice.id }))
    }) } };
}
