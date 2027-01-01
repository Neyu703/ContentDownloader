package expo.modules.ytdlp.platforms

/** Enough to find the right one, few enough to come quickly. */
private const val RESULT_COUNT = 20

/** yt-dlp lists the results of a search like a playlist. Mirrors server/platforms/search.ts. */
fun searchOn(site: String, query: String): PlaylistCapablePlatform =
    if (site == "soundcloud") SoundCloud("scsearch$RESULT_COUNT:$query") else YouTube("ytsearch$RESULT_COUNT:$query")
