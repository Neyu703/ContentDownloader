import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { NO_FILTER, type HistoryFilter, type HistorySort } from "../lib/historyFilter";
import { Segmented } from "../settings/Segmented";
import { SettingsRow } from "../settings/SettingsList";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";
import { OverlayModal } from "./OverlayModal";

type FormatChoice = "all" | "audio" | "video";

const FORMAT_CHOICES: FormatChoice[] = ["all", "audio", "video"];
const SORTS: HistorySort[] = ["newest", "oldest", "title"];

/** Order and filters of the history; every choice applies at once. */
export function HistoryFilterSheet({
  visible,
  onClose,
  filter,
  onChange,
  sites,
  siteName,
}: {
  visible: boolean;
  onClose: () => void;
  filter: HistoryFilter;
  onChange: (filter: HistoryFilter) => void;
  sites: string[];
  siteName: (site: string) => string;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const siteRow = (site: string | null, label: string) => (
    <SettingsRow
      key={label}
      label={label}
      isRadio
      trailing={filter.site === site ? "chosen" : undefined}
      onPress={() => onChange({ ...filter, site })}
    />
  );
  return (
    <OverlayModal visible={visible} onClose={onClose} title={translate("history.filter")}>
      <View>
        <Text style={styles.label}>{translate("history.sort")}</Text>
        <Segmented
          label={translate("history.sort")}
          options={SORTS.map((value) => ({ value, label: translate(`history.sortBy.${value}`) }))}
          value={filter.sort}
          onChange={(sort) => onChange({ ...filter, sort })}
        />
      </View>
      <View>
        <Text style={styles.label}>{translate("home.formatLabel")}</Text>
        <Segmented
          label={translate("home.formatLabel")}
          options={FORMAT_CHOICES.map((value) => ({ value, label: translate(`history.formats.${value}`) }))}
          value={filter.format ?? "all"}
          onChange={(choice) => onChange({ ...filter, format: choice === "all" ? null : choice })}
        />
      </View>
      {sites.length > 1 && (
        <View>
          <Text style={styles.label}>{translate("history.site")}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={translate("history.site")}>
            {siteRow(null, translate("history.allSites"))}
            {sites.map((site) => siteRow(site, siteName(site)))}
          </View>
        </View>
      )}
      <Button kind="tinted" label={translate("history.clearFilters")} onPress={() => onChange(NO_FILTER)} />
    </OverlayModal>
  );
}
