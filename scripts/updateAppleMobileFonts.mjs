import { parse } from "parse5";
import { writeFile } from "node:fs/promises";

const source = "https://developer.apple.com/fonts/system-fonts/";
const response = await fetch(source);
if (!response.ok) throw new Error(`Apple font catalog returned ${response.status}`);
const tree = parse(await response.text());
const text = node => node.nodeName === "#text" ? node.value : (node.childNodes || []).map(text).join("");
const hasClass = (node, name) => node.attrs?.find(attr => attr.name === "class")?.value.split(/\s+/).includes(name);
const find = (node, match) => [ ...(match(node) ? [node] : []), ...(node.childNodes || []).flatMap(child => find(child, match)) ];
const faces = find(tree, node => hasClass(node, "font-item")).filter(node =>
  find(node, element => hasClass(element, "font-platform")).some(platform => /^iOS\b/.test(text(platform).trim()))
).map(node => text(find(node, element => hasClass(element, "filter-font-name"))[0]).trim());
const unique = [...new Set(faces)].sort((a, b) => a.localeCompare(b, "en"));
if (unique.length < 100 || !unique.includes("Helvetica Neue")) throw new Error("Apple font catalog structure changed; existing catalog kept.");
await writeFile(new URL("../src/appleMobileFonts.json", import.meta.url), `${JSON.stringify({ source, faces: unique }, null, 2)}\n`);
console.log(`Saved ${unique.length} iPhone/iPad font face names; no font files downloaded.`);
