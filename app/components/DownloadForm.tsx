import { Button, Field, Fold, IconButton, Notice, Segmented, Select } from "@neyu703/react-lib/native";
import { useId, type ReactNode } from "react";
import { Image, Platform, Text, TextInput, View, type NativeSyntheticEvent, type TextInputKeyPressEventData } from "react-native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import { saveDownloadOptions, useDownloadOptions } from "../downloader/downloadOptions";
import { FORMAT_OPTIONS, QUALITY_OPTIONS, type MediaOption } from "../downloader/mediaOptions";
import { SIZE_SCALE_FACTORS } from "../display/displayPreferences";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import type { DownloadFormState } from "../hooks/useDownloadForm";
import { useClipboardLink } from "../hooks/useClipboardLink";
import { shortenLanguageTag } from "../lib/audioLanguages";
import { formatDuration, formatMB, hasPositiveDuration } from "../lib/format";
import { displayTitle } from "../lib/title";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { FormSwitch } from "./FormSwitch";
import { LinkStatus } from "./LinkStatus";
import { MediaExtrasFields } from "./MediaExtrasFields";
import { PresetRow } from "./PresetRow";
import { SearchSheet } from "./SearchSheet";
import { StartTimeField } from "./StartTimeField";
import { ServerNotice } from "./ServerNotice";
import { StorageButton } from "./StorageButton";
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

/** A part of the form that folds in below the one before. */
function Folded({ isOpen, children }: { isOpen: boolean; children: ReactNode }) {
  const styles = useStyles();
  return (
    <Fold isOpen={isOpen}>
      <View style={styles.foldedBelow}>{children}</View>
    </Fold>
  );
}

/** Link, format and quality, with a preview of what the link leads to. */
export function DownloadForm({ form, error }: { form: DownloadFormState; error: string | null }) {
  const styles = useStyles();
  const lines = useLineLimit();
  const { colors } = useTheme();
  const { t: translate, i18n } = useTranslation();
  const { preferences } = useDisplayPreferences();
  const formScale = SIZE_SCALE_FACTORS[preferences.formSize];
  const { linkCheck, preview, plan, knownEntry } = form;
  const planLine = plan && [plan.resolution && `${plan.resolution}p`, plan.sizeMB && `≈ ${formatMB(plan.sizeMB)}`].filter(Boolean).join(" · ");
  const formatId = useId();
  const qualityId = useId();
  const languageId = useId();
  const downloadOptions = useDownloadOptions();
  const clipboardLink = useClipboardLink(form.url === "");
  const languageOptions = form.audioLanguages.map((tag, index) => {
    const language = downloader.getLanguageName(shortenLanguageTag(tag, form.audioLanguages));
    return [tag, index === 0 ? translate("home.originalLanguage", { language }) : language] as const;
  });
  const translated = <T extends string>(options: MediaOption<T>[]) =>
    options.map(({ value, labelKey }) => [value, translate(labelKey)] as const);

  const { qualities: offeredQualities, best } = form.offeredVideo;
  const qualityOptions =
    form.format === "audio"
      ? translated(QUALITY_OPTIONS.audio)
      : translated(QUALITY_OPTIONS.video.filter(({ value }) => offeredQualities.includes(value))).map(([value, label]) =>
          value === "best" && best ? ([value, translate("home.videoQualityBestKnown", { resolution: best })] as const) : ([value, label] as const)
        );

  function pasteOfferedLink() {
    clipboardLink.dismiss();
    void form.pasteUrl();
  }

  function handleUrlKeyPress(event: NativeSyntheticEvent<TextInputKeyPressEventData>) {
    if (!isSubmitKeyPress(event)) return;
    event.preventDefault();
    form.submitField();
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
              <IconButton icon="clipboard-outline" label={translate("home.pasteAccessibilityLabel")} onClick={form.pasteUrl} tinted />
            ) : (
              <IconButton icon="close-circle" label={translate("home.clearUrl")} onClick={form.clearUrl} />
            )}
          </>
        )}
      </Field>

      <Folded isOpen={clipboardLink.isOffered}>
        <Notice
          tone="info"
          action={{ label: translate("home.pasteAccessibilityLabel"), onClick: pasteOfferedLink }}
          onDismiss={clipboardLink.dismiss}
          dismissLabel={translate("home.dismissClipboardLink")}
        >
          {translate("home.clipboardLink")}
        </Notice>
      </Folded>
      <Folded isOpen={linkCheck !== null}>
        {linkCheck && <LinkStatus check={linkCheck} isSiteAccepted={!form.isUrlInvalid} onAcceptSite={form.acceptSite} onSearch={form.searchFor} />}
      </Folded>
      <Folded isOpen={knownEntry !== null}>
        {knownEntry && (
          <Notice tone="info">
            {translate("home.knownLink", {
              date: new Date(knownEntry.completedAt).toLocaleDateString(i18n.language),
              format: (knownEntry.ext ?? (knownEntry.format === "audio" ? "mp3" : "mp4")).toUpperCase(),
            })}
          </Notice>
        )}
      </Folded>
      {/* The placeholder has the size of the result, so only the first opening moves anything. */}
      <Fold isOpen={preview !== null || (form.isPreviewLoading && !form.isUrlInvalid)}>
        <View style={[styles.previewCard, styles.foldedBelow]}>
          {preview?.info.thumbnail ? (
            <Image testID="preview-thumbnail" source={{ uri: preview.info.thumbnail }} style={styles.previewThumbnail} />
          ) : (
            <View style={styles.previewThumbnail} />
          )}
          <View style={styles.previewInfo}>
            {preview ? (
              <>
                <Text style={styles.previewTitle} numberOfLines={lines(2)}>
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
      </Fold>
      <Folded isOpen={Boolean(preview?.info.isLive)}>
        <Notice tone="info">{translate("home.isLive")}</Notice>
      </Folded>
      <Folded isOpen={Boolean(plan?.isConverted || plan?.isReduced)}>
        {plan && <Notice tone="info">{plan.isConverted ? translate("home.willConvert") : translate("home.isReduced", { resolution: plan.resolution })}</Notice>}
      </Folded>
      <Folded isOpen={form.hasPreviewError}>
        <Notice tone="info">{translate(form.isOffline ? "home.previewOffline" : "home.previewFailed")}</Notice>
      </Folded>
      <Fold isOpen={Boolean(preview?.info.thumbnail)}>
        {preview?.info.thumbnail && (
          <ThumbnailSaveButton
            key={preview.url}
            video={{ url: preview.url, thumbnail: preview.info.thumbnail, title: preview.info.title }}
          />
        )}
      </Fold>

      <View style={styles.formControls}>
        {form.presets.list.length > 0 && <PresetRow presets={form.presets} onPick={form.pickPreset} />}
        <Segmented
          id={formatId}
          label={translate("home.formatLabel")}
          options={translated(FORMAT_OPTIONS)}
          value={form.format}
          onPick={form.changeFormat}
          scale={formScale}
        />
        <Select
          id={qualityId}
          label={translate("home.qualityLabel")}
          options={qualityOptions}
          value={form.quality}
          onChange={form.changeQuality}
          scale={formScale}
        />
        {form.audioLanguage && (
          <Select
            id={languageId}
            label={translate("home.audioLanguageLabel")}
            options={languageOptions}
            value={form.audioLanguage}
            onChange={form.changeAudioLanguage}
            scale={formScale}
          />
        )}
        <MediaExtrasFields extras={form.extras} video={preview && { url: preview.url, title: preview.info.title }} scale={formScale} />
        <Fold isOpen={form.missingSpace !== null}>
          {form.missingSpace && (
            <View>
              <Notice tone="error">
                {translate("home.notEnoughSpace", { needed: formatMB(form.missingSpace.neededMB), free: formatMB(form.missingSpace.freeMB) })}
              </Notice>
              <View style={styles.jobErrorActions}>
                <StorageButton />
              </View>
            </View>
          )}
        </Fold>
        <FormSwitch label={translate("schedule.later")} checked={form.isScheduling} onChange={form.setIsScheduling} />
        <Fold isOpen={form.isScheduling}>
          {form.isScheduling && (
            <View>
              <StartTimeField value={form.startTime} onChange={form.setStartTime} />
              {Platform.OS !== "web" && <Notice tone="info">{translate("schedule.androidHint")}</Notice>}
            </View>
          )}
        </Fold>
        <Button
          variant="primary"
          icon={form.isScheduling ? "time-outline" : "download-outline"}
          onClick={() => form.start()}
          disabled={form.isDownloadDisabled}
          loading={form.isBusy}
          scale={formScale}
          style={{ minHeight: 50 * formScale }}
        >
          {translate(
            form.playlist.isPlaylistLoading
              ? "home.downloadButtonPlaylistLoading"
              : form.isSubmitting
                ? "home.downloadButtonSubmitting"
                : form.isScheduling
                  ? "schedule.button"
                  : "home.downloadButton"
          )}
        </Button>
      </View>
      <FormSwitch
          label={translate("home.private")}
          checked={downloadOptions.isPrivate}
          onChange={(isPrivate) => void saveDownloadOptions({ ...downloadOptions, isPrivate })}
        />
      <Folded isOpen={downloadOptions.isPrivate}>
        <Notice tone="info">{translate("home.privateHint")}</Notice>
      </Folded>
      <SearchSheet media={form.search} onPick={form.pickSearchResult} />
      <Folded isOpen={error !== null}>
        {error && <Notice tone="error">{error}</Notice>}
      </Folded>
    </View>
  );
}
