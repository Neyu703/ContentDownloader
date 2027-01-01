import { Platform } from "react-native";
import { useTranslation } from "react-i18next";
import { Notice, Segmented, Sheet } from "@neyu703/react-lib/native";
import { BookmarkletSheet } from "../components/BookmarkletSheet";
import { ChangelogModal } from "../components/ChangelogModal";
import { CookieImportModal } from "../components/CookieImportModal";
import { ReportSheet } from "../components/ReportSheet";
import { ServerKeyModal } from "../components/ServerKeyModal";
import { StatisticsSheet } from "../components/StatisticsSheet";
import { StorageSheet } from "../components/StorageSheet";
import { SupportedSitesSheet } from "../components/SupportedSitesSheet";
import { WifiAccessModal } from "../components/WifiAccessModal";
import { PARALLEL_CHOICES } from "../downloader/types";

export type SheetId =
  | "parallel"
  | "bookmarklet"
  | "sites"
  | "changelog"
  | "cookies"
  | "wifi"
  | "statistics"
  | "storage"
  | "report"
  | "serverKey";

/** Every sheet of the settings stays mounted, so that closing it still animates. */
export function SettingsSheets({
  openSheet,
  onClose,
  parallelCount,
  onParallelChange,
}: {
  openSheet: SheetId | null;
  onClose: () => void;
  parallelCount: number | null;
  onParallelChange: (count: number) => void;
}) {
  const { t: translate } = useTranslation();
  return (
    <>
      <Sheet open={openSheet === "parallel"} onClose={onClose} title={translate("settings.parallelDownloads")}>
        {parallelCount !== null && (
          <Segmented
            id="parallel-downloads"
            label={translate("settings.parallelDownloads")}
            options={PARALLEL_CHOICES.map((count) => [String(count), String(count)] as const)}
            value={String(parallelCount)}
            onPick={(count) => onParallelChange(Number(count))}
          />
        )}
        <Notice tone="info">{translate("settings.parallelHint")}</Notice>
      </Sheet>
      {Platform.OS === "web" && <BookmarkletSheet isOpen={openSheet === "bookmarklet"} onClose={onClose} />}
      <SupportedSitesSheet isOpen={openSheet === "sites"} onClose={onClose} />
      <ChangelogModal visible={openSheet === "changelog"} onClose={onClose} />
      <CookieImportModal visible={openSheet === "cookies"} onClose={onClose} />
      <WifiAccessModal visible={openSheet === "wifi"} onClose={onClose} />
      <StatisticsSheet isOpen={openSheet === "statistics"} onClose={onClose} />
      <StorageSheet isOpen={openSheet === "storage"} onClose={onClose} />
      <ReportSheet isOpen={openSheet === "report"} onClose={onClose} />
      <ServerKeyModal visible={openSheet === "serverKey"} onClose={onClose} />
    </>
  );
}
