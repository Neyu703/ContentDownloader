import { useState } from "react";
import { Image, Platform, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Notice } from "@neyu703/react-lib/native";
import { APP_ICONS, type AppIconId } from "../appIcons/registry";
import { useStyles } from "../styles/useStyles";
import { ChoiceCard, ChoiceGallery } from "./ChoiceGallery";

export function AppIconPage({ value, onChange }: { value: AppIconId; onChange: (id: AppIconId) => Promise<void> }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [hasFailed, setHasFailed] = useState(false);

  async function choose(id: AppIconId) {
    setHasFailed(false);
    if (id === value) return;
    try {
      await onChange(id);
    } catch {
      setHasFailed(true);
    }
  }

  return (
    <>
      {hasFailed && <Notice tone="error">{translate("appIcon.failed")}</Notice>}
      {Platform.OS === "android" && <Text style={styles.settingsGroupFooter}>{translate("appIcon.androidFooter")}</Text>}
      <ChoiceGallery label={translate("appIcon.title")}>
        {APP_ICONS.map(({ id, picture }) => (
          <ChoiceCard key={id} name={translate(`appIcon.name.${id}`)} isChosen={id === value} onPress={() => void choose(id)}>
            <View style={styles.appIconPreview}>
              <Image source={picture} style={styles.appIconPicture} />
            </View>
          </ChoiceCard>
        ))}
      </ChoiceGallery>
    </>
  );
}
