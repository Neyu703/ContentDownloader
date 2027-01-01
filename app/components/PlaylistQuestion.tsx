import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Sheet } from "@neyu703/react-lib/native";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";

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
  const lines = useLineLimit();
  const { t: translate } = useTranslation();
  return (
    <Sheet open={isOpen} onClose={onClose} title={translate("playlistQuestion.title")}>
      {videoTitle && (
        <Text style={styles.shareSheetLink} numberOfLines={lines(2)}>
          {videoTitle}
        </Text>
      )}
      <Button variant="primary" icon="play" onClick={() => onChoose("video")} style={styles.shareSheetChoice}>
        {translate("playlistQuestion.video")}
      </Button>
      <Button icon="list" onClick={() => onChoose("playlist")} style={styles.shareSheetChoice}>
        {translate("playlistQuestion.playlist")}
      </Button>
    </Sheet>
  );
}
