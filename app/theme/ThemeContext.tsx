import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { StatusBar, useColorScheme, type ColorSchemeName } from "react-native";
import { useStoredSetting } from "../lib/restoredSettings";
import { darkColors, type ThemeColors } from "./colors";
import { applyThemeToLibrary } from "./nativeUi";
import { DEFAULT_PALETTE_ID, findPalette, paletteColors, type Palette } from "./palettes";
import { loadPaletteId, loadThemeSetting, savePaletteId, saveThemeSetting, type ThemeSetting } from "./themePreference";

interface ThemeContextValue {
  colors: ThemeColors;
  /** What "system" currently resolves to. A dark-only palette stays dark even when this is "light". */
  scheme: "light" | "dark";
  themeSetting: ThemeSetting;
  setThemeSetting: (setting: ThemeSetting) => void;
  palette: Palette;
  setPaletteId: (id: string) => void;
}

// Default (used by any component rendered outside a ThemeProvider, e.g. an isolated component
// test): the app's original, always-dark palette, with a no-op setter. ThemeProvider below
// replaces this with the real system-scheme-aware, persisted value for the actual app.
const defaultThemeContextValue: ThemeContextValue = {
  colors: darkColors,
  scheme: "dark",
  themeSetting: "system",
  setThemeSetting: () => {},
  palette: findPalette(DEFAULT_PALETTE_ID),
  setPaletteId: () => {},
};

applyThemeToLibrary(darkColors);

const ThemeContext = createContext<ThemeContextValue>(defaultThemeContextValue);

/**
 * Anything other than exactly "light" (including "dark", "unspecified", or an unknown system
 * scheme) is dark, matching the app's original always-dark default.
 */
function resolveScheme(themeSetting: ThemeSetting, systemScheme: ColorSchemeName): "light" | "dark" {
  return (themeSetting === "system" ? systemScheme : themeSetting) === "light" ? "light" : "dark";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeSetting, setThemeSettingState] = useState<ThemeSetting>("system");
  const [paletteId, setPaletteIdState] = useState(DEFAULT_PALETTE_ID);

  useStoredSetting(loadThemeSetting, setThemeSettingState);
  useStoredSetting(loadPaletteId, setPaletteIdState);

  const scheme = resolveScheme(themeSetting, systemScheme);
  const value = useMemo(() => {
    const palette = findPalette(paletteId);
    return {
      colors: paletteColors(palette, scheme),
      scheme,
      themeSetting,
      setThemeSetting: (next: ThemeSetting) => {
        setThemeSettingState(next);
        saveThemeSetting(next);
      },
      palette,
      setPaletteId: (next: string) => {
        setPaletteIdState(next);
        savePaletteId(next);
      },
    };
  }, [paletteId, scheme, themeSetting]);

  // Before the first paint in the new colours, so that both change together.
  useLayoutEffect(() => applyThemeToLibrary(value.colors), [value.colors]);

  // Android draws the app behind the status bar, so its symbols have to stand out from the page. Some
  // palettes are dark only, whatever the scheme says.
  const isLightPage = scheme === "light" && Boolean(value.palette.light);
  return (
    <ThemeContext.Provider value={value}>
      <StatusBar barStyle={isLightPage ? "dark-content" : "light-content"} />
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
