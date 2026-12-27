// 關聯推薦評測：讀取 recommendation-review.csv 的人工標註，對抽樣來源詞條的
// 跨語言推薦清單計算 Precision@5、Recall@5、MRR@5、nDCG@5 與覆蓋率，
// 並掃描不同相似度門檻。標註只需涵蓋每個抽樣來源的前 5 名候選
// （由 build-recommendation-review.mjs 產生）；較高門檻的推薦清單一定是
// 最低門檻前 5 名的前綴，因此其餘候選詞條對不影響任何門檻的排序。
//
// 用法：
//   node evaluation/run-recommendation-eval.mjs
//   node evaluation/run-recommendation-eval.mjs --from 0.01 --to 0.30 --step 0.01
//   node evaluation/run-recommendation-eval.mjs --review path/to/review.csv

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MAX_RECOMMENDATIONS,
  SIMILARITY_THRESHOLD,
  loadRecommendationCorpus,
  pairKey,
  parseCsv,
  readCsvText,
  sampleSourceIds,
  scoreAllCandidatePairs,
} from "./recommendation-lib.mjs";
import { parseArgs, writeCsv } from "./eval-helpers.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));

const args = parseArgs(process.argv.slice(2));
const k = MAX_RECOMMENDATIONS;
const from = Number(args.from ?? 0.01);
const to = Number(args.to ?? 0.3);
const step = Number(args.step ?? 0.01);
const reviewArg = args.review ?? "recommendation-review.csv";
const reviewPath = path.isAbsolute(reviewArg)
  ? reviewArg
  : path.join(scriptDir, reviewArg);

const corpus = loadRecommendationCorpus();
const sourceIds = sampleSourceIds(corpus);
const languageById = new Map(
  corpus.entries.map((entry) => [entry.id, entry.language])
);
const termById = new Map(
  corpus.entries.map((entry) => [entry.id, entry.term])
);
const candidatePairs = scoreAllCandidatePairs(corpus);

if (!fs.existsSync(reviewPath)) {
  throw new Error(`找不到標註檔：${reviewPath}（請先執行 build-recommendation-review.mjs）`);
}

const rows = parseCsv(readCsvText(reviewPath));

if (rows.length < 2) {
  throw new Error("標註檔沒有資料列");
}

const header = rows[0].map((cell) => cell.trim());
const columnIndex = (name) => {
  const index = header.indexOf(name);

  if (index === -1) {
    throw new Error(`標註檔缺少欄位「${name}」`);
  }
  return index;
};

const indexNo = columnIndex("編號");
const indexFirstId = columnIndex("詞條1_ID");
const indexSecondId = columnIndex("詞條2_ID");
const indexLabel = columnIndex("標註");
const indexConfirm = header.indexOf("人工確認");

const goldByPair = new Map();
const emptyLabels = [];
const invalidLabels = [];
const labelCounts = { 0: 0, 1: 0, 2: 0 };
let confirmedCount = 0;

for (const [offset, row] of rows.slice(1).entries()) {
  const label = (row[indexLabel] ?? "").trim();
  const rowLabel = row[indexNo]?.trim() || `第 ${offset + 2} 列`;

  if (label === "") {
    emptyLabels.push(rowLabel);
    continue;
  }
  if (!["0", "1", "2"].includes(label)) {
    invalidLabels.push(`${rowLabel}(${label})`);
    continue;
  }

  if ((row[indexConfirm] ?? "").trim() === "已確認") confirmedCount += 1;

  const firstId = Number(row[indexFirstId]);
  const secondId = Number(row[indexSecondId]);

  goldByPair.set(pairKey(firstId, secondId), {
    firstId,
    secondId,
    grade: Number(label),
  });
  labelCounts[label] += 1;
}

if (emptyLabels.length > 0 || invalidLabels.length > 0) {
  const messages = [];

  if (emptyLabels.length > 0) {
    messages.push(
      `尚有 ${emptyLabels.length} 列未填「標註」：${emptyLabels.join("、")}`
    );
  }
  if (invalidLabels.length > 0) {
    messages.push(
      `「標註」只能是 2、1、0：${invalidLabels.join("、")}`
    );
  }
  throw new Error(messages.join("\n"));
}

const poolKeys = new Set();

for (const sourceId of sourceIds) {
  const candidates = [];

  for (const pair of candidatePairs) {
    if (pair.aId === sourceId) candidates.push({ other: pair.bId, pair });
    else if (pair.bId === sourceId) candidates.push({ other: pair.aId, pair });
  }

  candidates.sort(
    (first, second) =>
      second.pair.score - first.pair.score || first.other - second.other
  );

  for (const { pair } of candidates.slice(0, k)) {
    poolKeys.add(pairKey(pair.aId, pair.bId));
  }
}

const unlabeledPool = [...poolKeys].filter((key) => !goldByPair.has(key));

if (unlabeledPool.length > 0) {
  throw new Error(
    `有 ${unlabeledPool.length} 對抽樣候選詞條對不在標註檔中：` +
      unlabeledPool.join("、")
  );
}

const annotationStatus =
  goldByPair.size > 0 && confirmedCount === goldByPair.size
    ? "confirmed"
    : null;

const relevantBySource = new Map();

function addRelevant(sourceId, targetId, grade) {
  if (!relevantBySource.has(sourceId)) {
    relevantBySource.set(sourceId, new Map());
  }
  relevantBySource.get(sourceId).set(targetId, grade);
}

for (const { firstId, secondId, grade } of goldByPair.values()) {
  if (grade >= 1) {
    addRelevant(firstId, secondId, grade);
    addRelevant(secondId, firstId, grade);
  }
}

function average(values) {
  if (values.length === 0) return 0;

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function aggregate(sourceIds, rankedBySource) {
  const precisions = [];
  const recalls = [];
  const reciprocalRanks = [];
  const ndcgs = [];
  let withResults = 0;
  let totalRecommendations = 0;
  let relevantSources = 0;

  for (const sourceId of sourceIds) {
    const ranked = rankedBySource.get(sourceId) ?? [];
    const relevant = relevantBySource.get(sourceId) ?? new Map();

    if (ranked.length > 0) withResults += 1;
    totalRecommendations += ranked.length;

    const hits = ranked.filter((item) => relevant.has(item.id));
    precisions.push(hits.length / k);

    if (relevant.size === 0) continue;

    relevantSources += 1;
    recalls.push(hits.length / relevant.size);

    const firstHitIndex = ranked.findIndex((item) => relevant.has(item.id));
    reciprocalRanks.push(
      firstHitIndex === -1 ? 0 : 1 / (firstHitIndex + 1)
    );

    let dcg = 0;
    ranked.forEach((item, index) => {
      const gain = relevant.get(item.id) ?? 0;
      if (gain > 0) dcg += gain / Math.log2(index + 2);
    });

    let idcg = 0;
    [...relevant.values()]
      .sort((first, second) => second - first)
      .slice(0, k)
      .forEach((gain, index) => {
        idcg += gain / Math.log2(index + 2);
      });

    ndcgs.push(idcg === 0 ? 0 : dcg / idcg);
  }

  return {
    sources: sourceIds.length,
    relevantSources,
    coverage: sourceIds.length === 0 ? 0 : withResults / sourceIds.length,
    avgCandidates:
      sourceIds.length === 0 ? 0 : totalRecommendations / sourceIds.length,
    precision: average(precisions),
    recall: recalls.length === 0 ? null : average(recalls),
    mrr: reciprocalRanks.length === 0 ? null : average(reciprocalRanks),
    ndcg: ndcgs.length === 0 ? null : average(ndcgs),
  };
}

function rankedLists(threshold) {
  const rankedBySource = new Map(
    sourceIds.map((sourceId) => [sourceId, []])
  );

  for (const pair of candidatePairs) {
    if (pair.score < threshold - 1e-12) continue;

    rankedBySource.get(pair.aId)?.push({ id: pair.bId, score: pair.score });
    rankedBySource.get(pair.bId)?.push({ id: pair.aId, score: pair.score });
  }

  for (const list of rankedBySource.values()) {
    list.sort(
      (first, second) =>
        second.score - first.score || first.id - second.id
    );
    list.length = Math.min(list.length, k);
  }

  return rankedBySource;
}

const thresholdCount = Math.round((to - from) / step);
const thresholds = [];

for (let index = 0; index <= thresholdCount; index += 1) {
  const value = Number((from + index * step).toFixed(4));
  if (value <= to + 1e-9) thresholds.push(value);
}

const evaluationRows = thresholds.map((threshold) => {
  const ranked = rankedLists(threshold);

  return {
    threshold,
    all: aggregate(sourceIds, ranked),
    enToJa: aggregate(
      sourceIds.filter((sourceId) => languageById.get(sourceId) === "en"),
      ranked
    ),
    jaToEn: aggregate(
      sourceIds.filter((sourceId) => languageById.get(sourceId) === "ja"),
      ranked
    ),
  };
});

const pct = (value) => (value === null ? "-" : (value * 100).toFixed(1) + "%");
const fixed = (value) => (value === null ? "-" : value.toFixed(3));
const pad = (text, width) => String(text).padEnd(width, " ");

console.log(
  `\n推薦評測  corpus=${corpus.entries.length} 筆  抽樣來源=${sourceIds.length}  k=${k}  候選詞條對(全語料)=${candidatePairs.length}  標註詞條對=${goldByPair.size}` +
    `（2:${labelCounts[2]} / 1:${labelCounts[1]} / 0:${labelCounts[0]}）` +
    `  人工確認=${annotationStatus === "confirmed" ? `已確認 ${confirmedCount}/${goldByPair.size}` : `未確認 ${confirmedCount}/${goldByPair.size}`}`
);
console.log(
  `\n${pad("門檻", 8)}${pad("覆蓋率", 10)}${pad("平均推薦", 10)}${pad("P@5", 10)}${pad("R@5", 10)}${pad("MRR@5", 10)}${pad("nDCG@5", 10)}相關詞條來源數`
);

for (const row of evaluationRows) {
  const metrics = row.all;
  const marker =
    Math.abs(row.threshold - SIMILARITY_THRESHOLD) < 1e-9
      ? `  ← 目前門檻 ${SIMILARITY_THRESHOLD.toFixed(2)}`
      : "";

  console.log(
    `${pad(row.threshold.toFixed(2), 8)}${pad(pct(metrics.coverage), 10)}${pad(metrics.avgCandidates.toFixed(2), 10)}${pad(pct(metrics.precision), 10)}${pad(pct(metrics.recall), 10)}${pad(fixed(metrics.mrr), 10)}${pad(fixed(metrics.ndcg), 10)}${metrics.relevantSources}${marker}`
  );
}

const bestRow = evaluationRows
  .filter((row) => row.all.ndcg !== null)
  .sort((first, second) => second.all.ndcg - first.all.ndcg)[0];

if (bestRow) {
  console.log(
    `\nnDCG@5 最高的門檻：${bestRow.threshold.toFixed(2)}（nDCG@5=${fixed(bestRow.all.ndcg)}, R@5=${pct(bestRow.all.recall)}, MRR@5=${fixed(bestRow.all.mrr)}, 覆蓋率=${pct(bestRow.all.coverage)}）`
  );
  console.log(
    `  英文→日文：P@5=${pct(bestRow.enToJa.precision)} R@5=${pct(bestRow.enToJa.recall)} MRR@5=${fixed(bestRow.enToJa.mrr)} nDCG@5=${fixed(bestRow.enToJa.ndcg)} 覆蓋率=${pct(bestRow.enToJa.coverage)}`
  );
  console.log(
    `  日文→英文：P@5=${pct(bestRow.jaToEn.precision)} R@5=${pct(bestRow.jaToEn.recall)} MRR@5=${fixed(bestRow.jaToEn.mrr)} nDCG@5=${fixed(bestRow.jaToEn.ndcg)} 覆蓋率=${pct(bestRow.jaToEn.coverage)}`
  );
}

const summaryHeader = [
  "threshold",
  "direction",
  "sources",
  "relevant_sources",
  "coverage",
  "avg_candidates",
  `P@${k}`,
  `R@${k}`,
  `MRR@${k}`,
  `nDCG@${k}`,
];
const summaryRows = [];

for (const row of evaluationRows) {
  for (const [direction, metrics] of [
    ["ALL", row.all],
    ["en→ja", row.enToJa],
    ["ja→en", row.jaToEn],
  ]) {
    summaryRows.push([
      row.threshold.toFixed(2),
      direction,
      metrics.sources,
      metrics.relevantSources,
      metrics.coverage.toFixed(4),
      metrics.avgCandidates.toFixed(4),
      metrics.precision.toFixed(4),
      metrics.recall === null ? "" : metrics.recall.toFixed(4),
      metrics.mrr === null ? "" : metrics.mrr.toFixed(4),
      metrics.ndcg === null ? "" : metrics.ndcg.toFixed(4),
    ]);
  }
}

const summaryPath = path.join(scriptDir, "recommendation-summary.csv");
writeCsv(summaryPath, summaryHeader, summaryRows);

const resultsPath = path.join(scriptDir, "recommendation-results.json");
fs.writeFileSync(
  resultsPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      corpusSize: corpus.entries.length,
      sampledSourceCount: sourceIds.length,
      candidatePairs: candidatePairs.length,
      poolPairs: poolKeys.size,
      labeledPairs: goldByPair.size,
      labelCounts,
      annotationStatus,
      k,
      thresholds: evaluationRows,
    },
    null,
    2
  ) + "\n",
  "utf8"
);

console.log(`\n摘要表：${summaryPath}`);
console.log(`結果：${resultsPath}`);
