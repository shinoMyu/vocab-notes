import { Link } from "react-router-dom";
import { FileText } from "lucide-react";

import { formatUpdatedAt } from "../../utils/noteUtils";
import { getCategoryTone } from "../../utils/noteTones";

const VARIANTS = {
  grammar: {
    row: "grammar-index-row",
    icon: "grammar-index-row-icon",
    main: "grammar-index-row-main",
    title: "grammar-index-row-title",
    categories: "grammar-index-row-categories",
    chip: "grammar-index-row-chip",
    date: "grammar-index-row-date",
  },
  noteIndex: {
    row: "note-index-row",
    icon: "note-index-row-icon",
    main: "note-index-row-main",
    title: "note-index-row-title",
    categories: "note-index-row-categories",
    chip: "note-index-row-chip",
    date: "note-index-row-date",
  },
};

function NoteIndexRow({ note, to, variant = "noteIndex" }) {
  const classes = VARIANTS[variant];

  return (
    <Link to={to} className={classes.row}>
      <span className={classes.icon}>
        <FileText size={16} strokeWidth={1.7} />
      </span>

      <span className={classes.main}>
        <span className={classes.title}>{note.title || "未命名筆記"}</span>

        {note.categories.length > 1 && (
          <span className={classes.categories}>
            {note.categories.slice(1).map((category) => (
              <span
                key={category}
                className={`${classes.chip} note-tone-${getCategoryTone(category)}`}
              >
                {category}
              </span>
            ))}
          </span>
        )}
      </span>

      <span className={classes.date}>
        {formatUpdatedAt(note.updatedAt)}
      </span>
    </Link>
  );
}

export default NoteIndexRow;
