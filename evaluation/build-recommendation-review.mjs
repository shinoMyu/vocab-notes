// 產生關聯推薦的人工標註表：以語料快照抽樣的來源詞條為準，取每個來源
// 相似度 > 0 的前 5 名跨語言候選詞條對（門檻提高時前 5 名只會是這份
// 清單的前綴），匯出 recommendation-review.csv（人工在「標註」欄填 2 / 1 / 0）。
// 若標註檔已存在，會依詞條對沿用既有標註。
//
// 用法：
//   node evaluation/build-recommendation-review.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MAX_RECOMMENDATIONS,
  loadRecommendationCorpus,
  pairKey,
  parseCsv,
  readCsvText,
  sampleSourceIds,
  scoreAllCandidatePairs,
} from "./recommendation-lib.mjs";
import { writeCsv } from "./eval-helpers.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const corpus = loadRecommendationCorpus();
const sourceIds = sampleSourceIds(corpus);
const pairs = scoreAllCandidatePairs(corpus);
const entryById = new Map(corpus.entries.map((entry) => [entry.id, entry]));

const languageLabel = (language) => (language === "en" ? "英文" : "日文");
const flatten = (text) => (text ?? "").replace(/\s*\n\s*/g, " / ").trim();

const header = [
  "編號",
  "詞條1_ID",
  "詞條1",
  "語言1",
  "中文釋義1",
  "詞條2_ID",
  "詞條2",
  "語言2",
  "中文釋義2",
  "相似度",
  "共享bigram",
  "標註",
  "備註",
  "人工確認",
];

const reviewPath = path.join(scriptDir, "recommendation-review.csv");
const previousLabels = new Map();

if (fs.existsSync(reviewPath)) {
  const previousRows = parseCsv(readCsvText(reviewPath));
  const previousHeader = previousRows[0].map((cell) => cell.trim());
  const firstIdIndex = previousHeader.indexOf("詞條1_ID");
  const secondIdIndex = previousHeader.indexOf("詞條2_ID");
  const labelIndex = previousHeader.indexOf("標註");
  const noteIndex = previousHeader.indexOf("備註");
  const confirmIndex = previousHeader.indexOf("人工確認");

  if (firstIdIndex !== -1 && secondIdIndex !== -1 && labelIndex !== -1) {
    for (const row of previousRows.slice(1)) {
      const label = (row[labelIndex] ?? "").trim();

      if (!["0", "1", "2"].includes(label)) continue;

      previousLabels.set(
        pairKey(Number(row[firstIdIndex]), Number(row[secondIdIndex])),
        {
          label,
          note: (row[noteIndex] ?? "").trim(),
          confirm: (confirmIndex === -1 ? "" : row[confirmIndex] ?? "").trim(),
        }
      );
    }
  }
}

const pool = new Map();

for (const sourceId of sourceIds) {
  const candidates = [];

  for (const pair of pairs) {
    if (pair.aId === sourceId) candidates.push({ other: pair.bId, pair });
    else if (pair.bId === sourceId) candidates.push({ other: pair.aId, pair });
  }

  candidates.sort(
    (first, second) =>
      second.pair.score - first.pair.score || first.other - second.other
  );

  for (const { pair } of candidates.slice(0, MAX_RECOMMENDATIONS)) {
    pool.set(pairKey(pair.aId, pair.bId), pair);
  }
}

const pooledPairs = [...pool.values()].sort(
  (first, second) =>
    second.score - first.score ||
    first.aId - second.aId ||
    first.bId - second.bId
);

const rows = pooledPairs.map((pair, index) => {
  const first = entryById.get(pair.aId);
  const second = entryById.get(pair.bId);
  const previous = previousLabels.get(pairKey(pair.aId, pair.bId));

  return [
    `P${String(index + 1).padStart(3, "0")}`,
    first.id,
    first.term,
    languageLabel(first.language),
    flatten(first.chineseExplanation),
    second.id,
    second.term,
    languageLabel(second.language),
    flatten(second.chineseExplanation),
    pair.score.toFixed(4),
    pair.shared.join("、"),
    previous?.label ?? "",
    previous ? previous.note || "沿用舊標註" : "",
    previous?.confirm ?? "",
  ];
});

writeCsv(reviewPath, header, rows);

const candidatesPath = path.join(scriptDir, "recommendation-candidates.json");
fs.writeFileSync(
  candidatesPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      corpus: "recommendation-corpus.json",
      corpusSize: corpus.entries.length,
      translationPairCount: corpus.translationPairs.length,
      sampledSourceCount: sourceIds.length,
      sampleMethod: corpus.sample?.method ?? "all-entries",
      poolRule: `top-${MAX_RECOMMENDATIONS} per sampled source (score > 0)`,
      method: "bigram TF-IDF cosine",
      pairCount: pooledPairs.length,
      pairs: pooledPairs.map((pair) => ({
        key: `${pair.aId}|${pair.bId}`,
        aId: pair.aId,
        bId: pair.bId,
        score: Number(pair.score.toFixed(6)),
        shared: pair.shared,
      })),
    },
    null,
    2
  ) + "\n",
  "utf8"
);

console.log(`語料詞條：${corpus.entries.length}，抽樣來源：${sourceIds.length}，排除對應詞對：${corpus.translationPairs.length}`);
console.log(`候選詞條對（抽樣來源前 ${MAX_RECOMMENDATIONS} 名聯集）：${pooledPairs.length}`);
console.log(`標註表：${reviewPath}`);
console.log(`候選分數：${candidatesPath}`);
