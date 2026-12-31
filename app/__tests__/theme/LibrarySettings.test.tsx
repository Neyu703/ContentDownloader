import { act, render, screen } from "@testing-library/react-native";
import { Button, Sheet } from "@neyu703/react-lib/native";
import { Dimensions, StyleSheet } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import i18n, { initI18n } from "../../i18n";
import { darkColors } from "../../theme/colors";
import { LibrarySettings } from "../../theme/LibrarySettings";
import "../../theme/ThemeContext";

initI18n("en");
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

afterEach(() => jest.restoreAllMocks());

const page = (
  <SafeAreaInsetsContext.Provider value={{ top: 30, bottom: 24, left: 0, right: 0 }}>
    <LibrarySettings />
    <Sheet open onClose={jest.fn()} title="Title" />
  </SafeAreaInsetsContext.Provider>
);

/** Bottom padding of the dialog itself: the first ancestor of the title that has a maximum height. */
function dialogPadding() {
  for (let node = screen.getByText("Title").parent; node; node = node.parent) {
    const style = StyleSheet.flatten(node.props.style) ?? {};
    if (style.maxHeight) return style.paddingBottom;
  }
  return undefined;
}

it.each([
  [390, 40],
  [1200, 16],
])("keeps a sheet clear of the system bar, a centred dialog needs no room for it (%i wide)", async (width, padding) => {
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
  await render(page);
  expect(dialogPadding()).toBe(padding);
});

it("names the library's own buttons in the app's language", async () => {
  await render(page);
  expect(screen.getByLabelText("Close")).toBeTruthy();
  await act(async () => void (await i18n.changeLanguage("de")));
  expect(screen.getByLabelText("Schließen")).toBeTruthy();
});

it("hands the theme to the library's controls", async () => {
  await render(
    <Button variant="primary" onClick={jest.fn()} disabled>
      Main
    </Button>
  );
  expect(StyleSheet.flatten(screen.getByLabelText("Main").props.style).backgroundColor).toBe(darkColors.buttonDisabled);
});
