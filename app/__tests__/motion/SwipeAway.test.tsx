import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated, PanResponder, Platform, StyleSheet, Text, type PanResponderCallbacks } from "react-native";
import { SwipeAway } from "../../motion/SwipeAway";

const initialOS = Platform.OS;
let gesture: PanResponderCallbacks;
const onAway = jest.fn();

beforeEach(() => {
  onAway.mockClear();
  jest.useFakeTimers();
  const create = PanResponder.create;
  jest.spyOn(PanResponder, "create").mockImplementation((callbacks) => create((gesture = callbacks)));
});
afterEach(() => {
  Platform.OS = initialOS;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const element = (isEnabled = true, isAway = false) => (
  <SwipeAway isEnabled={isEnabled} isAway={isAway} onAway={onAway}>
    <Text>Song</Text>
  </SwipeAway>
);
const event = (type = "touchmove") => ({ nativeEvent: { type } }) as never;
const moved = (dx: number, dy = 0, vx = 0) => ({ dx, dy, vx }) as never;
const style = () => StyleSheet.flatten(screen.getByText("Song").parent!.props.style);
const left = () => style().transform[0].translateX;
const drag = (move: ReturnType<typeof moved>) => act(() => gesture.onPanResponderMove!(event(), move));
const settle = () => act(() => jest.advanceTimersByTime(1000));

it("takes over only a sideways movement, and only when enabled", async () => {
  await render(element());
  const wants = (...move: Parameters<typeof moved>) => gesture.onMoveShouldSetPanResponderCapture!(event(), moved(...move));
  expect(wants(30)).toBe(true);
  expect(wants(-30, 10)).toBe(true);
  expect(wants(10)).toBe(false);
  expect(wants(30, 20)).toBe(false);
  expect(gesture.onPanResponderTerminationRequest!(event(), moved(0))).toBe(false);
  await screen.rerender(element(false));
  expect(wants(30)).toBe(false);
});

it("leaves the mouse alone in a browser, and scrolling to the page", async () => {
  Platform.OS = "web";
  await render(element());
  expect(style().touchAction).toBe("pan-y");
  expect(gesture.onMoveShouldSetPanResponderCapture!(event("mousemove"), moved(30))).toBe(false);
  expect(gesture.onMoveShouldSetPanResponderCapture!(event(), moved(30))).toBe(true);
  await screen.rerender(element(false));
  expect(style().touchAction).toBe("auto");
});

it.each([
  ["far", moved(-400), true],
  ["fast", moved(40, 0, 1), true],
  ["fast, but back", moved(40, 0, -1), false],
  ["a little", moved(40), false],
])("decides on letting go: %s", async (_how, move, isGone) => {
  await render(element());
  await drag(move);
  gesture.onPanResponderRelease!(event(), move);
  await settle();
  expect(onAway).toHaveBeenCalledTimes(isGone ? 1 : 0);
});

it("returns to its place when interrupted, or when being away is taken back", async () => {
  await render(element());
  await drag(moved(50));
  expect(left()).toBe(50);
  const timing = jest.spyOn(Animated, "timing");
  gesture.onPanResponderTerminate!(event(), moved(50));
  expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 0 }));
  await settle();

  await drag(moved(300));
  await screen.rerender(element(true, true));
  expect(left()).toBe(300);
  await screen.rerender(element(true, false));
  // The value has gone to the native side; rendering again reads it from there.
  await screen.rerender(element(true, false));
  expect(left()).toBe(0);
});

it("does not glide with reduced motion", async () => {
  const [, sendReducedMotion] = jest
    .mocked(AccessibilityInfo.addEventListener)
    .mock.calls.find(([type]) => String(type) === "reduceMotionChanged") as unknown as [string, (isReduced: boolean) => void];
  sendReducedMotion(true);
  await render(element());
  const timing = jest.spyOn(Animated, "timing");
  gesture.onPanResponderRelease!(event(), moved(5));
  expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ duration: 0 }));
  await act(async () => sendReducedMotion(false));
});
