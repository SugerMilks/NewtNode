import React from "react";
import { hasRasterAdjustments, rasterAdjustmentFilter, rasterAdjustmentBounds, rasterBlurEdges } from "../rasterLayerAdjustments.js";
import { adjustedRasterImage } from "../rasterAdjustmentCanvas.js";
import { loadRasterImage, canvasPng } from "../rasterMaskCanvas.js";

export default function RasterLayerImage({ layer, canvasSize, style, ...props }) {
  const id = `layer-adjust-${React.useId().replace(/[^a-z0-9_-]/gi, "")}`;
  const adjusted = hasRasterAdjustments(layer);
  const source = React.useRef(null), [preview, setPreview] = React.useState(null), rasterized = Boolean(layer.adjustments?.blur || layer.adjustments?.sharpen || layer.adjustments?.noise);
  const signature = rasterized ? JSON.stringify([layer.width, layer.height, layer.adjustments, rasterBlurEdges(layer, canvasSize)]) : "";
  React.useEffect(() => {
    if (!signature) { setPreview(null); return; }
    let cancelled = false;
    // Render pixel-scale effects before layout transforms so zoom and movement do not change them.
    const timer = setTimeout(async () => {
      let canvas;
      try {
        let image = source.current?.url === props.src ? source.current.image : await loadRasterImage(props.src);
        if (cancelled) return;
        source.current = { url: props.src, image };
        image = await adjustedRasterImage(image, layer, canvasSize);
        if (cancelled) return;
        canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        canvas.getContext("2d").drawImage(image, 0, 0);
        const blob = await canvasPng(canvas);
        if (!cancelled) setPreview({ source: props.src, signature, url: URL.createObjectURL(blob), contentBounds: image.contentBounds });
      } catch (error) { if (!cancelled) console.warn("Could not prepare the adjusted layer preview.", error); }
      finally { if (canvas) canvas.width = canvas.height = 1; }
    }, 100);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [props.src, signature]);
  React.useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  const rendered = rasterized && preview?.source === props.src ? preview : null;
  const liveLayer = rasterized ? { ...layer, adjustments: { ...layer.adjustments, blur: 0, sharpen: 0, noise: 0 } } : layer;
  const bounds = rendered?.contentBounds;
  const expansionStyle = bounds ? { position: "absolute", left: `${-bounds.left / bounds.width * 100}%`, top: `${-bounds.top / bounds.height * 100}%`,
    width: `${(bounds.width + 2 * bounds.left) / bounds.width * 100}%`, height: `${(bounds.height + 2 * bounds.top) / bounds.height * 100}%`,
    ...(style?.maskImage ? { maskPosition: "center", maskSize: `${bounds.width / (bounds.width + 2 * bounds.left) * 100}% ${bounds.height / (bounds.height + 2 * bounds.top) * 100}%` } : {}) } : {};
  return <>
    {adjusted && !rendered && <svg aria-hidden="true" focusable="false" style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }}><defs><filter id={id} {...rasterAdjustmentBounds(liveLayer)} dangerouslySetInnerHTML={{ __html: rasterAdjustmentFilter(liveLayer) }} /></defs></svg>}
    <img {...props} src={rendered?.url || props.src} data-blur-ready={Boolean(layer.adjustments?.blur && rendered && rendered.signature === signature)} data-adjustments-ready={Boolean(rendered && rendered.signature === signature)} style={{ ...style, ...expansionStyle, ...(adjusted && !rendered ? { filter: `url("#${id}")` } : {}) }} />
  </>;
}
