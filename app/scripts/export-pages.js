// Web export for GitHub Pages: served from a subpath, talking to a server on the visitor's computer.
// --clear keeps the inlined EXPO_PUBLIC_ value out of Metro's cache for the other builds.
const { execSync } = require("node:child_process");

execSync("expo export -p web --output-dir dist-pages --clear", {
  stdio: "inherit",
  env: {
    ...process.env,
    EXPO_BASE_URL: "/ContentDownloader/app",
    EXPO_PUBLIC_SERVER_URL: "http://localhost:3001",
  },
});
