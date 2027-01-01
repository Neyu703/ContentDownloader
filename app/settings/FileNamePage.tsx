import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { ListGroup, SwitchRow } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import { NAME_PARTS, saveDownloadOptions, useDownloadOptions, type NamePart } from "../downloader/downloadOptions";
import { composeFileName } from "../lib/fileName";
import { useStyles } from "../styles/useStyles";

export function FileNamePage() {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const options = useDownloadOptions();
  const { nameParts } = options;
  const example = composeFileName(nameParts, {
    title: translate("fileName.exampleTitle"),
    uploader: translate("fileName.exampleChannel"),
    uploadDate: "20261224",
    format: "video",
    quality: "1080",
  });

  function toggle(part: NamePart, isOn: boolean) {
    const others = nameParts.filter((name) => name !== part);
    void saveDownloadOptions({ ...options, nameParts: isOn ? [...others, part] : others });
  }

  return (
    <>
      <ListGroup title={translate("fileName.example")}>
        <View style={styles.settingsPanel}>
          <Text testID="file-name-example" style={styles.fileNameExample} accessibilityLiveRegion="polite">
            {`${example}.mp4`}
          </Text>
        </View>
      </ListGroup>
      <ListGroup title={translate("fileName.parts")} footer={translate("fileName.footer")}>
        {NAME_PARTS.map((part) => (
          <SwitchRow
            key={part}
            label={translate(`fileName.part.${part}`)}
            checked={nameParts.includes(part)}
            // A file needs a name.
            disabled={nameParts.length === 1 && nameParts[0] === part}
            onChange={(isOn) => toggle(part, isOn)}
          />
        ))}
      </ListGroup>
      <ListGroup title={translate("fileName.playlists")} footer={translate("fileName.playlistsFooter")}>
        <SwitchRow
          label={translate("fileName.numberPlaylists")}
          checked={options.isNumberingPlaylists}
          onChange={(isNumberingPlaylists) => void saveDownloadOptions({ ...options, isNumberingPlaylists })}
        />
        {downloader.pickDownloadsFolder && (
          <SwitchRow
            label={translate("fileName.playlistFolders")}
            checked={options.hasPlaylistFolders}
            onChange={(hasPlaylistFolders) => void saveDownloadOptions({ ...options, hasPlaylistFolders })}
          />
        )}
      </ListGroup>
    </>
  );
}
