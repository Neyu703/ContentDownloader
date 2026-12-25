import { Platform, type ViewStyle } from "react-native";
import type { ThemeColors } from "../theme/colors";

// web-only: react-native-web's Text renders as a real DOM node, so its label is mouse-selectable
// by default unlike native RN Text. Spread into every button-label style so pressing/dragging a
// button doesn't highlight its text like a text selection.
export const noSelect = Platform.select({ web: { userSelect: "none" as const }, default: {} });

// Shared corner radius used across buttons/inputs/badges in dropdown.ts, form.ts, and jobCard.ts.
export const RADIUS_MD = 8;

// Shared modal card shell used by changelog.ts and playlist.ts.
export function modalCard(colors: ThemeColors) {
  return {
    width: "100%",
    maxWidth: 480,
    height: "85%",
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: 20,
    gap: 10,
  } as const;
}

// Unscaled (scale=1) shapes match form.ts's original button/secondaryButton exactly, so
// PlaylistPickerModal/CookieImportModal/ChangelogModal (which share those keys) render
// unchanged — only the HomeScreen/JobCard-specific scaled variants pass scale != 1.
export function primaryButtonShape(colors: ThemeColors, scale = 1) {
  return {
    backgroundColor: colors.accent,
    borderRadius: RADIUS_MD,
    padding: 12 * scale,
    alignItems: "center",
  } as const;
}

export function primaryButtonTextShape(colors: ThemeColors, scale = 1) {
  return {
    color: colors.onAccent,
    fontWeight: "600",
    fontSize: 15 * scale,
    ...noSelect,
  } as const;
}

export function secondaryButtonShape(colors: ThemeColors, scale = 1) {
  return {
    backgroundColor: colors.borderStrong,
    borderRadius: RADIUS_MD,
    paddingVertical: 10 * scale,
    paddingHorizontal: 14 * scale,
    alignItems: "center",
  } as const;
}

export function secondaryButtonTextShape(colors: ThemeColors, scale = 1) {
  return { ...primaryButtonTextShape(colors, scale), color: colors.onSecondary } as const;
}

export function makeLayoutStyles(colors: ThemeColors, isBackgroundActive: boolean) {
  return {
    // Rendered on a plain View, not SafeAreaView: RN's SafeAreaView is iOS-only (a plain View on
    // Android anyway), and react-native-web's version overrides this padding with
    // env(safe-area-inset-*) — i.e. 0, putting the card flush against a phone browser's edges.
    page: {
      flex: 1,
      // Transparent when an animated background is active, so BackgroundLayer (mounted behind the
      // nav stack in App.tsx) shows through instead of being hidden by this screen's own backdrop.
      backgroundColor: isBackgroundActive ? "transparent" : colors.background,
      alignItems: "center",
      justifyContent: "center",
      // 16 = the standard compact-window gutter; the card's own padding below adds the rest.
      padding: 16,
      // web-only: an active background reacts to click-and-drag anywhere on screen, which would
      // otherwise drag-select whatever's underneath the cursor over the empty margin around card.
      // card explicitly opts back into selection below, so its own text is unaffected.
      userSelect: isBackgroundActive && Platform.OS === "web" ? ("none" as const) : undefined,
    },
    card: {
      width: "100%",
      maxWidth: 480,
      maxHeight: "90%",
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 24,
      // web-only: clips content past maxHeight so the job list's own ScrollView (not this card) is
      // the one scrollable region. NOT on native — jobList isn't flex:1 there (see its own comment),
      // so clipping here would just hide overflowing content with nothing able to scroll to it.
      overflow: Platform.select({ web: "hidden" as const, default: "visible" as const }),
      // web-only: opts back into normal text selection, overriding page's userSelect:none above.
      userSelect: Platform.OS === "web" ? ("text" as const) : undefined,
    },
    cardWide: {
      maxWidth: 920,
    },
    // Home on the web in a low window: the card itself scrolls, form and jobs together. A style on
    // the card rather than a wrapping ScrollView, so crossing the height threshold (on-screen
    // keyboard opening) never remounts the form. React Native's types lack CSS's "auto".
    cardLowWindow: {
      overflow: "auto" as string as ViewStyle["overflow"],
    },
    // Goes with cardLowWindow: undoes the web-only flex:1 of the row and the job list, which would
    // otherwise shrink them to the space left in the card instead of letting the card scroll.
    contentHeight: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: "auto",
    },
    // Home has no header (title/subtitle were removed as visual clutter — see the app-name
    // rework), so the URL field needs a bit more breathing room above it than the shared card
    // padding gives Settings' own header, or it reads as flush/cramped against the card edge.
    cardHome: {
      paddingTop: 32,
    },
    twoColumnRow: {
      flexDirection: "row",
      gap: 24,
      // web-only: lets this row be clamped by card's maxHeight instead of growing to its content's
      // full height, so the job list's ScrollView further down can actually become scrollable.
      // NOT on native — React Native's real Yoga engine (unlike RN Web's more forgiving flexbox)
      // collapses a flex:1 child of a content-sized (maxHeight-only, non-stretched) parent to
      // near-zero height with overlapping children (confirmed on-device 2026-08-20, the exact
      // reason flex:1 was removed from here in the first place — do not re-add it unconditionally).
      flex: Platform.select({ web: 1, default: undefined }),
      minHeight: Platform.select({ web: 0, default: undefined }),
    },
    twoColumnLeft: {
      flex: 1,
    },
    twoColumnRight: {
      flex: 1,
      minWidth: 0,
      minHeight: Platform.select({ web: 0, default: undefined }),
    },
    title: {
      fontSize: 26,
      fontWeight: "700",
      color: colors.textPrimary,
      textAlign: "center",
      marginBottom: 6,
    },
    label: {
      fontSize: 12,
      color: colors.textMuted,
      marginBottom: 4,
    },
    // Spaces out a second (or later) label+field pair in a settings-style stack — the first one
    // already sits right under the title and needs no extra gap above it.
    fieldSpacing: {
      marginTop: 16,
    },
    searchMessage: {
      fontSize: 12,
      color: colors.textSecondary,
      textAlign: "center",
      marginBottom: 10,
    },
    // The padding makes the text link about 40 px high to the touch; the margins give most of that
    // space back without letting neighbouring links overlap noticeably.
    linkButton: {
      alignSelf: "center",
      paddingVertical: 12,
      paddingHorizontal: 8,
      marginTop: 2,
      marginBottom: -6,
    },
    // flushTop for a link button: also cancels out part of its own top padding.
    linkFlushTop: {
      marginTop: -6,
    },
    linkText: {
      color: colors.textSecondary,
      textDecorationLine: "underline",
      fontSize: 13,
      ...noSelect,
    },
    // Full-width, bordered action rows used for the Settings screen's tappable entries
    // (changelog, cookie import, downloads folder) — replaces plain underlined links there.
    settingsActions: {
      gap: 8,
    },
    settingsAction: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADIUS_MD,
      paddingVertical: 12,
      paddingHorizontal: 14,
    },
    settingsActionPressed: {
      backgroundColor: colors.accentSelected,
      borderColor: colors.borderStrong,
    },
    settingsActionText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: "500",
      ...noSelect,
    },
    settingsActionChevron: {
      color: colors.textMuted,
      fontSize: 20,
      lineHeight: 20,
    },
    // Groups Settings into titled sections (general / appearance / downloads / about) instead of
    // one undifferentiated stack.
    settingsSectionHeader: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "600",
      marginTop: 24,
      marginBottom: 8,
    },
    // Settings' content scrolls inside the card on short windows (phone landscape) instead of being
    // clipped by card's maxHeight — same web-only flex split as jobList (see its comment in jobCard.ts).
    settingsScroll: {
      flex: Platform.select({ web: 1, default: undefined }),
      minHeight: Platform.select({ web: 0, default: undefined }),
    },
    // Empty-state call to action (e.g. History with nothing recorded yet) — points to the next step.
    emptyStateAction: {
      alignSelf: "center",
      marginTop: 8,
      paddingHorizontal: 20,
    },
    errorText: {
      color: colors.danger,
      textAlign: "center",
      fontSize: 13,
    },
    successText: {
      color: colors.success,
      textAlign: "center",
      fontSize: 13,
    },
    legalNotice: {
      color: colors.textMuted,
      fontSize: 12,
      textAlign: "center",
      marginTop: 20,
    },
    // Zeroes a marginTop that only makes sense when stacked below another element — used when the
    // clear-finished link or the job list is the first thing in the right column instead.
    flushTop: {
      marginTop: 0,
    },
    // Generic hover/press feedback for Pressables whose surrounding color varies (paste icon,
    // links, secondary/download buttons, dropdown rows, playlist controls, modal actions) — opacity
    // dimming reads consistently regardless of the underlying background. See withFeedback() in
    // interactive.ts. Order matters when both apply: pressed must come after hovered in the style
    // array so it overrides hovered's opacity instead of the two competing.
    interactiveHovered: {
      opacity: 0.85,
    },
    interactivePressed: {
      opacity: 0.65,
    },
    // Shared checkbox-row indicator — used by PlaylistEntryRow and the display-settings field list.
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 5,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: "center",
      justifyContent: "center",
    },
    checkboxChecked: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    checkboxMark: {
      color: colors.onAccent,
      fontSize: 14,
      fontWeight: "700",
      ...noSelect,
    },
  } as const;
}
