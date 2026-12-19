const VARIANTS = {
  form: {
    group: "vocab-form-field vocab-counterpart-field",
    label: null,
    hint: "選填，可新增多筆對應單字",
    list: "vocab-counterpart-list",
    row: "vocab-counterpart-row",
    remove: "vocab-counterpart-remove",
    add: "vocab-add-item vocab-counterpart-add",
  },
  detail: {
    group: "detail-edit-group detail-edit-counterparts",
    label: "detail-edit-group-label",
    hint: null,
    list: null,
    row: "detail-edit-related",
    remove: "detail-edit-remove",
    add: "detail-edit-add",
  },
};

function CounterpartsField({
  variant,
  meta,
  counterparts,
  onUpdate,
  onRemove,
  onAdd,
}) {
  const classes = VARIANTS[variant];

  const rows = counterparts.map((item, index) => (
    <div className={classes.row} key={item.id}>
      <input
        value={item.term}
        onChange={(event) => onUpdate(item.id, event.target.value)}
        placeholder={meta.counterpartPlaceholder}
        aria-label={`${meta.counterpartLabel} ${index + 1}`}
      />
      <button
        type="button"
        className={classes.remove}
        onClick={() => onRemove(item.id)}
        aria-label={`刪除${meta.counterpartLabel} ${index + 1}`}
      >
        ×
      </button>
    </div>
  ));

  return (
    <div className={classes.group}>
      {classes.label ? (
        <span className={classes.label}>{meta.counterpartLabel}</span>
      ) : (
        <span>
          {meta.counterpartLabel}
          <small>{classes.hint}</small>
        </span>
      )}

      {classes.list ? <div className={classes.list}>{rows}</div> : rows}

      <button type="button" className={classes.add} onClick={onAdd}>
        + 新增{meta.counterpartLabel}
      </button>
    </div>
  );
}

export default CounterpartsField;
