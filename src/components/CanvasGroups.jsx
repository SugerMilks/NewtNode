import React from "react";
import { ChevronsDownUp, ChevronsUpDown, Eye, Group, LoaderCircle, Lock, LockOpen, TriangleAlert, X } from "lucide-react";
import { PortHandle } from "./NodePorts.jsx";
import { nodeIsWorking } from "../projectCanvases.js";
import { groupStatus } from "../canvasGroups.js";
import { nodeMediaResult } from "../nodeActions.js";
import "./canvasGroups.css";

function GroupButton({ title, icon: Icon, onClick, disabled, active }) {
  return <button type="button" className="group-control" title={title} aria-label={title} aria-pressed={active}
    disabled={disabled} onPointerDown={e => e.stopPropagation()} onClick={onClick}><Icon size={15} /></button>;
}

function GroupTools({ group, toggle }) {
  const expand = group.collapsed;
  return <>
    <GroupButton icon={group.locked ? Lock : LockOpen} title={group.locked ? "Unlock group" : "Lock group"}
      active={Boolean(group.locked)} onClick={() => toggle(group, "locked")} />
    <GroupButton icon={expand ? ChevronsUpDown : ChevronsDownUp}
      title={expand ? "Expand group" : "Collapse group"} onClick={() => toggle(group, "collapsed")} />
  </>;
}

export function GroupBackdrop({ group, colors, onDragStart, onResizeStart, onUpdate, onRemove, toggle }) {
  return (
    <section className="node-group-backdrop" data-group-id={group.id}
      style={{ transform: `translate(${group.x}px, ${group.y}px)`, width: group.width, height: group.height, "--group-color": group.color }}
      onPointerDown={event => onDragStart(event, group)}>
      <div className="group-header">
        <Group size={16} color={group.color} />
        <input disabled={group.locked} value={group.name || ""} onChange={event => onUpdate(group.id, { name: event.target.value })}
          onBlur={event => { if (!event.target.value.trim()) onUpdate(group.id, { name: "Group" }); }}
          onPointerDown={event => event.stopPropagation()} aria-label="Group name" />
        <div className="group-color-row">
          {colors.map(swatch => (
            <button key={swatch.color} type="button" disabled={group.locked} className={`group-color-swatch ${swatch.color === group.color ? "active" : ""}`}
              style={{ "--swatch-color": swatch.color }} onClick={() => onUpdate(group.id, { color: swatch.color })}
              onPointerDown={event => event.stopPropagation()} title={"Set group color: " + swatch.label} />
          ))}
        </div>
        <GroupTools group={group} toggle={toggle} />
        <GroupButton title="Remove group" icon={X} disabled={group.locked} onClick={() => onRemove(group.id)} />
      </div>
      {!group.locked && <span className="group-resize-handle" onPointerDown={event => onResizeStart(event, group)} />}
    </section>
  );
}

function GroupResults({ members, onPreview }) {
  const [open, setOpen] = React.useState(false);
  const items = members.map(node => ({ node, item: nodeMediaResult(node) }))
    .filter(({ item }) => ["image", "video", "audio", "model3d"].includes(item?.type));
  if (!items.length) return null;
  return <div className="group-results" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
    <GroupButton title="View group results" icon={Eye} active={open} onClick={() => setOpen(!open)} />
    {open && <div className="group-result-list" onWheel={e => e.stopPropagation()}>
      {items.map(({ node, item }) => <button key={node.id} type="button" onClick={() => {
        setOpen(false);
        onPreview({ ...item, editContext: undefined });
      }}>{node.data.title || node.type}<span>{item.label || item.type}</span></button>)}
    </div>}
  </div>;
}

export function CompactGroup({ card, selected, onDragStart, toggle, onConnectStart, onDisconnectInput, onPreview }) {
  const { group, members } = card;
  const { pending, failures } = groupStatus(members, nodeIsWorking);
  const status = (list, label, Icon, className) => {
    if (!list.length) return null;
    const message = label + ": " + list.join(", ");
    return <span className={className} role="status" title={message} aria-label={message}><Icon size={15} /></span>;
  };
  return <section className={"compact-group" + (selected ? " selected" : "")} aria-label={group.name}
    data-group-card-id={group.id} data-group-id={group.id} onPointerDown={event => onDragStart(event, group)}
    style={{ transform: `translate(${group.x}px, ${group.y}px)`, "--group-color": group.color }}>
    <header onDoubleClick={event => { if (!event.target.closest("button")) toggle(group, "collapsed"); }}>
      <Group size={17} color={group.color} /><strong title={group.name}>{group.name}</strong>
      <GroupTools group={group} toggle={toggle} />
    </header>
    {(card.input.length > 0 || card.output.length > 0) && <div className="group-ports">
      {["input", "output"].map(side => <div key={side}>
        {card[side].map(({ node, key, port, caption, label }) => (
          <div key={key} className={"group-port " + side} title={caption + " / " + label}>
            <PortHandle node={node} port={port} side={side} connectedPortKeys={card.connected}
              onConnectStart={onConnectStart} onDisconnectInput={onDisconnectInput} />
            <span>{label}<small>{caption}</small></span>
          </div>
        ))}
      </div>)}
    </div>}
    <footer>
      <span>{members.length} {members.length === 1 ? "node" : "nodes"}</span>
      {status(pending, "Running", LoaderCircle, "group-running")}
      {status(failures, "Error", TriangleAlert, "group-error")}
      <GroupResults members={members} onPreview={onPreview} />
    </footer>
  </section>;
}
