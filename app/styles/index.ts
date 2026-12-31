import { StyleSheet } from "react-native";
import type { ThemeColors } from "../theme/colors";
import { makeLayoutStyles } from "./layout";
import { makeControlStyles } from "./controls";
import { makeFormStyles } from "./form";
import { makeDropdownStyles } from "./dropdown";
import { makeJobCardStyles } from "./jobCard";
import { makePlaylistStyles } from "./playlist";
import { makeChangelogStyles } from "./changelog";
import { makeCookieImportStyles } from "./cookieImport";
import { makeBackgroundStyles } from "./background";
import { makeSettingsStyles } from "./settings";
import { makeHistoryStyles } from "./history";
import { makeWifiStyles } from "./wifi";

export function makeStyles(
  colors: ThemeColors,
  isBackgroundActive: boolean = false,
  jobCardScale: number = 1,
  formScale: number = 1
) {
  return StyleSheet.create({
    ...makeLayoutStyles(colors, isBackgroundActive),
    ...makeControlStyles(colors),
    ...makeFormStyles(colors, formScale),
    ...makeDropdownStyles(colors),
    ...makeJobCardStyles(colors, jobCardScale),
    ...makePlaylistStyles(colors),
    ...makeChangelogStyles(colors),
    ...makeCookieImportStyles(colors),
    ...makeBackgroundStyles(colors),
    ...makeSettingsStyles(colors, isBackgroundActive),
    ...makeHistoryStyles(colors),
    ...makeWifiStyles(colors),
  });
}
