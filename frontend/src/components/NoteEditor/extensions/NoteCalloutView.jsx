import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";

function NoteCalloutView({ node }) {
  const { icon, color } = node.attrs;

  return (
    <NodeViewWrapper
      className={`note-callout note-callout-${color}`}
      data-type="note-callout"
    >
      <span className="note-callout-icon" contentEditable={false}>
        {icon}
      </span>

      <NodeViewContent className="note-callout-body" />
    </NodeViewWrapper>
  );
}

export default NoteCalloutView;
