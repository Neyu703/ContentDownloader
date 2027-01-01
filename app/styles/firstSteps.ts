import type { ThemeColors } from "../theme/colors";

export function makeFirstStepsStyles(colors: ThemeColors) {
  return {
    firstSteps: {
      maxWidth: 320,
      gap: 12,
      marginTop: 8,
    },
    firstStep: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    firstStepText: {
      flexShrink: 1,
      color: colors.textSecondary,
      fontSize: 15,
      lineHeight: 21,
    },
  } as const;
}
