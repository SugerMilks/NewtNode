import { useRef } from "react";
import { Compass, X } from "lucide-react";
import {
  allowFileDrop, finishOutputItemDragData, fullResolutionImageProps, fullResolutionImageUrl,
  outputItemFromDataTransfer, previewImageUrl, setOutputItemDragData
} from "../mediaAssets.js";
import { useNewtNodeImageFallback } from "./MediaViews.jsx";

export function StyleCollage({ images, locked, outputUrl, outputLabel = "MOOD_BOARD.png", onRemove, onDropImages, onDropOutput }) {
  const draggedImage = useRef(null);

  function startImageDrag(event, image) {
    event.stopPropagation();
    draggedImage.current = setOutputItemDragData(event.dataTransfer, {
      ...image, type: "image", url: fullResolutionImageUrl(image), label: image.fileName || "Mood board reference"
    });
    if (!draggedImage.current) event.preventDefault();
  }

  function endImageDrag(event) {
    event.stopPropagation();
    finishOutputItemDragData(draggedImage.current, event);
    draggedImage.current = null;
  }

  function handleDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    if (draggedImage.current) return;
    const outputItem = outputItemFromDataTransfer(event.dataTransfer);
    if (outputItem) {
      onDropOutput?.(outputItem);
      return;
    }
    onDropImages?.(event.dataTransfer.files);
  }

  if (locked && outputUrl) {
    return (
      <div className="style-collage transfer-output-preview locked">
        <div className="style-collage-cell">
          <img {...fullResolutionImageProps(outputUrl, outputLabel)} src={previewImageUrl(outputUrl)} alt={outputLabel} onError={useNewtNodeImageFallback} />
          <span>{outputLabel}</span>
        </div>
      </div>
    );
  }

  if (!images.length) {
    return (
      <div className="style-collage empty" onDragOver={allowFileDrop} onDrop={handleDrop}>
        <Compass size={24} />
        <span>Drop mood board images here</span>
      </div>
    );
  }

  return (
    <div className={`style-collage count-${images.length} ${locked ? "locked" : ""}`} onDragOver={allowFileDrop} onDrop={handleDrop}>
      {images.map((image) => (
        <div className="style-collage-cell" key={image.id}>
          <img
            {...fullResolutionImageProps(image)}
            src={previewImageUrl(image)}
            alt={image.fileName || "Mood board reference"}
            onError={useNewtNodeImageFallback}
            draggable={!locked}
            onPointerDown={locked ? undefined : event => event.stopPropagation()}
            onDragStart={event => startImageDrag(event, image)}
            onDragEnd={endImageDrag}
          />
          {!locked && (
            <button onClick={() => onRemove(image.id)} title="Remove image">
              <X size={12} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
