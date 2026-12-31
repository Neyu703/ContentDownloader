import { Notice as LibraryNotice } from "@neyu703/react-lib/native";

const TONES = { error: "error", success: "ok", info: "info" } as const;

/** The library's notice under its former props, for the download form until it uses it directly. */
export function Notice({ kind, text }: { kind: keyof typeof TONES; text: string }) {
  return <LibraryNotice tone={TONES[kind]}>{text}</LibraryNotice>;
}
