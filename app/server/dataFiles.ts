import fs from "node:fs";
import path from "node:path";

/** Where something the server remembers is kept. */
export const dataFile = (name: string): string => path.join(process.cwd(), "data", name);

/** Writes one of them, creating the folder first. */
export function writeDataFile(file: string, text: string, options: fs.WriteFileOptions): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, options);
}
