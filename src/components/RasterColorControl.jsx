import React from "react";
import { Pipette } from "lucide-react";

export default function RasterColorControl({ label, value, onChange, disabled, onError }) {
  const [hex, setHex] = React.useState(value), [picking, setPicking] = React.useState(false);
  const picker = React.useRef(null);
  React.useEffect(() => setHex(value), [value]);
  React.useEffect(() => () => picker.current?.abort(), []);
  async function pick() {
    if (disabled || picker.current || !globalThis.EyeDropper) return;
    const controller = new AbortController(); picker.current = controller; setPicking(true);
    try { const result = await new EyeDropper().open({ signal: controller.signal }); if (!controller.signal.aborted) onChange(result.sRGBHex); }
    catch (error) { if (error.name !== "AbortError" && !controller.signal.aborted) onError?.("Could not sample that color."); }
    finally { if (!controller.signal.aborted) { picker.current = null; setPicking(false); } }
  }
  return <div className="raster-color-control"><span>{label}</span><div>
    <input type="color" aria-label={label} value={value} disabled={disabled || picking} onChange={event => onChange(event.target.value)} />
    <input type="text" aria-label={`${label} hex`} value={hex} maxLength={7} spellCheck={false} disabled={disabled || picking} onChange={event => { const next = event.target.value; setHex(next); if (/^#[\da-f]{6}$/i.test(next)) onChange(next); }} onBlur={() => setHex(value)} />
    {globalThis.EyeDropper && <button type="button" title={`Sample ${label.toLowerCase()} from the screen`} aria-label={`Pick ${label.toLowerCase()}`} aria-pressed={picking} disabled={disabled || picking} onClick={pick}><Pipette size={17} /></button>}
  </div></div>;
}
