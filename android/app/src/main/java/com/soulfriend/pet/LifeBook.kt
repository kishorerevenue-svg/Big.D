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
        val list = try { JSONArray(eventsFile(ctx).readText()).let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) } } } catch (e: Exception) { emptyList() }
        if (list.any { it.optString("id").isBlank() }) { list.forEach { if (it.optString("id").isBlank()) it.put("id", newId()) }; save(ctx, list) }
        list
    }
    private fun newId() = java.util.UUID.randomUUID().toString().replace("-", "").take(8)
    private fun save(ctx: Context, list: List<JSONObject>) {
        val sorted = list.sortedWith(compareBy({ it.optString("date").ifBlank { "0" } }, { it.optLong("saved") }))
        try { eventsFile(ctx).writeText(JSONArray(sorted).toString()) } catch (e: Exception) { }
    }

    /** the kinds, so office work and family life can be seen apart */
    val KINDS = listOf("family" to "👪 కుటుంబం", "work" to "🏢 ఆఫీస్", "travel" to "🧳 ప్రయాణం", "health" to "🩺 ఆరోగ్యం", "money" to "💰 డబ్బు",
        "study" to "📚 చదువు", "home" to "🏠 ఇల్లు", "social" to "🎉 ఫంక్షన్లు", "other" to "📌 ఇతర")
    val KINDS_EN = mapOf("family" to "👪 Family", "work" to "🏢 Work", "travel" to "🧳 Travel", "health" to "🩺 Health", "money" to "💰 Money",
        "study" to "📚 Study", "home" to "🏠 Home", "social" to "🎉 Functions", "other" to "📌 Other")

    /** a change made by hand (the timeline page) */
    fun update(ctx: Context, e: JSONObject) = synchronized(lock) {
        val all = events(ctx).toMutableList(); val i = all.indexOfFirst { it.optString("id") == e.optString("id") }
        if (i >= 0) all[i] = e else all.add(e.put("id", e.optString("id").ifBlank { newId() }).put("saved", System.currentTimeMillis()))
        save(ctx, all)
    }

    private fun key(o: JSONObject) = o.optString("date") + "|" + o.optString("title").lowercase().replace(Regex("[^\\p{L}\\p{M}\\p{N}]+"), "")

    /**
     * new events from the brain. One with the [id] of an event already here is a CORRECTION ("no, it was the 3rd"):
     * it replaces that event (its photos stay); {"id", "remove": true} forgets one; a same-day, same-title event is
     * filled in; the rest are added.
     */
    fun addEvents(ctx: Context, arr: JSONArray?) {
        if (arr == null || arr.length() == 0) return
        synchronized(lock) {
            val all = events(ctx).toMutableList()
            for (i in 0 until arr.length()) {
                val e = arr.optJSONObject(i) ?: continue
                val id = e.optString("id")
                val byId = if (id.isNotBlank()) all.indexOfFirst { it.optString("id") == id } else -1
                if (e.optBoolean("remove")) { if (byId >= 0) all.removeAt(byId); continue }
                if (e.optString("title").isBlank()) continue
                if (byId >= 0) { val old = all[byId]; for (f in listOf("date", "title", "where", "who", "what", "why", "next", "kind")) if (e.optString(f).isNotBlank()) old.put(f, e.optString(f)); old.put("fixed", System.currentTimeMillis()); continue }
                val k = key(e); val old = all.firstOrNull { key(it) == k }
                if (old == null) all.add(e.put("id", if (id.isNotBlank() && all.none { it.optString("id") == id }) id else newId()).put("saved", System.currentTimeMillis()))
                else for (f in listOf("where", "who", "what", "why", "next", "kind")) if (e.optString(f).length > old.optString(f).length) old.put(f, e.optString(f))
            }
            save(ctx, all)
        }
    }

    fun forget(ctx: Context, e: JSONObject) = synchronized(lock) {
        val id = e.optString("id"); val left = events(ctx).filter { it.optString("id") != id }
        save(ctx, left); try { photoDir(ctx, id).deleteRecursively() } catch (x: Exception) { }
    }

    /** for the memory brain: the events it may correct (the newest, and the ones the new talks speak about), with ids */
    fun forTidy(ctx: Context, talk: String): String {
        val q = words(talk); val evs = events(ctx)
        val pick = (evs.takeLast(25) + evs.filter { e -> score(q, e.optString("title") + " " + e.optString("where") + " " + e.optString("who")) >= 2 }.take(25)).distinct()
        return pick.joinToString("\n") { "[" + it.optString("id") + "] " + line(it).take(300) }.take(7000)
    }

    /** every event in one short line each, so the brain can match by meaning ("that hill trip" = Araku) */
    private fun index(ctx: Context): String = events(ctx).joinToString("\n") { e ->
        e.optString("date").ifBlank { "—" } + " · " + e.optString("kind") + " · " + e.optString("title") + (e.optString("where").takeIf { it.isNotBlank() }?.let { " · $it" } ?: "")
    }.takeLast(3500)

    // ---------------- photos of an event ----------------
    fun photoDir(ctx: Context, id: String) = File(ctx.filesDir, "life_photos/" + id.replace(Regex("[^A-Za-z0-9]"), ""))
    fun photos(ctx: Context, id: String): List<File> = photoDir(ctx, id).listFiles()?.filter { it.name.endsWith(".jpg") }?.sortedBy { it.name } ?: emptyList()
    /** a picture they chose, kept small (1280 px) with the event */
    fun addPhoto(ctx: Context, id: String, uri: android.net.Uri): Boolean = try {
        val o = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
        ctx.contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, o) }
        var sample = 1; while (maxOf(o.outWidth, o.outHeight) / sample > 1600) sample *= 2
        val bmp = ctx.contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample }) }
        if (bmp == null) false else {
            val sc = minOf(1f, 1280f / maxOf(bmp.width, bmp.height)); val small = if (sc < 1f) android.graphics.Bitmap.createScaledBitmap(bmp, (bmp.width * sc).toInt(), (bmp.height * sc).toInt(), true) else bmp
            val d = photoDir(ctx, id).apply { mkdirs() }
            File(d, "${System.currentTimeMillis()}.jpg").outputStream().use { small.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, it) }; true
        }
    } catch (e: Exception) { false }
    /** the pictures the phone took on that day (only when Habit may see the gallery) */
    fun dayPhotos(ctx: Context, date: String, max: Int = 12): List<android.net.Uri> = try {
        if (!AutoCards.allowed(ctx)) emptyList() else {
            val d = LocalDate.parse(date); val z = java.time.ZoneId.systemDefault()
            val from = d.atStartOfDay(z).toInstant().toEpochMilli(); val to = d.plusDays(1).atStartOfDay(z).toInstant().toEpochMilli()
            val base = android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI; val out = ArrayList<android.net.Uri>()
            ctx.contentResolver.query(base, arrayOf(android.provider.MediaStore.Images.Media._ID), "${android.provider.MediaStore.Images.Media.DATE_TAKEN} >= ? AND ${android.provider.MediaStore.Images.Media.DATE_TAKEN} < ?",
                arrayOf(from.toString(), to.toString()), "${android.provider.MediaStore.Images.Media.DATE_TAKEN} ASC")?.use { c ->
                while (c.moveToNext() && out.size < max) out.add(android.content.ContentUris.withAppendedId(base, c.getLong(0)))
            }
            out
        }
    } catch (e: Exception) { emptyList() }

    // ---------------- 📖 the year book (a PDF of the year's timeline, with a picture for each event that has one) ----------------
    fun yearBook(ctx: Context, year: Int, te: Boolean): File? = try {
        val evs = events(ctx).filter { it.optString("date").startsWith("$year-") }
        val pdf = android.graphics.pdf.PdfDocument(); val W = 595; val H = 842; val M = 48
        var pageNo = 0; var page: android.graphics.pdf.PdfDocument.Page? = null; var y = 0f
        val title = android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { textSize = 22f; isFakeBoldText = true; color = android.graphics.Color.rgb(20, 60, 90) }
        val head = android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { textSize = 16f; isFakeBoldText = true; color = android.graphics.Color.rgb(30, 100, 110) }
        val body = android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { textSize = 11.5f; color = android.graphics.Color.rgb(30, 30, 30) }
        fun newPage() { page?.let { pdf.finishPage(it) }; pageNo++; page = pdf.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(W, H, pageNo).create()); y = M.toFloat() }
        fun write(text: String, p: android.text.TextPaint, gap: Float = 6f) {
            val l = android.text.StaticLayout.Builder.obtain(text, 0, text.length, p, W - 2 * M).setLineSpacing(2f, 1.1f).build()
            if (y + l.height > H - M) newPage()
            page!!.canvas.save(); page!!.canvas.translate(M.toFloat(), y); l.draw(page!!.canvas); page!!.canvas.restore(); y += l.height + gap
        }
        newPage()
        write(if (te) "📖 $year — మా జీవిత కాలక్రమం" else "📖 $year — our life timeline", title, 4f)
        write((if (te) "Habit AI · ${evs.size} సంఘటనలు" else "Habit AI · ${evs.size} events"), body, 18f)
        var month = ""
        evs.forEach { e ->
            val m = e.optString("date").take(7)
            if (m != month) { month = m; y += 6f; write(try { java.time.YearMonth.parse(m).format(java.time.format.DateTimeFormatter.ofPattern("MMMM yyyy", if (te) java.util.Locale("te") else java.util.Locale.ENGLISH)) } catch (x: Exception) { m }, head) }
            write("• " + e.optString("date").drop(8) + "  " + e.optString("title") +
                listOf("where" to "📍 ", "who" to "👥 ", "what" to "", "why" to (if (te) "ఎందుకు: " else "why: "), "next" to (if (te) "తర్వాత: " else "next: "))
                    .mapNotNull { (k, l) -> e.optString(k).takeIf { it.isNotBlank() }?.let { "\n   $l$it" } }.joinToString(""), body, 4f)
            photos(ctx, e.optString("id")).firstOrNull()?.let { f ->
                val b = android.graphics.BitmapFactory.decodeFile(f.absolutePath, android.graphics.BitmapFactory.Options().apply { inSampleSize = 2 })
                if (b != null) { val h = 150f; val w = h * b.width / b.height; if (y + h > H - M) newPage()
                    page!!.canvas.drawBitmap(b, null, android.graphics.RectF(M + 14f, y, M + 14f + w.coerceAtMost((W - 2 * M - 14).toFloat()), y + h), null); y += h + 8f }
            }
            y += 6f
        }
        page?.let { pdf.finishPage(it) }
        val out = File(ShareFiles.dir(ctx), "Habit-life-$year.pdf"); out.outputStream().use { pdf.writeTo(it) }; pdf.close(); out
    } catch (e: Exception) { null }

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
        append(" · ").append(e.optString("title")); e.optString("kind").takeIf { it.isNotBlank() }?.let { append(" [").append(it).append("]") }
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
        val idx = if (past || evHit.size < 2) index(ctx) else ""
        if (evHit.isEmpty() && tHit.isEmpty() && idx.isBlank()) return ""
        val sb = StringBuilder()
        evHit.sortedBy { it.optString("date") }.forEach { sb.append(line(it).take(600)).append('\n') }
        tHit.forEach { o ->
            val d = o.optString("at").take(10)
            sb.append("💬 ").append(o.optString("at")).append(ago(d).takeIf { it.isNotBlank() }?.let { " ($it)" } ?: "")
                .append(o.optString("who").takeIf { it.isNotBlank() }?.let { " ($it)" } ?: "")
                .append(" — said: ").append(o.optString("q").take(300)).append(" / Habit: ").append(o.optString("a").take(400)).append('\n')
        }
        if (idx.isNotBlank()) sb.append("\nALL EVENTS on the timeline (short, one per line — match by meaning, e.g. 'that hill trip' may be Araku):\n").append(idx).append('\n')
        return sb.toString().take(9500)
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
