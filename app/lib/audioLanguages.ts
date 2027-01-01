import type { SourceFormat } from "../downloader/types";

const hasSound = ({ acodec }: SourceFormat) => acodec !== "none";

/** The languages a source has sound in, the original first; empty if it names none or there is nothing to choose. */
export function listAudioLanguages(formats: SourceFormat[] = []): string[] {
  const preferences = new Map<string, number>();
  for (const { language, language_preference } of formats.filter(hasSound)) {
    if (language) preferences.set(language, Math.max(preferences.get(language) ?? -Infinity, language_preference ?? -1));
  }
  if (preferences.size < 2) return [];
  return [...preferences].sort(([, first], [, second]) => second - first).map(([language]) => language);
}

/** What is left of the streams once the sound has to be in `language`. */
export function inAudioLanguage(formats: SourceFormat[] | undefined, language: string | null): SourceFormat[] | undefined {
  return language === null ? formats : formats?.filter((format) => !hasSound(format) || format.language === language);
}

/** The tag as it is worth naming: without the region, unless the same language comes from several. */
export function shortenLanguageTag(tag: string, allTags: string[]): string {
  const [language] = tag.split("-");
  return allTags.filter((other) => other.split("-")[0] === language).length === 1 ? language : tag;
}
