import { SearchField as LibrarySearchField } from "@neyu703/react-lib/native";

/** The library's search field under its former props, for History until it uses it directly. */
export function SearchField({
  value,
  onChange,
  placeholder,
  clearLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  clearLabel: string;
}) {
  return <LibrarySearchField id="history-search" label={placeholder} value={value} onChange={onChange} clearLabel={clearLabel} />;
}
