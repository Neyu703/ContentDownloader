import { Easing, Platform } from "react-native";

/** Transform and opacity run on the UI thread on Android; the web has no native driver. */
export const NATIVE_DRIVER = Platform.OS !== "web";

export const OPEN_MS = 240;
/** Leaving is quicker than arriving. */
export const CLOSE_MS = 180;

export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
/** For things that change size or move within the page. */
export const EASE_IN_OUT = Easing.bezier(0.645, 0.045, 0.355, 1);
