import { estimatedNodeRect, groupToRect, rectsOverlap } from "./nodeGeometry.js";
import { canvasGridSize } from "./nodeGrid.js";
import { wholeGroupSelection } from "./canvasGroups.js";

// Group membership and wires bind neighboring workflows into rigid units.
// Stop at the opening group's ports so its inputs and outputs can move independently.
function neighboringUnits(graph, fixed) {
  const units = new Map();
  for (const node of graph.nodes) {
    if (!fixed.has(node.id)) units.set(node.id, { nodes: [node], groups: [] });
  }
  function join(a, b) {
    if (!a || !b || a === b) return a || b;
    if (a.nodes.length < b.nodes.length) [a, b] = [b, a];
    for (const node of b.nodes) units.set(node.id, a);
    a.nodes.push(...b.nodes);
    a.groups.push(...b.groups);
    return a;
  }
  const empty = [];
  for (const group of graph.groups) {
    if (group.nodeIds.some(id => fixed.has(id))) continue;
    const unit = group.nodeIds.reduce((unit, id) => join(unit, units.get(id)), null);
    if (unit) unit.groups.push(group);
    else empty.push({ nodes: [], groups: [group] });
  }
  for (const edge of graph.edges) join(units.get(edge.from.nodeId), units.get(edge.to.nodeId));
  return [...new Set(units.values()), ...empty];
}

// Each obstacle rules out an interval of offsets along an axis. Find the first
// clear offset for the entire workflow, without filling the gaps between nodes.
function clearDistance(rects, occupied, horizontal, sign, step) {
  const [start, end, crossStart, crossEnd] = horizontal
    ? ["left", "right", "top", "bottom"] : ["top", "bottom", "left", "right"];
  const blocked = [];
  for (const rect of rects) {
    for (const other of occupied) {
      if (rect[crossStart] >= other[crossEnd] || rect[crossEnd] <= other[crossStart]) continue;
      const min = other[start] - rect[end], max = other[end] - rect[start];
      blocked.push(sign > 0 ? [min, max] : [-max, -min]);
    }
  }
  let distance = 0;
  for (const [min, max] of blocked.sort((a, b) => a[0] - b[0])) {
    if (min >= distance) break;
    if (max > distance) distance = Math.ceil(max / step) * step;
  }
  return sign * distance;
}

function padded(rect, x = 0, y = 0) {
  // Ignore subpixel measurement drift at fractional canvas zoom.
  const gap = canvasGridSize - 0.01;
  return { left: rect.left + x - gap, right: rect.right + x + gap,
    top: rect.top + y - gap, bottom: rect.bottom + y + gap };
}

export function groupExpansionPositions(graph, view, opening, {
  nodeRect = estimatedNodeRect, groupRect = groupToRect, snap = false
} = {}) {
  // Never pull a sibling out of a locked parent to make room for a nested group.
  const members = new Set(opening.nodeIds);
  const fixed = new Set(wholeGroupSelection(view, opening.nodeIds));
  const openingRects = [padded(groupRect(opening))], occupied = [];
  for (const node of graph.nodes) {
    if (!fixed.has(node.id) || view.owner.has(node.id)) continue;
    const obstacles = members.has(node.id) ? openingRects : occupied;
    obstacles.push(padded(nodeRect(node)));
  }
  for (const group of graph.groups) {
    if (group.id === opening.id || view.hiddenGroups.has(group.id) || !group.nodeIds.length || !group.nodeIds.every(id => fixed.has(id))) continue;
    const obstacles = group.nodeIds.every(id => members.has(id)) ? openingRects : occupied;
    obstacles.push(padded(groupRect(group)));
  }
  occupied.push(...openingRects);
  const displaced = [];
  for (const unit of neighboringUnits(graph, fixed)) {
    const rects = [
      ...unit.nodes.filter(node => !view.owner.has(node.id)).map(node => nodeRect(node)),
      ...unit.groups.filter(group => !view.hiddenGroups.has(group.id)).map(group => groupRect(group))
    ];
    const hit = rects.filter(rect => openingRects.some(area => rectsOverlap(area, rect)));
    if (!hit.length) {
      for (const rect of rects) occupied.push(padded(rect));
      continue;
    }
    const left = Math.min(...hit.map(r => r.left)), top = Math.min(...hit.map(r => r.top));
    displaced.push({ unit, rects, left, top });
  }

  const nodes = new Map(), groups = new Map(), moves = [];
  function displace(kind, { id, x, y }, dx, dy) {
    const toX = x + dx, toY = y + dy;
    (kind === "node" ? nodes : groups).set(id, { x: toX, y: toY });
    moves.push({ kind, id, x, y, toX, toY });
  }
  const step = snap ? canvasGridSize : 1;
  // Work outwards from the compact card's anchor, keeping each neighbor on its side.
  displaced.sort((a, b) => a.left + a.top - b.left - b.top);
  for (const { unit, rects, left, top } of displaced) {
    let dx = clearDistance(rects, occupied, true, left < opening.x ? -1 : 1, step);
    let dy = clearDistance(rects, occupied, false, top < opening.y ? -1 : 1, step);
    if (Math.abs(dx) <= Math.abs(dy)) dy = 0;
    else dx = 0;
    for (const node of unit.nodes) displace("node", node, dx, dy);
    for (const group of unit.groups) displace("group", group, dx, dy);
    for (const rect of rects) occupied.push(padded(rect, dx, dy));
  }
  return { nodes, groups, moves };
}

// Restore only whole workflows still parked where this expansion put them.
// A drag, new connection or group membership change must not tear a workflow apart.
export function groupCollapsePositions(graph, view, closing, {
  nodeRect = estimatedNodeRect, groupRect = groupToRect
} = {}) {
  const nodes = new Map(), groups = new Map();
  if (!closing.expansionMoves?.length) return { nodes, groups };
  const saved = new Map(closing.expansionMoves.map(move => [move.kind + ":" + move.id, move]));
  const fixed = new Set(wholeGroupSelection(view, closing.nodeIds));
  const occupied = [], candidates = new Set();
  const visibleRects = unit => [
    ...unit.nodes.filter(node => !view.owner.has(node.id)).map(node => nodeRect(node)),
    ...unit.groups.filter(group => !view.hiddenGroups.has(group.id)).map(group => groupRect(group))
  ];
  occupied.push(...visibleRects({
    nodes: graph.nodes.filter(node => fixed.has(node.id)),
    groups: graph.groups.filter(group => group.nodeIds.some(id => fixed.has(id)))
  }));
  for (const unit of neighboringUnits(graph, fixed)) {
    const rects = visibleRects(unit);
    const moves = [...unit.nodes.map(node => saved.get("node:" + node.id)),
      ...unit.groups.map(group => saved.get("group:" + group.id))];
    const [first] = moves;
    const dx = first && first.x - first.toX, dy = first && first.y - first.toY;
    const parked = [...unit.nodes, ...unit.groups].every(({ x, y }, i) => {
      const move = moves[i];
      return move && x === move.toX && y === move.toY &&
        Math.abs(move.x - x - dx) < 0.01 && Math.abs(move.y - y - dy) < 0.01;
    });
    if (!parked) { occupied.push(...rects); continue; }
    const targets = rects.map(rect => ({ left: rect.left + dx, right: rect.right + dx,
      top: rect.top + dy, bottom: rect.bottom + dy }));
    candidates.add({ rects, targets, moves });
  }

  // Consider returns together. If a spot is taken, its workflow stays parked
  // and can in turn block another return.
  for (const obstacle of occupied) {
    for (const candidate of candidates) {
      if (!candidate.targets.some(target => rectsOverlap(obstacle, target))) continue;
      candidates.delete(candidate);
      occupied.push(...candidate.rects);
    }
  }
  for (const { moves } of candidates) {
    for (const { kind, id, x, y } of moves) (kind === "node" ? nodes : groups).set(id, { x, y });
  }
  return { nodes, groups };
}

export function applyCanvasPositions(items, positions) {
  return items.map(item => {
    const next = positions.get(item.id);
    return !next || (item.x === next.x && item.y === next.y) ? item : { ...item, ...next };
  });
}
