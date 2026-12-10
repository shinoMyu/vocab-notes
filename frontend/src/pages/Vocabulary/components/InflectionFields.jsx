// 新增表單與詳情編輯器共用同一組詞形變化欄位，只差樣式 class
const VARIANTS = {
  form: {
    container: "vocab-form-field vocab-form-inflections-field",
    grid: "vocab-form-inflections",
    item: "vocab-form-inflection",
  },
  detail: {
    container: "detail-edit-inflections",
    heading: "detail-edit-group-label",
    grid: "detail-edit-inflection-grid",
    item: "detail-edit-inflection",
    input: "detail-edit-input",
  },
};

function InflectionFields({
  variant,
  inflections,
  onInflectionChange,
  showKatakana,
  katakana,
  onKatakanaChange,
}) {
  const classes = VARIANTS[variant];

  return (
    <div className={classes.container}>
      <span className={classes.heading}>
        詞形變化
        <small>選填</small>
      </span>

      <div className={classes.grid}>
        {inflections.map((item) => (
          <label className={classes.item} key={item.label}>
            <span>{item.label}</span>
            <input
              className={classes.input}
              value={item.value}
              onChange={(event) =>
                onInflectionChange(item.label, event.target.value)
              }
              aria-label={`詞形變化：${item.label}`}
            />
          </label>
        ))}

        {showKatakana && (
          <label className={classes.item}>
            <span>片假名</span>
            <input
              className={classes.input}
              name="katakana"
              value={katakana}
              onChange={onKatakanaChange}
              maxLength={100}
              aria-label="片假名"
            />
          </label>
        )}
      </div>
    </div>
  );
}

export default InflectionFields;
