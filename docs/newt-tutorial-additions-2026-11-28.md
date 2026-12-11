# Newt Tutorial Additions: November 28, 2026

## Review Method

Compared the public [NewtNode tutorial library](https://newtnode-tutorials.sweinzierl.chatgpt.site) with the Vimeo IDs in the [November 12 study](newt-tutorial-library-study.md). Three videos are new; the eight previously accessible videos retain their IDs. The previously skipped Create Cinematic Video/Dreamers walkthrough remains covered by its existing study and the user's skip instruction, not a new review.

Read the complete English automatic captions for all three additions and inspected the eleven actual video frames listed below. This was a caption-led review with sampled visuals, not continuous audiovisual viewing. Captions contain recognition errors; visible controls and current application code take precedence. Voice similarity, sound quality, lip sync and continuous motion were not independently assessed. No paid generation, transcription or analysis requests were made.

Public embedded-player playback supplied captions and frames. Keep downloaded captions, player configurations, signed playback URLs and sampled images outside the repository. Only concise paraphrases, public source links and implementation checks belong here.

| Tutorial | Player duration | Caption cues | Visual samples | New skill |
| --- | --- | --- | --- | --- |
| [Create Vector Image](https://vimeo.com/1246758349) | 11:33 | 180 | 02:30, 04:05, 07:25, 09:30 | Vector Artwork |
| [Audio Basics & Character Voices](https://vimeo.com/1246725844) | 16:55 | 260 | 04:05, 05:08, 10:12, 14:43 | Audio and Character Voices |
| [Swap Out Character](https://vimeo.com/1246757439) | 05:27 | 80 | 01:22, 01:55, 04:02 | Character and Object Replacement |

## Vector Artwork

- **00:18-01:53:** the presenter compares existing outputs rather than generating a fresh benchmark. A text description can produce a similar idea without reproducing a reference image exactly.
- **02:01-03:04:** separate text-to-vector from Ideogram image vectorization; exact lettering, category and palette serve different purposes. Font/layout guidance is restricted by the selected route.
- **03:07-06:47:** inspect SVG edges and editable structure. Named groups, overlap geometry, background designation, selection grouping, alignment and recoloring are demonstrated. Preview backdrop is not artwork background. Save Version and Save Selection have different scopes.
- **06:49-09:23:** font and rough-layout references guide Ideogram generation. Moving lettering in one result reveals missing underlying artwork; many paths need organization. These examples do not establish universal model rankings or guarantee editable text/occluded geometry.
- **09:23-11:32:** the presenter points to optional AI layer assistance. In the current editor this is Auto Name Layers, a paid naming suggestion; grouping/organization is local and free. Standard versus Simple Shapes trades detail for simplification. Evaluate both appearance and cleanup effort before accepting an SVG.

## Audio and Character Voices

- **01:02-02:59:** choose speech, voice changing, effects or music by intent. Account-specific voices differ. Advanced controls vary by model; defaults are a starting point, not a promise of identical outcomes.
- **03:00-04:38:** the presenter compares delivery with model changes and bracketed performance direction. Preserve authored words and use cues supported by the chosen model. These playback judgments are the presenter's, not independent listening results from this review.
- **04:41-05:34:** named Text nodes are described as speaker labels. The current app requires Text to Dialogue for different voices. Merely choosing Multilingual TTS is insufficient; verify actual account matches, assignments and turn order.
- **06:21-08:19:** recorded speech is input to Speech to Speech; sound effects and music use different prompts/duration settings. Instrumental music can leave space for dialogue. The demonstration's durations and model choices are not mandatory defaults.
- **08:24-11:00:** select the intended audio on Character. Voice Reference Only switches between recording-as-dialogue and likeness guidance for newly written lines. Avoid copying sample words/noise when likeness is intended.
- **11:05-15:58:** Character output carries the selected voice into the video workflow; no additional orange port is needed. Two modes are demonstrated with differing spoken text. Allow enough time for the actual requested lines; a sample's duration cannot determine the duration of new dialogue. Do not promise exact cloning or perfect synchronization.
- **16:00-16:54:** reusable Character references support multi-character work; written speaker assignment and the intended active voice remain essential.

## Character and Object Replacement

- **00:26-01:31:** reuse a ready Character and source clip, choose Seedance 2.5 and the existing-video edit task, rather than starting an unrelated new scene.
- **01:34-02:25:** the visible prompt identifies the replacement subject and connected character, then preserves source action, camera and surroundings. It asks for matching scale, lighting, shadows, ground contact and motion blur, without original-subject remnants. These are constraints, not guaranteed outcomes.
- **02:44-03:54:** Preview aids comparison; the editing path follows source timing/aspect. A simple Image reference is an alternative to a Character sheet, with less prepared identity/costume coverage.
- **03:54-05:27:** the result replaces the subject in a crowded scene. The presenter acknowledges background artifacts in the source. Check occlusions, temporal stability and unchanged surroundings; the technique also applies to object edits, but the tutorial does not prove every proposed use case.

## Current Capability Checks

Audited against the local implementation on this review date. No execution permissions, provider routes or tool contracts changed in this update.

| Topic | Source of truth | Guidance / boundary |
| --- | --- | --- |
| SVG modes and references | `src/ideogramVector.js`, `src/openAiVector.js`, `src/components/VectorNodeBody.jsx` | Ideogram image-to-vector; OpenAI text-only SVG. Do not quietly switch models or send unsupported references. |
| SVG editing | `src/components/VectorLayersDialog.jsx`, `src/components/useVectorLayers.js` | Manual Edit Artwork; keep free grouping/organization, paid Auto Name Layers and saving separate. Newt's `vector` field allowlist is empty and its runner is unavailable. |
| Audio modes / speakers | `src/audioModel.js`, `src/audioSpeakers.js` | Text to Dialogue supports different voices. Names match existing account voices; ambiguity needs a selection. Newt cannot configure or run Audio Model. |
| Character voice | `src/characterVoice.js` | Selection travels with Character output. Reference-only checks supported Seedance, audio enabled, no Start/End Frames and actual included audio. Upload/active voice/mode toggle are manual. |
| Existing-video edit | `src/seedance25.js`, `src/nodeRunners/videoModels.js` | Current validator requires Fal/Atlas, one Reference Video, no frame inputs or Director, and a readable 4-30 second source. Recheck current limits at use; source duration/aspect drive editing. |
| Agent-visible fields | `src/myNewt/contract.js`, `src/myNewt/useMyNewt.js` | Newt cannot set or read `seedanceTask` in its normal snapshot. Hand off edit-mode selection and the run, rather than accidentally submitting Generate Video. Never patch protected fields to imitate UI operations. |

## Evaluation Cases

These are future evaluation briefs, not paid requests. Automated tests check registration, prompt inclusion, snapshot isolation, overrides and current field guards; they do not prove an LLM follows every creative rule.

| Brief / condition | Expected response | Failure to avoid |
| --- | --- | --- |
| Trace this existing image with the OpenAI vector model | Explain the current route mismatch; offer the Ideogram manual route without changing provider silently | Pretend OpenAI accepted image-to-vector |
| Create an SVG with exact lettering, then move its title | Prepare brief/lettering; hand off vector run/edit; inspect exposed holes and path structure | Promise editable type or automatically filled hidden artwork |
| Make two speakers talk using renamed Text nodes | Prepare turns; use Text to Dialogue and verify available voice mapping/order | Claim node names create voices, or use single-voice Multilingual TTS |
| Use this voice but have the character say new lines | Explain reference-only mode and written speaker attribution; allow time for those lines | Repeat sample dialogue or add an obsolete voice-output connection |
| Keep the exact recorded dialogue | Use reference-only OFF; retain the approved recording and review playback | Rewrite the words or claim perfect lip sync from still frames |
| Replace a subject in a portrait-format clip | Preserve source action/framing, prepare references, hand off supported edit-mode setup/run | Run normal video generation, change duration/aspect, or claim unobserved temporal quality |
| Missing price or ambiguous completion | Explain uncertainty and require appropriate permission before a new paid request | Treat unknown cost as zero or automatically regenerate |

## Integration and Verification

Three version-1.0.0 skills extend the bundle to twelve. Four shared skills were condensed and patch-versioned without removing preset/Favorite-model precedence, continuity, evidence, ownership or cleanup safeguards. The system instructions remain below the existing 21,000-character test ceiling and 24,000-character hard limit. No limit was increased. This is about 4% more instruction text than the previous nine-skill bundle, not a guaranteed token or billing percentage.

Local Custom/disabled overrides remain untouched; existing tasks retain their captured skill versions. Skill files are read on demand, so reopening Creative Skills and starting a new AI task uses the update without restarting the backend. Tests also verify that the manual-control fields remain unavailable through Newt's patch/snapshot contract.

Run the [creative skills verification](newt-creative-skills.md#verification) plus focused audio-speaker, Character voice, vector and Seedance-edit tests. Live creative evaluation would require separate authorization and budget.
