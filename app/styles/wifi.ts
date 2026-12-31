import type { ThemeColors } from "../theme/colors";

export function makeWifiStyles(colors: ThemeColors) {
  return {
    // Always dark on white, which is what cameras read best.
    wifiQrCard: {
      alignSelf: "center",
      backgroundColor: "#ffffff",
      borderRadius: 14,
      padding: 8,
    },
    wifiQrCode: {
      width: 200,
      height: 200,
    },
    wifiCentred: {
      textAlign: "center",
    },
    wifiAddress: {
      color: colors.textPrimary,
      fontSize: 16,
      fontWeight: "600",
    },
    wifiCode: {
      color: colors.textPrimary,
      fontSize: 28,
      fontWeight: "700",
      letterSpacing: 2,
    },
    wifiDevice: {
      flex: 1,
      paddingVertical: 8,
      gap: 2,
    },
    wifiDeviceName: {
      color: colors.textPrimary,
      fontSize: 16,
    },
    wifiDeviceDates: {
      color: colors.textMuted,
      fontSize: 13,
    },
    pairingInput: {
      fontSize: 20,
      letterSpacing: 2,
      textAlign: "center",
    },
  } as const;
}
