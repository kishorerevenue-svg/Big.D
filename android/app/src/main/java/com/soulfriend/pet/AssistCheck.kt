package com.soulfriend.pet

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings

/**
 * 📲 (15 Dec, the owner: "if every update changes the setting again, what then?") Some phones take Habit off the power
 * button when the app is updated. Right after an update Habit checks; if it was the assistant and isn't any more, a
 * notification comes: one tap opens the very setting, one more tap picks Habit. Nothing to remember.
 */
object AssistCheck {
    fun isAssistant(ctx: Context): Boolean = try {
        Build.VERSION.SDK_INT >= 29 && ctx.getSystemService(RoleManager::class.java).isRoleHeld(RoleManager.ROLE_ASSISTANT)
    } catch (e: Exception) { false }

    fun afterUpdate(ctx: Context) {
        val store = Store(ctx)
        if (isAssistant(ctx)) { store.wasAssistant = true; return }
        if (!store.wasAssistant || Build.VERSION.SDK_INT < 29) return
        val te = store.lang != "en"
        val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
        if (nm.getNotificationChannel("assist") == null)
            nm.createNotificationChannel(NotificationChannel("assist", "Power button", NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(ctx, 77, Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = android.app.Notification.Builder(ctx, "assist")
            .setSmallIcon(R.drawable.ic_paw)
            .setContentTitle(if (te) "📲 Habit ని పవర్ బటన్‌పై మళ్ళీ పెట్టండి" else "📲 Put Habit back on the power button")
            .setContentText(if (te) "అప్‌డేట్ వల్ల తొలగిపోయింది — నొక్కి › Digital assistant app › Habit AI" else "The update took it off — tap › Digital assistant app › Habit AI")
            .setContentIntent(open).setAutoCancel(true).build()
        try { nm.notify(7701, n) } catch (e: Exception) { }
    }
}
