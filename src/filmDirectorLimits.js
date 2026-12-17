export const filmDirectorMaximumShotCount = 25;

// NewtNode assembly budgets, not promises about a particular provider's API.
export function filmDirectorPromptLimits(videoModel) {
  if (videoModel === "Seedance 2.5") return { target: 7000, maximum: 12000 };
  if (videoModel?.startsWith("HappyWan")) return { target: 18000, maximum: 18000 };
  return { target: 7000, maximum: 7000 };
}

export function filmDirectorPromptWarning(videoModel, prompt = "") {
  const { target, maximum } = filmDirectorPromptLimits(videoModel);
  if (target === maximum || prompt.length <= target) return "";
  return `Long prompt (${prompt.length.toLocaleString("en-US")} characters). Seedance may miss details. Shorten repeated camera or continuity notes for a tighter result.`;
}

export function filmDirectorCutLimit(durationSeconds = "15") {
  const duration = Number.parseInt(String(durationSeconds || ""), 10);
  const safeDuration = Number.isInteger(duration) && duration > 0 ? duration : 15;
  return Math.min(filmDirectorMaximumShotCount, safeDuration);
}
