import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";
import { OverlayModal } from "./OverlayModal";

/** Asks what a link to a video inside a playlist stands for. */
export function PlaylistQuestion({
  isOpen,
  videoTitle,
  onChoose,
  onClose,
}: {
  isOpen: boolean;
  /** null as long as it is not known. */
  videoTitle: string | null;
  onChoose: (choice: "video" | "playlist") => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  return (
    <OverlayModal visible={isOpen} onClose={onClose} title={translate("playlistQuestion.title")}>
      {videoTitle && (
        <Text style={styles.shareSheetLink} numberOfLines={2}>
          {videoTitle}
        </Text>
      )}
      <Button icon="play" label={translate("playlistQuestion.video")} onPress={() => onChoose("video")} style={styles.shareSheetChoice} />
      <Button
        kind="tinted"
        icon="list"
        label={translate("playlistQuestion.playlist")}
        onPress={() => onChoose("playlist")}
        style={styles.shareSheetChoice}
      />
    </OverlayModal>
  );
}
