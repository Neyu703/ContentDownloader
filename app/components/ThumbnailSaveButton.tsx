import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import type { ThumbnailSource } from "../downloader/types";
import { displayTitle } from "../lib/title";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";
import { Notice } from "./Notice";

/** Saves only the preview picture. Give it a `key` per video, so that its state starts over. */
export function ThumbnailSaveButton({ video }: { video: ThumbnailSource }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const label = translate(state === "saved" ? "jobCard.thumbnailSaved" : "jobCard.saveThumbnail");

  async function save() {
    setState("saving");
    try {
      await downloader.saveThumbnail(video);
      setState("saved");
    } catch {
      setState("error");
    }
  }

  return (
    <View style={styles.thumbnailSave}>
      <Button
        kind="plain"
        icon={state === "saved" ? "checkmark" : "image-outline"}
        label={state === "saving" ? translate("jobCard.saving") : label}
        onPress={save}
        isBusy={state === "saving"}
        accessibilityLabel={translate("jobCard.actionAccessibilityLabel", {
          action: label,
          title: displayTitle(video.title) ?? video.url,
        })}
      />
      {state === "error" && <Notice kind="error" text={translate("jobCard.thumbnailFailed")} />}
    </View>
  );
}
