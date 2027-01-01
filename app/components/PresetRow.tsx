import { Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { Preset, Presets } from "../downloader/presets";
import { withFeedback } from "../styles/interactive";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";

/** One tap chooses format, quality and folder together; a second tap on the one in use lets go of its folder. */
export function PresetRow({ presets, onPick }: { presets: Presets; onPick: (preset: Preset | null) => void }) {
  const styles = useStyles();
  const lines = useLineLimit();
  const { t: translate } = useTranslation();
  return (
    <View style={styles.presetRow} role="group" aria-label={translate("presets.title")}>
      {presets.list.map((preset) => {
        const isActive = preset.id === presets.activeId;
        return (
          <Pressable
            key={preset.id}
            style={withFeedback(styles, isActive ? [styles.preset, styles.presetActive] : styles.preset)}
            onPress={() => onPick(isActive ? null : preset)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[styles.presetText, isActive && styles.presetTextActive]} numberOfLines={lines(1)}>
              {preset.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
