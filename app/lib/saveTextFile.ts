import { cacheDirectory, writeAsStringAsync } from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

/** Native: writes the text into the cache and hands it to the share sheet. */
export async function saveTextFile(filename: string, text: string): Promise<void> {
  const uri = `${cacheDirectory}${filename}`;
  await writeAsStringAsync(uri, text);
  await Sharing.shareAsync(uri, { mimeType: "application/json", dialogTitle: filename });
}
