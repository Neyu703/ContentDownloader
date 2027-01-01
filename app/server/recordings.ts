/** The live streams being recorded right now, by the id of their download. */
const recordings = new Map<string, AbortController>();

/** Runs a recording, which `endRecording(id)` can bring to a good end. */
export async function record(id: string, run: (end: AbortSignal) => Promise<void>): Promise<void> {
  const controller = new AbortController();
  recordings.set(id, controller);
  try {
    await run(controller.signal);
  } finally {
    recordings.delete(id);
  }
}

/** Stops a recording but keeps it as the finished download. Returns false if there is none. */
export function endRecording(id: string): boolean {
  const controller = recordings.get(id);
  controller?.abort();
  return controller !== undefined;
}
