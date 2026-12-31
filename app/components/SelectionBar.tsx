import { ActionBar } from "@neyu703/react-lib/native";
import { useTranslation } from "react-i18next";
import type { IconName } from "./Icon";

export interface SelectionAction {
  icon: IconName;
  label: string;
  onPress: () => void;
}

/** The library's action bar under its former props, for History until it uses it directly. */
export function SelectionBar({ actions, isLocked }: { actions: SelectionAction[]; isLocked: boolean }) {
  const { t: translate } = useTranslation();
  return (
    <ActionBar
      label={translate("history.title")}
      disabled={isLocked}
      actions={actions.map(({ icon, label, onPress }) => ({ id: icon, icon, label, onClick: onPress }))}
    />
  );
}
