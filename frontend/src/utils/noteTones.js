// 分類色調只影響前端顯示，分類本身不帶顏色欄位
export const CATEGORY_TONES = {
  時態: "blue",
  語態: "indigo",
  詞類: "teal",
  助詞: "amber",
  句型: "violet",
  接續: "olive",
  語氣與情態: "rose",
  敬語: "amber",
  活用: "teal",
  子句與修飾: "indigo",
  前端: "blue",
  資料結構: "olive",
  演算法: "violet",
  後端: "indigo",
  資料庫: "amber",
  工具: "teal",
  架構: "rose",
  其他: "violet",
};

export function getCategoryTone(category) {
  return CATEGORY_TONES[category] ?? "slate";
}
