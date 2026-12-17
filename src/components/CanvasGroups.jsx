import React from "react";
import { createPortal } from "react-dom";
import { ChevronsDownUp, ChevronsUpDown, Eye, Group, LoaderCircle, Lock, LockOpen, TriangleAlert, X } from "lucide-react";
import { PortHandle } from "./NodePorts.jsx";
import { nodeIsWorking } from "../projectCanvases.js";
import { groupStatus } from "../canvasGroups.js";
import { nodeMediaResult } from "../nodeActions.js";
import { fullResolutionImageProps, outputMediaTypeForUrl, previewImageUrl } from "../mediaAssets.js";
import { estimatedNodeRect } from "../nodeGeometry.js";
import { nodeTypeLabel } from "../nodeRegistry.js";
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

// Use projected cards, not a second copy of the live nodes or their port handles.
function GroupPreview({ card, icons, anchor, close, onPreview }) {
  const panel = React.useRef(null);
  const tiles = card.members.map(node => {
    const rect = estimatedNodeRect(node), item = nodeMediaResult(node);
    return { node, item, x: node.x, y: node.y, width: Math.min(380, rect.right - node.x), height: Math.min(260, rect.bottom - node.y) };
  });
  const left = Math.min(...tiles.map(tile => tile.x)), top = Math.min(...tiles.map(tile => tile.y));
  const width = Math.max(...tiles.map(tile => tile.x + tile.width)) - left;
  const height = Math.max(...tiles.map(tile => tile.y + tile.height)) - top;
  const scale = Math.min(0.6, Math.max(1, Math.min(window.innerWidth - 56, 420)) / width,
    Math.max(1, Math.min(window.innerHeight - 92, 266)) / height);
  const boxes = new Map(tiles.map(tile => [tile.node.id, { left: (tile.x - left) * scale, top: (tile.y - top) * scale,
    width: tile.width * scale, height: tile.height * scale }]));
  React.useLayoutEffect(() => {
    const el = panel.current, button = anchor.current.getBoundingClientRect();
    const y = button.bottom + 10 + el.offsetHeight <= window.innerHeight - 10 ? button.bottom + 10 : button.top - 10 - el.offsetHeight;
    el.style.top = Math.max(10, y) + "px";
    el.style.left = Math.max(10, Math.min(button.right - el.offsetWidth, window.innerWidth - el.offsetWidth - 10)) + "px";
    el.focus({ preventScroll: true });
    const outside = event => {
      if (!el.contains(event.target) && !anchor.current?.contains(event.target)) close();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("wheel", outside, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("wheel", outside, true);
      window.removeEventListener("resize", close);
    };
  }, [anchor, close]);
  const dismiss = () => { close(); anchor.current?.querySelector("button")?.focus({ preventScroll: true }); };
  return createPortal(<div ref={panel} role="dialog" aria-label={card.group.name + " preview"} className="group-preview"
    tabIndex={-1} onPointerDown={e => e.stopPropagation()} onWheel={e => e.stopPropagation()}
    onKeyDown={e => { e.stopPropagation(); if (e.key === "Escape") dismiss(); }}
    onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && !anchor.current?.contains(e.relatedTarget)) close(); }}>
    <header><Group size={15} color={card.group.color} /><strong>{card.group.name}</strong>
      <GroupButton title="Close group preview" icon={X} onClick={dismiss} /></header>
    <div className="group-map" style={{ width: width * scale, height: height * scale }}>
      <svg width="100%" height="100%" aria-hidden="true">
        {card.internalEdges.map(edge => {
          const from = boxes.get(edge.from.nodeId), to = boxes.get(edge.to.nodeId);
          const x = from.left + from.width, y = from.top + from.height / 2, endY = to.top + to.height / 2;
          const curve = Math.max(12, Math.abs(to.left - x) * 0.42);
          return <path key={edge.id} d={`M${x} ${y} C${x + curve} ${y}, ${to.left - curve} ${endY}, ${to.left} ${endY}`}
            fill="none" stroke={edge.color || "#aaa"} strokeWidth={2} />;
        })}
      </svg>
      {tiles.map(({ node, item }) => {
        const box = boxes.get(node.id), Icon = icons[node.type] || Group;
        const label = node.data.title || nodeTypeLabel(node.type);
        const type = item && outputMediaTypeForUrl(item.url, item.type);
        const thumbnail = type === "image" ? previewImageUrl(item) : item?.thumbnailUrl || node.data.thumbnailUrl;
        const Tile = type ? "button" : "div";
        const caption = box.width >= 60 && box.height >= 46;
        return <Tile key={node.id} className="group-map-node" title={label} style={box}
          {...(type ? { type: "button", "aria-label": "Preview " + label, onClick: () => {
            dismiss(); onPreview({ ...item, type, editContext: undefined });
          } } : {})}>
          {caption && <span><Icon size={13} /><strong>{label}</strong></span>}
          {thumbnail ? <img {...(type === "image" && fullResolutionImageProps(item))} draggable={false} src={thumbnail} alt="" />
            : caption && node.type === "plainText" && node.data.text ? <small>{node.data.text.slice(0, 180)}</small>
            : <Icon size={Math.min(24, box.width / 2, box.height / 2)} />}
        </Tile>;
      })}
    </div>
  </div>, document.body);
}

export function CompactGroup({ card, icons, selected, onDragStart, toggle, onConnectStart, onDisconnectInput, onPreview }) {
  const { group, members } = card;
  const anchor = React.useRef(null);
  const [preview, setPreview] = React.useState(false);
  const closePreview = React.useCallback(() => setPreview(false), []);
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
      <div className="group-results" ref={anchor}>
        <GroupButton title="Preview group" icon={Eye} active={preview} onClick={() => setPreview(!preview)} />
        {preview && <GroupPreview card={card} icons={icons} anchor={anchor} close={closePreview} onPreview={onPreview} />}
      </div>
    </footer>
  </section>;
}
