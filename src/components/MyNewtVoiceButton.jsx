import { useLayoutEffect, useRef } from "react";
import { ArrowUp, LoaderCircle, Mic, Square, X } from "lucide-react";

// Only the meter repaints as audio arrives. Keep levels out of project state.
function VoiceWaveform({ listener }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext("2d");
    const levels = [];
    listener.current = level => {
      const width = canvas.clientWidth;
      if (!width || !context) return;
      const scale = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(width * scale)) {
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(32 * scale);
      }
      levels.push(Math.min(1, Math.sqrt(level * 5)));
      if (levels.length > Math.ceil(width / 5)) levels.shift();
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, width, 32);
      context.strokeStyle = "#bbb";
      context.lineWidth = 2.5;
      context.lineCap = "round";
      context.beginPath();
      for (let i = 0, x = width - 3; x > 0; i++, x -= 5) {
        const h = 0.3 + (levels.at(-1 - i) || 0) * 14;
        context.moveTo(x, 16 - h);
        context.lineTo(x, 16 + h);
      }
      context.stroke();
    };
    listener.current(0);
    return () => { listener.current = null; };
  }, [listener]);
  return <canvas ref={ref} className="voice-waveform" aria-hidden="true" />;
}

export function MyNewtVoiceButton({ voice, disabled, chat = false, sendLabel }) {
  const title = "Record a voice message. Stop to review or use the arrow to send. Esc cancels. "
    + "Stops after 3 seconds of silence or 2 minutes. "
    + (chat ? "" : "For hands-free submission, end with Start task, Continue task or Send note and pause. Approvals stay manual. ")
    + "Uses your OpenAI key (estimated $0.0045/minute, separate from task budgets). Audio is sent to OpenAI and not saved in your project.";
  if (!voice.active) return <button type="button" className="voice-button my-newt-mic"
    aria-label={chat ? "Speak to Chat Model" : "Speak to Newt"} title={title} disabled={disabled}
    onPointerDown={event => event.stopPropagation()}
    onClick={event => { event.stopPropagation(); void voice.start(); }}>
    <Mic size={18} aria-hidden="true" />
  </button>;

  const recording = voice.phase === "recording";
  return <div className="voice-bar" role="group" aria-label="Voice recording"
    onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
    <button type="button" className="voice-button voice-cancel" aria-label="Cancel dictation" title="Cancel dictation" onClick={voice.cancel}>
      <X size={16} aria-hidden="true" />
    </button>
    {recording ? <>
      <VoiceWaveform listener={voice.levelListener} />
      <button type="button" className="voice-button voice-stop" title="Stop and review transcript" aria-label="Stop and review transcript"
        onClick={() => voice.release("draft")}><Square size={13} fill="currentColor" aria-hidden="true" /></button>
      <button type="button" className="voice-button voice-send" title={sendLabel} aria-label={sendLabel} disabled={disabled}
        onClick={() => voice.release("send")}><ArrowUp size={19} aria-hidden="true" /></button>
    </> : <span className="voice-progress" role="status">
      <LoaderCircle size={16} className="my-newt-mic-spinner" aria-hidden="true" />
      {voice.phase === "requesting" ? "Waiting for microphone..." : "Transcribing..."}
    </span>}
  </div>;
}
