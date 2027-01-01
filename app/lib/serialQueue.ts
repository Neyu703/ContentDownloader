/** Runs the changes handed to it one after another; a failure rejects for its own caller only. */
export function createSerialQueue(): (change: () => Promise<void>) => Promise<void> {
  let pending: Promise<unknown> = Promise.resolve();
  return (change) => {
    const result = pending.then(change);
    pending = result.catch(() => {});
    return result;
  };
}
