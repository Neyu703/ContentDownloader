import { spawnForOutput } from "./utils.js";

/** The shorter side of a video file, as qualities name it, or null if ffprobe can't tell. */
export async function readResolution(filePath: string): Promise<number | null> {
  try {
    const size = await spawnForOutput("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", filePath]);
    const shorterSide = Math.min(...size.trim().split(",").slice(0, 2).map(Number));
    return Number.isFinite(shorterSide) && shorterSide > 0 ? shorterSide : null;
  } catch {
    return null;
  }
}
