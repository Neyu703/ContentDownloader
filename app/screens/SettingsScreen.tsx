import { useRef, useState, type ReactNode } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { SearchField, withFeedback } from "@neyu703/react-lib/native";
import { useBackground } from "../backgrounds/BackgroundContext";
import { Icon } from "../components/Icon";
import { useAndroidBack } from "../hooks/useAndroidBack";
import { useDesktop } from "../hooks/useDesktop";
import { Enter } from "../motion/Enter";
import { KeptScrollView, type KeptView } from "../settings/KeptScrollView";
import { SettingsGroups } from "../settings/SettingsGroups";
import { ADVANCED_GROUPS, MAIN_GROUPS, type PageId } from "../settings/settingsLayout";
import { SettingsResults } from "../settings/SettingsResults";
import { PAGE_TITLE_KEYS, useSettingsRows } from "../settings/useSettingsRows";
import { MAX_TITLE_SCALE } from "../styles/settings";
import { useStyles } from "../styles/useStyles";
import { useTopInset } from "../styles/useInsets";
import { useTheme } from "../theme/ThemeContext";

/** From this width on the list and the open page stand side by side. */
const TWO_PANE_MIN_WIDTH = 840;

/** How far an opening page glides; short, so that it only hints at the direction. */
const PAGE_TRAVEL = 40;

/** How far the results and the groups rise when one takes the other's place. */
const SWAP_TRAVEL = 12;

/** Swaps between the groups and the results; further typing changes the results in place. */
function Swap({ isSearching, children }: { isSearching: boolean; children: ReactNode }) {
  const styles = useStyles();
  const initial = useRef(isSearching);
  const hasSwapped = useRef(false);
  if (isSearching !== initial.current) hasSwapped.current = true;
  return (
    <Enter key={isSearching ? "results" : "groups"} fromY={hasSwapped.current ? SWAP_TRAVEL : 0} style={styles.settingsResults}>
      {children}
    </Enter>
  );
}

export function SettingsScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { isActive: isBackgroundActive } = useBackground();
  const { t: translate } = useTranslation();
  const isTwoPane = useWindowDimensions().width >= TWO_PANE_MIN_WIDTH;
  const [{ trail, isBack }, setNavigation] = useState<{ trail: PageId[]; isBack: boolean }>({ trail: [], isBack: false });
  const [query, setQuery] = useState("");
  const offsets = useRef<Record<KeptView, number>>({ list: 0, advanced: 0 });
  const isSearching = query.trim() !== "";

  // Side by side there is always a page next to the list.
  const page: PageId | null = trail[trail.length - 1] ?? (isTwoPane ? "theme" : null);
  const isPageOnly = page !== null && !isTwoPane;
  const hasBack = isPageOnly || trail.length > 1;
  const topInset = useTopInset();
  const { isDesktop } = useDesktop();
  // The list slides back in from the left, but does not move when the tab is first opened.
  const hasLeftList = useRef(false);
  if (isPageOnly) hasLeftList.current = true;
  const hasWindow = page === "background" && isBackgroundActive;
  // Side by side, only a step into or out of a page has a direction; choosing in the list has none.
  const pageTravel = isBack ? -PAGE_TRAVEL : PAGE_TRAVEL;
  const pageFromX = !isTwoPane || trail.length > 1 || (isBack && trail.length === 1) ? pageTravel : 0;

  function openPage(id: PageId, isNested: boolean) {
    if (id === "advanced") offsets.current.advanced = 0;
    setNavigation((current) => ({ trail: isNested ? [...current.trail, id] : [id], isBack: false }));
  }

  const goBack = () => setNavigation((current) => ({ trail: current.trail.slice(0, -1), isBack: true }));

  const currentPages = isTwoPane ? (trail.length > 0 ? trail : (["theme"] satisfies PageId[])) : [];
  const { rows, pages, sheets, notice, clearNotice, isPairedDevice } = useSettingsRows({ onOpenPage: openPage, currentPages });

  function changeQuery(next: string) {
    // A new search starts without what the last export or import had to say.
    clearNotice();
    setQuery(next);
  }

  // Android's back button leaves the open page first, then empties the search.
  useAndroidBack(hasBack || isSearching, () => (hasBack ? goBack() : changeQuery("")));

  const list = (
    <KeptScrollView
      view="list"
      offsets={offsets.current}
      style={[styles.settingsColumn, isTwoPane && styles.settingsColumnList, isDesktop && styles.settingsColumnListDesktop]}
      contentContainerStyle={[styles.settingsColumnScroll, styles.settingsColumnContent, { paddingTop: 24 + topInset }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <Text style={styles.settingsTitle} maxFontSizeMultiplier={MAX_TITLE_SCALE} accessibilityRole="header">
        {translate("settings.title")}
      </Text>
      <SearchField id="settings-search" label={translate("settingsSearch.placeholder")} value={query} onChange={changeQuery} />
      <Swap isSearching={isSearching}>
        {isSearching ? (
          <SettingsResults query={query} rows={rows} isPairedDevice={isPairedDevice} notice={notice} onClear={() => changeQuery("")} />
        ) : (
          <SettingsGroups groups={MAIN_GROUPS} rows={rows} />
        )}
      </Swap>
    </KeptScrollView>
  );

  const previous = trail.length > 1 ? translate(PAGE_TITLE_KEYS[trail[trail.length - 2]]) : translate("settings.title");

  return (
    <View style={[styles.settingsPage, isDesktop && styles.settingsPageDesktop]}>
      {!isPageOnly &&
        (isTwoPane ? (
          list
        ) : (
          <Enter key="list" fromX={hasLeftList.current ? -PAGE_TRAVEL : 0} style={styles.settingsColumn}>
            {list}
          </Enter>
        ))}
      {page && (
        // Keyed so every page starts at its top instead of where the previous one was scrolled to.
        <Enter key={page} fromX={pageFromX} style={[styles.settingsColumn, isDesktop && styles.settingsColumnPageDesktop]}>
          <KeptScrollView view={page === "advanced" ? "advanced" : undefined} offsets={offsets.current} contentContainerStyle={styles.settingsColumnScroll}>
            <View style={[styles.settingsColumnContent, { paddingTop: 24 + topInset }]}>
              {hasBack && (
                <Pressable
                  style={withFeedback(styles.settingsBack)}
                  onPress={goBack}
                  accessibilityRole="button"
                  accessibilityLabel={translate("settings.backTo", { page: previous })}
                >
                  <Icon name="chevron-back" size={24} color={colors.accentText} />
                  <Text style={styles.settingsBackText}>{previous}</Text>
                </Pressable>
              )}
              <Text style={styles.settingsTitle} maxFontSizeMultiplier={MAX_TITLE_SCALE} accessibilityRole="header">
                {translate(PAGE_TITLE_KEYS[page])}
              </Text>
            </View>
            {hasWindow && <View style={styles.settingsWindow} />}
            <View style={[styles.settingsColumnContent, styles.settingsColumnFill, !hasWindow && styles.settingsColumnJoined]}>
              {page === "advanced" ? <SettingsGroups groups={ADVANCED_GROUPS} rows={rows} isNested notice={notice} /> : pages[page]}
            </View>
          </KeptScrollView>
        </Enter>
      )}
      {sheets}
    </View>
  );
}
