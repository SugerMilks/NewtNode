import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, stat, utimes, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { createImageThumbnailCache, writeImageThumbnail } from "../server/image-thumbnails.js";

async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), "newtnode-alpha-thumbnail-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const source = path.join(directory, "original.png");
  const pixels = Buffer.from([200, 40, 20, 0, 200, 40, 20, 64, 200, 40, 20, 128, 200, 40, 20, 255]);
  await sharp(pixels, { raw: { width: 4, height: 1, channels: 4 } }).png().toFile(source);
  return { directory, source, pixels };
}

test("preview encoding preserves zero, partial and full alpha without altering PNG or WebP originals", async t => {
  const f = await fixture(t);
  for (const extension of ["png", "webp"]) {
    const source = path.join(f.directory, `source.${extension}`), target = path.join(f.directory, `preview-${extension}.webp`);
    await sharp(f.source).toFormat(extension, { lossless: true }).toFile(source);
    const original = await readFile(source);
    await writeImageThumbnail(source, target);
    const meta = await sharp(await readFile(target)).metadata();
    assert.equal(meta.format, "webp"); assert.equal(meta.hasAlpha, true);
    assert.deepEqual([meta.width, meta.height], [4, 1]);
    const pixels = await sharp(target).ensureAlpha().raw().toBuffer();
    assert.deepEqual([...pixels].filter((_, i) => i % 4 === 3), [0, 64, 128, 255]);
    assert.ok((await readFile(source)).equals(original));
  }
});

test("thumbnails bound both dimensions, preserve aspect ratio, apply orientation and omit metadata", async t => {
  const f = await fixture(t), target = path.join(f.directory, "preview.webp");
  for (const [width, height, expected] of [[1200, 600, [640, 320]], [100, 1800, [36, 640]], [12, 20, [12, 20]]]) {
    await sharp({ create: { width, height, channels: 3, background: "#a0b0c0" } }).jpeg().toFile(f.source);
    await writeImageThumbnail(f.source, target);
    const meta = await sharp(await readFile(target)).metadata();
    assert.deepEqual([meta.width, meta.height], expected); assert.equal(meta.hasAlpha, false);
  }
  await sharp({ create: { width: 120, height: 60, channels: 3, background: "red" } }).jpeg().withMetadata({ orientation: 6 }).toFile(f.source);
  await writeImageThumbnail(f.source, target);
  const meta = await sharp(await readFile(target)).metadata();
  assert.deepEqual([meta.width, meta.height], [60, 120]);
  assert.equal(meta.exif, undefined); assert.equal(meta.orientation, undefined);
});

test("runtime previews bypass old JPEG caches, deduplicate work, persist across restart and refresh changed sources", async t => {
  const f = await fixture(t), sourceUrl = "/uploads/image.png", sourceStats = await stat(f.source);
  const oldKey = createHash("sha256").update(`${sourceUrl}:${sourceStats.size}:${sourceStats.mtimeMs}`).digest("hex").slice(0, 24);
  const oldFile = path.join(f.directory, `${oldKey}-preview.jpg`);
  await writeFile(oldFile, "legacy flattened preview");
  let writes = 0;
  const options = { directory: f.directory, publicPath: "/outputs/thumbnails/runtime", writeThumbnail: async (...args) => { writes++; return writeImageThumbnail(...args); } };
  const cached = createImageThumbnailCache(options);
  const [first, second] = await Promise.all([cached(sourceUrl, f.source), cached(sourceUrl, f.source)]);
  assert.equal(first, second); assert.match(first, /-preview\.webp$/); assert.equal(writes, 1);
  assert.equal(await cached(sourceUrl, f.source), first);
  assert.equal(await createImageThumbnailCache(options)(sourceUrl, f.source), first); assert.equal(writes, 1);
  assert.equal(await readFile(oldFile, "utf8"), "legacy flattened preview");
  const replacement = Buffer.from(f.pixels);
  for (let i = 3; i < replacement.length; i += 4) replacement[i] = 255 - replacement[i];
  await sharp(replacement, { raw: { width: 4, height: 1, channels: 4 } }).png().toFile(f.source);
  const changed = new Date(sourceStats.mtimeMs + 2000); await utimes(f.source, changed, changed);
  const refreshed = await cached(sourceUrl, f.source);
  assert.notEqual(refreshed, first); assert.equal(writes, 2);
  const pixels = await sharp(await readFile(path.join(f.directory, path.basename(refreshed)))).ensureAlpha().raw().toBuffer();
  assert.deepEqual([...pixels].filter((_, i) => i % 4 === 3), [255, 191, 127, 0]);
  assert.ok((await readdir(f.directory)).every(name => !name.includes(".tmp.")));
});

test("failed thumbnail writes clean temporary files and allow a local retry", async t => {
  const f = await fixture(t); let fail = true;
  const cached = createImageThumbnailCache({ directory: f.directory, publicPath: "/outputs/thumbnails/runtime", writeThumbnail: async (source, target) => {
    if (fail) { await writeFile(target, "partial"); throw new Error("write interrupted"); }
    return writeImageThumbnail(source, target);
  } });
  await assert.rejects(cached("/uploads/image.png", f.source), /write interrupted/);
  assert.deepEqual(await readdir(f.directory), ["original.png"]);
  fail = false; const url = await cached("/uploads/image.png", f.source);
  assert.equal((await sharp(path.join(f.directory, path.basename(url))).metadata()).hasAlpha, true);
});
