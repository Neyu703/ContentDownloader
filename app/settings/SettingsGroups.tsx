import { Fragment, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ListGroup } from "@neyu703/react-lib/native";
import type { RowId, SettingsGroup } from "./settingsLayout";
import { SettingsRow, type RowSpec } from "./SettingsRow";

/** The groups with the rows that apply here; a group left without any is not shown. */
export function SettingsGroups({
  groups,
  rows,
  isNested,
  notice,
}: {
  groups: SettingsGroup[];
  rows: Partial<Record<RowId, RowSpec>>;
  isNested?: boolean;
  /** About export and import, below their group. */
  notice?: ReactNode;
}) {
  const { t: translate } = useTranslation();
  return groups.map((group) => {
    const shown = group.rows.flatMap((id) => {
      const row = rows[id];
      return row ? [<SettingsRow key={id} row={row} isNested={isNested} />] : [];
    });
    if (shown.length === 0) return null;
    return (
      <Fragment key={group.id}>
        <ListGroup title={group.titleKey && translate(group.titleKey)} footer={group.footerKey && translate(group.footerKey)}>
          {shown}
        </ListGroup>
        {group.id === "backup" && notice}
      </Fragment>
    );
  });
}
