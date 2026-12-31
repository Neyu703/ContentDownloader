import { ListRow } from "@neyu703/react-lib/native";
import type { IconName } from "../components/Icon";

/** The library's list row under its former props, for History until it uses it directly. */
export function SettingsRow({ label, icon, iconColor, onPress }: { label: string; icon: IconName; iconColor: string; onPress: () => void }) {
  return <ListRow label={label} icon={icon} iconColor={iconColor} onClick={onPress} />;
}
