import { MAX_PARALLEL_DOWNLOADS, withDownloadSlot } from "../../server/downloadSlots.js";

interface Deferred {
  promise: Promise<string>;
  resolve: (value: string) => void;
  reject: (err: Error) => void;
}

function deferred(): Deferred {
  let resolve!: (value: string) => void;
  let reject!: (err: Error) => void;
  const promise = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("withDownloadSlot", () => {
  it("runs two tasks at once and starts the rest first-in, first-out as slots free up", async () => {
    expect(MAX_PARALLEL_DOWNLOADS).toBe(2);
    const started: number[] = [];
    const tasks = [deferred(), deferred(), deferred(), deferred()];
    const results = tasks.map((task, index) =>
      withDownloadSlot(() => {
        started.push(index);
        return task.promise;
      })
    );
    await flush();
    expect(started).toEqual([0, 1]);

    tasks[1].resolve("b");
    await flush();
    expect(started).toEqual([0, 1, 2]);

    // A failed task frees its slot too, and still rejects for its own caller.
    tasks[0].reject(new Error("boom"));
    await expect(results[0]).rejects.toThrow("boom");
    await flush();
    expect(started).toEqual([0, 1, 2, 3]);

    tasks[2].resolve("c");
    tasks[3].resolve("d");
    await expect(Promise.all(results.slice(1))).resolves.toEqual(["b", "c", "d"]);
  });

  it("frees the slots again once everything has finished", async () => {
    const started: number[] = [];
    await Promise.all(
      [0, 1].map((index) =>
        withDownloadSlot(async () => {
          started.push(index);
          return "done";
        })
      )
    );
    expect(started).toEqual([0, 1]);
  });
});
