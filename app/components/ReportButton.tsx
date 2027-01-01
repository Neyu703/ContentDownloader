import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Notice } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import { errorText } from "../lib/errorText";
import { REPORT_FILENAME } from "../lib/report";
import { saveTextFile } from "../lib/saveTextFile";
import { ReportSheet } from "./ReportSheet";

/** Passes on what was logged: in the browser the log of one download as a file, on Android the app's log. */
export function ReportButton({ jobId }: { jobId?: string }) {
  const { t: translate } = useTranslation();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function report() {
    if (!downloader.getReport) {
      setIsSheetOpen(true);
      return;
    }
    setError(null);
    try {
      // In the browser the button only comes with a download.
      await saveTextFile(REPORT_FILENAME, await downloader.getReport(jobId!), "text/plain");
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <>
      <Button variant="plain" icon="bug-outline" onClick={() => void report()}>
        {translate("report.title")}
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
      <ReportSheet isOpen={isSheetOpen} onClose={() => setIsSheetOpen(false)} />
    </>
  );
}
