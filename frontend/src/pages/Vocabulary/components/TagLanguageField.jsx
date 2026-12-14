import "./TagLanguageField.css";

function TagLanguageField({ language, appliesEn, appliesJa, onChange }) {
  return (
    <div className="tag-language-field" role="group" aria-label="適用語言">
      <span className="tag-language-label">適用語言</span>

      <label className="tag-language-option">
        <input
          type="checkbox"
          checked={appliesJa}
          disabled={language === "ja"}
          title={language === "ja" ? "目前頁面的語言，不能取消" : undefined}
          onChange={(event) =>
            onChange({ appliesEn, appliesJa: event.target.checked })
          }
        />
        日文
      </label>

      <label className="tag-language-option">
        <input
          type="checkbox"
          checked={appliesEn}
          disabled={language === "en"}
          title={language === "en" ? "目前頁面的語言，不能取消" : undefined}
          onChange={(event) =>
            onChange({ appliesEn: event.target.checked, appliesJa })
          }
        />
        英文
      </label>
    </div>
  );
}

export default TagLanguageField;
