import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useStyles } from "../styles/useStyles";

export interface FieldFocusProps {
  onFocus: () => void;
  onBlur: () => void;
}

/** The frame of a text field; whatever stands in it, such as a paste button, shares its focus ring. */
export function Field({ children }: { children: (focusProps: FieldFocusProps) => ReactNode }) {
  const styles = useStyles();
  const [isFocused, setIsFocused] = useState(false);
  return (
    <View style={[styles.field, isFocused && styles.fieldFocused]}>
      {children({ onFocus: () => setIsFocused(true), onBlur: () => setIsFocused(false) })}
    </View>
  );
}
