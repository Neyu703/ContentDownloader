import { FlatList, Image, Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, EmptyState, Loading, Notice, Segmented, Sheet, SkeletonGrid } from "@neyu703/react-lib/native";
import { SEARCH_SITES, type PlaylistEntry } from "../downloader/types";
import type { MediaSearch } from "../hooks/useMediaSearch";
import { formatDuration, hasPositiveDuration } from "../lib/format";
import { displayTitle } from "../lib/title";
import { withFeedback } from "../styles/interactive";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";

function ResultRow({ entry, onPick }: { entry: PlaylistEntry; onPick: () => void }) {
  const styles = useStyles();
  const lines = useLineLimit();
  const details = [entry.uploader, hasPositiveDuration(entry.duration) ? formatDuration(entry.duration) : null].filter(Boolean).join(" · ");
  return (
    <Pressable
      style={withFeedback(styles, styles.playlistEntryRow)}
      onPress={onPick}
      accessibilityRole="button"
      accessibilityLabel={[displayTitle(entry.title), details].filter(Boolean).join(", ")}
    >
      {entry.thumbnail ? (
        <Image source={{ uri: entry.thumbnail }} style={styles.playlistEntryThumbnail} />
      ) : (
        <View style={styles.playlistEntryThumbnail} />
      )}
      <View style={styles.playlistEntryInfo}>
        <Text style={styles.playlistEntryTitle} numberOfLines={lines(2)}>
          {displayTitle(entry.title)}
        </Text>
        {details !== "" && (
          <Text style={styles.previewMeta} numberOfLines={lines(1)}>
            {details}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** What a search has found; picking one goes on as if its link had been pasted. */
export function SearchSheet({ media, onPick }: { media: MediaSearch; onPick: (link: string) => void }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const { query, site, results, error } = media;

  return (
    <Sheet open={query !== null} onClose={media.close} title={query !== null ? translate("search.title", { query }) : ""} tall>
      {query !== null && (
        <>
          <Segmented
            id="search-site"
            label={translate("search.site")}
            options={SEARCH_SITES.map((id) => [id, translate(`platforms.${id}`)] as const)}
            value={site}
            onPick={(next) => void media.search(next, query)}
          />
          {error ? (
            <View style={styles.playlistLoadError}>
              <Notice tone="error">{error}</Notice>
              <Button icon="refresh" onClick={() => void media.search(site, query)}>
                {translate("search.retry")}
              </Button>
            </View>
          ) : (
            <View style={styles.playlistEntryList}>
              <Loading loading={results === null} label={translate("search.loading")} fallback={<SkeletonGrid rows={6} columns={1} cellHeight={48} />}>
                <FlatList
                  testID="search-results"
                  data={results}
                  keyboardShouldPersistTaps="handled"
                  keyExtractor={(entry) => entry.url}
                  renderItem={({ item }) => <ResultRow entry={item} onPick={() => onPick(item.url)} />}
                  ListEmptyComponent={
                    <EmptyState icon="search" title={translate("search.empty")}>
                      {translate("search.emptyHint")}
                    </EmptyState>
                  }
                />
              </Loading>
            </View>
          )}
        </>
      )}
    </Sheet>
  );
}
