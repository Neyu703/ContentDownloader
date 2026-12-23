// app.json stays the source of truth. EXPO_BASE_URL is only set by scripts/export-pages.js, which
// serves the web build from a subpath.
module.exports = ({ config }) =>
  process.env.EXPO_BASE_URL
    ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL } }
    : config;
