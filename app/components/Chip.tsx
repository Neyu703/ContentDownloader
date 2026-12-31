import { Chip as LibraryChip } from "@neyu703/react-lib/native";

/** The library's chip under its former props, for History until it uses it directly. */
export function Chip({ label, removeLabel, onRemove }: { label: string; removeLabel: string; onRemove: () => void }) {
  return (
    <LibraryChip removeLabel={removeLabel} onRemove={onRemove}>
      {label}
    </LibraryChip>
  );
}
