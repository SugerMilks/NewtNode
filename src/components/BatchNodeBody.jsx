import React from "react";
import { GripVertical, Play, X } from "lucide-react";
import { batchRunSources, moveBatchSlot } from "../batchNode.js";
import { nodeTypeLabel } from "../nodeRegistry.js";
import { nodeIsWorking } from "../projectCanvases.js";
import { PortHandle } from "./NodePorts.jsx";

export function BatchNodeBody({ node, incoming, inputs, outputs, sourcePort, onRun, onUpdate, onUndoSnapshot, ...ports }) {
  const [drag, setDrag] = React.useState(null);
  const [pending, setPending] = React.useState(false);
  const slots = node.data.batchSlots;
  const sources = batchRunSources(slots, incoming);
  const busy = pending || sources.some(source => nodeIsWorking(source) || source.data.outpaintBusy || source.data.status === "exporting");
  const runAll = async () => {
    if (busy || !sources.length) return;
    setPending(true);
    try {
      await onRun(node, "batch-run-all");
    } finally {
      setPending(false);
    }
  };
  const commit = next => {
    if (pending || next === slots) return;
    onUndoSnapshot();
    onUpdate(node.id, { batchSlots: next });
  };
  const inputMap = new Map(inputs.map(input => [input.id, input]));
  return <div className="node-body batch-body">
    {outputs.map(lane => <section key={lane.id} className="batch-lane">
      <div className="batch-heading">
        <strong>{lane.kind === "prompt" ? "Text" : lane.label}</strong>
        <span>{lane.slots.length}</span>
        <PortHandle node={node} port={lane} side="output" {...ports} />
      </div>
      {lane.slots.map((slot, index) => {
        const item = incoming[slot.id]?.[0] || incoming.mutedInputs?.find(entry => entry.edge.to.port === slot.id);
        const title = item ? item.source.data.title || nodeTypeLabel(item.source.type) : "Missing input";
        const suffix = item && /^(frameOut|aspectOut):/.test(item.edge.from.port)
          ? sourcePort(item.source, item.edge.from.port, "output")?.label : "";
        const label = (suffix ? title + " / " + suffix : title) + (item?.source.data.nodeDisabled ? " (disabled)" : "");
        return <div key={slot.id} className={"batch-row" + (item ? "" : " missing") + (drag?.over === slot.id ? " drop-target" : "")}
          onDragOver={event => {
            if (drag?.kind !== slot.kind) return;
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = "move";
            if (drag.over !== slot.id) setDrag({ ...drag, over: slot.id });
          }}
          onDrop={event => {
            if (!drag) return;
            event.preventDefault();
            event.stopPropagation();
            commit(moveBatchSlot(slots, drag.id, slot.id));
            setDrag(null);
          }}>
          <PortHandle node={node} port={inputMap.get(slot.id)} side="input" {...ports} />
          <span className="batch-index">{index + 1}</span>
          <button type="button" className="batch-grip" draggable={!pending && lane.slots.length > 1} disabled={pending || lane.slots.length < 2}
            title={"Reorder " + label} aria-label={"Reorder " + label}
            onPointerDown={event => event.stopPropagation()}
            onDragStart={event => {
              event.stopPropagation();
              event.dataTransfer.setData("application/x-newtnode-batch", slot.id);
              event.dataTransfer.effectAllowed = "move";
              setDrag(slot);
            }}
            onDragEnd={() => setDrag(null)}
            onKeyDown={event => {
              if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
              event.preventDefault();
              event.stopPropagation();
              commit(moveBatchSlot(slots, slot.id, lane.slots[index + (event.key === "ArrowUp" ? -1 : 1)]?.id));
            }}>
            <GripVertical size={14} />
          </button>
          <span className="batch-name" title={label}>{label}</span>
          {slots.length > 1 && <button type="button" className="batch-remove" disabled={pending} title={"Remove " + label + " from Batch"}
            onClick={() => commit(slots.filter(s => s.id !== slot.id))}><X size={14} /></button>}
        </div>;
      })}
    </section>)}
    <button type="button" className="run-node-button" onClick={runAll} disabled={!sources.length || busy} aria-busy={busy}
      title={!sources.length ? "No runnable nodes connected" : busy ? "Waiting for connected nodes to finish"
        : `Run ${sources.length} connected node${sources.length === 1 ? "" : "s"} with current settings`}>
      <Play size={16} aria-hidden="true" />{pending ? "Running..." : "Run All"}
    </button>
  </div>;
}
