// 檢索評測腳本：讀取 corpus.json / queries.json，呼叫後端 /api/search，
// 計算 Precision@5、Recall@5、MRR@5，並比較 keyword、bm25 與 hybrid 模式。
//
// 用法：
//   node evaluation/run-eval.mjs
//   node evaluation/run-eval.mjs --base http://localhost:8081 --mode bm25
//   node evaluation/run-eval.mjs --k 5 --limit 100
//   node evaluation/run-eval.mjs --mode keyword,bm25,hybrid --alphas 0.3,0.5,0.7,0.9
//   node evaluation/run-eval.mjs --mode hybrid --alpha 0.7
//   node evaluation/run-eval.mjs --corpus corpus-v2.json --queries queries-v2.json --output-prefix vocab-v2

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseArgs, writeCsv } from "./eval-helpers.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));

const args = parseArgs(process.argv.slice(2));
const base = (args.base ?? "http://localhost:8081").replace(/\/$/, "");
const resolveInput = (value, fallback) => path.resolve(scriptDir, value ?? fallback);
const corpusPath = resolveInput(args.corpus, "corpus.json");
const queriesPath = resolveInput(args.queries, "queries.json");
const outputPrefix = args["output-prefix"];
const outputPath = (name) =>
  path.join(scriptDir, outputPrefix ? `${outputPrefix}-${name}` : name);
const requestedModes = (args.mode ?? "bm25,keyword")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const limit = Number(args.limit ?? 100); // 預設對應後端 VocabularySearchService.MAX_LIMIT

function parseAlphaList(raw) {
  const list = String(raw)
    .split(",")
    .map((value) => Number(value.trim()));

  if (list.length === 0 || list.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error(`--alphas 必須是 0 到 1 之間的數字清單（收到 ${raw}）`);
  }

  return list;
}

function buildRuns() {
  const runs = [];

  for (const mode of requestedModes) {
    if (mode === "hybrid" && args.alphas !== undefined) {
      for (const alpha of parseAlphaList(args.alphas)) {
        runs.push({ key: `hybrid@${alpha}`, mode, alpha });
      }
      continue;
    }

    if (mode === "hybrid" && args.alpha !== undefined) {
      const alpha = Number(args.alpha);

      if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
        throw new Error(`--alpha 必須是 0 到 1 之間的數字（收到 ${args.alpha}）`);
      }

      runs.push({ key: `hybrid@${alpha}`, mode, alpha });
      continue;
    }

    runs.push({ key: mode, mode, alpha: null });
  }

  return runs;
}

const runs = buildRuns();
const modeKeys = runs.map((run) => run.key);

const corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8"));
const querySet = JSON.parse(fs.readFileSync(queriesPath, "utf8"));

const k = Number(args.k ?? querySet.k ?? 5);
const corpusIds = new Set(corpus.entries.map((entry) => entry.id));
const termById = new Map(corpus.entries.map((entry) => [entry.id, entry]));

async function search(query, run) {
  const params = new URLSearchParams({
    q: query,
    mode: run.mode,
    limit: String(limit),
    source: "vocabulary",
  });

  if (run.alpha !== null) {
    params.set("alpha", String(run.alpha));
  }

  const res = await fetch(`${base}/api/search?${params.toString()}`);

  if (!res.ok) {
    throw new Error(`/api/search 回應 ${res.status}（query=${query}, mode=${run.mode}, alpha=${run.alpha ?? "-"}）`);
  }

  const data = await res.json();

  return (data.results ?? [])
    .filter((item) => item.source === "vocabulary" && corpusIds.has(item.id))
    .map((item) => ({
      id: item.id,
      score: item.score ?? null,
      bm25Score: item.bm25Score ?? null,
      cosineScore: item.cosineScore ?? null,
      hybridScore: item.hybridScore ?? null,
    }));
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

const report = {
  base,
  k,
  limit,
  corpus: path.basename(corpusPath),
  queries: path.basename(queriesPath),
  modes: modeKeys,
  runs: runs.map((run) => ({ key: run.key, mode: run.mode, alpha: run.alpha })),
  generatedAt: new Date().toISOString(),
};

for (const run of runs) {
  const perQuery = [];

  for (const query of querySet.queries) {
    const items = await search(query.query, run);
    const ranked = items.map((item) => item.id);
    const metrics = scoreQuery(ranked, query.relevant);

    perQuery.push({
      id: query.id,
      query: query.query,
      type: query.type,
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

  report[run.key] = { overall: summarize(perQuery), byType, perQuery };
}

// ===== 主控台輸出 =====
console.log(`\n檢索評測  base=${base}  k=${k}  limit=${limit}`);

for (const run of runs) {
  const { overall, byType, perQuery } = report[run.key];

  console.log(`\n===== mode = ${run.key} =====`);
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
const compareModes = modeKeys.includes("bm25") && modeKeys.includes("keyword");

const reviewColumns = compareModes
  ? [
      ...["keyword", "bm25"].map((mode) => ({ key: mode, label: mode })),
      ...modeKeys
        .filter((key) => key !== "keyword" && key !== "bm25")
        .map((key) => ({ key, label: key })),
    ]
  : modeKeys.map((key) => ({ key, label: key }));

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

const reviewHeader = [
  "查詢ID",
  "查詢",
  "類型",
  "標註",
  "標註詞條釋義",
  ...reviewColumns.flatMap((column) => [
    `${column.label}前${k}`,
    `${column.label} Recall@${k}`,
  ]),
  "人工確認",
];

const reviewRows = querySet.queries.map((query) => {
  const base = [query.id, query.query, query.type, formatLabeled(query), formatExplanation(query)];

  const cells = reviewColumns.flatMap((column) => {
    const row = report[column.key].perQuery.find((item) => item.id === query.id);

    return [formatTopK(row), row.recall.toFixed(4)];
  });

  return [...base, ...cells, ""];
});

const reviewPath = outputPath("review.csv");
writeCsv(reviewPath, reviewHeader, reviewRows);

const summaryHeader = ["mode", "type", "queries", `P@${k}`, `R@${k}`, `MRR@${k}`];
const summaryRows = [];

for (const key of modeKeys) {
  const { overall, byType } = report[key];

  summaryRows.push([key, "ALL", overall.queries, overall.precision.toFixed(4), overall.recall.toFixed(4), overall.mrr.toFixed(4)]);

  for (const [type, metrics] of Object.entries(byType)) {
    summaryRows.push([key, type, metrics.queries, metrics.precision.toFixed(4), metrics.recall.toFixed(4), metrics.mrr.toFixed(4)]);
  }
}

const summaryPath = outputPath("summary.csv");
writeCsv(summaryPath, summaryHeader, summaryRows);

const outPath = outputPath("results.json");
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");
console.log(`\n結果已寫入 ${outPath}`);
console.log(`復核表：${reviewPath}`);
console.log(`彙總表：${summaryPath}`);
