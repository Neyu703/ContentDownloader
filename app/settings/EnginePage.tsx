import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ListGroup, ListRow, Notice } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { EngineStatus } from "../downloader/types";
import { errorText } from "../lib/errorText";
import { TILE } from "./SettingsRow";

/** Which yt-dlp does the work, and getting a newer one without a restart. */
export function EnginePage({ canUpdate }: { canUpdate: boolean }) {
  const { t: translate, i18n } = useTranslation();
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [hasUpdated, setHasUpdated] = useState(false);

  async function show(request: Promise<EngineStatus>): Promise<EngineStatus | null> {
    try {
      const next = await request;
      setStatus(next);
      setError(next.errorKey ? translate(next.errorKey, next.errorParams) : null);
      return next;
    } catch (err) {
      setError(errorText(err));
      return null;
    }
  }

  useEffect(() => void show(downloader.getEngineStatus()), []);

  async function update() {
    setIsUpdating(true);
    setHasUpdated(false);
    const next = await show(downloader.updateEngine());
    setHasUpdated(next !== null && !next.errorKey);
    setIsUpdating(false);
  }

  const lastUpdate = status?.updatedAt ? new Date(status.updatedAt).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" }) : "–";
  return (
    <>
      <ListGroup footer={translate("engine.footer")}>
        <ListRow label={translate("engine.version")} value={status?.version ?? "–"} />
        <ListRow label={translate("engine.lastUpdate")} value={lastUpdate} />
        {status?.hasFfmpeg != null && <ListRow label="ffmpeg" value={translate(status.hasFfmpeg ? "engine.ready" : "engine.missing")} />}
        {status?.hasYoutubeToken !== undefined && (
          <ListRow label={translate("engine.youtubeToken")} value={translate(status.hasYoutubeToken ? "engine.ready" : "engine.missing")} />
        )}
        {canUpdate && (
          <ListRow
            label={translate("engine.update")}
            value={isUpdating ? translate("engine.updating") : undefined}
            icon="refresh"
            iconColor={TILE.green}
            disabled={isUpdating}
            onClick={() => void update()}
          />
        )}
      </ListGroup>
      {status?.hasFfmpeg === false && <Notice tone="error">{translate("engine.ffmpegMissing")}</Notice>}
      {status?.hasYoutubeToken === false && <Notice tone="info">{translate("engine.youtubeTokenMissing")}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {hasUpdated && <Notice tone="ok">{translate("engine.updated")}</Notice>}
    </>
  );
}
