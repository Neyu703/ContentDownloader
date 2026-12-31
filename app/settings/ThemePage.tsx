import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { useStyles } from "../styles/useStyles";
import type { ThemeColors } from "../theme/colors";
import { PALETTES, paletteColors } from "../theme/palettes";
import { useTheme } from "../theme/ThemeContext";
import type { ThemeSetting } from "../theme/themePreference";
import { ChoiceCard, ChoiceGallery } from "./ChoiceGallery";
import { Segmented } from "./Segmented";

/** The app in miniature: page, card, two lines of text and the main button. */
function PalettePreview({ colors }: { colors: ThemeColors }) {
  const styles = useStyles();
  return (
    <View style={[styles.palettePreview, { backgroundColor: colors.background }]}>
      <View style={[styles.palettePreviewCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.palettePreviewTitle, { backgroundColor: colors.textPrimary }]} />
        <View style={[styles.palettePreviewText, { backgroundColor: colors.textMuted }]} />
        <View style={styles.palettePreviewRow}>
          <View style={[styles.palettePreviewButton, { backgroundColor: colors.accent }]} />
          <View style={[styles.palettePreviewDot, { backgroundColor: colors.success }]} />
          <View style={[styles.palettePreviewDot, { backgroundColor: colors.danger }]} />
        </View>
      </View>
    </View>
  );
}

export function ThemePage() {
  const { t: translate } = useTranslation();
  const { themeSetting, setThemeSetting, scheme, palette: chosen, setPaletteId } = useTheme();

  const modeOptions: { value: ThemeSetting; label: string }[] = [
    { value: "system", label: translate("settings.themeSystem") },
    { value: "light", label: translate("settings.themeLight") },
    { value: "dark", label: translate("settings.themeDark") },
  ];

  return (
    <>
      <Segmented label={translate("settings.themeMode")} options={modeOptions} value={themeSetting} onChange={setThemeSetting} />
      <ChoiceGallery label={translate("settings.theme")}>
        {PALETTES.map((palette) => (
          <ChoiceCard
            key={palette.id}
            name={palette.name}
            hint={palette.light ? undefined : translate("settings.themeDarkOnly")}
            isChosen={palette.id === chosen.id}
            onPress={() => setPaletteId(palette.id)}
          >
            <PalettePreview colors={paletteColors(palette, scheme)} />
          </ChoiceCard>
        ))}
      </ChoiceGallery>
    </>
  );
}
