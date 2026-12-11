import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, rename, rm, stat } from "node:fs/promises";
import sharp from "sharp";

export async function writeImageThumbnail(sourcePath, targetPath) {
  if ((await stat(sourcePath)).size > 200 * 1024 * 1024) throw new Error("Image previews support files up to 200 MB.");
  // Buffers avoid libvips reusing stale file pixels when a source is replaced in place.
  return sharp(await readFile(sourcePath), { limitInputPixels: 128000000, pages: 1 })
    .rotate()
    .resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80, alphaQuality: 100 })
    .toFile(targetPath);
}

export function createImageThumbnailCache({ directory, publicPath, writeThumbnail = writeImageThumbnail }) {
  const jobs = new Map();
  return async (sourceUrl, sourcePath) => {
    const sourceStats = await stat(sourcePath);
    // New format/version prevents reuse of old previews with flattened transparency.
    const cacheKey = createHash("sha256").update(`alpha-v1:${sourceUrl}:${sourceStats.size}:${sourceStats.mtimeMs}`).digest("hex").slice(0, 24);
    const fileName = `${cacheKey}-preview.webp`;
    const targetPath = path.join(directory, fileName);
    const targetUrl = `${publicPath}/${fileName}`;
    if (existsSync(targetPath)) return targetUrl;
    if (jobs.has(targetPath)) return jobs.get(targetPath);
    const job = (async () => {
      const temporaryPath = `${targetPath}.${randomUUID()}.tmp.webp`;
      try {
        await writeThumbnail(sourcePath, temporaryPath);
        await rename(temporaryPath, targetPath);
        return targetUrl;
      } catch (error) {
        await rm(temporaryPath, { force: true }).catch(() => {});
        throw error;
      }
    })().finally(() => jobs.delete(targetPath));
    jobs.set(targetPath, job);
    return job;
  };
}
