import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ListGroup, ListRow, Notice, Sheet } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { StorageStatus } from "../downloader/types";
import { errorText } from "../lib/errorText";
import { formatMB, isFinishedPhase } from "../lib/format";

/** How much space the downloads take, and a way to get some of it back. */
export function StorageSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t: translate } = useTranslation();
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [finishedIds, setFinishedIds] = useState<string[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setIsConfirming(false);
    setError(null);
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
      {error && <Notice tone="error">{error}</Notice>}
    </Sheet>
  );
}
