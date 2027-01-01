import { useEffect } from "react";
import { AppState, Linking, Platform } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useStableActions } from "./useStableActions";

/** What the home screen widget opens the app with; mirrored by LinkWidget.kt. */
const PASTE_ADDRESS = "reaper://paste";

/** Android only: hands over what is in the clipboard when the app was opened with the widget. */
export function useWidgetLink(onPaste: (text: string) => void): void {
  const actions = useStableActions({ onPaste });

  useEffect(() => {
    if (Platform.OS === "web") return;
    let isWaiting = false;

    async function paste() {
      const text = await Clipboard.getStringAsync();
      // Android shows the clipboard only to the app that has the focus, which comes a moment after the start.
      if (text === "" && !isWaiting) {
        isWaiting = true;
        return;
      }
      isWaiting = false;
      actions.onPaste(text);
    }

    const openedWith = (address: string | null) => {
      if (address === PASTE_ADDRESS) void paste();
    };
    void Linking.getInitialURL().then(openedWith);
    const links = Linking.addEventListener("url", ({ url }) => openedWith(url));
    const focus = AppState.addEventListener("focus", () => {
      if (isWaiting) void paste();
    });
    return () => {
      links.remove();
      focus.remove();
    };
  }, [actions]);
}
