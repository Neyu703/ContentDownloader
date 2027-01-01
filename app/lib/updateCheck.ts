import { useSyncExternalStore } from "react";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { createPersistedSetting } from "./persistedSetting";

const LATEST_RELEASE_URL = "https://api.github.com/repos/Neyu703/Reaper/releases/latest";
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface AppRelease {
  version: string;
  /** The APK or the Windows setup itself, or the release page if there is none. */
  url: string;
  /** What has changed, one entry per point. */
  notes: string[];
}

interface UpdateState {
  isOn: boolean;
  checkedAt: number;
  latest: AppRelease | null;
  skippedVersion: string | null;
}

const NEVER_CHECKED: UpdateState = { isOn: true, checkedAt: 0, latest: null, skippedVersion: null };

const updateSetting = createPersistedSetting<UpdateState>("contentdownloader.updateCheck", {
  fallback: NEVER_CHECKED,
  parse: (raw) => {
    try {
      return { ...NEVER_CHECKED, ...(JSON.parse(raw) as Partial<UpdateState>) };
    } catch {
      return null;
    }
  },
  serialize: (value) => JSON.stringify(value),
});

export const currentVersion = (): string => Constants.expoConfig?.version ?? "0.0.0";

/** Whether `first` is a later version than `second`. */
export function isNewer(first: string, second: string): boolean {
  const [a, b] = [first, second].map((version) => version.split(".").map(Number));
  const index = a.findIndex((part, position) => part !== b[position]);
  return index !== -1 && a[index] > (b[index] ?? 0);
}

let state: UpdateState | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

async function update(change: Partial<UpdateState>): Promise<void> {
  const stored = state ?? (await updateSetting.load());
  // Read again: another change may have come in meanwhile.
  state = { ...(state ?? stored), ...change };
  listeners.forEach((listener) => listener());
  await updateSetting.save(state);
}

function parseRelease(data: unknown): AppRelease {
  const { tag_name, html_url, body, assets } = data as {
    tag_name: string;
    html_url: string;
    body: string | null;
    assets: { name: string; browser_download_url: string }[];
  };
  const ending = Platform.OS === "web" ? ".exe" : ".apk";
  const file = assets.find((asset) => asset.name.endsWith(ending));
  const notes = (body ?? "").split(/\r?\n/).filter((line) => line.startsWith("- "));
  return { version: tag_name.replace(/^v/, ""), url: file?.browser_download_url ?? html_url, notes: notes.map((line) => line.slice(2)) };
}

/** Looks for a new release now; rejects without a connection. */
export async function checkNow(): Promise<void> {
  const response = await fetch(LATEST_RELEASE_URL, { headers: { Accept: "application/vnd.github+json" } });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  await update({ latest: parseRelease(await response.json()), checkedAt: Date.now() });
}

/** At the start of the app: at most one quiet look a day, unless it is switched off. */
export async function checkOncePerDay(): Promise<void> {
  // Brings up what is stored.
  await update({});
  const { isOn, checkedAt } = state!;
  if (isOn && Date.now() - checkedAt >= CHECK_INTERVAL_MS) await checkNow().catch(() => {});
}

export const setUpdateCheckOn = (isOn: boolean): Promise<void> => update({ isOn });
export const skipVersion = (version: string): Promise<void> => update({ skippedVersion: version });

/** The newer release, if there is one, and what the user decided about it. */
export function useUpdateCheck(): { isOn: boolean; hasChecked: boolean; release: AppRelease | null; isSkipped: boolean } {
  const { isOn, checkedAt, latest, skippedVersion } = useSyncExternalStore(
    subscribe,
    () => state ?? NEVER_CHECKED
  );
  const release = latest && isNewer(latest.version, currentVersion()) ? latest : null;
  return { isOn, hasChecked: checkedAt > 0, release, isSkipped: release !== null && release.version === skippedVersion };
}
