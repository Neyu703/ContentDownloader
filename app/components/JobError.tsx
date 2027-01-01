import { useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Fold, Notice } from "@neyu703/react-lib/native";
import type { JobState } from "../downloader/types";
import { useStyles } from "../styles/useStyles";
import { CookieImportModal } from "./CookieImportModal";
import { ReportButton } from "./ReportButton";
import { StorageButton } from "./StorageButton";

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
      <Notice tone="error">{translate(errorKey, job.errorParams)}</Notice>
      <Fold isOpen={isExpanded}>
        <Text style={styles.jobErrorDetails} selectable>
          {raw}
        </Text>
      </Fold>
      <View style={styles.jobErrorActions}>
        {needsLogin && (
          <Button variant="plain" icon="key-outline" onClick={() => setIsImportingCookies(true)}>
            {translate("jobCard.importCookies")}
          </Button>
        )}
        {errorKey === "errors.storageFull" && <StorageButton />}
        {raw !== undefined && (
          <Button variant="plain" onClick={() => setIsExpanded((expanded) => !expanded)}>
            {translate(isExpanded ? "jobCard.hideErrorDetails" : "jobCard.errorDetails")}
          </Button>
        )}
        <ReportButton jobId={job.id} />
      </View>
      <CookieImportModal visible={isImportingCookies} onClose={() => setIsImportingCookies(false)} />
    </View>
  );
}
