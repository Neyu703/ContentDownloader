import { useCallback, useMemo, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { ActionBar, Button, Chip, EmptyState, Fold, IconButton, ListRow, Notice, SearchField, Sheet, UndoBar } from "@neyu703/react-lib/native";
import { BackupImportSheet } from "../components/BackupImportSheet";
import { HistoryFilterSheet } from "../components/HistoryFilterSheet";
import { HistoryRow, type HistoryRowActions } from "../components/HistoryRow";
import { MediaActionsSheet } from "../components/MediaActionsSheet";
import { useAndroidBack } from "../hooks/useAndroidBack";
import { useBackup } from "../hooks/useBackup";
import { countColumns, useDesktop } from "../hooks/useDesktop";
import { useStableActions } from "../hooks/useStableActions";
import { downloader } from "../downloader";
import { appendHistoryEntries, loadHistory, removeHistoryEntries, setHistoryEntriesPinned, type HistoryEntry } from "../lib/downloadHistory";
import { errorText } from "../lib/errorText";
import { filterHistory, NO_FILTER, sitesOf, siteName } from "../lib/historyFilter";
import { searchHistory } from "../lib/historySearch";
import { reusableUploader } from "../lib/redownload";
import { Enter } from "../motion/Enter";
import type { RootTabParamList } from "../navigation/types";
import { MAX_TITLE_SCALE } from "../styles/settings";
import { useStyles } from "../styles/useStyles";
import { useTopInset } from "../styles/useInsets";
import { useTheme } from "../theme/ThemeContext";

const DESKTOP_TILE_WIDTH = 380;
const DESKTOP_MAX_COLUMNS = 5;

export function HistoryScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const navigation = useNavigation<NavigationProp<RootTabParamList>>();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  // The last removal (single entry or "clear all"), offered for undo instead of a confirm dialog.
  const [lastRemoved, setLastRemoved] = useState<HistoryEntry[] | null>(null);
  const [redownloadingId, setRedownloadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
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
  // A desktop window shows the entries as tiles side by side.
  const { isDesktop, contentWidth, fontScale } = useDesktop();
  const columns = isDesktop ? countColumns(contentWidth, DESKTOP_TILE_WIDTH, fontScale, DESKTOP_MAX_COLUMNS) : 1;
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
  const activeFilters = [
    filter.format !== null && { label: translate(`history.formats.${filter.format}`), cleared: { ...filter, format: null } },
    filter.site !== null && { label: siteName(filter.site, translate), cleared: { ...filter, site: null } },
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
      setActionError(null);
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
    setActionError(null);
    try {
      for (const entry of wanted) {
        setRedownloadingId(entry.id);
        await downloader.enqueue({
          url: entry.url,
          format: entry.format,
          quality: entry.quality,
          title: entry.title,
          uploader: reusableUploader(entry),
          thumbnail: entry.thumbnail,
          clip: entry.clip,
          asGif: entry.asGif,
          splitChapters: entry.splitChapters,
          audioLanguage: entry.audioLanguage,
          subtitleLanguage: entry.subtitleLanguage,
        });
        setSelectedIds((ids) => ids && new Set([...ids].filter((id) => id !== entry.id)));
      }
      navigation.navigate("Home");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : translate("home.downloadFailed"));
    } finally {
      setRedownloadingId(null);
    }
  }

  async function openSavedFile({ savedUri, ext }: HistoryEntry) {
    setActionError(null);
    try {
      // Only offered where there is both.
      await downloader.openSavedFile!(savedUri!, ext);
    } catch (err) {
      setActionError(errorText(err));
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
    <View style={[styles.historyHeader, isDesktop && styles.historyHeaderDesktop]}>
      <View style={styles.historyTitleRow}>
        <Text style={styles.settingsTitle} maxFontSizeMultiplier={MAX_TITLE_SCALE} accessibilityRole="header">
          {isSelecting ? translate("history.selected", { count: selectedEntries.length }) : translate("history.title")}
        </Text>
        {isSelecting ? (
          <View style={styles.historyTitleActions}>
            <Button variant="plain" onClick={() => setSelectedIds(new Set(isAllSelected ? [] : matches.map((entry) => entry.id)))}>
              {translate(isAllSelected ? "history.selectNone" : "history.selectAll")}
            </Button>
            <IconButton icon="close" label={translate("history.endSelection")} onClick={() => setSelectedIds(null)} />
          </View>
        ) : (
          entries.length > 0 && (
            <View style={styles.historyTitleActions}>
              <IconButton
                icon="options-outline"
                label={translate("history.filter")}
                onClick={() => setIsFilterOpen(true)}
                color={colors.accentText}
              />
              <IconButton
                icon="ellipsis-horizontal"
                label={translate("history.moreActions")}
                onClick={() => setIsMenuOpen(true)}
                color={colors.accentText}
              />
            </View>
          )
        )}
      </View>
      {entries.length > 0 && (
        <SearchField
          id="history-search"
          value={query}
          onChange={setQuery}
          label={translate("history.searchPlaceholder")}
          clearLabel={translate("history.clearSearch")}
        />
      )}
      {activeFilters.length > 0 && (
        <View style={styles.chipRow}>
          {activeFilters.map(({ label, cleared }) => (
            <Chip key={label} removeLabel={translate("history.removeFilter", { filter: label })} onRemove={() => setFilter(cleared)}>
              {label}
            </Chip>
          ))}
        </View>
      )}
      <Fold isOpen={actionError !== null}>{actionError && <Notice tone="error">{actionError}</Notice>}</Fold>
      <Fold isOpen={message !== null}>{message && <Notice tone={message.isError ? "error" : "info"}>{message.text}</Notice>}</Fold>
    </View>
  );

  const importButton = (
    <Button variant="plain" onClick={() => void pickBackup()}>
      {translate("backup.import")}
    </Button>
  );

  return (
    <View style={styles.settingsPage}>
      <FlatList
        testID="history-list"
        // A list cannot change its number of columns once it is there.
        key={columns}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.historyTiles : undefined}
        style={[styles.settingsColumn, isDesktop && styles.historyColumnDesktop]}
        contentContainerStyle={[styles.settingsColumnContent, styles.settingsColumnFill, styles.historyList, { paddingTop: 24 + topInset }, isSelecting && styles.historyListAboveBar]}
        keyboardShouldPersistTaps="handled"
        data={matches}
        keyExtractor={(entry) => entry.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          !isLoaded ? null : entries.length > 0 ? (
            <EmptyState
              icon="search"
              title={translate("history.noMatches")}
              action={activeFilters.length > 0 && <Button onClick={() => setFilter(NO_FILTER)}>{translate("history.clearFilters")}</Button>}
            />
          ) : (
            <View style={[styles.panel, isDesktop && styles.historyEmptyDesktop]}>
              <EmptyState
                icon="time-outline"
                title={translate("history.empty")}
                action={
                  <>
                    <Button variant="primary" onClick={() => navigation.navigate("Home")}>
                      {translate("history.emptyAction")}
                    </Button>
                    {importButton}
                  </>
                }
              >
                {translate("history.emptyHint")}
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
            isSelected={selectedIds?.has(item.id)}
            tileColumns={isDesktop ? columns : undefined}
            actions={rowActions}
          />
        )}
      />
      {isSelecting && selectedEntries.length > 0 && (
        <View style={styles.historyUndo}>
          <Enter fromY={24} style={styles.historyUndoBar}>
            <ActionBar
              label={translate("history.title")}
              disabled={redownloadingId !== null}
              actions={[
                {
                  id: "refresh",
                  icon: "refresh",
                  label: translate("history.reDownloadButton"),
                  onClick: () => void handleRedownload(selectedEntries),
                },
                {
                  id: "star-outline",
                  icon: "star-outline",
                  label: translate(selectedEntries.every((entry) => entry.pinned) ? "history.unpin" : "history.pin"),
                  onClick: () => void handleTogglePin(selectedEntries),
                },
                { id: "trash-outline", icon: "trash-outline", label: translate("history.remove"), onClick: () => void handleRemoveSelected() },
              ]}
            />
          </Enter>
        </View>
      )}
      {lastRemoved && !isSelecting && (
        <View style={styles.historyUndo}>
          <Enter fromY={24} style={styles.historyUndoBar}>
            <UndoBar onUndo={handleUndo}>{translate("history.removed", { count: lastRemoved.length })}</UndoBar>
          </Enter>
        </View>
      )}
      <Sheet open={isMenuOpen} onClose={() => setIsMenuOpen(false)} title={translate("history.title")}>
        <View>
          <ListRow
            label={translate("history.selectEntries")}
            icon="checkmark-circle-outline"
            iconColor="#5459e8"
            onClick={() => {
              setIsMenuOpen(false);
              setSelectedIds(new Set());
            }}
          />
          <ListRow label={translate("backup.export")} icon="share-outline" iconColor="#1769d2" onClick={() => runFromMenu(exportBackup)} />
          <ListRow label={translate("backup.import")} icon="document-outline" iconColor="#1d7f45" onClick={() => runFromMenu(pickBackup)} />
          {/* "Clear history" empties everything, so it is not offered next to a filtered list. */}
          {query === "" && activeFilters.length === 0 && clearable.length > 0 && (
            <ListRow
              label={translate("history.clearAll")}
              icon="trash-outline"
              iconColor="#b3372f"
              onClick={() => runFromMenu(() => handleRemove(clearable))}
            />
          )}
        </View>
      </Sheet>
      <HistoryFilterSheet
        visible={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        filter={filter}
        onChange={setFilter}
        sites={sites}
      />
      <MediaActionsSheet
        item={actionsEntry}
        onClose={() => setActionsEntry(null)}
        onStarted={() => navigation.navigate("Home")}
        onOpenFile={actionsEntry?.savedUri && downloader.openSavedFile ? () => void openSavedFile(actionsEntry) : undefined}
      >
        <ListRow
          label={translate("history.select")}
          icon="checkmark-circle-outline"
          iconColor="#8a5a2b"
          onClick={() => {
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
