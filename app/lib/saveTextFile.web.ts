import { saveBlob } from "./saveBlob.web";

/** Web: downloads the text as a file. */
export async function saveTextFile(filename: string, text: string, mimeType = "application/json"): Promise<void> {
  saveBlob(filename, new Blob([text], { type: mimeType }));
}
