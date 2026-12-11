import React from "react";
import { createRoot } from "react-dom/client";
import { MediaPreview } from "../../src/components/MediaViews.jsx";
import "../../src/styles.css";
import "../../src/nodeEditor.css";

function Harness() {
  const [preview, setPreview] = React.useState(null);
  return <main style={{ padding: 16, display: "grid", gap: 20, maxWidth: 440 }}>
    <section aria-label="Transparent image"><MediaPreview node={{ id: "alpha", type: "image", data: {
      resultUrl: "/outputs/alpha.png", thumbnailUrl: "/outputs/thumbnails/old-alpha.jpg", fileName: "alpha.png", mimeType: "image/png"
    } }} onPreviewOpen={setPreview} /></section>
    <section aria-label="Opaque image"><MediaPreview node={{ id: "opaque", type: "image", data: {
      resultUrl: "/outputs/opaque.png", fileName: "opaque.png", mimeType: "image/png"
    } }} onPreviewOpen={setPreview} /></section>
    <section aria-label="Empty video"><MediaPreview node={{ id: "video", type: "video", data: {} }} /></section>
    <output aria-label="Opened preview">{JSON.stringify(preview)}</output>
  </main>;
}
createRoot(document.getElementById("root")).render(<Harness />);
