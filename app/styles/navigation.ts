import type { ThemeColors } from "../theme/colors";

/** React Navigation's own bar height and label size. */
const TAB_BAR_HEIGHT = 49;
const TAB_LABEL_SIZE = 10;
/** Up to here the longest label still fits into a third of a narrow phone. */
const MAX_LABEL_SCALE = 1.6;

/**
 * The tab bar for large system text: React Navigation scales the label but not the bar, which cuts it
 * off. At normal size nothing is set, so its own measures (and the lower bar in landscape) stay.
 */
export function makeTabBarScale(fontScale: number, bottomInset: number) {
  if (fontScale <= 1) return { bar: {}, label: {} };
  const fontSize = TAB_LABEL_SIZE * Math.min(fontScale, MAX_LABEL_SCALE);
  const extra = Math.ceil((fontSize - TAB_LABEL_SIZE) * 1.3);
  return { bar: { height: TAB_BAR_HEIGHT + extra + bottomInset }, label: { fontSize } };
}

export function makeNavigationStyles(colors: ThemeColors, isBackgroundActive: boolean) {
  return {
    tabBar: {
      backgroundColor: colors.surface,
      borderTopColor: colors.border,
    },
    // A desktop window has the navigation at its side, see useDesktop.
    sidebar: {
      backgroundColor: colors.surface,
      borderRightColor: colors.border,
      paddingHorizontal: 12,
      paddingTop: 16,
    },
    sidebarItem: {
      borderRadius: 10,
      marginBottom: 4,
    },
    sidebarLabel: {
      fontSize: 15,
      lineHeight: 20,
    },
    // React Navigation gives each screen's own content container an opaque default background —
    // without overriding it here, BackgroundLayer (behind the whole navigator) never shows through.
    sceneContainer: {
      backgroundColor: isBackgroundActive ? "transparent" : colors.background,
    },
  } as const;
}
