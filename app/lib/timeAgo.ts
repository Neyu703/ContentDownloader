import type { TFunction } from "i18next";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** "just now", "5 minutes ago", and so on. Hermes has no Intl.RelativeTimeFormat. */
export function timeAgo(translate: TFunction, then: number, now: number): string {
  const passed = now - then;
  if (passed < MINUTE_MS) return translate("timeAgo.now");
  if (passed < HOUR_MS) return translate("timeAgo.minutes", { count: Math.floor(passed / MINUTE_MS) });
  if (passed < DAY_MS) return translate("timeAgo.hours", { count: Math.floor(passed / HOUR_MS) });
  return translate("timeAgo.days", { count: Math.floor(passed / DAY_MS) });
}
