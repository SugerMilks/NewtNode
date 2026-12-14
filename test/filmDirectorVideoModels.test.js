import assert from "node:assert/strict";
import test from "node:test";

import {
  filmDirectorVideoModelOptions,
  normalizeFilmDirectorVideoModel,
  videoModelSupportsFilmDirector
} from "../src/filmDirectorVideoModels.js";
import { videoModelNames } from "../src/modelOptions.js";

test("Film Director exposes every supported video model", () => {
  assert.deepEqual(filmDirectorVideoModelOptions, [
    videoModelNames.seedance25,
    videoModelNames.seedance,
    "HappyWan",
    "HappyWan Prime"
  ]);
  assert.equal(videoModelSupportsFilmDirector("Wan Fun Control"), false);
});

test("Film Director model normalization preserves the connected-model fallback", () => {
  for (const model of ["Unavailable model", "SAM 3 Video"]) {
    assert.equal(normalizeFilmDirectorVideoModel(model), "");
    assert.equal(normalizeFilmDirectorVideoModel(model, "HappyWan"), "HappyWan");
  }
  assert.equal(normalizeFilmDirectorVideoModel("", videoModelNames.seedance25), videoModelNames.seedance25);
  assert.equal(normalizeFilmDirectorVideoModel("", "Unsupported"), "");
});
