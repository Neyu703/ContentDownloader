package expo.modules.ytdlp

import androidx.core.content.FileProvider

/** A class of its own: two providers of the same class in one app would be merged into one. */
class DownloadFileProvider : FileProvider()
