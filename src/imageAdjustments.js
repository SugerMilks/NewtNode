export const defaultToneAdjustments = { brightness: 0, contrast: 0, saturation: 0 };
export const defaultCurvePoints = [{ x: 0, y: 100 }, { x: 100, y: 0 }];
export const maxCurvePoints = 7;

export function clampCurveNumber(value, min, max) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return min;
  return Math.min(max, Math.max(min, numeric));
}

function normalizeCurvePoint(point) {
  const result = { x: clampCurveNumber(point?.x, 0, 100), y: clampCurveNumber(point?.y, 0, 100) };
  // Store manual handles as offsets so they travel with the anchor.
  for (const key of ["inHandle", "outHandle"]) {
    const handle = point?.[key];
    if (Number.isFinite(handle?.x) && Number.isFinite(handle?.y)) {
      result[key] = { x: clampCurveNumber(handle.x, -100, 100), y: clampCurveNumber(handle.y, -100, 100) };
    }
  }
  return result;
}

export function sortedCurvePoints(points = defaultCurvePoints) {
  const safePoints = Array.isArray(points) && points.length ? points : defaultCurvePoints;
  const normalized = safePoints.map(normalizeCurvePoint).sort((a, b) => a.x - b.x);
  const interior = normalized.filter((point, i) => (
    point.x > 0.5 && point.x < 99.5 && point.x !== normalized[i - 1]?.x
  ));
  return [
    normalized[0].x <= 0.5 ? { ...normalized[0], x: 0 } : { x: 0, y: 100 },
    ...interior.slice(0, maxCurvePoints - 2),
    normalized.at(-1).x >= 99.5 ? { ...normalized.at(-1), x: 100 } : { x: 100, y: 0 }
  ];
}

// Shape-preserving cubic interpolation: both sides share a tangent, even
// when the points are unevenly spaced. Flatten at local extrema.
function autoSlope(previous, point, next) {
  const left = previous && (point.y - previous.y) / (point.x - previous.x);
  const right = next && (next.y - point.y) / (next.x - point.x);
  if (!previous) return right;
  if (!next) return left;
  if (left * right <= 0) return 0;
  const a = next.x - point.x;
  const b = point.x - previous.x;
  return 3 * (a + b) / ((2 * a + b) / left + (a + 2 * b) / right);
}

function controlPoint(point, neighbor, handle, slope) {
  if (!neighbor) return null;
  const span = neighbor.x - point.x;
  if (!handle) return { x: point.x + span / 3, y: point.y + slope * span / 3 };
  // Keep the curve single-valued in X. Shorten, rather than turn, a
  // tangent that hits a neighboring anchor or the top/bottom of the plot.
  const dx = Math.sign(span) * Math.abs(handle.x);
  const dy = handle.y;
  const limitY = dy > 0 ? (100 - point.y) / dy : dy < 0 ? -point.y / dy : 1;
  const scale = Math.min(1, dx ? Math.abs(span / dx) * 0.99 : 1, limitY);
  return { x: point.x + dx * scale, y: point.y + dy * scale };
}

export function curveGeometry(points) {
  return sortedCurvePoints(points).map((point, index, ordered) => {
    const previous = ordered[index - 1];
    const next = ordered[index + 1];
    const slope = autoSlope(previous, point, next);
    return {
      x: point.x, y: point.y,
      left: controlPoint(point, previous, point.inHandle, slope),
      right: controlPoint(point, next, point.outHandle, slope)
    };
  });
}

export function moveCurveHandle(points, index, side, target, independent = false) {
  const result = sortedCurvePoints(points);
  const point = result[index];
  const anchor = curveGeometry(result)[index];
  if (!anchor?.[side]) return result;
  const right = side === "right";
  // Leave space to grab a short, nearly horizontal handle again.
  const direction = right ? 1 : -1;
  const gap = Math.abs(result[index + direction].x - point.x);
  const dy = clampCurveNumber(target.y, 0, 100) - point.y;
  const clearance = Math.min(gap / 3, Math.max(0.2, 7 - Math.abs(dy)));
  const dx = direction * clampCurveNumber(direction * (target.x - point.x), clearance, gap - clearance);
  point[right ? "outHandle" : "inHandle"] = { x: dx, y: dy };
  const other = right ? anchor.left : anchor.right;
  if (other) {
    const offset = { x: other.x - point.x, y: other.y - point.y };
    const ratio = Math.max(1, Math.hypot(offset.x, offset.y)) / Math.hypot(dx, dy);
    point[right ? "inHandle" : "outHandle"] = independent ? offset : { x: -dx * ratio, y: -dy * ratio };
  }
  return result;
}

function cubic(a, b, c, d, t) {
  const u = 1 - t;
  return u * u * u * a + 3 * u * t * (u * b + t * c) + t * t * t * d;
}

export function curveLookup(points = defaultCurvePoints) {
  const anchors = curveGeometry(points);
  const lookup = new Uint8ClampedArray(256);
  let segment = 0;
  for (let input = 0; input < 256; input += 1) {
    const x = input * 100 / 255;
    while (x > anchors[segment + 1].x) segment += 1;
    const start = anchors[segment];
    const end = anchors[segment + 1];
    // Handles change X as well as Y. Solve for the parameter on the exact
    // cubic shown in the editor before mapping the channel value.
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i += 1) {
      const t = (low + high) / 2;
      if (cubic(start.x, start.right.x, end.left.x, end.x, t) < x) low = t;
      else high = t;
    }
    const t = x === start.x ? 0 : x === end.x ? 1 : (low + high) / 2;
    const y = cubic(start.y, start.right.y, end.left.y, end.y, t);
    lookup[input] = Math.round((100 - y) * 255 / 100);
  }
  return lookup;
}

export function applyCurveToImageData(context, width, height, points = defaultCurvePoints) {
  const imageData = context.getImageData(0, 0, width, height);
  const lookup = curveLookup(points);
  for (let index = 0; index < imageData.data.length; index += 4) {
    imageData.data[index] = lookup[imageData.data[index]];
    imageData.data[index + 1] = lookup[imageData.data[index + 1]];
    imageData.data[index + 2] = lookup[imageData.data[index + 2]];
  }
  context.putImageData(imageData, 0, 0);
}

export function normalizedToneAdjustments(adjustments = defaultToneAdjustments) {
  const normalize = (value) => Number.isFinite(Number(value)) ? Math.round(clampCurveNumber(value, -100, 100)) : 0;
  return {
    brightness: normalize(adjustments?.brightness),
    contrast: normalize(adjustments?.contrast),
    saturation: normalize(adjustments?.saturation)
  };
}

function applyToneAdjustmentsToImageData(context, width, height, adjustments = defaultToneAdjustments) {
  const { brightness, contrast, saturation } = normalizedToneAdjustments(adjustments);
  const imageData = context.getImageData(0, 0, width, height);
  const brightnessOffset = brightness * 2.55;
  const contrastValue = contrast * 2.55;
  const contrastFactor = (259 * (contrastValue + 255)) / (255 * (259 - contrastValue));
  const saturationFactor = 1 + saturation / 100;
  for (let index = 0; index < imageData.data.length; index += 4) {
    let red = contrastFactor * (imageData.data[index] - 128) + 128 + brightnessOffset;
    let green = contrastFactor * (imageData.data[index + 1] - 128) + 128 + brightnessOffset;
    let blue = contrastFactor * (imageData.data[index + 2] - 128) + 128 + brightnessOffset;
    const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
    red = luminance + (red - luminance) * saturationFactor;
    green = luminance + (green - luminance) * saturationFactor;
    blue = luminance + (blue - luminance) * saturationFactor;
    imageData.data[index] = clampCurveNumber(red, 0, 255);
    imageData.data[index + 1] = clampCurveNumber(green, 0, 255);
    imageData.data[index + 2] = clampCurveNumber(blue, 0, 255);
  }
  context.putImageData(imageData, 0, 0);
}

export function applyImageAdjustmentsToCanvas(context, width, height, adjustments = defaultToneAdjustments, points = defaultCurvePoints) {
  applyToneAdjustmentsToImageData(context, width, height, adjustments);
  applyCurveToImageData(context, width, height, points);
}
