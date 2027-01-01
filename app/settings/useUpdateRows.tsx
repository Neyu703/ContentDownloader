import { useState } from "react";
import { Linking } from "react-native";
import { useTranslation } from "react-i18next";
import { checkNow, setUpdateCheckOn, useUpdateCheck } from "../lib/updateCheck";
import { TILE, type RowSpec } from "./SettingsRow";

/** Whether the app is current, and the switch for the daily look. */
export function useUpdateRows(): { updateCheck: RowSpec; updateStatus: RowSpec } {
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
  return {
    updateCheck: {
      kind: "switch",
      label: translate("update.setting"),
      icon: "notifications",
      iconColor: TILE.teal,
      checked: isOn,
      onChange: (next) => void setUpdateCheckOn(next),
    },
    updateStatus: release
      ? {
          kind: "action",
          label: translate("update.downloadVersion", { version: release.version }),
          icon: "arrow-down-circle",
          iconColor: TILE.green,
          onClick: () => void Linking.openURL(release.url),
        }
      : {
          kind: "action",
          label: translate("update.check"),
          value: translate(`update.status.${statusKey}`),
          icon: "refresh",
          iconColor: TILE.green,
          disabled: status === "checking",
          onClick: () => void check(),
        },
  };
}
