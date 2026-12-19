import { useCallback, useState } from "react";

import {
  NOTE_SORT_DIRECTION_LABELS,
  NOTE_SORT_OPTIONS,
} from "../utils/noteUtils";

// 筆記列表共用的排序狀態與 SortMenu props
export default function useNoteSort() {
  const [sortKey, setSortKey] = useState("updated");
  const [sortDirection, setSortDirection] = useState("desc");

  const handleSortKeyChange = useCallback((nextKey) => {
    setSortKey(nextKey);
    setSortDirection(nextKey === "title" ? "asc" : "desc");
  }, []);

  return {
    sortKey,
    sortDirection,
    sortMenuProps: {
      value: sortKey,
      options: NOTE_SORT_OPTIONS,
      onChange: handleSortKeyChange,
      direction: sortDirection,
      directionLabels: NOTE_SORT_DIRECTION_LABELS,
      onDirectionChange: setSortDirection,
    },
  };
}
