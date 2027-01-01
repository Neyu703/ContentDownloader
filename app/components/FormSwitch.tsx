import { View } from "react-native";
import { SwitchRow } from "@neyu703/react-lib/native";
import { useStyles } from "../styles/useStyles";

/** A switch that stands on its own in a form. */
export function FormSwitch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.formSwitch}>
      <SwitchRow label={label} checked={checked} onChange={onChange} />
    </View>
  );
}
