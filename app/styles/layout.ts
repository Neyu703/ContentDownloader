import { Platform } from "react-native";
import type { ThemeColors } from "../theme/colors";

// web-only: react-native-web's Text renders as a real DOM node, so its label is mouse-selectable
// by default unlike native RN Text. Spread into every button-label style so pressing/dragging a
// button doesn't highlight its text like a text selection.
export const noSelect = Platform.select({ web: { userSelect: "none" as const }, default: {} });

// Shared corner radius used across buttons/inputs/badges in dropdown.ts, form.ts, and jobCard.ts.
export const RADIUS_MD = 8;

// Fields and buttons, and the panels around them.
export const RADIUS_FIELD = 12;
export const RADIUS_PANEL = 14;

export function makeLayoutStyles(colors: ThemeColors, isBackgroundActive: boolean) {
  return {
    // Home: everything sits on panels, so a running background shows between them.
    home: {
      flex: 1,
      backgroundColor: isBackgroundActive ? "transparent" : colors.background,
      // web-only: an active background reacts to dragging anywhere, which would otherwise select text.
      userSelect: isBackgroundActive && Platform.OS === "web" ? ("none" as const) : undefined,
    },
    homeContent: {
      width: "100%",
      maxWidth: 640,
      alignSelf: "center",
      padding: 16,
      gap: 16,
    },
    homePage: {
      flex: 1,
    },
    // Upright the page scrolls, and a section is as high as what it holds.
    homeSection: {
      flexGrow: 0,
      flexShrink: 0,
      overflow: "visible",
    },
    homeSectionContent: {
      gap: 16,
    },
    // Form and downloads next to each other, each scrolling on its own.
    homeWide: {
      flex: 1,
      flexDirection: "row",
      justifyContent: "center",
    },
    homeWideForm: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: 420,
    },
    homeWideDownloads: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      maxWidth: 680,
    },
    homeTwoColumns: {
      maxWidth: 1100,
    },
    // A desktop window: the downloads take all the width and height that the form leaves.
    homeDesktopDownloads: {
      maxWidth: "100%",
    },
    homeDesktopContent: {
      maxWidth: "100%",
      flexGrow: 1,
    },
    label: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    // Running text in sheets and notices.
    bodyText: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
    },
    // For a second (or later) label and field below another.
    fieldSpacing: {
      marginTop: 16,
    },
    // Shared checkbox-row indicator — used by PlaylistEntryRow.
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 7,
      borderWidth: 1.5,
      borderColor: colors.textMuted,
      alignItems: "center",
      justifyContent: "center",
    },
    checkboxChecked: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
  } as const;
}
