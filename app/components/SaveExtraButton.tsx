import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Notice } from "@neyu703/react-lib/native";
import { displayTitle } from "../lib/title";
import { useStyles } from "../styles/useStyles";

/** Saves something that belongs to a video without the video. Give it a `key` per thing, so that its state starts over. */
export function SaveExtraButton({
  icon,
  labels,
  title,
  onSave,
}: {
  icon: "image-outline" | "document-outline";
  labels: { save: string; saved: string; failed: string };
  /** What screen readers name it after. */
  title: string;
  onSave: () => Promise<void>;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const label = state === "saved" ? labels.saved : labels.save;

  async function save() {
    setState("saving");
    try {
      await onSave();
      setState("saved");
    } catch {
      setState("error");
    }
  }

  return (
    <View style={styles.thumbnailSave}>
      <Button
        variant="plain"
        icon={state === "saved" ? "checkmark" : icon}
        onClick={save}
        loading={state === "saving"}
        aria-label={translate("jobCard.actionAccessibilityLabel", { action: label, title: displayTitle(title) })}
      >
        {state === "saving" ? translate("jobCard.saving") : label}
      </Button>
      {state === "error" && <Notice tone="error">{labels.failed}</Notice>}
    </View>
  );
}
