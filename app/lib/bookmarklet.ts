/** A bookmark that opens the web app at `address` with the link of the page it is clicked on. */
export const bookmarkletFor = (address: string): string =>
  `javascript:void open(${JSON.stringify(`${address}#link=`)}+encodeURIComponent(location.href),"reaper")`;

/** Gives a link the bookmark's address. React refuses one like that, as it would be dangerous coming from somewhere else. */
export function setBookmarklet(link: unknown, bookmarklet: string): void {
  (link as Element | null)?.setAttribute("href", bookmarklet);
}
