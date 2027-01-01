package expo.modules.ytdlp

import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.view.textclassifier.TextClassifier

private const val LIKELY = 0.5f

/** Whether the clipboard holds a link, without reading it where Android would tell the user about that. */
object ClipboardHint {
    /** When the text with the link was copied (ms epoch), which tells one copy from the next. Null without a link. */
    fun linkCopiedAt(context: Context): Long? {
        // Older versions do not say when something was copied.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val description = clipboard.primaryClipDescription ?: return null
        val hasLink = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) isClassifiedAsLink(description) else holdsLink(clipboard)
        return if (hasLink) description.timestamp else null
    }

    /** Android has looked at the text itself when it was copied. */
    private fun isClassifiedAsLink(description: ClipDescription): Boolean =
        description.classificationStatus == ClipDescription.CLASSIFICATION_COMPLETE &&
            description.getConfidenceScore(TextClassifier.TYPE_URL) >= LIKELY

    private fun holdsLink(clipboard: ClipboardManager): Boolean =
        clipboard.primaryClip?.getItemAt(0)?.text?.contains(Regex("https?://")) ?: false
}
