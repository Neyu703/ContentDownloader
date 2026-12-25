export interface ThemeColors {
  background: string;
  surface: string;
  /** Slightly distinct from `surface` — inner cards (job card, preview card) layered on top of it. */
  surfaceVariant: string;
  inputBackground: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textFaint: string;
  /** Fill for primary buttons/checkboxes/focus rings — dark enough for `onAccent` text at 4.5:1. */
  accent: string;
  /** Accent used as text on `surface` (active tab label) — lighter than `accent` in dark mode for 4.5:1 there too. */
  accentText: string;
  /** Background for a selected/active row (e.g. the picked dropdown option). */
  accentSelected: string;
  onAccent: string;
  /** Text on secondary buttons, which are filled with `borderStrong`. */
  onSecondary: string;
  danger: string;
  success: string;
  onSuccess: string;
  buttonDisabled: string;
  overlay: string;
}

export const darkColors: ThemeColors = {
  background: "#0d0d0d",
  surface: "#1a1a1a",
  surfaceVariant: "#151515",
  inputBackground: "#111",
  border: "#2c2c2c",
  borderStrong: "#3a3a3a",
  textPrimary: "#f0f0f0",
  textSecondary: "#a0a0a0",
  textMuted: "#888",
  textFaint: "#7f7f7f",
  accent: "#5a62f5",
  accentText: "#8b91ff",
  accentSelected: "#2a2a3a",
  onAccent: "#fff",
  onSecondary: "#fff",
  danger: "#ff6b6b",
  success: "#2ecc71",
  onSuccess: "#0a0a0a",
  buttonDisabled: "#3a3a4a",
  overlay: "rgba(0,0,0,0.6)",
};

export const lightColors: ThemeColors = {
  background: "#f2f2f5",
  surface: "#ffffff",
  surfaceVariant: "#f7f7fa",
  inputBackground: "#ffffff",
  border: "#e0e0e5",
  borderStrong: "#c8c8d0",
  textPrimary: "#1a1a1a",
  textSecondary: "#55555c",
  textMuted: "#6b6b72",
  textFaint: "#74747b",
  accent: "#5459e8",
  accentText: "#5459e8",
  accentSelected: "#e6e7fb",
  onAccent: "#fff",
  onSecondary: "#1a1a1a",
  danger: "#c23a3a",
  success: "#248a4d",
  onSuccess: "#fff",
  buttonDisabled: "#8f91c0",
  overlay: "rgba(0,0,0,0.4)",
};
