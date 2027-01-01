import { useEffect, useState } from "react";
import { loadStatistics, totalOf } from "../lib/statistics";

/** Whether nothing was ever downloaded; null until that is known. */
export function useIsFirstStart(): boolean | null {
  const [isFirst, setIsFirst] = useState<boolean | null>(null);
  useEffect(() => {
    void loadStatistics().then((statistics) => setIsFirst(totalOf(statistics) === 0));
  }, []);
  return isFirst;
}
