import { launch } from "./launcher.js";

void launch(process.argv.slice(2), () => import("./index.js")).then((exitCode) => {
  if (exitCode !== null) process.exit(exitCode);
});
