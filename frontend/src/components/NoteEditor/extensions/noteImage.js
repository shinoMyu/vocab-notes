import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";

import NoteImageView from "./NoteImageView";

const NoteImage = Node.create({
  name: "noteImage",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: {
        default: "",
        parseHTML: (element) =>
          element.getAttribute("data-src") ??
          element.querySelector("img")?.getAttribute("src") ??
          "",
      },
      alt: {
        default: "",
        parseHTML: (element) =>
          element.getAttribute("data-alt") ??
          element.querySelector("img")?.getAttribute("alt") ??
          "",
      },
      width: {
        default: null,
        parseHTML: (element) => {
          const raw = element.getAttribute("data-width");
          return raw ? Number(raw) : null;
        },
      },
      align: {
        default: "left",
        parseHTML: (element) => element.getAttribute("data-align") || "left",
      },
      captionHtml: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-caption-html") ?? "",
      },
    };
  },

  parseHTML() {
    return [{ tag: 'figure[data-type="note-image"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const { src, alt, width, align, captionHtml } = node.attrs;
    const attrs = mergeAttributes(HTMLAttributes, {
      "data-type": "note-image",
      "data-src": src,
      "data-alt": alt,
      "data-align": align,
      class: `note-image note-image-${align}`,
    });

    if (width) attrs["data-width"] = String(width);
    if (captionHtml) attrs["data-caption-html"] = captionHtml;

    return [
      "figure",
      attrs,
      [
        "img",
        {
          src,
          alt,
          ...(width ? { width: String(width) } : {}),
        },
      ],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(NoteImageView);
  },
});

export default NoteImage;
