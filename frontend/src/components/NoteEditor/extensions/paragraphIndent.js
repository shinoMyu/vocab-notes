import { Extension } from "@tiptap/core";

const MAX_INDENT = 6;
const INDENT_UNIT_EM = 2;

function isTextBlock(node) {
  return node.type.name === "paragraph" || node.type.name === "heading";
}

function getListItemInfo($pos) {
  for (let depth = $pos.depth - 1; depth > 0; depth -= 1) {
    if ($pos.node(depth).type.name !== "listItem") continue;

    return {
      isFirstChild: $pos.index(depth) === 0,
      hasPreviousSibling: depth > 1 && $pos.index(depth - 1) > 0,
    };
  }

  return null;
}

function getSelectedBlocks(state) {
  const { selection } = state;
  const { $from, $to } = selection;

  if ($from.parent.type.name === "codeBlock" || $to.parent.type.name === "codeBlock") {
    return [];
  }

  if (selection.empty) {
    if (!isTextBlock($from.parent)) return [];

    return [{ node: $from.parent, pos: $from.before() }];
  }

  const blocks = [];

  state.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (!isTextBlock(node)) return true;

    blocks.push({ node, pos });

    return false;
  });

  return blocks;
}

function handleBlockIndent(editor, outdent) {
  const { state, view } = editor;
  const { selection } = state;
  const blocks = getSelectedBlocks(state);

  if (blocks.length === 0) return false;

  const listInfo = selection.empty
    ? getListItemInfo(selection.$from)
    : null;

  // 清單項目第一段維持原本的 Tab 巢狀清單行為
  if (
    !outdent &&
    selection.empty &&
    listInfo?.isFirstChild &&
    listInfo.hasPreviousSibling
  ) {
    return false;
  }

  const tr = state.tr;
  let changed = false;

  for (const { node, pos } of blocks) {
    const current = Number(node.attrs.indent) || 0;
    const next = outdent
      ? Math.max(0, current - 1)
      : Math.min(MAX_INDENT, current + 1);

    if (next === current) continue;

    tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
    changed = true;
  }

  if (!changed) {
    if (outdent && selection.empty && listInfo) return false;

    return true;
  }

  view.dispatch(tr);

  return true;
}

const ParagraphIndent = Extension.create({
  name: "paragraphIndent",
  priority: 1000,

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const value = Number.parseInt(
                element.getAttribute("data-indent") ?? "",
                10
              );

              if (!Number.isFinite(value) || value <= 0) return 0;

              return Math.min(value, MAX_INDENT);
            },
            renderHTML: (attributes) => {
              const indent = Number(attributes.indent) || 0;

              if (!indent) return {};

              return {
                "data-indent": String(indent),
                style: `margin-left: ${indent * INDENT_UNIT_EM}em;`,
              };
            },
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => handleBlockIndent(this.editor, false),
      "Shift-Tab": () => handleBlockIndent(this.editor, true),
    };
  },
});

export default ParagraphIndent;
