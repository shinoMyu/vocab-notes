import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const headingFoldPluginKey = new PluginKey("headingFold");

function createToggleButton(collapsed) {
  const button = document.createElement("button");

  button.type = "button";
  button.className = "note-fold-toggle";
  button.contentEditable = "false";
  button.title = collapsed ? "展開此段" : "收合此段";
  button.setAttribute("aria-label", button.title);
  button.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  return button;
}

function toggleHeading(view, pos, collapsed) {
  const { state } = view;
  const node = state.doc.nodeAt(pos);

  if (!node || node.type.name !== "heading") return;

  view.dispatch(
    state.tr.setNodeMarkup(pos, undefined, {
      ...node.attrs,
      collapsed: !collapsed,
    })
  );
}

// 依 heading 的 collapsed 狀態，把到下一個同級（或更高級）標題前的內容隱藏起來
function buildDecorations(state) {
  const decorations = [];
  let foldedLevel = 0;

  state.doc.descendants((node, pos) => {
    if (node.type.name === "heading") {
      const level = node.attrs.level;

      if (foldedLevel && level <= foldedLevel) {
        foldedLevel = 0;
      }

      const collapsed = Boolean(node.attrs.collapsed);

      decorations.push(
        Decoration.widget(
          pos + 1,
          (view) => {
            const button = createToggleButton(collapsed);

            button.addEventListener("mousedown", (event) => {
              event.preventDefault();
              event.stopPropagation();
              toggleHeading(view, pos, collapsed);
            });

            return button;
          },
          { side: -1 }
        )
      );

      if (collapsed) {
        foldedLevel = level;
        decorations.push(
          Decoration.node(pos, pos + node.nodeSize, {
            class: "is-folded-heading",
          })
        );
      }

      return false;
    }

    if (foldedLevel) {
      decorations.push(
        Decoration.node(pos, pos + node.nodeSize, {
          class: "is-folded-content",
        })
      );
      return false;
    }

    return true;
  });

  return DecorationSet.create(state.doc, decorations);
}

const HeadingFold = Extension.create({
  name: "headingFold",

  addGlobalAttributes() {
    return [
      {
        types: ["heading"],
        attributes: {
          collapsed: {
            default: false,
            parseHTML: (element) =>
              element.getAttribute("data-collapsed") === "true",
            renderHTML: (attributes) =>
              attributes.collapsed ? { "data-collapsed": "true" } : {},
          },
        },
      },
    ];
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: headingFoldPluginKey,
        props: {
          decorations: (state) => buildDecorations(state),
        },
      }),
    ];
  },
});

export default HeadingFold;
