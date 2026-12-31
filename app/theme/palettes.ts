import { contrast, mix, withContrast } from "./contrast";
import { darkColors, lightColors, type ThemeColors } from "./colors";

/** The colours a palette defines itself; every other shade of ThemeColors is derived from them. */
interface PaletteSlots {
  background: string;
  surface: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  success: string;
  danger: string;
}

interface PaletteSource {
  id: string;
  name: string;
  /** null for palettes that only exist in dark. */
  light: PaletteSlots | null;
  dark: PaletteSlots;
}

export interface Palette {
  /** Stable id, persisted in AsyncStorage — never rename once shipped. */
  id: string;
  /** A proper name, the same in every language. */
  name: string;
  light: ThemeColors | null;
  dark: ThemeColors;
}

export const DEFAULT_PALETTE_ID = "reaper";

/** WCAG AA for normal text. */
const TEXT_CONTRAST = 4.5;

/** Fills in the shades a palette leaves open and nudges its colours where text on them would be hard to read. */
function toThemeColors(slots: PaletteSlots, isDark: boolean): ThemeColors {
  const { background, surface, line } = slots;
  const surfaceVariant = mix(background, surface, 0.5);
  const grounds = [background, surface, surfaceVariant];
  const strongest = isDark ? "#ffffff" : "#000000";
  const textPrimary = withContrast(slots.text, grounds, 7, strongest);
  const readable = (color: string) => withContrast(color, grounds, TEXT_CONTRAST, textPrimary);
  const muted = readable(slots.muted);
  const borderStrong = mix(line, textPrimary, 0.12);
  // The fill moves away from its label, never the label itself, so the palette keeps its own on-colour.
  const awayFromLabel = contrast(slots.onAccent, "#000000") > contrast(slots.onAccent, "#ffffff") ? "#000000" : "#ffffff";
  const accent = withContrast(slots.accent, [slots.onAccent], TEXT_CONTRAST, awayFromLabel);
  const accentText = readable(slots.accent);
  const success = readable(slots.success);
  return {
    background,
    surface,
    surfaceVariant,
    inputBackground: surface,
    border: line,
    borderStrong,
    textPrimary,
    textSecondary: mix(muted, textPrimary, 0.25),
    textMuted: muted,
    textFaint: muted,
    accent,
    accentText,
    accentSelected: slots.accentSoft,
    onAccent: slots.onAccent,
    onSecondary: withContrast(textPrimary, [borderStrong], TEXT_CONTRAST, strongest),
    danger: readable(slots.danger),
    success,
    onSuccess: isDark ? "#0a0a0a" : "#ffffff",
    buttonDisabled: mix(accent, surface, 0.45),
    overlay: isDark ? "rgba(0,0,0,0.6)" : "rgba(0,0,0,0.4)",
  };
}

const PALETTE_SOURCES: PaletteSource[] = [
  {
    id: "windows",
    name: "Windows",
    light: { background: "#f3f3f3", surface: "#ffffff", text: "#1b1b1b", muted: "#5b5b5b", line: "#e0e0e0", accent: "#0067c0", onAccent: "#ffffff", accentSoft: "#e5f1fb", success: "#0f6b0f", danger: "#b3261e" },
    dark: { background: "#202020", surface: "#2b2b2b", text: "#ffffff", muted: "#c5c5c5", line: "#404040", accent: "#60cdff", onAccent: "#00263d", accentSoft: "#223a4d", success: "#6ccb5f", danger: "#ff99a4" },
  },
  {
    id: "standard",
    name: "Blue",
    light: { background: "#f4f6fa", surface: "#ffffff", text: "#1b2433", muted: "#66728a", line: "#e2e7f0", accent: "#2f6df6", onAccent: "#ffffff", accentSoft: "#e8efff", success: "#1a8a4a", danger: "#c8312e" },
    dark: { background: "#0f1420", surface: "#171e2d", text: "#e6ebf5", muted: "#93a0ba", line: "#263049", accent: "#5b8cff", onAccent: "#0b1020", accentSoft: "#1c2a4d", success: "#4cc98a", danger: "#ff7a76" },
  },
  {
    id: "nord",
    name: "Nord",
    light: { background: "#eceff4", surface: "#ffffff", text: "#2e3440", muted: "#5e6a82", line: "#d8dee9", accent: "#5e81ac", onAccent: "#ffffff", accentSoft: "#e1e8f2", success: "#3f7d4e", danger: "#bf616a" },
    dark: { background: "#2e3440", surface: "#3b4252", text: "#eceff4", muted: "#a3adc2", line: "#4c566a", accent: "#88c0d0", onAccent: "#2e3440", accentSoft: "#455364", success: "#a3be8c", danger: "#bf616a" },
  },
  {
    id: "solarized",
    name: "Solarized",
    light: { background: "#fdf6e3", surface: "#fffaf0", text: "#3c545c", muted: "#6b7c80", line: "#e4ddc6", accent: "#268bd2", onAccent: "#ffffff", accentSoft: "#dfeaee", success: "#6f8a00", danger: "#dc322f" },
    dark: { background: "#002b36", surface: "#073642", text: "#d5dcdc", muted: "#839496", line: "#124a57", accent: "#4aa3df", onAccent: "#002b36", accentSoft: "#0d4655", success: "#9bb300", danger: "#ef5a55" },
  },
  {
    id: "gruvbox",
    name: "Gruvbox",
    light: { background: "#fbf1c7", surface: "#f9f5d7", text: "#3c3836", muted: "#7c6f64", line: "#ebdbb2", accent: "#076678", onAccent: "#fbf1c7", accentSoft: "#dfe3c8", success: "#79740e", danger: "#9d0006" },
    dark: { background: "#282828", surface: "#32302f", text: "#ebdbb2", muted: "#a89984", line: "#504945", accent: "#83a598", onAccent: "#282828", accentSoft: "#3b4a4d", success: "#b8bb26", danger: "#fb4934" },
  },
  {
    id: "dracula",
    name: "Dracula",
    light: null,
    dark: { background: "#282a36", surface: "#343746", text: "#f8f8f2", muted: "#a9b0d0", line: "#44475a", accent: "#bd93f9", onAccent: "#282a36", accentSoft: "#44425e", success: "#50fa7b", danger: "#ff5555" },
  },
  {
    id: "rosepine",
    name: "Rosé Pine",
    light: { background: "#faf4ed", surface: "#fffaf3", text: "#575279", muted: "#797593", line: "#e4dccf", accent: "#907aa9", onAccent: "#ffffff", accentSoft: "#ece3ee", success: "#56949f", danger: "#b4637a" },
    dark: { background: "#191724", surface: "#1f1d2e", text: "#e0def4", muted: "#908caa", line: "#2a273f", accent: "#c4a7e7", onAccent: "#191724", accentSoft: "#312d4a", success: "#9ccfd8", danger: "#eb6f92" },
  },
  {
    id: "catppuccin",
    name: "Catppuccin",
    light: { background: "#eff1f5", surface: "#ffffff", text: "#4c4f69", muted: "#6c6f85", line: "#ccd0da", accent: "#1e66f5", onAccent: "#ffffff", accentSoft: "#dce6fd", success: "#40a02b", danger: "#d20f39" },
    dark: { background: "#1e1e2e", surface: "#313244", text: "#cdd6f4", muted: "#a6adc8", line: "#45475a", accent: "#89b4fa", onAccent: "#1e1e2e", accentSoft: "#2f3b5c", success: "#a6e3a1", danger: "#f38ba8" },
  },
  {
    id: "tokyonight",
    name: "Tokyo Night",
    light: { background: "#e1e2e7", surface: "#f0f0f5", text: "#343b58", muted: "#68709a", line: "#c4c8da", accent: "#2e7de9", onAccent: "#ffffff", accentSoft: "#d3e1f8", success: "#587539", danger: "#f52a65" },
    dark: { background: "#1a1b26", surface: "#24283b", text: "#c0caf5", muted: "#8089b3", line: "#343b58", accent: "#7aa2f7", onAccent: "#1a1b26", accentSoft: "#2a3a66", success: "#9ece6a", danger: "#f7768e" },
  },
  {
    id: "github",
    name: "GitHub",
    light: { background: "#f6f8fa", surface: "#ffffff", text: "#1f2328", muted: "#656d76", line: "#d0d7de", accent: "#0969da", onAccent: "#ffffff", accentSoft: "#ddf4ff", success: "#1a7f37", danger: "#cf222e" },
    dark: { background: "#0d1117", surface: "#161b22", text: "#e6edf3", muted: "#8d96a0", line: "#30363d", accent: "#2f81f7", onAccent: "#ffffff", accentSoft: "#10294d", success: "#3fb950", danger: "#f85149" },
  },
  {
    id: "one",
    name: "One",
    light: { background: "#fafafa", surface: "#ffffff", text: "#383a42", muted: "#696c77", line: "#e5e5e6", accent: "#4078f2", onAccent: "#ffffff", accentSoft: "#e4ecfd", success: "#50a14f", danger: "#e45649" },
    dark: { background: "#282c34", surface: "#2f343e", text: "#abb2bf", muted: "#8b93a3", line: "#3e4451", accent: "#61afef", onAccent: "#282c34", accentSoft: "#2c3f5a", success: "#98c379", danger: "#e06c75" },
  },
  {
    id: "everforest",
    name: "Everforest",
    light: { background: "#f3efda", surface: "#fffbef", text: "#5c6a72", muted: "#829181", line: "#e6e2cc", accent: "#3a94c5", onAccent: "#ffffff", accentSoft: "#dcebe9", success: "#8da101", danger: "#f85552" },
    dark: { background: "#2d353b", surface: "#343f44", text: "#d3c6aa", muted: "#9da9a0", line: "#475258", accent: "#7fbbb3", onAccent: "#2d353b", accentSoft: "#3a514f", success: "#a7c080", danger: "#e67e80" },
  },
  {
    id: "monokai",
    name: "Monokai",
    light: null,
    dark: { background: "#272822", surface: "#31322b", text: "#f8f8f2", muted: "#a6a68f", line: "#49483e", accent: "#66d9ef", onAccent: "#272822", accentSoft: "#2f4a4f", success: "#a6e22e", danger: "#f92672" },
  },
  {
    id: "kanagawa",
    name: "Kanagawa",
    light: null,
    dark: { background: "#1f1f28", surface: "#2a2a37", text: "#dcd7ba", muted: "#a09f8a", line: "#363646", accent: "#7e9cd8", onAccent: "#1f1f28", accentSoft: "#2d3a5a", success: "#98bb6c", danger: "#e46876" },
  },
  {
    id: "grau",
    name: "Gray",
    light: { background: "#e9eaec", surface: "#f5f5f6", text: "#222428", muted: "#5f636b", line: "#d0d2d6", accent: "#4b5563", onAccent: "#ffffff", accentSoft: "#dcdee2", success: "#2f7d4f", danger: "#b83a37" },
    dark: { background: "#17181a", surface: "#212225", text: "#e4e5e8", muted: "#9a9ea6", line: "#33353a", accent: "#aab2bf", onAccent: "#17181a", accentSoft: "#30333a", success: "#5fc58a", danger: "#ef7b77" },
  },
  {
    id: "schiefer",
    name: "Slate",
    light: { background: "#e2e8f0", surface: "#f8fafc", text: "#0f172a", muted: "#526077", line: "#cbd5e1", accent: "#475569", onAccent: "#ffffff", accentSoft: "#d5dde9", success: "#15803d", danger: "#b91c1c" },
    dark: { background: "#0f172a", surface: "#1e293b", text: "#e2e8f0", muted: "#94a3b8", line: "#334155", accent: "#94a3b8", onAccent: "#0f172a", accentSoft: "#2b3a52", success: "#4ade80", danger: "#f87171" },
  },
  {
    id: "stein",
    name: "Stone",
    light: { background: "#e7e5e4", surface: "#f5f5f4", text: "#1c1917", muted: "#5f5a56", line: "#d3cfcc", accent: "#57534e", onAccent: "#ffffff", accentSoft: "#dedad7", success: "#3f7d3a", danger: "#b0352f" },
    dark: { background: "#1c1917", surface: "#292524", text: "#e7e5e4", muted: "#a8a29e", line: "#44403c", accent: "#d6d3d1", onAccent: "#1c1917", accentSoft: "#3a3532", success: "#7ccf72", danger: "#f08077" },
  },
];

/** Every selectable palette, the app's own first. */
export const PALETTES: Palette[] = [
  { id: DEFAULT_PALETTE_ID, name: "Reaper", light: lightColors, dark: darkColors },
  ...PALETTE_SOURCES.map(({ id, name, light, dark }) => ({
    id,
    name,
    light: light && toThemeColors(light, false),
    dark: toThemeColors(dark, true),
  })),
];

/** The palette with this id, or the app's own if there is none (any more). */
export function findPalette(id: string): Palette {
  return PALETTES.find((palette) => palette.id === id) ?? PALETTES[0];
}

/** A palette's colours for light or dark; palettes without a light side stay dark. */
export function paletteColors(palette: Palette, scheme: "light" | "dark"): ThemeColors {
  return (scheme === "light" && palette.light) || palette.dark;
}
