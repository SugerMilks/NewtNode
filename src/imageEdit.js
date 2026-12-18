import { openAiImage26Models } from "./openAiImage26.js";
import { ideogramImageEditModel, validateIdeogramImageEditRequest } from "./ideogramImageEdit.js";
import { nanoBanana3ModelName, isNanoBanana3Model } from "./nanoBanana3.js";

export const imageEditDefaultModel = nanoBanana3ModelName;
export const imageEditModels = [ideogramImageEditModel, nanoBanana3ModelName, openAiImage26Models.sunburst];
export const imageEditColors = ["#f4f4f4", "#191919", "#ed5959", "#f4a340", "#e4cf37", "#57bd83", "#42b9d0", "#648cf5"];
export const imageEditModes = ["edit", "sketch", "remove"];
export const imageEditMaxPixels = 24000000;

export function imageEditPoint(clientX, clientY, rect) {
  return { x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)) };
}

export function imageEditSize(width, height, model = openAiImage26Models.sunburst) {
  if (![width, height].every((value) => Number.isInteger(value) && value > 0) || width * height > imageEditMaxPixels)
    throw new Error("This image is too large for the editor. Use an image up to 24 megapixels.");
  if (isNanoBanana3Model(model)) {
    if (Math.max(width / height, height / width) > 8) throw new Error(`${model} supports aspect ratios between 1:8 and 8:1. Crop this image before generating an edit.`);
    return { width, height };
  }
  if (model === ideogramImageEditModel) {
    if (Math.max(width / height, height / width) > 6) throw new Error("Ideogram 4.5 supports aspect ratios between 1:6 and 6:1. Crop this image before generating an edit.");
    // Auto sizing keeps source geometry; the provider may render oversized sources smaller.
    return { width, height };
  }
  if (Math.max(width / height, height / width) > 3) throw new Error("Image 2.6 supports aspect ratios between 1:3 and 3:1. Crop this image before generating an edit.");
  let scale = Math.min(1, 3840 / Math.max(width, height), Math.sqrt(8294400 / (width * height)));
  scale = Math.max(scale, Math.sqrt(655360 / (width * height)));
  let w = Math.min(3840, Math.round(width * scale / 16) * 16);
  let h = Math.min(3840, Math.round(height * scale / 16) * 16);
  while (w * h < 655360) { if (w <= h) w += 16; else h += 16; }
  while (w * h > 8294400) { if (w >= h) w -= 16; else h -= 16; }
  if (w > h * 3) h = Math.ceil(w / 3 / 16) * 16;
  if (h > w * 3) w = Math.ceil(h / 3 / 16) * 16;
  return { width: w, height: h };
}

export const maxImageEditArrowTips = 16;

export function imageEditArrowTips(marks, context) {
  const { width, height } = context.canvas;
  const tips = [];
  for (const mark of marks) {
    if (mark.layer !== "drawing" || mark.tool !== "arrow" || mark.points.length < 2) continue;
    const { x, y } = mark.points.at(-1);
    // Inspect the final drawing so erasing an arrowhead also removes its location hint.
    const px = Math.min(width - 1, Math.floor(x * width)), py = Math.min(height - 1, Math.floor(y * height));
    if (!context.getImageData(px, py, 1, 1).data[3]) continue;
    tips.push({ x, y });
    if (tips.length > maxImageEditArrowTips) return []; // Use the visual guide alone for dense annotations.
  }
  return tips;
}

function layerEditInstructions(mode, hasDrawing, arrowTips) {
  if (mode === "edit" && hasDrawing) {
    const targets = arrowTips.map(({ x, y }) => `(${(x * 100).toFixed(1)}%, ${(y * 100).toFixed(1)}%)`).join(", ");
    return [
      "Edit this layer in place. New objects can be added over visible image areas, including open background. Keep existing subjects, identities, poses and pixel alignment unchanged except where requested. The original transparency will be restored locally; do not fill transparent areas or draw a checkerboard.",
      targets ? `Arrowhead locations (percent from left, percent from top): ${targets}.` : "",
      "If an arrow is present, target its tip, not the tail or shaft. For an arrow and a brief that only names an object, add that object at the tip. Match the scene's scale, perspective, lighting, shadows and style. Do not replace the subject or render the name as text. Explicit edits, counts and placement in the brief take priority."
    ].filter(Boolean).join(" ");
  }
  const constraint = mode === "edit"
    ? "Preserve the exact silhouette, pose, anatomy, facial identity, object geometry and pixel alignment."
    : "Preserve the exact silhouette and pixel alignment. Apply the requested sketch or removal only inside the existing visible layer.";
  return `This is one isolated layer from a larger composition. Edit its appearance in place. ${constraint} Do not crop, move, scale, rotate or add content outside the existing silhouette. Preserve all details not explicitly requested to change. The original transparency will be restored locally; do not paint a backdrop, checkerboard or transparency pattern.`;
}

export function buildImageEditPrompt({ prompt = "", mode = "edit", hasDrawing = false, hasSelection = false, hasMask = hasSelection, blank = false, preserveAlpha = false, arrowTips = [], model = openAiImage26Models.sunburst }) {
  if (!imageEditModes.includes(mode)) throw new Error("Choose an image editing method.");
  if (preserveAlpha && blank) throw new Error("Layer edits cannot use a blank canvas.");
  const brief = String(prompt).trim();
  const ideogram = model === ideogramImageEditModel;
  if (!ideogram && brief.length > 16000) throw new Error("Keep the edit prompt under 16,000 characters.");
  if (blank && mode !== "sketch") throw new Error("A blank canvas is only available for Generate from Sketch.");
  if (mode === "remove" && !hasSelection) throw new Error("Select the area to remove first.");
  if (!brief && mode !== "remove" && !(mode === "sketch" && hasDrawing)) throw new Error("Describe the edit you want to make.");
  if (blank && !hasDrawing) throw new Error("Draw your sketch before generating.");
  const submittedPrompt = [
    blank ? "Create one finished image from the supplied sketch." : "Edit image 1, the clean original. Keep its exact framing, aspect ratio, composition, identities, lighting and texture except where the requested change requires otherwise.",
    preserveAlpha ? layerEditInstructions(mode, hasDrawing, arrowTips) : "",
    hasDrawing ? mode === "sketch"
      ? "The drawn marks are a composition sketch. Turn their shapes, placement and colors into finished visual content according to the brief. Preserve the sketch's intended arrangement, not its rough pen texture unless requested."
      : `${ideogram ? "The guide reference shows" : "Image 2 shows"} annotations over the same original. Circles, arrows, outlines, handwriting and colored strokes are editing instructions and location guides, not artwork to copy into the result. Interpret them together with the brief. Remove every guide mark from the final image; use the clean original to recover the underlying content. Only include literal text if the brief explicitly requests visible text.`
      : "Use the written brief to direct the edit.",
    hasMask ? ideogram
      ? "The black area of the provided edit mask is the selected region; white pixels are protected. Change only the black region. Preserve everything else. Do not reproduce the selection overlay."
      : "The white area of the provided edit mask is the selected region; black pixels are protected. Change only the white region. Preserve everything else. Do not reproduce the selection overlay." : "",
    mode === "remove" ? "Remove the selected content and reconstruct the exposed area naturally from its surroundings. Do not add replacement objects unless requested." : "",
    brief ? `USER EDIT BRIEF:\n${brief}` : mode === "sketch" ? "Render a polished finished version of the sketch." : "",
    "Return one image only. Do not add comparison panels, interface controls, borders, or annotation marks."
  ].filter(Boolean).join("\n\n");
  if (ideogram) validateIdeogramImageEditRequest({ prompt: submittedPrompt });
  return submittedPrompt;
}

function arrowTipAngle(points, distance) {
  // Sample a short length of the path, not a fixed number of pointer events.
  const tip = points.at(-1);
  let angle = null;
  for (let i = points.length - 2; i >= 0; i--) {
    const from = points[i + 1], to = points[i];
    const dx = to.x - from.x, dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const fraction = Math.min(1, distance / length);
    const x = tip.x - from.x - dx * fraction, y = tip.y - from.y - dy * fraction;
    if (x || y) angle = Math.atan2(y, x);
    distance -= length;
    if (distance <= 0) break;
  }
  return angle;
}

export function drawImageEditMarks(context, marks, width, height, layer = "drawing") {
  context.clearRect(0, 0, width, height);
  for (const mark of marks.filter((item) => item.layer === layer)) {
    if (!mark.points?.length) continue;
    const points = mark.points.map((p) => ({ x: p.x * width, y: p.y * height }));
    const first = points[0], last = points.at(-1);
    const size = Math.max(1, mark.size * Math.min(width, height));
    context.save();
    context.globalCompositeOperation = mark.tool === "eraser" ? "destination-out" : "source-over";
    context.globalAlpha = layer === "selection" ? 1 : mark.opacity ?? 1;
    context.strokeStyle = context.fillStyle = layer === "selection" ? "#ffffff" : mark.color;
    context.lineWidth = size;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    if (mark.tool === "text") {
      context.font = `600 ${size * 4}px Arial, sans-serif`;
      context.textBaseline = "top";
      String(mark.text || "").split("\n").forEach((line, i) => context.fillText(line, first.x, first.y + i * size * 4.8));
    } else if (mark.tool === "rectangle") {
      context.rect(first.x, first.y, last.x - first.x, last.y - first.y);
      layer === "selection" ? context.fill() : context.stroke();
    } else if (mark.tool === "ellipse") {
      context.ellipse((first.x + last.x) / 2, (first.y + last.y) / 2, Math.max(0.5, Math.abs(last.x - first.x) / 2), Math.max(0.5, Math.abs(last.y - first.y) / 2), 0, 0, Math.PI * 2);
      layer === "selection" ? context.fill() : context.stroke();
    } else {
      context.moveTo(first.x, first.y);
      for (const point of points.slice(1)) context.lineTo(point.x, point.y);
      if (points.length === 1) { context.arc(first.x, first.y, size / 2, 0, Math.PI * 2); context.fill(); }
      else context.stroke();
      const angle = mark.tool === "arrow" ? arrowTipAngle(points, Math.min(mark.size * 2, .01) * Math.min(width, height)) : null;
      if (angle !== null) {
        const head = size * 4;
        context.beginPath(); context.moveTo(last.x, last.y);
        context.lineTo(last.x - head * Math.cos(angle - 0.5), last.y - head * Math.sin(angle - 0.5));
        context.moveTo(last.x, last.y);
        context.lineTo(last.x - head * Math.cos(angle + 0.5), last.y - head * Math.sin(angle + 0.5)); context.stroke();
      }
    }
    context.restore();
  }
}

export function imageEditHasPixels(context, width, height) {
  const pixels = context.getImageData(0, 0, width, height).data;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) return true;
  return false;
}
