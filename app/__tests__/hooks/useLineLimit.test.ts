import { renderHook } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { useLineLimit } from "../../hooks/useLineLimit";

afterEach(() => jest.restoreAllMocks());

it.each([
  [1, 2],
  [1.15, 2],
  [2, 6],
])("at a text size of %s allows %s lines instead of two", async (fontScale, expected) => {
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 375, height: 700, scale: 2, fontScale });
  const { result } = await renderHook(() => useLineLimit());
  expect(result.current(2)).toBe(expected);
});
