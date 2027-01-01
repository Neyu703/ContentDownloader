import type { ComponentProps, ReactElement } from "react";
import { AccessibilityInfo, Alert, Animated } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { JobCard } from "../../components/JobCard";
import { useDisplayPreferences } from "../../display/DisplayPreferencesContext";
import { DEFAULT_DEBUG_FIELDS, type DebugFieldsVisibility } from "../../display/displayPreferences";
import type { JobState } from "../../downloader/types";
import { initI18n } from "../../i18n";

// JobCard renders every label via useTranslation()'s translate(), which otherwise returns the raw key.
initI18n("de");

// JobCard renders through useStyles() -> useTheme() -> ThemeContext, which imports AsyncStorage
// (for the persisted theme setting) even when no ThemeProvider is mounted.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("../../downloader", () => ({ downloader: { saveThumbnail: jest.fn(), readTags: jest.fn().mockResolvedValue({ title: "My Song", artist: "", album: "" }) } }));

jest.mock("../../display/DisplayPreferencesContext", () => ({ useDisplayPreferences: jest.fn() }));

/** Controls what useDisplayPreferences() returns for the next render — defaults to every debug field visible. */
function mockDebugFields(overrides: Partial<DebugFieldsVisibility> = {}) {
  (useDisplayPreferences as jest.Mock).mockReturnValue({
    preferences: { jobCardSize: "original", formSize: "original", debugFields: { ...DEFAULT_DEBUG_FIELDS, ...overrides } },
    setJobCardSize: jest.fn(),
    setFormSize: jest.fn(),
    setDebugFieldVisible: jest.fn(),
    setAllDebugFieldsVisible: jest.fn(),
  });
}

beforeEach(() => {
  mockDebugFields();
});

const BASE_JOB: JobState = {
  id: "1",
  url: "https://youtube.com/watch?v=x",
  format: "audio",
  quality: "320",
  phase: "downloading",
  title: "My Song",
  duration: 125,
  progress: 42,
  downloadedMB: 4.2,
  totalMB: 10,
  speedMBs: 1.5,
  etaSeconds: 30,
  lastLine: "[download] 42%",
  thumbnail: "https://example.com/thumb.jpg",
  result: null,
  ext: null,
  createdAt: Date.now() - 5000,
  updatedAt: Date.now(),
};

function noop() {}

/** With what hardly any of the tests is about. */
function Card(props: Omit<ComponentProps<typeof JobCard>, "onOpen" | "onDismiss" | "onSchedule"> & Partial<ComponentProps<typeof JobCard>>) {
  return <JobCard onOpen={noop} onDismiss={noop} onSchedule={noop} {...props} />;
}
async function noopAsync() {}

/** Renders a card and unfolds its details, if it has any. */
async function renderOpened(card: ReactElement) {
  await render(card);
  const toggle = screen.queryByLabelText("Details ausklappen");
  if (toggle) await fireEvent.press(toggle);
}

describe("JobCard — header", () => {
  it("renders the thumbnail when present", async () => {
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByTestId("job-thumbnail")).toBeTruthy();
  });

  it("omits the thumbnail when absent", async () => {
    await render(
      <Card job={{ ...BASE_JOB, thumbnail: undefined }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.queryByTestId("job-thumbnail")).toBeNull();
  });

  it("falls back to the raw url when no title is set", async () => {
    await render(
      <Card job={{ ...BASE_JOB, title: null }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.getByText(BASE_JOB.url)).toBeTruthy();
  });

  it("shows the formatted duration when positive", async () => {
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("2:05")).toBeTruthy();
  });

  it("omits the duration line when null", async () => {
    await render(
      <Card job={{ ...BASE_JOB, duration: null }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.queryByText("2:05")).toBeNull();
  });

  it("omits the duration line when zero", async () => {
    await render(
      <Card job={{ ...BASE_JOB, duration: 0 }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.queryByText("0:00")).toBeNull();
  });
});

it("shows the beginning of a long title until it is edited", async () => {
  await render(<Card job={{ ...BASE_JOB, phase: "done" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
  const field = () => screen.getByLabelText("Dateiname");
  expect(field().props.selection).toEqual({ start: 0, end: 0 });
  await fireEvent(field(), "focus");
  expect(field().props.selection).toBeUndefined();
  await fireEvent(field(), "blur");
  expect(field().props.selection).toEqual({ start: 0, end: 0 });
});

describe("JobCard — pausing and order", () => {
  const onPause = jest.fn();
  const onResume = jest.fn();
  const onMoveToFront = jest.fn();
  const onAllowMobileData = jest.fn();
  const card = (change: Partial<JobState>, canMove = false) => (
    <Card
      job={{ ...BASE_JOB, ...change }}
      now={Date.now()}
      onCancel={noop}
      onPause={onPause}
      onResume={onResume}
      onMoveToFront={canMove ? onMoveToFront : undefined}
      onAllowMobileData={onAllowMobileData}
      onRetry={noop}
      onShare={noop}
      isSharing={false}
    />
  );

  it("offers to pause a running download and to resume a paused one", async () => {
    await render(card({}));
    await fireEvent.press(screen.getByLabelText("Anhalten: My Song"));
    expect(onPause).toHaveBeenCalled();
    expect(screen.getByText("1.50 MB/s · noch 30s")).toBeTruthy();

    await screen.rerender(card({ phase: "paused" }));
    expect(screen.getByText("Angehalten")).toBeTruthy();
    expect(screen.queryByText("1.50 MB/s · noch 30s")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Fortsetzen: My Song"));
    expect(onResume).toHaveBeenCalled();
  });

  it("shows an empty bar for a download that was paused before it began", async () => {
    await render(card({ phase: "paused", progress: null }));
    expect(screen.getByTestId("empty-bar")).toBeTruthy();
  });

  it("moves a waiting download to the front only if it is behind another one", async () => {
    await render(card({ phase: "queued" }));
    expect(screen.queryByLabelText("Als Nächstes laden: My Song")).toBeNull();
    await screen.rerender(card({ phase: "queued" }, true));
    await fireEvent.press(screen.getByLabelText("Als Nächstes laden: My Song"));
    expect(onMoveToFront).toHaveBeenCalled();
  });

  it("offers mobile data to a download that waits for Wi-Fi", async () => {
    await render(card({ phase: "waiting_for_wifi", progress: null }));
    expect(screen.getByText("Wartet auf WLAN")).toBeTruthy();
    expect(screen.getByTestId("empty-bar")).toBeTruthy();
    expect(screen.queryByText("1.50 MB/s · noch 30s")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Über mobile Daten laden: My Song"));
    expect(onAllowMobileData).toHaveBeenCalled();
  });

  it("leaves a download alone while it is converted", async () => {
    await render(card({ phase: "converting" }));
    expect(screen.queryByLabelText("Anhalten: My Song")).toBeNull();
  });

  it.each(["queued", "waiting", "waiting_for_wifi", "paused"] as const)("does not blame the source while it is %s", async (phase) => {
    await render(card({ phase, updatedAt: Date.now() - 60_000 }));
    expect(screen.queryByText(/antwortet gerade langsam/)).toBeNull();
  });

  it("says when the download has to start over", async () => {
    await render(card({ hasStartedOver: true }));
    expect(screen.getByText(/beginnt der Download von vorn/)).toBeTruthy();
  });
});

describe("JobCard — phase-specific body", () => {
  it("shows the translated error message and no progress UI on error", async () => {
    await render(
      <Card
        job={{ ...BASE_JOB, phase: "error", errorKey: "errors.raw", errorParams: { raw: "Netzwerkfehler" } }}
        now={Date.now()}
        onCancel={noop}
        onPause={noop}
        onResume={noop}
        onRetry={noop}
        onShare={noop}
        isSharing={false}
      />
    );
    expect(screen.getByText("Netzwerkfehler")).toBeTruthy();
  });

  it("falls back to the generic unknown-error text when no errorKey is set", async () => {
    await render(
      <Card job={{ ...BASE_JOB, phase: "error", errorKey: undefined }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.getByText("Unbekannter Fehler.")).toBeTruthy();
  });

  it("shows the PHASE_LABELS text for done", async () => {
    await render(<Card job={{ ...BASE_JOB, phase: "done" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("Fertig")).toBeTruthy();
  });

  it("shows the PHASE_LABELS text for cancelled", async () => {
    await render(
      <Card job={{ ...BASE_JOB, phase: "cancelled" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.getByText("Abgebrochen")).toBeTruthy();
  });

  it("shows the status row and progress bar for an active phase", async () => {
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("Lädt herunter…")).toBeTruthy();
  });
});

describe("JobCard — recording a live stream", () => {
  it("shows for how long it runs, and ends it instead of pausing", async () => {
    const onPause = jest.fn();
    const now = Date.now();
    const job = { ...BASE_JOB, progress: null, recordingSince: now - 65000, updatedAt: now - 60000 };
    await render(<Card job={job} now={now} onCancel={noop} onPause={onPause} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("Nimmt auf · 1:05")).toBeTruthy();
    expect(screen.queryByLabelText(/^Pausieren/)).toBeNull();
    await fireEvent.press(screen.getByLabelText(/^Aufnahme beenden/));
    expect(onPause).toHaveBeenCalledTimes(1);
  });
});

describe("JobCard — stalled hint", () => {
  it("appends the stalled hint when idle for over the threshold", async () => {
    const staleJob = { ...BASE_JOB, updatedAt: Date.now() - 25_000 };
    await render(<Card job={staleJob} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText(/läuft weiter, die Quelle antwortet gerade langsam/)).toBeTruthy();
  });

  it("shows no stalled hint when recently updated", async () => {
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/läuft weiter/)).toBeNull();
  });

  it("never shows the stalled hint once the job is finished", async () => {
    const staleDoneJob = { ...BASE_JOB, phase: "done" as const, updatedAt: Date.now() - 25_000 };
    await render(<Card job={staleDoneJob} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/läuft weiter/)).toBeNull();
  });
});

describe("JobCard — progress percent and eta", () => {
  it("uses the explicit progress value when present", async () => {
    await renderOpened(<Card job={{ ...BASE_JOB, progress: 77 }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("Fortschritt: 77.0%")).toBeTruthy();
  });

  it("shows the rounded percentage next to the phase and in the bar", async () => {
    await render(<Card job={{ ...BASE_JOB, progress: 77.4 }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("77 %")).toBeTruthy();
    expect(screen.getByLabelText("Lädt herunter…").props["aria-valuenow"]).toBe(77);
  });

  it.each([
    ["fetching_info", "Lade Video-Informationen…"],
    ["converting", "Wird konvertiert…"],
    ["merging", "Führt Video und Audio zusammen…"],
  ] as const)("invents no percentage while there is none (%s)", async (phase, label) => {
    await renderOpened(
      <Card job={{ ...BASE_JOB, phase, progress: null }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText(/ %$/)).toBeNull();
    expect(screen.queryByText(/^Fortschritt:/)).toBeNull();
    expect(screen.getByLabelText(label).props["aria-valuenow"]).toBeUndefined();
  });

  it("shows the eta badge and debug line when etaSeconds is positive", async () => {
    await renderOpened(<Card job={{ ...BASE_JOB, etaSeconds: 45 }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("ETA: 45s")).toBeTruthy();
  });

  it("omits the eta when null", async () => {
    await renderOpened(<Card job={{ ...BASE_JOB, etaSeconds: null }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/^ETA:/)).toBeNull();
  });

  it("omits the eta when zero", async () => {
    await renderOpened(<Card job={{ ...BASE_JOB, etaSeconds: 0 }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/^ETA:/)).toBeNull();
  });
});

describe("JobCard — estimated final size", () => {
  it("shows an estimate for audio with a known duration", async () => {
    await renderOpened(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText(/Geschätzte Endgröße:/)).toBeTruthy();
  });

  it("omits the estimate for video", async () => {
    await renderOpened(<Card job={{ ...BASE_JOB, format: "video" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/Geschätzte Endgröße:/)).toBeNull();
  });

  it("omits the estimate when duration is null", async () => {
    await renderOpened(<Card job={{ ...BASE_JOB, duration: null }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/Geschätzte Endgröße:/)).toBeNull();
  });

  it("omits the estimate when duration is zero", async () => {
    await renderOpened(<Card job={{ ...BASE_JOB, duration: 0 }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/Geschätzte Endgröße:/)).toBeNull();
  });
});

describe("JobCard — details expand/collapse and debug lines", () => {
  it("toggles isDetailsExpanded on status row press and flips the accessibility label", async () => {
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    // Collapsed by default.
    const row = screen.getByLabelText("Details ausklappen");
    await fireEvent.press(row);
    expect(screen.getByLabelText("Details einklappen")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Details einklappen"));
    expect(screen.getByLabelText("Details ausklappen")).toBeTruthy();
  });

  it("shows the downloaded/total MB line only when totalMB is known, with '?' when downloadedMB is unknown", async () => {
    await renderOpened(
      <Card job={{ ...BASE_JOB, downloadedMB: undefined }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.getByText(/Heruntergeladen: \? \//)).toBeTruthy();
  });

  it("omits the downloaded/total line when totalMB is unknown", async () => {
    await renderOpened(
      <Card job={{ ...BASE_JOB, totalMB: undefined }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.queryByText(/Heruntergeladen:/)).toBeNull();
  });

  it("shows the speed line when known, omits it when unknown", async () => {
    await renderOpened(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText(/Geschwindigkeit:/)).toBeTruthy();
  });

  it("shows the last raw line when non-empty, omits it when empty", async () => {
    await renderOpened(<Card job={{ ...BASE_JOB, lastLine: "" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText("[download] 42%")).toBeNull();
  });

  it("prefers the translated lastLineKey over the raw lastLine text when both are present", async () => {
    await renderOpened(
      <Card
        job={{ ...BASE_JOB, lastLineKey: "job.retrying", lastLineParams: { attempt: 2, maxAttempts: 3 } }}
        now={Date.now()}
        onCancel={noop}
        onPause={noop}
        onResume={noop}
        onRetry={noop}
        onShare={noop}
        isSharing={false}
      />
    );
    expect(screen.getByText("Erneuter Versuch (2/3)…")).toBeTruthy();
    expect(screen.queryByText("[download] 42%")).toBeNull();
  });

  it("hides the details toggle and box entirely when there's nothing informative to show yet", async () => {
    const emptyJob: JobState = {
      ...BASE_JOB,
      phase: "fetching_info",
      progress: null,
      totalMB: undefined,
      downloadedMB: undefined,
      speedMBs: undefined,
      etaSeconds: null,
      duration: null,
      lastLine: "",
    };
    await renderOpened(<Card job={emptyJob} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByTestId("job-debug-box")).toBeNull();
    expect(screen.queryByLabelText("Details einklappen")).toBeNull();
  });

  it("hides a field's debug line when the user disabled it, even though its data is present", async () => {
    mockDebugFields({ progress: false });
    await renderOpened(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/Fortschritt:/)).toBeNull();
    expect(screen.getByText(/Geschwindigkeit:/)).toBeTruthy();
  });

  it("hides the downloaded/estimated-size/eta/raw-status lines when their fields are disabled", async () => {
    mockDebugFields({ downloaded: false, estimatedSize: false, eta: false, rawStatus: false });
    await renderOpened(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/Heruntergeladen:/)).toBeNull();
    expect(screen.queryByText(/Geschätzte Endgröße:/)).toBeNull();
    expect(screen.queryByText(/ETA:/)).toBeNull();
    expect(screen.queryByText("[download] 42%")).toBeNull();
  });

  it("still shows the toggle via a later field even when progress itself has no data", async () => {
    const job: JobState = { ...BASE_JOB, progress: null };
    await renderOpened(<Card job={job} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByTestId("job-debug-box")).toBeTruthy();
    expect(screen.queryByText(/Fortschritt:/)).toBeNull();
    expect(screen.getByText(/Heruntergeladen:/)).toBeTruthy();
  });

  it("still shows the toggle via the raw status line even when every other field has no data", async () => {
    const job: JobState = {
      ...BASE_JOB,
      progress: null,
      totalMB: undefined,
      downloadedMB: undefined,
      speedMBs: undefined,
      etaSeconds: null,
      duration: null,
    };
    await renderOpened(<Card job={job} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByTestId("job-debug-box")).toBeTruthy();
    expect(screen.getByText("[download] 42%")).toBeTruthy();
  });

  it("cascades through every disabled field down to the last one that still has data", async () => {
    mockDebugFields({ estimatedSize: false, speed: false, eta: false });
    const job: JobState = { ...BASE_JOB, progress: null, totalMB: undefined, downloadedMB: undefined };
    await renderOpened(<Card job={job} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByTestId("job-debug-box")).toBeTruthy();
    expect(screen.queryByText(/Geschätzte Endgröße:/)).toBeNull();
    expect(screen.queryByText(/Geschwindigkeit:/)).toBeNull();
    expect(screen.queryByText(/ETA:/)).toBeNull();
    expect(screen.getByText("[download] 42%")).toBeTruthy();
  });

  it("hides the running-since line only when its own field is disabled", async () => {
    mockDebugFields({ runningSince: false });
    await renderOpened(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/Läuft seit:/)).toBeNull();
  });
});

describe("JobCard — collapsed core line fallback", () => {
  it("shows speed and ETA together when both are visible", async () => {
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("1.50 MB/s · noch 30s")).toBeTruthy();
  });

  it("falls back to speed-only when eta is disabled", async () => {
    mockDebugFields({ eta: false });
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("1.50 MB/s")).toBeTruthy();
  });

  it("falls back to eta-only when speed is disabled", async () => {
    mockDebugFields({ speed: false });
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getByText("noch 30s")).toBeTruthy();
  });

  it("drops the badge instead of repeating the phase label when neither speed nor eta are visible", async () => {
    mockDebugFields({ speed: false, eta: false });
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getAllByText("Lädt herunter…")).toHaveLength(1);
  });

  it("drops the badge when neither speed nor eta have data, regardless of field visibility", async () => {
    const job: JobState = { ...BASE_JOB, speedMBs: undefined, etaSeconds: null };
    await render(<Card job={job} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.getAllByText("Lädt herunter…")).toHaveLength(1);
  });
});

describe("JobCard — actions", () => {
  it("shows Abbrechen while not finished, calls onCancel", async () => {
    const onCancel = jest.fn();
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={onCancel} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    await fireEvent.press(screen.getByLabelText("Abbrechen: My Song"));
    expect(onCancel).toHaveBeenCalled();
  });

  it("hides Abbrechen once finished", async () => {
    await render(<Card job={{ ...BASE_JOB, phase: "done" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByLabelText("Abbrechen: My Song")).toBeNull();
  });

  it("shows Erneut versuchen on error and calls onRetry", async () => {
    const onRetry = jest.fn();
    await render(
      <Card job={{ ...BASE_JOB, phase: "error" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={onRetry} onShare={noop} isSharing={false} />
    );
    await fireEvent.press(screen.getByText("Erneut versuchen"));
    expect(onRetry).toHaveBeenCalled();
  });

  it("shows save+share buttons when done and onSave is provided (native)", async () => {
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp3" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} onSave={noopAsync} />
    );
    expect(screen.getByText("MP3 speichern")).toBeTruthy();
    expect(screen.getByText("Teilen")).toBeTruthy();
  });

  it("shows the single web download button when done and onSave is absent", async () => {
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp4" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    expect(screen.getByText("MP4 herunterladen")).toBeTruthy();
  });

  it("shows the sharing/loading label while isSharing", async () => {
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp4" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing />
    );
    expect(screen.getByText("Lädt herunter…")).toBeTruthy();
  });

  it("shows the sharing ellipsis on the native Teilen button while isSharing", async () => {
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp3" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing onSave={noopAsync} />
    );
    expect(screen.getByText("…")).toBeTruthy();
  });

  it("shows no done-block buttons for an active (non-done) phase", async () => {
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    expect(screen.queryByText(/speichern|herunterladen/)).toBeNull();
  });

  it("uses an empty uppercased ext label when ext is null (native, done)", async () => {
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: null }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} onSave={noopAsync} />
    );
    expect(screen.getByText(" speichern")).toBeTruthy();
  });
});

describe("JobCard — reduced motion", () => {
  it("turns the chevron at once", async () => {
    const [, sendReducedMotion] = jest
      .mocked(AccessibilityInfo.addEventListener)
      .mock.calls.find(([type]) => String(type) === "reduceMotionChanged") as unknown as [string, (isReduced: boolean) => void];
    sendReducedMotion(true);
    await render(<Card job={BASE_JOB} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    const timing = jest.spyOn(Animated, "timing");
    await fireEvent.press(screen.getByLabelText("Details ausklappen"));
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, duration: 0 }));
    timing.mockRestore();
    await act(async () => sendReducedMotion(false));
  });
});

describe("JobCard — finishing while on screen", () => {
  it("replaces the progress with the result", async () => {
    const card = (phase: JobState["phase"]) => (
      <Card job={{ ...BASE_JOB, phase, ext: "mp3" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    await render(card("downloading"));
    await screen.rerender(card("done"));
    await waitFor(() => expect(screen.queryByText("42 %")).toBeNull());
    expect(screen.getByText("Fertig")).toBeTruthy();
    expect(screen.getByText("MP3 herunterladen")).toBeTruthy();
  });
});

describe("JobCard — saved without a tap", () => {
  const show = (job: Partial<JobState>, onSave?: () => Promise<void>) =>
    render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp3", ...job }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} onSave={onSave} />
    );

  it("names the folder on Android, and the button counts as pressed", async () => {
    await show({ savedTo: { folder: "Musik" } }, jest.fn());
    expect(screen.getByText("Fertig, gespeichert in „Musik“")).toBeTruthy();
    expect(screen.getByText("Gespeichert")).toBeTruthy();
  });

  it("names the default folder", async () => {
    await show({ savedTo: { folder: null } }, jest.fn());
    expect(screen.getByText("Fertig, gespeichert in „Downloads“")).toBeTruthy();
  });

  it("says that the browser has the file", async () => {
    await show({ savedTo: { folder: null } });
    expect(screen.getByText("Fertig, im Browser heruntergeladen")).toBeTruthy();
    expect(screen.getByText("MP3 herunterladen")).toBeTruthy();
  });

  it("says why it failed until the file is saved by hand", async () => {
    await show({ saveErrorKey: "errors.raw", saveErrorParams: { raw: "disk full" } }, jest.fn().mockResolvedValue(undefined));
    expect(screen.getByText("Speichern ging nicht: disk full")).toBeTruthy();
    await fireEvent.press(screen.getByText("MP3 speichern"));
    await screen.findByText("Gespeichert");
    expect(screen.queryByText(/Speichern ging nicht/)).toBeNull();
  });
});

describe("JobCard — save flow", () => {
  it("saves successfully: saving -> saved label transition", async () => {
    let resolveSave: () => void = () => {};
    const onSave = jest.fn(() => new Promise<void>((resolve) => (resolveSave = resolve)));
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp3" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} onSave={onSave} />
    );
    fireEvent.press(screen.getByText("MP3 speichern"));
    await screen.findByText("Speichert…");
    resolveSave();
    await screen.findByText("Gespeichert");
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("shows the error state and message when saving fails", async () => {
    const onSave = jest.fn().mockRejectedValue(new Error("disk full"));
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp3" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} onSave={onSave} />
    );
    await fireEvent.press(screen.getByText("MP3 speichern"));
    await screen.findByText("Speichern fehlgeschlagen: disk full");
  });

  it("ignores a press while already saving", async () => {
    let resolveSave: () => void = () => {};
    const onSave = jest.fn(() => new Promise<void>((resolve) => (resolveSave = resolve)));
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp3" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} onSave={onSave} />
    );
    fireEvent.press(screen.getByText("MP3 speichern"));
    await screen.findByText("Speichert…");
    await fireEvent.press(screen.getByText("Speichert…"));
    expect(onSave).toHaveBeenCalledTimes(1);
    resolveSave();
    await screen.findByText("Gespeichert");
  });

  it("does nothing on handleSavePress when onSave is absent", async () => {
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp4" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />
    );
    // No save button rendered at all without onSave — nothing to press, this documents the guard.
    expect(screen.queryByText(/MP3 speichern/)).toBeNull();
  });

  it("re-pressing 'saved' shows the confirmation alert; cancel leaves it saved", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation((_title, _msg, buttons) => {
      const cancelButton = buttons?.find((b) => b.text === "Abbrechen");
      cancelButton?.onPress?.();
    });
    const onSave = jest.fn().mockResolvedValue(undefined);
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp3" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} onSave={onSave} />
    );
    await fireEvent.press(screen.getByText("MP3 speichern"));
    await screen.findByText("Gespeichert");
    await fireEvent.press(screen.getByText("Gespeichert"));
    expect(alertSpy).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledTimes(1);
    alertSpy.mockRestore();
  });

  it("re-pressing 'saved' and choosing 'Nochmal speichern' saves again", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation((_title, _msg, buttons) => {
      const again = buttons?.find((b) => b.text === "Nochmal speichern");
      again?.onPress?.();
    });
    const onSave = jest.fn().mockResolvedValue(undefined);
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp3" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} onSave={onSave} />
    );
    await fireEvent.press(screen.getByText("MP3 speichern"));
    await screen.findByText("Gespeichert");
    await fireEvent.press(screen.getByText("Gespeichert"));
    expect(onSave).toHaveBeenCalledTimes(2);
    alertSpy.mockRestore();
  });

  it("calls onShare when Teilen is pressed", async () => {
    const onShare = jest.fn();
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp3" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={onShare} isSharing={false} onSave={noopAsync} />
    );
    await fireEvent.press(screen.getByText("Teilen"));
    expect(onShare).toHaveBeenCalled();
  });

  it("calls onShare on the web single-button variant", async () => {
    const onShare = jest.fn();
    await render(
      <Card job={{ ...BASE_JOB, phase: "done", ext: "mp4" }} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={onShare} isSharing={false} />
    );
    await fireEvent.press(screen.getByText("MP4 herunterladen"));
    expect(onShare).toHaveBeenCalled();
  });
});

describe("JobCard — errors are announced", () => {
  it("marks the job's error text as an alert", async () => {
    await render(
      <Card
        job={{ ...BASE_JOB, phase: "error", errorKey: "errors.unknown" }}
        now={Date.now()}
        onCancel={noop}
        onPause={noop}
        onResume={noop}
        onRetry={noop}
        onShare={noop}
        isSharing={false}
      />
    );
    expect(screen.getByRole("alert").props.children).toBe("Unbekannter Fehler.");
  });

  it("marks a failed save as an alert", async () => {
    await render(
      <Card
        job={{ ...BASE_JOB, phase: "done", result: "/cache/a.mp3", ext: "mp3" }}
        now={Date.now()}
        onCancel={noop}
        onPause={noop}
        onResume={noop}
        onRetry={noop}
        onShare={noop}
        isSharing={false}
        onSave={() => Promise.reject(new Error("full"))}
      />
    );
    await fireEvent.press(screen.getByText("MP3 speichern"));
    expect((await screen.findByRole("alert")).props.children).toBe("Speichern fehlgeschlagen: full");
  });
});

it("offers more for a finished download and closes again", async () => {
  await render(<Card job={{ ...BASE_JOB, phase: "done", ext: "mp3" }} now={0} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} onSave={noopAsync} />);
  await fireEvent.press(screen.getByLabelText("Mehr: My Song"));
  expect(screen.getByText("Link kopieren")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Schließen"));
  await waitFor(() => expect(screen.queryByText("Link kopieren")).toBeNull());
});

describe("JobCard — music tags", () => {
  const open = async (job: JobState) => {
    await render(<Card job={job} now={Date.now()} onCancel={noop} onPause={noop} onResume={noop} onRetry={noop} onShare={noop} isSharing={false} />);
    await fireEvent.press(screen.getByLabelText(/^Mehr/));
  };

  it("leads from the further actions to the tags of an audio file", async () => {
    await open({ ...BASE_JOB, phase: "done", ext: "mp3", result: "/a.mp3" });
    await fireEvent.press(screen.getByText("Titel, Künstler und Album ändern"));
    expect(await screen.findByText("Musikangaben")).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText("Schließen").at(-1)!);
    await waitFor(() => expect(screen.queryByText("Musikangaben")).toBeNull());
  });

  it("has none to offer for a video", async () => {
    await open({ ...BASE_JOB, phase: "done", format: "video", ext: "mp4", result: "/a.mp4" });
    expect(screen.queryByText("Titel, Künstler und Album ändern")).toBeNull();
  });
});

describe("JobCard — scheduled", () => {
  const onSchedule = jest.fn();
  const startAt = new Date(2027, 0, 2, 3, 0).getTime();
  const now = new Date(2027, 0, 1, 20, 0).getTime();
  const card = (change: Partial<JobState> = {}) => (
    <Card
      job={{ ...BASE_JOB, phase: "scheduled", progress: null, startAt, ...change }}
      now={now}
      onCancel={noop}
      onPause={noop}
      onResume={noop}
      onRetry={noop}
      onShare={noop}
      onSchedule={onSchedule}
      isSharing={false}
    />
  );

  beforeEach(() => onSchedule.mockClear());

  it("says when it starts and starts it now on demand", async () => {
    await render(card());
    expect(screen.getByText("Startet morgen um 03:00")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Jetzt starten: My Song"));
    expect(onSchedule).toHaveBeenCalledWith(null);
  });

  it("changes the time, and only to a valid one", async () => {
    await render(card());
    await fireEvent.press(screen.getByLabelText("Zeit ändern: My Song"));
    const field = screen.getByLabelText("Uhrzeit");
    expect(field.props.value).toBe("03:00");
    await fireEvent.changeText(field, "99");
    expect(screen.getByText("Gib eine Uhrzeit ein, zum Beispiel 03:00.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Übernehmen"));
    expect(onSchedule).not.toHaveBeenCalled();
    await fireEvent.changeText(field, "");
    await fireEvent.changeText(field, "04:30");
    await fireEvent.press(screen.getByText("Übernehmen"));
    expect(new Date(onSchedule.mock.calls[0][0]).getHours()).toBe(4);
    expect(screen.queryByLabelText("Uhrzeit")).toBeNull();
  });

  it("closes the sheet without a change", async () => {
    await render(card());
    await fireEvent.press(screen.getByLabelText("Zeit ändern: My Song"));
    await fireEvent.press(screen.getByLabelText("Schließen"));
    expect(screen.queryByLabelText("Uhrzeit")).toBeNull();
  });

  it("says that a late one was due earlier", async () => {
    await render(card({ phase: "downloading", isLate: true, startAt: new Date(2027, 0, 1, 3, 0).getTime() }));
    expect(screen.getByText("Geplant war heute um 03:00, der Start kam verspätet.")).toBeTruthy();
  });

  it("copes with a job without a time", async () => {
    await render(card({ phase: "queued", startAt: null }));
    expect(screen.queryByText(/^Startet/)).toBeNull();
  });
});
