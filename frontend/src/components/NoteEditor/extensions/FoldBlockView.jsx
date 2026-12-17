import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";

function FoldBlockView({ node, updateAttributes, editor }) {
  const { open, title, titleHtml, level } = node.attrs;

  return (
    <NodeViewWrapper
      className={`note-fold-block${open ? "" : " is-collapsed"}${level ? " is-heading" : ""}`}
      data-type="fold-block"
    >
      <div className="note-fold-header" contentEditable={false}>
        <button
          type="button"
          className="note-fold-caret"
          title={open ? "收合" : "展開"}
          aria-label={open ? "收合" : "展開"}
          onClick={() => updateAttributes({ open: !open })}
        >
          {open ? "▾" : "▸"}
        </button>

        {titleHtml && !editor.isEditable ? (
          <span
            className="note-fold-title note-fold-title-rich"
            dangerouslySetInnerHTML={{ __html: titleHtml }}
          />
        ) : (
          <input
            className="note-fold-title"
            type="text"
            value={title}
            placeholder="折疊標題"
            aria-label="折疊標題"
            spellCheck={false}
            readOnly={!editor.isEditable}
            onChange={(event) =>
              updateAttributes({ title: event.target.value, titleHtml: "" })
            }
          />
        )}
      </div>

      <NodeViewContent className="note-fold-body" />
    </NodeViewWrapper>
  );
}

export default FoldBlockView;
