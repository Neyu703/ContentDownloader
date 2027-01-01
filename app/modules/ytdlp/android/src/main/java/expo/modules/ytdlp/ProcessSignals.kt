package expo.modules.ytdlp

import android.os.Process
import java.io.File

/** Like Ctrl+C in a terminal: yt-dlp and ffmpeg finish the recording of a live stream as if it had ended. */
internal const val INTERRUPT = 2
internal const val KILL = 9

/** Lists the processes, of which an app only sees its own; replaced in tests. */
internal var processFolder = File("/proc")

internal var sendSignal: (processId: Int, signal: Int) -> Unit = Process::sendSignal

/** Reaches yt-dlp and its ffmpeg. Every file they write is named after the download, and so their command lines name it too. */
internal fun signalProcessesOf(jobId: String, signal: Int) {
    processFolder.listFiles().orEmpty()
        .filter { folder -> runCatching { jobId in File(folder, "cmdline").readText() }.getOrDefault(false) }
        .mapNotNull { it.name.toIntOrNull() }
        .forEach { sendSignal(it, signal) }
}
