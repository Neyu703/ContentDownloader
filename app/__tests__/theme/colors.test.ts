import { darkColors, lightColors, type ThemeColors } from "../../theme/colors";

/** WCAG relative luminance of a "#rgb" or "#rrggbb" colour. */
function luminance(hex: string): number {
  const digits = hex.slice(1);
  const full = digits.length === 3 ? digits.replace(/./g, "$&$&") : digits;
  const [red, green, blue] = [0, 2, 4].map((start) => {
    const channel = parseInt(full.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe.each<[string, ThemeColors]>([
  ["dark", darkColors],
  ["light", lightColors],
])("%s theme", (_name, colors) => {
  it("keeps secondary button text readable on its fill", () => {
    expect(contrast(colors.onSecondary, colors.borderStrong)).toBeGreaterThanOrEqual(4.5);
  });
});
