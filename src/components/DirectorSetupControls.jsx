import { useEffect, useId, useState } from "react";
import { Info } from "lucide-react";
import { filmDirectorApproachOptions } from "../filmDirectorApproaches.js";
import { directorFreedom } from "../filmDirectorDirection.js";
import { filmDirectorReferenceVideoModes } from "../filmDirectorScenes.js";

const visualStyle = {
  cinematic: "An illustrated board turns a photographed actor into an illustration while keeping cinematic framing and performance.",
  vintage: "The scene keeps its vintage camera movement and rhythm. Grain is used only when it fits the board.",
  animation: "With a flat 2D board, even a photographed character is redrawn with the same shapes and shading as the background.",
  "stop-motion": "Figures and sets take on the board's look while keeping stepped, frame-by-frame movement.",
  commercial: "The product takes on the board's look while keeping its shape, brand colors and logo.",
  "music-video": "Performers and cutaways share the same look. The track still sets timing and lip sync.",
  montage: "Each vignette keeps the same rendering style, even when the cast or location changes."
};

const continuityExamples = {
  cinematic: "A new camera angle can keep the actor on the same side of the table.",
  vintage: "Keep her walking in the same direction across an 8mm cut.",
  animation: "Start a new shot with the character still holding the cup in the same hand.",
  "stop-motion": "Use the last puppet pose and prop positions to stage the next shot.",
  commercial: "Keep the label facing the same way when cutting to a product close-up.",
  "music-video": "Keep the singer on the same side of the stage as the camera angle changes.",
  montage: "Match a gesture across a cut, even if the next shot changes location."
};

// Keep the action identical so differences in direction are easy to compare.
const guidance = {
  cinematic: {
    literal: { summary: "Use simple coverage of the action as written.", example: "A wide shot holds as she walks in and sits down." },
    balanced: { summary: "Follow the action with natural camera moves and reaction shots.", example: "Track beside her, then cut closer as she settles into the chair." },
    expressive: { summary: "Find unexpected angles, silhouettes and reveals.", example: "Catch her reflection in the door, then sweep past a booth to reveal her seated." }
  },
  vintage: {
    literal: { summary: "Keep the camera steady and let the action play out.", example: "A single soft 8mm wide shot covers her entrance and seat." },
    balanced: { summary: "Follow the action with gentle handheld movement and reframing.", example: "A handheld pan follows her inside and settles as she sits." },
    expressive: { summary: "Use light leaks, shifts in focus and bolder handheld framing.", example: "Doorway flare washes over the lens. Focus returns as she takes her seat." }
  },
  animation: {
    literal: { summary: "Keep poses clear and movement close to the script.", example: "In profile, she walks in and sits in one clear, continuous movement." },
    balanced: { summary: "Shape the performance with key poses and expressive timing.", example: "Her weight shifts before she sits. Her shoulders settle a beat later." },
    expressive: { summary: "Push silhouettes, pose changes and virtual camera moves.", example: "Her silhouette fills the doorway. The camera arcs low as she drops into the chair." }
  },
  "stop-motion": {
    literal: { summary: "Show each action in simple, readable poses.", example: "A fixed wide shot shows each step from the door to the chair." },
    balanced: { summary: "Use small camera shifts and pauses to give gestures weight.", example: "The camera inches closer as she bends her knees, pauses and sits." },
    expressive: { summary: "Play with miniature scale, bold poses and stepped timing.", example: "From chair height, her footsteps loom large. Cut wide on the final seated pose." }
  },
  commercial: {
    literal: { summary: "Keep the subject clearly framed with minimal cuts.", example: "A clean wide shot keeps her in view from the door to the table." },
    balanced: { summary: "Pair polished camera moves with carefully chosen details.", example: "A smooth tracking shot leads to a close-up as she sits in the window light." },
    expressive: { summary: "Use reflections, precise reveals and bold changes of scale.", example: "Her reflection glides across the tabletop. The camera rises into a framed portrait as she sits." }
  },
  "music-video": {
    literal: { summary: "Follow the track and keep the scripted performance in view.", example: "Hold one shot as she walks in and sits in time with the track." },
    balanced: { summary: "Time camera moves and cuts to musical phrases.", example: "Track her steps through the phrase and cut closer on the beat as she sits." },
    expressive: { summary: "Use rhythmic reveals and bold angles on musical accents.", example: "Cut between her feet and doorway silhouette, then swing overhead as she sits on the downbeat." }
  },
  montage: {
    literal: { summary: "Show the scripted beats in order with simple cuts.", example: "Cut from her entrance to her walk across the cafe, then to her sitting down." },
    balanced: { summary: "Vary shot sizes and match movement between cuts.", example: "Cut from a wide entrance to a close shot of her stride, matching her motion into the chair." },
    expressive: { summary: "Compress time with graphic matches and rhythmic cuts.", example: "Match the circle of the door handle to the round tabletop, then cut overhead as she sits." }
  }
};

const labels = { literal: "Literal", balanced: "Balanced", expressive: "Expressive" };

function useDirectorHelp(approach, enabled = true) {
  const id = useId();
  const [placement, setPlacement] = useState(null);
  const approachLabel = filmDirectorApproachOptions.find(option => option.value === approach).label;
  const show = event => {
    if (!enabled) return;
    const { top, bottom } = event.currentTarget.getBoundingClientRect();
    setPlacement(top > window.innerHeight - bottom ? "above" : "below");
  };
  useEffect(() => {
    if (!placement) return;
    if (!enabled) {
      setPlacement(null);
      return;
    }
    const dismiss = event => { if (event.key === "Escape") setPlacement(null); };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [placement, enabled]);
  return { id, approachLabel, placement, show, hide: () => setPlacement(null) };
}

function DirectorSetupToggle({ approach, label, enabled, disabled, onChange, summary, off, on, children }) {
  const { id, approachLabel, placement, show, hide } = useDirectorHelp(approach);
  return (
    <div className="skill-director-draft-control director-toggle-help"
      onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      <span>{label}</span>
      <button type="button" role="switch" aria-label={label} aria-checked={enabled} aria-describedby={id}
        className={`node-toggle ${enabled ? "enabled" : ""}`} disabled={disabled}
        onClick={() => onChange(!enabled)}><span aria-hidden="true" /></button>
      <div role="tooltip" id={id} hidden={!placement} className="director-setup-tooltip" data-placement={placement}>
        <strong>{label}: {approachLabel}</strong>
        <p>{summary}</p>
        <dl>
          <div className={!enabled ? "current" : ""}><dt>Off</dt><dd>{off}</dd></div>
          <div className={enabled ? "current" : ""}><dt>On</dt><dd>{on}</dd></div>
          {children}
        </dl>
      </div>
    </div>
  );
}

export function DirectorVisualStyle(props) {
  return (
    <DirectorSetupToggle {...props} label="Visual Style"
      summary="Your assets define who and what appears. The Mood Board guides how it looks."
      off="Director describes the board in words. The video model gets the description without the board image."
      on={`The video model uses the board image to restyle every character, prop and location. ${visualStyle[props.approach]}`} />
  );
}

export function DirectorContinueScene({ hasEnding, ...props }) {
  return (
    <DirectorSetupToggle {...props} label="Continue Previous Scene"
      summary={hasEnding ? "Continue from the previous scene's written plan. No video needed." : "Build the previous scene's Final Prompt first. No video needed."}
      off="Plan this scene independently."
      on={`Use the last planned shot and continuity notes. ${continuityExamples[props.approach]}`}>
      <div>
        <dt>Extend</dt>
        <dd>Pick up from the attached video's final action, framing and camera movement instead. Extend takes priority over the written plan.</dd>
      </div>
    </DirectorSetupToggle>
  );
}

const videoModes = {
  extend: {
    label: "Extend",
    caption: "Continue from the last frame",
    detail: "Show what happens next. Start from the clip's final action, framing and motion instead of the previous written plan."
  },
  camera: {
    label: "Camera",
    caption: "Match camera moves and cuts",
    detail: "Match framing, camera moves and cut timing. Your brief supplies the action, cast, setting and look."
  },
  reference: {
    label: "Reference",
    caption: "Match camera and performance",
    detail: "Match the camera and cuts plus positions, gestures, expressions and dialogue timing. Use your own cast, setting and look."
  }
};

const videoExamples = {
  cinematic: {
    extend: "Follow the actor through the doorway as the final tracking shot continues.",
    camera: "Repeat the tracking shot through the doorway with a different action.",
    reference: "Your actor crosses the doorway and glances back at the same moment."
  },
  vintage: {
    extend: "Carry the final pan down the street into the next moment in 8mm.",
    camera: "Borrow the street pan and cut points for a new scene with an 8mm look.",
    reference: "Restage the walk and wave with your cast, keeping the timing in an 8mm look."
  },
  animation: {
    extend: "Animate what happens after the character's last pose.",
    camera: "Use the same slow push-in while your animated character does something new.",
    reference: "Animate your character with the same head turn, pause and smile during the push-in."
  },
  "stop-motion": {
    extend: "Continue the unfinished reach from its last pose, one frame at a time.",
    camera: "Repeat the overhead move on your miniature set with a new puppet action.",
    reference: "Stage the same reach and hesitation with your puppet under the overhead camera."
  },
  commercial: {
    extend: "Keep the product turning from its final angle into the next reveal.",
    camera: "Reuse the orbit and detail cuts around your own product, without the hand demonstration.",
    reference: "Recreate the same hand demonstration and camera moves with your product."
  },
  "music-video": {
    extend: "Carry the performer's last step into the next beat.",
    camera: "Borrow the sweeping stage shots and cuts for new choreography.",
    reference: "Restage the performer's steps and gestures with your artist. Your track sets vocal timing."
  },
  montage: {
    extend: "Continue the action in the last vignette before cutting to the next one.",
    camera: "Reuse the shot sizes and quick cuts for a different series of actions.",
    reference: "Restage the same sequence of gestures and cuts across your own locations."
  }
};

export function DirectorVideoOptions({ approach, mode, connected, hasClip, disabled, onChange }) {
  const { id, approachLabel, placement, show, hide } = useDirectorHelp(approach, hasClip);
  const [preview, setPreview] = useState("");
  const current = preview || mode || "extend";
  const explain = (event, key) => {
    if (!hasClip) return;
    setPreview(key);
    show(event);
  };
  return (
    <div className={`skill-director-video-options ${connected ? "active" : "disabled"}`}
      role="group" aria-label="Reference video options" onMouseLeave={hide} onBlur={hide}>
      {filmDirectorReferenceVideoModes.map(key => (
        <label key={key} className="skill-director-video-option" onMouseEnter={event => explain(event, key)}>
          <input type="checkbox" checked={mode === key} disabled={disabled || !connected}
            aria-describedby={hasClip ? (placement && current === key ? id : id + "-" + key) : undefined}
            onFocus={event => explain(event, key)} onChange={event => onChange(key, event.target.checked)} />
          <span>
            <strong>{videoModes[key].label}</strong>
            <small>{videoModes[key].caption}</small>
          </span>
        </label>
      ))}
      {hasClip && <div role="tooltip" id={id} hidden={!placement} className="director-setup-tooltip" data-placement={placement} data-mode={current}>
        <strong>{videoModes[current].label}: {approachLabel}</strong>
        <p>Example: {videoExamples[approach][current]}</p>
        <dl>
          {filmDirectorReferenceVideoModes.map(key => (
            <div key={key} className={key === current ? "current" : ""}>
              <dt>{videoModes[key].label}</dt>
              <dd id={id + "-" + key}>{videoModes[key].detail}</dd>
            </div>
          ))}
        </dl>
      </div>}
    </div>
  );
}

export function DirectorFreedom({ approach, value, disabled, onChange }) {
  const { id, approachLabel, placement, show, hide } = useDirectorHelp(approach);
  const level = directorFreedom.includes(value) ? value : "balanced";
  const guide = guidance[approach];

  return (
    <div className="skill-director-freedom" onMouseLeave={hide}>
      <div className="director-freedom-help" onMouseEnter={show}>
        <label htmlFor={id}>Directorial Freedom</label>
        <button type="button" aria-label="Directorial Freedom examples" aria-describedby={id + "-examples"}
          onFocus={show} onBlur={hide} onClick={show}>
          <Info size={14} aria-hidden="true" />
        </button>
        <div role="tooltip" id={id + "-examples"} hidden={!placement} className="director-setup-tooltip" data-placement={placement}>
          <strong>{approachLabel} examples</strong>
          <p>A woman enters a cafe and sits down.</p>
          <dl>
            {directorFreedom.map(key => (
              <div key={key} className={key === level ? "current" : ""}>
                <dt>{labels[key]}{key === "balanced" && <small>Default</small>}</dt>
                <dd>{guide[key].example}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <input id={id} type="range" min="0" max={directorFreedom.length - 1} step="1" disabled={disabled}
        value={directorFreedom.indexOf(level)} aria-valuetext={labels[level]} aria-describedby={id + "-summary"}
        onChange={event => onChange(directorFreedom[Number(event.target.value)])} />
      <span>{labels[level]}</span>
      <small id={id + "-summary"}>{guide[level].summary}</small>
    </div>
  );
}
