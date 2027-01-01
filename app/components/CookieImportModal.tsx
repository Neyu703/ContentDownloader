import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { useTranslation } from "react-i18next";
import { Button, ExternalLink, Field, IconButton, Notice, Sheet } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { CookiesStatus } from "../downloader/types";
import { looksLikeNetscapeCookiesFile } from "../lib/cookies";
import { errorText } from "../lib/errorText";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon } from "./Icon";

/** An export of the whole browser holds hundreds of sites; listing them helps nobody. */
const MAX_LISTED_SITES = 12;
const CHROME_EXTENSION_URL = "https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc";
const FIREFOX_EXTENSION_URL = "https://addons.mozilla.org/en-US/firefox/addon/get-cookies-txt-locally/";
const DROP_ZONE_TEST_ID = "cookie-drop-zone";

export function CookieImportModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t: translate, i18n } = useTranslation();
  const [cookiesText, setCookiesText] = useState("");
  const [status, setStatus] = useState<CookiesStatus | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    // Rejects when the server is away or asks for a key; the message says which.
    downloader.getCookiesStatus().then(setStatus, (err: Error) => setErrorMessage(err.message));
  }, [visible]);

  async function handlePaste() {
    const text = await Clipboard.getStringAsync();
    if (text) setCookiesText(text);
  }

  /** Applies picked/dropped file content, flagging it immediately if it doesn't look like a real cookies.txt. */
  function applyFileContent(content: string) {
    setSuccessMessage(null);
    setErrorMessage(looksLikeNetscapeCookiesFile(content) ? null : translate("errors.cookiesInvalidFormat"));
    setCookiesText(content);
  }

  /** Shared by the file picker and the web drop zone: resolves the text and applies it, or surfaces a read error. */
  async function readAndApplyFile(getText: () => Promise<string>) {
    try {
      applyFileContent(await getText());
    } catch {
      setErrorMessage(translate("errors.cookieFileReadFailed"));
    }
  }

  async function handlePickFile() {
    const result = await DocumentPicker.getDocumentAsync({ type: ["text/plain", "text/*"] });
    const asset = result.assets?.[0];
    if (!asset) return;
    await readAndApplyFile(() => fetch(asset.uri).then((response) => response.text()));
  }

  // Real HTML5 drag-and-drop only exists on web, and react-native-web's View doesn't forward
  // onDrop/onDragOver/onDragLeave as props the way it does onClick (confirmed missing from RNW's
  // forwarded-props allowlist) — so this wires listeners directly onto the underlying DOM node
  // instead, found by its testID (a View ref did not reliably resolve to that same node in
  // testing). Depends on `visible`: OverlayModal never actually renders the drop zone at all while
  // closed, so running this only once on CookieImportModal's own (permanent, always-open) mount
  // would find nothing and never retry. On native there's no `document`, so this is a no-op there.
  /* istanbul ignore next -- exercised only by real drag-and-drop in a browser; react-test-renderer never creates a real DOM/document for this to find a node in. */
  useEffect(() => {
    if (!visible || typeof document === "undefined") return;
    const node = document.querySelector(`[data-testid="${DROP_ZONE_TEST_ID}"]`) as HTMLElement | null;
    if (!node) return;
    const onDragOver = (event: DragEvent) => {
      event.preventDefault();
      setIsDragOver(true);
    };
    const onDragLeave = () => setIsDragOver(false);
    const onDrop = (event: DragEvent) => {
      event.preventDefault();
      setIsDragOver(false);
      const file = event.dataTransfer?.files?.[0];
      if (file) readAndApplyFile(() => file.text());
    };
    node.addEventListener("dragover", onDragOver);
    node.addEventListener("dragleave", onDragLeave);
    node.addEventListener("drop", onDrop);
    return () => {
      node.removeEventListener("dragover", onDragOver);
      node.removeEventListener("dragleave", onDragLeave);
      node.removeEventListener("drop", onDrop);
    };
  }, [visible]);

  async function handleSave() {
    const trimmed = cookiesText.trim();
    if (!trimmed) {
      setErrorMessage(translate("errors.cookiesEmpty"));
      return;
    }
    if (!looksLikeNetscapeCookiesFile(trimmed)) {
      setErrorMessage(translate("errors.cookiesInvalidFormat"));
      return;
    }
    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await downloader.importCookies(trimmed);
      setCookiesText("");
      setStatus(await downloader.getCookiesStatus());
      setSuccessMessage(translate("cookieImport.saveSuccess"));
    } catch {
      setErrorMessage(translate("errors.cookieImportFailed"));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleClear(site?: string) {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await downloader.clearCookies(site);
      setStatus(await downloader.getCookiesStatus());
    } catch (err) {
      setErrorMessage(errorText(err));
    }
  }

  const sites = status?.sites ?? [];
  const steps = translate("cookieImport.steps", { returnObjects: true }) as unknown as string[];

  return (
    <Sheet open={visible} onClose={onClose} title={translate("cookieImport.title")}>
      <Notice tone={status?.present ? "ok" : "info"}>
        {status?.present
          ? status.updatedAt
            ? translate("settings.cookieImportStatusPresent", { date: new Date(status.updatedAt).toLocaleString(i18n.language) })
            : translate("settings.cookieImportStatusUndated")
          : translate("settings.cookieImportStatusAbsent")}
      </Notice>
      {status?.present && (
        <View>
          {sites.length <= MAX_LISTED_SITES &&
            sites.map((site) => (
              <View key={site} style={styles.cookieImportSite}>
                <Text style={styles.cookieImportSiteName}>{site}</Text>
                <IconButton icon="close" label={translate("settings.cookieImportRemoveSite", { site })} onClick={() => void handleClear(site)} />
              </View>
            ))}
          {/* A single one is removed in its own row. */}
          {sites.length !== 1 && (
            <Button variant="plain" onClick={() => void handleClear()}>
              {translate("settings.cookieImportClearButton")}
            </Button>
          )}
        </View>
      )}
      {steps.map((step, index) => (
        <View key={index}>
          <Text style={styles.cookieImportStep}>
            {index + 1}. {step}
          </Text>
          {index === 0 && (
            <View style={styles.cookieImportLinksRow}>
              <ExternalLink href={CHROME_EXTENSION_URL}>{translate("cookieImport.chromeLink")}</ExternalLink>
              <ExternalLink href={FIREFOX_EXTENSION_URL}>{translate("cookieImport.firefoxLink")}</ExternalLink>
            </View>
          )}
        </View>
      ))}
      <View
        testID={DROP_ZONE_TEST_ID}
        // isDragOver only ever flips true via the drag-and-drop effect above, which itself can't
        // run under react-test-renderer — see that effect's own istanbul-ignore comment.
        style={[styles.cookieImportDropZone, /* istanbul ignore next */ isDragOver && styles.cookieImportDropZoneActive]}
      >
        <Icon name="document-text-outline" size={30} color={colors.textMuted} />
        <Text style={styles.cookieImportDropHint}>{translate("cookieImport.dropHint")}</Text>
        <Text style={styles.cookieImportDropOr}>{translate("cookieImport.dropOr")}</Text>
        <Button onClick={handlePickFile}>{translate("cookieImport.pickFileButton")}</Button>
      </View>
      <Text style={styles.cookieImportStep}>{translate("cookieImport.manualPasteLabel")}</Text>
      <Field>
        {(input) => (
          <>
            <TextInput
              {...input}
              placeholder={translate("cookieImport.pasteHint")}
              value={cookiesText}
              onChangeText={setCookiesText}
              multiline
            />
            <IconButton icon="clipboard-outline" label={translate("cookieImport.pasteHint")} onClick={handlePaste} />
          </>
        )}
      </Field>
      {successMessage && <Notice tone="ok">{successMessage}</Notice>}
      {errorMessage && <Notice tone="error">{errorMessage}</Notice>}
      <Button variant="primary" onClick={handleSave} loading={isSaving}>
        {translate("cookieImport.saveButton")}
      </Button>
    </Sheet>
  );
}
