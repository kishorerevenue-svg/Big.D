package com.soulfriend.pet

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/**
 * The pet's diary: every talk with the pet is kept on this phone (the newest 300). After a conversation (and at least
 * once a day) the new talks go to the Habit server once, and Claude rewrites the pet's memory list from them: each
 * person and friend, habits, daily routines, schedule, likes, important dates; small talk, news and one-time questions
 * are dropped, and no passwords or ID numbers are kept. The server keeps nothing; the memory and the diary stay here.
 */
object Diary {
    private const val MAX = 300
    @Volatile private var busy = false
    private val WHEN = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")

    /** One talk: what was said ([who]: the person's name when they said it, else the owner) and what the pet answered. */
    fun add(store: Store, who: String, said: String, answer: String) {
        if (said.isBlank()) return
        val a = try { JSONArray(store.diary) } catch (e: Exception) { JSONArray() }
        val now = System.currentTimeMillis(); val at = LocalDateTime.now().format(WHEN)
        a.put(JSONObject().put("t", now).put("at", at)
            .put("who", who.take(40)).put("q", said.take(500)).put("a", Talk.plain(answer).take(500)))
        LifeBook.add(store.ctx, now, at, who.take(40), said, Talk.plain(answer))   // (and for good, in the life book)
        val keep = JSONArray()
        for (i in maxOf(0, a.length() - MAX) until a.length()) keep.put(a.get(i))
        store.diary = keep.toString()
    }

    /** A 👍 or 👎 on an answer: marked on that talk, so the memory learns what they liked (and what kind of jokes made them laugh). */
    fun mark(store: Store, question: String, good: Boolean) {
        val a = try { JSONArray(store.diary) } catch (e: Exception) { return }
        val q = question.trim().take(500)
        for (i in a.length() - 1 downTo maxOf(0, a.length() - 40)) {
            val o = a.optJSONObject(i) ?: continue
            if (o.optString("q").trim() == q || (q.length > 20 && o.optString("q").startsWith(q.take(20)))) {
                o.put("r", if (good) "up" else "down")
                if (o.optLong("t") <= store.diaryTidyAt) o.put("t", System.currentTimeMillis())   // (already in the memory: it goes again, with the mark)
                store.diary = a.toString(); return
            }
        }
    }

    /** The talks that aren't in the memory yet. */
    private fun fresh(store: Store): List<JSONObject> {
        val a = try { JSONArray(store.diary) } catch (e: Exception) { return emptyList() }
        val since = store.diaryTidyAt
        return (0 until a.length()).mapNotNull { a.optJSONObject(it) }.filter { it.optLong("t") > since }
    }

    /**
     * Puts the new talks into the pet's memory (off the main thread). [afterTalk]: a conversation just ended (then a
     * couple of new talks are enough); otherwise once the newest talk is over a day old or there are many.
     */
    fun tidy(ctx: Context, afterTalk: Boolean = false) {
        val store = Store(ctx.applicationContext)
        if (busy || !store.server.startsWith("https://")) return
        val items = fresh(store)
        val day = System.currentTimeMillis() - store.diaryTidyAt > 24 * 3600_000L
        if (items.isEmpty() || !(items.size >= 20 || (afterTalk && items.size >= 2) || day)) { backfill(store); return }
        busy = true
        Thread {
            try {
                val talk = JSONArray(); items.takeLast(80).forEach { talk.put(JSONObject().put("at", it.optString("at")).put("who", it.optString("who")).put("q", it.optString("q")).put("a", it.optString("a")).put("r", it.optString("r"))) }
                val body = JSONObject().put("lang", store.lang).put("memories", JSONArray(store.memories())).put("talk", talk)
                    .put("events", LifeBook.forTidy(store.ctx, items.takeLast(80).joinToString(" ") { it.optString("q") + " " + it.optString("a") }))   // (so "no, it was the 3rd" corrects the right one)
                val c = URL(store.server + "/api/pet/memory").openConnection() as HttpURLConnection
                c.requestMethod = "POST"; c.connectTimeout = 15_000; c.readTimeout = 90_000; c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                c.setRequestProperty("X-Device", store.deviceId)
                c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                val code = c.responseCode
                val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
                c.disconnect()
                if (code in 200..299) {
                    val j = JSONObject(text)
                    val m = j.optJSONArray("memories")
                    if (m != null && j.optBoolean("changed")) store.setMemories((0 until m.length()).map { m.optString(it) })
                    LifeBook.addEvents(store.ctx, j.optJSONArray("events"))   // 📅 the life timeline
                    store.diaryTidyAt = items.last().optLong("t")       // (later talks wait for the next time)
                    if (store.memBackup) backup(store)                  // (only when they turned the backup on)
                }
            } catch (e: Exception) {
            } finally { busy = false }
        }.start()
    }

    /** 📅 the talks from before the timeline existed: a batch at a time, only for the events */
    private fun backfill(store: Store) {
        if (busy || store.lifeBackfillTo >= store.diaryTidyAt) return
        val a = try { JSONArray(store.diary) } catch (e: Exception) { return }
        val old = (0 until a.length()).mapNotNull { a.optJSONObject(it) }.filter { it.optLong("t") > store.lifeBackfillTo && it.optLong("t") <= store.diaryTidyAt }.take(80)
        if (old.isEmpty()) { store.lifeBackfillTo = store.diaryTidyAt; return }
        busy = true
        Thread {
            try {
                val talk = JSONArray(); old.forEach { talk.put(JSONObject().put("at", it.optString("at")).put("who", it.optString("who")).put("q", it.optString("q")).put("a", it.optString("a"))) }
                val body = JSONObject().put("lang", store.lang).put("eventsOnly", true).put("talk", talk)
                    .put("events", LifeBook.forTidy(store.ctx, old.joinToString(" ") { it.optString("q") + " " + it.optString("a") }))
                val c = URL(store.server + "/api/pet/memory").openConnection() as HttpURLConnection
                c.requestMethod = "POST"; c.connectTimeout = 15_000; c.readTimeout = 90_000; c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8"); c.setRequestProperty("X-Device", store.deviceId)
                c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                if (c.responseCode in 200..299) {
                    val j = JSONObject(c.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() })
                    LifeBook.addEvents(store.ctx, j.optJSONArray("events")); store.lifeBackfillTo = old.last().optLong("t")
                }
                c.disconnect()
            } catch (e: Exception) {
            } finally { busy = false }
        }.start()
    }

    // ---------------- the backup (only when the person turns it on) ----------------
    private fun call(store: Store, method: String, body: JSONObject? = null): Pair<Int, JSONObject?> {
        val c = URL(store.server + "/api/memory/backup").openConnection() as HttpURLConnection
        c.requestMethod = method; c.connectTimeout = 15_000; c.readTimeout = 120_000
        c.setRequestProperty("X-Device", store.deviceId)
        if (body != null) { c.doOutput = true; c.setRequestProperty("Content-Type", "application/json; charset=utf-8"); c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) } }
        val code = c.responseCode
        val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
        c.disconnect()
        return code to (try { JSONObject(text) } catch (e: Exception) { null })
    }

    /** Saves the memory and the diary on Habit's server (call off the main thread). Null when it worked, else the reason. */
    fun backup(store: Store): String? = try {
        val (code, j) = call(store, "POST", JSONObject().put("memories", JSONArray(store.memories())).put("diary", try { JSONArray(store.diary) } catch (e: Exception) { JSONArray() })
            .put("events", LifeBook.eventsJson(store.ctx)).put("book", LifeBook.bookJson(store.ctx)))
        if (code in 200..299) { store.memBackupAt = System.currentTimeMillis(); null } else j?.optString("error")?.ifBlank { null } ?: "The backup didn't work now."
    } catch (e: Exception) { "No internet now. It will back up after the next talk." }

    /** Brings the backup back onto this phone (joined with what is here). Null when it worked, else the reason. */
    fun restore(store: Store): String? = try {
        val (code, j) = call(store, "GET")
        if (code !in 200..299 || j == null) j?.optString("error")?.ifBlank { null } ?: "Couldn't get the backup now."
        else if (!j.optBoolean("ok")) "There is no backup for this login yet."
        else {
            val m = j.optJSONArray("memories") ?: JSONArray()
            store.setMemories(store.memories() + (0 until m.length()).map { m.optString(it) })
            val have = try { JSONArray(store.diary) } catch (e: Exception) { JSONArray() }
            val seen = (0 until have.length()).map { have.optJSONObject(it)?.optLong("t") ?: 0L }.toHashSet()
            val all = (0 until have.length()).mapNotNull { have.optJSONObject(it) }.toMutableList()
            j.optJSONArray("diary")?.let { d -> for (i in 0 until d.length()) d.optJSONObject(i)?.let { if (it.optLong("t") !in seen) all.add(it) } }
            val keep = JSONArray(); all.sortedBy { it.optLong("t") }.takeLast(MAX).forEach { keep.put(it) }
            store.diary = keep.toString()
            LifeBook.join(store.ctx, j.optJSONArray("book"), j.optJSONArray("events")); null
        }
    } catch (e: Exception) { "No internet now. Try again in a moment." }

    /** Deletes the backup from Habit's server. Null when it worked. */
    fun deleteBackup(store: Store): String? = try {
        val (code, j) = call(store, "DELETE"); if (code in 200..299) null else j?.optString("error")?.ifBlank { null } ?: "Couldn't delete it now."
    } catch (e: Exception) { "No internet now. Try again in a moment." }

    /** How many talks the diary keeps now (for the pet page). */
    fun size(store: Store): Int = try { JSONArray(store.diary).length() } catch (e: Exception) { 0 }
}
