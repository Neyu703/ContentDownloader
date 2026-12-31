import { Select } from "@neyu703/react-lib/native";
import { useId } from "react";

/** The library's select under its former props, for the download form until it uses it directly. */
export function Dropdown<T extends string>({
  options,
  value,
  onChange,
  scale,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  scale?: number;
  label: string;
}) {
  return (
    <Select
      id={useId()}
      label={label}
      options={options.map((option) => [option.value, option.label] as const)}
      value={value}
      onChange={onChange}
      scale={scale}
    />
  );
}
