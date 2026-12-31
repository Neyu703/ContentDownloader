import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { useBackground } from "../backgrounds/BackgroundContext";
import { NONE_BACKGROUND_ID } from "../backgrounds/backgroundPreference";
import { backgroundRegistry } from "../backgrounds/registry";
import { useStyles } from "../styles/useStyles";
import { ChoiceCard, ChoiceGallery } from "./ChoiceGallery";
import { SettingsGroup } from "./SettingsList";

export function BackgroundPage() {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const { backgroundId, params, setBackground } = useBackground();
  const chosen = backgroundRegistry.find((entry) => entry.id === backgroundId);

  return (
    <>
      {/* Above the gallery, so a change is not hidden below twenty pictures. */}
      {chosen?.ParamsPanel && (
        <SettingsGroup title={translate("background.adjust", { name: translate(chosen.labelKey) })}>
          <View style={styles.settingsPanel}>
            <chosen.ParamsPanel params={params} onChange={(next) => setBackground(backgroundId, next)} />
          </View>
        </SettingsGroup>
      )}
      <ChoiceGallery label={translate("background.title")}>
        <ChoiceCard
          name={translate("background.none")}
          isChosen={!chosen}
          onPress={() => setBackground(NONE_BACKGROUND_ID, {})}
        >
          <View style={styles.backgroundNonePreview} />
        </ChoiceCard>
        {backgroundRegistry.map(({ id, labelKey, Preview, defaultParams }) => (
          <ChoiceCard
            key={id}
            name={translate(labelKey)}
            isChosen={id === backgroundId}
            // Pressing the chosen one again keeps its adjusted values.
            onPress={() => id !== backgroundId && setBackground(id, defaultParams)}
          >
            <Preview />
          </ChoiceCard>
        ))}
      </ChoiceGallery>
    </>
  );
}
