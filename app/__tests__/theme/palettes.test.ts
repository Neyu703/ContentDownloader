import type { ThemeColors } from "../../theme/colors";
import { contrast } from "../../theme/contrast";
import { findPalette, PALETTES, paletteColors } from "../../theme/palettes";

const sides = PALETTES.flatMap((palette) => [
  ...(palette.light ? [[`${palette.name}, light`, palette.light] as const] : []),
  [`${palette.name}, dark`, palette.dark] as const,
]);

const TEXTS = ["textPrimary", "textSecondary", "textMuted", "accentText", "danger", "success"] as const;
const GROUNDS = ["background", "surface", "surfaceVariant"] as const;

/** Every pair of text and ground that falls short of WCAG AA. */
function hardToRead(colors: ThemeColors): string[] {
  const pairs = [
    ...TEXTS.flatMap((text) => GROUNDS.map((ground) => [text, ground] as const)),
    ["onAccent", "accent"] as const,
    ["onSecondary", "borderStrong"] as const,
    ["onSuccess", "success"] as const,
    ["textPrimary", "accentSelected"] as const,
  ];
  return pairs.filter(([text, ground]) => contrast(colors[text], colors[ground]) < 4.5).map((pair) => pair.join(" on "));
}

describe("PALETTES", () => {
  it.each(sides)("%s keeps every text readable", (_name, colors) => {
    expect(hardToRead(colors)).toEqual([]);
  });

  it("has unique ids", () => {
    expect(new Set(PALETTES.map((palette) => palette.id)).size).toBe(PALETTES.length);
  });
});

describe("findPalette / paletteColors", () => {
  it("returns the light side where there is one, otherwise the dark one", () => {
    expect(paletteColors(findPalette("nord"), "light")).toBe(findPalette("nord").light);
    expect(paletteColors(findPalette("nord"), "dark")).toBe(findPalette("nord").dark);
    expect(paletteColors(findPalette("monokai"), "light")).toBe(findPalette("monokai").dark);
  });

  it("falls back to the first palette for an unknown id", () => {
    expect(findPalette("unknown")).toBe(PALETTES[0]);
  });
});
