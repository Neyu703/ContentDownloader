import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import type { ThumbnailSource } from "../downloader/types";
import { SaveExtraButton } from "./SaveExtraButton";

/** Saves only the preview picture. Give it a `key` per video, so that its state starts over. */
export function ThumbnailSaveButton({ video }: { video: ThumbnailSource }) {
  const { t: translate } = useTranslation();
  return (
    <SaveExtraButton
      icon="image-outline"
      labels={{ save: translate("jobCard.saveThumbnail"), saved: translate("jobCard.thumbnailSaved"), failed: translate("jobCard.thumbnailFailed") }}
      title={video.title ?? video.url}
      onSave={() => downloader.saveThumbnail(video)}
    />
  );
}
