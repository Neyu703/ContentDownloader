import { AccessibilityInfo, Animated, StyleSheet, Text } from "react-native";
import { act, render, screen } from "@testing-library/react-native";
import { Enter } from "../../motion/Enter";
import { Pop } from "../../motion/Pop";

afterEach(() => jest.restoreAllMocks());

/** Sends the change a system would send. */
let sendReducedMotion: (isReduced: boolean) => void;

// The library starts listening with the first animated component.
beforeAll(async () => {
  await render(<Enter>{null}</Enter>);
  [, sendReducedMotion] = jest
    .mocked(AccessibilityInfo.addEventListener)
    .mock.calls.find(([type]) => String(type) === "reduceMotionChanged") as unknown as [string, (isReduced: boolean) => void];
});

describe("Pop", () => {
  it("springs only when it turns active", async () => {
    const spring = jest.spyOn(Animated, "spring");
    await render(<Pop isActive startsStill><Text>Tick</Text></Pop>);
    expect(spring).not.toHaveBeenCalled();
    await screen.rerender(<Pop isActive={false}><Text>Tick</Text></Pop>);
    expect(spring).not.toHaveBeenCalled();
    await screen.rerender(<Pop isActive><Text>Tick</Text></Pop>);
    expect(spring).toHaveBeenCalledTimes(1);
  });
});

describe("reduced motion", () => {
  it("neither springs nor slides", async () => {
    sendReducedMotion(true);
    const spring = jest.spyOn(Animated, "spring");
    await render(
      <>
        <Pop isActive><Text>B</Text></Pop>
        <Enter fromX={40}><Text>C</Text></Enter>
      </>
    );
    expect(spring).not.toHaveBeenCalled();
    const { transform } = StyleSheet.flatten(screen.getByText("C").parent!.props.style);
    expect(transform[0].translateX).toBe(0);
    await act(async () => sendReducedMotion(false));
  });
});
