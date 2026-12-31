import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ServerKeyModal } from "../../components/ServerKeyModal";
import { initI18n } from "../../i18n";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
const mockDownloader = { getServerKey: jest.fn(), setServerKey: jest.fn() };
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

initI18n("de");

beforeEach(() => {
  mockDownloader.getServerKey.mockResolvedValue("");
  mockDownloader.setServerKey.mockResolvedValue("accepted");
});

afterEach(() => {
  jest.clearAllMocks();
});

describe("ServerKeyModal", () => {
  it("renders nothing and reads nothing while hidden", async () => {
    await render(<ServerKeyModal visible={false} onClose={jest.fn()} />);
    expect(screen.queryByText("Server-Schlüssel")).toBeNull();
    expect(mockDownloader.getServerKey).not.toHaveBeenCalled();
  });

  it("saves a typed key, trimmed, and reports the server's answer", async () => {
    await render(<ServerKeyModal visible onClose={jest.fn()} />);
    await fireEvent.press(screen.getByText("Speichern"));
    await fireEvent(screen.getByPlaceholderText("Schlüssel"), "submitEditing");
    expect(mockDownloader.setServerKey).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByPlaceholderText("Schlüssel"), " abc ");
    await fireEvent.press(screen.getByText("Speichern"));

    expect(mockDownloader.setServerKey).toHaveBeenCalledWith("abc");
    await waitFor(() => expect(screen.getByText("Der Server hat den Schlüssel angenommen.")).toBeTruthy());
    expect(screen.getByText("Ein Schlüssel ist gespeichert.")).toBeTruthy();
  });

  it("saves on Enter and says when the server rejects the key", async () => {
    mockDownloader.setServerKey.mockResolvedValue("rejected");
    await render(<ServerKeyModal visible onClose={jest.fn()} />);
    await fireEvent.changeText(screen.getByPlaceholderText("Schlüssel"), "abc");
    await fireEvent(screen.getByPlaceholderText("Schlüssel"), "submitEditing");
    await waitFor(() => expect(screen.getByText("Der Server lehnt diesen Schlüssel ab.")).toBeTruthy());
  });

  it("removes a saved key without reporting on it", async () => {
    mockDownloader.getServerKey.mockResolvedValue("abc");
    await render(<ServerKeyModal visible onClose={jest.fn()} />);
    await waitFor(() => expect(screen.getByText("Ein Schlüssel ist gespeichert.")).toBeTruthy());

    await fireEvent.press(screen.getByText("Entfernen"));

    expect(mockDownloader.setServerKey).toHaveBeenCalledWith("");
    await waitFor(() => expect(screen.getByText("Kein Schlüssel gespeichert.")).toBeTruthy());
    expect(screen.queryByText("Der Server hat den Schlüssel angenommen.")).toBeNull();
  });

  it("closes through its button, and a press on the card does not", async () => {
    const onClose = jest.fn();
    await render(<ServerKeyModal visible onClose={onClose} />);
    await fireEvent.press(screen.getByText("Server-Schlüssel"));
    expect(onClose).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Schließen"));
    expect(onClose).toHaveBeenCalled();
  });
});
