import { Sheet } from "@neyu703/react-lib/native";
import type { ReactNode } from "react";

/** The library's sheet under its former props, for History until it uses it directly. */
export function OverlayModal({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Sheet open={visible} onClose={onClose} title={title}>
      {children}
    </Sheet>
  );
}
