import { useState } from "react";
import { Linking } from "react-native";
import { useTranslation } from "react-i18next";
import { checkNow, setUpdateCheckOn, useUpdateCheck } from "../lib/updateCheck";
import { SettingsRow, SettingsSwitchRow } from "./SettingsList";

/** Whether the app is current, and the switch for the daily look. */
export function useUpdateRows() {
  const { t: translate } = useTranslation();
  const { isOn, hasChecked, release } = useUpdateCheck();
  const [status, setStatus] = useState<"idle" | "checking" | "failed">("idle");

  async function check() {
    setStatus("checking");
    try {
      await checkNow();
      setStatus("idle");
    } catch {
      setStatus("failed");
    }
  }

  const statusKey = status !== "idle" ? status : hasChecked ? "current" : "unknown";
  return [
    <SettingsSwitchRow
      key="update-switch"
      label={translate("update.setting")}
      icon="notifications"
      iconColor="#0f7f8c"
      value={isOn}
      onChange={(next) => void setUpdateCheckOn(next)}
    />,
    release ? (
      <SettingsRow
        key="update-status"
        label={translate("update.downloadVersion", { version: release.version })}
        icon="arrow-down-circle"
        iconColor="#1d7f45"
        onPress={() => void Linking.openURL(release.url)}
      />
    ) : (
      <SettingsRow
        key="update-status"
        label={translate("update.check")}
        value={translate(`update.status.${statusKey}`)}
        icon="refresh"
        iconColor="#1d7f45"
        disabled={status === "checking"}
        onPress={() => void check()}
      />
    ),
  ];
}
