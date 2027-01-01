import type { ComponentProps } from "react";
import { ListRow, SwitchRow } from "@neyu703/react-lib/native";

/** Fills of the icon tiles; each keeps the white icon on it readable, in light and dark alike. */
export const TILE = {
  indigo: "#5459e8",
  teal: "#0f7f8c",
  orange: "#b85c00",
  blue: "#1769d2",
  green: "#1d7f45",
  brown: "#8a5a2b",
  grey: "#62646c",
  violet: "#8a45c4",
  pink: "#b83268",
} as const;

export type RowIcon = NonNullable<ComponentProps<typeof ListRow>["icon"]>;

export type RowSpec =
  | { kind: "switch"; label: string; icon: RowIcon; iconColor: string; checked: boolean; onChange: (checked: boolean) => void }
  | {
      kind: "action";
      label: string;
      value?: string;
      icon?: RowIcon;
      iconColor?: string;
      /** `isNested`: pressed on the advanced page, so a page it opens leads back there. */
      onClick?: (isNested: boolean) => void;
      disabled?: boolean;
      trailing?: "page";
      current?: boolean;
    };

export function SettingsRow({ row, isNested = false }: { row: RowSpec; isNested?: boolean }) {
  if (row.kind === "switch") {
    return <SwitchRow label={row.label} icon={row.icon} iconColor={row.iconColor} checked={row.checked} onChange={row.onChange} />;
  }
  const { kind: _kind, onClick, ...props } = row;
  return <ListRow {...props} onClick={onClick && (() => onClick(isNested))} />;
}
