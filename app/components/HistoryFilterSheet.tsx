import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, ListRow, Segmented, Sheet } from "@neyu703/react-lib/native";
import { NO_FILTER, type HistoryFilter, type HistorySort } from "../lib/historyFilter";
import { useStyles } from "../styles/useStyles";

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
    <ListRow
      key={label}
      label={label}
      trailing={filter.site === site ? "chosen" : "unchosen"}
      onClick={() => onChange({ ...filter, site })}
    />
  );
  return (
    <Sheet open={visible} onClose={onClose} title={translate("history.filter")}>
      <View>
        <Text style={styles.label}>{translate("history.sort")}</Text>
        <Segmented
          id="history-sort"
          label={translate("history.sort")}
          options={SORTS.map((value) => [value, translate(`history.sortBy.${value}`)] as const)}
          value={filter.sort}
          onPick={(sort) => onChange({ ...filter, sort })}
        />
      </View>
      <View>
        <Text style={styles.label}>{translate("home.formatLabel")}</Text>
        <Segmented
          id="history-format"
          label={translate("home.formatLabel")}
          options={FORMAT_CHOICES.map((value) => [value, translate(`history.formats.${value}`)] as const)}
          value={filter.format ?? "all"}
          onPick={(choice) => onChange({ ...filter, format: choice === "all" ? null : choice })}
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
      <Button onClick={() => onChange(NO_FILTER)}>{translate("history.clearFilters")}</Button>
    </Sheet>
  );
}
