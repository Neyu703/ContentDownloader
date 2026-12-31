import { useTheme } from "../theme/ThemeContext";
import type { ThemeColors } from "../theme/colors";
import { useBackground } from "../backgrounds/BackgroundContext";
import { SIZE_SCALE_FACTORS } from "../display/displayPreferences";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import { makeStyles } from "./index";

type Styles = ReturnType<typeof makeStyles>;

const builtStyles = new WeakMap<ThemeColors, Map<string, Styles>>();

/**
 * The app's StyleSheet for the current theme, background and display sizes. Built once and shared:
 * a long list holds hundreds of components that ask for it, and building it takes far longer than
 * rendering one of them.
 */
export function useStyles(): Styles {
  const { colors } = useTheme();
  const { isActive } = useBackground();
  const { preferences } = useDisplayPreferences();
  const jobCardScale = SIZE_SCALE_FACTORS[preferences.jobCardSize];
  const formScale = SIZE_SCALE_FACTORS[preferences.formSize];

  let variants = builtStyles.get(colors);
  if (!variants) builtStyles.set(colors, (variants = new Map()));
  const key = `${isActive} ${jobCardScale} ${formScale}`;
  let styles = variants.get(key);
  if (!styles) variants.set(key, (styles = makeStyles(colors, isActive, jobCardScale, formScale)));
  return styles;
}
