import { AccessibilityInfo, Animated, StyleSheet } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ProgressBar } from "../../components/ProgressBar";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const [, sendReducedMotion] = jest
  .mocked(AccessibilityInfo.addEventListener)
  .mock.calls.find(([type]) => String(type) === "reduceMotionChanged") as unknown as [string, (isReduced: boolean) => void];

async function renderMeasured(percent: number | null) {
  await render(<ProgressBar percent={percent} label="Loading" />);
  expect(screen.queryByTestId("progress-fill")).toBeNull();
  await fireEvent(screen.getByLabelText("Loading"), "layout", { nativeEvent: { layout: { width: 200, height: 6, x: 0, y: 0 } } });
}
const fillWidth = () => StyleSheet.flatten(screen.getByTestId("progress-fill").props.style).width;

afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => sendReducedMotion(false));
});

it("moves a full-width fill to the percentage", async () => {
  await renderMeasured(25);
  expect(fillWidth()).toBe(200);
  expect(screen.getByLabelText("Loading").props["aria-valuenow"]).toBe(25);
});

it("sweeps a short piece while there is no percentage, and stops once there is one", async () => {
  const stop = jest.fn();
  const loop = jest.spyOn(Animated, "loop").mockReturnValue({ start: jest.fn(), stop, reset: jest.fn() } as never);
  await renderMeasured(null);
  expect(fillWidth()).toBeCloseTo(70);
  expect(loop).toHaveBeenCalledTimes(1);
  await screen.rerender(<ProgressBar percent={10} label="Loading" />);
  expect(stop).toHaveBeenCalled();
  expect(fillWidth()).toBe(200);
});

it("stands still with reduced motion", async () => {
  const loop = jest.spyOn(Animated, "loop");
  sendReducedMotion(true);
  await renderMeasured(null);
  expect(loop).not.toHaveBeenCalled();
  await screen.rerender(<ProgressBar percent={10} label="Loading" />);
  expect(fillWidth()).toBe(200);
});
