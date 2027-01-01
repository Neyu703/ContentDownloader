import { Platform, useWindowDimensions } from "react-native";

/** From this width on a browser window is laid out as a desktop program, not as a tablet. */
export const DESKTOP_MIN_WIDTH = 1024;
const SIDEBAR_WIDTH = 232;
/** Large text widens the sidebar up to this factor, so that the longest label still fits. */
const MAX_SIDEBAR_SCALE = 1.4;

/**
 * The web version in a wide window: navigation at the side and the whole width in use. Android keeps
 * its layout at every size, also on a tablet in landscape.
 */
export function useDesktop() {
  const { width, fontScale } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && width >= DESKTOP_MIN_WIDTH;
  const sidebarWidth = isDesktop ? Math.round(SIDEBAR_WIDTH * Math.min(Math.max(fontScale, 1), MAX_SIDEBAR_SCALE)) : 0;
  return { isDesktop, sidebarWidth, contentWidth: width - sidebarWidth, fontScale };
}

/** How many columns of at least `minWidth` fit side by side; large text needs wider ones. */
export function countColumns(width: number, minWidth: number, fontScale: number, max: number): number {
  return Math.min(max, Math.max(1, Math.floor(width / (minWidth * Math.max(fontScale, 1)))));
}
