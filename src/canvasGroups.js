// A collapsed group is a canvas view. Its handles still belong to the real nodes.
export function groupPortMatches(a, b) {
  return a.nodeId === b.nodeId && a.port === b.port && a.side === b.side;
}

export function groupOptions(group, nodeIds) {
  const members = new Set(nodeIds);
  const expansionMoves = [];
  if (members.size && !group.collapsed && Array.isArray(group.expansionMoves)) {
    for (const move of group.expansionMoves) {
      if (!["node", "group"].includes(move?.kind) || typeof move.id !== "string" || !move.id) continue;
      const { kind, id, x, y, toX, toY } = move;
      if ([x, y, toX, toY].every(Number.isFinite)) expansionMoves.push({ kind, id, x, y, toX, toY });
    }
  }
  const exposedPorts = [];
  for (const ref of Array.isArray(group.exposedPorts) ? group.exposedPorts : []) {
    if (members.has(ref?.nodeId) && typeof ref.port === "string" && ref.port &&
        ["input", "output"].includes(ref.side) && !exposedPorts.some(p => groupPortMatches(p, ref))) {
      exposedPorts.push({ nodeId: ref.nodeId, port: ref.port, side: ref.side });
    }
  }
  return {
    ...(members.size && group.collapsed === true ? { collapsed: true } : {}),
    ...(members.size && group.locked === true ? { locked: true } : {}),
    ...(expansionMoves.length ? { expansionMoves } : {}),
    ...(exposedPorts.length ? { exposedPorts } : {})
  };
}

export function remapGroupPorts(group, idMap) {
  // Copies and imports do not own the original canvas's parked neighbors.
  const options = group.expansionMoves ? { expansionMoves: undefined } : {};
  if (group.exposedPorts) options.exposedPorts = group.exposedPorts.filter(ref => idMap.has(ref.nodeId))
    .map(ref => ({ ...ref, nodeId: idMap.get(ref.nodeId) }));
  return options;
}

export function groupPortChoices(groups, ref) {
  const containing = groups.filter(group => group.nodeIds.includes(ref.nodeId));
  if (containing.some(group => group.locked)) return [];
  return containing
    .map(group => ({ id: group.id, name: group.name, exposed: group.exposedPorts?.some(p => groupPortMatches(p, ref)) || false }));
}

export function canCollapseGroup(group, groups) {
  if (!group.nodeIds.length) return false;
  const members = new Set(group.nodeIds);
  // A wire endpoint must never be owned by two overlapping compact cards.
  return groups.every(other => other.id === group.id || !other.collapsed ||
    !other.nodeIds.some(id => members.has(id)) ||
    (other.nodeIds.length < members.size && other.nodeIds.every(id => members.has(id))));
}

export function canvasGroupView({ nodes, edges, groups }, getPort) {
  const owner = new Map(), cards = new Map(), hiddenGroups = new Set();
  const lockedGroups = groups.filter(group => group.locked);
  const lockedIds = new Set(lockedGroups.flatMap(group => group.nodeIds));
  const view = { owner, cards, hiddenGroups, edges, lockedGroups, lockedIds };
  const compact = groups.filter(g => g.collapsed && g.nodeIds.length).sort((a, b) => b.nodeIds.length - a.nodeIds.length);
  if (!compact.length) return view;
  const byId = new Map(nodes.map(n => [n.id, n]));
  for (const group of compact) {
    if (group.nodeIds.some(id => owner.has(id))) continue;
    const members = group.nodeIds.map(id => byId.get(id)).filter(Boolean);
    if (!members.length) continue;
    const card = { group, members, input: [], output: [], connected: new Set(), internalEdges: [] };
    cards.set(group.id, card);
    for (const member of members) owner.set(member.id, card);
  }
  for (const group of groups) {
    if (!cards.has(group.id) && group.nodeIds.length && group.nodeIds.every(id => owner.has(id))) hiddenGroups.add(group.id);
  }
  function add(card, ref, side, edge) {
    const node = byId.get(ref.nodeId);
    if (!node || owner.get(ref.nodeId) !== card) return;
    const key = node.id + ":" + ref.port;
    if (edge) card.connected.add(key);
    if (card[side].some(item => item.key === key)) return;
    const port = getPort(node, ref.port, side);
    if (!port && !edge) return;
    // Older files may have a retired port. Anchor its wire but never offer a new connection.
    const definition = port || { id: ref.port, label: ref.port, color: edge.color, disabled: true };
    const label = definition.label || definition.id;
    const title = node.data.title || node.type;
    card[side].push({ node, key, port: definition, label, title });
  }
  const visibleEdges = edges.filter(edge => {
    const from = owner.get(edge.from.nodeId), to = owner.get(edge.to.nodeId);
    if (from && from === to) { from.internalEdges.push(edge); return false; }
    if (from) add(from, edge.from, "output", edge);
    if (to) add(to, edge.to, "input", edge);
    return true;
  });
  for (const card of cards.values()) {
    for (const ref of card.group.exposedPorts || []) add(card, ref, ref.side);
    for (const side of ["input", "output"]) {
      const list = card[side];
      list.sort((a, b) => card.members.indexOf(a.node) - card.members.indexOf(b.node) || a.port.id.localeCompare(b.port.id));
      for (const item of list) {
        const peers = list.filter(p => p.label === item.label && p.title === item.title);
        item.caption = item.title + (peers.length > 1 ? " " + (peers.indexOf(item) + 1) : "");
      }
    }
  }
  return { ...view, edges: visibleEdges };
}

// A marquee or overlapping backdrop must never pull a locked member out on its own.
export function wholeGroupSelection(view, nodeIds) {
  const ids = new Set(nodeIds);
  const units = [...view.lockedGroups, ...Array.from(view.cards.values(), card => card.group)];
  let previousSize;
  do {
    previousSize = ids.size;
    for (const group of units) {
      if (group.nodeIds.some(id => ids.has(id))) group.nodeIds.forEach(id => ids.add(id));
    }
  } while (ids.size !== previousSize);
  return [...ids];
}

// Selection keeps the real member IDs for moving and copying groups as a unit.
export function hasMultipleCanvasItems(view, nodeIds) {
  if (nodeIds.length < 2) return false;
  if (view.lockedGroups.some(group => nodeIds.every(id => group.nodeIds.includes(id)))) return false;
  const firstCard = view.owner.get(nodeIds[0]);
  return !firstCard || nodeIds.some(id => view.owner.get(id) !== firstCard);
}

export function lockedGroupConnection(view, from, to) {
  return view.lockedGroups?.some(group => group.nodeIds.includes(from.nodeId) && group.nodeIds.includes(to.nodeId));
}

export function groupConnectionError(view, edges, from, to, replacesInput) {
  if (lockedGroupConnection(view, from, to)) return "Unlock the group to change internal connections.";
  if (view.lockedIds?.has(to.nodeId)) {
    if (!view.owner.has(to.nodeId)) return "Unlock the group before editing its inputs.";
    if (replacesInput(to) && edges.some(edge => edge.to.nodeId === to.nodeId && edge.to.port === to.port && lockedGroupConnection(view, edge.from, to))) {
      return "Unlock the group before replacing an internal input.";
    }
  }
  const card = view.owner.get(to.nodeId);
  if (!card) return "";
  if (card === view.owner.get(from.nodeId)) return "Expand the group to change internal connections.";
  if (replacesInput(to) && edges.some(edge => edge.to.nodeId === to.nodeId && edge.to.port === to.port && view.owner.get(edge.from.nodeId) === card)) {
    return "Expand the group before replacing an internal input.";
  }
  return "";
}

export function groupStatus(members, working) {
  const pending = [], failures = [];
  for (const node of members) {
    const name = node.data.title || node.type;
    if (working(node) || node.data.assistantBusy) pending.push(name);
    if (node.data.status === "error" || node.data.error || node.data.storyboardFrames?.some(frame => frame.status === "error")) failures.push(name);
  }
  return { pending, failures };
}
