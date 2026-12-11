export const objectSelectEndpoint = "google/nano-banana-3/dense-perception";
export const objectSelectVersion = 1;
export const objectMapPixelLimit = 9000000;
export const objectCountLimit = 32;

export function objectSelectInput(imageUrl) {
  return { image_url: imageUrl, task: "instance_segmentation", aspect_ratio: "auto", resolution: "2K", thinking_level: "high", sync_mode: false,
    prompt: "Identify distinct visible objects and characters. Return only a pixel-aligned instance segmentation map. Give each whole object or character its own unique, uniform, well-separated bright flat RGB color. Keep disconnected visible pieces of the same object the same color. Use black for background and unassigned pixels. No text, labels, outlines, shading, gradients or reconstruction. Preserve exact framing and object boundaries. Do not subdivide a character into clothing or body parts." };
}

export function objectAt(map, point, width, height) {
  if (!map || !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.y < 0 || point.x >= width || point.y >= height) return 0;
  return map.ids[Math.floor(point.y * map.height / height) * map.width + Math.floor(point.x * map.width / width)] || 0;
}

export function selectObject(ids, id, { shiftKey = false, altKey = false } = {}) {
  if (altKey) return ids.filter(value => value !== id);
  if (shiftKey) return id ? [...new Set([...ids, id])] : ids;
  return id ? [id] : [];
}

export function objectSelectionMask(map, ids, width, height, state) {
  if (!map || !ids.length || width * height > 24000000) throw new Error("Select an object first.");
  const selected = new Set(ids), mask = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    if (selected.has(objectAt(map, { x: x + .5, y: y + .5 }, width, height))) mask[i] = state?.exists && state.enabled ? state.mask[i] : 255;
  }
  if (!mask.some(Boolean)) throw new Error("The selected objects are hidden by the current mask.");
  return mask;
}
