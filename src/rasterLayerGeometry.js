export const normalizeLayerRotation = angle => Math.round((((angle % 360 + 540) % 360) - 180) * 1e8) / 1e8;

export function rotateLayerPoint(x, y, degrees) {
  const radians = degrees * Math.PI / 180, cos = Math.cos(radians), sin = Math.sin(radians);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export const rasterLayerTransform = layer => `rotate(${layer.rotation || 0}deg) scale(${layer.flipX ? -1 : 1}, ${layer.flipY ? -1 : 1})`;

export function layerLocalToWorld(point, layer) {
  const p = rotateLayerPoint((point.x - .5) * layer.width * (layer.flipX ? -1 : 1), (point.y - .5) * layer.height * (layer.flipY ? -1 : 1), layer.rotation || 0);
  return { x: p.x + layer.x + layer.width / 2, y: p.y + layer.y + layer.height / 2 };
}

export function layerWorldToLocal(point, layer) {
  const p = rotateLayerPoint(point.x - layer.x - layer.width / 2, point.y - layer.y - layer.height / 2, -(layer.rotation || 0));
  return { x: p.x / layer.width * (layer.flipX ? -1 : 1) + .5, y: p.y / layer.height * (layer.flipY ? -1 : 1) + .5 };
}

export function rotatedLayerBounds(layer) {
  const radians = (layer.rotation || 0) * Math.PI / 180;
  const cos = Math.abs(Math.cos(radians)), sin = Math.abs(Math.sin(radians));
  const width = layer.width * cos + layer.height * sin, height = layer.width * sin + layer.height * cos;
  return { x: layer.x + (layer.width - width) / 2, y: layer.y + (layer.height - height) / 2, width, height };
}

export function rotatedLayerSize(layer) {
  const bounds = rotatedLayerBounds(layer);
  return { width: Math.ceil(bounds.width - 1e-8), height: Math.ceil(bounds.height - 1e-8) };
}
