import { managedLayerUrl } from "./imageLayers.js";
import { rasterSourceAppearance } from "./rasterLayerAdjustments.js";
import { sameRasterLayers } from "./rasterLayerSelection.js";

export const objectMoveEndpoint = "google/nano-banana-3/edit";
export const objectMoveIds = request => request.objectIds ?? [request.objectId];
export const objectMoveSource = layer => ({ sourceUrl: layer.url, sourceAppearance: rasterSourceAppearance(layer),
  ...(layer.maskUrl ? { maskUrl: layer.maskUrl, maskEnabled: layer.maskEnabled !== false } : {}) });

export function objectMoveBounds(map, ids, width, height) {
  const selected = new Set(Array.isArray(ids) ? ids : [ids]);
  let left = map.width, top = map.height, right = 0, bottom = 0;
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (selected.has(map.ids[y * map.width + x])) {
    left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
  }
  if (right <= left || bottom <= top) throw new Error("Choose a visible object.");
  return { left: Math.floor(left * width / map.width), top: Math.floor(top * height / map.height), right: Math.ceil(right * width / map.width), bottom: Math.ceil(bottom * height / map.height) };
}

export function clampObjectMove(bounds, dx, dy, width, height, constrain = false) {
  if (constrain) Math.abs(dx) >= Math.abs(dy) ? dy = 0 : dx = 0;
  return { dx: Math.round(Math.max(-bounds.left, Math.min(width - bounds.right, dx))), dy: Math.round(Math.max(-bounds.top, Math.min(height - bounds.bottom, dy))) };
}

export function objectMovePrompt({ width, height, bounds, dx, dy, transparent, count = 1 }) {
  const box = b => `[${b.left}, ${b.top}, ${b.right}, ${b.bottom}]`;
  const destination = { left: bounds.left + dx, top: bounds.top + dy, right: bounds.right + dx, bottom: bounds.bottom + dy };
  const subject = count === 1 ? "subject" : "selected group";
  return [
    count === 1 ? "Relocate exactly one selected object or character within the first image and deliver one seamless finished image." : `Relocate exactly ${count} selected objects or characters together within the first image and deliver one seamless finished image. Move EVERY selected member by the same translation, preserving their relative spacing, scale, poses, overlaps and arrangement. Do not merge them into one object or move unselected objects between them.`,
    `REFERENCE 1 is the clean base image to edit. REFERENCE 2 is ONLY a placement guide: CYAN marks the original ${subject} and MAGENTA marks its destination. REFERENCE 3 is ONLY the selected ${count === 1 ? "object's" : "objects' combined"} identity/appearance cutout. Never print guide colors, marks, borders, cutout backgrounds or labels in the finished image.`,
    `The base image is ${width} by ${height} pixels. Coordinates use a top-left origin. Move the ${subject} from bounds ${box(bounds)} to bounds ${box(destination)}, translating ${dx} pixels horizontally and ${dy} pixels vertically. Preserve apparent sizes and poses; do not move the camera, zoom or crop.`,
    `Keep each selected object's identity, face, clothing, materials, fine details and original artistic style. Place the ${subject} naturally at the destination, with correct occlusion and contact with the receiving surfaces.`,
    `Completely remove the ${subject} from its OLD position, along with its old cast shadows, contact shadows and subject-specific reflections. Reconstruct the newly exposed background and any surfaces or objects it obscured, matching the surrounding texture, geometry and lighting. Leave no duplicate, ghost, silhouette, seam or residual shadow.`,
    `Rebuild every moved object's cast and contact shadows at its NEW position. Match scene light direction, shadow softness, perspective, surface geometry, grounding and ambient occlusion. Update subject-specific reflections when physically appropriate. Adjust each moved object's own shading to integrate it naturally. Do not leave shadows at the old position or merely paste the cutout.`,
    `Preserve all unrelated subjects, objects, text, composition, color grade and details. Only change the moved ${subject} and the areas necessary for background repair, shadows, reflections and natural compositing.`,
    transparent ? "The base has transparency. Preserve genuine transparent empty space outside the scene content; do not add a background, checkerboard, matte or border. Permit the moved object and its shadows to occupy previously transparent pixels." : "Keep the complete opaque scene background. Do not introduce transparent holes."
  ].join("\n\n");
}

export function applyObjectMove(layers, target, result) {
  const current = layers.find(layer => layer.id === target.id);
  if (!current || current.locked || !sameRasterLayers([current], [target])) throw new Error("This layer changed. Reopen Move Object; the generated result remains in History.");
  if (!managedLayerUrl(result?.url) || result.alphaUrl !== result.url || JSON.stringify(result.source) !== JSON.stringify(objectMoveSource(target))) throw new Error("The move does not match this layer. The original is unchanged.");
  return layers.map(layer => {
    if (layer.id !== target.id) return layer;
    // Appearance and any enabled mask were baked into the model's source. Do not apply them twice or clip the destination with the old mask.
    const { adjustments, text, maskUrl, maskEnabled, ...original } = layer;
    return { ...original, url: result.url };
  });
}
