import i18n from "../i18n";

/** What went wrong, for the user. A rejected native call only carries a message, which may end in a translation key. */
export function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // String.split() always yields at least one part.
  const cause = message.split("Caused by: ").pop()!;
  const key = /errors\.\w+/.exec(cause)?.[0];
  return key && i18n.exists(key) ? i18n.t(key) : cause;
}
