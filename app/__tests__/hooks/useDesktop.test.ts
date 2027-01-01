import { renderHook } from "@testing-library/react-native";
import { Platform } from "react-native";
import { countColumns, useDesktop } from "../../hooks/useDesktop";

// The module has no types of its own.
const Dimensions = require("react-native/Libraries/Utilities/useWindowDimensions") as {
  default: () => { width: number; height: number; scale: number; fontScale: number };
};

const size = (width: number, fontScale = 1) =>
  jest.spyOn(Dimensions, "default").mockReturnValue({ width, height: 900, scale: 1, fontScale });

const platform = Platform.OS;

afterEach(() => {
  Platform.OS = platform;
  jest.restoreAllMocks();
});

describe("useDesktop", () => {
  it("lays a wide browser window out as a desktop", async () => {
    Platform.OS = "web";
    size(1920);
    const { result } = await renderHook(() => useDesktop());
    expect(result.current).toMatchObject({ isDesktop: true, sidebarWidth: 232, contentWidth: 1688 });
  });

  it("widens the sidebar for large text, up to a limit", async () => {
    Platform.OS = "web";
    size(1920, 2);
    const { result } = await renderHook(() => useDesktop());
    expect(result.current.sidebarWidth).toBe(325);
  });

  it.each([
    ["a narrow browser window", "web", 1023],
    ["a wide Android tablet", "android", 1920],
  ] as const)("keeps the other layout on %s", async (_name, os, width) => {
    Platform.OS = os;
    size(width);
    const { result } = await renderHook(() => useDesktop());
    expect(result.current).toMatchObject({ isDesktop: false, sidebarWidth: 0, contentWidth: width });
  });
});

describe("countColumns", () => {
  it.each([
    [300, 1, 1],
    [800, 1, 2],
    [800, 2, 1],
    [800, 0.8, 2],
    [9000, 1, 4],
  ])("fits %i px at font scale %d into %i columns", (width, fontScale, columns) => {
    expect(countColumns(width, 360, fontScale, 4)).toBe(columns);
  });
});
