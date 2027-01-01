import { useId, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Field, ListGroup, ListRow, Segmented, Select, Sheet } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import { FORMAT_OPTIONS, QUALITY_OPTIONS } from "../downloader/mediaOptions";
import { savePresets, usePresets, withoutPreset, withPreset, type Preset } from "../downloader/presets";
import type { MediaFormat } from "../downloader/types";
import { generateGroupId } from "../lib/format";
import { useStyles } from "../styles/useStyles";
import { TILE } from "./SettingsRow";

const MAX_NAME_LENGTH = 24;
const FIRST_QUALITIES: Record<MediaFormat, string> = { audio: "320", video: "best" };

function LabelledInput({ label, hint, value, onChange, maxLength }: { label: string; hint?: string; value: string; onChange: (value: string) => void; maxLength?: number }) {
  const styles = useStyles();
  return (
    <View style={styles.labelledField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Field>
        {(input) => <TextInput {...input} style={styles.fieldInput} value={value} onChangeText={onChange} maxLength={maxLength} accessibilityLabel={label} accessibilityHint={hint} autoCorrect={false} />}
      </Field>
      {hint && <Text style={styles.fieldLabel}>{hint}</Text>}
    </View>
  );
}

/** Makes, changes and deletes the choices that Home offers with one tap. */
export function PresetsPage() {
  const { t: translate } = useTranslation();
  const presets = usePresets();
  // Kept while the sheet closes, so that it does not empty on its way out.
  const [draft, setDraft] = useState<Preset>({ id: "", name: "", format: "audio", quality: FIRST_QUALITIES.audio, folder: "" });
  const [isOpen, setIsOpen] = useState(false);
  const formatId = useId();
  const qualityId = useId();
  const isKnown = presets.list.some(({ id }) => id === draft.id);
  const hasFolders = downloader.pickDownloadsFolder !== undefined;
  const change = (part: Partial<Preset>) => setDraft((current) => ({ ...current, ...part }));

  function open(preset: Preset) {
    setDraft(preset);
    setIsOpen(true);
  }

  function close(next: typeof presets) {
    void savePresets(next);
    setIsOpen(false);
  }

  const describe = ({ quality, format, folder }: Preset) =>
    [translate(QUALITY_OPTIONS[format].find(({ value }) => value === quality)!.labelKey), hasFolders && folder].filter(Boolean).join(" · ");

  return (
    <>
      <ListGroup footer={translate("presets.footer")}>
        {presets.list.map((preset) => (
          <ListRow key={preset.id} label={preset.name} value={describe(preset)} trailing="page" onClick={() => open(preset)} />
        ))}
        <ListRow
          label={translate("presets.add")}
          icon="add"
          iconColor={TILE.indigo}
          onClick={() => open({ id: generateGroupId(), name: "", format: "audio", quality: FIRST_QUALITIES.audio, folder: "" })}
        />
      </ListGroup>
      <Sheet open={isOpen} onClose={() => setIsOpen(false)} title={translate(isKnown ? "presets.edit" : "presets.add")}>
        <LabelledInput label={translate("presets.name")} value={draft.name} onChange={(name) => change({ name })} maxLength={MAX_NAME_LENGTH} />
        <Segmented
          id={formatId}
          label={translate("home.formatLabel")}
          options={FORMAT_OPTIONS.map(({ value, labelKey }) => [value, translate(labelKey)] as const)}
          value={draft.format}
          onPick={(format) => change({ format, quality: FIRST_QUALITIES[format] })}
        />
        <Select
          id={qualityId}
          label={translate("home.qualityLabel")}
          options={QUALITY_OPTIONS[draft.format].map(({ value, labelKey }) => [value, translate(labelKey)] as const)}
          value={draft.quality}
          onChange={(quality) => change({ quality })}
        />
        {hasFolders && (
          <LabelledInput label={translate("presets.folder")} hint={translate("presets.folderHint")} value={draft.folder} onChange={(folder) => change({ folder })} />
        )}
        <Button
          variant="primary"
          disabled={draft.name.trim() === ""}
          onClick={() => close(withPreset(presets, { ...draft, name: draft.name.trim(), folder: draft.folder.trim() }))}
        >
          {translate("presets.save")}
        </Button>
        {isKnown && (
          <Button variant="danger-outline" onClick={() => close(withoutPreset(presets, draft.id))}>
            {translate("presets.delete")}
          </Button>
        )}
      </Sheet>
    </>
  );
}
