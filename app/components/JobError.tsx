import { useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { JobState } from "../downloader/types";
import { Reveal } from "../motion/Reveal";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";
import { CookieImportModal } from "./CookieImportModal";
import { Notice } from "./Notice";

/** Failures that go away with the cookies of an account. */
const LOGIN_ERRORS = new Set(
  ["signInRequired", "ageRestricted", "membersOnly", "privateVideo", "loginRequired", "cookiesRefused"].map((name) => `errors.${name}`)
);

/** Why a download failed, what helps, and on request what yt-dlp said. */
export function JobError({ job }: { job: JobState }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isImportingCookies, setIsImportingCookies] = useState(false);
  const errorKey = job.errorKey ?? "errors.unknown";
  const raw = errorKey === "errors.raw" ? undefined : job.errorParams?.raw;
  const needsLogin = LOGIN_ERRORS.has(errorKey);
  return (
    <View style={styles.jobError}>
      <Notice kind="error" text={translate(errorKey, job.errorParams)} />
      <Reveal isOpen={isExpanded}>
        <Text style={styles.jobErrorDetails} selectable>
          {raw}
        </Text>
      </Reveal>
      {(needsLogin || raw !== undefined) && (
        <View style={styles.jobErrorActions}>
          {needsLogin && <Button kind="plain" icon="key-outline" label={translate("jobCard.importCookies")} onPress={() => setIsImportingCookies(true)} />}
          {raw !== undefined && (
            <Button
              kind="plain"
              label={translate(isExpanded ? "jobCard.hideErrorDetails" : "jobCard.errorDetails")}
              onPress={() => setIsExpanded((expanded) => !expanded)}
            />
          )}
        </View>
      )}
      <CookieImportModal visible={isImportingCookies} onClose={() => setIsImportingCookies(false)} />
    </View>
  );
}
