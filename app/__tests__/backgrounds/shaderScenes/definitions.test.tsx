import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { shaderSceneDefinitions } from "../../../backgrounds/shaderScenes/definitions";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

// The real component draws with WebGL2, which Jest has none of.
jest.mock("@neyu703/react-lib/backgrounds", () => {
  const { Text: MockText } = require("react-native");
  const ids = ["horizon", "aurora"];
  return {
    SCENES: ids.map((id) => ({ id })),
    sceneOfDay: (date: Date) => ({ id: ids[date.getDate() % ids.length] }),
    ShaderBackground: ({ scene, speed }: { scene: string; speed: number }) => (
      <MockText>{`${scene}@${speed}`}</MockText>
    ),
  };
});

const definition = (id: string) => shaderSceneDefinitions.find((entry) => entry.id === id)!;

describe("shaderSceneDefinitions", () => {
  afterEach(() => jest.useRealTimers());

  it("draws the chosen scene at the chosen speed", async () => {
    const { component: Aurora } = definition("aurora");
    await render(<Aurora params={{ speed: 0.5 }} />);
    expect(screen.getByText("aurora@0.5")).toBeTruthy();
  });

  it("moves on to the next scene when the day changes", async () => {
    jest.useFakeTimers({ now: new Date(2026, 0, 1, 23, 59, 30) });
    const { component: Daily } = definition("daily");
    const view = await render(<Daily params={{ speed: 1 }} />);
    expect(screen.getByText("aurora@1")).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(screen.getByText("horizon@1")).toBeTruthy();
    await view.unmount();
  });

  it("changes the speed from its panel", async () => {
    const onChange = jest.fn();
    const ParamsPanel = definition("horizon").ParamsPanel!;
    await render(<ParamsPanel params={{ speed: 1 }} onChange={onChange} />);
    expect(screen.getByLabelText("background.speedLabel")).toBeTruthy();
    await fireEvent(screen.getByTestId("background-speed-slider"), "change", { target: { value: "1.5" } });
    expect(onChange).toHaveBeenCalledWith({ speed: 1.5 });
  });
});
