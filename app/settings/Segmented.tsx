import { Segmented as LibrarySegmented } from "@neyu703/react-lib/native";
import { useId } from "react";

/** The library's segmented control under its former props, for the download form until it uses it directly. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  scale,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  scale?: number;
}) {
  return (
    <LibrarySegmented
      id={useId()}
      label={label}
      options={options.map((option) => [option.value, option.label] as const)}
      value={value}
      onPick={onChange}
      scale={scale}
    />
  );
}
