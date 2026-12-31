import type { ThemeColors } from "../theme/colors";
import { RADIUS_PANEL } from "./layout";

/** Panels and what the sheets add to the library's controls. */
export function makeControlStyles(colors: ThemeColors) {
  return {
    shareSheetLink: {
      color: colors.textSecondary,
      fontSize: 15,
      lineHeight: 21,
      marginBottom: 4,
    },
    shareSheetChoice: {
      minHeight: 52,
    },
    panel: {
      backgroundColor: colors.surface,
      borderRadius: RADIUS_PANEL,
      overflow: "hidden",
    },
  } as const;
}
