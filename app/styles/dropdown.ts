import { noSelect, RADIUS_FIELD } from "./layout";
import type { ThemeColors } from "../theme/colors";

// Factories rather than fixed styles, so that Dropdown can apply its own `scale`.
export function dropdownButtonShape(colors: ThemeColors, scale: number) {
  return {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.inputBackground,
    borderRadius: RADIUS_FIELD,
    minHeight: 48 * scale,
    paddingHorizontal: 14 * scale,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  } as const;
}

export function dropdownButtonTextShape(colors: ThemeColors, scale: number) {
  return {
    color: colors.textPrimary,
    fontSize: 15 * scale,
    ...noSelect,
  } as const;
}

export function makeDropdownStyles(colors: ThemeColors) {
  return {
    dropdownLabel: {
      color: colors.textSecondary,
    },
    dropdownValue: {
      flex: 1,
      textAlign: "right",
    },
    dropdownOption: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 48,
      paddingHorizontal: 12,
      // Lets the tint reach beyond the text, which stays in line with the title.
      marginHorizontal: -12,
      borderRadius: RADIUS_FIELD,
    },
    dropdownOptionText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 16,
      ...noSelect,
    },
    dropdownOptionChosen: {
      color: colors.accentText,
      fontWeight: "600",
    },
  } as const;
}
