import { useState } from "react";
import { Image, Platform, Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Notice } from "@neyu703/react-lib/native";
import { APP_ICON_MOTIFS, findAppIcon, findMotif, type AppIcon, type AppIconId, type AppIconMotif } from "../appIcons/registry";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";

/** First the motif, then one of its variations. Nothing is switched before the button, as Android closes the app for it. */
export function AppIconPage({ value, onChange }: { value: AppIconId; onChange: (id: AppIconId) => Promise<void> }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [draft, setDraft] = useState<AppIconId | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const shown = findAppIcon(draft ?? value);
  const shownMotif = findMotif(shown.id);
  const motifName = translate(`appIcon.motif.${shownMotif.id}`);

  function preview(id: AppIconId) {
    setHasFailed(false);
    setDraft(id);
  }

  function previewMotif(motif: AppIconMotif) {
    if (motif.id === shownMotif.id) return;
    // Back at the motif in use, its variation in use is the one to show.
    preview(motif.id === findMotif(value).id ? value : motif.variations[0].id);
  }

  async function apply() {
    setHasFailed(false);
    setIsApplying(true);
    try {
      await onChange(shown.id);
    } catch {
      setHasFailed(true);
    } finally {
      setIsApplying(false);
    }
  }

  return (
    <View style={styles.appIconPage}>
      <View
        style={styles.appIconHomes}
        accessible
        accessibilityRole="image"
        accessibilityLabel={translate("appIcon.preview", { name: `${motifName}, ${translate(`appIcon.variation.${shown.id}`)}` })}
      >
        <HomeScreenPreview picture={shown.picture} caption={translate("appIcon.light")} />
        <HomeScreenPreview picture={shown.picture} caption={translate("appIcon.dark")} isDark />
      </View>

      <View style={styles.appIconSection}>
        <Button variant="primary" onClick={() => void apply()} disabled={shown.id === value} loading={isApplying}>
          {translate(shown.id === value ? "appIcon.applied" : "appIcon.apply")}
        </Button>
        {hasFailed && <Notice tone="error">{translate("appIcon.failed")}</Notice>}
      </View>

      <View style={styles.appIconSection}>
        <Text style={styles.appIconSectionTitle}>{translate("appIcon.motifLabel")}</Text>
        <View style={styles.appIconTiles} accessibilityRole="radiogroup" accessibilityLabel={translate("appIcon.motifLabel")}>
          {APP_ICON_MOTIFS.map((motif) => (
            <IconTile
              key={motif.id}
              name={translate(`appIcon.motif.${motif.id}`)}
              picture={motif.variations[0].picture}
              isChosen={motif.id === shownMotif.id}
              onPress={() => previewMotif(motif)}
            />
          ))}
        </View>
      </View>

      <View style={styles.appIconSection}>
        <Text style={styles.appIconSectionTitle}>{translate("appIcon.variationLabel")}</Text>
        <View style={styles.appIconTiles} accessibilityRole="radiogroup" accessibilityLabel={translate("appIcon.variationLabel")}>
          {shownMotif.variations.map(({ id, picture }) => (
            <IconTile key={id} name={translate(`appIcon.variation.${id}`)} picture={picture} isChosen={id === shown.id} onPress={() => preview(id)} />
          ))}
        </View>
      </View>

      {Platform.OS === "android" && <Text style={styles.settingsGroupFooter}>{translate("appIcon.androidFooter")}</Text>}
    </View>
  );
}

/** The icon among two others, as on a home screen. */
function HomeScreenPreview({ picture, caption, isDark = false }: { picture: AppIcon["picture"]; caption: string; isDark?: boolean }) {
  const styles = useStyles();
  const neighbour = <View style={[styles.appIconNeighbour, isDark ? styles.appIconNeighbourDark : styles.appIconNeighbourLight]} />;
  return (
    <View style={styles.appIconHome}>
      <View style={[styles.appIconHomeScreen, isDark ? styles.appIconHomeDark : styles.appIconHomeLight]}>
        {neighbour}
        <View style={styles.appIconHomeEntry}>
          <Image source={picture} style={styles.appIconHomePicture} />
          <Text style={[styles.appIconHomeName, isDark ? styles.appIconHomeNameDark : styles.appIconHomeNameLight]}>Reaper</Text>
        </View>
        {neighbour}
      </View>
      <Text style={styles.appIconCaption}>{caption}</Text>
    </View>
  );
}

function IconTile({ name, picture, isChosen, onPress }: { name: string; picture: AppIcon["picture"]; isChosen: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      style={withFeedback(styles, styles.appIconTile)}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={name}
      aria-checked={isChosen}
    >
      <View style={[styles.appIconRing, isChosen && styles.appIconRingChosen]}>
        <Image source={picture} style={styles.appIconTilePicture} />
      </View>
      <Text style={[styles.appIconTileName, isChosen && styles.appIconTileNameChosen]}>{name}</Text>
    </Pressable>
  );
}
