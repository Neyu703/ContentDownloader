import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { HistoryEntryCard } from "../components/HistoryEntryCard";
import { UndoBar } from "../components/UndoBar";
import { useHistoryTransfer } from "../hooks/useHistoryTransfer";
import { downloader } from "../downloader";
import { appendHistoryEntries, loadHistory, removeHistoryEntries, setHistoryEntryPinned, type HistoryEntry } from "../lib/downloadHistory";
import type { RootTabParamList } from "../navigation/types";
import { useStyles } from "../styles/useStyles";
import { searchHistory } from "../lib/historySearch";
import { withFeedback } from "../styles/interactive";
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
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const matches = searchHistory(entries, query);

  // Reversed once here (newest first) rather than on every render below.
  const reloadEntries = useCallback(async () => {
    const history = await loadHistory();
    setEntries([...history].reverse());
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

  async function handleUndo() {
    // Only reachable while the undo bar (rendered for a non-null lastRemoved) is showing.
    const restoredEntries = lastRemoved!;
    setLastRemoved(null);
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

  return (
    <View style={styles.page}>
      <View style={styles.card}>
        <Text style={styles.title}>{translate("history.title")}</Text>
        {redownloadError && (
          <Text style={styles.errorText} accessibilityRole="alert">
            {redownloadError}
          </Text>
        )}
        {entries.length === 0 ? (
          <>
            <Text style={styles.searchMessage}>{translate("history.empty")}</Text>
            <Pressable
              style={withFeedback(styles, [styles.button, styles.emptyStateAction])}
              onPress={() => navigation.navigate("Home")}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>{translate("history.emptyAction")}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <TextInput
              style={[styles.historySearch, isSearchFocused && styles.urlInputFocused]}
              value={query}
              onChangeText={setQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              placeholder={translate("history.searchPlaceholder")}
              placeholderTextColor={colors.textFaint}
              accessibilityLabel={translate("history.searchPlaceholder")}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="never"
            />
            {/* "Clear history" empties everything, so it is not offered next to a filtered list. */}
            {(query !== "" || clearable.length > 0) && (
              <Pressable
                style={withFeedback(styles, styles.linkButton)}
                onPress={() => (query ? setQuery("") : handleRemove(clearable))}
                accessibilityRole="button"
              >
                <Text style={styles.linkText}>{translate(query ? "history.clearSearch" : "history.clearAll")}</Text>
              </Pressable>
            )}
            {matches.length === 0 && (
              <Text style={styles.searchMessage} accessibilityLiveRegion="polite">
                {translate("history.noMatches")}
              </Text>
            )}
            <ScrollView style={styles.jobList} keyboardShouldPersistTaps="handled">
              {pinnedFirst(matches).map((entry) => (
                <HistoryEntryCard
                  key={entry.id}
                  entry={entry}
                  isSubmitting={redownloadingId === entry.id}
                  isLocked={redownloadingId !== null}
                  onRedownload={() => handleRedownload(entry)}
                  onTogglePin={() => handleTogglePin(entry)}
                  onRemove={() => handleRemove([entry])}
                />
              ))}
            </ScrollView>
          </>
        )}
        {message && (
          <Text
            style={message.isError ? styles.errorText : styles.searchMessage}
            accessibilityRole={message.isError ? "alert" : undefined}
            accessibilityLiveRegion="polite"
          >
            {message.text}
          </Text>
        )}
        <View style={styles.historyTransferRow}>
          {entries.length > 0 && (
            <Pressable style={withFeedback(styles, styles.linkButton)} onPress={exportHistory} accessibilityRole="button">
              <Text style={styles.linkText}>{translate("history.export")}</Text>
            </Pressable>
          )}
          <Pressable style={withFeedback(styles, styles.linkButton)} onPress={importHistory} accessibilityRole="button">
            <Text style={styles.linkText}>{translate("history.import")}</Text>
          </Pressable>
        </View>
        {lastRemoved && <UndoBar count={lastRemoved.length} onUndo={handleUndo} />}
      </View>
    </View>
  );
}
