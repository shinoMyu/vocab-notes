# Vocab Notes

A personal knowledge base for language learning and programming. It manages English and
Japanese vocabulary, grammar and programming notes, and general study notes.

This project is under active development as a final-year project. The sections below
separate what works today from what is planned.

## Features

Currently implemented:
 
- Vocabulary entry CRUD (Japanese / English)
- Vocabulary workspace: list, detail, and edit views
- Text fields for examples, collocations, etymologies, and usage notes
- Batch import of vocabulary entries
- Tag creation and tag attachment to vocabulary entries
- Vocabulary list in grouped and card views, with client-side keyword search
- Rich-text note editor (Tiptap) for grammar, programming, and general notes
 
In progress / planned:
 
- Notes are still stored in browser localStorage; migration to MySQL is next
- Full-text search (inverted index, Japanese / English / Chinese tokenization, BM25)
- Cross-language relation recommendations

## Tech stack

| Layer    | Stack                                                                 |
| -------- | --------------------------------------------------------------------- |
| Backend  | Java 21, Spring Boot 4.1.1, Spring Data JPA, Lombok, Maven             |
| Database | MySQL 8.0 (`utf8mb4_unicode_ci`)                                       |
| Frontend | React 19, Vite 8, React Router 7, Tiptap 3, lucide-react              |

Search and ranking (inverted index, BM25, Lucene analyzers) are planned, not yet part of
the stack.

## Database structure

Seven tables. Full DDL lives in [`src/main/resources/schema.sql`](src/main/resources/schema.sql).

| Table                  | Purpose                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| `vocabulary_entry` | One row per word: language (`en`/`ja`), term, Chinese explanation, pronunciation, part of speech, frequency (1–10), etymology, usage notes, optional katakana, and inflections. `UNIQUE(language, term)` |
| `vocabulary_collocation` | Collocations of an entry (1:N, ordered)                                                        |
| `vocabulary_example`   | Example sentences and translations of an entry (1:N)                                             |
| `knowledge_note`       | Rich-text notes; `note_type` is `GRAMMAR`, `PROGRAMMING` or `TECHNOLOGY`. Reserved — notes are still in `localStorage` |
| `tag`                  | Shared tag dictionary. `UNIQUE(name, category)`                                                  |
| `note_tag`             | Links a tag to **either** a note **or** an entry (a `CHECK` enforces exactly one target), so both share the same tags |
| `knowledge_relation`   | Generic typed edge between any two nodes (`VOCABULARY` / `NOTE`): `TRANSLATION`, `RELATED` or `REFERENCES`, with `similarity_score` and `is_confirmed` |

In short: an entry owns its collocations and examples; entries and notes share tags through
`note_tag`; `knowledge_relation` is the edge table the planned cross-language linking and
recommendation features will build on.

## Project structure

```
src/
├── main/
│   ├── java/
│   │   └── com/vocabnotes/
│   │       ├── controller/
│   │       ├── service/
│   │       ├── repository/
│   │       ├── entity/
│   │       └── dto/
│   └── resources/
│       ├── application.properties
│       ├── schema.sql
│       ├── static/
│       └── templates/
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
