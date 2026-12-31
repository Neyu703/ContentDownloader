// Every app icon as plain paths on the 108 canvas of Android's adaptive icons. A launcher shows at
// most the middle 72 and may cut that to a circle, so the subject stays within 33 of the centre.
// `art` is the coloured picture, `mono` the one-colour version for themed icons, where only the
// covered area counts: holes need the even-odd rule instead of a second colour.

const circle = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
const fill = (color, d) => ({ d, fill: color });
const line = (color, width, d) => ({ d, stroke: color, width });

const BLADE = "M66 28C47 21 28 31 21 55C34 43 49 39 66 42Z";
const SNATH = "M66 23V83M53.500 70.500L66 83L78.500 70.500";
const HOOD = "M54 19C39 25 29 41 29 60C29 75 24 90 8 122H100C84 90 79 75 79 60C79 41 69 25 54 19Z";
const HOOD_OPENING = "M54 35C44 40 38 50 38 61C38 72 45 80 54 84C63 80 70 72 70 61C70 50 64 40 54 35Z";
const HOOD_EYES = "M42.5 57L51.5 62C50 67 43.5 65.500 42.5 57ZM65.5 57L56.5 62C58 67 64.5 65.500 65.5 57Z";
const SKULL =
  "M54 23C38.500 23 28 33.500 28 48C28 57 32 62.500 39 66V75C39 78.500 41 80.500 44.500 80.500H63.500C67 80.500 69 78.500 69 75V66C76 62.500 80 57 80 48C80 33.500 69.500 23 54 23Z";
const SKULL_HOLES = [
  circle(42.5, 48.5, 7),
  circle(65.5, 48.5, 7),
  "M52 54H56V60H60.500L54 67.500L47.500 60H52Z",
  "M46 73H48.500V80.500H46Z",
  "M59.500 73H62V80.500H59.500Z",
].join("");
const SOUL =
  "M27 80C44 87 79 82 79 49C79 34 68.500 24 54.500 24C40.500 24 30.500 34 30.500 47.500C30.500 60 41 63 43.500 69.500C45.500 75.500 36 79.500 27 80Z";
const SOUL_FACE = "M44 46.500A3.500 4.500 0 1 0 51 46.500A3.500 4.500 0 1 0 44 46.500ZM60 46.500A3.500 4.500 0 1 0 67 46.500A3.500 4.500 0 1 0 60 46.500Z";
const GLASS = "M39 31H69C69 45 58 47.500 57 54C58 60.500 69 63 69 77H39C39 63 50 60.500 51 54C50 47.500 39 45 39 31Z";
const GLASS_ENDS = "M36 24H72A3.500 3.500 0 0 1 72 31H36A3.500 3.500 0 0 1 36 24ZM36 77H72A3.500 3.500 0 0 1 72 84H36A3.500 3.500 0 0 1 36 77Z";
const SAND = "M43 41H65C62.500 47 56 49 55 54V66.500C60 68 64.500 71 65.500 77H42.500C43.500 71 48 68 53 66.500V54C52 49 45.500 47 43 41Z";
const RAVEN =
  "M8 122C20 86 23 72 28 57C33 40 44 30 57 30C65 30 70.500 34 73 40C80 41.500 86 46 88 55C82 52.500 77 53 71.500 55.500C69 60 69.500 63 72 67L67.500 67.500L71.500 75L66.500 75L72 84C73 92 77 108 84 122Z";
const MOON = circle(56, 50, 27);
const FIGURE =
  "M50 43C45 46 43.500 51 43.500 56C43 65 40 73 36 82H64C62 76 60.500 70 59.500 64L66 62L66.700 82H70L68.200 44C60 37 49 33 38 39C47 38 57 41 65 46.500L65.700 58L58 60C57.500 53 55 46 50 43Z";
const grains = [48, 61, 74]
  .map((y) => `M55.300 ${y}C55 ${y - 9} 60 ${y - 16} 71 ${y - 17}C71 ${y - 7} 65 ${y} 55.300 ${y}ZM52.700 ${y}C53 ${y - 9} 48 ${y - 16} 37 ${y - 17}C37 ${y - 7} 43 ${y} 52.700 ${y}Z`)
  .join("");
const EAR = `M54 18C60 25 60 31 54 38C48 31 48 25 54 18Z${grains}M52.500 77H55.500V90H52.500Z`;
const CLASSIC = [
  { d: "M39 36H69L54 57Z", fill: "#ffffff", stroke: "#ffffff", width: 7 },
  line("#ffffff", 6, "M35 71V73M44.500 69V75M54 67V77M63.500 69V75M73 71V73"),
];

/** `scale` shrinks the drawing around the centre so that a round mask leaves it air.
 * The first one is the standard icon. Ids end up in component names on people's phones: never rename or remove one.
 */
export const ICONS = [
  {
    id: "scythe",
    background: "#37286f",
    scale: 0.88,
    art: [
      fill("#f4efe4", BLADE),
      line("#a99cff", 6.5, SNATH),
    ],
    mono: [fill("#ffffff", BLADE), line("#ffffff", 6.5, SNATH)],
  },
  {
    id: "hood",
    background: "#c22f2f",
    scale: 0.94,
    art: [fill("#241519", HOOD), fill("#0b0607", HOOD_OPENING), fill("#fbe9c6", HOOD_EYES)],
    mono: [fill("#ffffff", HOOD + HOOD_OPENING + HOOD_EYES)],
  },
  {
    id: "skull",
    background: "#c5df49",
    scale: 0.94,
    art: [fill("#1a1d10", SKULL + SKULL_HOLES)],
    mono: [fill("#ffffff", SKULL + SKULL_HOLES)],
  },
  {
    id: "soul",
    background: "#f19ab0",
    scale: 0.9,
    art: [
      fill("#fffaf5", SOUL),
      fill("#3d2130", SOUL_FACE),
      fill("#f8b9c6", circle(41, 56, 3.2) + circle(70, 56, 3.2)),
    ],
    mono: [fill("#ffffff", SOUL + SOUL_FACE)],
  },
  {
    id: "hourglass",
    background: "#0e5f5b",
    scale: 0.88,
    art: [fill("#dcebe4", GLASS), fill("#f0a22e", SAND), fill("#f7f1e1", GLASS_ENDS)],
    mono: [fill("#ffffff", GLASS + SAND), fill("#ffffff", GLASS_ENDS)],
  },
  {
    id: "raven",
    background: "#e67a2a",
    scale: 0.9,
    art: [fill("#1c1819", RAVEN), fill("#f9e3bd", circle(60, 42.5, 3.6))],
    mono: [fill("#ffffff", RAVEN + circle(60, 42.5, 3.6))],
  },
  {
    id: "moon",
    background: "#1b2550",
    scale: 0.95,
    art: [fill("#f3d07a", MOON), fill("#0b1029", "M-8 88C32 75 72 76 116 89V122H-8Z"), fill("#0b1029", FIGURE)],
    mono: [fill("#ffffff", MOON + FIGURE)],
  },
  {
    id: "harvest",
    background: "#1f4b36",
    scale: 0.86,
    art: [fill("#ecb93f", EAR)],
    mono: [fill("#ffffff", EAR)],
  },
  { id: "classic", background: "#5459e8", scale: 1, art: CLASSIC, mono: CLASSIC },
];

const element = ({ d, fill: color = "none", stroke, width }) =>
  `<path fill="${color}" fill-rule="evenodd"${stroke ? ` stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"` : ""} d="${d}"/>`;

/** One icon, or without `background` only its shapes, as SVG; `view` crops to what a launcher shows. */
export const toSvg = (paths, { background, scale, view = "0 0 108 108" }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${background ? `<rect width="108" height="108" fill="${background}"/>` : ""}<g transform="translate(54 54) scale(${scale}) translate(-54 -54)">${paths.map(element).join("")}</g></svg>`;

const xml = 'xmlns:android="http://schemas.android.com/apk/res/android"';

const vectorPath = ({ d, fill: color, stroke, width }) =>
  [
    "    <path",
    `      android:pathData="${d}"`,
    ...(color ? [`      android:fillColor="${color}"`, '      android:fillType="evenOdd"'] : []),
    ...(stroke
      ? [`      android:strokeColor="${stroke}"`, `      android:strokeWidth="${width}"`, '      android:strokeLineCap="round"', '      android:strokeLineJoin="round"']
      : []),
  ].join("\n") + "/>";

/** The same as an Android vector drawable. `size` is its edge in dp, `crop` cuts to what a launcher shows. */
export const toVector = (paths, { background, scale, size = 108, crop = false }) => {
  const edge = crop ? 72 : 108;
  const shift = crop ? ' android:translateX="-18" android:translateY="-18"' : "";
  const tile = background ? `  <path android:fillColor="${background}" android:pathData="M16 0H56A16 16 0 0 1 72 16V56A16 16 0 0 1 56 72H16A16 16 0 0 1 0 56V16A16 16 0 0 1 16 0Z"/>\n` : "";
  const clip = background ? '    <clip-path android:pathData="M34 18H74A16 16 0 0 1 90 34V74A16 16 0 0 1 74 90H34A16 16 0 0 1 18 74V34A16 16 0 0 1 34 18Z"/>\n' : "";
  return `<!-- Generated by assets/icon-source/generate.mjs -->
<vector ${xml} android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${edge}" android:viewportHeight="${edge}">
${tile}  <group${shift}>
${clip}    <group android:pivotX="54" android:pivotY="54" android:scaleX="${scale}" android:scaleY="${scale}">
${paths.map(vectorPath).join("\n")}
    </group>
  </group>
</vector>
`;
};

export const toAdaptiveIcon = (id) => `<!-- Generated by assets/icon-source/generate.mjs -->
<adaptive-icon ${xml}>
  <background android:drawable="@color/icon_${id}"/>
  <foreground android:drawable="@drawable/icon_${id}_foreground"/>
  <monochrome android:drawable="@drawable/icon_${id}_monochrome"/>
</adaptive-icon>
`;

export const toColors = (icons) => `<!-- Generated by assets/icon-source/generate.mjs -->
<resources>
${icons.map(({ id, background }) => `  <color name="icon_${id}">${background}</color>`).join("\n")}
</resources>
`;
