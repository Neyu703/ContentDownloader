import { useEffect, useId, useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, EmptyState, Loading, Notice, Segmented, Select, Sheet, SkeletonGrid, StatusPill, useNow } from "@neyu703/react-lib/native";
import { LabelledInput } from "../components/LabelledInput";
import { downloader } from "../downloader";
import { loadFormatPreference, DEFAULT_FORMAT_PREFERENCE } from "../downloader/formatPreference";
import { FORMAT_OPTIONS, QUALITY_OPTIONS } from "../downloader/mediaOptions";
import type { MediaFormat, Subscription } from "../downloader/types";
import { useSubscriptions } from "../hooks/useSubscriptions";
import { timeAgo } from "../lib/timeAgo";
import { useStoredSetting } from "../lib/restoredSettings";
import { useStyles } from "../styles/useStyles";

const FIRST_QUALITIES: Record<MediaFormat, string> = { audio: "320", video: "best" };

/** Follows channels and playlists, and says how each of them is doing. */
export function SubscriptionsPage() {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const { list, loadError, busy, actionError, reload, run } = useSubscriptions();
  const [url, setUrl] = useState("");
  const [preference, setPreference] = useState(DEFAULT_FORMAT_PREFERENCE);
  const [editedId, setEditedId] = useState<string | null>(null);
  useStoredSetting(loadFormatPreference, setPreference);
  const now = useNow(60_000);
  const { format } = preference;
  const quality = preference.qualities[format];
  const edited = list?.subscriptions.find(({ id }) => id === editedId);

  async function follow() {
    if (await run("follow", () => downloader.follow(url.trim(), format, quality))) setUrl("");
  }

  const qualityLabel = (subscription: Pick<Subscription, "format" | "quality">) =>
    translate(QUALITY_OPTIONS[subscription.format].find(({ value }) => value === subscription.quality)!.labelKey);

  return (
    <View style={styles.subscriptions}>
      <Text style={styles.subscriptionHint}>
        {translate(list?.folder ? "subscriptions.hintServer" : "subscriptions.hint", { folder: list?.folder })}
      </Text>
      <View style={styles.subscriptionAdd}>
        <LabelledInput
          label={translate("subscriptions.link")}
          hint={translate("subscriptions.linkHint", { quality: qualityLabel({ format, quality }) })}
          value={url}
          style={styles.fieldInput}
          onChangeText={setUrl}
          onSubmitEditing={() => void follow()}
          autoCapitalize="none"
          inputMode="url"
        />
        <Button variant="primary" icon="add" disabled={url.trim() === "" || busy !== null} loading={busy === "follow"} onClick={() => void follow()}>
          {translate("subscriptions.follow")}
        </Button>
      </View>
      {actionError && <Notice tone="error">{actionError}</Notice>}
      {loadError ? (
        <View style={styles.subscriptionAdd}>
          <Notice tone="error">{loadError}</Notice>
          <Button icon="refresh" onClick={reload}>
            {translate("subscriptions.retry")}
          </Button>
        </View>
      ) : (
        <Loading loading={list === null} label={translate("subscriptions.loading")} fallback={<SkeletonGrid rows={3} columns={1} cellHeight={96} />}>
          {list?.subscriptions.length === 0 && <EmptyState title={translate("subscriptions.emptyTitle")}>{translate("subscriptions.empty")}</EmptyState>}
          {list?.subscriptions.map((subscription) => (
            <View key={subscription.id} style={styles.subscriptionCard}>
              <View style={styles.subscriptionHead}>
                <Text style={styles.subscriptionTitle} numberOfLines={2} accessibilityRole="header">
                  {subscription.title}
                </Text>
                {subscription.isPaused && <StatusPill tone="neutral">{translate("subscriptions.paused")}</StatusPill>}
              </View>
              <Text style={styles.subscriptionMeta}>
                {[
                  qualityLabel(subscription),
                  subscription.checkedAt !== null && translate("subscriptions.checked", { time: timeAgo(translate, subscription.checkedAt, now) }),
                  subscription.foundCount > 0 && translate("subscriptions.found", { count: subscription.foundCount }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              {subscription.errorKey && <Notice tone="error">{translate(subscription.errorKey, subscription.errorParams)}</Notice>}
              <View style={styles.jobActions}>
                <Button
                  variant="plain"
                  icon="refresh"
                  disabled={busy !== null}
                  loading={busy === `check ${subscription.id}`}
                  onClick={() => void run(`check ${subscription.id}`, () => downloader.checkSubscription(subscription.id))}
                >
                  {translate("subscriptions.checkNow")}
                </Button>
                <Button
                  variant="plain"
                  icon={subscription.isPaused ? "play" : "pause"}
                  disabled={busy !== null}
                  onClick={() => void run(`pause ${subscription.id}`, () => downloader.changeSubscription(subscription.id, { isPaused: !subscription.isPaused }))}
                >
                  {translate(subscription.isPaused ? "subscriptions.resume" : "subscriptions.pause")}
                </Button>
                <Button variant="plain" icon="options" disabled={busy !== null} onClick={() => setEditedId(subscription.id)}>
                  {translate("subscriptions.edit")}
                </Button>
              </View>
            </View>
          ))}
        </Loading>
      )}
      <EditSheet
        subscription={edited}
        onClose={() => setEditedId(null)}
        onChange={(change) => void run(`edit ${editedId}`, () => downloader.changeSubscription(editedId!, change))}
        onUnfollow={() => {
          setEditedId(null);
          void run(`unfollow ${editedId}`, () => downloader.unfollow(editedId!));
        }}
      />
    </View>
  );
}

/** Format and quality of one subscription, and the way out of it. */
function EditSheet({
  subscription,
  onClose,
  onChange,
  onUnfollow,
}: {
  subscription: Subscription | undefined;
  onClose: () => void;
  onChange: (change: { format: MediaFormat; quality: string }) => void;
  onUnfollow: () => void;
}) {
  const { t: translate } = useTranslation();
  const formatId = useId();
  const qualityId = useId();
  return (
    <Sheet open={subscription !== undefined} onClose={onClose} title={subscription?.title ?? ""}>
      {subscription && (
        <>
          <Segmented
            id={formatId}
            label={translate("home.formatLabel")}
            options={FORMAT_OPTIONS.map(({ value, labelKey }) => [value, translate(labelKey)] as const)}
            value={subscription.format}
            onPick={(format) => onChange({ format, quality: FIRST_QUALITIES[format] })}
          />
          <Select
            id={qualityId}
            label={translate("home.qualityLabel")}
            options={QUALITY_OPTIONS[subscription.format].map(({ value, labelKey }) => [value, translate(labelKey)] as const)}
            value={subscription.quality}
            onChange={(quality) => onChange({ format: subscription.format, quality })}
          />
          <Button variant="danger-outline" onClick={onUnfollow}>
            {translate("subscriptions.unfollow")}
          </Button>
        </>
      )}
    </Sheet>
  );
}
