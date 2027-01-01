import { useRef, useState } from "react";
import { downloader } from "../downloader";
import { SEARCH_SITES, type PlaylistEntry, type SearchSite } from "../downloader/types";
import { errorText } from "../lib/errorText";

/** Looks for a text on one of the sites that can be searched; `query` is null while the results are closed. */
export function useMediaSearch() {
  const [query, setQuery] = useState<string | null>(null);
  const [site, setSite] = useState<SearchSite>(SEARCH_SITES[0]);
  /** null while the site has not answered. */
  const [results, setResults] = useState<PlaylistEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Only the answer to the last question counts. */
  const latest = useRef(0);

  async function search(nextSite: SearchSite, text: string) {
    const id = ++latest.current;
    setSite(nextSite);
    setQuery(text);
    setResults(null);
    setError(null);
    try {
      const entries = await downloader.search(nextSite, text);
      if (id === latest.current) setResults(entries);
    } catch (err) {
      if (id === latest.current) setError(errorText(err));
    }
  }

  function close() {
    latest.current++;
    setQuery(null);
  }

  return { query, site, results, error, search, close };
}

export type MediaSearch = ReturnType<typeof useMediaSearch>;
