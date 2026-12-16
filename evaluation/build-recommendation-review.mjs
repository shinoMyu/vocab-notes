// 產生關聯推薦的人工標註表：從凍結語料快照算出所有分數 > 0 的跨語言候選詞條對，
// 匯出 recommendation-review.csv（人工在「標註」欄填 2 / 1 / 0）。
//
// 用法：
//   node evaluation/build-recommendation-review.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  loadRecommendationCorpus,
  scoreAllCandidatePairs,
} from "./recommendation-lib.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const corpus = loadRecommendationCorpus();
const pairs = scoreAllCandidatePairs(corpus);
const entryById = new Map(corpus.entries.map((entry) => [entry.id, entry]));

const languageLabel = (language) => (language === "en" ? "英文" : "日文");
const flatten = (text) => (text ?? "").replace(/\s*\n\s*/g, " / ").trim();

function csvCell(value) {
  const text = String(value ?? "");

  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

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
];

const rows = pairs.map((pair, index) => {
  const first = entryById.get(pair.aId);
  const second = entryById.get(pair.bId);

  return [
    `P${String(index + 1).padStart(2, "0")}`,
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
    "",
    "",
  ];
});

const lines = [header, ...rows].map((row) => row.map(csvCell).join(","));
const reviewPath = path.join(scriptDir, "recommendation-review.csv");
fs.writeFileSync(reviewPath, "\uFEFF" + lines.join("\n") + "\n", "utf8");

const candidatesPath = path.join(scriptDir, "recommendation-candidates.json");
fs.writeFileSync(
  candidatesPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      corpus: "recommendation-corpus.json",
      corpusSize: corpus.entries.length,
      translationPairCount: corpus.translationPairs.length,
      method: "bigram TF-IDF cosine",
      pairCount: pairs.length,
      pairs: pairs.map((pair) => ({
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

console.log(`語料詞條：${corpus.entries.length}，排除對應詞對：${corpus.translationPairs.length}`);
console.log(`候選詞條對（相似度 > 0）：${pairs.length}`);
console.log(`標註表：${reviewPath}`);
console.log(`候選分數：${candidatesPath}`);
