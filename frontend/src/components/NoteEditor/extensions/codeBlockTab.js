import { Extension } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";

const INDENT = "\t";
const SPACE_INDENT_WIDTH = 4;

function getLineStart(text, offset) {
  let lineStart = offset;

  while (lineStart > 0 && text[lineStart - 1] !== "\n") {
    lineStart -= 1;
  }

  return lineStart;
}

function getLeadingRemoval(text, lineStart) {
  const lineEnd = text.indexOf("\n", lineStart);
  const line = text.slice(
    lineStart,
    lineEnd === -1 ? text.length : lineEnd
  );

  if (line.startsWith("\t")) return 1;

  const spaces = line.match(/^ */)[0].length;

  return Math.min(spaces, SPACE_INDENT_WIDTH);
}

function handleCodeBlockTab(editor, outdent) {
  const { state, view } = editor;
  const { selection, schema } = state;
  const { $from, $to } = selection;

  if (
    $from.parent.type.name !== "codeBlock" ||
    !$from.sameParent($to) ||
    $to.parent.type.name !== "codeBlock"
  ) {
    return false;
  }

  const start = $from.start();
  const text = $from.parent.textContent;
  const fromOffset = $from.parentOffset;
  const toOffset = $to.parentOffset;
  const tr = state.tr;

  if (selection.empty) {
    if (!outdent) {
      tr.insertText(INDENT, $from.pos);

      const nextPos = $from.pos + INDENT.length;
      tr.setSelection(TextSelection.create(tr.doc, nextPos));
      view.dispatch(tr);

      return true;
    }

    const lineStart = getLineStart(text, fromOffset);
    const removal = getLeadingRemoval(text, lineStart);

    if (removal === 0) return true;

    const absoluteStart = start + lineStart;
    tr.delete(absoluteStart, absoluteStart + removal);

    const nextOffset = Math.max(0, fromOffset - lineStart - removal);
    tr.setSelection(
      TextSelection.create(tr.doc, absoluteStart + nextOffset)
    );
    view.dispatch(tr);

    return true;
  }

  const startLine = getLineStart(text, fromOffset);
  let endLine = getLineStart(text, toOffset);

  if (toOffset === endLine && endLine > startLine) {
    endLine = getLineStart(text, endLine - 1);
  }

  const lineStarts = [];
  let cursor = startLine;

  while (cursor <= endLine) {
    lineStarts.push(cursor);

    const newline = text.indexOf("\n", cursor);
    if (newline === -1) break;

    cursor = newline + 1;
  }

  if (!outdent) {
    for (let index = lineStarts.length - 1; index >= 0; index -= 1) {
      tr.insert(start + lineStarts[index], schema.text(INDENT));
    }
  } else {
    for (let index = lineStarts.length - 1; index >= 0; index -= 1) {
      const lineStart = lineStarts[index];
      const removal = getLeadingRemoval(text, lineStart);

      if (removal > 0) {
        const absoluteStart = start + lineStart;
        tr.delete(absoluteStart, absoluteStart + removal);
      }
    }
  }

  const mappedFrom = tr.mapping.map($from.pos);
  const mappedTo = tr.mapping.map($to.pos);
  tr.setSelection(TextSelection.create(tr.doc, mappedFrom, mappedTo));
  view.dispatch(tr);

  return true;
}

const CodeBlockTab = Extension.create({
  name: "codeBlockTab",

  addKeyboardShortcuts() {
    return {
      Tab: () => handleCodeBlockTab(this.editor, false),
      "Shift-Tab": () => handleCodeBlockTab(this.editor, true),
    };
  },
});

export default CodeBlockTab;
