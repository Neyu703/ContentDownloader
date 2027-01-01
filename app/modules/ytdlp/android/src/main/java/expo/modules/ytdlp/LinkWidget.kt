package expo.modules.ytdlp

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews

/** Opens the app with the copied link; mirrored by PASTE_ADDRESS in app/hooks/useWidgetLink.ts. */
private const val PASTE_ADDRESS = "reaper://paste"

/** Below this the label would be cut off after a few letters. */
private const val MIN_WIDTH_WITH_TEXT_DP = 130

/**
 * The home screen widget. Android hides the clipboard from everything but the app in front, so the widget can't
 * start a download itself: it opens the app, which then offers the link like a shared one.
 */
class LinkWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, widgetIds: IntArray) {
        for (id in widgetIds) show(context, manager, id, manager.getAppWidgetOptions(id))
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, widgetId: Int, options: Bundle) =
        show(context, manager, widgetId, options)

    private fun show(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        // Some launchers do not say how wide it is.
        val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH).takeIf { it > 0 } ?: MIN_WIDTH_WITH_TEXT_DP
        val views = RemoteViews(context.packageName, R.layout.widget_link)
        views.setViewVisibility(R.id.widget_text, if (width < MIN_WIDTH_WITH_TEXT_DP) View.GONE else View.VISIBLE)
        context.launchIntent()?.let { launch ->
            // Only an address makes its way to the app's JavaScript, and only with this action.
            launch.setAction(Intent.ACTION_VIEW).setData(Uri.parse(PASTE_ADDRESS)).removeCategory(Intent.CATEGORY_LAUNCHER)
            views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, 0, launch, PENDING_INTENT_FLAGS))
        }
        manager.updateAppWidget(id, views)
    }
}
