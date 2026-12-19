import { useParams } from "react-router-dom";

import NoteEditor from "../../components/NoteEditor";
import NotePageShell from "../../components/NoteEditor/NotePageShell";
import ParentNoteField from "../../components/NoteEditor/ParentNoteField";
import {
  PROGRAMMING_CATEGORIES,
  createProgrammingDraft,
  createProgrammingDraftFromState,
  getCategoryTone,
  normalizeProgrammingNote,
  toProgrammingNotePayload,
} from "./noteData";

function ProgrammingNotePage({ noteId }) {
  return (
    <NotePageShell
      config={{
        noteId,
        basePath: "/programming",
        normalize: normalizeProgrammingNote,
        createNewDraft: createProgrammingDraftFromState,
        createDraftFromSaved: createProgrammingDraft,
        toPayload: toProgrammingNotePayload,
        titleRequiredMessage: "請先輸入筆記標題，再儲存筆記。",
      }}
      backTo="/programming"
      backLabel="回到程式筆記"
    >
      {({ editorKey, isEditing, editorProps }) => {
        const meta = (
          <div className="note-meta">
            <div className="note-meta-group note-meta-grow">
              <span className="note-meta-label">分類</span>

              <div className="note-category-options">
                {PROGRAMMING_CATEGORIES.map((category) => {
                  const isActive =
                    editorProps.draft.categories.includes(category);

                  if (!isEditing) {
                    if (!isActive) return null;

                    return (
                      <span
                        key={category}
                        className={`note-category-chip note-category-chip-view note-tone-${getCategoryTone(category)} is-active`}
                      >
                        {category}
                      </span>
                    );
                  }

                  return (
                    <button
                      key={category}
                      type="button"
                      className={`note-category-chip note-tone-${getCategoryTone(category)} ${isActive ? "is-active" : ""}`}
                      aria-pressed={isActive}
                      onClick={() => {
                        const categories = isActive
                          ? editorProps.draft.categories.filter(
                              (item) => item !== category
                            )
                          : [...editorProps.draft.categories, category];

                        editorProps.onChange({ categories });
                      }}
                    >
                      {category}
                    </button>
                  );
                })}

                {!isEditing && editorProps.draft.categories.length === 0 && (
                  <span className="note-category-empty">未分類</span>
                )}
              </div>

              {isEditing && editorProps.draft.categories.length > 1 && (
                <div className="note-primary-category">
                  <span>主分類</span>

                  <div className="note-primary-options">
                    {editorProps.draft.categories.map((category) => {
                      const isPrimary =
                        editorProps.draft.categories[0] === category;

                      return (
                        <button
                          key={category}
                          type="button"
                          className={`note-category-chip note-tone-${getCategoryTone(category)} ${isPrimary ? "is-active" : ""}`}
                          aria-pressed={isPrimary}
                          onClick={() =>
                            editorProps.onChange({
                              categories: [
                                category,
                                ...editorProps.draft.categories.filter(
                                  (item) => item !== category
                                ),
                              ],
                            })
                          }
                        >
                          {category}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <ParentNoteField
              noteType="PROGRAMMING"
              basePath="/programming"
              draft={editorProps.draft}
              isEditing={isEditing}
              onChange={editorProps.onChange}
            />
          </div>
        );

        return (
          <NoteEditor
            key={editorKey}
            {...editorProps}
            backLabel="程式筆記"
            titleLabel="筆記標題"
            titlePlaceholder="輸入標題"
            contentPlaceholder="寫下重點、做法、範例程式碼，或踩過的坑…"
            proseLabel="程式筆記內容"
            meta={meta}
          />
        );
      }}
    </NotePageShell>
  );
}

function NoteRoute() {
  const { noteId } = useParams();

  return <ProgrammingNotePage key={noteId} noteId={noteId} />;
}

export default NoteRoute;
