import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import type { MediaFormat } from "../downloader/types";
import { displayTitle } from "../lib/title";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";
import type { IconName } from "./Icon";
import { OverlayModal } from "./OverlayModal";

export interface SharedLink {
  url: string;
  /** Some browsers send the page's title along. */
  title: string | null;
}

const CHOICES: { format: MediaFormat; icon: IconName; labelKey: string }[] = [
  { format: "audio", icon: "musical-notes", labelKey: "shareSheet.audio" },
  { format: "video", icon: "videocam", labelKey: "shareSheet.video" },
];

/** Asks for audio or video right after a link was shared to the app. Closing leaves the link in the field. */
export function ShareSheet({
  link,
  lastFormat,
  qualityLabels,
  onChoose,
  onClose,
}: {
  link: SharedLink | null;
  /** The format chosen last stands out. */
  lastFormat: MediaFormat;
  qualityLabels: Record<MediaFormat, string>;
  onChoose: (url: string, format: MediaFormat) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  return (
    <OverlayModal visible={link !== null} onClose={onClose} title={translate("shareSheet.title")}>
      {link && (
        <>
          <Text style={styles.shareSheetLink} numberOfLines={2}>
            {displayTitle(link.title) ?? link.url}
          </Text>
          {CHOICES.map(({ format, icon, labelKey }) => (
            <Button
              key={format}
              kind={format === lastFormat ? "primary" : "tinted"}
              icon={icon}
              label={translate(labelKey, { quality: qualityLabels[format] })}
              onPress={() => onChoose(link.url, format)}
              style={styles.shareSheetChoice}
            />
          ))}
        </>
      )}
    </OverlayModal>
  );
}
