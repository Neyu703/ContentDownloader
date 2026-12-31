import http from "node:http";
import { app, wifiApp } from "./app.js";
import { getServerKey } from "./auth.js";
import { startDownloadSweeps } from "./downloadFiles.js";
import { updateYtDlp, checkEnvironment, startPeriodicYtDlpUpdates } from "./environment.js";
import { startWifiAccess } from "./wifi/access.js";

const PORT = Number(process.env.PORT ?? 3001);
const { HOST } = process.env;

http.createServer(app).listen(PORT, HOST || "127.0.0.1", () => {
  console.log(`Server läuft auf http://localhost:${PORT}`);
  if (getServerKey()) console.log("Server-Schlüssel aktiv (SERVER_KEY).");
  else if (HOST) console.log("WARNUNG: Ohne SERVER_KEY kann jeder, der diesen Port erreicht, den Server benutzen (siehe README).");
  updateYtDlp().then(checkEnvironment);
  startPeriodicYtDlpUpdates();
  startDownloadSweeps();
});

if (!HOST) {
  // Some programs try only the first address of "localhost", which can be this one. Not every computer has it.
  http.createServer(app).on("error", () => {}).listen(PORT, "::1");
  void startWifiAccess(wifiApp, PORT);
}
