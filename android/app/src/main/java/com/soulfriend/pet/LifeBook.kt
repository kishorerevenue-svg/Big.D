package com.soulfriend.pet

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * 📅 The life book (18 Dec, the owner: "only the last words? It must know everything we ever talked about, so later —
 * when did we go on that tour, why, what did we do there — it can tell it back; people forget dates and incidents").
 *
 * - Every talk with Habit, from every place (the pet, the power-button bar, chat, letters, programs…), is kept on this
 *   phone for good — not only the newest 300 that the diary keeps for the memory list.
 * - From the talks the brain writes a TIMELINE of events: date, what, where, who, why and what was planned next
 *   (trips, visits, functions, purchases, hospital and office visits, court or exam dates, payments, promises…).
 * - Every question carries the events and earlier talks that match it (with their dates), so Habit can answer
 *   "when did we go to Araku and why?" or "what did I decide about the loan?" from what was really said.
 * Nothing here leaves the phone except the few matching lines that go with a question (and the memory backup, only
 * when they turned it on).
 */
object LifeBook {
    private fun book(ctx: Context) = File(ctx.filesDir, "lifebook.jsonl")
    private fun eventsFile(ctx: Context) = File(ctx.filesDir, "life_events.json")
    private val lock = Any()

    /** one talk, for good */
    fun add(ctx: Context, t: Long, at: String, who: String, q: String, a: String) {
        if (q.isBlank()) return
        synchronized(lock) {
            seed(ctx)
            try { book(ctx).appendText(JSONObject().put("t", t).put("at", at).put("who", who).put("q", q.take(1500)).put("a", a.take(2500)).toString() + "\n") } catch (e: Exception) { }
        }
    }

    /** the first time: the talks the diary already has start the book */
    private fun seed(ctx: Context) {
        val f = book(ctx); if (f.exists()) return
        val d = try { JSONArray(Store(ctx).diary) } catch (e: Exception) { JSONArray() }
        val sb = StringBuilder()
        for (i in 0 until d.length()) d.optJSONObject(i)?.let { sb.append(it.toString()).append('\n') }
        try { f.writeText(sb.toString()) } catch (e: Exception) { }
    }

    fun talks(ctx: Context): List<JSONObject> = synchronized(lock) {
        seed(ctx)
        try { book(ctx).readLines().mapNotNull { l -> try { JSONObject(l) } catch (e: Exception) { null } } } catch (e: Exception) { emptyList() }
    }

    fun events(ctx: Context): List<JSONObject> = synchronized(lock) {
        try { JSONArray(eventsFile(ctx).readText()).let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) } } } catch (e: Exception) { emptyList() }
    }

    private fun key(o: JSONObject) = o.optString("date") + "|" + o.optString("title").lowercase().replace(Regex("[^\\p{L}\\p{M}\\p{N}]+"), "")

    /** new events from the brain: a same-day, same-title event is updated (filled in), others are added */
    fun addEvents(ctx: Context, arr: JSONArray?) {
        if (arr == null || arr.length() == 0) return
        synchronized(lock) {
            val all = events(ctx).toMutableList()
            for (i in 0 until arr.length()) {
                val e = arr.optJSONObject(i) ?: continue
                if (e.optString("title").isBlank()) continue
                val k = key(e); val old = all.firstOrNull { key(it) == k }
                if (old == null) all.add(e.put("saved", System.currentTimeMillis()))
                else for (f in listOf("where", "who", "what", "why", "next")) if (e.optString(f).length > old.optString(f).length) old.put(f, e.optString(f))
            }
            val sorted = all.sortedWith(compareBy({ it.optString("date").ifBlank { "0" } }, { it.optLong("saved") }))
            try { eventsFile(ctx).writeText(JSONArray(sorted).toString()) } catch (e: Exception) { }
        }
    }

    fun forget(ctx: Context, e: JSONObject) = synchronized(lock) {
        val k = key(e); val left = events(ctx).filter { key(it) != k }
        try { eventsFile(ctx).writeText(JSONArray(left).toString()) } catch (x: Exception) { }
    }

    // ---------------- finding what fits a question ----------------
    private val STOP = setOf("the", "and", "what", "when", "where", "did", "was", "were", "is", "are", "you", "me", "my", "we", "our", "to", "of", "in", "on", "for", "a", "an", "it",
        "habit", "హ్యాబిట్", "హాబిట్", "ఏంటి", "ఎప్పుడు", "ఎక్కడ", "ఎందుకు", "నేను", "మనం", "మేము", "నువ్వు", "నాకు", "చెప్పు", "చెప్పండి", "అది", "ఇది", "ఆ", "ఈ", "ఒక", "కూడా", "గురించి", "ఉంది", "ఏమి", "ఏం")
    private val PAST = Regex("ఎప్పుడు|గుర్తుందా|గుర్తు ఉందా|గుర్తుంది|అప్పుడు|ముందు|మొన్న|నిన్న|పోయిన|గతంలో|ఆ రోజు|వెళ్ళాం|వెళ్లాం|వెళ్ళాము|చేశాం|చేసాం|చేశాను|చేసాను|మాట్లాడాం|అన్నాను|చెప్పాను|\\b(when did|remember|last time|earlier|before|ago|yesterday|last (week|month|year)|what did (i|we)|did (i|we))\\b", RegexOption.IGNORE_CASE)
    private fun words(s: String) = Regex("[\\p{L}\\p{M}\\p{N}]+").findAll(s.lowercase()).map { it.value }.filter { it.length >= 2 && it !in STOP }.toSet()
    /** Telugu words change at the end (టూర్‌కి, టూర్‌లో): the same start of 3+ letters counts */
    private fun near(a: String, b: String): Boolean {
        if (a == b) return true
        val n = minOf(a.length, b.length); if (n < 3) return false
        return a.startsWith(b) || b.startsWith(a) || (n >= 4 && a.regionMatches(0, b, 0, maxOf(3, n - 2)))
    }
    private fun score(q: Set<String>, text: String): Int { val w = words(text); return q.count { x -> w.any { near(x, it) } } }

    private fun ago(date: String): String = try {
        val d = ChronoUnit.DAYS.between(LocalDate.parse(date), LocalDate.now())
        when { d == 0L -> "today"; d == 1L -> "yesterday"; d > 0 && d < 60 -> "$d days ago"; d >= 60 && d < 730 -> "${d / 30} months ago"; d >= 730 -> "${d / 365} years ago"; d == -1L -> "tomorrow"; else -> "in ${-d} days" }
    } catch (e: Exception) { "" }

    private fun line(e: JSONObject) = buildString {
        val d = e.optString("date"); append("📅 ").append(d.ifBlank { "(date not said)" }); ago(d).takeIf { it.isNotBlank() }?.let { append(" (").append(it).append(")") }
        append(" · ").append(e.optString("title"))
        for ((k, v) in listOf("where" to "where", "who" to "who", "what" to "what", "why" to "why", "next" to "next")) e.optString(k).takeIf { it.isNotBlank() }?.let { append(" · ").append(v).append(": ").append(it) }
    }

    /** the events and earlier talks that fit [question], with their dates; "" when nothing fits (call off the main thread) */
    fun recall(ctx: Context, question: String): String {
        val q = words(question); val past = PAST.containsMatchIn(question)
        if (q.isEmpty() && !past) return ""
        val evs = events(ctx)
        val need = if (q.size <= 2) 1 else 2
        val evHit = evs.map { it to score(q, listOf("title", "where", "who", "what", "why", "next").joinToString(" ") { k -> it.optString(k) }) }
            .filter { it.second >= need }.sortedByDescending { it.second }.take(8).map { it.first }.toMutableList()
        if (past && evHit.size < 4) evs.takeLast(8).forEach { if (it !in evHit && evHit.size < 10) evHit.add(it) }
        val talks = talks(ctx)
        val recent = System.currentTimeMillis() - 10 * 60_000L     // (the talk going on now is in the conversation already)
        val tHit = talks.filter { it.optLong("t") < recent }.map { it to score(q, it.optString("q") + " " + it.optString("a")) }
            .filter { it.second >= need }.sortedWith(compareByDescending<Pair<JSONObject, Int>> { it.second }.thenByDescending { it.first.optLong("t") }).take(6)
            .map { it.first }.sortedBy { it.optLong("t") }
        if (evHit.isEmpty() && tHit.isEmpty()) return ""
        val sb = StringBuilder()
        evHit.sortedBy { it.optString("date") }.forEach { sb.append(line(it).take(600)).append('\n') }
        tHit.forEach { o ->
            val d = o.optString("at").take(10)
            sb.append("💬 ").append(o.optString("at")).append(ago(d).takeIf { it.isNotBlank() }?.let { " ($it)" } ?: "")
                .append(o.optString("who").takeIf { it.isNotBlank() }?.let { " ($it)" } ?: "")
                .append(" — said: ").append(o.optString("q").take(300)).append(" / Habit: ").append(o.optString("a").take(400)).append('\n')
        }
        return sb.toString().take(6000)
    }

    /** 🔔 what is coming up in the next week (dates, plans left to do) and what happened on this day in earlier years */
    fun soon(ctx: Context): String {
        val today = LocalDate.now(); val sb = StringBuilder()
        events(ctx).forEach { e ->
            val d = try { LocalDate.parse(e.optString("date")) } catch (x: Exception) { return@forEach }
            val days = ChronoUnit.DAYS.between(today, d)
            when {
                days in 0..7 -> sb.append("🔜 ").append(line(e).take(400)).append('\n')
                days < 0 && d.monthValue == today.monthValue && d.dayOfMonth == today.dayOfMonth -> sb.append("🕰 on this day: ").append(line(e).take(400)).append('\n')
                days in -30..-1 && e.optString("next").isNotBlank() -> sb.append("📝 left to do: ").append(line(e).take(400)).append('\n')
            }
        }
        return sb.toString().take(1500)
    }

    /** for the backup: the whole book and timeline as JSON arrays */
    fun bookJson(ctx: Context) = JSONArray().also { a -> talks(ctx).takeLast(6000).forEach { a.put(it) } }
    fun eventsJson(ctx: Context) = JSONArray(events(ctx))
    /** a restored backup joined with what is on this phone (by time for talks, by date+title for events) */
    fun join(ctx: Context, saved: JSONArray?, evs: JSONArray?) {
        addEvents(ctx, evs)
        if (saved == null || saved.length() == 0) return
        synchronized(lock) {
            val have = talks(ctx); val seen = have.map { it.optLong("t") }.toHashSet()
            val all = have.toMutableList(); for (i in 0 until saved.length()) saved.optJSONObject(i)?.let { if (it.optLong("t") !in seen) all.add(it) }
            try { book(ctx).writeText(all.sortedBy { it.optLong("t") }.joinToString("") { it.toString() + "\n" }) } catch (e: Exception) { }
        }
    }

    fun size(ctx: Context): Int = synchronized(lock) { seed(ctx); try { book(ctx).useLines { it.count() } } catch (e: Exception) { 0 } }
}
