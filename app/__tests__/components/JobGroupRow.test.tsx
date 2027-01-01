import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated, Text } from "react-native";
import { JobGroupRow } from "../../components/JobGroupRow";
import type { JobState } from "../../downloader/types";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("../../downloader", () => ({ downloader: {} }));

// What it shows and does is tested with the list, in HomeScreen.test.tsx.
const row = (isOpen: boolean) => (
  <JobGroupRow
    jobs={[{ id: "a", groupId: "g", groupTitle: "Mix", phase: "done" } as JobState]}
    isFirst
    isDismissed={false}
    startsOpen
    isOpen={isOpen}
    onToggle={jest.fn()}
    isSaving={false}
    onSaveAll={jest.fn()}
    onSaveZip={jest.fn()}
    onRetryFailed={jest.fn()}
    onCancel={jest.fn()}
    onDismiss={jest.fn()}
  >
    <Text>Song</Text>
  </JobGroupRow>
);

it("turns its arrow at once with reduced motion", async () => {
  await render(row(false));
  const [, sendReducedMotion] = jest
    .mocked(AccessibilityInfo.addEventListener)
    .mock.calls.find(([type]) => String(type) === "reduceMotionChanged") as unknown as [string, (isReduced: boolean) => void];
  await act(async () => sendReducedMotion(true));
  const timing = jest.spyOn(Animated, "timing");
  await screen.rerender(row(true));
  expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, duration: 0 }));
  await act(async () => sendReducedMotion(false));
});
