import { useEffect, useState } from "react";
import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import { ListGroup, ListRow, Notice, Segmented, Sheet } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { StorageStatus } from "../downloader/types";
import { errorText } from "../lib/errorText";
import { formatMB, isFinishedPhase } from "../lib/format";
import { useStyles } from "../styles/useStyles";

/** 0 keeps them. */
const KEEP_DAYS_CHOICES = [0, 7, 30, 90] as const;

/** How much space the downloads take, and a way to get some of it back. */
export function StorageSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [finishedIds, setFinishedIds] = useState<string[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** null while it is not known, and where the downloader decides that by itself. */
  const [keepDays, setKeepDays] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setIsConfirming(false);
    setError(null);
    downloader.getKeepDays?.().then(setKeepDays);
    return downloader.subscribe((jobs) => setFinishedIds(jobs.filter((job) => isFinishedPhase(job.phase)).map((job) => job.id)));
  }, [isOpen]);

  // Measured again once the finished ones are gone.
  useEffect(() => {
    if (isOpen) downloader.getStorage().then(setStorage, (err: unknown) => setError(errorText(err)));
  }, [isOpen, finishedIds.length]);

  function clearFinished() {
    if (isConfirming) finishedIds.forEach((id) => downloader.removeJob(id));
    setIsConfirming(!isConfirming);
  }

  function handleKeepDaysChange(days: number) {
    setKeepDays(days);
    void downloader.setKeepDays!(days);
  }

  return (
    <Sheet open={isOpen} onClose={onClose} title={translate("storage.title")}>
      <ListGroup footer={translate("storage.footer")}>
        <ListRow label={translate("storage.used")} value={storage ? formatMB(storage.usedMB) : "–"} />
        <ListRow label={translate("storage.free")} value={storage ? formatMB(storage.freeMB) : "–"} />
        {finishedIds.length > 0 && (
          <ListRow
            label={isConfirming ? translate("storage.confirmClear") : translate("storage.clear", { count: finishedIds.length })}
            icon="trash"
            iconColor="#b3261e"
            onClick={clearFinished}
          />
        )}
      </ListGroup>
      {isConfirming && <Notice tone="info">{translate("storage.clearHint")}</Notice>}
      {keepDays !== null && (
        <>
          <Text style={styles.label}>{translate("storage.cleanUp")}</Text>
          <Segmented
            id="keep-days"
            label={translate("storage.cleanUp")}
            options={KEEP_DAYS_CHOICES.map((days) => [String(days), days === 0 ? translate("storage.never") : translate("storage.days", { count: days })] as const)}
            value={String(keepDays)}
            onPick={(days) => handleKeepDaysChange(Number(days))}
          />
          <Notice tone="info">{translate(keepDays === 0 ? "storage.cleanUpOff" : "storage.cleanUpOn", { count: keepDays })}</Notice>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </Sheet>
  );
}
