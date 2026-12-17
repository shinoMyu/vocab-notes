import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";

import NoteCalloutView from "./NoteCalloutView";

const NoteCallout = Node.create({
  name: "noteCallout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      icon: {
        default: "📌",
        parseHTML: (element) => element.getAttribute("data-icon") ?? "📌",
        renderHTML: (attributes) => ({ "data-icon": attributes.icon ?? "📌" }),
      },
      color: {
        default: "gray",
        parseHTML: (element) => element.getAttribute("data-color") ?? "gray",
        renderHTML: (attributes) => ({
          "data-color": attributes.color ?? "gray",
        }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="note-callout"]',
        contentElement: (element) =>
          element.querySelector(":scope > .note-callout-body") ?? element,
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "note-callout",
        class: "note-callout",
      }),
      [
        "span",
        { class: "note-callout-icon", contenteditable: "false" },
        HTMLAttributes["data-icon"] ?? "📌",
      ],
      ["div", { class: "note-callout-body" }, 0],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(NoteCalloutView);
  },
});

export default NoteCallout;
