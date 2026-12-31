import { StyleSheet } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Dropdown } from "../../components/Dropdown";

// Dropdown renders through useStyles() -> useTheme() -> ThemeContext, which imports AsyncStorage
// (for the persisted theme setting) even when no ThemeProvider is mounted.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const OPTIONS = [
  { value: "a", label: "Option A" },
  { value: "b", label: "Option B" },
];

describe("Dropdown", () => {
  it("shows the label of the matching value", async () => {
    await render(<Dropdown label="Field" options={OPTIONS} value="a" onChange={jest.fn()} />);
    expect(screen.getByText("Option A")).toBeTruthy();
  });

  it("shows an empty label when no option matches the current value", async () => {
    await render(<Dropdown label="Field" options={OPTIONS} value="c" onChange={jest.fn()} />);
    expect(screen.queryByText("Option A")).toBeNull();
    expect(screen.queryByText("Option B")).toBeNull();
  });

  it("opens the menu on button press", async () => {
    await render(<Dropdown label="Field" options={OPTIONS} value="a" onChange={jest.fn()} />);
    expect(screen.queryByText("Option B")).toBeNull();
    await fireEvent.press(screen.getByText("Option A"));
    expect(screen.getByText("Option B")).toBeTruthy();
  });

  it("calls onChange and closes when an option is pressed", async () => {
    const onChange = jest.fn();
    await render(<Dropdown label="Field" options={OPTIONS} value="a" onChange={onChange} />);
    await fireEvent.press(screen.getByText("Option A"));
    await fireEvent.press(screen.getByText("Option B"));
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("closes without calling onChange when the overlay is pressed", async () => {
    const onChange = jest.fn();
    await render(<Dropdown label="Field" options={OPTIONS} value="a" onChange={onChange} />);
    await fireEvent.press(screen.getByText("Option A"));
    await fireEvent.press(screen.getByTestId("dropdown-overlay"));
    expect(onChange).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText("Option B")).toBeNull());
  });

  it("closes on the Modal's onRequestClose (e.g. Android back button)", async () => {
    await render(<Dropdown label="Field" options={OPTIONS} value="a" onChange={jest.fn()} />);
    await fireEvent.press(screen.getByText("Option A"));
    await fireEvent(screen.getByTestId("overlay-modal"), "requestClose");
    await waitFor(() => expect(screen.queryByText("Option B")).toBeNull());
  });
});

describe("Dropdown — scale prop", () => {
  it.each([
    [undefined, 48, 15],
    [2, 96, 30],
  ])("sizes the field and its text (scale %s)", async (scale, minHeight, fontSize) => {
    await render(<Dropdown label="Field" options={OPTIONS} value="a" onChange={jest.fn()} scale={scale} />);
    expect(StyleSheet.flatten(screen.getByRole("button").props.style).minHeight).toBe(minHeight);
    expect(StyleSheet.flatten(screen.getByText("Option A").props.style).fontSize).toBe(fontSize);
  });
});
