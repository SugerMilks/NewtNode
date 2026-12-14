import { migrateNanoBananaSettings } from "./nanoBanana3.js";
import { migrateOpenAiImageSettings } from "./openAiImage26.js";
import { migrateSeedreamSettings } from "./seedream55.js";

export const reframeToolName = "ReFrame";
export const isReframeTool = value => String(value || "").trim().toLowerCase() === "reframe";
export const isReframeNode = node => node?.type === "cameraCoverage" ||
  (node?.type === "utility" && node.data?.utilityMode !== "image" && isReframeTool(node.data?.utilityVideoModel));
export const reframeOutputPort = node => node?.type === "utility" ? "utilityOut" : "imageOut";

export function reframeRefinementSettings(data = {}) {
  data = migrateNanoBananaSettings(migrateSeedreamSettings(migrateOpenAiImageSettings(data)));
  const defaults = cameraCoverageDefaults();
  return Object.fromEntries(["model", "resolution", "quality", "upscaleFactor"].map(key => [key, data[key] ?? defaults[key]]));
}

export function reframeToolSelectionPatch(data = {}) {
  return normalizeCameraCoverageData({ ...data,
    ...reframeRefinementSettings(data.reframeRefinement || (data.coveragePasses || data.coverageShots ? data : {})),
    utilityMode: "video", utilityVideoModel: reframeToolName, resultType: "image", status: "ready", error: "" });
}

export function reframeHasPendingWork(data = {}) {
  const jobs = coverageJobState(data);
  return Boolean(jobs.coverageJob || jobs.coverageShotJobs.length);
}

export function reframeUtilityTransition(data, patch) {
  const wasReframe = isReframeNode({ type: "utility", data });
  const next = { ...data, ...patch };
  const willBeReframe = isReframeNode({ type: "utility", data: next });
  if (wasReframe && !willBeReframe) {
    return reframeHasPendingWork(data) ? null : { ...patch, reframeRefinement: reframeRefinementSettings(data) };
  }
  return !wasReframe && willBeReframe ? reframeToolSelectionPatch(next) : patch;
}
export const cameraCoverageUpscaleEndpoint = "fal-ai/topaz/upscale/image";
export const cameraCoverageModels = ["Nano Banana Pro", "Nano Banana 3", "OpenAI Image 2.6 Sunburst", "OpenAI Image 2.6 Flare", "Seedream 5.5"];
export const cameraCoverageRefinePrompt = "Improve the realism, quality, and fidelity of this image. Treat this exact image as the composition authority. Preserve the exact camera viewpoint, perspective, lens distortion, framing, crop and aspect ratio. Preserve every person's identity, expression, pose, wardrobe and screen position. Preserve all objects, text, logos, environment geometry, spatial relationships, lighting direction, shadows and color treatment. Refine natural textures, believable fine detail and image clarity only. Do not restage, beautify faces, change anatomy, alter the grade, add or remove anything, or reveal a new area. This is a fidelity pass on an approved shot, not a new composition.";
export const coverageLensOptions = ["8", "18", "24", "35", "50", "85"];
export const coverageLensLabel = mm => String(mm) === "8" ? "8mm Fisheye" : `${mm}mm`;
export const coverageLensFramings = { camera: "Keep Camera Position", subject: "Keep Subject Size" };
export const coverageLensSettings = shot => ({
  lensTarget: coverageLensOptions.includes(String(shot?.lensTarget)) ? String(shot.lensTarget) : "original",
  lensFraming: Object.hasOwn(coverageLensFramings, shot?.lensFraming) ? shot.lensFraming : "camera"
});
export const isCoverageImageJob = job => ["refine", "lens"].includes(job?.kind);

export function coverageLensPrompt(targetMm, framing) {
  if (!coverageLensOptions.includes(String(targetMm)) || !Object.hasOwn(coverageLensFramings, framing)) throw new Error("Choose a supported target lens and framing mode.");
  const fisheye = String(targetMm) === "8";
  return [
    `Reinterpret this base shot as a photograph made with a ${targetMm}mm full-frame-equivalent ${fisheye ? "fisheye" : "rectilinear"} lens. This is an approximate AI lens interpretation, not measured optical calibration. The source focal length is unknown; do not assume it is 50mm or claim an exact lens conversion.`,
    framing === "camera"
      ? "Keep the camera at the same physical position and orientation: no dolly, orbit, slide, boom, pan or tilt. Change the field of view for the requested lens. Keep the same optical axis, horizon and perspective relationships. A wider field shows smaller subjects and more surroundings; a narrower field shows larger subjects and less surroundings. Do not compensate by moving the camera or scaling individual objects. Lens choice alone must not introduce new perspective parallax."
      : "Keep the principal subject or group approximately the same size and placement in the frame. Simulate changing the lens and moving only the camera along its viewing axis: closer for a wider lens or farther for a longer lens, as needed. Allow natural perspective and background-scale changes from that camera movement. Keep the camera's orientation and roll; no orbit, lateral move or independent boom. Match the whole group's framing, not one face at the expense of others. Do not resize or move people or objects to fake the result.",
    "Preserve the same frozen instant, all identities, expressions, poses, anatomy, wardrobe, props, text, logos, world-space blocking, environment structure, lighting direction, shadows, exposure, grade and aspect ratio. Only the requested optical framing and permitted camera travel may change. Keep visible scene geometry consistent; infer any newly exposed surroundings conservatively from the reference, without adding new people, props or story elements. Do not remove a principal subject. Avoid accidental cuts through faces or important held objects.",
    fisheye
      ? "Use a pronounced, coherent curvilinear fisheye projection across the entire scene: off-center architectural lines bow naturally, with stronger optical curvature toward the edges and an expansive field of view. Keep depth ordering and underlying scene geometry intact. Allow consistent optical distortion of people and surroundings while preserving facial identity and underlying anatomy; no melted, duplicated or independently warped features. Fill the rectangular image edge to edge at the source aspect ratio, with no black circular border, circular mask or pasted frame. Do not straighten or de-fisheye this intentional lens look."
      : "Use natural rectilinear rendering, with straight architectural lines remaining straight. No fisheye, artificial barrel warp, stretched faces or pasted borders.",
    "Preserve realistic detail and texture. Return one finished image, not a comparison, diagram, caption or lens label."
  ].join(" ");
}

const managedUrl = value => typeof value === "string" && /^\/(uploads|outputs|workflow-assets)\//.test(value) && !value.includes("\\");
export function cameraCoverageDefaults() {
  return {
    coveragePasses: [], coveragePassId: "", coverageReadyPassId: "", coverageJob: null, coverageShotJobs: [], coverageShots: [], coverageShotId: "", coverageView: "pass",
    masterImage: null, settingsOpen: true, coverageAutoRefine: true,
    model: "Nano Banana 3", resolution: "2K", quality: "high", upscaleFactor: 2,
    resultItems: [], resultUrl: "", resultType: "image", selectedResultIndex: 0, status: "ready", error: "" };
}

export function coverageShotItem(shot) {
  const version = shot?.versions?.find(item => item.id === shot.versionId) || shot?.versions?.[0];
  return version?.url ? { ...version, versionId: version.id, type: "image", label: shot.label, shotId: shot.id, sourceUrl: shot.originalUrl,
    coveragePassId: shot.passId, frameTime: shot.frameTime, requestedCamera: shot.requestedCamera } : null;
}

export function coverageLensSource(shot) {
  if (!shot?.originalUrl) return null;
  const versions = shot.versions || [];
  const isLens = version => version.kind === "lens" || Boolean(version.lens);
  const firstLens = versions.findIndex(isLens);
  const clean = (version, visited = new Set()) => {
    if (isLens(version) || visited.has(version)) return false;
    if (version.url === shot.originalUrl) return true;
    visited.add(version);
    // Follow raw version ancestry; display items use sourceUrl for the original capture.
    const parent = versions.find(v => version.sourceVersionId && v.id === version.sourceVersionId)
      || versions.find(v => version.sourceUrl && v.url === version.sourceUrl);
    if (parent) return clean(parent, visited);
    if (version.sourceUrl === shot.originalUrl) return true;
    if (version.sourceVersionId || version.sourceUrl) return false;
    // Older refinements had no lineage. Only trust these before any lens edit existed.
    return firstLens < 0 || versions.indexOf(version) < firstLens;
  };
  const base = versions.find(v => v.url && v.kind === "refine" && clean(v))
    || versions.find(v => v.url === shot.originalUrl && !isLens(v))
    || { id: "", url: shot.originalUrl, kind: "original", label: "Original" };
  return coverageShotItem({ ...shot, versions: [base], versionId: base.id });
}

export function coverageOutputPatch(shots, selectedId) {
  const selectedShot = shots.find(shot => shot.id === selectedId) || shots[0];
  const selected = coverageShotItem(selectedShot);
  const resultItems = shots.flatMap(shot => shot.versions.map(version => ({
    ...coverageShotItem({ ...shot, versionId: version.id }),
    label: shot.versions.length > 1 ? `${shot.label} - ${version.label || version.kind || "Version"}` : shot.label
  })));
  const selectedResultIndex = Math.max(0, resultItems.findIndex(item => item.shotId === selected?.shotId && item.versionId === selected?.versionId));
  return { coverageShots: shots, coverageShotId: resultItems[selectedResultIndex]?.shotId || "", resultItems, selectedResultIndex,
    resultUrl: resultItems[selectedResultIndex]?.url || "", resultType: "image" };
}

export function selectCoverageVersion(data, shotId, versionId) {
  return { ...coverageOutputPatch(data.coverageShots.map(shot => shot.id === shotId && shot.versions.some(v => v.id === versionId)
    ? { ...shot, versionId } : shot), shotId), coverageView: "shot" };
}

export function coverageRefineRatio(shot, ratios, item = coverageShotItem(shot)) {
  const original = shot?.versions?.find(v => v.url === shot.originalUrl);
  const target = (item?.width || original?.width || 16) / (item?.height || original?.height || 9);
  return ratios.filter(r => /^\d+:\d+$/.test(r)).sort((a, b) => {
    const ratio = r => { const [w, h] = r.split(":").map(Number); return w / h; };
    return Math.abs(Math.log(ratio(a) / target)) - Math.abs(Math.log(ratio(b) / target));
  })[0] || "16:9";
}

export function normalizeCameraCoverageData(raw = {}) {
  raw = migrateNanoBananaSettings(migrateSeedreamSettings(migrateOpenAiImageSettings(raw)));
  const defaults = cameraCoverageDefaults();
  const shots = (Array.isArray(raw.coverageShots) ? raw.coverageShots : []).filter(s => s?.id && s.originalUrl && Array.isArray(s.versions)).map(s => ({
    ...s, ...(s.lensTarget != null || s.lensFraming != null ? coverageLensSettings(s) : {}),
    label: String(s.label ?? "Shot").slice(0, 120), versions: s.versions.filter(v => v?.id && v.url)
  })).filter(s => s.versions.length);
  return { ...defaults, ...raw, ...coverageJobState(raw),
    title: typeof raw.title !== "string" || !raw.title.trim() ? "ReFrame"
      : /^Camera Coverage(?: \d+)?(?: Copy)*$/.test(raw.title) ? raw.title.replace(/^Camera Coverage/, "ReFrame") : raw.title,
    coveragePasses: (Array.isArray(raw.coveragePasses) ? raw.coveragePasses : []).filter(p => p?.id && p.url),
    ...coverageOutputPatch(shots, raw.coverageShotId) };
}

export const coverageInterruptedRefinement = "Refinement was interrupted. Check History and the provider before running it again; no request was replayed.";
export const coverageInterruptedLensEdit = "Lens change was interrupted. Check History and the provider before running it again; no request was replayed.";

export function coverageJobState(data, interrupted = false) {
  const jobs = (Array.isArray(data.coverageShotJobs) ? data.coverageShotJobs : []).filter(j => j?.id && j.shotId && ["refine", "lens", "upscale"].includes(j.kind));
  const legacy = [data.coverageJob?.kind === "upscale" ? data.coverageJob : null,
    data.coverageEnhancing ? { ...data.coverageEnhancing, kind: "refine", status: "interrupted", error: coverageInterruptedRefinement } : null];
  for (const job of legacy) if (job && !jobs.some(j => j.id === job.id)) jobs.push(job);
  const recover = job => {
    if (!job || !interrupted) return job;
    if (isCoverageImageJob(job) && !["failed", "interrupted"].includes(job.status)) return { ...job, status: "interrupted", error: job.kind === "lens" ? coverageInterruptedLensEdit : coverageInterruptedRefinement };
    if (job.status === "submitting") return { ...job, status: "uncertain", error: "Submission was interrupted. Check the existing request and provider History before starting another; no request was replayed." };
    return job;
  };
  return { coverageJob: recover(data.coverageJob?.kind === "upscale" ? null : data.coverageJob || null), coverageEnhancing: null,
    coverageShotJobs: jobs.map(recover) };
}

export function validateCoverageRequest(body) {
  if (body?.kind !== "upscale") throw new Error("New camera passes are no longer supported.");
  if (!managedUrl(body.sourceUrl)) throw new Error("Choose a saved image in NewtNode.");
  if (![2, 4].includes(body.upscaleFactor)) throw new Error("Choose 2x or 4x upscaling.");
  return { kind: "upscale", sourceUrl: body.sourceUrl, upscaleFactor: body.upscaleFactor };
}

export function coverageProviderInput(request, imageUrl) {
  return { image_url: imageUrl, model: "High Fidelity V2", upscale_factor: request.upscaleFactor,
    output_format: "png", crop_to_fill: false, face_enhancement: false, subject_detection: "All", enable_safety_checker: true };
}

export function coverageRequestedCamera(pass, time) {
  const path = pass?.trajectory || [];
  const normalized = Math.max(0, Math.min(1, time / (pass?.requestedDuration || pass?.duration || 1)));
  const after = path.findIndex(p => p.time > normalized);
  if (after <= 0) return { ...(after < 0 ? path.at(-1) : path[0]), approximate: true };
  const a = path[after - 1], b = path[after], ratio = (normalized - a.time) / (b.time - a.time);
  return { azimuth: a.azimuth + (b.azimuth - a.azimuth) * ratio, elevation: a.elevation + (b.elevation - a.elevation) * ratio,
    distance: a.distance + (b.distance - a.distance) * ratio, approximate: true };
}

export function applyCoverageVersion(data, shotId, version, expectedVersionId) {
  const shots = data.coverageShots.map(shot => shot.id === shotId && !shot.versions.some(item => item.id === version.id)
    ? { ...shot, versions: [...shot.versions, version], versionId: !expectedVersionId || shot.versionId === expectedVersionId ? version.id : shot.versionId } : shot);
  return coverageOutputPatch(shots, data.coverageShotId);
}
