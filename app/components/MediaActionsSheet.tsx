import { useEffect, useState, type ReactNode } from "react";
import { Linking, Platform, Share, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useTranslation } from "react-i18next";
import { ListRow, Notice, Sheet } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import { FORMAT_OPTIONS, QUALITY_OPTIONS } from "../downloader/mediaOptions";
import type { ClipRange, MediaFormat } from "../downloader/types";
import { normalizeUrl } from "../lib/platformDetection";
import { reusableUploader } from "../lib/redownload";
import { displayTitle } from "../lib/title";
import { useStyles } from "../styles/useStyles";

/** What a download and a history entry have in common. */
export interface MediaItem {
  url: string;
  format: MediaFormat;
  quality: string;
  title: string | null;
  uploader?: string | null;
  isLive?: boolean;
  thumbnail?: string | null;
  isPrivate?: boolean;
  clip?: ClipRange | null;
  audioLanguage?: string | null;
  subtitleLanguage?: string | null;
  splitChapters?: boolean;
}

/** Browsers on a desktop often cannot share. */
function canShare(): boolean {
  return Platform.OS !== "web" || typeof navigator.share === "function";
}

/** What can be done with a finished download besides its buttons: another format, and its source link. */
export function MediaActionsSheet({
  item,
  title: ownTitle,
  onClose,
  onStarted,
  onOpenFile,
  children,
}: {
  /** null closes the sheet. */
  item: MediaItem | null;
  /** Heading, if it is not the title of the item. */
  title?: string | null;
  onClose: () => void;
  /** A download in another format has been started. */
  onStarted?: () => void;
  /** Opens the file itself, where there is one. */
  onOpenFile?: () => void;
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
      const { url, title, thumbnail, isPrivate, clip, audioLanguage, splitChapters } = media;
      await downloader.enqueue({
        url,
        format,
        quality,
        title,
        uploader: reusableUploader(media),
        thumbnail,
        isPrivate,
        clip,
        audioLanguage,
        splitChapters,
        // Only a video has a place for them. A GIF is not asked for again: choosing a format means wanting the file itself.
        subtitleLanguage: format === "video" ? media.subtitleLanguage : undefined,
      });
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
        {onOpenFile && (
          <ListRow
            label={translate(media.format === "audio" ? "mediaActions.playAudio" : "mediaActions.playVideo")}
            icon="play"
            iconColor="#c2410c"
            onClick={() => {
              onClose();
              onOpenFile();
            }}
          />
        )}
        <ListRow
          label={translate("mediaActions.otherFormat")}
          icon="swap-horizontal"
          iconColor="#5459e8"
          trailing="page"
          onClick={() => setIsChoosingFormat(true)}
        />
        <ListRow
          label={translate("mediaActions.openLink")}
          icon="open-outline"
          iconColor="#1769d2"
          onClick={() => void Linking.openURL(link).catch(() => setError(translate("mediaActions.openFailed")))}
        />
        <ListRow
          label={translate(isCopied ? "mediaActions.linkCopied" : "mediaActions.copyLink")}
          icon={isCopied ? "checkmark" : "copy-outline"}
          iconColor="#1d7f45"
          onClick={() => void copyLink(link)}
        />
        {canShare() && (
          <ListRow
            label={translate("mediaActions.shareLink")}
            icon="share-social-outline"
            iconColor="#0f7f8c"
            // Closing the system's share sheet rejects in browsers, which is no failure.
            onClick={() => void Share.share({ message: link }).catch(() => {})}
          />
        )}
        {children}
      </View>
    );
  }

  function renderFormats(media: MediaItem) {
    return FORMAT_OPTIONS.map(({ value: format, labelKey }) => (
      <View key={format}>
        <Text style={styles.settingsGroupTitle} accessibilityRole="header">
          {translate(labelKey)}
        </Text>
        {QUALITY_OPTIONS[format].map(({ value: quality, labelKey: qualityKey }) => (
          <ListRow
            key={quality}
            label={translate(qualityKey)}
            value={format === media.format && quality === media.quality ? translate("mediaActions.current") : undefined}
            disabled={isStarting}
            onClick={() => void startDownload(media, format, quality)}
          />
        ))}
      </View>
    ));
  }

  const title = isChoosingFormat ? translate("mediaActions.otherFormat") : item ? (displayTitle(ownTitle ?? item.title) ?? item.url) : "";
  return (
    <Sheet open={isOpen} onClose={onClose} title={title}>
      {item && (isChoosingFormat ? renderFormats(item) : renderActions(item))}
      {error && <Notice tone="error">{error}</Notice>}
    </Sheet>
  );
}
