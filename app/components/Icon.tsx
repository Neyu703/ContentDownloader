import type { ComponentProps } from "react";
import type { StyleProp, TextStyle } from "react-native";
import * as Font from "expo-font";
import Ionicons from "@expo/vector-icons/Ionicons";

/** Loads the icon font up front; without it the first icons flash up as empty boxes. A failure only costs the icons. */
export async function loadIcons(): Promise<void> {
  await Font.loadAsync(Ionicons.font).catch(() => undefined);
}

export type IconName = ComponentProps<typeof Ionicons>["name"];

/** Decorative icon: the control around it carries the label, so screen readers skip the glyph. */
export function Icon({ name, size, color, style }: { name: IconName; size: number; color: string; style?: StyleProp<TextStyle> }) {
  return <Ionicons name={name} size={size} color={color} style={style} aria-hidden importantForAccessibility="no" />;
}
