import { imageSize } from "image-size";
import postcss from "postcss";

const reject = message => { throw Object.assign(new Error(`Unsafe mixed SVG: ${message}.`), { status: 422 }); };

export function embeddedVectorImage(value, budget) {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 || match[2].length > Math.ceil(8 * 1024 * 1024 / 3) * 4) reject("use embedded PNG or JPEG images up to 8 MB");
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.toString("base64") !== match[2]) reject("invalid embedded image encoding");
  let size;
  try { size = imageSize(buffer); } catch { reject("invalid embedded image"); }
  if (size.type !== (match[1] === "jpeg" ? "jpg" : "png") || !size.width || !size.height || size.width > 16384 || size.height > 16384) reject("invalid embedded image dimensions or type");
  if (size.type === "png") {
    let offset = 8, ended = false;
    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset), type = buffer.toString("ascii", offset + 4, offset + 8);
      if (length > buffer.length - offset - 12) reject("truncated embedded PNG");
      if (type === "acTL") reject("animated embedded images are not supported");
      offset += length + 12;
      if (type === "IEND") { ended = true; break; }
    }
    if (!ended || offset !== buffer.length) reject("invalid embedded PNG chunks");
  }
  budget.bytes += buffer.length;
  budget.pixels += size.width * size.height;
  budget.count++;
  if (budget.bytes > 12 * 1024 * 1024 || budget.pixels > 64000000 || budget.count > 32) reject("embedded images exceed the workspace safety limit");
  return buffer;
}

// Provider font downloads are optional typography, never permission to load CSS
// or arbitrary resources. All actual artwork styles must remain inline.
export function discardRemoteFontImports(node) {
  if (node.attrs?.some(attr => attr.name !== "type" || attr.value !== "text/css") || node.childNodes?.some(child => child.nodeName !== "#text")) reject("unsupported stylesheet");
  let css;
  try { css = postcss.parse((node.childNodes || []).map(child => child.value).join("")); }
  catch { reject("invalid stylesheet"); }
  for (const entry of css.nodes) {
    if (entry.type === "comment") continue;
    if (entry.type !== "atrule" || entry.name !== "import" || entry.nodes) reject("only optional font imports may be removed");
    const match = /^url\(\s*(['"])(https:\/\/fonts\.googleapis\.com\/css2?\?[^'"\s<>]+)\1\s*\)$/.exec(entry.params);
    if (!match) reject("unsupported font import");
  }
}
