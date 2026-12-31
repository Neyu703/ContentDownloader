import { TextInput } from "react-native";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { IconButton } from "./Button";
import { Field } from "./Field";
import { Icon } from "./Icon";

export function SearchField({
  value,
  onChange,
  placeholder,
  clearLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Also names the field for screen readers. */
  placeholder: string;
  clearLabel: string;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Field>
      {(focusProps) => (
        <>
          <Icon name="search" size={18} color={colors.textMuted} style={styles.fieldIcon} />
          <TextInput
            {...focusProps}
            style={styles.fieldInput}
            value={value}
            onChangeText={onChange}
            placeholder={placeholder}
            placeholderTextColor={colors.textFaint}
            accessibilityLabel={placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="never"
          />
          {value !== "" && <IconButton icon="close-circle" label={clearLabel} onPress={() => onChange("")} />}
        </>
      )}
    </Field>
  );
}
