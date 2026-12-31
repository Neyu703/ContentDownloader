import { gradientDefinitions } from "../../backgrounds/gradients/definitions";
import { backgroundRegistry } from "../../backgrounds/registry.native";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

describe("backgroundRegistry (native)", () => {
  it("offers only the still gradients — nothing that needs WebGPU or WebGL", () => {
    expect(backgroundRegistry).toBe(gradientDefinitions);
  });
});
