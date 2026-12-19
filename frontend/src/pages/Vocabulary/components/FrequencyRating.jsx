import { frequencyOptions } from "../vocabularyMeta";

const VARIANTS = {
  form: {
    list: "vocab-frequency-list",
    option: "vocab-frequency-option",
    selected: "selected",
    preset: "vocab-frequency-preset",
    label: "vocab-frequency-label",
    range: "vocab-frequency-range",
    ticks: "vocab-frequency-ticks",
    tick: "vocab-frequency-tick",
  },
  detail: {
    list: "detail-edit-frequency",
    option: "detail-edit-freq-option",
    selected: "is-selected",
    preset: "detail-edit-freq-preset",
    label: "detail-edit-freq-label",
    range: "detail-edit-freq-range",
    ticks: "detail-edit-freq-ticks",
    tick: "detail-edit-freq-tick",
  },
};

function FrequencyRating({ variant, value, onChange }) {
  const classes = VARIANTS[variant];

  return (
    <div
      className={classes.list}
      role="group"
      aria-label="ネイティブが会話で使用する頻度"
    >
      {frequencyOptions.map((option) => {
        const isSelected =
          value != null && value >= option.min && value <= option.max;
        const values = Array.from(
          { length: option.max - option.min + 1 },
          (_, index) => option.min + index
        );

        return (
          <div
            key={option.label}
            className={`${classes.option} ${isSelected ? classes.selected : ""}`}
          >
            <button
              type="button"
              className={classes.preset}
              title={`快速設定為 ${option.midpoint}`}
              onClick={() => onChange(option.midpoint)}
            >
              <span className={classes.label}>{option.label}</span>
              <span className={classes.range}>頻度 {option.range}</span>
            </button>

            <div className={classes.ticks}>
              {values.map((tick) => (
                <label key={tick} className={classes.tick}>
                  <input
                    type="radio"
                    name="frequencyRating"
                    value={tick}
                    checked={value === tick}
                    aria-label={`頻度 ${tick}（${option.label}）`}
                    onChange={() => onChange(tick)}
                  />
                  <span>{tick}</span>
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default FrequencyRating;
