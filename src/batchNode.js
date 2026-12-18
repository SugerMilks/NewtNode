import { enabledEdges } from "./nodeAvailability.js";
import { isRunnableNode } from "./nodeRunner.js";

const kinds = ["prompt", "image", "video", "audio", "character", "style", "camera", "transfer", "director"];

export function normalizeBatchSlots(slots) {
  const seen = new Set();
  return (Array.isArray(slots) ? slots : []).filter(slot => {
    if (!kinds.includes(slot?.kind) || typeof slot.id !== "string" || !/^batchIn\d+$/.test(slot.id) || seen.has(slot.id)) return false;
    seen.add(slot.id);
    return true;
  }).map(({ id, kind }) => ({ id, kind }));
}

export function batchLanes(slots) {
  return [...new Set(slots.map(slot => slot.kind))].map(kind => ({
    id: kind + "Out", kind, slots: slots.filter(slot => slot.kind === kind)
  }));
}

// Slots identify ports, not nodes. Normal graph edges keep the sources live across copies and undo.
export function createBatchInputs(id, selected, outputs, kindForPort, colors) {
  const slots = [], edges = [];
  for (const source of selected) {
    const ports = outputs(source).filter(port => !port.disabled && source.type !== "batch"
      && (source.type !== "storyboard" || port.id.startsWith("frameOut:"))
      && (source.type !== "autoAspect" || port.id.startsWith("aspectOut:")));
    const start = slots.length;
    for (const port of ports) {
      const kind = kindForPort(source, port.id, "output");
      if (!kinds.includes(kind)) continue;
      const slot = { id: "batchIn" + slots.length, kind };
      slots.push(slot);
      edges.push({ id: id + "-" + slot.id, from: { nodeId: source.id, port: port.id }, to: { nodeId: id, port: slot.id }, color: colors[kind] });
    }
    if (start === slots.length) return { issue: (source.data.title || source.type) + " has no available Batch output." };
  }
  return { slots: batchLanes(slots).flatMap(lane => lane.slots), edges };
}

export function moveBatchSlot(slots, from, to) {
  const start = slots.findIndex(slot => slot.id === from);
  const end = slots.findIndex(slot => slot.id === to);
  if (start < 0 || end < 0 || start === end || slots[start].kind !== slots[end].kind) return slots;
  const kind = slots[start].kind;
  const lane = slots.filter(slot => slot.kind === kind);
  const target = lane.indexOf(slots[end]);
  lane.splice(lane.indexOf(slots[start]), 1);
  lane.splice(target, 0, slots[start]);
  let index = 0;
  return slots.map(slot => slot.kind === kind ? lane[index++] : slot);
}

export function hasBatchInputs(incoming) {
  return Object.values(incoming || {}).some(items => items.some(item => item.source.type === "batch"));
}

// Several slots can expose different outputs of the same runnable node.
export function batchRunSources(slots, incoming) {
  const sources = new Map();
  for (const slot of slots) {
    const source = incoming[slot.id]?.[0]?.source;
    if (source && isRunnableNode(source) && !sources.has(source.id)) sources.set(source.id, source);
  }
  return [...sources.values()];
}

// Preview reads one lane, not a generation plan. A missing or muted row must
// not hide completed results from other rows or pull in unrelated lanes.
export function batchPreviewSources(batch, port, inputs, resolve) {
  const lane = batchLanes(batch.data.batchSlots).find(item => item.id === port);
  if (!lane) return [];
  const id = `${batch.id}:${port}`;
  const kind = lane.kind === "transfer" ? "Mood Board" : lane.kind[0].toUpperCase() + lane.kind.slice(1);
  const label = `${batch.data.title || "Batch"} / ${kind}`;
  const items = [], timelines = [];
  for (const [row, slot] of lane.slots.entries()) {
    const wire = inputs?.[slot.id]?.[0];
    if (!wire || wire.source.type === "batch") continue;
    const { data } = wire.source;
    if (["character", "transfer"].includes(lane.kind) && !(data.locked && data.activated)) continue;
    const group = resolve(wire);
    if (!group) continue;
    // A live editor timeline uses its own monitor rather than a media URL.
    if (group.editorTimeline) {
      timelines.push({ ...group, id: id + ":" + slot.id, label: `${label} / ${row + 1}. ${data.title || group.label}` });
      continue;
    }
    for (const [index, item] of group.items.entries()) {
      const name = item.model || data.model || data.title || group.label;
      const caption = `${row + 1}. ${name}${group.items.length > 1 ? " / " + (index + 1) : ""}`;
      items.push({ ...item, batchSlotId: slot.id, label: caption, comparisonLabel: caption });
    }
  }
  if (!items.length && timelines.length) return timelines;
  return [{ id, sourceNodeId: batch.id, sourceNodeType: "batch", sourcePort: port, label, type: items[0]?.type, items }, ...timelines];
}

export function batchPlan(incoming, byNode) {
  const lanes = new Map();
  const invalid = issue => ({ issue, count: 0, rows: [] });
  for (const [port, items] of Object.entries(incoming)) {
    const batches = items.filter(item => item.source.type === "batch");
    if (batches.length > 1) return invalid("Connect only one Batch output per input.");
    if (batches.length && items.length > 1 && ["startFrameIn", "endFrameIn", "directorIn", "audioIn"].includes(port)) {
      return invalid("Disconnect the other source on this input to run Batch.");
    }
    for (const item of batches) {
      const { source, edge } = item;
      const lane = batchLanes(source.data.batchSlots).find(l => l.id === edge.from.port);
      if (!lane) return invalid("Reconnect the missing Batch output.");
      const rows = [];
      for (const slot of lane.slots) {
        if (byNode[source.id]?.mutedInputs?.some(({ edge }) => edge.to.port === slot.id)) {
          rows.push(null);
          continue;
        }
        const wires = byNode[source.id]?.[slot.id];
        if (wires?.length !== 1) return invalid("Reconnect or remove the missing Batch input in row " + (rows.length + 1) + ".");
        const wire = wires[0];
        if (wire.source.id === edge.to.nodeId || wire.source.type === "batch") return invalid("A Batch cannot feed a model back into itself.");
        rows.push({ source: wire.source, edge: { ...wire.edge, to: edge.to }, batchKind: lane.kind });
      }
      lanes.set(item, rows);
    }
  }
  if (!lanes.size) return null;
  const lengths = [...lanes.values()].map(rows => rows.length);
  const count = Math.max(...lengths);
  if (lengths.some(n => n !== 1 && n !== count)) return invalid("Match Batch counts or use a single shared input (" + lengths.join(", ") + ").");
  // Zip by position, broadcasting a single item. Keep other connected references in their original order.
  const rows = [];
  for (let index = 0; index < count; index++) {
    const row = new Map([...lanes].map(([item, values]) => [item, values[values.length === 1 ? 0 : index]]));
    if ([...row.values()].includes(null)) continue;
    rows.push(Object.fromEntries(Object.entries(incoming).map(([port, items]) => [port, items.map(item => row.get(item) || item)])));
  }
  return rows.length ? { count: rows.length, rows, issue: "" } : invalid("Enable at least one complete Batch row.");
}

// Run All schedules runnable nodes only. Bridge the used lanes without running the Batch itself.
export function batchDependencyEdges(nodes, edges) {
  edges = enabledEdges(nodes, edges);
  const batches = new Map(nodes.filter(n => n.type === "batch").map(n => [n.id, batchLanes(n.data.batchSlots)]));
  if (!batches.size) return edges;
  const bridged = [];
  for (const edge of edges) {
    const lane = batches.get(edge.from.nodeId)?.find(l => l.id === edge.from.port);
    if (!lane) continue;
    const ports = new Set(lane.slots.map(slot => slot.id));
    for (const input of edges) {
      if (input.to.nodeId === edge.from.nodeId && ports.has(input.to.port)) bridged.push({ ...input, to: edge.to });
    }
  }
  return [...edges, ...bridged];
}

export async function runBatchRows(plan, prepare, publish) {
  if (plan.issue) throw new Error(plan.issue);
  // Prepare every row before the first billable call. Never retry or advance past an uncertain request.
  const jobs = [];
  for (const [index, row] of plan.rows.entries()) {
    try { jobs.push(await prepare(row, index)); }
    catch (error) { throw new Error("Batch row " + (index + 1) + ": " + error.message); }
  }
  const results = [];
  for (const [index, job] of jobs.entries()) {
    try {
      const output = await job();
      const items = Array.isArray(output) ? output : [output];
      if (!items.length || items.some(item => !item?.url)) throw new Error("No output received.");
      results.push(...items);
      publish(results, index + 1);
    } catch (error) {
      throw new Error("Batch stopped at row " + (index + 1) + " of " + jobs.length + ". " + error.message);
    }
  }
}
