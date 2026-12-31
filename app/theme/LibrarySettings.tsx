import { configureNativeUi } from "@neyu703/react-lib/native";
import { useLayoutEffect } from "react";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Tells the controls from the library the app's language and how much room the system bar takes at the lower edge. */
export function LibrarySettings() {
  const { t: translate } = useTranslation();
  const { bottom: bottomInset } = useSafeAreaInsets();
  useLayoutEffect(() => {
    configureNativeUi({
      bottomInset,
      texts: { close: translate("common.close"), clearSearch: translate("history.clearSearch"), undo: translate("history.undo") },
    });
  }, [bottomInset, translate]);
  return null;
}
