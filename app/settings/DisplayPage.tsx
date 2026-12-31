import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { ListGroup, ListRow, Segmented, SwitchRow } from "@neyu703/react-lib/native";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import { DEBUG_FIELD_IDS, SIZE_SCALE_FACTORS, type SizeLevel } from "../display/displayPreferences";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";

const SIZE_LEVELS: SizeLevel[] = ["original", "comfortable", "spacious"];

/** Miniature, non-interactive stand-in for a job card, scaled live as the user picks a size level. */
function JobCardSizePreview({ scale }: { scale: number }) {
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const scaled = (baseSize: number) => baseSize * scale;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: scaled(8),
        backgroundColor: colors.surfaceVariant,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        padding: scaled(14),
      }}
    >
      <View style={{ width: scaled(56), height: scaled(32), borderRadius: 4, backgroundColor: colors.background }} />
      <Text style={{ color: colors.textPrimary, fontWeight: "600", fontSize: scaled(14) }} numberOfLines={1}>
        {translate("displaySettings.previewSampleTitle")}
      </Text>
    </View>
  );
}

/** Miniature, non-interactive stand-in for the URL field + download button, scaled live as the user picks a size level. */
function FormSizePreview({ scale }: { scale: number }) {
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const scaled = (baseSize: number) => baseSize * scale;
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
      <View
        style={{
          flex: 1,
          borderWidth: 1,
          borderColor: colors.borderStrong,
          backgroundColor: colors.inputBackground,
          borderRadius: 10,
          padding: scaled(14),
        }}
      >
        <Text style={{ color: colors.textMuted, fontSize: scaled(15) }} numberOfLines={1}>
          {translate("home.urlPlaceholder")}
        </Text>
      </View>
      <View
        style={{
          backgroundColor: colors.accent,
          borderRadius: 8,
          paddingVertical: scaled(12),
          paddingHorizontal: scaled(20),
        }}
      >
        <Text style={{ color: colors.onAccent, fontWeight: "600", fontSize: scaled(15) }} numberOfLines={1}>
          {translate("home.downloadButton")}
        </Text>
      </View>
    </View>
  );
}

export function DisplayPage() {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const { preferences, setJobCardSize, setFormSize, setDebugFieldVisible, setAllDebugFieldsVisible } =
    useDisplayPreferences();

  const sizeOptions = SIZE_LEVELS.map((level) => [level, translate(`displaySettings.size.${level}`)] as const);
  const allFieldsVisible = DEBUG_FIELD_IDS.every((id) => preferences.debugFields[id]);

  return (
    <>
      <ListGroup title={translate("displaySettings.jobCardSizeLabel")}>
        <View style={styles.settingsPanel}>
          <JobCardSizePreview scale={SIZE_SCALE_FACTORS[preferences.jobCardSize]} />
          <Segmented
            id="job-card-size"
            label={translate("displaySettings.jobCardSizeLabel")}
            options={sizeOptions}
            value={preferences.jobCardSize}
            onPick={setJobCardSize}
          />
        </View>
      </ListGroup>

      <ListGroup title={translate("displaySettings.formSizeLabel")}>
        <View style={styles.settingsPanel}>
          <FormSizePreview scale={SIZE_SCALE_FACTORS[preferences.formSize]} />
          <Segmented
            id="form-size"
            label={translate("displaySettings.formSizeLabel")}
            options={sizeOptions}
            value={preferences.formSize}
            onPick={setFormSize}
          />
        </View>
      </ListGroup>

      <ListGroup title={translate("displaySettings.debugFieldsLabel")}>
        {DEBUG_FIELD_IDS.map((id) => (
          <SwitchRow
            key={id}
            label={translate(`displaySettings.debugField.${id}`)}
            checked={preferences.debugFields[id]}
            onChange={(visible) => setDebugFieldVisible(id, visible)}
          />
        ))}
        <ListRow
          label={translate(allFieldsVisible ? "displaySettings.deselectAllFields" : "displaySettings.selectAllFields")}
          onClick={() => setAllDebugFieldsVisible(!allFieldsVisible)}
        />
      </ListGroup>
    </>
  );
}
