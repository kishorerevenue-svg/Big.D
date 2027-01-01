package com.soulfriend.pet

import android.app.Application
import android.content.Context
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Habit push (Firebase Cloud Messaging): a Habit call rings, and a new chat message shows, while Habit is closed.
 *  - Only when the Habit server has it set up (the owner does it once on the Teach page). The phone then gets the app's
 *    Firebase ids from the server (they aren't secret, but they aren't in the public code either), starts Firebase with
 *    them, and gives the server its push address.
 *  - A push has no words in it (chats and calls stay locked end to end). It only wakes the phone, which then fetches the
 *    locked notes from the Habit server itself: a call rings (CallManager), a message shows its notification (ChatSync).
 */
object Push {
    @Volatile private var started = false
    @Volatile private var busy = false

    /** Starts Firebase with the ids saved last time. At app start too: a push may be what woke the phone. */
    fun init(ctx: Context): Boolean {
        if (started) return true
        val cfg = try { JSONObject(Store(ctx).pushCfg) } catch (e: Exception) { return false }
        return try {
            if (FirebaseApp.getApps(ctx).isEmpty()) FirebaseApp.initializeApp(ctx, FirebaseOptions.Builder()
                .setApplicationId(cfg.getString("appId")).setApiKey(cfg.getString("apiKey"))
                .setProjectId(cfg.getString("projectId")).setGcmSenderId(cfg.getString("senderId")).build())
            started = true
            true
        } catch (e: Exception) { false }
    }

    /**
     * Asks the Habit server (at most every few hours) whether push is set up; if so, starts Firebase and gives the server
     * this phone's push address. Needs Habit Chat to be set up on this phone (that's who the calls are for).
     */
    fun setup(ctx: Context, force: Boolean = false) {
        val app = ctx.applicationContext
        val store = Store(app)
        // (1 Jan) not only for Habit Chat: the pet's own notes (a paper ready, the office desk's morning) need the push too
        if (busy) return
        // not ringing-ready yet: ask again every couple of minutes (the owner may have just set it up); ready: every 6 hours
        val every = if (store.pushTok.isEmpty()) 2 * 60_000L else 6 * 3600_000L
        if (!force && System.currentTimeMillis() - store.pushCheckedAt < every) return
        busy = true
        Thread {
            try {
                store.pushCheckedAt = System.currentTimeMillis()
                val r = ChatSync.api(store, "GET", "/api/push/config?pkg=" + Uri.encode(app.packageName), timeoutMs = 15_000)
                if (r.code == 404) { store.pushCfg = ""; return@Thread }            // not set up on the server (yet)
                if (!r.ok || r.json.optString("appId").isEmpty()) return@Thread
                val cfg = JSONObject().put("appId", r.json.optString("appId")).put("apiKey", r.json.optString("apiKey"))
                    .put("projectId", r.json.optString("projectId")).put("senderId", r.json.optString("senderId")).toString()
                if (store.pushCfg != cfg) { store.pushCfg = cfg; store.pushTok = "" }   // (a changed project starts with the app's next start)
                if (!init(app)) return@Thread
                val tok = Tasks.await(FirebaseMessaging.getInstance().getToken(), 30, TimeUnit.SECONDS)
                if (!tok.isNullOrBlank()) sendToken(app, tok)
            } catch (e: Exception) {
            } finally { busy = false }
        }.start()
    }

    /** Gives the Habit server this phone's push address (when it's new, or once a week). Off the main thread. */
    fun sendToken(ctx: Context, tok: String) {
        val store = Store(ctx)
        if (tok.isBlank()) return
        if (tok == store.pushTok && System.currentTimeMillis() - store.pushSentAt < 7 * 86400_000L) return
        val r = ChatSync.api(store, "POST", "/api/chat/push", JSONObject().put("token", tok).put("pkg", ctx.packageName).toString(), timeoutMs = 15_000)
        if (r.ok) { store.pushTok = tok; store.pushSentAt = System.currentTimeMillis() }
    }

    /** True when this phone can be woken by a push (Firebase started and the server has its address). */
    fun on(ctx: Context): Boolean = started && Store(ctx).pushTok.isNotEmpty()
}

/** Firebase hands Habit a push here (even when Habit was closed): fetch the locked notes and messages from the server. */
class HabitPushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        Push.sendToken(applicationContext, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val app = applicationContext
        // 🔔 (1 Jan) the pet's own note (a paper it wrote for you, the office desk's morning line): the push has no words,
        // the phone fetches its notes with its own device key and shows them
        if (message.data["t"] == "pet") { try { PetNotes.fetchAndShow(app) } catch (e: Exception) { }; return }
        if (!ChatSync.isSetUp(app)) return
        // the push itself has no words: a call rings (CallManager) and a message shows its notification when they arrive
        val store = Store(app)
        try { if (ChatSync.syncOnce(app, store, false)) ChatSync.flushPending(app, store) } catch (e: Exception) { }
    }
}

/** Habit's app: starts Firebase before anything else when Habit push is set up (a push may be what started it). */
class HabitApp : Application() {
    override fun onCreate() {
        super.onCreate()
        try { Push.init(this) } catch (e: Exception) { }
        catchCrashes()
    }

    /** 🩺 When the app crashes, it notes only the KIND of crash and where in Habit's code it happened (e.g.
     *  "NullPointer PetService.kt:1234"), and sends it to the problem diary the next time the app opens, so the junior
     *  programmer and Claude can fix it. Never what was on the screen, typed or said. */
    private fun catchCrashes() {
        val prefs = getSharedPreferences("habit-crash", MODE_PRIVATE)
        prefs.getString("last", null)?.let { sig ->
            prefs.edit().remove("last").apply()
            Trouble.note(this, "crash", sig)
        }
        val before = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            try {
                var root: Throwable = e
                while (root.cause != null && root.cause !== root) root = root.cause!!
                val frame = (root.stackTrace + e.stackTrace).firstOrNull { it.className.startsWith("com.soulfriend.pet") && it.fileName != null }
                val name = root.javaClass.simpleName.removeSuffix("Exception").take(22)
                val sig = name + " " + (frame?.let { "${it.fileName}:${it.lineNumber}" } ?: "?")
                prefs.edit().putString("last", sig.take(40)).commit()
            } catch (x: Throwable) { }
            before?.uncaughtException(t, e)
        }
    }
}


/** 🔔 Habit's own notes for this phone (GET /api/pet/notes): each one a notification; a tap opens its page. */
object PetNotes {
    private const val CHANNEL = "habit-notes"
    fun fetchAndShow(ctx: Context) {
        val store = Store(ctx)
        val server = store.server
        if (!server.startsWith("https://")) return
        val c = java.net.URL("$server/api/pet/notes").openConnection() as java.net.HttpURLConnection
        c.connectTimeout = 10_000; c.readTimeout = 20_000
        c.setRequestProperty("X-Device", store.deviceId)
        val body = try { if (c.responseCode in 200..299) c.inputStream.bufferedReader().readText() else "" } finally { c.disconnect() }
        val notes = org.json.JSONObject(body.ifBlank { "{}" }).optJSONArray("notes") ?: return
        val nm = ctx.getSystemService(android.app.NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(android.app.NotificationChannel(CHANNEL, "Habit's notes (papers ready, office desk)", android.app.NotificationManager.IMPORTANCE_DEFAULT))
        for (i in 0 until notes.length()) {
            val n = notes.optJSONObject(i) ?: continue
            val tab = when (n.optString("open")) { "desk" -> "desk"; "files" -> "files"; else -> "home" }
            val open = android.app.PendingIntent.getActivity(ctx, 7800 + i, android.content.Intent(ctx, MainActivity::class.java).putExtra("tab", tab)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP), android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT)
            val text = n.optString("text")
            val b = android.app.Notification.Builder(ctx, CHANNEL).setSmallIcon(R.drawable.ic_paw).setContentTitle(n.optString("title"))
                .setContentText(text).setStyle(android.app.Notification.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true)
            try { nm.notify(7800 + (n.optString("id").hashCode() and 0xff), b.build()) } catch (e: SecurityException) { }
        }
    }
}
