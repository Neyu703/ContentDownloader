import { useTranslation } from "react-i18next";
import { APP_ICON_MOTIFS } from "../appIcons/registry";
import { backgroundRegistry } from "../backgrounds/registry";
import { OWN_PICTURE_ID } from "../backgrounds/ownPicture/definition";
import { downloader } from "../downloader";
import { PLATFORM_HOSTS } from "../lib/platformDetection";
import { PALETTES } from "../theme/palettes";
import { ADVANCED_GROUPS, MAIN_GROUPS, PART_ROWS, type RowId } from "./settingsLayout";
import type { RowSpec } from "./SettingsRow";
import type { SearchEntry } from "./settingsSearch";
import { useLanguageNames } from "./useLanguageNames";

export interface SettingsEntry extends SearchEntry {
  /** Where the row belongs, the title of its group in the results. */
  place?: string;
  footer?: string;
  row: RowSpec;
}

/** What the search looks through: every row that applies here, and the parts of their pages, in the order of the list. */
export function useSearchEntries(rows: Partial<Record<RowId, RowSpec>>, isPairedDevice: boolean): SettingsEntry[] {
  const { t: translate } = useTranslation();
  const languageNames = useLanguageNames();
  const sites = Object.keys(PLATFORM_HOSTS).map((id) => translate(`platforms.${id}`));
  const choices: Partial<Record<RowId, string[]>> = {
    theme: PALETTES.map((palette) => palette.name),
    background: backgroundRegistry.map((entry) => translate(entry.labelKey)),
    appIcon: APP_ICON_MOTIFS.map((motif) => translate(`appIcon.motif.${motif.id}`)),
    language: Object.values(languageNames),
    supportedSites: sites,
    logins: sites,
  };

  const isPartThere: Record<string, boolean> = {
    "background.own.name": backgroundRegistry.some((entry) => entry.id === OWN_PICTURE_ID),
    "storage.cleanUp": downloader.getKeepDays !== undefined,
    "engine.update": !isPairedDevice,
  };

  return [MAIN_GROUPS, ADVANCED_GROUPS].flatMap((groups) =>
    groups.flatMap((group) => {
      const advanced = groups === ADVANCED_GROUPS ? translate("settings.advanced") : undefined;
      const title = group.titleKey && translate(group.titleKey);
      const place = [advanced, title].filter(Boolean).join(" › ") || undefined;
      return group.rows.flatMap((id): SettingsEntry[] => {
        const row = rows[id];
        if (!row) return [];
        const entry: SettingsEntry = {
          id,
          label: row.label,
          keywords: [translate(`settingsSearch.keywords.${id}`), title ?? "", ...(choices[id] ?? [])],
          place,
          // Only a switch needs its explanation at hand, the others explain themselves where they lead.
          footer: row.kind === "switch" && group.footerKey ? translate(group.footerKey) : undefined,
          row,
        };
        const parts = (PART_ROWS[id] ?? [])
          .filter((labelKey) => isPartThere[labelKey] ?? true)
          .map((labelKey): SettingsEntry => ({
            id: labelKey,
            label: translate(labelKey),
            keywords: [],
            place: `${advanced ?? title} › ${row.label}`,
            row: { ...row, kind: "action", label: translate(labelKey), value: undefined, current: false },
          }));
        return [entry, ...parts];
      });
    })
  );
}
