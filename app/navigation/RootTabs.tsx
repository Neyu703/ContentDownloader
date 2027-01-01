import { createBottomTabNavigator, type BottomTabBarButtonProps } from "@react-navigation/bottom-tabs";
import { PlatformPressable } from "@react-navigation/elements";
import { useTranslation } from "react-i18next";
import { useWindowDimensions } from "react-native";
import { Icon, type IconName } from "../components/Icon";
import { useDesktop } from "../hooks/useDesktop";
import { Pop } from "../motion/Pop";
import { useReducedMotion } from "@neyu703/react-lib/native";
import { HistoryScreen } from "../screens/HistoryScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { makeNavigationStyles, makeTabBarScale } from "../styles/navigation";
import { useBottomInset } from "../styles/useInsets";
import { useTheme } from "../theme/ThemeContext";
import { useBackground } from "../backgrounds/BackgroundContext";
import type { RootTabParamList } from "./types";

const Tab = createBottomTabNavigator<RootTabParamList>();

// react-navigation's stock tab item fits a 28px icon box plus a 10px-tall label slot into its 49px
// bar — on web the label's "normal" line height (~14px) overflows that slot and gets clipped at
// phone width. Shrinking the icon box to 24 (icon scaled to match) gives the label room to fit.
const TAB_ICON_BOX_HEIGHT = 24;
const TAB_ICON_SIZE = 24;

/** Filled for the open tab, outlined for the others, so the state shows without colour too. */
function tabIcon(name: "home" | "time" | "settings") {
  return ({ focused, color }: { focused: boolean; color: string }) => (
    <Pop isActive={focused} startsStill>
      <Icon name={focused ? name : (`${name}-outline` satisfies IconName)} size={TAB_ICON_SIZE} color={color} />
    </Pop>
  );
}

/** The app's bottom navigator: the download screen, the download history, and Settings. */
export function RootTabs() {
  const { t: translate } = useTranslation();
  const { colors } = useTheme();
  const isReduced = useReducedMotion();
  const { isActive: isBackgroundActive } = useBackground();
  const navigationStyles = makeNavigationStyles(colors, isBackgroundActive);
  const scaled = makeTabBarScale(useWindowDimensions().fontScale, useBottomInset());
  const { isDesktop, sidebarWidth } = useDesktop();

  // React Navigation's default (non-Material) tab bar button renders with pressOpacity=1 and no
  // hoverEffect (see @react-navigation/bottom-tabs's BottomTabItem), so it has zero visual feedback
  // on press or hover — this restores both without switching the whole tab bar to the Material variant.
  function renderTabBarButton(props: BottomTabBarButtonProps) {
    return <PlatformPressable {...props} pressOpacity={0.6} hoverEffect={{ color: colors.accent }} />;
  }

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        // Without an animation, react-navigation leaves the inactive tab's screen fully painted
        // behind the active one (just z-index'd below) instead of hiding it — with the scene
        // background made transparent above for BackgroundLayer, that left the previous screen's
        // content visibly bleeding through wherever the new screen's content didn't fully cover it.
        // "shift" also says where the tab lies: later ones come from the right.
        // In the sidebar the tabs lie below each other, so there is no side to come from.
        animation: isReduced || isDesktop ? "fade" : "shift",
        tabBarPosition: isDesktop ? "left" : "bottom",
        tabBarLabelPosition: isDesktop ? "beside-icon" : undefined,
        tabBarStyle: isDesktop ? [navigationStyles.sidebar, { width: sidebarWidth, minWidth: sidebarWidth }] : [navigationStyles.tabBar, scaled.bar],
        tabBarItemStyle: isDesktop ? navigationStyles.sidebarItem : undefined,
        tabBarActiveBackgroundColor: isDesktop ? colors.accentSelected : undefined,
        tabBarLabelStyle: isDesktop ? navigationStyles.sidebarLabel : scaled.label,
        // The label grows through its own size above, together with the bar.
        tabBarAllowFontScaling: false,
        tabBarActiveTintColor: colors.accentText,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarButton: renderTabBarButton,
        tabBarIconStyle: { height: TAB_ICON_BOX_HEIGHT },
        sceneStyle: navigationStyles.sceneContainer,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: translate("navigation.home"),
          tabBarIcon: tabIcon("home"),
        }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{
          title: translate("navigation.history"),
          tabBarIcon: tabIcon("time"),
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: translate("navigation.settings"),
          tabBarIcon: tabIcon("settings"),
        }}
      />
    </Tab.Navigator>
  );
}
