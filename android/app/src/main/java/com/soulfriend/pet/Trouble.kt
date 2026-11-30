package com.soulfriend.pet

import android.content.Context
import android.os.Build
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * 🩺 The problem diary: when something goes wrong (the words stayed but no answer came, the microphone didn't open, no reply
 * came), the app sends the server only WHAT KIND of problem it was, with the app version and the phone model, so it can be
 * found and fixed without anyone sending a video. Never the words, the voice, the answer or who it was.
 * At most one note of the same kind a minute, and 40 a day.
 */
object Trouble {
    private val pool = Executors.newSingleThreadExecutor()
    private val last = HashMap<String, Long>()
    private var day = ""; private var sent = 0

    fun note(ctx: Context, kind: String, code: String = "") {
        try {
            val now = System.currentTimeMillis()
            val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date(now))
            synchronized(this) {
                if (day != today) { day = today; sent = 0 }
                if (sent >= 40 || now - (last[kind] ?: 0L) < 60_000) return
                last[kind] = now; sent++
            }
            val store = Store(ctx)
            val ver = try { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: "" } catch (e: Exception) { "" }
            val body = JSONObject().put("kind", kind.take(40)).put("code", code.take(40)).put("version", ver)
                .put("phone", (Build.MANUFACTURER + " " + Build.MODEL).take(40)).put("android", Build.VERSION.SDK_INT).toString()
            val server = store.server
            pool.execute {
                try {
                    val c = URL("$server/api/trouble").openConnection() as HttpURLConnection
                    c.requestMethod = "POST"; c.connectTimeout = 10_000; c.readTimeout = 10_000; c.doOutput = true
                    c.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
                    c.responseCode; c.disconnect()
                } catch (e: Exception) { }
            }
        } catch (e: Exception) { }
    }
}
