import { AccessibilityInfo, Animated, StyleSheet } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Segmented } from "../../settings/Segmented";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const OPTIONS = [
  { value: "a", label: "Audio" },
  { value: "b", label: "Video" },
];

it("draws the marker over half of the inner width once it is measured", async () => {
  await render(<Segmented label="Format" options={OPTIONS} value="a" onChange={jest.fn()} />);
  expect(screen.queryByTestId("segment-marker")).toBeNull();
  await fireEvent(screen.getByLabelText("Format"), "layout", { nativeEvent: { layout: { width: 206, height: 46, x: 0, y: 0 } } });
  expect(StyleSheet.flatten(screen.getByTestId("segment-marker").props.style).width).toBe(100);
});

it("reports the pressed option and scales with the form", async () => {
  const onChange = jest.fn();
  await render(<Segmented label="Format" options={OPTIONS} value="a" onChange={onChange} scale={1.5} />);
  await fireEvent.press(screen.getByText("Video"));
  expect(onChange).toHaveBeenCalledWith("b");
  expect(StyleSheet.flatten(screen.getByText("Video").props.style).fontSize).toBe(21);
});

it.each([
  [false, 240],
  [true, 0],
])("slides to a new choice, or jumps with reduced motion (%s)", async (isReduced, duration) => {
  const [, sendReducedMotion] = jest
    .mocked(AccessibilityInfo.addEventListener)
    .mock.calls.find(([type]) => String(type) === "reduceMotionChanged") as unknown as [string, (isReduced: boolean) => void];
  sendReducedMotion(isReduced);
  await render(<Segmented label="Format" options={OPTIONS} value="a" onChange={jest.fn()} />);
  const timing = jest.spyOn(Animated, "timing");
  await screen.rerender(<Segmented label="Format" options={OPTIONS} value="b" onChange={jest.fn()} />);
  expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, duration }));
  timing.mockRestore();
  await act(async () => sendReducedMotion(false));
});
