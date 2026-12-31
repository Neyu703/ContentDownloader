import { useCallback, useState } from "react";
import { Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { UndoBar } from "../components/UndoBar";
import { downloader } from "../downloader";
import { appendHistoryEntries, loadHistory, removeHistoryEntries, type HistoryEntry } from "../lib/downloadHistory";
import type { RootTabParamList } from "../navigation/types";
import { useStyles } from "../styles/useStyles";
import { searchHistory } from "../lib/historySearch";
import { displayTitle } from "../lib/title";
import { withFeedback } from "../styles/interactive";
import { useTheme } from "../theme/ThemeContext";

export function HistoryScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t: translate, i18n } = useTranslation();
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

  // Reloads every time this tab gains focus, so a download finished while on Home shows up
  // immediately on switching here, without duplicating historyRecorder's own capture logic. A
  // pending undo from an earlier visit is dropped — it would no longer be next to its context.
  useFocusEffect(
    useCallback(() => {
      setLastRemoved(null);
      setRedownloadError(null);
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
            <Pressable
              style={withFeedback(styles, styles.linkButton)}
              onPress={() => (query ? setQuery("") : handleRemove(entries))}
              accessibilityRole="button"
            >
              <Text style={styles.linkText}>{translate(query ? "history.clearSearch" : "history.clearAll")}</Text>
            </Pressable>
            {matches.length === 0 && (
              <Text style={styles.searchMessage} accessibilityLiveRegion="polite">
                {translate("history.noMatches")}
              </Text>
            )}
            <ScrollView style={styles.jobList} keyboardShouldPersistTaps="handled">
              {matches.map((entry) => (
                <View key={entry.id} style={styles.jobCard}>
                  <View style={styles.jobHeader}>
                    {entry.thumbnail && (
                      <Image testID="history-thumbnail" source={{ uri: entry.thumbnail }} style={styles.jobThumbnail} />
                    )}
                    <View style={styles.jobHeaderInfo}>
                      <Text style={styles.jobTitle} numberOfLines={1}>
                        {displayTitle(entry.title) ?? entry.url}
                      </Text>
                      <Text style={styles.jobDuration}>
                        {[entry.uploader, new Date(entry.completedAt).toLocaleDateString(i18n.language), (entry.ext ?? "").toUpperCase()]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.jobActions}>
                    <Pressable
                      style={withFeedback(styles, [styles.downloadButton, redownloadingId !== null && styles.buttonDisabled])}
                      onPress={() => handleRedownload(entry)}
                      disabled={redownloadingId !== null}
                      accessibilityRole="button"
                    >
                      <Text style={styles.downloadButtonText}>
                        {redownloadingId === entry.id
                          ? translate("home.downloadButtonSubmitting")
                          : translate("history.reDownloadButton")}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={withFeedback(styles, styles.jobSecondaryButton)}
                      onPress={() => handleRemove([entry])}
                      accessibilityRole="button"
                      accessibilityLabel={translate("history.removeAccessibilityLabel", { title: displayTitle(entry.title) ?? entry.url })}
                    >
                      <Text style={styles.jobSecondaryButtonText}>{translate("history.removeButton")}</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </ScrollView>
          </>
        )}
        {lastRemoved && <UndoBar count={lastRemoved.length} onUndo={handleUndo} />}
      </View>
    </View>
  );
}
