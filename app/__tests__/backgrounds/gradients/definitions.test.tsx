import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { gradientDefinitions } from "../../../backgrounds/gradients/definitions";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

function renderedStyle(id: string) {
  return StyleSheet.flatten(screen.getByTestId(`gradient-${id}`).props.style);
}

describe("gradientDefinitions", () => {
  it.each(gradientDefinitions.map((entry) => entry.id))("draws %s with React Native's own gradient style", async (id) => {
    const { component: Gradient } = gradientDefinitions.find((entry) => entry.id === id)!;
    await render(<Gradient params={{}} />);
    expect(renderedStyle(id).experimental_backgroundImage).toMatch(/^(linear|radial)-gradient\(/);
  });

  it("uses the CSS property on the web", async () => {
    const { Platform } = require("react-native");
    const original = Platform.OS;
    Platform.OS = "web";
    try {
      const [{ id, component: Gradient }] = gradientDefinitions;
      await render(<Gradient params={{}} />);
      expect(renderedStyle(id)).toMatchObject({ backgroundImage: expect.stringContaining("linear-gradient(") });
    } finally {
      Platform.OS = original;
    }
  });
});
