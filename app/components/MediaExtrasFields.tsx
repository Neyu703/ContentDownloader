import { useId } from "react";
import { Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Field, Fold, Notice, Select, SwitchRow } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { MediaExtras } from "../hooks/useMediaExtras";
import { MAX_GIF_SECONDS } from "../lib/clip";
import { formatDuration } from "../lib/format";
import { useStyles } from "../styles/useStyles";
import { SaveExtraButton } from "./SaveExtraButton";

const NO_SUBTITLES = "none";

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.clipTime}>
      <Text style={styles.clipTimeLabel}>{label}</Text>
      <Field>
        {(focusProps) => (
          <TextInput
            {...focusProps}
            style={styles.fieldInput}
            value={value}
            onChangeText={onChange}
            // Number pads have no colon.
            keyboardType="numbers-and-punctuation"
            autoCorrect={false}
            selectTextOnFocus
            accessibilityLabel={label}
          />
        )}
      </Field>
    </View>
  );
}

/** Subtitles, a part of the video, and one file per chapter, as far as the previewed video has them. */
export function MediaExtrasFields({ extras, video, scale }: { extras: MediaExtras; video: { url: string; title: string } | null; scale: number }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const subtitlesId = useId();
  const { clipTimes, subtitles, subtitleLanguage } = extras;
  const subtitleOptions = subtitles.map(({ tag, language, isAutomatic }) => {
    const name = downloader.getLanguageName(language);
    return [tag, isAutomatic ? translate("home.automaticSubtitles", { language: name }) : name] as const;
  });

  return (
    <>
      {subtitles.length > 0 && (
        <Select
          id={subtitlesId}
          label={translate("home.subtitlesLabel")}
          options={[[NO_SUBTITLES, translate("home.noSubtitles")], ...subtitleOptions]}
          value={subtitleLanguage ?? NO_SUBTITLES}
          onChange={(tag) => extras.changeSubtitleLanguage(tag === NO_SUBTITLES ? null : tag)}
          scale={scale}
        />
      )}
      {video && subtitleLanguage && (
        <SaveExtraButton
          key={`${video.url} ${subtitleLanguage}`}
          icon="document-outline"
          labels={{ save: translate("home.saveSubtitles"), saved: translate("home.subtitlesSaved"), failed: translate("errors.subtitlesFailed") }}
          title={video.title}
          onSave={() => downloader.saveSubtitles(video, subtitleLanguage)}
        />
      )}
      <Fold isOpen={extras.canClip}>
        <View style={styles.formSwitch}>
          <SwitchRow label={translate("home.clip")} checked={clipTimes !== null} onChange={extras.changeClipping} />
        </View>
      </Fold>
      <Fold isOpen={clipTimes !== null}>
        {clipTimes && (
          <View style={styles.clipTimes}>
            <TimeField label={translate("home.clipFrom")} value={clipTimes.from} onChange={(from) => extras.changeClipTimes({ from })} />
            <TimeField label={translate("home.clipTo")} value={clipTimes.to} onChange={(to) => extras.changeClipTimes({ to })} />
          </View>
        )}
      </Fold>
      <Fold isOpen={extras.isClipInvalid}>
        <Notice tone="error">{translate("home.clipInvalid", { duration: formatDuration(extras.duration) })}</Notice>
      </Fold>
      <Fold isOpen={extras.canBeGif}>
        <View style={styles.formSwitch}>
          <SwitchRow label={translate("home.asGif")} checked={extras.isGif} onChange={(isGif) => extras.changeClipTimes({ isGif })} />
        </View>
      </Fold>
      <Fold isOpen={extras.isGifTooLong}>
        <Notice tone="error">{translate("home.gifTooLong", { seconds: MAX_GIF_SECONDS })}</Notice>
      </Fold>
      <Fold isOpen={extras.chapterCount > 0}>
        <View style={styles.formSwitch}>
          <SwitchRow
            label={translate("home.splitChapters", { count: extras.chapterCount })}
            checked={extras.isSplitting}
            onChange={extras.changeSplitting}
          />
        </View>
      </Fold>
    </>
  );
}
