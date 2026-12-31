import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import type { ThumbnailSource } from "../downloader/types";
import { displayTitle } from "../lib/title";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";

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
    <View>
      <Pressable
        style={withFeedback(styles, [styles.linkButton, state === "saving" && styles.buttonDisabled])}
        onPress={save}
        disabled={state === "saving"}
        accessibilityRole="button"
        accessibilityLabel={translate("jobCard.actionAccessibilityLabel", {
          action: label,
          title: displayTitle(video.title) ?? video.url,
        })}
      >
        <Text style={styles.linkText}>{state === "saving" ? translate("jobCard.saving") : label}</Text>
      </Pressable>
      {state === "error" && (
        <Text style={styles.errorText} accessibilityRole="alert">
          {translate("jobCard.thumbnailFailed")}
        </Text>
      )}
    </View>
  );
}
