import { useEffect, useState, type ReactNode } from "react";
import { Linking, Platform, Share, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import type { MediaFormat } from "../downloader/types";
import { QUALITY_LABEL_KEYS } from "../lib/format";
import { normalizeUrl } from "../lib/platformDetection";
import { displayTitle } from "../lib/title";
import { SettingsRow } from "../settings/SettingsList";
import { useStyles } from "../styles/useStyles";
import { Notice } from "./Notice";
import { OverlayModal } from "./OverlayModal";

/** What a download and a history entry have in common. */
export interface MediaItem {
  url: string;
  format: MediaFormat;
  quality: string;
  title: string | null;
  uploader?: string | null;
  thumbnail?: string | null;
}

const FORMATS: { format: MediaFormat; labelKey: string }[] = [
  { format: "audio", labelKey: "home.formatAudio" },
  { format: "video", labelKey: "home.formatVideo" },
];

/** Browsers on a desktop often cannot share. */
function canShare(): boolean {
  return Platform.OS !== "web" || typeof navigator.share === "function";
}

/** What can be done with a finished download besides its buttons: another format, and its source link. */
export function MediaActionsSheet({
  item,
  onClose,
  onStarted,
  children,
}: {
  /** null closes the sheet. */
  item: MediaItem | null;
  onClose: () => void;
  /** A download in another format has been started. */
  onStarted?: () => void;
  /** Further rows. */
  children?: ReactNode;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [isChoosingFormat, setIsChoosingFormat] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOpen = item !== null;

  useEffect(() => {
    if (!isOpen) return;
    setIsChoosingFormat(false);
    setIsCopied(false);
    setError(null);
  }, [isOpen]);

  async function startDownload(media: MediaItem, format: MediaFormat, quality: string) {
    setError(null);
    setIsStarting(true);
    try {
      const { url, title, uploader, thumbnail } = media;
      await downloader.enqueue({ url, format, quality, title, uploader, thumbnail });
      onClose();
      onStarted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : translate("home.downloadFailed"));
    } finally {
      setIsStarting(false);
    }
  }

  async function copyLink(link: string) {
    await Clipboard.setStringAsync(link);
    setIsCopied(true);
  }

  function renderActions(media: MediaItem) {
    const link = normalizeUrl(media.url);
    return (
      <View>
        <SettingsRow
          label={translate("mediaActions.otherFormat")}
          icon="swap-horizontal"
          iconColor="#5459e8"
          trailing="page"
          onPress={() => setIsChoosingFormat(true)}
        />
        <SettingsRow
          label={translate("mediaActions.openLink")}
          icon="open-outline"
          iconColor="#1769d2"
          onPress={() => void Linking.openURL(link).catch(() => setError(translate("mediaActions.openFailed")))}
        />
        <SettingsRow
          label={translate(isCopied ? "mediaActions.linkCopied" : "mediaActions.copyLink")}
          icon={isCopied ? "checkmark" : "copy-outline"}
          iconColor="#1d7f45"
          onPress={() => void copyLink(link)}
        />
        {canShare() && (
          <SettingsRow
            label={translate("mediaActions.shareLink")}
            icon="share-social-outline"
            iconColor="#0f7f8c"
            // Closing the system's share sheet rejects in browsers, which is no failure.
            onPress={() => void Share.share({ message: link }).catch(() => {})}
          />
        )}
        {children}
      </View>
    );
  }

  function renderFormats(media: MediaItem) {
    return FORMATS.map(({ format, labelKey }) => (
      <View key={format}>
        <Text style={styles.settingsGroupTitle} accessibilityRole="header">
          {translate(labelKey)}
        </Text>
        {Object.entries(QUALITY_LABEL_KEYS[format]).map(([quality, qualityKey]) => (
          <SettingsRow
            key={quality}
            label={translate(qualityKey)}
            value={format === media.format && quality === media.quality ? translate("mediaActions.current") : undefined}
            disabled={isStarting}
            onPress={() => void startDownload(media, format, quality)}
          />
        ))}
      </View>
    ));
  }

  const title = isChoosingFormat ? translate("mediaActions.otherFormat") : item ? (displayTitle(item.title) ?? item.url) : "";
  return (
    <OverlayModal visible={isOpen} onClose={onClose} title={title}>
      {item && (isChoosingFormat ? renderFormats(item) : renderActions(item))}
      {error && <Notice kind="error" text={error} />}
    </OverlayModal>
  );
}
