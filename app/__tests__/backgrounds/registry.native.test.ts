import { gradientDefinitions } from "../../backgrounds/gradients/definitions";
import { ownPictureDefinition } from "../../backgrounds/ownPicture/definition";
import { backgroundRegistry } from "../../backgrounds/registry.native";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

describe("backgroundRegistry (native)", () => {
  it("offers only the own picture and the still gradients — nothing that needs WebGPU or WebGL", () => {
    expect(backgroundRegistry).toEqual([ownPictureDefinition, ...gradientDefinitions]);
  });
});
