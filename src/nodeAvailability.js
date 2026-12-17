// Connection IDs change on copy and import. A scene choice follows the two
// ports and the source node, not the current image URL or the wire ID.
function matchesInput(input, edge) {
  return input?.nodeId === edge.from.nodeId && input.port === edge.from.port && input.input === edge.to.port;
}

export function sceneInputDisabled(data, edge) {
  return Array.isArray(data?.skillDirectorDisabledInputs) &&
    data.skillDirectorDisabledInputs.some(input => matchesInput(input, edge));
}

export function remapDirectorInputs(data, ids) {
  const remap = state => {
    if (!state) return state;
    const result = { ...state };
    for (const [field, key] of [["skillDirectorDisabledInputs", "nodeId"], ["skillDirectorLockedInputManifest", "sourceId"]]) {
      if (Array.isArray(state[field])) result[field] = state[field].map(entry =>
        ids.has(entry?.[key]) ? { ...entry, [key]: ids.get(entry[key]) } : entry);
    }
    if (Array.isArray(state.skillDirectorRevisionHistory)) {
      result.skillDirectorRevisionHistory = state.skillDirectorRevisionHistory.map(version =>
        version?.snapshot ? { ...version, snapshot: remap(version.snapshot) } : version);
    }
    return result;
  };
  const next = remap(data);
  if (Array.isArray(data.skillDirectorScenes)) {
    next.skillDirectorScenes = data.skillDirectorScenes.map(scene => ({ ...scene, state: remap(scene.state) }));
  }
  return next;
}

export function inputMuted(source, target, edge) {
  return source?.data?.nodeDisabled === true || (target?.type === "skillDirector" && sceneInputDisabled(target.data, edge));
}

export function enabledEdges(nodes, edges) {
  const byId = new Map(nodes.map(node => [node.id, node]));
  return edges.filter(edge => {
    const target = byId.get(edge.to.nodeId);
    return !target?.data?.nodeDisabled && !inputMuted(byId.get(edge.from.nodeId), target, edge);
  });
}
