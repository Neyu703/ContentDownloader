import i18n from "../i18n";

/** What the title fallback in server/platforms and in the Android module produces; never translated there. */
export const UNKNOWN_TITLE = "Unknown title";

/** The title as shown to the user: the fallback placeholder in the app's language. */
export function displayTitle<T extends string | null | undefined>(title: T): T | string {
  return title === UNKNOWN_TITLE ? i18n.t("jobCard.unknownTitle") : title;
}
