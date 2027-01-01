import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Sheet } from "@neyu703/react-lib/native";
import type { MediaFormat } from "../downloader/types";
import { displayTitle } from "../lib/title";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";
import type { IconName } from "./Icon";

export interface SharedLink {
  url: string;
  /** Some browsers send the page's title along. */
  title: string | null;
}

const CHOICES: { format: MediaFormat; icon: IconName; labelKey: string }[] = [
  { format: "audio", icon: "musical-notes", labelKey: "shareSheet.audio" },
  { format: "video", icon: "videocam", labelKey: "shareSheet.video" },
];

/** Asks for audio or video right after a link was shared to the app. Closing leaves the link in the field, where further ones add up. */
export function ShareSheet({
  link,
  linkCount,
  lastFormat,
  qualityLabels,
  onChoose,
  onClose,
}: {
  link: SharedLink | null;
  /** How many links the field holds by now; all of them start together. */
  linkCount: number;
  /** The format chosen last stands out. */
  lastFormat: MediaFormat;
  qualityLabels: Record<MediaFormat, string>;
  onChoose: (format: MediaFormat) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const lines = useLineLimit();
  const { t: translate } = useTranslation();
  return (
    <Sheet open={link !== null} onClose={onClose} title={translate("shareSheet.title")}>
      {link && (
        <>
          <Text style={styles.shareSheetLink} numberOfLines={lines(2)}>
            {linkCount > 1 ? translate("shareSheet.collected", { count: linkCount }) : (displayTitle(link.title) ?? link.url)}
          </Text>
          {CHOICES.map(({ format, icon, labelKey }) => (
            <Button
              key={format}
              variant={format === lastFormat ? "primary" : "secondary"}
              icon={icon}
              onClick={() => onChoose(format)}
              style={styles.shareSheetChoice}
            >
              {translate(labelKey, { quality: qualityLabels[format] })}
            </Button>
          ))}
          <Button variant="plain" onClick={onClose}>
            {translate("shareSheet.collect")}
          </Button>
        </>
      )}
    </Sheet>
  );
}
