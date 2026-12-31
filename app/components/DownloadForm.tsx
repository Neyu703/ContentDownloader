import { Image, Platform, Text, TextInput, View, type NativeSyntheticEvent, type TextInputKeyPressEventData } from "react-native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import { FORMAT_OPTIONS, QUALITY_OPTIONS, type MediaOption } from "../downloader/mediaOptions";
import { SIZE_SCALE_FACTORS } from "../display/displayPreferences";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import type { DownloadFormState } from "../hooks/useDownloadForm";
import { formatDuration, formatMB, hasPositiveDuration } from "../lib/format";
import { displayTitle } from "../lib/title";
import { Reveal } from "../motion/Reveal";
import { Segmented } from "../settings/Segmented";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Button, IconButton } from "./Button";
import { Dropdown } from "./Dropdown";
import { Field } from "./Field";
import { Notice } from "./Notice";
import { ServerNotice } from "./ServerNotice";
import { ThumbnailSaveButton } from "./ThumbnailSaveButton";

/** The link field shows this many lines before it scrolls. */
const MAX_LINK_LINES = 5;

/**
 * Web only: plain Enter in the URL field starts the download (chat-style), Shift+Enter still
 * inserts a newline for typing a batch by hand. Native soft keyboards keep their newline Enter.
 */
function isSubmitKeyPress(event: NativeSyntheticEvent<TextInputKeyPressEventData & { shiftKey?: boolean }>): boolean {
  return Platform.OS === "web" && event.nativeEvent.key === "Enter" && !event.nativeEvent.shiftKey;
}

/** Link, format and quality, with a preview of what the link leads to. */
export function DownloadForm({ form, error }: { form: DownloadFormState; error: string | null }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t: translate, i18n } = useTranslation();
  const { preferences } = useDisplayPreferences();
  const formScale = SIZE_SCALE_FACTORS[preferences.formSize];
  const { urlValidation, preview, plan, knownEntry } = form;
  const planLine = plan && [plan.resolution && `${plan.resolution}p`, plan.sizeMB && `≈ ${formatMB(plan.sizeMB)}`].filter(Boolean).join(" · ");
  const translated = <T extends string>(options: MediaOption<T>[]) =>
    options.map(({ value, labelKey }) => ({ value, label: translate(labelKey) }));

  function handleUrlKeyPress(event: NativeSyntheticEvent<TextInputKeyPressEventData>) {
    if (!isSubmitKeyPress(event)) return;
    event.preventDefault();
    if (!form.isDownloadDisabled) form.start();
  }

  return (
    <View style={[styles.panel, styles.form]}>
      {downloader.checkServer && <ServerNotice checkServer={downloader.checkServer} />}
      <Field>
        {(focusProps) => (
          <>
            <TextInput
              {...focusProps}
              ref={form.inputRef}
              style={[styles.fieldInput, styles.linkInput]}
              placeholder={translate("home.urlPlaceholder")}
              placeholderTextColor={colors.textFaint}
              value={form.url}
              onChangeText={form.setUrl}
              onKeyPress={handleUrlKeyPress}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
              numberOfLines={Platform.OS === "web" ? Math.min(form.url.split("\n").length, MAX_LINK_LINES) : undefined}
              accessibilityLabel={translate("home.urlAccessibilityLabel")}
            />
            {form.url === "" ? (
              <IconButton icon="clipboard-outline" label={translate("home.pasteAccessibilityLabel")} onPress={form.pasteUrl} isTinted />
            ) : (
              <IconButton icon="close-circle" label={translate("home.clearUrl")} onPress={form.clearUrl} />
            )}
          </>
        )}
      </Field>

      <Reveal isOpen={urlValidation !== null}>
        {urlValidation && (
          <View style={styles.foldedBelow}>
            <Notice
              kind={urlValidation.platformId ? "success" : "error"}
              text={
                urlValidation.platformId
                  ? translate(urlValidation.isPlaylist
                      ? "home.urlPlaylistDetected"
                      : urlValidation.isVideoInPlaylist
                        ? "home.urlVideoInPlaylist"
                        : "home.urlRecognizedPlatform", {
                      platform: translate(`platforms.${urlValidation.platformId}`),
                    })
                  : translate("home.urlNotSupported")
              }
            />
          </View>
        )}
      </Reveal>
      <Reveal isOpen={knownEntry !== null}>
        {knownEntry && (
          <View style={styles.foldedBelow}>
            <Notice
              kind="info"
              text={translate("home.knownLink", {
                date: new Date(knownEntry.completedAt).toLocaleDateString(i18n.language),
                format: (knownEntry.ext ?? (knownEntry.format === "audio" ? "mp3" : "mp4")).toUpperCase(),
              })}
            />
          </View>
        )}
      </Reveal>
      {/* The placeholder has the size of the result, so only the first opening moves anything. */}
      <Reveal isOpen={preview !== null || (form.isPreviewLoading && !form.isUrlInvalid)}>
        <View style={[styles.previewCard, styles.foldedBelow]}>
          {preview?.info.thumbnail ? (
            <Image testID="preview-thumbnail" source={{ uri: preview.info.thumbnail }} style={styles.previewThumbnail} />
          ) : (
            <View style={styles.previewThumbnail} />
          )}
          <View style={styles.previewInfo}>
            {preview ? (
              <>
                <Text style={styles.previewTitle} numberOfLines={2}>
                  {displayTitle(preview.info.title)}
                </Text>
                <Text style={styles.previewMeta}>
                  {[preview.info.uploader, hasPositiveDuration(preview.info.duration) ? formatDuration(preview.info.duration) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {planLine ? <Text style={styles.previewMeta}>{planLine}</Text> : null}
              </>
            ) : (
              <Text style={styles.previewMeta}>{translate("home.searchingVideo")}</Text>
            )}
          </View>
        </View>
      </Reveal>
      <Reveal isOpen={Boolean(plan?.isConverted || plan?.isReduced)}>
        {plan && (
          <View style={styles.foldedBelow}>
            <Notice kind="info" text={plan.isConverted ? translate("home.willConvert") : translate("home.isReduced", { resolution: plan.resolution })} />
          </View>
        )}
      </Reveal>
      <Reveal isOpen={form.hasPreviewError}>
        <View style={styles.foldedBelow}>
          <Notice kind="info" text={translate(form.isOffline ? "home.previewOffline" : "home.previewFailed")} />
        </View>
      </Reveal>
      <Reveal isOpen={Boolean(preview?.info.thumbnail)}>
        {preview?.info.thumbnail && (
          <ThumbnailSaveButton
            key={preview.url}
            video={{ url: preview.url, thumbnail: preview.info.thumbnail, title: preview.info.title }}
          />
        )}
      </Reveal>

      <View style={styles.formControls}>
        <Segmented
          label={translate("home.formatLabel")}
          options={translated(FORMAT_OPTIONS)}
          value={form.format}
          onChange={form.changeFormat}
          scale={formScale}
        />
        <Dropdown
          label={translate("home.qualityLabel")}
          options={translated(QUALITY_OPTIONS[form.format])}
          value={form.qualities[form.format]}
          onChange={form.changeQuality}
          scale={formScale}
        />
        <Button
          icon="download-outline"
          label={translate(
            form.playlist.isPlaylistLoading
              ? "home.downloadButtonPlaylistLoading"
              : form.isSubmitting
                ? "home.downloadButtonSubmitting"
                : "home.downloadButton"
          )}
          onPress={() => form.start()}
          disabled={form.isDownloadDisabled}
          isBusy={form.isBusy}
          scale={formScale}
          style={{ minHeight: 50 * formScale }}
        />
      </View>
      <Reveal isOpen={error !== null}>
        <View style={styles.foldedBelow}>{error && <Notice kind="error" text={error} />}</View>
      </Reveal>
    </View>
  );
}
