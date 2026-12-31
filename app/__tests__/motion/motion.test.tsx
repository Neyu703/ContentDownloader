import { AccessibilityInfo, Animated, StyleSheet, Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Enter } from "../../motion/Enter";
import { Pop } from "../../motion/Pop";
import { Reveal } from "../../motion/Reveal";

const layout = (height: number) => ({ nativeEvent: { layout: { height, width: 300, x: 0, y: 0 } } });

type Finish = (result: { finished: boolean }) => void;
/** Holds animations open, so that a test can look at them half-way and decide how they end. */
function holdAnimations() {
  const runs: { config: Animated.TimingAnimationConfig; finish: Finish }[] = [];
  jest.spyOn(Animated, "timing").mockImplementation(
    (_value, config) => ({ start: (finish?: Finish) => runs.push({ config, finish: finish ?? (() => undefined) }), stop: jest.fn(), reset: jest.fn() }) as never
  );
  return runs;
}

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

describe("Reveal", () => {
  it("shows nothing while closed, folds open to the measured height and is free once open", async () => {
    const runs = holdAnimations();
    await render(<Reveal isOpen={false}><Text>Inside</Text></Reveal>);
    expect(screen.queryByText("Inside")).toBeNull();

    await screen.rerender(<Reveal isOpen><Text>Inside</Text></Reveal>);
    await fireEvent(screen.getByTestId("reveal-content"), "layout", layout(80));
    const wrapper = () => StyleSheet.flatten(screen.getByTestId("reveal-content").parent!.props.style) ?? {};
    expect(wrapper().overflow).toBe("hidden");

    await act(async () => runs[0].finish({ finished: true }));
    expect(wrapper().overflow).toBeUndefined();
  });

  it("keeps the last content while closing and reports the end once", async () => {
    const onClosed = jest.fn();
    await render(<Reveal isOpen startsOpen onClosed={onClosed}><Text>Last words</Text></Reveal>);
    const runs = holdAnimations();
    await screen.rerender(<Reveal isOpen={false} startsOpen onClosed={onClosed}>{null}</Reveal>);
    expect(screen.getByText("Last words")).toBeTruthy();

    await act(async () => runs[0].finish({ finished: false }));
    expect(screen.getByText("Last words")).toBeTruthy();
    expect(onClosed).not.toHaveBeenCalled();

    await act(async () => runs[0].finish({ finished: true }));
    expect(screen.queryByText("Last words")).toBeNull();
    expect(onClosed).toHaveBeenCalledTimes(1);
  });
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
  it("opens at once, does not spring and does not slide", async () => {
    sendReducedMotion(true);
    const spring = jest.spyOn(Animated, "spring");
    const runs = holdAnimations();
    await render(
      <>
        <Reveal isOpen><Text>A</Text></Reveal>
        <Pop isActive><Text>B</Text></Pop>
        <Enter fromX={40}><Text>C</Text></Enter>
      </>
    );
    expect(runs[0].config.duration).toBe(0);
    expect(spring).not.toHaveBeenCalled();
    await act(async () => sendReducedMotion(false));
  });
});
