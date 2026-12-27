import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const evaluationDir = path.dirname(fileURLToPath(import.meta.url));

export const STUB_EXPLANATION = "（待補）";

// 與後端 RelationRecommendationService 的同名常數互為對照，修改時兩邊一起改
export const SIMILARITY_THRESHOLD = 0.05;
export const MAX_RECOMMENDATIONS = 5;

// 與後端 TextTokenizer.tokenizeChineseBigrams 相同：連續漢字切相鄰兩字
export function tokenizeChineseBigrams(text) {
  if (!text || !text.trim()) return [];

  const tokens = [];
  let run = [];
  const flush = () => {
    for (let index = 0; index + 1 < run.length; index += 1) {
      tokens.push(run[index] + run[index + 1]);
    }
    run = [];
  };

  for (const char of Array.from(text)) {
    if (/\p{Script=Han}/u.test(char)) run.push(char);
    else flush();
  }
  flush();
  return tokens;
}

export function pairKey(firstId, secondId) {
  return firstId < secondId
    ? `${firstId}|${secondId}`
    : `${secondId}|${firstId}`;
}

export function loadRecommendationCorpus(
  fileName = "recommendation-corpus.json"
) {
  const filePath = path.isAbsolute(fileName)
    ? fileName
    : path.join(evaluationDir, fileName);
  const corpus = JSON.parse(fs.readFileSync(filePath, "utf8"));

  return {
    ...corpus,
    translationKeys: new Set(
      (corpus.translationPairs ?? []).map(({ a, b }) => pairKey(a, b))
    ),
  };
}

export function sampleSourceIds(corpus) {
  return corpus.sample?.sourceIds?.length
    ? corpus.sample.sourceIds
    : corpus.entries.map((entry) => entry.id);
}

// 與 RelationRecommendationService.buildVectors 相同的 TF-IDF 與餘弦相似度
export function scoreAllCandidatePairs(corpus) {
  const termFrequencies = new Map();
  const documentFrequency = new Map();

  for (const entry of corpus.entries) {
    const counts = new Map();

    if (
      entry.chineseExplanation &&
      entry.chineseExplanation !== STUB_EXPLANATION
    ) {
      for (const token of tokenizeChineseBigrams(entry.chineseExplanation)) {
        counts.set(token, (counts.get(token) ?? 0) + 1);
      }
    }

    termFrequencies.set(entry.id, counts);
    for (const token of counts.keys()) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }

  const documentCount = corpus.entries.length;
  const vectors = new Map();

  for (const entry of corpus.entries) {
    const weights = new Map();
    let sumSquares = 0;

    for (const [token, count] of termFrequencies.get(entry.id)) {
      const idf =
        Math.log(
          (documentCount + 1) / (documentFrequency.get(token) + 1)
        ) + 1;
      const weight = (1 + Math.log(count)) * idf;

      weights.set(token, weight);
      sumSquares += weight * weight;
    }

    vectors.set(entry.id, {
      entry,
      weights,
      norm: Math.sqrt(sumSquares),
    });
  }

  const pairs = [];

  for (const first of vectors.values()) {
    if (first.norm === 0) continue;

    for (const second of vectors.values()) {
      if (first.entry.language === second.entry.language) continue;
      if (first.entry.id >= second.entry.id) continue;
      if (second.norm === 0) continue;
      if (
        corpus.translationKeys.has(
          pairKey(first.entry.id, second.entry.id)
        )
      ) {
        continue;
      }

      const smaller =
        first.weights.size <= second.weights.size ? first : second;
      const larger = smaller === first ? second : first;
      let dotProduct = 0;
      const shared = [];

      for (const [token, weight] of smaller.weights) {
        const otherWeight = larger.weights.get(token);
        if (otherWeight !== undefined) {
          dotProduct += weight * otherWeight;
          shared.push(token);
        }
      }

      const score = dotProduct / (first.norm * second.norm);
      if (score > 0) {
        pairs.push({
          aId: first.entry.id,
          bId: second.entry.id,
          score,
          shared: shared.sort(),
        });
      }
    }
  }

  pairs.sort(
    (first, second) =>
      second.score - first.score ||
      first.aId - second.aId ||
      first.bId - second.bId
  );
  return pairs;
}

export function readCsvText(filePath) {
  const buffer = fs.readFileSync(filePath);

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf
  ) {
    return new TextDecoder("utf-8").decode(buffer);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    // Excel 在中文 Windows 另存 CSV 會用 GBK
    return new TextDecoder("gbk").decode(buffer);
  }
}

export function parseCsv(text) {
  const input = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];

    if (inQuotes) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}
