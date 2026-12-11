import { validRasterFontName, validateRasterText } from "./rasterText.js";
import { vectorFontLocalSource } from "./vectorFonts.js";

const loaded = new Map();
let fontSequence = 0;
export async function loadRasterFontFace(name) {
  if (!validRasterFontName(name)) throw new Error("Choose a valid font name.");
  if (!loaded.has(name)) {
    const pending = new FontFace(`NewtRasterFont${++fontSequence}`, vectorFontLocalSource(name)).load().catch(() => {
      if (loaded.get(name) === pending) loaded.delete(name);
      return null;
    });
    loaded.set(name, pending);
    if (loaded.size > 12) loaded.delete(loaded.keys().next().value);
  }
  const face = await loaded.get(name);
  if (!face) throw new Error(`${name} is not available on this computer.`);
  return face;
}

export function drawRasterText(canvas, raw, family) {
  const settings = validateRasterText({ ...raw, width: 1, height: 1 });
  const ctx = canvas.getContext("2d");
  const font = `${settings.italic ? "italic " : ""}${settings.bold ? "bold " : ""}${settings.size}px ${JSON.stringify(family)}`;
  ctx.font = font; ctx.letterSpacing = `${settings.spacing}px`;
  const lines = settings.content.replaceAll("\r", "").split("\n"), metrics = lines.map(line => ctx.measureText(line || " "));
  const pad = Math.ceil(settings.size * .25 + 4), ascent = Math.max(settings.size, ...metrics.map(m => m.actualBoundingBoxAscent || 0));
  const descent = Math.max(settings.size * .35, ...metrics.map(m => m.actualBoundingBoxDescent || 0));
  const widths = metrics.map(m => Math.max(m.width, m.actualBoundingBoxRight || 0) + Math.max(0, m.actualBoundingBoxLeft || 0));
  const width = Math.ceil(Math.max(...widths) + pad * 2), height = Math.ceil(ascent + descent + (lines.length - 1) * settings.size * settings.lineHeight + pad * 2);
  const text = validateRasterText({ ...settings, width, height });
  canvas.width = width; canvas.height = height;
  ctx.font = font; ctx.letterSpacing = `${settings.spacing}px`; ctx.fillStyle = settings.color; ctx.textBaseline = "alphabetic"; ctx.textAlign = settings.align;
  const x = settings.align === "left" ? pad : settings.align === "right" ? width - pad : width / 2;
  lines.forEach((line, i) => {
    const y = pad + ascent + i * settings.size * settings.lineHeight;
    ctx.fillText(line, x, y);
    if (settings.underline && line) {
      const w = metrics[i].width;
      ctx.fillRect(x - (settings.align === "center" ? w / 2 : settings.align === "right" ? w : 0), y + settings.size * .1, w, Math.max(1, settings.size / 20));
    }
  });
  return text;
}
