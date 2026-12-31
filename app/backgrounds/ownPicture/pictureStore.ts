import { copyAsync, deleteAsync, documentDirectory, getInfoAsync } from "expo-file-system/legacy";

const PREFIX = "background-";

/** Native: keeps a copy of the picked picture inside the app, so that it survives restarts. Returns its name. */
export async function storePicture(uri: string): Promise<string> {
  // A new name for every picture: Image would keep showing the old one under the same address.
  const name = `${PREFIX}${Date.now()}`;
  await copyAsync({ from: uri, to: `${documentDirectory}${name}` });
  return name;
}

/** The address to show, or null if the picture is gone. */
export async function loadPicture(name: string): Promise<string | null> {
  const uri = `${documentDirectory}${name}`;
  return (await getInfoAsync(uri)).exists ? uri : null;
}

export async function deletePicture(name: string): Promise<void> {
  await deleteAsync(`${documentDirectory}${name}`, { idempotent: true });
}
