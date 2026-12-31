import { useContext, useEffect } from "react";
import { BackHandler, Platform } from "react-native";
import { NavigationContext } from "@react-navigation/native";
import { useStableActions } from "./useStableActions";

/** While active, Android's back button calls `onBack` instead of leaving, but only on the visible tab. */
export function useAndroidBack(isActive: boolean, onBack: () => void) {
  const navigation = useContext(NavigationContext);
  const actions = useStableActions({ onBack });
  useEffect(() => {
    if (!isActive || Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (navigation && !navigation.isFocused()) return false;
      actions.onBack();
      return true;
    });
    return () => subscription.remove();
  }, [isActive, navigation, actions]);
}
