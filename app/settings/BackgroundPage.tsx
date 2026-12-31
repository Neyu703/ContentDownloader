import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { ListGroup, Notice } from "@neyu703/react-lib/native";
import { useBackground } from "../backgrounds/BackgroundContext";
import { NONE_BACKGROUND_ID } from "../backgrounds/backgroundPreference";
import { backgroundRegistry } from "../backgrounds/registry";
import type { BackgroundDefinition } from "../backgrounds/types";
import { useStyles } from "../styles/useStyles";
import { ChoiceCard, ChoiceGallery } from "./ChoiceGallery";

export function BackgroundPage() {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const { backgroundId, params, setBackground } = useBackground();
  const chosen = backgroundRegistry.find((entry) => entry.id === backgroundId);
  const [hasPickError, setHasPickError] = useState(false);

  async function choose({ id, pickParams, defaultParams }: BackgroundDefinition) {
    setHasPickError(false);
    const isChosen = id === backgroundId;
    if (pickParams) {
      try {
        const picked = await pickParams(isChosen ? params : null);
        if (picked) setBackground(id, picked);
      } catch {
        setHasPickError(true);
      }
      // Pressing the chosen one again keeps its adjusted values.
    } else if (!isChosen) setBackground(id, defaultParams);
  }

  return (
    <>
      {hasPickError && <Notice tone="error">{translate("background.own.failed")}</Notice>}
      {/* Above the gallery, so a change is not hidden below twenty pictures. */}
      {chosen?.ParamsPanel && (
        <ListGroup title={translate("background.adjust", { name: translate(chosen.labelKey) })}>
          <View style={styles.settingsPanel}>
            <chosen.ParamsPanel params={params} onChange={(next) => setBackground(backgroundId, next)} />
          </View>
        </ListGroup>
      )}
      <ChoiceGallery label={translate("background.title")}>
        <ChoiceCard
          name={translate("background.none")}
          isChosen={!chosen}
          onPress={() => setBackground(NONE_BACKGROUND_ID, {})}
        >
          <View style={styles.backgroundNonePreview} />
        </ChoiceCard>
        {backgroundRegistry.map((entry) => (
          <ChoiceCard
            key={entry.id}
            name={translate(entry.labelKey)}
            isChosen={entry.id === backgroundId}
            onPress={() => void choose(entry)}
          >
            <entry.Preview params={entry.id === backgroundId ? params : undefined} />
          </ChoiceCard>
        ))}
      </ChoiceGallery>
    </>
  );
}
