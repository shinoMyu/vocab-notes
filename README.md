# Vocab Notes

A personal knowledge base for language learning and programming. It manages English and
Japanese vocabulary, grammar and programming notes, and general study notes.

This project is under active development as a final-year project. The sections below
separate what works today from what is planned.

## Features

Currently implemented:

- Vocabulary entry CRUD (Japanese / English)
- Vocabulary workspace: list, detail, and edit views, with sorting (kana / romaji), tags, and many-to-many counterparts
- Text fields for examples, collocations, etymologies, and usage notes
- Tag creation and tag attachment to vocabulary entries
- Vocabulary list in grouped and card views, with client-side keyword search
- Rich-text note editor (Tiptap) with tables, highlights, links, callouts, foldable blocks, images, columns, and sub-notes
- Grammar, programming, and general notes are stored in MySQL through `/api/notes`
- Full-text search over vocabulary entries and notes (`/api/search`), with keyword, BM25, and hybrid ranking modes
- Hybrid ranking that min-max normalizes BM25 and TF-IDF cosine scores and fuses them with weight `alpha`
- Cross-language relation recommendations (TF-IDF cosine similarity, with confirm / ignore)
- Evaluation scripts and results in `evaluation/` (vocabulary and programming-note retrieval, relation recommendations)

## Tech stack

| Layer    | Stack                                                                 |
| -------- | --------------------------------------------------------------------- |
| Backend  | Java 21, Spring Boot 4.1.1, Spring Data JPA, Lombok, Maven             |
| Database | MySQL 8.0 (`utf8mb4_unicode_ci`)                                       |
| Frontend | React 19, Vite 8, React Router 7, Tiptap 3, lucide-react              |

Search uses a self-implemented inverted index, BM25 scorer, and TF-IDF cosine scorer;
Lucene 10 analyzers (Standard, Kuromoji, SmartChinese) are used for tokenization only.

## Database structure

Seven tables. Full DDL lives in [`src/main/resources/schema.sql`](src/main/resources/schema.sql).

| Table                  | Purpose                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| `vocabulary_entry` | One row per word: language (`en`/`ja`), term, Chinese explanation, pronunciation, part of speech, frequency (1–10), etymology, usage notes, optional katakana, and inflections. `UNIQUE(language, term)` |
| `vocabulary_collocation` | Collocations of an entry (1:N, ordered)                                                        |
| `vocabulary_example`   | Example sentences and translations of an entry (1:N)                                             |
| `knowledge_note`       | Rich-text notes; `note_type` is `GRAMMAR`, `PROGRAMMING` or `GENERAL`. Categories are stored as a JSON array string; `parent_id` links a sub-note to its parent (`ON DELETE SET NULL`) |
| `tag`                  | Shared tag dictionary; each tag applies to English, Japanese, or both (`applies_en` / `applies_ja`). `UNIQUE(name, category)` |
| `vocabulary_tag` | Links a tag to a vocabulary entry (`UNIQUE(vocabulary_entry_id, tag_id)`) |
| `knowledge_relation`   | Generic typed edge between any two nodes (`VOCABULARY` / `NOTE`): `TRANSLATION`, `RELATED` or `REFERENCES`, with `similarity_score`, `is_confirmed` and `is_ignored`. `TRANSLATION` stores the manual vocabulary counterparts (many-to-many, one row per pair); `REFERENCES` stores note-to-vocabulary citations; `RELATED` stores the TF-IDF / cosine similarity recommendations |

In short: an entry owns its collocations and examples and is tagged through
`vocabulary_tag`; notes use a fixed category list instead of tags. `knowledge_relation`
stores the many-to-many vocabulary counterparts (`TRANSLATION`), note citations
(`REFERENCES`), and the similarity-based recommendations (`RELATED`).

## Project structure

```
src/
├── main/
│   ├── java/
│   │   └── com/vocabnotes/
│   │       ├── controller/
│   │       ├── service/
│   │       ├── search/
│   │       ├── repository/
│   │       ├── entity/
│   │       └── dto/
│   └── resources/
│       ├── application.properties
│       ├── schema.sql
│       ├── static/
│       └── templates/
evaluation/
frontend/
└── src/
    ├── api/
    ├── assets/
    ├── components/
    ├── data/
    ├── global/
    ├── hooks/
    ├── pages/
    └── utils/
```

## Requirements

- JDK 21
- Maven 3.9+
- Node.js 20+ and npm
- MySQL 8.0+

## Setup

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_ACCOUNT/vocab-notes.git
cd vocab-notes
```

### 2. Database

Create the schema and apply the DDL file. `schema.sql` contains table definitions only,
so it does not create the database itself:

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS vocab_notes CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p vocab_notes < src/main/resources/schema.sql
```

The backend runs with `spring.jpa.hibernate.ddl-auto=validate`, so tables are
not created automatically — the schema must be loaded first.

One-off data migrations live in `docs/sql/`, which is git-ignored along with the author's
other local materials, so those scripts are not part of the repository. For example,
`2026-12-16-related-term-to-knowledge-relation.sql` copies existing `related_term` pairs
into `knowledge_relation` as `TRANSLATION` rows (idempotent, reports unresolved pairs).

### 3. Backend environment

Create a `.env` file in the repository root (it is git-ignored):

```properties
DATABASE_URL=jdbc:mysql://localhost:3306/vocab_notes?useUnicode=true&characterEncoding=UTF-8&serverTimezone=Asia/Taipei
DATABASE_USERNAME=root
DATABASE_PASSWORD=your_password
```

Optional: `PORT` (defaults to `8081`).

### 4. Frontend environment

```bash
cd frontend
cp .env.example .env.local
```

`.env.local` must contain the backend address:

```properties
VITE_API_BASE_URL=http://localhost:8081
```

## Run

Backend (from the repository root):

```bash
mvn spring-boot:run
```

Frontend (in a second terminal):

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The backend allows cross-origin requests from that origin,
so keep the Vite default port unless you also update the `@CrossOrigin` annotations.
