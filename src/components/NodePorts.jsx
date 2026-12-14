import { createContext, useContext } from "react";

export const PortMatches = createContext(null);
export const GroupPorts = createContext(null);

export function PortHandle({ node, port, side, onConnectStart, onDisconnectInput, connectedPortKeys }) {
  const connected = connectedPortKeys.has(`${node.id}:${port.id}`);
  const disabled = Boolean(port.disabled);
  const group = useContext(GroupPorts);
  const exposed = group?.exposed.has(node.id + ":" + port.id);
  const hint = exposed ? "Exposed on group" : group?.members.has(node.id) ? "Right-click to expose on group" : "";
  const action = side === "input" ? "Disconnect" : "Connect";
  const matches = useContext(PortMatches);

  return (
    <button
      className={`inline-port ${side} ${connected ? "connected" : ""} ${disabled ? "disabled" : ""}`}
      data-port-role={side}
      data-exposed={exposed || undefined}
      data-match={matches && side === "input" ? !disabled && matches.has(node.id + ":" + port.id) ? "yes" : "no" : undefined}
      data-node-id={node.id}
      data-port-id={port.id}
      data-port-key={`${node.id}:${port.id}`}
      style={{ "--port-color": port.color }}
      onPointerDown={(event) => {
        // A secondary click opens the group port menu; never disconnect or start a wire.
        if (event.button !== 0 || event.ctrlKey) {
          event.stopPropagation();
          return;
        }
        if (disabled) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (side === "output") {
          onConnectStart(event, node.id, port.id, port.color);
          return;
        }
        onDisconnectInput(event, node.id, port.id);
      }}
      disabled={disabled}
      title={disabled ? port.disabledReason || `${port.label} is not supported` : [action + " " + port.label, hint].filter(Boolean).join(" / ")}
    />
  );
}

export function OutputPortRow({ node, port, onConnectStart, onDisconnectInput, connectedPortKeys, label = port.label }) {
  return (
    <div className="port-row output-row">
      {label ? <span>{label}</span> : <span aria-hidden="true" />}
      <PortHandle
        node={node}
        port={port}
        side="output"
        onConnectStart={onConnectStart}
        onDisconnectInput={onDisconnectInput}
        connectedPortKeys={connectedPortKeys}
      />
    </div>
  );
}

export function CollapsedInputPorts({ node, ports, onExpand, connectedPortKeys }) {
  const matches = useContext(PortMatches);
  const connected = ports.some(port => connectedPortKeys.has(`${node.id}:${port.id}`));
  return <span className="collapsed-input-ports">
    {/* Keep every typed edge anchored without making the aggregate an ambiguous drop target. */}
    {ports.map(port => <span key={port.id} aria-hidden="true" data-port-key={`${node.id}:${port.id}`} />)}
    <button className={`inline-port input ${connected ? "connected" : ""}`} style={{ "--port-color": "#929292" }}
      data-match={matches ? ports.some(port => !port.disabled && matches.has(node.id + ":" + port.id)) ? "yes" : "no" : undefined}
      aria-label="Expand references" title="Expand references to connect or disconnect assets"
      onPointerDown={event => event.stopPropagation()} onClick={onExpand} />
  </span>;
}

export function NodeRow({ label, children, inputPort, node, onConnectStart, onDisconnectInput, connectedPortKeys }) {
  return (
    <div className={`node-row ${inputPort ? "has-port" : ""} ${inputPort?.disabled ? "disabled" : ""}`}>
      <span className="node-row-label">
        {inputPort && (
          <PortHandle
            node={node}
            port={inputPort}
            side="input"
            onConnectStart={onConnectStart}
            onDisconnectInput={onDisconnectInput}
            connectedPortKeys={connectedPortKeys}
          />
        )}
        <span>{label}</span>
      </span>
      {children}
    </div>
  );
}
