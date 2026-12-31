import { ProgressBar as LibraryProgressBar } from "@neyu703/react-lib/native";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import { SIZE_SCALE_FACTORS } from "../display/displayPreferences";

/** The library's bar under its former props, for the job cards until they use it directly. */
export function ProgressBar({ percent, label }: { percent: number | null; label: string }) {
  const { preferences } = useDisplayPreferences();
  return <LibraryProgressBar value={percent ?? undefined} label={label} scale={SIZE_SCALE_FACTORS[preferences.jobCardSize]} />;
}
