import { mergeAttributes, Node } from "@tiptap/core";

const NoteColumns = Node.create({
  name: "noteColumns",
  group: "block",
  content: "noteColumn+",
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-type="columns"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "columns",
        class: "note-columns",
      }),
      0,
    ];
  },
});

export const NoteColumn = Node.create({
  name: "noteColumn",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      ratio: {
        default: 1,
        parseHTML: (element) =>
          Number(element.getAttribute("data-ratio")) || 1,
        renderHTML: (attributes) => ({
          "data-ratio": String(attributes.ratio ?? 1),
          style: `flex: ${attributes.ratio ?? 1} 1 0%; min-width: 0;`,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="column"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "column",
        class: "note-column",
      }),
      0,
    ];
  },
});

export default NoteColumns;
