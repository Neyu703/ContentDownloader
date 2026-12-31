import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon } from "../components/Icon";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";

/** One fewer than the most pictures a row can hold. */
const FILLERS = ["a", "b", "c", "d"];

/** Grid of pictures to choose one from. */
export function ChoiceGallery({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.gallery} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {children}
      {FILLERS.map((key) => (
        <View key={key} style={styles.galleryFiller} />
      ))}
    </View>
  );
}

export function ChoiceCard({
  name,
  hint,
  isChosen,
  onPress,
  children,
}: {
  name: string;
  hint?: string;
  isChosen: boolean;
  onPress: () => void;
  /** The picture; fills the card's preview area. */
  children: ReactNode;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      style={withFeedback(styles, styles.galleryCard)}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={hint ? `${name}, ${hint}` : name}
      aria-checked={isChosen}
    >
      <View style={[styles.galleryFrame, isChosen && styles.galleryFrameChosen]}>
        <View style={styles.galleryPreview}>{children}</View>
        {isChosen && (
          <View style={styles.galleryTick}>
            <Icon name="checkmark" size={14} color={colors.onAccent} />
          </View>
        )}
      </View>
      <Text style={[styles.galleryName, isChosen && styles.galleryNameChosen]} numberOfLines={1}>
        {name}
      </Text>
      {hint && <Text style={styles.galleryHint}>{hint}</Text>}
    </Pressable>
  );
}
