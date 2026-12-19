import { useEffect, useRef, useState } from "react";
import { NodeViewWrapper, useEditorState } from "@tiptap/react";

const MIN_IMAGE_WIDTH = 80;
const WIDTH_STEP = 10;

function NoteImageView({ node, editor, updateAttributes, selected }) {
  const { src, alt, width, align, captionHtml } = node.attrs;
  const imgRef = useRef(null);
  const dragCleanupRef = useRef(null);
  const [previewWidth, setPreviewWidth] = useState(null);
  const editable = useEditorState({
    editor,
    selector: ({ editor: current }) => current?.isEditable ?? false,
  });

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  function clampWidth(value) {
    const container = imgRef.current?.closest(".note-image");
    const maxWidth = Math.max(
      MIN_IMAGE_WIDTH,
      container?.clientWidth ?? editor?.view?.dom?.clientWidth ?? 0,
    );

    return Math.round(Math.min(Math.max(value, MIN_IMAGE_WIDTH), maxWidth));
  }

  function handleResizeStart(event) {
    if (!editable || event.button !== 0) return;

    const img = imgRef.current;

    if (!img) return;

    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const startWidth = img.getBoundingClientRect().width;
    let nextWidth = clampWidth(startWidth);

    setPreviewWidth(nextWidth);

    function cleanup() {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
      window.removeEventListener("pointercancel", handleEnd);
    }

    function handleMove(moveEvent) {
      moveEvent.preventDefault();
      nextWidth = clampWidth(startWidth + moveEvent.clientX - startX);
      setPreviewWidth(nextWidth);
    }

    function handleEnd() {
      cleanup();
      dragCleanupRef.current = null;
      setPreviewWidth(null);
      updateAttributes({ width: nextWidth });
    }

    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("pointercancel", handleEnd);
  }

  function handleResizeKeyDown(event) {
    if (!editable) return;

    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

    event.preventDefault();
    event.stopPropagation();

    const currentWidth =
      imgRef.current?.getBoundingClientRect().width ?? width ?? MIN_IMAGE_WIDTH;
    const delta = event.key === "ArrowRight" ? WIDTH_STEP : -WIDTH_STEP;

    updateAttributes({ width: clampWidth(currentWidth + delta) });
  }

  function handleResetWidth() {
    if (editable) updateAttributes({ width: null });
  }

  const displayWidth = previewWidth ?? width;

  return (
    <NodeViewWrapper
      as="figure"
      className={`note-image note-image-${align} ${selected ? "is-selected" : ""}`}
      data-type="note-image"
    >
      <span className="note-image-frame">
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          width={displayWidth || undefined}
          draggable={false}
        />

        {editable && (
          <button
            type="button"
            className="note-image-resize-handle"
            contentEditable={false}
            aria-label="調整圖片大小"
            title="拖曳調整大小；方向鍵微調；雙擊還原"
            onPointerDown={handleResizeStart}
            onDoubleClick={handleResetWidth}
            onKeyDown={handleResizeKeyDown}
          />
        )}

        {editable && previewWidth != null && (
          <span className="note-image-size-badge" aria-hidden="true">
            {previewWidth}px
          </span>
        )}
      </span>

      {captionHtml && (
        <figcaption
          className="note-image-caption"
          contentEditable={false}
          dangerouslySetInnerHTML={{ __html: captionHtml }}
        />
      )}
    </NodeViewWrapper>
  );
}

export default NoteImageView;
