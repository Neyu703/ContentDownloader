import { configureNativeUi, type NativeColors, type NativeIconProps, type SystemIcon } from "@neyu703/react-lib/native";
import { createElement } from "react";
import { Icon, type IconName } from "../components/Icon";
import type { ThemeColors } from "./colors";

type IoniconName = IconName;

// The names a control of the library takes for its icon.
declare module "@neyu703/react-lib/native" {
  interface IconNames extends Record<IoniconName, true> {}
}

/** The icons the library's own controls ask for. */
const SYSTEM_ICONS: Record<SystemIcon, IconName> = {
  clear: "close-circle",
  close: "close",
  search: "search",
  expand: "chevron-down",
  open: "chevron-forward",
  check: "checkmark",
  info: "information-circle",
  ok: "checkmark-circle",
  warning: "warning",
  error: "alert-circle",
};

const LibraryIcon = ({ name, size, color }: NativeIconProps) =>
  createElement(Icon, { name: SYSTEM_ICONS[name as SystemIcon] ?? (name as IconName), size, color });

const builtColors = new WeakMap<ThemeColors, NativeColors>();

/** The app's colours under the library's names; the same object each time, as its controls build their styles once per object. */
function libraryColors(colors: ThemeColors): NativeColors {
  let built = builtColors.get(colors);
  if (!built) {
    built = {
      bgGrouped: colors.background,
      bgCard: colors.surface,
      bgRaised: colors.surfaceVariant,
      bgField: colors.inputBackground,
      label: colors.textPrimary,
      labelSecondary: colors.textSecondary,
      labelTertiary: colors.textMuted,
      placeholder: colors.textFaint,
      separator: colors.border,
      separatorStrong: colors.borderStrong,
      tint: colors.accent,
      onTint: colors.onAccent,
      tintLabel: colors.accentText,
      tintSoft: colors.accentSelected,
      tintDisabled: colors.buttonDisabled,
      green: colors.success,
      // The palettes have no colour between success and danger.
      orange: colors.danger,
      red: colors.danger,
      overlay: colors.overlay,
    };
    builtColors.set(colors, built);
  }
  return built;
}

/** Hands the theme to the controls from the library. */
export function applyThemeToLibrary(colors: ThemeColors): void {
  configureNativeUi({ colors: libraryColors(colors), Icon: LibraryIcon });
}
