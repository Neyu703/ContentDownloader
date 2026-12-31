import { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { useTranslation } from "react-i18next";
import { Segmented } from "@neyu703/react-lib/native";
import { Icon } from "../../components/Icon";
import { useStyles } from "../../styles/useStyles";
import type { ThemeColors } from "../../theme/colors";
import { contrast, mix } from "../../theme/contrast";
import { useTheme } from "../../theme/ThemeContext";
import type { BackgroundDefinition } from "../types";
import { deletePicture, loadPicture, storePicture } from "./pictureStore";

export const OWN_PICTURE_ID = "ownPicture";

type Level = "low" | "medium" | "high";

export interface OwnPictureParams {
  picture: string;
  dim: Level;
  blur: Level;
}

const LEVELS: Level[] = ["low", "medium", "high"];
const BLUR_RADIUS: Record<Level, number> = { low: 0, medium: 6, high: 18 };
/** How much of the way from "just readable" to "hardly visible" the page colour covers. */
const DIM_SHARE: Record<Level, number> = { low: 0, medium: 0.35, high: 0.7 };
const FILL = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;

/**
 * How opaque the page colour has to lie over a picture for the few texts and icons on Home that have no panel
 * below them to stand out from any of its colours. History and settings have a ground of their own.
 */
export function dimFor(colors: ThemeColors, level: Level): number {
  const isReadable = (opacity: number) =>
    ["#000000", "#ffffff"].every((picture) => {
      const page = mix(picture, colors.background, opacity);
      return contrast(page, colors.textPrimary) >= 4.5 && contrast(page, colors.accentText) >= 3;
    });
  let least = 0.4;
  while (least < 1 && !isReadable(least)) least += 0.05;
  return Math.min(1, least + (1 - least) * DIM_SHARE[level]);
}

function usePicture(name: string | undefined): string | null {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let isCurrent = true;
    if (!name) return setUri(null);
    loadPicture(name)
      .catch(() => null)
      .then((loaded) => {
        if (isCurrent) setUri(loaded);
      });
    return () => {
      isCurrent = false;
    };
  }, [name]);
  return uri;
}

function OwnPicture({ params }: { params: OwnPictureParams }) {
  const { colors } = useTheme();
  const uri = usePicture(params.picture);
  if (!uri) return null;
  return (
    <>
      <Image
        testID="own-picture"
        source={{ uri }}
        style={FILL}
        resizeMode="cover"
        // Android decodes a photo at screen size instead of in full.
        resizeMethod="resize"
        blurRadius={BLUR_RADIUS[params.blur]}
      />
      <View testID="own-picture-dim" style={[FILL, { backgroundColor: colors.background, opacity: dimFor(colors, params.dim) }]} />
    </>
  );
}

function Preview({ params }: { params?: OwnPictureParams }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const uri = usePicture(params?.picture);
  if (uri) return <Image source={{ uri }} style={FILL} resizeMode="cover" resizeMethod="resize" />;
  return (
    <View style={styles.ownPicturePlaceholder}>
      <Icon name="image-outline" size={28} color={colors.accentText} />
    </View>
  );
}

function ParamsPanel({ params, onChange }: { params: OwnPictureParams; onChange: (params: OwnPictureParams) => void }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const control = (name: "dim" | "blur") => (
    <View>
      <Text style={styles.label}>{translate(`background.own.${name}`)}</Text>
      <Segmented
        id={`own-picture-${name}`}
        label={translate(`background.own.${name}`)}
        options={LEVELS.map((value) => [value, translate(`background.own.${name}Level.${value}`)] as const)}
        value={params[name]}
        onPick={(level) => onChange({ ...params, [name]: level })}
      />
    </View>
  );
  return (
    <>
      {control("dim")}
      {control("blur")}
    </>
  );
}

/** Asks for a picture and keeps it in place of the previous one; null if none was picked. */
async function pickParams(previous: OwnPictureParams | null): Promise<OwnPictureParams | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: "image/*" });
  const asset = result.assets?.[0];
  if (!asset) return null;
  const picture = await storePicture(asset.uri);
  if (previous) await deletePicture(previous.picture);
  return { dim: previous?.dim ?? "low", blur: previous?.blur ?? "low", picture };
}

const definition: BackgroundDefinition<OwnPictureParams> = {
  id: OWN_PICTURE_ID,
  labelKey: "background.own.name",
  component: OwnPicture,
  Preview,
  ParamsPanel,
  pickParams,
  defaultParams: { picture: "", dim: "low", blur: "low" },
};

// Widened for the registry, see registry.web.tsx.
export const ownPictureDefinition = definition as unknown as BackgroundDefinition;
