import { useState } from "react";
import { Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useTranslation } from "react-i18next";
import { Button, Notice, Sheet } from "@neyu703/react-lib/native";
import { bookmarkletFor, setBookmarklet } from "../lib/bookmarklet";
import { useStyles } from "../styles/useStyles";

/** Web only: explains the bookmark that hands the open page over to Reaper. */
export function BookmarkletSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [hasCopied, setHasCopied] = useState(false);
  const bookmarklet = bookmarkletFor(`${window.location.origin}${window.location.pathname}`);

  return (
    <Sheet open={isOpen} onClose={onClose} title={translate("bookmarklet.title")}>
      <Text style={styles.cookieImportStep}>{translate("bookmarklet.body")}</Text>
      <Text style={styles.cookieImportStep}>{translate("bookmarklet.drag")}</Text>
      <View style={styles.bookmarkletRow}>
        <Text
          style={styles.bookmarklet}
          role="link"
          ref={(link) => setBookmarklet(link, bookmarklet)}
          {...{ href: "#" }}
          // It belongs into the bookmarks; a click here would only open Reaper once more.
          onPress={(event) => event.preventDefault()}
        >
          {translate("bookmarklet.name")}
        </Text>
      </View>
      <Text style={styles.cookieImportStep}>{translate("bookmarklet.copyHint")}</Text>
      <Button icon="copy-outline" onClick={() => void Clipboard.setStringAsync(bookmarklet).then(setHasCopied)}>
        {translate("bookmarklet.copy")}
      </Button>
      {hasCopied && <Notice tone="ok">{translate("bookmarklet.copied")}</Notice>}
    </Sheet>
  );
}
