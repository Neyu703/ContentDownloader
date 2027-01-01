// Every app icon as plain paths on the 108 canvas of Android's adaptive icons. A launcher shows at
// most the middle 72 and may cut that to a circle, so the subject stays within 33 of the centre.
// `art` is the coloured picture, `mono` the one-colour version for themed icons, where only the
// covered area counts: holes need the even-odd rule instead of a second colour.

const circle = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
const oval = (x, y, a, b) => `M${x - a} ${y}A${a} ${b} 0 1 0 ${x + a} ${y}A${a} ${b} 0 1 0 ${x - a} ${y}Z`;
/** An upright bar with round ends. */
const pill = (x, y, width, height) => {
  const r = width / 2;
  return `M${x} ${y + r}A${r} ${r} 0 0 1 ${x + width} ${y + r}V${y + height - r}A${r} ${r} 0 0 1 ${x} ${y + height - r}Z`;
};
const round = (value) => Math.round(value * 100) / 100;
const heart = (x, y, size = 1) => {
  const at = (dx, dy) => `${round(x + dx * size)} ${round(y + dy * size)}`;
  return `M${at(0, 7.5)}C${at(-12, -1)} ${at(-7, -8.5)} ${at(0, -3)}C${at(7, -8.5)} ${at(12, -1)} ${at(0, 7.5)}Z`;
};
const fill = (color, d, alpha) => ({ d, fill: color, alpha });
const line = (color, width, d, alpha) => ({ d, stroke: color, width, alpha });

const WHITE = "#ffffff";
const INK = "#17131f";
const BONE = "#f4efe4";
const NIGHT = "#16204a";
const MOON = "#f3d07a";

const headphones = (band, cups, { left, right, top, y }, alpha) => [
  line(band, 5, `M${left} ${y}C${left} ${top - 5} ${right} ${top - 5} ${right} ${y}`, alpha),
  fill(cups, pill(left - 6, y - 9, 11, 20) + pill(right - 5, y - 9, 11, 20), alpha),
];
/** In one colour the headphones would melt into the head, so they are paler. */
const PALE = 0.6;

// Scythe: its handle is the download arrow.
const BLADE = "M66 28C47 21 28 31 21 55C34 43 49 39 66 42Z";
const SNATH = "M66 23V83M53.5 70.5L66 83L78.5 70.5";
const scythe = (blade, snath) => [fill(blade, BLADE), line(snath, 6.5, SNATH)];
const scytheOutline = (color) => [line(color, 3.6, BLADE), line(color, 3.6, SNATH)];

// Hood: something else waits in the dark each time.
const HOOD = "M54 19C39 25 29 41 29 60C29 75 24 90 8 122H100C84 90 79 75 79 60C79 41 69 25 54 19Z";
const HOOD_OPENING = "M54 35C44 40 38 50 38 61C38 72 45 80 54 84C63 80 70 72 70 61C70 50 64 40 54 35Z";
const HOOD_EYES = "M42.5 57L51.5 62C50 67 43.5 65.5 42.5 57ZM65.5 57L56.5 62C58 67 64.5 65.5 65.5 57Z";
const hood = (cloth, dark, inside) => [fill(cloth, HOOD), fill(dark, HOOD_OPENING), inside];
const hoodMono = (inside) => [fill(WHITE, HOOD + HOOD_OPENING), inside];
const hoodEyes = (color) => fill(color, HOOD_EYES);
const hoodArrow = (color) => line(color, 5, "M54 48V70M45.5 62L54 70.5L62.5 62");
const hoodPlay = (color) => ({ ...fill(color, "M49 51V69L64 60Z"), stroke: color, width: 3 });
const hoodSound = (color) => line(color, 4, "M44.5 58V64M50.8 53V69M57.2 56V66M63.5 59V63");

// Skull: its nose is the download arrow.
const SKULL =
  "M54 23C38.5 23 28 33.5 28 48C28 57 32 62.5 39 66V75C39 78.5 41 80.5 44.5 80.5H63.5C67 80.5 69 78.5 69 75V66C76 62.5 80 57 80 48C80 33.5 69.5 23 54 23Z" +
  "M52 54H56V60H60.5L54 67.5L47.5 60H52ZM46 73H48.5V80.5H46ZM59.5 73H62V80.5H59.5Z";
const SKULL_ROUND_EYES = circle(42.5, 48.5, 7) + circle(65.5, 48.5, 7);
const SKULL_HEARTS = heart(42.5, 49) + heart(65.5, 49);
const SKULL_ANGRY_EYES = "M34 43L51 50C49 59 36 58 34 43ZM74 43L57 50C59 59 72 58 74 43Z";
const SKULL_PHONES = { left: 25, right: 83, top: 18, y: 49 };

// Ghost: a soul in changing moods.
const GHOST =
  "M27 80C44 87 79 82 79 49C79 34 68.5 24 54.5 24C40.5 24 30.5 34 30.5 47.5C30.5 60 41 63 43.5 69.5C45.5 75.5 36 79.5 27 80Z";
const GHOST_EYES = oval(47.5, 46.5, 3.5, 4.5) + oval(63.5, 46.5, 3.5, 4.5);
const GHOST_BLUSH = circle(41, 56, 3.2) + circle(70, 56, 3.2);
const GHOST_ASLEEP = "M41.5 46C43.5 53.5 51.5 53.5 53.5 46C50.5 49.5 44.5 49.5 41.5 46ZM58 46C60 53.5 68 53.5 70 46C67 49.5 61 49.5 58 46Z";
const GHOST_SNORE = "M74 24H80L74 31H80";
const GHOST_GRIN = "M42 41L52 46C50 52 43 50 42 41ZM69 41L59 46C61 52 68 50 69 41ZM44 56L49 59L55.5 56L62 59L67 56C66 68 46 68 44 56Z";
const GHOST_SINGS = GHOST_EYES + oval(55.5, 57, 3.5, 4.5);
const GHOST_PHONES = { left: 28, right: 81, top: 19, y: 46 };

// Little reaper: the whole figure with its scythe.
const CLOAK = "M46 32C31 33 25 45 25 57C25 69 22 78 19 86H73C70 78 67 69 67 57C67 45 61 33 46 32Z";
const FACE = oval(46, 57, 14.5, 13);
const SMALL_BLADE = "M81 22C67 15 48 17 38 28C53 25 67 27 81 34Z";
const STAFF = "M81 20V86";
const ARROW_STAFF = "M81 20V85M73 77L81 85L89 77";
const REAPER_EYES = oval(40.5, 56, 2.8, 3.8) + oval(51.5, 56, 2.8, 3.8);
const REAPER_ANGRY_EYES = "M36 52L44 56.5C43 61 37 60 36 52ZM56 52L48 56.5C49 61 55 60 56 52Z";
const REAPER_HEARTS = heart(39.2, 57, 0.68) + heart(52.8, 57, 0.68);
const reaper = ({ cloak, face, blade, staff, staffPath = STAFF }, look) => [
  fill(cloak, CLOAK),
  fill(face, FACE),
  ...look,
  fill(blade, SMALL_BLADE),
  line(staff, 5, staffPath),
  line(cloak, 9, "M62 72L79 66"),
  fill(face, circle(81, 65.5, 4.5)),
];
const reaperMono = (look, staffPath = STAFF) => [
  fill(WHITE, CLOAK + FACE),
  ...look,
  fill(WHITE, SMALL_BLADE),
  line(WHITE, 5, staffPath),
  line(WHITE, 9, "M62 72L79 66"),
];
const reaperWink = (color) => [
  line(color, 2.8, "M37.5 57C38.5 53.5 42.5 53.5 43.5 57"),
  fill(color, oval(51.5, 56, 2.8, 3.8)),
  line(color, 2.4, "M44 63C45.5 65 48 65 49.5 63"),
];
const REAPER = { scale: 0.78, shift: [2.34, 0.78] };

// Cat: its nose is the download arrow.
const CAT = "M29 25C36 27 42 31 46 35C51 33.5 57 33.5 62 35C66 31 72 27 79 25C82 37 82 47 81 55C80 71 68 82 54 82C40 82 28 71 27 55C26 47 26 37 29 25Z";
const CAT_NOSE = "M52.5 60H55.5V63.5H59L54 69.5L49 63.5H52.5Z";
const CAT_EYES =
  "M34 53C38 46.5 46 47.5 49 56C43 59.5 36 58.5 34 53ZM74 53C70 46.5 62 47.5 59 56C65 59.5 72 58.5 74 53Z" + oval(42, 53.5, 1.6, 4.4) + oval(66, 53.5, 1.6, 4.4);
const CAT_MASK =
  "M54 39C42 39 34 46 34 55C34 61 37 65 42 67V74H66V67C71 65 74 61 74 55C74 46 66 39 54 39Z" +
  circle(45, 55, 5) + circle(63, 55, 5) + "M52.5 60H55.5V62.5H58L54 67.5L50 62.5H52.5ZM48 70H50V74H48ZM58 70H60V74H58Z";
const CAT_EARS = "M33 31L41 37L34 43ZM75 31L67 37L74 43Z";
const CAT_SMILING_EYES = "M34.5 56C36.5 48 46.5 48 48.5 56C45.5 52 37.5 52 34.5 56ZM59.5 56C61.5 48 71.5 48 73.5 56C70.5 52 62.5 52 59.5 56Z";
const CAT_WHISKERS = "M24 62L36 64M24 71L36 69M84 62L72 64M84 71L72 69";
const CAT_GRUMPY =
  "M34 49L49 56C46 62 36 61 34 49ZM74 49L59 56C62 62 72 61 74 49ZM43 72L49 75L54 72L59 75L65 72V74.8L59 77.8L54 74.8L49 77.8L43 74.8Z" + CAT_NOSE;

// Raven in profile.
const RAVEN =
  "M8 122C20 86 23 72 28 57C33 40 44 30 57 30C65 30 70.5 34 73 40C80 41.5 86 46 88 55C82 52.5 77 53 71.5 55.5C69 60 69.5 63 72 67L67.5 67.5L71.5 75L66.5 75L72 84C73 92 77 108 84 122Z";
const RAVEN_EYE = circle(60, 42.5, 3.6);
const RAVEN_CUP = pill(39, 47, 15, 20);

// Letter R: its bow is the blade, its leg the download arrow.
const BOW = "M36 23H54C72 23 81 32 81 43C81 56 70 64 54 64C61 59 66 52 66 44C66 38 61 36 53 36H36Z";
const letter = (bow, bars) => [fill(bow, BOW), line(bars, 8, "M36 27V82"), line(bars, 8, "M54 60L76 82M76 65V82H59")];
const letterOutline = (color) => [line(color, 4, "M34 25H54C72 25 79 33 79 43C79 54 69 60 50 61M34 25V82M54 62L75 82M75 66V82H59")];

/** Four variations of each motif, in the order of appIcons/registry.ts.
 * `scale` shrinks the drawing around the centre so that a round mask leaves it air, `shift` then moves it.
 * The first one is the standard icon.
 */
export const ICONS = [
  { id: "scythe_violet", background: "#37286f", scale: 0.88, art: scythe(BONE, "#a99cff"), mono: scythe(WHITE, WHITE) },
  { id: "scythe_blood", background: "#e9e2d2", scale: 0.88, art: scythe("#c22f2f", INK), mono: scythe(WHITE, WHITE) },
  { id: "scythe_moon", background: NIGHT, scale: 0.88, art: [fill(MOON, circle(50, 50, 31)), ...scythe(INK, INK)], mono: scythe(WHITE, WHITE) },
  { id: "scythe_neon", background: "#111014", scale: 0.88, art: scytheOutline("#5fe3b0"), mono: scytheOutline(WHITE) },

  { id: "hood_eyes", background: "#c22f2f", scale: 0.94, art: hood("#241519", "#0b0607", hoodEyes("#fbe9c6")), mono: hoodMono(hoodEyes(WHITE)) },
  { id: "hood_download", background: "#1a1626", scale: 0.94, art: hood("#7a5cff", "#120e1f", hoodArrow(WHITE)), mono: hoodMono(hoodArrow(WHITE)) },
  { id: "hood_play", background: "#f0b93a", scale: 0.94, art: hood("#2a2118", "#120d08", hoodPlay("#f0b93a")), mono: hoodMono(hoodPlay(WHITE)) },
  { id: "hood_sound", background: "#0e5f5b", scale: 0.94, art: hood("#e6f1ea", "#0a2c2b", hoodSound("#6fe0c4")), mono: hoodMono(hoodSound(WHITE)) },

  { id: "skull_toxic", background: "#c5df49", scale: 0.94, art: [fill("#1a1d10", SKULL + SKULL_ROUND_EYES)], mono: [fill(WHITE, SKULL + SKULL_ROUND_EYES)] },
  {
    id: "skull_headphones",
    background: "#232a4d",
    scale: 0.84,
    art: [fill(BONE, SKULL + SKULL_ROUND_EYES), ...headphones("#ff7a59", "#ff7a59", SKULL_PHONES)],
    mono: [fill(WHITE, SKULL + SKULL_ROUND_EYES), ...headphones(WHITE, WHITE, SKULL_PHONES, PALE)],
  },
  { id: "skull_hearts", background: "#f2a0b5", scale: 0.94, art: [fill("#fffaf5", SKULL + SKULL_HEARTS)], mono: [fill(WHITE, SKULL + SKULL_HEARTS)] },
  { id: "skull_rage", background: "#111014", scale: 0.94, art: [fill("#b3121d", SKULL + SKULL_ANGRY_EYES)], mono: [fill(WHITE, SKULL + SKULL_ANGRY_EYES)] },

  {
    id: "ghost_happy",
    background: "#f19ab0",
    scale: 0.9,
    art: [fill("#fffaf5", GHOST), fill("#3d2130", GHOST_EYES), fill("#f8b9c6", GHOST_BLUSH)],
    mono: [fill(WHITE, GHOST + GHOST_EYES)],
  },
  {
    id: "ghost_sleepy",
    background: "#27305e",
    scale: 0.9,
    art: [fill("#dfe4ff", GHOST + GHOST_ASLEEP), line(MOON, 3, GHOST_SNORE)],
    mono: [fill(WHITE, GHOST + GHOST_ASLEEP), line(WHITE, 3, GHOST_SNORE)],
  },
  { id: "ghost_cheeky", background: "#e8742c", scale: 0.9, art: [fill("#1c1417", GHOST), fill("#ffd9a0", GHOST_GRIN)], mono: [fill(WHITE, GHOST + GHOST_GRIN)] },
  {
    id: "ghost_headphones",
    background: "#3aa58b",
    scale: 0.84,
    art: [fill("#fffaf5", GHOST), fill("#123a33", GHOST_SINGS), ...headphones("#123a33", "#f4c94b", GHOST_PHONES)],
    mono: [fill(WHITE, GHOST + GHOST_SINGS), ...headphones(WHITE, WHITE, GHOST_PHONES, PALE)],
  },

  {
    id: "reaper_cute",
    background: "#8f7bf0",
    ...REAPER,
    art: reaper({ cloak: "#221a3d", face: BONE, blade: BONE, staff: "#f3c65a" }, [
      fill("#221a3d", REAPER_EYES),
      fill("#f0a9a9", circle(36, 62.5, 2.3) + circle(56, 62.5, 2.3)),
    ]),
    mono: reaperMono([fill(WHITE, REAPER_EYES)]),
  },
  {
    id: "reaper_grim",
    background: "#101014",
    ...REAPER,
    art: reaper({ cloak: "#c22f2f", face: "#1b0a0c", blade: "#e9e6e0", staff: "#8d8790" }, [fill("#ffd76a", REAPER_ANGRY_EYES)]),
    mono: reaperMono([fill(WHITE, REAPER_ANGRY_EYES)]),
  },
  {
    id: "reaper_hearts",
    background: "#f6c2cf",
    ...REAPER,
    art: reaper({ cloak: "#fffaf5", face: "#5a2a3d", blade: "#e0577c", staff: "#5a2a3d" }, [fill("#fffaf5", REAPER_HEARTS)]),
    mono: reaperMono([fill(WHITE, REAPER_HEARTS)]),
  },
  {
    id: "reaper_wink",
    background: "#1f6f5c",
    ...REAPER,
    art: reaper({ cloak: "#0d2b26", face: BONE, blade: "#a8ecd0", staff: "#a8ecd0", staffPath: ARROW_STAFF }, reaperWink("#0d2b26")),
    mono: reaperMono(reaperWink(WHITE), ARROW_STAFF),
  },

  { id: "cat_black", background: "#f0b93a", scale: 0.9, art: [fill(INK, CAT + CAT_EYES + CAT_NOSE)], mono: [fill(WHITE, CAT + CAT_EYES + CAT_NOSE)] },
  { id: "cat_skull", background: "#3b2a78", scale: 0.9, art: [fill("#120e1f", CAT), fill(BONE, CAT_MASK)], mono: [fill(WHITE, CAT + CAT_MASK)] },
  {
    id: "cat_happy",
    background: "#f2a9bb",
    scale: 0.9,
    art: [fill("#fffaf5", CAT + CAT_EARS), fill("#3d2130", CAT_SMILING_EYES), fill("#d9486e", CAT_NOSE), line("#3d2130", 2, CAT_WHISKERS)],
    mono: [fill(WHITE, CAT + CAT_EARS + CAT_SMILING_EYES + CAT_NOSE)],
  },
  { id: "cat_grumpy", background: "#b3261e", scale: 0.9, art: [fill("#16090a", CAT), fill("#ffe2b0", CAT_GRUMPY)], mono: [fill(WHITE, CAT + CAT_GRUMPY)] },

  { id: "raven_dusk", background: "#e67a2a", scale: 0.9, art: [fill("#1c1819", RAVEN), fill("#f9e3bd", RAVEN_EYE)], mono: [fill(WHITE, RAVEN + RAVEN_EYE)] },
  {
    id: "raven_moon",
    background: "#1b2550",
    scale: 0.9,
    art: [fill(MOON, circle(60, 48, 32)), fill("#0b1029", RAVEN + RAVEN_EYE)],
    mono: [fill(WHITE, RAVEN + RAVEN_EYE)],
  },
  { id: "raven_white", background: "#23202b", scale: 0.9, art: [fill("#efeae0", RAVEN), fill("#c22f2f", RAVEN_EYE)], mono: [fill(WHITE, RAVEN + RAVEN_EYE)] },
  {
    id: "raven_headphones",
    background: "#2b7a78",
    scale: 0.9,
    art: [fill("#0c2524", RAVEN), fill("#d9fff4", RAVEN_EYE), line("#ffb648", 5, "M47 52C47 42 49 34 53 29"), fill("#ffb648", RAVEN_CUP)],
    mono: [fill(WHITE, RAVEN + RAVEN_EYE + RAVEN_CUP)],
  },

  { id: "letter_violet", background: "#37286f", scale: 0.88, art: letter(BONE, "#a99cff"), mono: letter(WHITE, WHITE) },
  { id: "letter_blood", background: "#111014", scale: 0.88, art: letter("#d92b36", BONE), mono: letter(WHITE, WHITE) },
  { id: "letter_lime", background: "#d8ef5b", scale: 0.88, art: letter("#1a1d10", "#1a1d10"), mono: letter(WHITE, WHITE) },
  { id: "letter_line", background: "#f3e9da", scale: 0.88, art: letterOutline("#1f4b36"), mono: letterOutline(WHITE) },
];

/** The id of the first icon with the same one-colour picture, so that each of them is stored once. */
export const monoOwner = ({ mono, scale }) =>
  ICONS.find((icon) => icon.scale === scale && JSON.stringify(icon.mono) === JSON.stringify(mono)).id;

const element = ({ d, fill: color = "none", stroke, width, alpha }) =>
  `<path fill="${color}" fill-rule="evenodd"${alpha ? ` opacity="${alpha}"` : ""}${stroke ? ` stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"` : ""} d="${d}"/>`;

/** One icon, or without `background` only its shapes, as SVG; `view` crops to what a launcher shows. */
export const toSvg = (paths, { background, scale, shift: [x, y] = [0, 0], view = "0 0 108 108" }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${background ? `<rect width="108" height="108" fill="${background}"/>` : ""}<g transform="translate(${54 + x} ${54 + y}) scale(${scale}) translate(-54 -54)">${paths.map(element).join("")}</g></svg>`;

const xml = 'xmlns:android="http://schemas.android.com/apk/res/android"';

const vectorPath = ({ d, fill: color, stroke, width, alpha }) =>
  [
    "    <path",
    `      android:pathData="${d}"`,
    ...(color ? [`      android:fillColor="${color}"`, '      android:fillType="evenOdd"'] : []),
    ...(color && alpha ? [`      android:fillAlpha="${alpha}"`] : []),
    ...(stroke
      ? [`      android:strokeColor="${stroke}"`, `      android:strokeWidth="${width}"`, '      android:strokeLineCap="round"', '      android:strokeLineJoin="round"']
      : []),
    ...(stroke && alpha ? [`      android:strokeAlpha="${alpha}"`] : []),
  ].join("\n") + "/>";

/** The same as an Android vector drawable. `size` is its edge in dp, `crop` cuts to what a launcher shows. */
export const toVector = (paths, { background, scale, shift: [x, y] = [0, 0], size = 108, crop = false }) => {
  const edge = crop ? 72 : 108;
  const origin = crop ? ' android:translateX="-18" android:translateY="-18"' : "";
  const tile = background ? `  <path android:fillColor="${background}" android:pathData="M16 0H56A16 16 0 0 1 72 16V56A16 16 0 0 1 56 72H16A16 16 0 0 1 0 56V16A16 16 0 0 1 16 0Z"/>\n` : "";
  const clip = background ? '    <clip-path android:pathData="M34 18H74A16 16 0 0 1 90 34V74A16 16 0 0 1 74 90H34A16 16 0 0 1 18 74V34A16 16 0 0 1 34 18Z"/>\n' : "";
  return `<!-- Generated by assets/icon-source/generate.mjs -->
<vector ${xml} android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${edge}" android:viewportHeight="${edge}">
${tile}  <group${origin}>
${clip}    <group android:pivotX="54" android:pivotY="54" android:scaleX="${scale}" android:scaleY="${scale}"${x || y ? ` android:translateX="${x}" android:translateY="${y}"` : ""}>
${paths.map(vectorPath).join("\n")}
    </group>
  </group>
</vector>
`;
};

export const toAdaptiveIcon = (id, monoId) => `<!-- Generated by assets/icon-source/generate.mjs -->
<adaptive-icon ${xml}>
  <background android:drawable="@color/icon_${id}"/>
  <foreground android:drawable="@drawable/icon_${id}_foreground"/>
  <monochrome android:drawable="@drawable/icon_${monoId}_monochrome"/>
</adaptive-icon>
`;

export const toColors = (icons) => `<!-- Generated by assets/icon-source/generate.mjs -->
<resources>
${icons.map(({ id, background }) => `  <color name="icon_${id}">${background}</color>`).join("\n")}
</resources>
`;
