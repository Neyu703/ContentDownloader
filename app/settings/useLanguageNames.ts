import { useTranslation } from "react-i18next";
import type { LanguageSetting } from "../i18n/languagePreference";

/** Each language in its own words, so it can be found by someone who cannot read the current one. */
export function useLanguageNames(): Record<LanguageSetting, string> {
  const { t: translate } = useTranslation();
  return { system: translate("settings.languageSystem"), de: "Deutsch", en: "English" };
}
