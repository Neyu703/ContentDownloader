import { Easing, Platform } from "react-native";

/** Transform and opacity run on the UI thread on Android; the web has no native driver. */
export const NATIVE_DRIVER = Platform.OS !== "web";

export const OPEN_MS = 240;

export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
