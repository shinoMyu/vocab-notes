// 檢索評測腳本：讀取 corpus.json / queries.json，呼叫後端 /api/search，
// 計算 Precision@5、Recall@5、MRR@5，並比較 bm25 與 keyword 兩種模式。
//
// 用法：
//   node evaluation/run-eval.mjs
//   node evaluation/run-eval.mjs --base http://localhost:8081 --mode bm25
//   node evaluation/run-eval.mjs --k 5 --limit 100

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (!token.startsWith("--")) continue;

    const key = token.slice(2);
    const value = argv[i + 1]?.startsWith("--") ? "true" : argv[i + 1];

    args[key] = value ?? "true";

    if (value !== undefined && !value.startsWith("--")) i += 1;
  }

  return args;
}

const args = parseArgs(process.argv.slice(2));
const base = (args.base ?? "http://localhost:8081").replace(/\/$/, "");
const modes = (args.mode ?? "bm25,keyword").split(",").map((m) => m.trim());
const limit = Number(args.limit ?? 100);

const corpus = JSON.parse(
  fs.readFileSync(path.join(scriptDir, "corpus.json"), "utf8")
);
const querySet = JSON.parse(
  fs.readFileSync(path.join(scriptDir, "queries.json"), "utf8")
);

const k = Number(args.k ?? querySet.k ?? 5);
const corpusIds = new Set(corpus.entries.map((entry) => entry.id));
const termById = new Map(corpus.entries.map((entry) => [entry.id, entry]));

async function search(query, mode) {
  const params = new URLSearchParams({
    q: query,
    mode,
    limit: String(limit),
  });

  const res = await fetch(`${base}/api/search?${params.toString()}`);

  if (!res.ok) {
    throw new Error(`/api/search 回應 ${res.status}（query=${query}, mode=${mode}）`);
  }

  const data = await res.json();

  return (data.results ?? [])
    .map((item) => item.id)
    .filter((id) => corpusIds.has(id));
}

// 相關性以 grade >= 1 視為相關；grade 2 為直接對譯、grade 1 為部分相關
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
        term: termById.get(item.id)?.term ?? String(item.id),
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

function csvCell(value) {
  const text = String(value ?? "");

  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function writeCsv(fileName, header, rows) {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(","));

  fs.writeFileSync(
    path.join(scriptDir, fileName),
    "\uFEFF" + lines.join("\n") + "\n",
    "utf8"
  );

  return fileName;
}

const report = { base, k, limit, modes, generatedAt: new Date().toISOString() };

for (const mode of modes) {
  const perQuery = [];

  for (const query of querySet.queries) {
    const ranked = await search(query.query, mode);
    const metrics = scoreQuery(ranked, query.relevant);

    perQuery.push({
      id: query.id,
      query: query.query,
      type: query.type,
      relevant: query.relevant.length,
      ...metrics,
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
console.log(`\n檢索評測  base=${base}  k=${k}  limit=${limit}`);

for (const mode of modes) {
  const { overall, byType, perQuery } = report[mode];

  console.log(`\n===== mode = ${mode} =====`);
  console.log(
    `${pad("查詢", 14)}${pad("類型", 12)}${pad("相關數", 8)}${pad("命中", 6)}${pad("R@5", 8)}${pad("MRR@5", 8)}相關詞條排名`
  );

  for (const row of perQuery) {
    const ranks = row.ranks
      .map((item) => `${item.term}#${item.rank ?? "未進前" + limit}`)
      .join("  ");

    console.log(
      `${pad(row.query, 14)}${pad(row.type, 12)}${pad(row.relevant, 8)}${pad(row.hits.length, 6)}${pad(pct(row.recall), 8)}${pad(row.reciprocalRank.toFixed(3), 8)}${ranks}`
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
const compareModes = modes.includes("bm25") && modes.includes("keyword");

const formatLabeled = (query) =>
  query.relevant
    .map((item) => `${item.id}:${termById.get(item.id)?.term ?? "?"}(${item.grade})`)
    .join("; ");

const formatExplanation = (query) =>
  query.relevant
    .map((item) => {
      const entry = termById.get(item.id);
      const text = entry?.chineseExplanation ?? "";

      return `${entry?.term ?? item.id} — ${text.replace(/\s*\n\s*/g, " / ")}`;
    })
    .join(" | ");

const formatTopK = (row) =>
  row.topK
    .slice(0, k)
    .map((id) => `${id}:${termById.get(id)?.term ?? "?"}`)
    .join("; ");

const reviewHeader = compareModes
  ? ["查詢ID", "查詢", "類型", "標註", "標註詞條釋義", "keyword前5", "bm25前5", `keyword Recall@${k}`, `bm25 Recall@${k}`, "人工確認"]
  : ["查詢ID", "查詢", "類型", "標註", "標註詞條釋義", `${modes[0]}前${k}`, `${modes[0]} Recall@${k}`, "人工確認"];

const reviewRows = querySet.queries.map((query) => {
  const rows = modes.map((mode) => report[mode].perQuery.find((row) => row.id === query.id));
  const base = [query.id, query.query, query.type, formatLabeled(query), formatExplanation(query)];

  if (compareModes) {
    return [...base, formatTopK(rows[0]), formatTopK(rows[1]), rows[0].recall.toFixed(4), rows[1].recall.toFixed(4), ""];
  }

  return [...base, formatTopK(rows[0]), rows[0].recall.toFixed(4), ""];
});

writeCsv("review.csv", reviewHeader, reviewRows);

const summaryHeader = ["mode", "type", "queries", `P@${k}`, `R@${k}`, `MRR@${k}`];
const summaryRows = [];

for (const mode of modes) {
  const { overall, byType } = report[mode];

  summaryRows.push([mode, "ALL", overall.queries, overall.precision.toFixed(4), overall.recall.toFixed(4), overall.mrr.toFixed(4)]);

  for (const [type, metrics] of Object.entries(byType)) {
    summaryRows.push([mode, type, metrics.queries, metrics.precision.toFixed(4), metrics.recall.toFixed(4), metrics.mrr.toFixed(4)]);
  }
}

writeCsv("summary.csv", summaryHeader, summaryRows);

const outPath = path.join(scriptDir, "results.json");
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");
console.log(`\n結果已寫入 ${outPath}`);
console.log(`復核表：${path.join(scriptDir, "review.csv")}`);
console.log(`彙總表：${path.join(scriptDir, "summary.csv")}`);
