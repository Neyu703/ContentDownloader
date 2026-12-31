import { Platform, View, type ViewStyle } from "react-native";
import { mix } from "../../theme/contrast";
import type { ThemeColors } from "../../theme/colors";
import { useTheme } from "../../theme/ThemeContext";
import type { BackgroundDefinition } from "../types";

const FILL = { flex: 1 } as const;

/** React Native draws CSS gradients under a name of its own; the browser knows them as backgroundImage. */
function gradientStyle(image: string): ViewStyle {
  return Platform.OS === "web" ? ({ backgroundImage: image } as ViewStyle) : { experimental_backgroundImage: image };
}

/** Still gradients in the colours of the current theme: no GPU work, so they cost a phone nothing. */
function define(id: string, image: (colors: ThemeColors) => string): BackgroundDefinition {
  function Gradient() {
    const { colors } = useTheme();
    return <View testID={`gradient-${id}`} style={[FILL, { backgroundColor: colors.background }, gradientStyle(image(colors))]} />;
  }
  return { id, labelKey: `background.gradient.${id}`, component: Gradient, Preview: Gradient, defaultParams: {} };
}

/** The accent, blended into the page as far as `share` says. */
const tint = (colors: ThemeColors, share: number) => mix(colors.background, colors.accentText, share);

export const gradientDefinitions: BackgroundDefinition[] = [
  define("dawn", (colors) => `linear-gradient(180deg, ${tint(colors, 0.45)} 0%, ${tint(colors, 0.16)} 40%, ${colors.background} 75%)`),
  define("dusk", (colors) => `linear-gradient(0deg, ${tint(colors, 0.45)} 0%, ${tint(colors, 0.16)} 40%, ${colors.background} 75%)`),
  define(
    "slope",
    (colors) =>
      `linear-gradient(135deg, ${tint(colors, 0.5)} 0%, ${colors.background} 50%, ${mix(colors.background, colors.success, 0.35)} 100%)`,
  ),
  define(
    "halo",
    (colors) => `radial-gradient(circle at 50% 30%, ${tint(colors, 0.45)} 0%, ${tint(colors, 0.14)} 45%, ${colors.background} 80%)`,
  ),
];
