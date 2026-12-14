import { useLayoutEffect, useRef, useState } from "react";
import { myNewtApi } from "../api/newtApi.js";
import { createVoiceCapture } from "./voiceCapture.js";

export function useMyNewtVoice({ scope, context, onTranscript, disabled = false }) {
  const [state, setState] = useState({ phase: "idle", error: "" });
  const capture = useRef(null);
  const levelListener = useRef(null);
  const latest = useRef({ onTranscript, context });
  latest.current = { onTranscript, context };
  useLayoutEffect(() => {
    const recorder = createVoiceCapture({
      transcribe: (audio, signal) => myNewtApi.transcribe(audio, latest.current.context, signal),
      onTranscript: (text, intent) => latest.current.onTranscript(text, intent),
      onLevel: level => levelListener.current?.(level),
      onState: setState
    });
    capture.current = recorder;
    setState({ phase: "idle", error: "" });
    const cancel = () => recorder.cancel();
    const hidden = () => { if (document.hidden) cancel(); };
    const escape = (event) => {
      if (event.key !== "Escape" || !recorder.active) return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    window.addEventListener("blur", cancel);
    window.addEventListener("pagehide", cancel);
    window.addEventListener("keydown", escape, true);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      recorder.dispose();
      capture.current = null;
      window.removeEventListener("blur", cancel);
      window.removeEventListener("pagehide", cancel);
      window.removeEventListener("keydown", escape, true);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [scope]);
  useLayoutEffect(() => { if (disabled) capture.current?.cancel(); }, [disabled]);
  return { ...state, levelListener, active: state.phase !== "idle",
    start: () => { if (!disabled) return capture.current?.start(); },
    release: intent => capture.current?.release(intent), cancel: () => capture.current?.cancel() };
}
