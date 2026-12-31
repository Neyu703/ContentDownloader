import { EmptyState as LibraryEmptyState } from "@neyu703/react-lib/native";
import type { ReactNode } from "react";
import type { IconName } from "./Icon";

/** The library's empty state under its former props, for Home and History until they use it directly. */
export function EmptyState({ icon, title, hint, children }: { icon: IconName; title: string; hint?: string; children?: ReactNode }) {
  return (
    <LibraryEmptyState icon={icon} title={title} action={children}>
      {hint}
    </LibraryEmptyState>
  );
}
