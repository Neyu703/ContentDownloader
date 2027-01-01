import { useTranslation } from "react-i18next";
import { Notice } from "@neyu703/react-lib/native";
import { describeStart, nextStartAt } from "../lib/startTime";
import { LabelledInput } from "./LabelledInput";

/** A time of day, with what it comes to underneath. */
export function StartTimeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t: translate, i18n } = useTranslation();
  const startAt = nextStartAt(value);
  return (
    <>
      <LabelledInput
        label={translate("schedule.timeLabel")}
        hint={startAt === null ? undefined : translate("schedule.starts", { when: describeStart(startAt, i18n.language, translate) })}
        value={value}
        onChangeText={onChange}
        placeholder="03:00"
        keyboardType="numbers-and-punctuation"
        inputMode="text"
        maxLength={5}
      />
      {startAt === null && value !== "" && <Notice tone="error">{translate("schedule.invalidTime")}</Notice>}
    </>
  );
}
