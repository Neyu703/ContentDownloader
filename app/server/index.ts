import http from "node:http";
import { app, wifiApp } from "./app.js";
import { getServerKey } from "./auth.js";
import { startDownloadSweeps } from "./downloadFiles.js";
import { prepareEngine, startPeriodicYtDlpUpdates } from "./environment.js";
import { continueDownloads } from "./jobs.js";
import { saveJobs, unfinishedJobIds } from "./jobStore.js";
import { log } from "./log.js";
import { startSubscriptionChecks } from "./subscriptions.js";
import { startWifiAccess } from "./wifi/access.js";
import { stopAllProcesses } from "./ytdlpProcess.js";

const PORT = Number(process.env.PORT ?? 3001);
const { HOST } = process.env;

http.createServer(app).listen(PORT, HOST || "127.0.0.1", () => {
  log.info("server.start", `Server läuft auf http://localhost:${PORT}`, { node: process.version, platform: process.platform });
  if (getServerKey()) log.info("server.key", "Server-Schlüssel aktiv (SERVER_KEY).");
  else if (HOST) log.warn("server.key", "Ohne SERVER_KEY kann jeder, der diesen Port erreicht, den Server benutzen (siehe README).");
  // Only now: a second server that finds the port taken must not touch the downloads of the first.
  continueDownloads();
  void prepareEngine();
  startPeriodicYtDlpUpdates();
  startDownloadSweeps(unfinishedJobIds);
  startSubscriptionChecks();
});

// Noted down before Node ends the process as it would anyway.
process.on("uncaughtExceptionMonitor", (error) => log.error("server.crash", error.message, { stack: error.stack }));

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => {
    stopAllProcesses();
    // At once, or the downloads that were just stopped would count as failed.
    saveJobs();
    log.info("server.stop", "Server beendet", { signal });
    process.exit(0);
  });
}

if (!HOST) {
  // Some programs try only the first address of "localhost", which can be this one. Not every computer has it.
  http.createServer(app).on("error", () => {}).listen(PORT, "::1");
  void startWifiAccess(wifiApp, PORT);
}
