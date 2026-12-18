import sharp from "sharp";
import { createSingleSubmissionFalClient } from "./fal-single-submission.js";
import { buildOpenAiImage26FalRequest, openAiImage26Models } from "../src/openAiImage26.js";
import { ideogramImageEditModel, validateIdeogramImageEditRequest, buildIdeogramImageEditFalRequest } from "../src/ideogramImageEdit.js";
import { buildImageEditPrompt, imageEditMaxPixels, imageEditSize } from "../src/imageEdit.js";
import { isNanoBanana3Model, nanoBanana3FalEditEndpoint, buildNanoBanana3Input, validateNanoBanana3Request } from "../src/nanoBanana3.js";

const decode = (buffer) => sharp(buffer, { limitInputPixels: imageEditMaxPixels, animated: false, failOn: "error" });

export async function prepareImageEdit({ source, drawing, selection, prompt, mode, blank = false, preserveAlpha = false, arrowTips = [], layerMaskOnly = false, model = openAiImage26Models.sunburst }) {
  const original = await decode(source).rotate().ensureAlpha().png().toBuffer();
  const { width, height } = await decode(original).metadata();
  const size = imageEditSize(width, height, model);
  async function layer(buffer) {
    if (!buffer) return null;
    const metadata = await decode(buffer).metadata();
    if (metadata.format !== "png" || !metadata.hasAlpha || metadata.width !== width || metadata.height !== height)
      throw new Error("Drawing and selection layers must be transparent PNGs matching the original image dimensions.");
    const { data } = await decode(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let visible = false;
    for (let i = 3; i < data.length; i += 4) if (data[i]) { visible = true; break; }
    return visible ? buffer : null;
  }
  drawing = await layer(drawing);
  const suppliedSelection = selection;
  selection = await layer(selection);
  // Only a painted selection can direct the provider or satisfy Remove Selected.
  const hasSelection = Boolean(selection) && !layerMaskOnly;
  const instructions = { prompt, mode, blank, model, preserveAlpha, arrowTips, hasDrawing: Boolean(drawing), hasSelection };
  buildImageEditPrompt(instructions);
  if (preserveAlpha && suppliedSelection && !selection) throw new Error("The layer selection is empty. Paint a visible area or clear the selection.");
  let needsMask = hasSelection;
  if (preserveAlpha) {
    const alpha = await decode(original).extractChannel(3).raw().toBuffer();
    const selected = selection ? await decode(selection).extractChannel(3).raw().toBuffer() : null;
    const pixels = Buffer.alloc(width * height * 4);
    let visible = false, protectedPixels = false;
    for (let p = 0; p < alpha.length; p++) {
      const weight = alpha[p] ? selected ? selected[p] : 255 : 0;
      pixels.fill(255, p * 4, p * 4 + 3); pixels[p * 4 + 3] = weight;
      if (weight) visible = true;
      else protectedPixels = true;
    }
    if (!visible) throw new Error("Select a visible part of the layer to edit.");
    // Keep the local composite weights even when the provider needs no mask.
    needsMask = hasSelection && protectedPixels;
    selection = await sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer();
  }
  if (blank && selection) throw new Error("Blank sketches cannot use a selection mask.");
  const canvas = blank ? await sharp({ create: { width, height, channels: 4, background: "#ffffff" } }).png().toBuffer() : original;
  const guide = drawing ? await decode(canvas).composite([{ input: drawing }]).png().toBuffer() : null;
  let mask = null;
  if (needsMask) {
    if (isNanoBanana3Model(model)) {
      const alpha = await decode(selection).extractChannel(3).raw().toBuffer();
      const pixels = Buffer.from(alpha.map(value => value > 0 ? 255 : 0));
      mask = await sharp(pixels, { raw: { width, height, channels: 1 } }).png().toBuffer();
    } else if (model === ideogramImageEditModel) {
      const alpha = await decode(selection).extractChannel(3).raw().toBuffer();
      let edited = false, protectedPixels = false;
      const pixels = Buffer.alloc(alpha.length);
      for (let p = 0; p < alpha.length; p++) {
        pixels[p] = alpha[p] >= 128 ? 0 : 255;
        if (pixels[p] === 0) edited = true; else protectedPixels = true;
      }
      if ((!edited || !protectedPixels) && !preserveAlpha) throw new Error("Ideogram 4.5 masks need both selected and protected areas. Paint a selection covering part of the image, or clear it for a full-image edit.");
      if (edited && protectedPixels) mask = await sharp(pixels, { raw: { width, height, channels: 1 } }).png().toBuffer();
    } else {
      mask = await decode(selection).extractChannel(3).png().toBuffer();
    }
  }
  const submittedPrompt = buildImageEditPrompt({ ...instructions, hasMask: Boolean(mask) });
  return { original, width, height, size, selection, mask, submittedPrompt, preserveAlpha,
    images: blank ? [guide] : [original, guide].filter(Boolean) };
}

export async function finishImageEdit(prepared, generated) {
  const { data: result, info } = await decode(generated).rotate().resize(prepared.width, prepared.height, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (prepared.selection) {
    const original = await decode(prepared.original).ensureAlpha().raw().toBuffer();
    const mask = await decode(prepared.selection).extractChannel(3).raw().toBuffer();
    // Composite in premultiplied alpha; unselected pixels remain byte-for-byte identical.
    for (let p = 0; p < mask.length; p++) {
      const i = p * 4, m = mask[p] / 255;
      if (m === 0) { original.copy(result, i, i, i + 4); continue; }
      if (prepared.preserveAlpha) {
        // Selection controls RGB only. Original coverage, including soft edges,
        // is restored exactly regardless of the provider's output transparency.
        for (let c = 0; c < 3; c++) result[i + c] = Math.round(result[i + c] * m + original[i + c] * (1 - m));
        result[i + 3] = original[i + 3];
        continue;
      }
      const a = result[i + 3] / 255 * m, b = original[i + 3] / 255 * (1 - m), alpha = a + b;
      for (let c = 0; c < 3; c++) result[i + c] = alpha ? Math.round((result[i + c] * a + original[i + c] * b) / alpha) : 0;
      result[i + 3] = Math.round(alpha * 255);
    }
  }
  // Resize metadata may mark input as premultiplied; our edited bytes are straight RGBA.
  return sharp(result, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

// Dependencies are supplied by the existing server provider adapter, keeping uploads and
// paid submissions on its configured Fal client and allowing offline transport checks.
export async function generateFalImageEdit({ model, prompt, quality, planningEffort, editPrecision, resolution = "2K", thinkingLevel, size, images, mask }, { uploadImage, subscribe, firstImage }) {
  const ideogram = model === ideogramImageEditModel;
  const nano3 = isNanoBanana3Model(model);
  if (!ideogram && !nano3) buildOpenAiImage26FalRequest({ model, prompt, quality, planningEffort, size,
    imageUrls: images.map(() => "reference"), maskUrl: mask ? "mask" : undefined });
  if (nano3) {
    if (!Array.isArray(images) || !images[0]) throw Object.assign(new Error("Nano Banana 3 needs a source image."), { status: 400 });
    validateNanoBanana3Request({ prompt, images: images.map((_, index) => `reference-${index}`), resolution, thinkingLevel, aspectRatio: "auto", maskUrl: mask ? "mask" : undefined });
  }
  if (ideogram) {
    if (!Array.isArray(images) || !images[0]) throw Object.assign(new Error("Ideogram 4.5 needs a source image."), { status: 400 });
    validateIdeogramImageEditRequest({ prompt, quality, editPrecision, referenceCount: images.length - 1, hasMask: Boolean(mask) });
    if ([...images, mask].filter(Boolean).some((buffer) => buffer.length > 25 * 1024 * 1024))
      throw Object.assign(new Error("Ideogram 4.5 source, guide and mask PNGs must each be at most 25 MB. Use a smaller source image."), { status: 400 });
  }
  const imageUrls = await Promise.all(images.map((buffer, index) => uploadImage({ buffer, mimeType: "image/png", fileName: `edit-reference-${index + 1}.png` }, index)));
  const maskUrl = mask ? await uploadImage({ buffer: mask, mimeType: "image/png", fileName: "edit-mask.png" }, images.length) : undefined;
  const { endpoint, input } = nano3
    ? { endpoint: nanoBanana3FalEditEndpoint, input: buildNanoBanana3Input({ prompt, images: imageUrls, resolution, thinkingLevel, aspectRatio: "auto", maskUrl }) }
    : ideogram
    ? buildIdeogramImageEditFalRequest({ prompt, quality, editPrecision, imageUrls, maskUrl })
    : buildOpenAiImage26FalRequest({ model, prompt, quality, planningEffort, size, imageUrls, maskUrl });
  const result = await subscribe(endpoint, { input, logs: true }, { route: "edit-image", model });
  const remoteImage = firstImage(result?.data);
  if (!remoteImage?.url) throw Object.assign(new Error("The model returned no edited image. Check Fal history before rerunning."), { status: 502 });
  return { endpoint, remoteImage, ...(ideogram && Number.isInteger(result?.data?.seed) ? { seed: result.data.seed } : {}) };
}

export function createIdeogramImageEditClient(credentials, fetchImpl = fetch) {
  return createSingleSubmissionFalClient({ credentials, endpoint: "ideogram/v4.5/edit", model: ideogramImageEditModel }, fetchImpl);
}
