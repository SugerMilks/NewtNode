import assert from "node:assert/strict";
import test from "node:test";

import {
  filmDirectorDurationOptions,
  normalizeFilmDirectorDuration
} from "../src/filmDirectorDurations.js";

test("Film Director stores every whole-second duration supported by HappyWan", () => {
  assert.deepEqual(filmDirectorDurationOptions, Array.from({ length: 44 }, (_, i) => String(i + 2)));
});

test("Film Director duration normalization preserves valid intermediate values", () => {
  assert.equal(normalizeFilmDirectorDuration("7 seconds"), "7");
  assert.equal(normalizeFilmDirectorDuration("19", "12"), "19");
  assert.equal(normalizeFilmDirectorDuration("29 seconds"), "29");
  assert.equal(normalizeFilmDirectorDuration("3", "12"), "3");
  assert.equal(normalizeFilmDirectorDuration("45"), "45");
  assert.equal(normalizeFilmDirectorDuration("46", "12"), "12");
  assert.equal(normalizeFilmDirectorDuration("invalid"), "15");
});
