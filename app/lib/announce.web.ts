/** Long enough to be read, short enough not to be found later on. */
const MESSAGE_LIFETIME_MS = 10_000;

let region: HTMLElement | null = null;

/** It has to be there before its first message, or screen readers miss that one. */
export function prepareAnnouncements(): void {
  if (region) return;
  region = document.createElement("div");
  region.setAttribute("aria-live", "polite");
  region.setAttribute("aria-relevant", "additions");
  // Out of sight, but not hidden from screen readers.
  region.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  document.body.appendChild(region);
}

/** Has the screen reader say something that changed out of its sight. react-native-web leaves this out. */
export function announce(text: string): void {
  prepareAnnouncements();
  const message = document.createElement("p");
  message.textContent = text;
  region!.appendChild(message);
  setTimeout(() => message.remove(), MESSAGE_LIFETIME_MS);
}
