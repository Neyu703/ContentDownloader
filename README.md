# Reaper

A multi-platform audio/video downloader. Paste a link, pick audio (MP3) or video (MP4), and watch live progress until the file is ready. Supports YouTube, TikTok, Instagram, Twitter/X, SoundCloud, Vimeo, Twitch, Facebook, Reddit, Pinterest and Bandcamp; any other site that yt-dlp knows can be tried.

> Formerly ContentDownloader. Not affiliated with or related to [REAPER](https://www.reaper.fm/), the digital audio workstation by Cockos.

The Android app is the main product. The web version with its own server is maintained alongside it. Both come from a single [Expo](https://expo.dev)/React Native app, backed by two different download engines depending on platform:

- **Android** — downloads run on-device via a custom native module (`app/modules/ytdlp`) that wraps [yt-dlp](https://github.com/yt-dlp/yt-dlp) directly, no server required.
- **Web** — the browser build talks to a plain Node `http` API (`app/server/`, no framework, run via `tsx`) that runs yt-dlp/ffmpeg and streams the finished file back. In production this same process also serves the exported Expo web build, so "web" ships as one process on one port.

Each supported platform is implemented once per side (`app/server/platforms/` in TypeScript, `app/modules/ytdlp/android/.../platforms/` in Kotlin), kept in sync by hand.

## Features

- Paste a link from any supported platform, choose **audio (MP3 up to 320 kbps, or M4A, Opus and FLAC)** or **video (MP4, up to 4K)**; once the preview is there, only what the video really has is offered
- Video preview (thumbnail, title, channel, duration, resolution and expected size) before starting a download
- File names put together from title, channel, date and quality
- Optionally cuts sponsors, intros and outros out of YouTube downloads (asks [SponsorBlock](https://sponsor.ajay.app/), off by default)
- Optionally prefers H.264 and AAC, which TVs and older phones play too, and converts only if a source has neither
- Searches YouTube and SoundCloud when the field holds words instead of a link
- Channels and profiles open as a list with nothing selected, so that you pick what you want
- Playlist links: search the entries, pick single ones, a range or all of them, and leave out what was downloaded before
- Optional for playlists: the number in front of the name and as the track number, and on Android a folder for each playlist
- Links can be collected one after another and are found in the middle of any text
- Android: a link shared to the app offers audio or video right away
- Optionally save every finished file without another tap
- The download list survives closing the app and reloading the page
- Paste multiple links at once (one per line) to queue them as separate jobs
- In the web app, paste (Ctrl+V) or drop a link anywhere in the window
- Live progress: percentage, downloaded/total size, speed, ETA; automatic retry on transient errors
- A failed download says why and what helps, with yt-dlp's own words on request
- Android: save, share or play a finished download from its notification
- Cancel a running job (yt-dlp is stopped and its partial files are removed), clear finished jobs (with undo); edit a finished download's title before saving or sharing
- Two downloads run at once, or one to four if you choose so; the others wait in a queue, and any of them can be moved to the front
- A playlist is one entry with its overall progress, which opens to show the single downloads; save all, cancel the rest or retry the failed ones from there
- Swipe a finished download off the list (with undo)
- Play a finished file right from the list, on Android from the history too
- Android: a link you have copied is offered when you open the app
- Pause a download and resume it later from where it stopped (if the source allows it), on Android from the notification too
- Follow a channel or playlist: new videos are downloaded on their own, checked every six hours (on the web while the server runs; the files are kept in `Downloads/Reaper` on that computer, or where `SUBSCRIPTION_DIR` points)
- Start a download later at a time of day, and change or cancel it until then (on Android the start can be a few minutes late)
- Without a connection a download waits and goes on by itself, instead of failing
- Android: downloads over Wi-Fi only, if you like; they wait for it and go on by themselves, and a single one can still use mobile data
- Android: ended downloads can be deleted on their own after 7, 30 or 90 days (off by default)
- Cancel all downloads at once (with undo) or retry all failed ones
- Web: a finished file can be downloaded again for six hours, until you remove the job
- Web: save a playlist as one ZIP, send a page to Reaper with a bookmark, and install the web app like a program
- Logins for YouTube, Instagram, TikTok, X and others side by side (paste, upload, or drag-and-drop a `cookies.txt`) for age-restricted or login-only posts
- Settings: language (de/en), 18 colour themes in light and dark, sizes, and (Android) the Downloads save folder
- Eight app icon motifs with four variations each, previewed on a light and a dark home screen; on Android the launcher shows the chosen one, in the browser the tab
- Backgrounds: animated ones on the web, still gradients in the theme's colours and a picture of your own on every platform
- History: search, filters, favourites that stay on top, and any entry again in another format
- Backup of history and settings as JSON, without cookies and the server key
- Android: a hint when a new version is out (asks GitHub at most once a day, can be switched off)
- Save only a video's thumbnail
- Android: save the finished file straight to the device's public Downloads folder, or share it
- Error report when something goes wrong: share or save the log on Android, download it from the failed job in the browser
- See which yt-dlp is in use and update it from the settings
- Pick the audio track of videos with several languages
- Presets that choose format, quality and folder with one tap
- Only a part of a video, from one time to another, if you like as a GIF
- Live streams, recorded until you end the recording or the stream ends
- Subtitles inside the video or on their own as an SRT file, generated ones included
- All audio files equally loud, if you like
- Split a mix or album with chapters into numbered tracks; without splitting, the chapters stay in the file as marks
- Correct title, artist and album of a finished audio file, with a suggestion for titles like "Artist - Song"
- See how much space the downloads take, and a warning before one no longer fits
- Downloads that stay out of the history and are not named in notifications
- Android: a home screen widget that opens the app with the copied link
- Statistics about your own downloads, counted on the device only
- Keyboard/screen-reader accessible controls (hover/press feedback, ARIA roles and state); starts and ends of downloads are announced, and Android phones vibrate (can be switched off)
- Tablets in landscape and split screen: form and downloads side by side, and turning keeps what is open

> iOS is not currently supported — the native yt-dlp module only targets Android (see `app/modules/ytdlp/expo-module.config.json`).

## Project structure

```
app/                    Expo React Native app + its own backend (single pnpm workspace package)
  App.tsx               app shell (i18n/theme setup, navigation, changelog modal)
  screens/              HomeScreen (download UI) and SettingsScreen
  navigation/           bottom-tab navigator between the two screens
  downloader/           platform-split downloader abstraction
    index.native.ts       talks to the native yt-dlp module (Android)
    index.web.ts          talks to app/server (web)
  modules/ytdlp/        custom Expo native module wrapping yt-dlp (Android only)
                         platforms/ subfolder mirrors app/server/platforms/ in Kotlin
  settings/             the pages behind the Settings list and the rows they are made of
  motion/               folding, sliding and popping, all following the reduced motion setting
  appIcons/             choice of the app icon (drawings: assets/icon-source/icons.mjs)
  theme/, i18n/         colour palettes and translation (de/en), state + persistence
  backgrounds/          registry.web.tsx (animated + gradients), registry.native.ts (gradients only)
  android/              committed native Android project (Gradle wrapper lives here)
  server/               Node http API used by the web build (own tsconfig, ESM, run via tsx)
    index.ts              entry point
    launcher.ts           starts it as the installed Windows program
    app.ts                routing; also serves server/public/ (exported web build) for non-API GETs
    platforms/            one class per supported platform (YouTube, TikTok, ...)
  windows/              setup for Windows with server, web app, Node.js, yt-dlp and ffmpeg (build.sh, NSIS)
docker-compose.yml      single dev container: backend (tsx watch) + Expo web dev server, hot reload
control-panel.js        local dashboard (http://localhost:4321) to start/stop app + server (Windows dev convenience)
```

This is a pnpm workspace with a single package, `app`.

## Prerequisites

- [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org/) on `PATH` — required by `app/server/` for the web/API build; Android needs neither, it bundles yt-dlp/ffmpeg natively.
- For building/running the Android app: Android SDK + JDK 17+ (e.g. via Android Studio), with `ANDROID_HOME` set. The app uses a custom native module, so it can't run inside Expo Go.

## Setup

```bash
pnpm install
```

## Development

```bash
pnpm dev:server   # starts the backend API on :3001 (tsx watch)
pnpm dev:app      # starts the Expo web dev server on :8081, hot reload
```

Equivalent `make` targets: `make dev-server`, `make dev-app`, or `make dev` to run both. The dev app and dev server are separate processes (CORS-enabled), unlike the merged production build below.

**Docker**: `make docker-up` (`docker compose up --watch`) runs a single dev container with the backend and the Expo web dev server side by side, hot-reloading on host file changes via Compose Watch. Runs attached; `Ctrl+C` stops it. Rebuild the image (`make docker-build`) after pulling changes that weren't synced live.

On Windows, `start.bat` / `stop.bat` launch and stop both dev processes hidden in the background, and `node control-panel.js` (`make control`) serves a small local dashboard at `http://localhost:4321` to start/stop/monitor them — local dev conveniences, not part of the deployable app.

## Use it in the browser

The downloads of the web app run through this repo's server **on your own computer**.

### Windows

Download [Reaper-Setup.exe](https://github.com/Neyu703/Reaper/releases/latest/download/Reaper-Setup.exe) and run it. It brings everything that is needed, asks for no administrator and can start together with Windows. Reaper then opens in your browser; quit it with **Quit Reaper** in the start menu. Reaper says when a newer setup is out; run it to update, settings and downloads stay.

The setup is not signed, so Windows may warn about an unknown publisher: **More info → Run anyway**.

### Everything else

The web app is hosted at <https://neyu703.github.io/Reaper/app/>; GitHub Pages only serves the interface. You need [Git](https://git-scm.com/), [Node.js](https://nodejs.org/), [pnpm](https://pnpm.io/), and [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org/) on `PATH`. On start the server upgrades yt-dlp with `pip3 install --user --upgrade --pre "yt-dlp[default]"`, so Python with `pip3` keeps it current.

```bash
git clone https://github.com/Neyu703/Reaper.git
cd Reaper
pnpm install
pnpm dev:server
```

Leave that running, open the web app and, if it was already open, press **Check again**. The server listens on `http://localhost:3001`; the hosted app uses exactly this address.

YouTube refuses some downloads (HTTP 403) without a token that a browser would send. The script that makes one is optional; it needs Git and Node.js and belongs into your user folder:

```bash
git clone --single-branch --branch 2.0.0 https://github.com/Brainicism/bgutil-ytdlp-pot-provider.git ~/bgutil-ytdlp-pot-provider
cd ~/bgutil-ytdlp-pot-provider/server && npm ci && npx tsc
pip3 install --user bgutil-ytdlp-pot-provider
```

Browser limits:

- **Chrome and Edge** (142 or newer) ask once whether the site may access apps on your device ([Local Network Access](https://developer.chrome.com/blog/local-network-access)). Allow it; if you blocked it, change it in the site settings.
- **Firefox** asks for the same permission ([enabled for all users since Firefox 153](https://www.mozilla.org/en-US/firefox/153.0/releasenotes/)).
- **Safari** treats `http://localhost` as mixed content and blocks it ([WebKit bug 171934](https://bugs.webkit.org/show_bug.cgi?id=171934)).
- A phone cannot use it this way, because `localhost` is the phone itself. On Android, use the APK; for other devices see [below](#use-it-on-your-phone-or-tablet-home-network).

## Use it on your phone or tablet (home network)

By default only the computer itself reaches the server. To open Reaper on other devices at home:

1. Export the web app once, so that the server can hand it out: `pnpm build:web`. Repeat this after an update.
2. Start the server with `pnpm dev:server` and open <http://localhost:3001> on the computer.
3. Switch on **Settings → Advanced → Access on your Wi-Fi → Allow other devices** and scan the QR code with the phone. Or open the shown address and type the code. The server prints both in its terminal too.

How the access is protected:

- It is off until you switch it on, and it only listens on addresses of private networks. Reaper changes neither firewall nor router, so nothing is reachable from the internet.
- Without the code a device gets the empty page and nothing else: no lookups, no downloads, no finished files. Each code works once, and five wrong ones block further tries for a minute.
- A connected device gets a token of its own, which is stored for 180 days as a cookie. You can remove every device under **Connected devices**, which shuts it out at once.
- Connected devices can download, but they can neither read, replace nor delete the stored cookies, nor let in other devices.
- **The connection is not encrypted.** Someone who can read the traffic in your Wi-Fi can also read what is downloaded and copy a device's token. So only use it in a network you trust.

If the page doesn't load on the phone, the computer's firewall is usually blocking the port. Allow Node.js for private networks there.

## Protect the server

`SERVER_KEY` makes other programs and pages on the computer need a key as well:

```powershell
$env:SERVER_KEY = "a-long-random-key"; pnpm dev:server   # PowerShell
```

```bash
SERVER_KEY=a-long-random-key pnpm dev:server            # bash; `docker compose` passes it through too
```

Then enter the same key in the web app under **Settings → Advanced → Server key**; it is stored in that browser only and is not part of any build. Every API request needs it, except `/api/ping` and the download links: a browser opens those itself and can't add a header, and their random id is only handed out to requests that had the key.

With `HOST` (for example `HOST=0.0.0.0` in a container) the server listens on that address for everyone who reaches it. Set `SERVER_KEY` then; the access described above is not available in this case.

## When the server acts up

- **Settings → Advanced → Download engine** shows whether yt-dlp, ffmpeg and the YouTube token are there. `GET /api/status` returns the same as JSON, with the running time, the free space and the number of jobs.
- `app/server/data/server.log` holds one JSON object per line about the server itself: start, updates, failures. At 1 MB it becomes `server.old.log`. Each download has a log of its own in `app/server/logs/`.
- The list of downloads survives a restart (`data/jobs.json`): what was running goes on where yt-dlp can pick it up, and finished files stay available for their six hours.

## Production build ("web")

```bash
make build-server   # typecheck/build the backend -> app/server/dist/
make build-web      # export the Expo web app into app/server/public/
make start-server   # serve API + web UI together on one port
```

There is no hot reload here — this is the actual deployable artifact: one Node process, one port, API and UI together. The Docker container is for development only.

## Building the Android APK

The native Android project (`app/android/`) is committed directly — no `expo prebuild` step needed.

```bash
cd app/android
./gradlew assembleRelease   # or assembleDebug
```

The resulting APK is written to `app/android/app/build/outputs/apk/release/app-release.apk` (or `.../debug/app-debug.apk`). Without `app/android/keystore.properties` (the real release keystore), `assembleRelease` falls back to the committed debug key (`app/android/app/debug.keystore` — the standard, publicly-known Android debug key, not a secret) while keeping the release build type's shrinking/minification. Such a local build stays debuggable and is therefore about 4 MB larger than the official one. The only path that supplies a real release keystore and produces an officially signed APK is the `release-apk.yml` GitHub Actions workflow, triggered on `workflow_dispatch` or when a GitHub Release is published.

The APK only runs on 64-bit ARM phones (`arm64-v8a`). `app/android/app/tools.gradle` packs Python, yt-dlp and ffmpeg into it, and the app unpacks them once after an install or update. The ffmpeg is a build of its own with just the formats the supported platforms deliver; `app/android/ffmpeg/build.sh` rebuilds it. For the emulator, build with `-PreactNativeArchitectures=x86_64`.

## License

MIT, see [LICENSE](LICENSE). Third-party material stays under its own terms, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
