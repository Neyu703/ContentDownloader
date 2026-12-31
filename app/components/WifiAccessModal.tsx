import { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { IconButton, ListGroup, Notice, Sheet, SwitchRow } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { WifiStatus } from "../downloader/types";
import { useStyles } from "../styles/useStyles";

/** A paired device uses up the code, so the next one has to appear by itself. */
const REFRESH_MS = 3000;

function DeviceRow({ device, onRemove }: { device: WifiStatus["devices"][number]; onRemove: () => void }) {
  const styles = useStyles();
  const { t: translate, i18n } = useTranslation();
  const day = (date: string) => new Date(date).toLocaleDateString(i18n.language);
  return (
    <View style={styles.settingsRow}>
      <View style={styles.wifiDevice}>
        <Text style={styles.wifiDeviceName}>{device.name}</Text>
        <Text style={styles.wifiDeviceDates}>{translate("wifi.deviceDates", { paired: day(device.pairedAt), seen: day(device.lastSeenAt) })}</Text>
      </View>
      <IconButton icon="trash-outline" label={translate("wifi.removeDevice", { name: device.name })} onClick={onRemove} />
    </View>
  );
}

/** How another device gets in: by camera, or by typing address and code. */
function Invitation({ status }: { status: WifiStatus }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  if (!status.hasWebApp) return <Notice tone="error">{translate("wifi.noWebApp")}</Notice>;
  if (!status.qrCode) return <Notice tone="error">{translate("wifi.noNetwork")}</Notice>;
  return (
    <>
      <View style={styles.wifiQrCard}>
        <Image
          source={{ uri: `data:image/svg+xml,${encodeURIComponent(status.qrCode)}` }}
          style={styles.wifiQrCode}
          accessibilityLabel={translate("wifi.qrCode")}
        />
      </View>
      <Text style={[styles.cookieImportStep, styles.wifiCentred]}>{translate("wifi.scan")}</Text>
      <Text style={[styles.wifiAddress, styles.wifiCentred]} selectable>
        {status.urls[0]}
      </Text>
      <Text style={[styles.wifiCode, styles.wifiCentred]} selectable>
        {status.code.replace(/(.{4})(?=.)/, "$1-")}
      </Text>
      {status.urls.length > 1 && (
        <Text style={[styles.cookieImportStep, styles.wifiCentred]}>{translate("wifi.otherAddresses", { urls: status.urls.slice(1).join(", ") })}</Text>
      )}
      <Text style={styles.cookieImportStep}>{translate("wifi.hint")}</Text>
    </>
  );
}

/** Web only, on the computer the server runs on: opens the server for paired devices in the home network. */
export function WifiAccessModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [status, setStatus] = useState<WifiStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function apply(request: Promise<WifiStatus>) {
    try {
      setStatus(await request);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    if (!visible) return;
    const refresh = () => void apply(downloader.getWifiStatus!());
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [visible]);

  return (
    <Sheet open={visible} onClose={onClose} title={translate("wifi.title")}>
      <Text style={styles.cookieImportStep}>{translate("wifi.body")}</Text>
      {error && <Notice tone="error">{error}</Notice>}
      {status && (
        <>
          <ListGroup>
            <SwitchRow label={translate("wifi.allow")} checked={status.isOn} onChange={(isOn) => void apply(downloader.setWifiAccess!(isOn))} />
          </ListGroup>
          {status.isOn && <Invitation status={status} />}
          {status.devices.length > 0 && (
            <ListGroup title={translate("wifi.devices")}>
              {status.devices.map((device) => (
                <DeviceRow key={device.id} device={device} onRemove={() => void apply(downloader.removeWifiDevice!(device.id))} />
              ))}
            </ListGroup>
          )}
        </>
      )}
    </Sheet>
  );
}
