import { useWindowDimensions } from "react-native";

/** From this system text size on, a text needs more lines than usual to say the same. */
const LARGE_FROM = 1.3;

/** For `numberOfLines`: turns the usual limit into the one that fits the user's text size. */
export function useLineLimit(): (usual: number) => number {
  const isLarge = useWindowDimensions().fontScale >= LARGE_FROM;
  return (usual) => (isLarge ? usual * 3 : usual);
}
