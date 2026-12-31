import { useTranslation } from "react-i18next";
import type { LanguageSetting } from "../i18n/languagePreference";
import { SettingsGroup, SettingsRow } from "./SettingsList";
import { useLanguageNames } from "./useLanguageNames";

export function LanguagePage({ value, onChange }: { value: LanguageSetting; onChange: (value: LanguageSetting) => void }) {
  const { t: translate } = useTranslation();
  const names = useLanguageNames();
  return (
    <SettingsGroup footer={translate("settings.languageFooter")}>
      {(Object.keys(names) as LanguageSetting[]).map((language) => (
        <SettingsRow
          key={language}
          label={names[language]}
          isRadio
          trailing={language === value ? "chosen" : undefined}
          onPress={() => onChange(language)}
        />
      ))}
    </SettingsGroup>
  );
}
