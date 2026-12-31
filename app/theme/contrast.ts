type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  const value = hex.slice(1);
  const full = value.length === 3 ? value.replace(/./g, "$&$&") : value;
  return [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16)) as Rgb;
}

/** Blends two hex colours; `share` is how much of `second` ends up in the result (0–1). */
export function mix(first: string, second: string, share: number): string {
  const from = toRgb(first);
  const to = toRgb(second);
  return `#${from.map((channel, index) => Math.round(channel + (to[index] - channel) * share).toString(16).padStart(2, "0")).join("")}`;
}

function luminance(hex: string): number {
  const [red, green, blue] = toRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG contrast ratio of two hex colours (1–21). */
export function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** Moves `color` towards `towards` in small steps until it reaches `ratio` against every one of `against`. */
export function withContrast(color: string, against: string[], ratio: number, towards: string): string {
  for (let share = 0; share < 1; share += 0.05) {
    const candidate = mix(color, towards, share);
    if (against.every((other) => contrast(candidate, other) >= ratio)) return candidate;
  }
  return towards;
}
