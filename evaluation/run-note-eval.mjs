// 程式筆記檢索評測腳本：讀取程式筆記語料與候選查詢，呼叫後端 /api/search，
// 以 source=note 與 noteType=PROGRAMMING 篩選，比較 keyword 與 bm25 模式。
//
// 用法：
//   node evaluation/run-note-eval.mjs
//   node evaluation/run-note-eval.mjs --base http://localhost:8081 --mode bm25
//   node evaluation/run-note-eval.mjs --mode keyword,bm25 --k 5 --limit 100
//   node evaluation/run-note-eval.mjs --output-prefix programming-note-v2

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseArgs, writeCsv } from "./eval-helpers.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));

const args = parseArgs(process.argv.slice(2));
const base = (args.base ?? "http://localhost:8081").replace(/\/$/, "");

const resolveInput = (value, fallback) =>
  path.resolve(scriptDir, value ?? fallback);

const corpusPath = resolveInput(args.corpus, "programming-note-corpus.json");
const queriesPath = resolveInput(args.queries, "programming-note-queries.json");

const corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8"));
const querySet = JSON.parse(fs.readFileSync(queriesPath, "utf8"));

const source = args.source ?? querySet.source ?? corpus.source ?? "note";
const noteType =
  args["note-type"] ?? querySet.noteType ?? corpus.noteType ?? "PROGRAMMING";
const k = Number(args.k ?? querySet.k ?? 5);
const limit = Number(args.limit ?? 100); // 對應後端 VocabularySearchService.MAX_LIMIT
const outputPrefix = args["output-prefix"] ?? "programming-note";

const requestedModes = [
  ...new Set(
    (args.mode ?? "bm25,keyword")
      .split(",")
      .map((mode) => mode.trim())
      .filter(Boolean)
  ),
];

if (requestedModes.length === 0) {
  throw new Error("--mode 至少需要一個模式（keyword 或 bm25）");
}

const unsupportedModes = requestedModes.filter(
  (mode) => mode !== "keyword" && mode !== "bm25"
);

if (unsupportedModes.length > 0) {
  throw new Error(
    `程式筆記評測僅支援 bm25 與 keyword（收到 ${unsupportedModes.join(", ")}）`
  );
}

if (!Number.isInteger(k) || k < 1) {
  throw new Error(`--k 必須是大於 0 的整數（收到 ${args.k}）`);
}

if (!Number.isInteger(limit) || limit < 1) {
  throw new Error(`--limit 必須是大於 0 的整數（收到 ${args.limit}）`);
}

const corpusIds = new Set(corpus.entries.map((entry) => entry.id));
const entryById = new Map(corpus.entries.map((entry) => [entry.id, entry]));

const titleOf = (id) =>
  entryById.get(id)?.title ?? entryById.get(id)?.term ?? String(id);
const textOf = (entry) =>
  entry?.plainText ?? entry?.chineseExplanation ?? entry?.excerpt ?? "";

for (const query of querySet.queries) {
  if (!Array.isArray(query.relevant)) {
    throw new Error(`查詢 ${query.id} 缺少 relevant 陣列`);
  }

  for (const item of query.relevant) {
    if (!corpusIds.has(item.id)) {
      throw new Error(
        `查詢 ${query.id} 標註的筆記 id ${item.id} 不在評測語料中`
      );
    }
  }
}

const report = {
  base,
  k,
  limit,
  source,
  noteType,
  annotationStatus: querySet.annotationStatus ?? null,
  corpus: path.basename(corpusPath),
  queries: path.basename(queriesPath),
  modes: requestedModes,
  generatedAt: new Date().toISOString(),
};

async function search(query, mode) {
  const params = new URLSearchParams({
    q: query,
    mode,
    limit: String(limit),
    source,
  });

  if (noteType) {
    params.set("noteType", noteType);
  }

  const res = await fetch(`${base}/api/search?${params.toString()}`);

  if (!res.ok) {
    throw new Error(
      `/api/search 回應 ${res.status}（query=${query}, mode=${mode}, source=${source}, noteType=${noteType}）`
    );
  }

  const data = await res.json();

  return (data.results ?? [])
    .filter(
      (item) =>
        item.source === source &&
        (!noteType || item.noteType === noteType) &&
        corpusIds.has(item.id)
    )
    .map((item) => ({
      id: item.id,
      title: item.term ?? titleOf(item.id),
      excerpt: item.chineseExplanation ?? "",
      score: item.score ?? null,
      bm25Score: item.bm25Score ?? null,
    }));
}

// 相關性以 grade >= 1 視為相關；grade 2 為直接對應、grade 1 為部分相關
function scoreQuery(rankedIds, relevant) {
  const relevantSet = new Set(relevant.map((item) => item.id));
  const topK = rankedIds.slice(0, k);
  const hits = topK.filter((id) => relevantSet.has(id));
  const firstHitIndex = topK.findIndex((id) => relevantSet.has(id));

  return {
    precision: topK.length === 0 ? 0 : hits.length / k,
    recall: relevantSet.size === 0 ? 0 : hits.length / relevantSet.size,
    reciprocalRank: firstHitIndex === -1 ? 0 : 1 / (firstHitIndex + 1),
    hits,
    topK,
    ranks: relevant.map((item) => {
      const rank = rankedIds.indexOf(item.id);

      return {
        id: item.id,
        title: titleOf(item.id),
        grade: item.grade,
        rank: rank === -1 ? null : rank + 1,
      };
    }),
  };
}

function average(rows, key) {
  if (rows.length === 0) return 0;

  return rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
}

function summarize(rows) {
  return {
    queries: rows.length,
    precision: average(rows, "precision"),
    recall: average(rows, "recall"),
    mrr: average(rows, "reciprocalRank"),
  };
}

function pct(value) {
  return (value * 100).toFixed(1) + "%";
}

function pad(text, width) {
  return String(text).padEnd(width, " ");
}

for (const mode of requestedModes) {
  const perQuery = [];

  for (const query of querySet.queries) {
    const items = await search(query.query, mode);
    const ranked = items.map((item) => item.id);
    const metrics = scoreQuery(ranked, query.relevant);

    perQuery.push({
      id: query.id,
      query: query.query,
      type: query.type,
      note: query.note ?? "",
      relevant: query.relevant.length,
      ...metrics,
      topKDetails: items.slice(0, k),
    });
  }

  const types = [...new Set(perQuery.map((row) => row.type))];
  const byType = Object.fromEntries(
    types.map((type) => [
      type,
      summarize(perQuery.filter((row) => row.type === type)),
    ])
  );

  report[mode] = { overall: summarize(perQuery), byType, perQuery };
}

// ===== 主控台輸出 =====
console.log(
  `\n程式筆記檢索評測  base=${base}  source=${source}  noteType=${noteType}  k=${k}  limit=${limit}`
);

for (const mode of requestedModes) {
  const { overall, byType, perQuery } = report[mode];

  console.log(`\n===== mode = ${mode} =====`);
  console.log(
    `${pad("查詢", 20)}${pad("類型", 14)}${pad("相關數", 8)}${pad("命中", 6)}${pad("R@5", 8)}${pad("MRR@5", 8)}相關筆記排名`
  );

  for (const row of perQuery) {
    const ranks = row.ranks
      .map((item) => `${item.title}#${item.rank ?? "未進前" + limit}`)
      .join("  ");

    console.log(
      `${pad(row.query, 20)}${pad(row.type, 14)}${pad(row.relevant, 8)}${pad(row.hits.length, 6)}${pad(pct(row.recall), 8)}${pad(row.reciprocalRank.toFixed(3), 8)}${ranks}`
    );
  }

  console.log(
    `\n整體：P@${k}=${pct(overall.precision)}  R@${k}=${pct(overall.recall)}  MRR@${k}=${overall.mrr.toFixed(3)}（${overall.queries} 條查詢）`
  );

  for (const [type, metrics] of Object.entries(byType)) {
    console.log(
      `  ${pad(type, 14)}P@${k}=${pct(metrics.precision)}  R@${k}=${pct(metrics.recall)}  MRR@${k}=${metrics.mrr.toFixed(3)}`
    );
  }
}

// ===== CSV 輸出：復核表與彙總 =====
const reviewModes =
  requestedModes.includes("keyword") && requestedModes.includes("bm25")
    ? [
        "keyword",
        "bm25",
        ...requestedModes.filter((mode) => mode !== "keyword" && mode !== "bm25"),
      ]
    : requestedModes;

const truncate = (text, maxLength = 120) => {
  const chars = [...String(text ?? "").replace(/\s+/g, " ").trim()];

  return chars.length <= maxLength
    ? chars.join("")
    : chars.slice(0, maxLength).join("") + "…";
};

const formatLabeled = (query) =>
  query.relevant
    .map((item) => `${item.id}:${titleOf(item.id)}(${item.grade})`)
    .join("; ");

const formatExplanation = (query) =>
  query.relevant
    .map((item) => {
      const entry = entryById.get(item.id);
      const text = truncate(textOf(entry), 100);

      return `${titleOf(item.id)} — ${text}`;
    })
    .join(" | ");

const formatTopK = (row) =>
  row.topK
    .slice(0, k)
    .map((id) => `${id}:${titleOf(id)}`)
    .join("; ");

const reviewHeader = [
  "查詢ID",
  "查詢",
  "類型",
  "標註",
  "標註筆記摘要",
  ...reviewModes.flatMap((mode) => [
    `${mode}前${k}`,
    `${mode} Recall@${k}`,
  ]),
  "人工確認",
];

const reviewRows = querySet.queries.map((query) => {
  const base = [
    query.id,
    query.query,
    query.type,
    formatLabeled(query),
    formatExplanation(query),
  ];

  const cells = reviewModes.flatMap((mode) => {
    const row = report[mode].perQuery.find((item) => item.id === query.id);

    return [formatTopK(row), row.recall.toFixed(4)];
  });

  return [...base, ...cells, querySet.annotationStatus === "confirmed" ? "已確認" : ""];
});

const reviewPath = path.join(scriptDir, `${outputPrefix}-review.csv`);
writeCsv(reviewPath, reviewHeader, reviewRows);

const summaryHeader = ["mode", "type", "queries", `P@${k}`, `R@${k}`, `MRR@${k}`];
const summaryRows = [];

for (const mode of requestedModes) {
  const { overall, byType } = report[mode];

  summaryRows.push([
    mode,
    "ALL",
    overall.queries,
    overall.precision.toFixed(4),
    overall.recall.toFixed(4),
    overall.mrr.toFixed(4),
  ]);

  for (const [type, metrics] of Object.entries(byType)) {
    summaryRows.push([
      mode,
      type,
      metrics.queries,
      metrics.precision.toFixed(4),
      metrics.recall.toFixed(4),
      metrics.mrr.toFixed(4),
    ]);
  }
}

const summaryPath = path.join(scriptDir, `${outputPrefix}-summary.csv`);
writeCsv(summaryPath, summaryHeader, summaryRows);

const resultsPath = path.join(scriptDir, `${outputPrefix}-results.json`);
fs.writeFileSync(resultsPath, JSON.stringify(report, null, 2) + "\n", "utf8");

console.log(`\n結果已寫入 ${resultsPath}`);
console.log(`復核表：${reviewPath}`);
console.log(`彙總表：${summaryPath}`);
