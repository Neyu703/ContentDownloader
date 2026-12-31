import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { PairingSheet } from "../../components/PairingSheet";
import { initI18n } from "../../i18n";
import { takeCodeFromAddress } from "../../lib/addressCode";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("../../lib/addressCode", () => ({ takeCodeFromAddress: jest.fn(() => null) }));
const mockDownloader = { getServerAccess: jest.fn(), pairDevice: jest.fn() };
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

initI18n("de");

beforeEach(() => {
  jest.clearAllMocks();
  mockDownloader.getServerAccess.mockResolvedValue("pairingRequired");
  mockDownloader.pairDevice.mockResolvedValue(undefined);
});

it("stays away on this computer, on a known device and without a server", async () => {
  for (const access of ["local", "paired", null]) {
    mockDownloader.getServerAccess.mockResolvedValueOnce(access);
    const view = await render(<PairingSheet />);
    expect(screen.queryByText("Gerät verbinden")).toBeNull();
    await view.unmount();
  }
});

it("asks for the code, explains a wrong one and closes after the right one", async () => {
  mockDownloader.pairDevice.mockRejectedValueOnce(new Error("Dieser Code stimmt nicht."));
  await render(<PairingSheet />);
  const input = await screen.findByLabelText("Code");
  await fireEvent(input, "submitEditing");
  expect(mockDownloader.pairDevice).not.toHaveBeenCalled();
  await fireEvent.changeText(input, "wrong");
  await fireEvent.press(screen.getByText("Verbinden"));
  expect(await screen.findByText("Dieser Code stimmt nicht.")).toBeTruthy();
  await fireEvent.changeText(input, "ABCD-EFGH");
  await fireEvent(input, "submitEditing");
  expect(mockDownloader.pairDevice).toHaveBeenLastCalledWith("ABCD-EFGH");
  await waitFor(() => expect(screen.queryByText("Gerät verbinden")).toBeNull());
});

it("needs no typing after a scan", async () => {
  jest.mocked(takeCodeFromAddress).mockReturnValueOnce("ABCDEFGH");
  await render(<PairingSheet />);
  await waitFor(() => expect(mockDownloader.pairDevice).toHaveBeenCalledWith("ABCDEFGH"));
  await waitFor(() => expect(screen.queryByText("Gerät verbinden")).toBeNull());
});

it("can be closed", async () => {
  await render(<PairingSheet />);
  await fireEvent.press(await screen.findByLabelText("Schließen"));
  await waitFor(() => expect(screen.queryByText("Gerät verbinden")).toBeNull());
});
