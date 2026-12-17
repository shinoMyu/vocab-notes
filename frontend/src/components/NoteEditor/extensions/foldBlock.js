import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";

import FoldBlockView from "./FoldBlockView";

const FoldBlock = Node.create({
  name: "foldBlock",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      open: {
        default: true,
        parseHTML: (element) => element.getAttribute("data-open") !== "false",
        renderHTML: (attributes) => ({
          "data-open": attributes.open ? "true" : "false",
        }),
      },
      title: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-title") ?? "",
        renderHTML: (attributes) => ({ "data-title": attributes.title ?? "" }),
      },
      titleHtml: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-title-html") ?? "",
        renderHTML: (attributes) => ({
          "data-title-html": attributes.titleHtml ?? "",
        }),
      },
      level: {
        default: 0,
        parseHTML: (element) => Number(element.getAttribute("data-level")) || 0,
        renderHTML: (attributes) => ({
          "data-level": String(attributes.level ?? 0),
        }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="fold-block"]',
        contentElement: (element) =>
          element.querySelector(":scope > .note-fold-body") ?? element,
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const { open, title, level } = node.attrs;

    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "fold-block",
        class: `note-fold-block${open ? "" : " is-collapsed"}${level ? " is-heading" : ""}`,
      }),
      [
        "div",
        { class: "note-fold-header", contenteditable: "false" },
        title || "折疊內容",
      ],
      ["div", { class: "note-fold-body" }, 0],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FoldBlockView);
  },
});

export default FoldBlock;
