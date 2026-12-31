import { useTranslation } from "react-i18next";
import { ListGroup, ListRow } from "@neyu703/react-lib/native";
import type { LanguageSetting } from "../i18n/languagePreference";
import { useLanguageNames } from "./useLanguageNames";

export function LanguagePage({ value, onChange }: { value: LanguageSetting; onChange: (value: LanguageSetting) => void }) {
  const { t: translate } = useTranslation();
  const names = useLanguageNames();
  return (
    <ListGroup footer={translate("settings.languageFooter")}>
      {(Object.keys(names) as LanguageSetting[]).map((language) => (
        <ListRow
          key={language}
          label={names[language]}
          trailing={language === value ? "chosen" : "unchosen"}
          onClick={() => onChange(language)}
        />
      ))}
    </ListGroup>
  );
}
