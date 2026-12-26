export const LANGUAGES = {
  en: {
    code: "en",
    name: "英文",
    title: "英文單字",
    eyebrow: "ENGLISH VOCABULARY",
    badge: "ENGLISH",
    counterpartShortBadge: "JP",
    formIntro: "記錄單字的意思、使用方式，以及實際對話中的例句。",
    termLabel: "英文單字",
    termPlaceholder: "輸入英文單字",
    pronunciationLabel: "發音",
    pronunciationPlaceholder: "例如：/meɪnˈteɪn/",
    pronunciationEditPlaceholder: "輸入發音（選填）",
    posLabel: "詞性",
    counterpartLabel: "日文對應單字",
    counterpartPlaceholder: "例如：維持する",
    examplePlaceholder: "輸入英文例句",
    hasEtymology: true,
    hasCollocations: true,
  },
  ja: {
    code: "ja",
    name: "日文",
    title: "日文單字",
    eyebrow: "JAPANESE VOCABULARY",
    badge: "JAPANESE",
    counterpartShortBadge: "EN",
    formIntro: "記錄日文單字的意思、品詞、使用頻率與例句。",
    termLabel: "日文單字",
    termPlaceholder: "輸入日文單字",
    pronunciationLabel: "讀音",
    pronunciationPlaceholder: "輸入假名讀音",
    pronunciationEditPlaceholder: "輸入讀音（選填）",
    posLabel: "品詞",
    counterpartLabel: "英文對應單字",
    counterpartPlaceholder: "",
    examplePlaceholder: "輸入日文例句",
    hasEtymology: true,
    hasCollocations: true,
  },
};

export function getLanguageMeta(language) {
  return LANGUAGES[language] ?? LANGUAGES.en;
}

export const partOfSpeechOptions = {
  en: [
    { label: "名詞", value: "n." },
    { label: "動詞", value: "v." },
    { label: "形容詞", value: "adj." },
    { label: "副詞", value: "adv." },
    { label: "介系詞", value: "prep." },
    { label: "連接詞", value: "conj." },
    { label: "代名詞", value: "pron." },
    { label: "感嘆詞", value: "int." },
  ],
  ja: [
    { label: "名詞", value: "名詞" },
    { label: "サ変動詞", value: "サ変動詞" },
    { label: "代名詞", value: "代名詞" },
    { label: "五段動詞", value: "五段動詞" },
    { label: "一段動詞", value: "一段動詞" },
    { label: "不規則動詞", value: "不規則動詞" },
    { label: "自動詞", value: "自動詞" },
    { label: "他動詞", value: "他動詞" },
    { label: "い形容詞", value: "い形容詞" },
    { label: "な形容詞", value: "な形容詞" },
    { label: "副詞", value: "副詞" },
    { label: "助詞", value: "助詞" },
    { label: "助動詞", value: "助動詞" },
    { label: "接続詞", value: "接続詞" },
    { label: "連体詞", value: "連体詞" },
    { label: "感動詞", value: "感動詞" },
  ],
};

export function getPartOfSpeechOptions(language) {
  return partOfSpeechOptions[language] ?? partOfSpeechOptions.en;
}

export function getPartOfSpeechLabel(language, value) {
  const options = getPartOfSpeechOptions(language);

  return options.find((option) => option.value === value)?.label ?? value;
}

// 日文用「・」分隔詞性，英文的值本身帶句點，用空白即可
export function formatPartOfSpeech(language, values) {
  return (values ?? []).join(language === "ja" ? "・" : " ");
}

// 名詞若勾選「サ変動詞」，回傳提示用的原形（例：輸出 → 輸出する）
export function getSuruVerbBase(language, term, partOfSpeech) {
  if (language !== "ja") return null;

  if (!(partOfSpeech ?? []).includes("サ変動詞")) return null;

  const normalizedTerm = (term ?? "").trim();

  if (!normalizedTerm) return null;

  return normalizedTerm.endsWith("する")
    ? normalizedTerm
    : `${normalizedTerm}する`;
}

// 自由記述頂端的詞形變化欄位；日文之後再另外定義
export const inflectionLabels = {
  en: [
    "名詞複數",
    "過去式",
    "過去分詞",
    "現在分詞",
    "第三人稱單數",
    "比較級",
    "最高級",
  ],
  ja: [
    "ます形",
    "て形",
    "ない形（否定形）",
    "た形（過去形）",
    "否定過去形",
    "可能形",
    "受身形",
    "使役形",
    "使役受身形",
    "意向形",
    "命令形",
    "禁止形",
    "連用形",
    "連体形",
    "条件形（ば形）",
  ],
};

// 依詞性決定要顯示哪些詞形變化
export const inflectionLabelsByPartOfSpeech = {
  en: {
    "n.": ["名詞複數"],
    "v.": ["第三人稱單數", "過去式", "過去分詞", "現在分詞"],
    "adj.": ["比較級", "最高級"],
    "adv.": ["比較級", "最高級"],
  },
  ja: {
    五段動詞: [
      "ます形",
      "て形",
      "ない形（否定形）",
      "た形（過去形）",
      "否定過去形",
      "可能形",
      "受身形",
      "使役形",
      "使役受身形",
      "意向形",
      "命令形",
      "禁止形",
      "連用形",
      "条件形（ば形）",
    ],
    一段動詞: [
      "ます形",
      "て形",
      "ない形（否定形）",
      "た形（過去形）",
      "否定過去形",
      "可能形",
      "受身形",
      "使役形",
      "使役受身形",
      "意向形",
      "命令形",
      "禁止形",
      "連用形",
      "条件形（ば形）",
    ],
    不規則動詞: [
      "ます形",
      "て形",
      "ない形（否定形）",
      "た形（過去形）",
      "否定過去形",
      "可能形",
      "受身形",
      "使役形",
      "使役受身形",
      "意向形",
      "命令形",
      "禁止形",
      "連用形",
      "条件形（ば形）",
    ],
    サ変動詞: [
      "ます形",
      "て形",
      "ない形（否定形）",
      "た形（過去形）",
      "否定過去形",
      "可能形",
      "受身形",
      "使役形",
      "使役受身形",
      "意向形",
      "命令形",
      "禁止形",
      "連用形",
      "条件形（ば形）",
    ],
    い形容詞: [
      "て形",
      "ない形（否定形）",
      "た形（過去形）",
      "否定過去形",
      "連用形",
      "条件形（ば形）",
    ],
    な形容詞: [
      "ない形（否定形）",
      "た形（過去形）",
      "否定過去形",
      "連用形",
      "連体形",
    ],
  },
};

// 尚未選詞性時顯示全部，選了之後只留對應詞性的欄位
export function getInflectionLabels(language, partOfSpeech) {
  const all = inflectionLabels[language] ?? [];

  if (!partOfSpeech || partOfSpeech.length === 0) return all;

  const allowed = new Set(
    partOfSpeech.flatMap(
      (pos) => inflectionLabelsByPartOfSpeech[language]?.[pos] ?? []
    )
  );

  return all.filter((label) => allowed.has(label));
}

// 只顯示目前詞性會用到的詞形；未選詞性時顯示全部
export function getVisibleInflections(language, partOfSpeech, inflections) {
  const labels = getInflectionLabels(language, partOfSpeech);

  return (inflections ?? []).filter(
    (item) =>
      labels.includes(item.label) ||
      // 已存過值的詞形一律保留，避免改詞性後儲存把舊資料清掉
      item.value.trim() !== ""
  );
}

// 1–10 的範圍契約由後端 VocabularyEntryService.toFrequencyRating 與資料庫 CHECK 把關
export const frequencyOptions = [
  {
    label: "あまり使わない",
    range: "1–2",
    min: 1,
    max: 2,
    midpoint: 2,
    className: "freq-low",
  },
  {
    label: "そこそこ使う",
    range: "3–5",
    min: 3,
    max: 5,
    midpoint: 4,
    className: "freq-mid",
  },
  {
    label: "よく使う",
    range: "6–8",
    min: 6,
    max: 8,
    midpoint: 7,
    className: "freq-high",
  },
  {
    label: "非常によく使う",
    range: "9–10",
    min: 9,
    max: 10,
    midpoint: 9,
    className: "freq-top",
  },
];

export function getFrequencyBucket(rating) {
  if (rating == null) return null;

  return (
    frequencyOptions.find(
      (option) => rating >= option.min && rating <= option.max
    ) ?? null
  );
}

const KATAKANA_PATTERN = /[\u30a1-\u30f6]/g;

function toHiragana(value) {
  return value.replace(KATAKANA_PATTERN, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60)
  );
}

// 單假名對應的羅馬字（ヘボン式）
const KANA_ROMAJI = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", ゐ: "i", ゑ: "e", を: "o", ん: "n",
  ゔ: "vu",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
  ゃ: "ya", ゅ: "yu", ょ: "yo", ゎ: "wa",
};

// 拗音
const YOON_ROMAJI = {
  きゃ: "kya", きゅ: "kyu", きょ: "kyo",
  ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
  しゃ: "sha", しゅ: "shu", しょ: "sho",
  じゃ: "ja", じゅ: "ju", じょ: "jo",
  ちゃ: "cha", ちゅ: "chu", ちょ: "cho",
  ぢゃ: "ja", ぢゅ: "ju", ぢょ: "jo",
  にゃ: "nya", にゅ: "nyu", にょ: "nyo",
  ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
  びゃ: "bya", びゅ: "byu", びょ: "byo",
  ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
  みゃ: "mya", みゅ: "myu", みょ: "myo",
  りゃ: "rya", りゅ: "ryu", りょ: "ryo",
};

function readKanaUnit(kana, index) {
  const pair = kana.slice(index, index + 2);

  if (YOON_ROMAJI[pair]) {
    return { romaji: YOON_ROMAJI[pair], length: 2 };
  }

  return { romaji: KANA_ROMAJI[kana[index]] ?? "", length: 1 };
}

/**
 * 假名轉羅馬字（ヘボン式）。漢字、空白與符號會被略過，
 * 長音符「ー」預設省略，讓「コテージ」也能用 koteji 命中。
 */
export function toRomaji(value, { repeatLongVowel = false } = {}) {
  if (!value) return "";

  const kana = toHiragana(value);
  let result = "";

  for (let index = 0; index < kana.length; ) {
    const char = kana[index];

    // 促音：重複下一個音節的起始子音（きって → kitte）
    if (char === "っ") {
      const next = readKanaUnit(kana, index + 1);
      const head = next.romaji[0];

      if (head && !"aiueo".includes(head)) result += head;

      index += 1;
      continue;
    }

    // 長音符：可選擇重複前一個母音（こてーじ → koteeji）
    if (char === "ー") {
      const vowel = result.match(/[aiueo]$/);

      if (repeatLongVowel && vowel) result += vowel[0];

      index += 1;
      continue;
    }

    const unit = readKanaUnit(kana, index);
    result += unit.romaji;
    index += unit.length;
  }

  return result;
}

// 查詢字串的羅馬字正規化：去掉連字號、空白等分隔符
export function normalizeRomaji(value) {
  return (value ?? "")
    .toLowerCase()
    .replace(/[\s\u3000\-‐‑‒–—_.,、，。・/／]+/g, "");
}

export const sortOptions = [
  { value: "reading", label: "讀音／字母順" },
  { value: "frequency", label: "頻度" },
  { value: "created", label: "新增時間" },
  { value: "updated", label: "更新時間" },
  { value: "part-of-speech", label: "詞性" },
];

// 只有這幾種排序有方向之分，方向由右側按鈕切換
export const sortDirectionLabels = {
  frequency: { desc: "高→低", asc: "低→高" },
  created: { desc: "新→舊", asc: "舊→新" },
  updated: { desc: "新→舊", asc: "舊→新" },
};

const SORT_STORAGE_KEY = "vocabnotes.vocabSort";
const DEFAULT_SORT = { key: "reading", direction: "desc" };

export function loadSortPreference() {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(SORT_STORAGE_KEY) ?? "null"
    );

    if (!stored || typeof stored !== "object") {
      return { ...DEFAULT_SORT };
    }

    return {
      key: sortOptions.some((option) => option.value === stored.key)
        ? stored.key
        : DEFAULT_SORT.key,
      direction:
        stored.direction === "asc" || stored.direction === "desc"
          ? stored.direction
          : DEFAULT_SORT.direction,
    };
  } catch {
    return { ...DEFAULT_SORT };
  }
}

export function saveSortPreference(key, direction) {
  try {
    window.localStorage.setItem(
      SORT_STORAGE_KEY,
      JSON.stringify({ key, direction })
    );
  } catch {
    // 無痕模式等無法寫入時略過，排序仍可在本次瀏覽有效
  }
}

// 日文按讀音（五十音）排序，片假名視同平假名；英文按字面排序
function getSortKey(entry) {
  const source =
    entry.language === "ja" ? entry.pronunciation || entry.term : entry.term;

  return toHiragana(source ?? "");
}

// direction 1 遞增、-1 遞減；沒有值的項目一律排最後
function compareNullable(a, b, direction) {
  const aMissing = a == null || Number.isNaN(a);
  const bMissing = b == null || Number.isNaN(b);

  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;
  if (a === b) return 0;

  return (a - b) * direction;
}

function getPartOfSpeechRank(order, entry) {
  const ranks = (entry.partOfSpeech ?? [])
    .map((pos) => order.get(pos))
    .filter((rank) => rank != null);

  return ranks.length > 0 ? Math.min(...ranks) : null;
}

export function sortEntries(
  entries,
  sortKey = "reading",
  language,
  direction = "desc"
) {
  const lang = language ?? entries[0]?.language ?? "en";
  const sign = direction === "asc" ? 1 : -1;
  const partOfSpeechOrder = new Map(
    getPartOfSpeechOptions(lang).map((option, index) => [
      option.value,
      index,
    ])
  );

  // 排序鍵只算一次，避免每次比較都重新轉換假名或解析時間
  const items = entries.map((entry) => ({
    entry,
    reading: getSortKey(entry),
    term: entry.term ?? "",
    frequency: entry.frequencyRating,
    created: entry.createdAt ? Date.parse(entry.createdAt) : NaN,
    updated: entry.updatedAt ? Date.parse(entry.updatedAt) : NaN,
    partOfSpeech: getPartOfSpeechRank(partOfSpeechOrder, entry),
  }));

  let comparePrimary;

  switch (sortKey) {
    case "frequency":
      comparePrimary = (a, b) =>
        compareNullable(a.frequency, b.frequency, sign);
      break;
    case "created":
      comparePrimary = (a, b) => compareNullable(a.created, b.created, sign);
      break;
    case "updated":
      comparePrimary = (a, b) => compareNullable(a.updated, b.updated, sign);
      break;
    case "part-of-speech":
      comparePrimary = (a, b) =>
        compareNullable(a.partOfSpeech, b.partOfSpeech, 1);
      break;
    default:
      comparePrimary = () => 0;
  }

  return items
    .sort((a, b) => {
      const primary = comparePrimary(a, b);

      if (primary !== 0) return primary;

      const reading = a.reading.localeCompare(b.reading, "ja", {
        sensitivity: "base",
      });

      if (reading !== 0) return reading;

      return a.term.localeCompare(b.term, "ja");
    })
    .map((item) => item.entry);
}
