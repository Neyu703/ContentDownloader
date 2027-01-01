import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ListGroup, ListRow, Sheet, StatGrid, StatTile } from "@neyu703/react-lib/native";
import { QUALITY_OPTIONS } from "../downloader/mediaOptions";
import type { MediaFormat } from "../downloader/types";
import { siteName } from "../lib/historyFilter";
import { countOf, loadStatistics, mostFrequent, resetStatistics, totalOf, type Statistics } from "../lib/statistics";

/** What was downloaded so far, counted on this device only. */
export function StatisticsSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t: translate, i18n } = useTranslation();
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setIsConfirming(false);
    void loadStatistics().then(setStatistics);
  }, [isOpen]);

  function reset() {
    if (isConfirming) void resetStatistics().then(setStatistics);
    setIsConfirming(!isConfirming);
  }

  /** "audio:320" the way the form names it, without its remark. One of an older version may be gone by now. */
  function kindLabel(kind: string): string {
    const [format, quality] = kind.split(":") as [MediaFormat, string];
    const option = QUALITY_OPTIONS[format].find(({ value }) => value === quality);
    return `${translate(`history.formats.${format}`)}, ${option ? translate(option.labelKey).split(" · ")[0] : quality}`;
  }

  const number = (value: number) => value.toLocaleString(i18n.language);
  const favouriteKind = statistics && mostFrequent(statistics.kinds);
  const favouriteSite = statistics && mostFrequent(statistics.sites);

  return (
    <Sheet open={isOpen} onClose={onClose} title={translate("statistics.title")}>
      {statistics && (
        <>
          <StatGrid>
            <StatTile label={translate("statistics.total")} value={number(totalOf(statistics))} />
          </StatGrid>
          <StatGrid>
            <StatTile label={translate("history.formats.audio")} value={number(countOf(statistics, "audio"))} />
            <StatTile label={translate("history.formats.video")} value={number(countOf(statistics, "video"))} />
          </StatGrid>
          <ListGroup footer={translate("statistics.footer")}>
            {favouriteKind && <ListRow label={translate("statistics.favouriteKind")} value={kindLabel(favouriteKind)} />}
            {favouriteSite && <ListRow label={translate("statistics.favouriteSite")} value={siteName(favouriteSite, translate)} />}
            <ListRow label={translate("statistics.since")} value={new Date(statistics.since).toLocaleDateString(i18n.language)} />
            {favouriteKind && (
              <ListRow
                label={translate(isConfirming ? "statistics.confirmReset" : "statistics.reset")}
                icon="refresh"
                iconColor="#b3261e"
                onClick={reset}
              />
            )}
          </ListGroup>
        </>
      )}
    </Sheet>
  );
}
