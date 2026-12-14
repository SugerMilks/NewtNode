# Saved ReFrame Media

Existing ReFrame and Camera Coverage nodes open in Utility with their saved passes, shots and versions. New camera passes are no longer available. Switching tools on a Utility with saved media does not delete the media; choose ReFrame again in Video to return.

## Workflow

1. Open **Pass** and select a saved video. With the monitor focused, Space plays or pauses, and the arrow keys step frames.
2. Scrub to a frame and use the camera button to extract a full-resolution PNG locally. Turn off **Auto Refine** before capturing to avoid a billed image refinement.
3. Select a shot and version. Hold Compare to inspect the original. Rename, reorder or remove shots without deleting the files.
4. The blue output sends the selected shot version. Preview can browse all saved versions. Drag a shot or the displayed image onto the canvas to reuse it.

## Enhancement

- **Upscale:** Fal Topaz High Fidelity V2, 2x or 4x, PNG, crop disabled, face enhancement disabled. This prioritizes retention of the selected composition over generative face reconstruction. It is not claimed to be mathematically lossless.
- **Refine:** the selected enabled image model receives only the selected shot plus a fidelity prompt that preserves viewpoint, crop, perspective, identity, staging, lighting and grade. The master image is deliberately not added because it can pull the result toward the original camera. Refinement can still change details; compare versions. Provider-supported aspect ratios apply.
- Missing settings default to Nano Banana 3, 2K, with Auto Refine on. Saved 2.5 model selections upgrade to the matching 2.6 variant; saved Nano Banana 2/2.1 selections upgrade to 3; other choices and generated media remain unchanged. Other currently enabled supported choices include Nano Banana Pro, OpenAI Image 2.6 Sunburst/Flare and Seedream 5.5. Existing provider routing is retained for refinement. Camera generation and Topaz require Fal; no new billing account is introduced.

### Lens Changes

The selected shot has a Lens menu with Original, **8mm Fisheye**, and 18, 24, 35, 50 and 85mm rectilinear options. These are **full-frame-equivalent AI interpretations**, not calibrated optical conversions; the source focal length is unknown. Original is the default and submits nothing. It does not replace the displayed version: use **Shot version > Original** to return to the saved capture.

8mm Fisheye requests deliberate curvilinear distortion and an expansive view, with stronger curvature toward the edges. It fills the existing rectangular frame without a black circular border. Both framing modes below apply. Fisheye versions are labeled explicitly, and normal Refine preserves that intentional distortion.

- **Keep Camera Position:** changes field of view at the same camera position and orientation. Wider framing makes subjects smaller and reveals more surroundings; narrower framing makes them larger. Perspective relationships should remain consistent.
- **Keep Subject Size:** permits camera travel along the viewing axis to keep the principal subject/group similarly framed, with the corresponding perspective/background-scale change.
- **Change Lens:** makes one paid image edit using the selected refinement model and size. Every lens variation starts from that shot's first original refinement, never a previous lens result or its refined/upscaled descendants. If no clean refinement exists, it uses the original capture without an extra paid refinement. Changing the displayed version does not change this base. The original and all earlier versions remain available. Results get lens/framing labels and requested-lens metadata; later fidelity refinement/upscaling retains that metadata. All versions feed Preview and can be dragged onto the canvas.

Lens and framing choices are saved per shot. Changing controls does not generate; edits in progress retain their submitted settings. Ordinary Refine and Auto Refine still preserve the current lens and composition. The edit asks for identity, staging, props, lighting and grade continuity, but faces, geometry and inferred surroundings may drift. Compare versions before approving a shot. No paid visual-quality validation is implied by the automated tests.

## Billing and Recovery

Upscaling, refinement and lens editing are separate billed operations. Frame extraction, organization and preview are local. Auto Refine starts one paid image edit per capture when enabled and keeps the original.

Each saved pass or upscale has a random local receipt ID and provider request ID. The backend records submission intent before a single guarded POST and does not replay an ambiguous result. Reloads only poll a saved receipt. The original enabled Fal key is required for unfinished recovery; keys are never stored in receipts. A completed provider URL is saved before local download so saving can be retried without another generation. Completed History records are idempotent.

Receipts stay on the originating NewtNode installation. Copies and imported nodes keep media but clear active operations. Refinement and lens editing follow the existing no-replay image request behavior; interrupted image edits require checking History before another paid action. Lens edits are not polled against upscale receipts. Releasing a failed/interrupted job from the node does not cancel it or prevent provider charges. Auto Refine runs only in response to an explicit frame capture with the switch enabled, never on reopening or restoring a project. There is no automatic retry or automatic Newt-agent execution.

## Verification

- `node --test test/cameraCoverage.test.js test/cameraCoverageApi.test.js test/cameraCoverageLens.test.js test/cameraCoverageIntegration.test.js`
- `npm test`, `npm run build`, `npm run smoke:app` after the updated backend is active.
- `node scripts/smokeCameraCoverage.mjs` boots the actual backend in a temporary copy with disposable storage and no credentials. It checks startup, capability flags, rejection without a Fal key, full-resolution PNG frame extraction, History, source validation and frame bounds without restarting the user's app. Build first; the existing frontend defaults to port 5176. Override `COVERAGE_SMOKE_PORT` or `NEWT_SMOKE_CLIENT_URL` if needed.
- Run the Vite client, then `node scripts/verifyCameraCoverage.mjs`. Set `PLAYWRIGHT_MODULE` to an installed Playwright module if it is not locally installed; `COVERAGE_QA_URL` defaults to `http://127.0.0.1:5185`. Uses installed Chrome unless `COVERAGE_BROWSER_CHANNEL` is set.
- The browser script uses a local test video and mocked operations. It blocks actual API requests and checks capture, saved versions, recovery, scrolling and responsive layout.
- Lens checks additionally verify both framing prompts, independent per-shot choices, unchanged fidelity prompts, single-reference routing from the first clean refinement, capture fallback, legacy ancestry and base aspect ratio, progress, output/dragging, inherited lens metadata, snapshot/model retention, failures, reopen/copy without replay or incorrect polling, and narrow layouts with cost labels. Refine/Upscale retain selected-version inputs; lens completion respects intervening version choices separately from its reference source.

## Provider References

- [Fal Topaz Image Upscale API](https://fal.ai/models/fal-ai/topaz/upscale/image/api)

Future improvements should be based on paid visual trials: better preset ranges, pass-to-master comparison, shot-quality annotations and selective batch finishing. True reconstructed-scene navigation would require a separate verified provider output contract, not a cosmetic viewer change.
