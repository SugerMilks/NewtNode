import { videoDefaultModel, videoModelOptions } from "./modelOptions.js";
import { isKling4Model } from "./kling4.js";
import { isHappyWanModel, happyWanResolutionOptions } from "./happyWan.js";

export function videoModelSupportsFilmDirector(model = "") {
  const normalized = String(model || "").toLowerCase();
  const isSeedance = normalized.includes("seedance");
  const isKlingO3 = normalized.includes("kling") && (normalized.includes("o3") || normalized.includes("03"));
  const isMiniMaxH3 = normalized.includes("minimax") && normalized.includes("h3");
  return isSeedance || isKlingO3 || isKling4Model(model) || isMiniMaxH3 || isHappyWanModel(model);
}

export const filmDirectorVideoModelOptions = videoModelOptions.filter(videoModelSupportsFilmDirector);

export function normalizeFilmDirectorVideoModel(value = "", fallback = "") {
  if (filmDirectorVideoModelOptions.includes(value)) return value;
  if (filmDirectorVideoModelOptions.includes(fallback)) return fallback;
  return "";
}

export const defaultFilmDirectorVideoModel = videoDefaultModel;

export function validateFilmDirectorModelSettings({ videoModel = "", durationSeconds = "15", resolution = "720p" } = {}) {
  const happyWan = isHappyWanModel(videoModel);
  const seconds = Number(durationSeconds);
  const min = happyWan ? 2 : 4;
  const max = happyWan ? 45 : 30;
  const label = videoModel || "the selected video model";
  if (!Number.isInteger(seconds) || seconds < min || seconds > max) {
    throw Object.assign(new Error(`Director: ${label} needs a whole-second duration from ${min} to ${max}. Update Duration in Scene Setup. Existing work has been preserved.`), { status: 400 });
  }
  if (happyWan && !happyWanResolutionOptions.includes(String(resolution).trim().toLowerCase())) {
    throw Object.assign(new Error(`Director: ${label} supports 480p, 720p or 1080p, not ${resolution}. Update Resolution in Scene Setup. Existing work has been preserved.`), { status: 400 });
  }
}
