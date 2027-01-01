import { Fragment, type ReactNode } from "react";
import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, EmptyState, ListGroup } from "@neyu703/react-lib/native";
import { useStyles } from "../styles/useStyles";
import type { RowId } from "./settingsLayout";
import { SettingsRow, type RowSpec } from "./SettingsRow";
import { searchSettings } from "./settingsSearch";
import { useSearchEntries, type SettingsEntry } from "./useSearchEntries";

const DATA_ROWS = ["exportBackup", "importBackup"];

/** The rows that match the query, grouped by where they belong; they work right here. */
export function SettingsResults({
  query,
  rows,
  isPairedDevice,
  notice,
  onClear,
}: {
  query: string;
  rows: Partial<Record<RowId, RowSpec>>;
  isPairedDevice: boolean;
  notice: ReactNode;
  onClear: () => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const hits = searchSettings(useSearchEntries(rows, isPairedDevice), query);

  if (hits.length === 0) {
    return (
      <>
        <EmptyState
          icon="search"
          title={translate("settingsSearch.emptyTitle", { query: query.trim() })}
          action={<Button onClick={onClear}>{translate("settingsSearch.clear")}</Button>}
        >
          {translate("settingsSearch.emptyHint")}
        </EmptyState>
        {notice}
      </>
    );
  }

  // A map keeps the groups in the order of their best hit.
  const places = new Map<string | undefined, SettingsEntry[]>();
  for (const hit of hits) places.set(hit.place, [...(places.get(hit.place) ?? []), hit]);
  const hasDataRow = hits.some((hit) => DATA_ROWS.includes(hit.id));

  return (
    <>
      <Text style={styles.settingsGroupTitle} accessibilityLiveRegion="polite">
        {translate("settingsSearch.count", { count: hits.length })}
      </Text>
      {Array.from(places, ([place, entries]) => (
        <Fragment key={place ?? ""}>
          <ListGroup title={place} footer={entries.flatMap((entry) => entry.footer ?? []).join("\n\n") || undefined}>
            {entries.map((entry) => (
              <SettingsRow key={entry.id} row={entry.row} />
            ))}
          </ListGroup>
          {entries.some((entry) => DATA_ROWS.includes(entry.id)) && notice}
        </Fragment>
      ))}
      {!hasDataRow && notice}
    </>
  );
}
