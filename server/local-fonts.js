import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { validRasterFontName } from "../src/rasterText.js";

const execFile = promisify(execFileCallback);
// Read active font names through AppKit; never read or return font files or paths.
const macFontScript = `ObjC.import("AppKit");
const names = ObjC.deepUnwrap($.NSFontManager.sharedFontManager.availableFonts);
JSON.stringify(names.map(name => {
  const font = $.NSFont.fontWithNameSize(name, 12);
  return { name, label: ObjC.unwrap(font.displayName), family: ObjC.unwrap(font.familyName) };
}));`;

export function createLocalFontCatalog({ run = execFile, platform = process.platform, now = Date.now } = {}) {
  let cached, expires = 0, pending;
  return async function list({ refresh = false } = {}) {
    if (platform !== "darwin") return { supported: false, fonts: [] };
    if (pending) return pending;
    if (!refresh && cached && now() < expires) return cached;
    pending = (async () => {
      const { stdout } = await run("/usr/bin/osascript", ["-l", "JavaScript", "-e", macFontScript], { timeout: 15000, maxBuffer: 8 * 1024 * 1024, encoding: "utf8" });
      const records = JSON.parse(stdout);
      if (!Array.isArray(records) || records.length > 20000) throw new Error("Invalid installed font catalog.");
      const names = new Map();
      for (const record of records) {
        if (!record || !validRasterFontName(record.name)) continue;
        names.set(record.name, { name: record.name, label: validRasterFontName(record.label) ? record.label : record.name,
          family: validRasterFontName(record.family) ? record.family : record.name });
      }
      if (!names.size) throw new Error("No installed fonts were found.");
      cached = { supported: true, fonts: [...names.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }) || a.name.localeCompare(b.name)) };
      expires = now() + 5 * 60 * 1000;
      return cached;
    })();
    try { return await pending; } finally { pending = null; }
  };
}
