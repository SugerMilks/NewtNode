import catalog from "./appleMobileFonts.json" with { type: "json" };

export const appleMobileFontNames = catalog.faces;
const fontNames = new Set(appleMobileFontNames);
export const isLegacyRasterFont = name => fontNames.has(name);
export const validRasterFontName = name => typeof name === "string" && name.length > 0 && name.length <= 200 && name.trim() === name && !/[\u0000-\u001f\u007f]/.test(name);
export const rasterTextDefaults = Object.freeze({ content: "", font: "Helvetica Neue", size: 64, bold: false, italic: false, underline: false, align: "left", lineHeight: 1.2, spacing: 0, color: "#ffffff" });

export function validateRasterText(raw) {
  const fail = () => { throw Object.assign(new Error("Invalid text layer settings."), { status: 400 }); };
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || typeof raw.content !== "string" || !raw.content.trim() || raw.content.length > 2000 || raw.content.split("\n").length > 30 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(raw.content)) fail();
  if (!validRasterFontName(raw.font) || !/^#[\da-f]{6}$/i.test(raw.color) || !["left", "center", "right"].includes(raw.align)) fail();
  for (const key of ["bold", "italic", "underline"]) if (typeof raw[key] !== "boolean") fail();
  for (const [key, min, max] of [["size", 1, 1000], ["lineHeight", .5, 4], ["spacing", 0, 100]]) if (!Number.isFinite(raw[key]) || raw[key] < min || raw[key] > max) fail();
  for (const key of ["width", "height"]) if (!Number.isInteger(raw[key]) || raw[key] < 1 || raw[key] > 8192) fail();
  if (raw.width * raw.height > 16000000) fail();
  return Object.fromEntries([...Object.keys(rasterTextDefaults), "width", "height"].map(key => [key, raw[key]]));
}

export const sameRasterText = (a, b) => JSON.stringify(a ? validateRasterText(a) : null) === JSON.stringify(b ? validateRasterText(b) : null);
