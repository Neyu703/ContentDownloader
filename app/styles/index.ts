import { StyleSheet } from "react-native";
import type { ThemeColors } from "../theme/colors";
import { makeLayoutStyles } from "./layout";
import { makeControlStyles } from "./controls";
import { makeFormStyles } from "./form";
import { makeJobCardStyles } from "./jobCard";
import { makePlaylistStyles } from "./playlist";
import { makeChangelogStyles } from "./changelog";
import { makeCookieImportStyles } from "./cookieImport";
import { makeBackgroundStyles } from "./background";
import { makeSettingsStyles } from "./settings";
import { makeHistoryStyles } from "./history";
import { makeFirstStepsStyles } from "./firstSteps";
import { makeBookmarkletStyles } from "./bookmarklet";
import { makeWifiStyles } from "./wifi";
import { makeAppIconStyles } from "./appIcon";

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
    ...makeJobCardStyles(colors, jobCardScale),
    ...makePlaylistStyles(colors),
    ...makeChangelogStyles(colors),
    ...makeCookieImportStyles(colors),
    ...makeBackgroundStyles(colors),
    ...makeSettingsStyles(colors, isBackgroundActive),
    ...makeHistoryStyles(colors),
    ...makeFirstStepsStyles(colors),
    ...makeBookmarkletStyles(colors),
    ...makeWifiStyles(colors),
    ...makeAppIconStyles(colors),
  });
}
