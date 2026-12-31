import { useCallback, useState } from "react";
import { FlatList, Text, TextInput, View } from "react-native";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { Field } from "../components/Field";
import { HistoryEntryCard } from "../components/HistoryEntryCard";
import { Icon } from "../components/Icon";
import { Notice } from "../components/Notice";
import { OverlayModal } from "../components/OverlayModal";
import { UndoBar } from "../components/UndoBar";
import { useHistoryTransfer } from "../hooks/useHistoryTransfer";
import { downloader } from "../downloader";
import { appendHistoryEntries, loadHistory, removeHistoryEntries, setHistoryEntryPinned, type HistoryEntry } from "../lib/downloadHistory";
import { Enter } from "../motion/Enter";
import { Reveal } from "../motion/Reveal";
import type { RootTabParamList } from "../navigation/types";
import { SettingsRow } from "../settings/SettingsList";
import { useStyles } from "../styles/useStyles";
import { searchHistory } from "../lib/historySearch";
import { useTopInset } from "../styles/useTopInset";
import { useTheme } from "../theme/ThemeContext";

/** Favourites on top, otherwise the given order. */
function pinnedFirst(entries: HistoryEntry[]): HistoryEntry[] {
  return [...entries].sort((first, second) => Number(Boolean(second.pinned)) - Number(Boolean(first.pinned)));
}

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
  // Entries that are folding up before they are really removed, and those that fold back in.
  const [leavingIds, setLeavingIds] = useState<ReadonlySet<string>>(new Set());
  const [restoredIds, setRestoredIds] = useState<ReadonlySet<string>>(new Set());
  const topInset = useTopInset();
  const matches = searchHistory(entries, query);

  // Reversed once here (newest first) rather than on every render below.
  const reloadEntries = useCallback(async () => {
    const history = await loadHistory();
    setEntries([...history].reverse());
    setIsLoaded(true);
  }, []);

  const { message, clearMessage, exportHistory, importHistory } = useHistoryTransfer(entries, reloadEntries);
  // "Clear history" keeps the favourites.
  const clearable = entries.filter((entry) => !entry.pinned);

  // Reloads every time this tab gains focus, so a download finished while on Home shows up
  // immediately on switching here, without duplicating historyRecorder's own capture logic. A
  // pending undo from an earlier visit is dropped — it would no longer be next to its context.
  useFocusEffect(
    useCallback(() => {
      setLastRemoved(null);
      setRedownloadError(null);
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

  async function handleTogglePin(entry: HistoryEntry) {
    await setHistoryEntryPinned(entry.id, !entry.pinned);
    await reloadEntries();
  }

  async function handleRedownload(entry: HistoryEntry) {
    setRedownloadError(null);
    setRedownloadingId(entry.id);
    try {
      await downloader.enqueue({
        url: entry.url,
        format: entry.format,
        quality: entry.quality,
        title: entry.title,
        uploader: entry.uploader,
        thumbnail: entry.thumbnail,
      });
      navigation.navigate("Home");
    } catch (err) {
      setRedownloadError(err instanceof Error ? err.message : translate("home.downloadFailed"));
    } finally {
      setRedownloadingId(null);
    }
  }

  const orderedMatches = pinnedFirst(matches);
  const header = (
    <View style={styles.historyHeader}>
      <View style={styles.historyTitleRow}>
        <Text style={styles.settingsTitle} accessibilityRole="header">
          {translate("history.title")}
        </Text>
        {entries.length > 0 && (
          <IconButton icon="ellipsis-horizontal" label={translate("history.moreActions")} onPress={() => setIsMenuOpen(true)} color={colors.accentText} />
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
      <Reveal isOpen={redownloadError !== null}>{redownloadError && <Notice kind="error" text={redownloadError} />}</Reveal>
      <Reveal isOpen={message !== null}>
        {message && <Notice kind={message.isError ? "error" : "info"} text={message.text} />}
      </Reveal>
    </View>
  );

  const importButton = (
    <Button kind="plain" label={translate("history.import")} onPress={importHistory} />
  );

  return (
    <View style={styles.settingsPage}>
      <FlatList
        testID="history-list"
        style={styles.settingsColumn}
        contentContainerStyle={[styles.settingsColumnContent, styles.settingsColumnFill, styles.historyList, { paddingTop: 24 + topInset }]}
        keyboardShouldPersistTaps="handled"
        data={orderedMatches}
        keyExtractor={(entry) => entry.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          !isLoaded ? null : entries.length > 0 ? (
            <EmptyState icon="search" title={translate("history.noMatches")} />
          ) : (
            <View style={styles.panel}>
              <EmptyState icon="time-outline" title={translate("history.empty")} hint={translate("history.emptyHint")}>
                <Button label={translate("history.emptyAction")} onPress={() => navigation.navigate("Home")} />
                {importButton}
              </EmptyState>
            </View>
          )
        }
        renderItem={({ item: entry, index }) => (
          <Reveal isOpen={!leavingIds.has(entry.id)} startsOpen={!restoredIds.has(entry.id)} onClosed={() => finishRemoval(entry)}>
            <View
              style={[
                styles.historyEntry,
                index === 0 && styles.historyEntryFirst,
                index === orderedMatches.length - 1 && styles.historyEntryLast,
              ]}
            >
              {index > 0 && <View style={styles.settingsSeparator} />}
              <HistoryEntryCard
                entry={entry}
                isSubmitting={redownloadingId === entry.id}
                isLocked={redownloadingId !== null}
                onRedownload={() => handleRedownload(entry)}
                onTogglePin={() => handleTogglePin(entry)}
                onRemove={() => setLeavingIds((ids) => new Set(ids).add(entry.id))}
              />
            </View>
          </Reveal>
        )}
      />
      {lastRemoved && (
        <View style={styles.historyUndo}>
          <Enter fromY={24} style={styles.historyUndoBar}>
            <UndoBar count={lastRemoved.length} onUndo={handleUndo} />
          </Enter>
        </View>
      )}
      <OverlayModal visible={isMenuOpen} onClose={() => setIsMenuOpen(false)} title={translate("history.title")}>
        <View>
          <SettingsRow label={translate("history.export")} icon="share-outline" iconColor="#1769d2" onPress={() => runFromMenu(exportHistory)} />
          <SettingsRow label={translate("history.import")} icon="document-outline" iconColor="#1d7f45" onPress={() => runFromMenu(importHistory)} />
          {/* "Clear history" empties everything, so it is not offered next to a filtered list. */}
          {query === "" && clearable.length > 0 && (
            <SettingsRow label={translate("history.clearAll")} icon="trash-outline" iconColor="#b3372f" onPress={() => runFromMenu(() => handleRemove(clearable))} />
          )}
        </View>
      </OverlayModal>
    </View>
  );
}
