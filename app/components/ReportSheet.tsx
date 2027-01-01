import { useState } from "react";
import * as Sharing from "expo-sharing";
import { useTranslation } from "react-i18next";
import { ListGroup, ListRow, Notice, Sheet } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import { errorText } from "../lib/errorText";
import { REPORT_FILENAME } from "../lib/report";

type Outcome = { isError: boolean; text: string };

/** Android: hands the app's log to another app or saves it as a file. */
export function ReportSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t: translate } = useTranslation();
  const [isBusy, setIsBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function run(action: () => Promise<string | null>) {
    setIsBusy(true);
    setOutcome(null);
    try {
      const text = await action();
      if (text) setOutcome({ isError: false, text });
    } catch (err) {
      setOutcome({ isError: true, text: errorText(err) });
    } finally {
      setIsBusy(false);
    }
  }

  // Both are there wherever this sheet is offered.
  async function share() {
    await Sharing.shareAsync(await downloader.getDebugLogFileUri!(), { mimeType: "text/plain", dialogTitle: REPORT_FILENAME });
    return null;
  }

  async function save() {
    await downloader.saveDebugLog!();
    return translate("report.saved", { filename: REPORT_FILENAME });
  }

  function close() {
    setOutcome(null);
    onClose();
  }

  return (
    <Sheet open={isOpen} onClose={close} title={translate("report.title")}>
      <ListGroup footer={translate("report.footer")}>
        <ListRow label={translate("report.share")} icon="share-social" iconColor="#1769d2" disabled={isBusy} onClick={() => void run(share)} />
        <ListRow label={translate("report.save")} icon="download" iconColor="#1d7f45" disabled={isBusy} onClick={() => void run(save)} />
      </ListGroup>
      {outcome && <Notice tone={outcome.isError ? "error" : "ok"}>{outcome.text}</Notice>}
    </Sheet>
  );
}
