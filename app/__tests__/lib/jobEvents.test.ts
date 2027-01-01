import type { JobState } from "../../downloader/types";
import { findJobEvents } from "../../lib/jobEvents";

const job = (id: string, phase: JobState["phase"], groupId?: string) => ({ id, phase, groupId }) as JobState;

it("takes what is there at first as known", () => {
  expect(findJobEvents(null, [job("a", "downloading"), job("b", "done")])).toEqual({
    progress: new Map([["a", true], ["b", false]]),
    events: [],
  });
});

it("tells when a download starts, ends and is tried again", () => {
  const first = findJobEvents(new Map(), [job("a", "queued"), job("b", "downloading")]);
  expect(first.events).toMatchObject([{ kind: "started", job: { id: "a" }, isPlaylist: false }, { kind: "started", job: { id: "b" } }]);

  const second = findJobEvents(first.progress, [job("a", "done"), job("b", "error")]);
  expect(second.events).toMatchObject([{ kind: "done", done: 1, failed: 0 }, { kind: "failed", done: 0, failed: 1 }]);
  expect(findJobEvents(second.progress, [job("a", "done"), job("b", "error")]).events).toEqual([]);
  expect(findJobEvents(second.progress, [job("b", "queued")]).events).toMatchObject([{ kind: "started" }]);
});

it("counts a playlist once, when its last download has ended", () => {
  const { progress } = findJobEvents(null, [job("a", "downloading", "list"), job("b", "queued", "list")]);
  const half = findJobEvents(progress, [job("a", "error", "list"), job("b", "downloading", "list")]);
  expect(half.events).toEqual([]);
  expect(findJobEvents(half.progress, [job("a", "error", "list"), job("b", "done", "list")]).events).toMatchObject([
    { kind: "failed", isPlaylist: true, done: 1, failed: 1 },
  ]);
});

it("takes the tracks a download was split into as its end", () => {
  const { progress } = findJobEvents(null, [job("whole", "converting")]);
  expect(findJobEvents(progress, [job("1", "done", "whole"), job("2", "done", "whole")]).events).toMatchObject([{ kind: "done", done: 2 }]);
});
