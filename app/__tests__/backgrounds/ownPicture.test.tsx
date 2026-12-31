import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import { copyAsync, deleteAsync, getInfoAsync } from "expo-file-system/legacy";
import { BackgroundProvider } from "../../backgrounds/BackgroundContext";
import { dimFor, OWN_PICTURE_ID } from "../../backgrounds/ownPicture/definition";
import { BackgroundLayer } from "../../components/BackgroundLayer";
import { initI18n } from "../../i18n";
import { readSettings } from "../../lib/backup";
import { BackgroundPage } from "../../settings/BackgroundPage";
import { PALETTES, paletteColors } from "../../theme/palettes";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  copyAsync: jest.fn().mockResolvedValue(undefined),
  deleteAsync: jest.fn().mockResolvedValue(undefined),
  getInfoAsync: jest.fn().mockResolvedValue({ exists: true }),
}));

const pick = jest.mocked(DocumentPicker.getDocumentAsync);
const picked = { canceled: false, assets: [{ uri: "file:///cache/a.jpg" }] } as never;
const card = () => screen.getByRole("radio", { name: "Eigenes Bild" });

const renderPage = () =>
  render(
    <BackgroundProvider>
      <BackgroundLayer />
      <BackgroundPage />
    </BackgroundProvider>
  );

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

it("keeps a copy of the picked picture, shows it and lets it be adjusted", async () => {
  pick.mockResolvedValue(picked);
  await renderPage();
  await fireEvent.press(card());
  const picture = await screen.findByTestId("own-picture");
  const uri: string = picture.props.source.uri;
  expect(uri).toMatch(/^file:\/\/\/docs\/background-\d+$/);
  expect(picture.props.blurRadius).toBe(0);
  expect(copyAsync).toHaveBeenCalledWith({ from: "file:///cache/a.jpg", to: uri });

  const least = screen.getByTestId("own-picture-dim").props.style[1].opacity;
  await fireEvent.press(screen.getAllByText("Stark")[0]);
  await fireEvent.press(screen.getAllByText("Stark")[1]);
  expect(screen.getByTestId("own-picture-dim").props.style[1].opacity).toBeGreaterThan(least);
  expect(screen.getByTestId("own-picture").props.blurRadius).toBe(18);

  // Another one takes its place and keeps the adjustments.
  await fireEvent.press(card());
  await waitFor(() => expect(deleteAsync).toHaveBeenCalledWith(uri, { idempotent: true }));
  expect(screen.getByTestId("own-picture").props.blurRadius).toBe(18);
  // It cannot be shown on another device, so a backup leaves it out.
  expect(await readSettings()).toEqual({});
});

it("changes nothing if no picture is picked, and says when one cannot be used", async () => {
  pick.mockResolvedValue({ canceled: true, assets: null });
  await renderPage();
  await fireEvent.press(card());
  expect(card()).not.toBeChecked();
  pick.mockResolvedValue(picked);
  jest.mocked(copyAsync).mockRejectedValueOnce(new Error("full"));
  await fireEvent.press(card());
  expect(await screen.findByText("Das Bild konnte nicht übernommen werden.")).toBeTruthy();
});

it.each([
  ["is gone", () => Promise.resolve({ exists: false })],
  ["cannot be read", () => Promise.reject(new Error("no access"))],
])("shows the plain page if the picture %s", async (_name, info) => {
  jest.mocked(getInfoAsync).mockImplementation(info as never);
  await AsyncStorage.setItem(
    "contentdownloader.backgroundSetting",
    JSON.stringify({ backgroundId: OWN_PICTURE_ID, params: { picture: "background-1", dim: "low", blur: "low" } })
  );
  const view = await renderPage();
  await act(async () => {});
  expect(card()).toBeChecked();
  expect(screen.queryByTestId("own-picture")).toBeNull();
  await view.unmount();
});

it("dims more with every level in every theme, but never hides the picture completely", () => {
  for (const palette of PALETTES) {
    for (const scheme of ["light", "dark"] as const) {
      const [low, medium, high] = (["low", "medium", "high"] as const).map((level) => dimFor(paletteColors(palette, scheme), level));
      expect(low).toBeGreaterThanOrEqual(0.4);
      expect(medium).toBeGreaterThan(low);
      expect(high).toBeGreaterThan(medium);
      expect(high).toBeLessThan(1);
    }
  }
});

it("ignores a picture that arrives after its background was left", async () => {
  let arrive!: (info: unknown) => void;
  jest.mocked(getInfoAsync).mockReturnValue(new Promise((resolve) => (arrive = resolve)) as never);
  await AsyncStorage.setItem(
    "contentdownloader.backgroundSetting",
    JSON.stringify({ backgroundId: OWN_PICTURE_ID, params: { picture: "background-1", dim: "low", blur: "low" } })
  );
  await renderPage();
  await fireEvent.press(screen.getByRole("radio", { name: "Kein Hintergrund" }));
  await act(async () => arrive({ exists: true }));
  expect(screen.queryByTestId("own-picture")).toBeNull();
});
