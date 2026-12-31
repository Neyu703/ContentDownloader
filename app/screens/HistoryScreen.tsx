import { useCallback, useMemo, useState } from "react";
import { FlatList, Text, TextInput, View } from "react-native";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { BackupImportSheet } from "../components/BackupImportSheet";
import { Button, IconButton } from "../components/Button";
import { Chip } from "../components/Chip";
import { EmptyState } from "../components/EmptyState";
import { Field } from "../components/Field";
import { HistoryFilterSheet } from "../components/HistoryFilterSheet";
import { HistoryRow, type HistoryRowActions } from "../components/HistoryRow";
import { Icon } from "../components/Icon";
import { MediaActionsSheet } from "../components/MediaActionsSheet";
import { Notice } from "../components/Notice";
import { OverlayModal } from "../components/OverlayModal";
import { SelectionBar } from "../components/SelectionBar";
import { UndoBar } from "../components/UndoBar";
import { useAndroidBack } from "../hooks/useAndroidBack";
import { useBackup } from "../hooks/useBackup";
import { useStableActions } from "../hooks/useStableActions";
import { downloader } from "../downloader";
import { appendHistoryEntries, loadHistory, removeHistoryEntries, setHistoryEntriesPinned, type HistoryEntry } from "../lib/downloadHistory";
import { filterHistory, NO_FILTER, sitesOf } from "../lib/historyFilter";
import { searchHistory } from "../lib/historySearch";
import { PLATFORM_HOSTS } from "../lib/platformDetection";
import { Enter } from "../motion/Enter";
import { Reveal } from "../motion/Reveal";
import type { RootTabParamList } from "../navigation/types";
import { SettingsRow } from "../settings/SettingsList";
import { useStyles } from "../styles/useStyles";
import { useTopInset } from "../styles/useTopInset";
import { useTheme } from "../theme/ThemeContext";

export function HistoryScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const navigation = useNavigation<NavigationProp<RootTabParamList>>();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  // The last removal (single entry or "clear all"), offered for undo instead of a confirm dialog.
  const [lastRemoved, setLastRemoved] = useState<HistoryEntry[] | null>(null);
  const [redownloadingId, setRedownloadingId] = useState<string | null>(null);
  const [redownloadError, setRedownloadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [isLoaded, setIsLoaded] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [filter, setFilter] = useState(NO_FILTER);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [actionsEntry, setActionsEntry] = useState<HistoryEntry | null>(null);
  // null unless entries are being selected.
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string> | null>(null);
  // Entries that are folding up before they are really removed, and those that fold back in.
  const [leavingIds, setLeavingIds] = useState<ReadonlySet<string>>(new Set());
  const [restoredIds, setRestoredIds] = useState<ReadonlySet<string>>(new Set());
  const topInset = useTopInset();
  const matches = useMemo(() => filterHistory(searchHistory(entries, query), filter), [entries, query, filter]);
  const sites = useMemo(() => sitesOf(entries), [entries]);
  // Only what is on the list counts: nothing may happen to an entry that a filter hides.
  const selectedEntries = matches.filter((entry) => selectedIds?.has(entry.id));
  const isSelecting = selectedIds !== null;

  const reloadEntries = useCallback(async () => {
    setEntries(await loadHistory());
    setIsLoaded(true);
  }, []);

  const { message, clearMessage, picked, dismissPicked, exportBackup, pickBackup, importBackup } = useBackup(reloadEntries);
  const siteName = (site: string) => (site in PLATFORM_HOSTS ? translate(`platforms.${site}`) : site);
  const activeFilters = [
    filter.format !== null && { label: translate(`history.formats.${filter.format}`), cleared: { ...filter, format: null } },
    filter.site !== null && { label: siteName(filter.site), cleared: { ...filter, site: null } },
    filter.sort !== "newest" && { label: translate(`history.sortBy.${filter.sort}`), cleared: { ...filter, sort: NO_FILTER.sort } },
  ].filter((active) => active !== false);
  // "Clear history" keeps the favourites.
  const clearable = entries.filter((entry) => !entry.pinned);

  // Reloads every time this tab gains focus, so a download finished while on Home shows up
  // immediately on switching here, without duplicating historyRecorder's own capture logic. A
  // pending undo from an earlier visit is dropped — it would no longer be next to its context.
  useFocusEffect(
    useCallback(() => {
      setLastRemoved(null);
      setRedownloadError(null);
      setSelectedIds(null);
      clearMessage();
      reloadEntries();
    }, [reloadEntries])
  );

  async function handleRemove(removedEntries: HistoryEntry[]) {
    setLastRemoved(removedEntries);
    await removeHistoryEntries(removedEntries.map((entry) => entry.id));
    await reloadEntries();
  }

  async function finishRemoval(entry: HistoryEntry) {
    await handleRemove([entry]);
    setLeavingIds((ids) => new Set([...ids].filter((id) => id !== entry.id)));
  }

  function runFromMenu(action: () => Promise<void>) {
    setIsMenuOpen(false);
    void action();
  }

  async function handleUndo() {
    // Only reachable while the undo bar (rendered for a non-null lastRemoved) is showing.
    const restoredEntries = lastRemoved!;
    setLastRemoved(null);
    setRestoredIds(new Set(restoredEntries.map((entry) => entry.id)));
    await appendHistoryEntries(restoredEntries);
    await reloadEntries();
  }

  /** Pins all of them, or unpins them if there is nothing left to pin. */
  async function handleTogglePin(changed: HistoryEntry[]) {
    setSelectedIds(null);
    const isPinning = changed.some((entry) => !entry.pinned);
    await setHistoryEntriesPinned(changed.map((entry) => entry.id), isPinning);
    await reloadEntries();
  }

  async function handleRemoveSelected() {
    setSelectedIds(null);
    await handleRemove(selectedEntries);
  }

  function toggleSelected(entry: HistoryEntry) {
    setSelectedIds((ids) => {
      const next = new Set(ids);
      if (!next.delete(entry.id)) next.add(entry.id);
      return next;
    });
  }

  useAndroidBack(isSelecting, () => setSelectedIds(null));

  /** Stops at the first failure; what has not been started by then stays selected. */
  async function handleRedownload(wanted: HistoryEntry[]) {
    setRedownloadError(null);
    try {
      for (const entry of wanted) {
        setRedownloadingId(entry.id);
        await downloader.enqueue({
          url: entry.url,
          format: entry.format,
          quality: entry.quality,
          title: entry.title,
          uploader: entry.uploader,
          thumbnail: entry.thumbnail,
        });
        setSelectedIds((ids) => ids && new Set([...ids].filter((id) => id !== entry.id)));
      }
      navigation.navigate("Home");
    } catch (err) {
      setRedownloadError(err instanceof Error ? err.message : translate("home.downloadFailed"));
    } finally {
      setRedownloadingId(null);
    }
  }

  const rowActions = useStableActions<HistoryRowActions>({
    onRedownload: (entry) => handleRedownload([entry]),
    onTogglePin: (entry) => handleTogglePin([entry]),
    onOpenActions: setActionsEntry,
    onSelect: toggleSelected,
    onRemove: (entry) => setLeavingIds((ids) => new Set(ids).add(entry.id)),
    onRemoved: finishRemoval,
  });
  const isAllSelected = selectedEntries.length === matches.length;
  const header = (
    <View style={styles.historyHeader}>
      <View style={styles.historyTitleRow}>
        <Text style={styles.settingsTitle} accessibilityRole="header">
          {isSelecting ? translate("history.selected", { count: selectedEntries.length }) : translate("history.title")}
        </Text>
        {isSelecting ? (
          <View style={styles.historyTitleActions}>
            <Button
              kind="plain"
              label={translate(isAllSelected ? "history.selectNone" : "history.selectAll")}
              onPress={() => setSelectedIds(new Set(isAllSelected ? [] : matches.map((entry) => entry.id)))}
            />
            <IconButton icon="close" label={translate("history.endSelection")} onPress={() => setSelectedIds(null)} />
          </View>
        ) : (
          entries.length > 0 && (
            <View style={styles.historyTitleActions}>
              <IconButton icon="options-outline" label={translate("history.filter")} onPress={() => setIsFilterOpen(true)} color={colors.accentText} />
              <IconButton icon="ellipsis-horizontal" label={translate("history.moreActions")} onPress={() => setIsMenuOpen(true)} color={colors.accentText} />
            </View>
          )
        )}
      </View>
      {entries.length > 0 && (
        <Field>
          {(focusProps) => (
            <>
              <Icon name="search" size={18} color={colors.textMuted} style={styles.fieldIcon} />
              <TextInput
                {...focusProps}
                style={styles.fieldInput}
                value={query}
                onChangeText={setQuery}
                placeholder={translate("history.searchPlaceholder")}
                placeholderTextColor={colors.textFaint}
                accessibilityLabel={translate("history.searchPlaceholder")}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                clearButtonMode="never"
              />
              {query !== "" && <IconButton icon="close-circle" label={translate("history.clearSearch")} onPress={() => setQuery("")} />}
            </>
          )}
        </Field>
      )}
      {activeFilters.length > 0 && (
        <View style={styles.chipRow}>
          {activeFilters.map(({ label, cleared }) => (
            <Chip key={label} label={label} removeLabel={translate("history.removeFilter", { filter: label })} onRemove={() => setFilter(cleared)} />
          ))}
        </View>
      )}
      <Reveal isOpen={redownloadError !== null}>{redownloadError && <Notice kind="error" text={redownloadError} />}</Reveal>
      <Reveal isOpen={message !== null}>
        {message && <Notice kind={message.isError ? "error" : "info"} text={message.text} />}
      </Reveal>
    </View>
  );

  const importButton = (
    <Button kind="plain" label={translate("backup.import")} onPress={() => void pickBackup()} />
  );

  return (
    <View style={styles.settingsPage}>
      <FlatList
        testID="history-list"
        style={styles.settingsColumn}
        contentContainerStyle={[styles.settingsColumnContent, styles.settingsColumnFill, styles.historyList, { paddingTop: 24 + topInset }, isSelecting && styles.historyListAboveBar]}
        keyboardShouldPersistTaps="handled"
        data={matches}
        keyExtractor={(entry) => entry.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          !isLoaded ? null : entries.length > 0 ? (
            <EmptyState icon="search" title={translate("history.noMatches")}>
              {activeFilters.length > 0 && <Button kind="tinted" label={translate("history.clearFilters")} onPress={() => setFilter(NO_FILTER)} />}
            </EmptyState>
          ) : (
            <View style={styles.panel}>
              <EmptyState icon="time-outline" title={translate("history.empty")} hint={translate("history.emptyHint")}>
                <Button label={translate("history.emptyAction")} onPress={() => navigation.navigate("Home")} />
                {importButton}
              </EmptyState>
            </View>
          )
        }
        // Rows are tall: a few at a time keeps scrolling smooth.
        initialNumToRender={8}
        maxToRenderPerBatch={4}
        windowSize={9}
        renderItem={({ item, index }) => (
          <HistoryRow
            entry={item}
            isFirst={index === 0}
            isLast={index === matches.length - 1}
            isLeaving={leavingIds.has(item.id)}
            isRestored={restoredIds.has(item.id)}
            isSubmitting={redownloadingId === item.id}
            isLocked={redownloadingId !== null}
            selection={selectedIds ? (selectedIds.has(item.id) ? "selected" : "unselected") : undefined}
            actions={rowActions}
          />
        )}
      />
      {isSelecting && selectedEntries.length > 0 && (
        <View style={styles.historyUndo}>
          <Enter fromY={24} style={styles.historyUndoBar}>
            <SelectionBar
              isLocked={redownloadingId !== null}
              actions={[
                { icon: "refresh", label: translate("history.reDownloadButton"), onPress: () => void handleRedownload(selectedEntries) },
                {
                  icon: "star-outline",
                  label: translate(selectedEntries.every((entry) => entry.pinned) ? "history.unpin" : "history.pin"),
                  onPress: () => void handleTogglePin(selectedEntries),
                },
                { icon: "trash-outline", label: translate("history.remove"), onPress: () => void handleRemoveSelected() },
              ]}
            />
          </Enter>
        </View>
      )}
      {lastRemoved && !isSelecting && (
        <View style={styles.historyUndo}>
          <Enter fromY={24} style={styles.historyUndoBar}>
            <UndoBar count={lastRemoved.length} onUndo={handleUndo} />
          </Enter>
        </View>
      )}
      <OverlayModal visible={isMenuOpen} onClose={() => setIsMenuOpen(false)} title={translate("history.title")}>
        <View>
          <SettingsRow
            label={translate("history.selectEntries")}
            icon="checkmark-circle-outline"
            iconColor="#5459e8"
            onPress={() => {
              setIsMenuOpen(false);
              setSelectedIds(new Set());
            }}
          />
          <SettingsRow label={translate("backup.export")} icon="share-outline" iconColor="#1769d2" onPress={() => runFromMenu(exportBackup)} />
          <SettingsRow label={translate("backup.import")} icon="document-outline" iconColor="#1d7f45" onPress={() => runFromMenu(pickBackup)} />
          {/* "Clear history" empties everything, so it is not offered next to a filtered list. */}
          {query === "" && activeFilters.length === 0 && clearable.length > 0 && (
            <SettingsRow label={translate("history.clearAll")} icon="trash-outline" iconColor="#b3372f" onPress={() => runFromMenu(() => handleRemove(clearable))} />
          )}
        </View>
      </OverlayModal>
      <HistoryFilterSheet
        visible={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        filter={filter}
        onChange={setFilter}
        sites={sites}
        siteName={siteName}
      />
      <MediaActionsSheet item={actionsEntry} onClose={() => setActionsEntry(null)} onStarted={() => navigation.navigate("Home")}>
        <SettingsRow
          label={translate("history.select")}
          icon="checkmark-circle-outline"
          iconColor="#8a5a2b"
          onPress={() => {
            // Only reachable from the sheet, which is open for an entry.
            toggleSelected(actionsEntry!);
            setActionsEntry(null);
          }}
        />
      </MediaActionsSheet>
      <BackupImportSheet backup={picked} onClose={dismissPicked} onImport={importBackup} />
    </View>
  );
}
