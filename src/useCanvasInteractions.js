import React from "react";

// Cards keep the same event props across renders, but gestures must always see
// the latest selection, viewport, provider settings and undo stack.
export function useCanvasCallbacks(handlers) {
  const latest = React.useRef(handlers);
  React.useLayoutEffect(() => { latest.current = handlers; });
  const [callbacks] = React.useState(() => Object.fromEntries(Object.keys(handlers).map(key =>
    [key, (...args) => latest.current[key](...args)])));
  return callbacks;
}

function sameConnections(left, right) {
  if (left === right) return true;
  if (!left || !right || Object.keys(left).length !== Object.keys(right).length) return false;
  return Object.entries(left).every(([port, wires]) => {
    const previous = right[port];
    return wires.length === previous?.length && wires.every(({ edge, source }, i) => {
      const old = previous[i];
      // A source's coordinates affect the wire, not its published content.
      return edge === old.edge && source.id === old.source.id && source.type === old.source.type &&
        source.data === old.source.data && source.canvasId === old.source.canvasId;
    });
  });
}

// Render only. Share an input lookup per connected workflow, so indirect inputs
// (Batch, Director, etc.) stay current without walking long chains once per card.
// Execution, selection and wire geometry still use the complete live graph.
export function useCanvasCardInputs(incoming) {
  const previous = React.useRef(new Map());
  const next = React.useMemo(() => {
    const result = new Map();
    const links = new Map(Object.keys(incoming).map(id => [id, []]));
    for (const [id, ports] of Object.entries(incoming)) {
      for (const wires of Object.values(ports)) {
        for (const { source } of wires) {
          if (!links.has(source.id)) continue;
          links.get(id).push(source.id);
          links.get(source.id).push(id);
        }
      }
    }
    for (const id of links.keys()) {
      if (result.has(id)) continue;
      const prior = previous.current.get(id);
      const inputs = Object.create(null);
      const connected = new Set([id]);
      let unchanged = Boolean(prior);
      for (const key of connected) {
        inputs[key] = incoming[key];
        if (unchanged && !sameConnections(incoming[key], prior[key])) unchanged = false;
        for (const other of links.get(key)) connected.add(other);
      }
      const snapshot = unchanged && connected.size === Object.keys(prior).length ? prior : inputs;
      for (const key of connected) result.set(key, snapshot);
    }
    return result;
  }, [incoming]);
  React.useLayoutEffect(() => { previous.current = next; }, [next]);
  return next;
}
