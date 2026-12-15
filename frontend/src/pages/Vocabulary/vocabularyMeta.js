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
    counterpartPlaceholder: "例如：maintain",
    examplePlaceholder: "輸入日文例句",
    hasEtymology: false,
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
    { label: "代名詞", value: "代名詞" },
    { label: "五段動詞", value: "五段動詞" },
    { label: "一段動詞", value: "一段動詞" },
    { label: "不規則動詞", value: "不規則動詞" },
    { label: "い形容詞", value: "い形容詞" },
    { label: "な形容詞", value: "な形容詞" },
    { label: "副詞", value: "副詞" },
    { label: "助詞", value: "助詞" },
    { label: "助動詞", value: "助動詞" },
    { label: "接続詞", value: "接続詞" },
    { label: "連体詞", value: "連体詞" },
    { label: "感動詞", value: "感動詞" },
    { label: "連語・慣用表現", value: "連語・慣用表現" },
  ],
};

export function getPartOfSpeechLabel(language, value) {
  const options = partOfSpeechOptions[language] ?? partOfSpeechOptions.en;

  return options.find((option) => option.value === value)?.label ?? value;
}

// 日文用「・」分隔詞性，英文的值本身帶句點，用空白即可
export function formatPartOfSpeech(language, values) {
  return (values ?? []).join(language === "ja" ? "・" : " ");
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
  ja: [],
};

// 依詞性決定要顯示哪些詞形變化
export const inflectionLabelsByPartOfSpeech = {
  en: {
    "n.": ["名詞複數"],
    "v.": ["第三人稱單數", "過去式", "過去分詞", "現在分詞"],
    "adj.": ["比較級", "最高級"],
    "adv.": ["比較級", "最高級"],
  },
  ja: {},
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

// 日文按讀音（五十音）排序，片假名視同平假名；英文按字面排序
function getSortKey(entry) {
  const source =
    entry.language === "ja" ? entry.pronunciation || entry.term : entry.term;

  return toHiragana(source ?? "");
}

export function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    const compared = getSortKey(a).localeCompare(getSortKey(b), "ja", {
      sensitivity: "base",
    });

    if (compared !== 0) return compared;

    return (a.term ?? "").localeCompare(b.term ?? "", "ja");
  });
}
