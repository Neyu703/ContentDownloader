import { Text, TextInput, View, type TextInputProps } from "react-native";
import { Field } from "@neyu703/react-lib/native";
import { useStyles } from "../styles/useStyles";

/** A text field under its label, with an optional explanation below. */
export function LabelledInput({ label, hint, ...props }: { label: string; hint?: string } & TextInputProps) {
  const styles = useStyles();
  return (
    <View style={styles.labelledField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Field>{(input) => <TextInput {...input} accessibilityLabel={label} accessibilityHint={hint} autoCorrect={false} {...props} />}</Field>
      {hint && <Text style={styles.fieldLabel}>{hint}</Text>}
    </View>
  );
}
