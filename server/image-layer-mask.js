import sharp from "sharp";

export async function readLayerMask(buffer, source) {
  const decoder = sharp(buffer, { limitInputPixels: 36000000, failOn: "error" });
  const metadata = await decoder.metadata();
  const size = source.contentBounds || source;
  if (metadata.format !== "png" || metadata.width !== size.width || metadata.height !== size.height || (metadata.pages || 1) !== 1)
    throw new Error("Layer masks must be PNGs matching the source image dimensions.");
  const data = await decoder.toColourspace("srgb").ensureAlpha().raw().toBuffer();
  for (let i = 0; i < data.length; i += 4) if (data[i] !== data[i + 1] || data[i] !== data[i + 2] || data[i + 3] !== 255)
    throw new Error("Layer masks must contain opaque grayscale pixels.");
  return { buffer, width: size.width, height: size.height, data };
}

export async function applyLayerMask(source, mask) {
  const data = await sharp(source.buffer).toColourspace("srgb").ensureAlpha().raw().toBuffer();
  if (source.contentBounds) {
    const { left, top } = source.contentBounds;
    for (let y = 0; y < source.height; y++) for (let x = 0; x < source.width; x++) {
      const coverage = x >= left && y >= top && x < left + mask.width && y < top + mask.height ? mask.data[((y - top) * mask.width + x - left) * 4] : 0;
      const alpha = (y * source.width + x) * 4 + 3; data[alpha] = Math.round(data[alpha] * coverage / 255);
    }
  } else for (let i = 3; i < data.length; i += 4) data[i] = Math.round(data[i] * mask.data[i - 3] / 255);
  return { ...source, buffer: await sharp(data, { raw: { width: source.width, height: source.height, channels: 4 } }).png().toBuffer() };
}
