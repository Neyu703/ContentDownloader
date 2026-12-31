import http from "node:http";
import app from "./app.js";
import { getServerKey } from "./auth.js";
import { startDownloadSweeps } from "./downloadFiles.js";
import { updateYtDlp, checkEnvironment, startPeriodicYtDlpUpdates } from "./environment.js";

const PORT = process.env.PORT ?? 3001;
http.createServer(app).listen(PORT, () => {
  console.log(`Server läuft auf http://localhost:${PORT}`);
  console.log(
    getServerKey()
      ? "Server-Schlüssel aktiv (SERVER_KEY)."
      : "WARNUNG: Ohne SERVER_KEY kann jeder, der diesen Port erreicht, den Server benutzen (siehe README)."
  );
  updateYtDlp().then(checkEnvironment);
  startPeriodicYtDlpUpdates();
  startDownloadSweeps();
});
