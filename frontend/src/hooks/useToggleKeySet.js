import { useCallback, useState } from "react";

// 以 key 陣列保存展開／收合狀態的通用 toggle
export default function useToggleKeySet() {
  const [keys, setKeys] = useState([]);

  const toggle = useCallback((key) => {
    setKeys((previous) =>
      previous.includes(key)
        ? previous.filter((item) => item !== key)
        : [...previous, key]
    );
  }, []);

  return [keys, toggle];
}
