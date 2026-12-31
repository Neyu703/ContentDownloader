import { AccessibilityInfo, Dimensions, StyleSheet, Text } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { Button } from "../../components/Button";
import { OverlayModal } from "../../components/OverlayModal";
import { initI18n } from "../../i18n";
import { darkColors } from "../../theme/colors";

initI18n("en");
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

afterEach(() => jest.restoreAllMocks());

function dialog(visible = true) {
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 30, bottom: 24, left: 0, right: 0 }}>
      <OverlayModal visible={visible} onClose={jest.fn()} title="Title">
        {visible ? <Text>Body</Text> : null}
      </OverlayModal>
    </SafeAreaInsetsContext.Provider>
  );
}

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
  await render(dialog());
  expect(dialogPadding()).toBe(padding);
});

it("keeps its last content while it closes, then unmounts", async () => {
  await render(dialog());
  await screen.rerender(dialog(false));
  expect(screen.getByText("Body")).toBeTruthy();
  await waitFor(() => expect(screen.queryByText("Body")).toBeNull());
});

it("does not hand a press on the dialog to the backdrop", async () => {
  await render(dialog());
  await fireEvent.press(screen.getByText("Body"));
  expect(screen.getByText("Body")).toBeTruthy();
});

it("locks a plain button by fading it, a primary one by its colour", async () => {
  await render(
    <>
      <Button label="Plain" kind="plain" onPress={jest.fn()} disabled scale={1.25} />
      <Button label="Main" onPress={jest.fn()} disabled />
    </>
  );
  const style = (name: string) => StyleSheet.flatten(screen.getByLabelText(name).props.style);
  expect(style("Plain")).toMatchObject({ opacity: 0.5, minHeight: 55 });
  expect(style("Main").backgroundColor).toBe(darkColors.buttonDisabled);
});

it("only fades with reduced motion", async () => {
  const [, sendReducedMotion] = jest
    .mocked(AccessibilityInfo.addEventListener)
    .mock.calls.find(([type]) => String(type) === "reduceMotionChanged") as unknown as [string, (isReduced: boolean) => void];
  sendReducedMotion(true);
  await render(dialog());
  await waitFor(() => expect(JSON.stringify(screen.toJSON())).toContain('"translateY":0'));
  await screen.rerender(dialog(false));
  await waitFor(() => expect(screen.queryByText("Body")).toBeNull());
  await act(async () => sendReducedMotion(false));
});
