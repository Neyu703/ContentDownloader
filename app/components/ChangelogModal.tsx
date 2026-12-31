import { FlatList, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Sheet } from "@neyu703/react-lib/native";
import { CHANGELOG_ENTRIES, type ChangelogEntry } from "../changelog/entries";
import { useStyles } from "../styles/useStyles";

export function ChangelogModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const { t: translate, i18n } = useTranslation();
  const language = i18n.language === "de" ? "de" : "en";

  return (
    <Sheet open={visible} onClose={onClose} title={translate("changelog.title")} tall>
        <FlatList
          testID="changelog-entry-list"
          style={styles.changelogList}
          data={CHANGELOG_ENTRIES}
          keyExtractor={(entry: ChangelogEntry) => entry.version}
          renderItem={({ item }) => (
            <View style={styles.changelogEntry}>
              <Text style={styles.changelogVersion}>
                {item.version} — {item.date}
              </Text>
              {item.notes[language].map((line, index) => (
                <Text key={index} style={styles.changelogLine}>
                  • {line}
                </Text>
              ))}
            </View>
          )}
        />
    </Sheet>
  );
}
