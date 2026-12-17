import { NodeViewWrapper } from "@tiptap/react";

function NoteImageView({ node }) {
  const { src, alt, width, align, captionHtml } = node.attrs;

  return (
    <NodeViewWrapper
      as="figure"
      className={`note-image note-image-${align}`}
      data-type="note-image"
    >
      <img
        src={src}
        alt={alt}
        width={width || undefined}
        draggable={false}
      />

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
