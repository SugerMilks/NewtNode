import { filmDirectorApproachDirective, normalizeFilmDirectorApproach } from "./filmDirectorApproaches.js";

export const filmDirectorStyleDirectionMaxChars = 900;

// Ready-to-use direction for an explicitly locked blank, not instructions to the planner.
const defaultStyleDirections = {
  cinematic: "Use a cinematic live-action look with soft prime-lens detail and motivated light. Keep skin tones natural, contrast gentle and colors slightly muted. Add subtle halation, fine 35mm grain and atmospheric depth.",
  vintage: "Use a soft 8mm film finish with warm, muted color and low contrast. Let highlights bloom into the surrounding tones. Keep visible grain, slight flicker and imperfect focus consistent throughout.",
  animation: "Use one polished animation medium throughout. Keep silhouettes clear, colors clean and shadow shapes deliberate. Preserve consistent proportions, expressive poses and a unified finish across characters and backgrounds.",
  "stop-motion": "Use handcrafted miniature sets and tactile figures with visible surface detail. Shape the forms with practical light and soft contact shadows. Preserve the handmade finish and expressive stepped poses.",
  commercial: "Use polished commercial photography with precise highlights and sculpted shadows. Keep product colors accurate and material detail crisp. Maintain a clean, controlled finish across the scene.",
  "music-video": "Use a bold performance-driven look with a cohesive palette and sculpted light. Separate performers from their surroundings with controlled contrast. Keep the visual finish consistent between performance and narrative moments.",
  montage: "Tie the vignettes together with a consistent palette, contrast curve and surface texture. Motivate the lighting in each setting. Preserve a recognizable visual finish across changes of time and place."
};

export function filmDirectorDefaultStyleDirection(approach) {
  return defaultStyleDirections[normalizeFilmDirectorApproach(approach)];
}

export function filmDirectorStyleDirectionDirective(approach = "cinematic") {
  if (normalizeFilmDirectorApproach(approach) !== "cinematic") {
    return [
      `Style Direction must be a focused production brief of 3-6 concise sentences and no more than ${filmDirectorStyleDirectionMaxChars} characters.`,
      filmDirectorApproachDirective(approach),
      "Describe the visible treatment and emotional/performance tone: medium, palette, lighting, contrast, texture and image finish. Keep direction literal and production-ready.",
      "Do not include camera movement or placement, shot-by-shot framing, blocking, action choreography, plot summary, editorial instructions, metaphor, or poetic non-literal direction. Those belong in Camera Direction, Scene Overview, or the Shot List."
    ].join(" ");
  }
  return [
    `Style Direction must be a focused production brief of 3-6 concise sentences and no more than ${filmDirectorStyleDirectionMaxChars} characters.`,
    "Describe the visible cinematic look and emotional tone: capture medium, color palette and grade, lighting quality, contrast and exposure, texture, atmosphere, image finish, and grounded performance texture.",
    "Cinema-camera and lens language is welcome when it defines the visual treatment, including prime-lens softness, depth of field, bloom, halation, grain, haze, and lens-edge character.",
    "For cinematic live-action material, use concrete language in this family when appropriate: High-end cinematic scene, shot on cinema camera, soft prime lens. Based off of a 24fps film. Atmospheric visuals with subtle halation. Realistic low contrast and muted color grade. Shallow depth of field, gentle lens bloom, 35mm film grain, realistic lens edge distortions, atmospheric haze, classic film look.",
    "Adapt that language to the selected style and scene rather than repeating it mechanically.",
    "Do not include camera movement or placement, shot-by-shot framing, blocking, action choreography, plot summary, editorial instructions, metaphor, or poetic non-literal direction. Those belong in Camera Direction, Scene Overview, or the Shot List."
  ].join(" ");
}

export function compactFilmDirectorStyleDirection(value = "") {
  const source = String(value || "")
    .replace(/^STYLE_DIRECTION:\s*/i, "")
    .replace(/^Style Direction:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (source.length <= filmDirectorStyleDirectionMaxChars) return source;

  const clipped = source.slice(0, filmDirectorStyleDirectionMaxChars);
  const sentenceBoundary = Math.max(
    clipped.lastIndexOf(". "),
    clipped.lastIndexOf("! "),
    clipped.lastIndexOf("? ")
  );
  const wordBoundary = clipped.lastIndexOf(" ");
  const boundary = sentenceBoundary >= filmDirectorStyleDirectionMaxChars * 0.55
    ? sentenceBoundary + 1
    : wordBoundary;
  return clipped.slice(0, boundary > 0 ? boundary : clipped.length).trim();
}
