import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { Dropdown } from "../components/Dropdown";
import { useStyles } from "../styles/useStyles";
import { SliderControl } from "./SliderControl";

interface ChoiceField<Key> {
  key: Key;
  labelKey: string;
  options: { value: string; labelKey: string }[];
}

interface SliderField<Key> {
  key: Key;
  labelKey: string;
  testID: string;
  min: number;
  max: number;
  step: number;
}

export type ParamField<Key> = ChoiceField<Key> | SliderField<Key>;

/** Builds the settings of a background from a list of its adjustable params. */
export function createParamsPanel<TParams extends object>(
  fields: ParamField<keyof TParams & string>[]
): ComponentType<{ params: TParams; onChange: (params: TParams) => void }> {
  return function ParamsPanel({ params, onChange }) {
    const styles = useStyles();
    const { t: translate } = useTranslation();

    return (
      <View>
        {fields.map((field, index) => {
          const label = translate(field.labelKey);
          const change = (value: string | number) => onChange({ ...params, [field.key]: value });
          return (
            <View key={field.key} style={index > 0 && styles.fieldSpacing}>
              {"options" in field ? (
                <Dropdown
                  label={label}
                  options={field.options.map((option) => ({ value: option.value, label: translate(option.labelKey) }))}
                  value={String(params[field.key])}
                  onChange={change}
                />
              ) : (
                <>
                  <Text style={styles.label}>{label}</Text>
                  <SliderControl
                    testID={field.testID}
                    label={label}
                    value={Number(params[field.key])}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    onChange={change}
                  />
                </>
              )}
            </View>
          );
        })}
      </View>
    );
  };
}
