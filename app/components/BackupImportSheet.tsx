import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import type { BackupPart } from "../hooks/useBackup";
import type { Backup } from "../lib/backup";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";
import { OverlayModal } from "./OverlayModal";

const CHOICES: { labelKey: string; parts: BackupPart[] }[] = [
  { labelKey: "backup.both", parts: ["history", "settings"] },
  { labelKey: "backup.historyOnly", parts: ["history"] },
  { labelKey: "backup.settingsOnly", parts: ["settings"] },
];

/** Asks what to take from a backup that holds history and settings. */
export function BackupImportSheet({
  backup,
  onClose,
  onImport,
}: {
  /** null closes the sheet. */
  backup: Backup | null;
  onClose: () => void;
  onImport: (backup: Backup, parts: BackupPart[]) => Promise<void>;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  return (
    <OverlayModal visible={backup !== null} onClose={onClose} title={translate("backup.importTitle")}>
      {backup && (
        <>
          <Text style={styles.shareSheetLink}>{translate("backup.importHint", { count: backup.entries.length })}</Text>
          {CHOICES.map(({ labelKey, parts }, index) => (
            <Button
              key={labelKey}
              kind={index === 0 ? "primary" : "tinted"}
              label={translate(labelKey)}
              onPress={() => void onImport(backup, parts)}
              style={styles.shareSheetChoice}
            />
          ))}
        </>
      )}
    </OverlayModal>
  );
}
