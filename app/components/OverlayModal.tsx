import { useContext, useRef, type ReactNode } from "react";
import { Animated, KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "../motion/reducedMotion";
import { NATIVE_DRIVER } from "../motion/tokens";
import { usePresence } from "../motion/usePresence";
import { useStyles } from "../styles/useStyles";
import { IconButton } from "./Button";

/** Below this width a dialog is a sheet at the bottom edge, within reach of the thumb. */
const SHEET_MAX_WIDTH = 600;
const SHEET_TRAVEL = 320;
const DIALOG_TRAVEL = 16;

/**
 * Shared chrome of every dialog: title, close button, backdrop and movement. The Modal itself is
 * unmounted after closing, not just hidden: react-native-web's Modal was observed staying visible
 * with stale content after `visible` flipped to false shortly after an async state update.
 */
export function OverlayModal({
  visible,
  onClose,
  title,
  isTall = false,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** For content that scrolls by itself, such as a long list; otherwise the dialog fits its content. */
  isTall?: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const isReduced = useReducedMotion();
  const isSheet = useWindowDimensions().width < SHEET_MAX_WIDTH;
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const { isMounted, progress } = usePresence(visible, { useNativeDriver: NATIVE_DRIVER });
  // What to show while closing, when the caller may already have cleared its state.
  const last = useRef({ title, children });
  if (visible) last.current = { title, children };
  if (!isMounted) return null;

  const travel = isReduced ? 0 : isSheet ? SHEET_TRAVEL : DIALOG_TRAVEL;
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [travel, 0] });
  return (
    <Modal testID="overlay-modal" visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.overlayBackdrop, { opacity: progress }]} />
      <KeyboardAvoidingView behavior="padding" style={styles.overlayFill}>
        <Pressable
          testID="dropdown-overlay"
          style={[styles.overlayArea, isSheet && styles.overlayAreaSheet]}
          onPress={onClose}
          accessibilityRole="none"
        >
          <Animated.View
            style={[
              styles.dialog,
              isTall && styles.dialogTall,
              isSheet && [styles.dialogSheet, { paddingBottom: 16 + bottomInset }],
              { opacity: progress, transform: [{ translateY }] },
            ]}
          >
            {/* Takes presses on the dialog itself, which would otherwise close it. */}
            <Pressable style={isTall ? styles.dialogBodyTall : styles.dialogBody} onPress={() => {}} accessibilityRole="none">
              <View style={styles.dialogHeader}>
                <Text style={styles.dialogTitle} numberOfLines={2} accessibilityRole="header">
                  {last.current.title}
                </Text>
                <IconButton icon="close" label={translate("common.close")} onPress={onClose} />
              </View>
              {isTall ? (
                last.current.children
              ) : (
                <ScrollView style={styles.dialogScroll} contentContainerStyle={styles.dialogContent} keyboardShouldPersistTaps="handled">
                  {last.current.children}
                </ScrollView>
              )}
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
