import { useParams } from "react-router-dom";

import NotePageShell from "../../components/NoteEditor/NotePageShell";
import GrammarEditor from "./components/GrammarEditor";
import {
  createGrammarDraft,
  normalizeGrammarNote,
} from "./grammarData";

import "./shared.css";

function buildNewDraft(locationState) {
  const draft = createGrammarDraft(null);

  if (locationState?.language) {
    draft.language = locationState.language;
  }

  if (locationState?.category) {
    draft.categories = [locationState.category];
  }

  return draft;
}

function toGrammarNotePayload(draft) {
  return {
    noteType: "GRAMMAR",
    language: draft.language,
    title: draft.title.trim(),
    categories: draft.categories,
    parentId: draft.parentId ?? null,
    content: draft.content,
    relatedVocabularyIds: draft.relatedVocab.map((item) => item.id),
  };
}

function GrammarNotePage({ noteId }) {
  return (
    <NotePageShell
      config={{
        noteId,
        basePath: "/grammar",
        normalize: normalizeGrammarNote,
        createNewDraft: buildNewDraft,
        createDraftFromSaved: createGrammarDraft,
        toPayload: toGrammarNotePayload,
        titleRequiredMessage: "請先輸入文法標題，再儲存筆記。",
      }}
      backTo="/grammar"
      backLabel="回到文法筆記"
    >
      {({ editorKey, editorProps }) => (
        <GrammarEditor key={editorKey} {...editorProps} />
      )}
    </NotePageShell>
  );
}

function NoteRoute() {
  const { noteId } = useParams();

  return <GrammarNotePage key={noteId} noteId={noteId} />;
}

export default NoteRoute;
