export const quickEditMarkerLimit = 12;

export function quickEditMarkerPoint(clientX, clientY, rect) {
  if (!(rect.width > 0 && rect.height > 0)) return null;
  const x = (clientX - rect.left) / rect.width, y = (clientY - rect.top) / rect.height;
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null;
}

export function quickEditPrompt(prompt, markers) {
  const brief = String(prompt).trim();
  if (!brief) throw new Error("Describe the edit you want to make.");
  if (brief.length > 8000) throw new Error("Keep the edit prompt under 8,000 characters.");
  if (!markers.length) return brief;
  const locations = markers.map(marker => `Marker ${marker.id}: ${Math.round(marker.x * 100)}% from the left, ${Math.round(marker.y * 100)}% from the top.`);
  return `${brief}\n\nLOCATION GUIDE ONLY:\nThe numbered dots in image 2 identify locations in the clean original, image 1. They are not masks and do not limit edits to the dots. Interpret references to these marker numbers using the locations below. Preserve the clean image wherever no change is requested. Do not draw the dots, numbers, labels, or other guide graphics in the finished image.\n${locations.join("\n")}`;
}

export function drawQuickEditMarkers(context, markers, width, height, { overlay = false } = {}) {
  if (!overlay) context.clearRect(0, 0, width, height);
  const radius = Math.max(4, Math.min(width, height) * .014);
  context.save();
  context.textAlign = "center"; context.textBaseline = "middle";
  context.font = `bold ${radius * 1.2}px sans-serif`;
  for (const marker of markers) {
    const x = marker.x * width, y = marker.y * height;
    context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = "#e6cf35"; context.fill();
    context.lineWidth = Math.max(1, radius * .12); context.strokeStyle = "#151515"; context.stroke();
    context.fillStyle = "#151515"; context.fillText(String(marker.id), x, y);
  }
  context.restore();
}
