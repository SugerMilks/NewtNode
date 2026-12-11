import { checkPaintImage, paintHex } from "./rasterPaint.js";
import { canvasPng } from "./rasterMaskCanvas.js";
import { appendWorkflowContextFormFields } from "./workflowContext.js";
import { nodeApi } from "./api/newtApi.js";
import { managedLayerUrl } from "./imageLayers.js";

export function gradientPixels(image, start, end, { color, endColor, radial, opacity, lockAlpha, mask, toTransparent = false, reverse = false }) {
  checkPaintImage(image); paintHex(color); if (!toTransparent) paintHex(endColor);
  if (Math.hypot(end.x - start.x, end.y - start.y) < 1) return image;
  const canvas = document.createElement("canvas"); canvas.width = image.width; canvas.height = image.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  ctx.globalCompositeOperation = lockAlpha ? "source-atop" : "source-over";
  ctx.globalAlpha = opacity;
  const gradient = radial ? ctx.createRadialGradient(start.x, start.y, 0, start.x, start.y, Math.hypot(end.x - start.x, end.y - start.y)) : ctx.createLinearGradient(start.x, start.y, end.x, end.y);
  const colors = [color, toTransparent ? `${color}00` : endColor];
  if (reverse) colors.reverse();
  gradient.addColorStop(0, colors[0]); gradient.addColorStop(1, colors[1]); ctx.fillStyle = gradient; ctx.fillRect(0, 0, image.width, image.height);
  const result = ctx.getImageData(0, 0, image.width, image.height); canvas.width = canvas.height = 1;
  if (mask) for (let p = 0; p < mask.length; p++) if (!mask[p]) result.data.set(image.data.subarray(p * 4, p * 4 + 4), p * 4);
  return result;
}

export async function uploadRasterCanvas(canvas, workflowContext, label) {
  const blob = await canvasPng(canvas), form = new FormData();
  form.append("asset", blob, `${label}-${crypto.randomUUID()}.png`); appendWorkflowContextFormFields(form, workflowContext);
  const { response, data } = await nodeApi.uploadAsset(form, "Save layer");
  if (!response.ok || !managedLayerUrl(data?.asset?.localUrl)) throw new Error(data?.error || "Could not save the layer. Your original is unchanged.");
  return data.asset.localUrl;
}
