import { buildNanoBanana3Input, nanoBanana3ModelName, nanoBanana3FalTextEndpoint, nanoBanana3FalEditEndpoint } from "../src/nanoBanana3.js";
import { createSingleSubmissionFalClient } from "./fal-single-submission.js";

export function createNanoBanana3Generator({ readLocalAsset, uploadImageInputToFal, promptWithReferenceLabels, subscribeFal, firstFalImageResult, createClient = createSingleSubmissionFalClient }) {
  return async function generate({ prompt, imagePromptUrls = [], imagePromptLabels = [], aspectRatio, resolution = "2K", editMaskDataUrl, background, thinkingLevel }, credential) {
    // Masked edits use the editor's validated binary masks and protected-pixel restoration.
    if (editMaskDataUrl) throw Object.assign(new Error("Use Advanced Edit for Nano Banana 3 selection-mask edits."), { status: 400 });
    const settings = { aspectRatio, resolution, background, thinkingLevel };
    buildNanoBanana3Input({ prompt, images: imagePromptUrls, ...settings });
    const key = String(credential || "").trim();
    if (!key) throw Object.assign(new Error("Enable Fal in Settings for Nano Banana 3."), { status: 400 });
    const imageInputs = [];
    for (const [index, url] of imagePromptUrls.entries()) {
      const asset = await readLocalAsset(url);
      if (!asset.mimeType?.startsWith("image/")) throw Object.assign(new Error("Nano Banana 3 references must be images."), { status: 400 });
      imageInputs.push({ ...asset, label: imagePromptLabels[index] });
    }
    const submittedPrompt = promptWithReferenceLabels(prompt, imageInputs);
    buildNanoBanana3Input({ prompt: submittedPrompt, images: imagePromptUrls, ...settings });
    const endpoint = imageInputs.length ? nanoBanana3FalEditEndpoint : nanoBanana3FalTextEndpoint;
    const client = createClient({ credentials: key, endpoint, model: nanoBanana3ModelName });
    const images = await Promise.all(imageInputs.map((image, index) => uploadImageInputToFal(image, index, client)));
    const input = buildNanoBanana3Input({ prompt: submittedPrompt, images, ...settings });
    const result = await subscribeFal(endpoint, { input, logs: true }, { route: "generate-image", model: nanoBanana3ModelName }, client, key);
    const remoteImage = firstFalImageResult(result?.data);
    if (!remoteImage?.url) throw Object.assign(new Error("Fal completed Nano Banana 3 but returned no image. Check provider history before rerunning."), { status: 502 });
    return { endpoint, requestId: result?.requestId || result?.request_id || "", remoteImage, resolution,
      submittedPrompt, thinkingLevel: input.thinking_level, description: result?.data?.description || "" };
  };
}
