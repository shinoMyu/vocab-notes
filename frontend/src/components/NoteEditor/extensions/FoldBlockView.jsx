import { NodeViewContent, NodeViewWrapper, useEditorState } from "@tiptap/react";
import { ChevronDown } from "lucide-react";

function FoldBlockView({ node, updateAttributes, editor }) {
  const { open, title, titleHtml, level } = node.attrs;
  const editable = useEditorState({
    editor,
    selector: ({ editor: current }) => current?.isEditable ?? false,
  });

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
          <ChevronDown size={18} strokeWidth={2} aria-hidden="true" />
        </button>

        {titleHtml && !editable ? (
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
            readOnly={!editable}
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
