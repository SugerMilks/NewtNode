import { buildNanoBanana3Input, validateNanoBanana3Request, nanoBanana3KreaEndpoint, nanoBanana3ModelName, nanoBanana3Cost } from "../src/nanoBanana3.js";

export async function generateKreaNanoBanana3Edit({ prompt, images, mask, resolution = "2K", thinkingLevel }, { uploadImage, run, resultUrl }) {
  if (!Array.isArray(images) || !images.length || images.some(image => !Buffer.isBuffer(image) || !image.length || image.length > 24 * 1024 * 1024))
    throw Object.assign(new Error("Nano Banana 3 editing requires source images up to 24 MB each."), { status: 400 });
  validateNanoBanana3Request({ prompt, images: images.map((_, index) => `edit-reference-${index + 1}.png`), resolution, thinkingLevel, aspectRatio: "auto", provider: "krea", maskUrl: mask ? "selection.png" : undefined });
  const imageUrls = [];
  for (const [index, buffer] of images.entries()) imageUrls.push(await uploadImage({ buffer, fileName: `edit-reference-${index + 1}.png`, mimeType: "image/png" }));
  const maskUrl = mask ? await uploadImage({ buffer: mask, fileName: "edit-mask.png", mimeType: "image/png" }) : undefined;
  const input = buildNanoBanana3Input({ prompt, images: imageUrls, maskUrl, resolution, thinkingLevel, aspectRatio: "auto", provider: "krea" });
  const result = await run({ endpoint: nanoBanana3KreaEndpoint, input, label: nanoBanana3ModelName });
  const url = resultUrl(result.job);
  if (!url) throw Object.assign(new Error("Krea completed the edit but returned no image. Check Krea history before running again."), { status: 502 });
  return { endpoint: nanoBanana3KreaEndpoint, requestId: result.requestId, provider: "Krea", remoteImage: { url, content_type: "image/png" },
    cost: nanoBanana3Cost({ provider: "krea", resolution, thinkingLevel }) };
}
