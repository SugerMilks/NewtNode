import sharp from "sharp";
import { normalizeRasterBlendMode } from "../src/rasterLayerBlend.js";

export async function renderLayerComposite(width, height, images) {
  if (!images.some(image => image.blend && image.blend !== "over")) {
    return sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(images).png().toBuffer();
  }
  // SVG's native sRGB feBlend handles straight-alpha colors, including translucent backdrops.
  // Keep the Normal-only path unchanged; libvips' artistic blends differ on partial alpha.
  const steps = ['<feFlood flood-opacity="0" result="stack"/>'];
  for (const image of images) {
    const mode = normalizeRasterBlendMode(!image.blend || image.blend === "over" ? "normal" : image.blend);
    const size = await sharp(image.input).metadata();
    // Reuse result names so earlier full-canvas intermediates need not stay resident.
    steps.push(`<feImage x="${image.left}" y="${image.top}" width="${size.width}" height="${size.height}" preserveAspectRatio="none" xlink:href="data:image/png;base64,${image.input.toString("base64")}" result="layer"/>`,
      `<feBlend in="layer" in2="stack" mode="${mode}" result="stack"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}"><defs><filter id="blend" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" color-interpolation-filters="sRGB">${steps.join("")}</filter></defs><rect width="${width}" height="${height}" filter="url(#blend)"/></svg>`;
  // Only our generated graph of bounded raster inputs bypasses libxml's 10 MB embedded-image limit, never imported SVGs.
  return sharp(Buffer.from(svg), { limitInputPixels: 36000000, unlimited: true }).png().toBuffer();
}
