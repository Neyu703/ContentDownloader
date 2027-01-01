import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { JobRow, type JobRowActions } from "../../components/JobRow";
import type { JobState } from "../../downloader/types";

const mockCardRendered = jest.fn();
jest.mock("../../components/JobCard", () => ({
  JobCard: (props: { now: number }) => {
    mockCardRendered(props.now);
    return null;
  },
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const actions: JobRowActions = { onCancel: jest.fn(), onPause: jest.fn(), onResume: jest.fn(), onMoveToFront: jest.fn(), onAllowMobileData: jest.fn(), onRetry: jest.fn(), onSchedule: jest.fn(), onShare: jest.fn(), onSave: jest.fn(), onOpen: jest.fn(), onDismiss: jest.fn() };
const job = (phase: JobState["phase"]) => ({ id: "a", phase }) as JobState;
const row = (forJob: JobState, now: number, isSharing = false) => (
  <>
    <Text>{now}</Text>
    <JobRow job={forJob} now={now} isFirst canMoveToFront={false} isDismissed={false} startsOpen isSharing={isSharing} isPreparing={false} canSave={false} actions={actions} />
  </>
);

beforeEach(() => mockCardRendered.mockClear());

it("follows the clock only while the download runs", async () => {
  const running = job("downloading");
  await render(row(running, 1));
  await screen.rerender(row(running, 2));
  expect(mockCardRendered).toHaveBeenLastCalledWith(2);

  const done = job("done");
  await screen.rerender(row(done, 3));
  mockCardRendered.mockClear();
  await screen.rerender(row(done, 4));
  expect(mockCardRendered).not.toHaveBeenCalled();
});

it("renders again when anything else changes", async () => {
  const done = job("done");
  await render(row(done, 1));
  mockCardRendered.mockClear();
  await screen.rerender(row(done, 1, true));
  expect(mockCardRendered).toHaveBeenCalled();
});
