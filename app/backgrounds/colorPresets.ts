type Colors = readonly [purple: string, blue: string, green: string, red: string, orange: string, white: string];

const LABEL_KEYS = [
  "background.presetPurple",
  "background.presetBlue",
  "background.presetGreen",
  "background.presetRed",
  "background.presetOrange",
  "background.presetWhite",
] as const;

/** The choices of one colour setting, which every such setting names alike. */
export const colorPresets = (colors: Colors): { value: string; labelKey: string }[] =>
  colors.map((value, index) => ({ value, labelKey: LABEL_KEYS[index] }));
