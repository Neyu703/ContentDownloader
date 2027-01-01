import { useEffect, useState } from "react";
import { I18nextProvider } from "react-i18next";
import { NavigationContainer } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { showSavedAppIcon } from "./appIcons/appIcon";
import i18n, { initI18n } from "./i18n";
import { loadLanguageSetting, resolveLanguage } from "./i18n/languagePreference";
import { checkForVersionUpdate } from "./changelog/lastSeenVersion";
import { ChangelogModal } from "./components/ChangelogModal";
import { loadIcons } from "./components/Icon";
import { DisplayPreferencesProvider } from "./display/DisplayPreferencesContext";
import { HistoryRecorder } from "./downloader/HistoryRecorder";
import { JobAnnouncer } from "./downloader/JobAnnouncer";
import { SubscriptionWatcher } from "./downloader/SubscriptionWatcher";
import { RootTabs } from "./navigation/RootTabs";
import { LibrarySettings } from "./theme/LibrarySettings";
import { ThemeProvider } from "./theme/ThemeContext";
import { BackgroundProvider } from "./backgrounds/BackgroundContext";
import { BackgroundLayer } from "./components/BackgroundLayer";

export default function App() {
  const [isI18nReady, setIsI18nReady] = useState(false);
  const [changelogVisible, setChangelogVisible] = useState(false);

  useEffect(() => {
    void showSavedAppIcon();
    // The AsyncStorage reads and the icon font are independent of each other, so run them together instead of
    // gating the changelog check behind i18n's own state update/re-render.
    Promise.all([loadLanguageSetting(), checkForVersionUpdate(Constants.expoConfig?.version ?? ""), loadIcons()]).then(
      ([setting, shouldShowChangelog]) => {
        initI18n(resolveLanguage(setting));
        setIsI18nReady(true);
        if (shouldShowChangelog) setChangelogVisible(true);
      }
    );
  }, []);

  if (!isI18nReady) return null;

  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider>
        <BackgroundProvider>
          <DisplayPreferencesProvider>
            <SafeAreaProvider>
              <LibrarySettings />
              <BackgroundLayer />
              <HistoryRecorder />
              <JobAnnouncer />
              <SubscriptionWatcher />
              <NavigationContainer>
                <RootTabs />
              </NavigationContainer>
              <ChangelogModal visible={changelogVisible} onClose={() => setChangelogVisible(false)} />
            </SafeAreaProvider>
          </DisplayPreferencesProvider>
        </BackgroundProvider>
      </ThemeProvider>
    </I18nextProvider>
  );
}
