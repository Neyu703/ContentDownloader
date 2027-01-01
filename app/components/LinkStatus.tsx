import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Notice } from "@neyu703/react-lib/native";
import { SEARCH_SITES, type SearchSite } from "../downloader/types";
import type { LinkCheck } from "../lib/links";
import { useStyles } from "../styles/useStyles";

/** What the field holds: a link to a known site, one to a site that can only be tried, or words to search for. */
export function LinkStatus({
  check,
  isSiteAccepted,
  onAcceptSite,
  onSearch,
}: {
  check: LinkCheck;
  isSiteAccepted: boolean;
  onAcceptSite: () => void;
  onSearch: (site: SearchSite) => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const { platformId, site, kind } = check;

  if (platformId) {
    const key = { channel: "home.urlChannelDetected", playlist: "home.urlPlaylistDetected", videoInPlaylist: "home.urlVideoInPlaylist", video: "home.urlRecognizedPlatform" } as const;
    return <Notice tone="ok">{translate(key[kind], { platform: translate(`platforms.${platformId}`) })}</Notice>;
  }
  if (site) {
    return isSiteAccepted ? (
      <Notice tone="info">{translate("home.siteTried", { site })}</Notice>
    ) : (
      <Notice tone="info" action={{ label: translate("home.trySite"), onClick: onAcceptSite }}>
        {translate("home.siteUntested", { site })}
      </Notice>
    );
  }
  return (
    <>
      <Notice tone="info">{translate("home.notALink")}</Notice>
      <View style={styles.searchActions}>
        {SEARCH_SITES.map((id) => (
          <Button
            key={id}
            icon="search"
            aria-label={translate("home.searchOn", { site: translate(`platforms.${id}`) })}
            onClick={() => onSearch(id)}
          >
            {translate(`platforms.${id}`)}
          </Button>
        ))}
      </View>
    </>
  );
}
