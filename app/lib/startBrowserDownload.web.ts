const FRAME_LIFETIME_MS = 60_000;

/**
 * Has the browser download `url`, which has to answer with an attachment. A hidden frame per file,
 * because a second navigation of the page itself would cancel the first when two finish together.
 */
export function startBrowserDownload(url: string): void {
  const frame = document.createElement("iframe");
  frame.style.display = "none";
  frame.src = url;
  document.body.appendChild(frame);
  setTimeout(() => frame.remove(), FRAME_LIFETIME_MS);
}
