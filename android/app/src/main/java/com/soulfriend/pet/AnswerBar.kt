package com.soulfriend.pet

import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.view.Gravity
import android.view.View
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * 🧰 The row under every Habit answer (14 Dec, the owner: "like under your answers: read aloud, copy, like, share — and
 * whatever else should be there, not only the three I name"). One place, so every page that shows an answer gets the
 * same row: 📋 copy · 🔊 listen (Habit's natural voice; the phone's voice when that can't come) · 📤 share · 👍 · 👎 ·
 * 🔄 again · 🔗 sources · ⋯ more (translate, shorter, simpler, more detail, save as a note, remind me, report).
 */
object AnswerBar {
    class Hooks(
        val rated: String = "",                                  // "up" / "down" when already rated
        val rate: ((Boolean) -> Unit)? = null,                    // 👍 / 👎 (null → just a thank-you)
        val ask: ((String) -> Unit)? = null,                      // send a follow-up as the person (again / shorter / …)
        val sources: JSONArray? = null,                           // [{title,url}]
        val question: String = "",
        val where: String = "Chat",
    )

    // ---------- 🔊 one voice for the whole app: tap again to stop ----------
    private var player: MediaPlayer? = null
    private var tts: TextToSpeech? = null
    private var ttsOk = false
    private var playing: String? = null
    private var onStop: (() -> Unit)? = null
    @Volatile private var naturalOff = false
    private val main = Handler(Looper.getMainLooper())

    // (18 Dec, the owner: "after I reopen and press play it starts from the beginning — it should continue") where the
    // voice has got to, so ▶ goes on from the sentence it stopped at, on any page
    private var spoken = ""                 // the cleaned text the parts come from
    private var base0 = 0                   // where in [spoken] this reading started
    private var starts = IntArray(0)        // where each part starts (relative to base0)
    @Volatile private var partNow = 0
    @Volatile private var rangeAt = 0       // the phone's voice: the exact letter inside the part
    private var finished = false
    /** after a stop: how many letters of the cleaned answer were already read (0 when it was read to the end) */
    var stoppedAt = 0
        private set
    private var stoppedText: String? = null
    fun clean(text: String) = Talk.plain(text).replace(Regex("[*#_`>]+"), " ").replace(Regex("[ \\t]+"), " ").trim()

    /** how far the voice got, moved back to the start of that sentence */
    private fun reached(): Int {
        if (starts.isEmpty() || spoken.isEmpty()) return 0
        val i = partNow.coerceIn(0, starts.size - 1)
        var inside = rangeAt
        player?.let { mp -> try { if (mp.duration > 0) { val len = (if (i + 1 < starts.size) starts[i + 1] else spoken.length - base0) - starts[i]; inside = (len * mp.currentPosition.toLong() / mp.duration).toInt() } } catch (e: Exception) { } }
        var at = (base0 + starts[i] + inside).coerceIn(0, spoken.length)
        val back = spoken.substring(0, at).indexOfLast { it in ".!?।\n" }
        at = if (back >= base0 + starts[i]) back + 1 else base0 + starts[i]
        return if (at >= spoken.length - 2) 0 else at
    }

    fun stop() {
        stoppedAt = if (finished || playing == null) 0 else reached(); finished = false
        if (playing != null) stoppedText = if (stoppedAt > 0) playing else null
        playing = null
        try { player?.stop(); player?.release() } catch (e: Exception) { }
        player = null
        try { tts?.stop() } catch (e: Exception) { }
        val f = onStop; onStop = null; f?.invoke()
    }

    /** Reads [text] aloud: Habit's natural voice in parts (the first part starts as soon as it is ready), else the phone's voice. */
    fun listen(ctx: Context, store: Store, text: String, from: Int = 0, changed: (Boolean) -> Unit) {
        if (playing == text) { stop(); return }
        stop()
        playing = text; onStop = { changed(false) }; changed(true)
        // every page's 🔊: the same answer, stopped half-way, goes on from where it stopped
        val go = if (from > 0) from else if (text == stoppedText) stoppedAt else 0
        spoken = clean(text); base0 = if (go in 1 until spoken.length) go else 0
        val parts = Speech.chunks(spoken.substring(base0), 380)
        if (parts.isEmpty()) { finished = true; stop(); return }
        var cur = 0
        starts = IntArray(parts.size) { k -> val f = spoken.indexOf(parts[k].take(12), base0 + cur); (if (f >= 0) f - base0 else cur).also { cur = it + parts[k].length } }
        partNow = 0; rangeAt = 0
        if (naturalOff || !store.naturalVoice || !store.server.startsWith("https://")) { phone(ctx, parts, text); return }
        val brain = Brain(store)
        val dir = ctx.cacheDir
        fun play(i: Int, next: java.io.File?) {
            if (playing != text) return
            if (i >= parts.size) { main.post { if (playing == text) { finished = true; stop() } }; return }
            val f = next ?: brain.ttsBlocking(parts[i], store.petKind, "happy", dir) { naturalOff = true }
            if (f == null) { main.post { if (playing == text) phone(ctx, parts.drop(i), text, i) }; return }
            // the next part is fetched while this one plays
            var nf: java.io.File? = null
            val pre = Thread { if (i + 1 < parts.size) nf = brain.ttsBlocking(parts[i + 1], store.petKind, "happy", dir) { naturalOff = true } }.also { it.start() }
            main.post {
                if (playing != text) return@post
                try {
                    val mp = MediaPlayer().apply { setDataSource(f.absolutePath); prepare() }
                    player = mp; partNow = i; rangeAt = 0
                    mp.setOnCompletionListener { try { mp.release() } catch (e: Exception) { }; f.delete(); if (player === mp) player = null
                        Thread { pre.join(); play(i + 1, nf) }.start() }
                    mp.start()
                } catch (e: Exception) { phone(ctx, parts.drop(i), text, i) }
            }
        }
        Thread { play(0, null) }.start()
    }

    private fun phone(ctx: Context, parts: List<String>, text: String, skip: Int = 0) {
        val t = tts
        if (t == null) { tts = TextToSpeech(ctx.applicationContext) { st -> ttsOk = st == TextToSpeech.SUCCESS; main.post { if (playing == text) phone(ctx, parts, text, skip) } }; return }
        if (!ttsOk) { stop(); return }
        val all = parts.joinToString(" ")
        val te = all.any { it in 'ఀ'..'౿' }
        val hi = !te && all.any { it in 'ऀ'..'ॿ' }
        val r = t.setLanguage(Locale.forLanguageTag(if (te) "te-IN" else if (hi) "hi-IN" else "en-IN"))
        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
            Toast.makeText(ctx, if (te) "తెలుగు వాయిస్ కోసం: Pet పేజ్ › Permissions › Telugu voice" else "The phone's voice for this language isn't installed.", Toast.LENGTH_LONG).show(); stop(); return
        }
        t.setSpeechRate(0.95f)
        val base = "ab" + System.nanoTime(); val last = base + "_" + (parts.size - 1)
        t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            private fun idx(u: String?) = u?.substringAfterLast('_')?.toIntOrNull()
            override fun onStart(u: String?) { if (u?.startsWith(base) == true) idx(u)?.let { partNow = skip + it; rangeAt = 0 } }
            override fun onRangeStart(u: String?, start: Int, end: Int, frame: Int) { if (u?.startsWith(base) == true) { idx(u)?.let { partNow = skip + it }; rangeAt = start } }
            override fun onDone(u: String?) { if (u == last) main.post { if (playing == text) { finished = true; stop() } } }
            @Deprecated("Deprecated in Java") override fun onError(u: String?) { if (u == last) main.post { if (playing == text) stop() } }
        })
        parts.forEachIndexed { i, p -> t.speak(p, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, null, base + "_" + i) }
    }

    // ---------- the row ----------
    fun row(a: Activity, store: Store, text: String, ink: Int, h: Hooks): View {
        val te = store.lang == "te"
        fun t(en: String, tel: String) = if (te) tel else en
        val dp = { v: Int -> (v * a.resources.displayMetrics.density).toInt() }
        val line = LinearLayout(a).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        fun btn(icon: String, say: String, click: (TextView) -> Unit) = TextView(a).apply {
            this.text = icon; textSize = 17f; setTextColor(ink); gravity = Gravity.CENTER
            setPadding(dp(9), dp(4), dp(9), dp(4)); contentDescription = say
            setOnClickListener { click(this) }
            setOnLongClickListener { Toast.makeText(a, say, Toast.LENGTH_SHORT).show(); true }
            line.addView(this)
        }
        btn("📋", t("Copy", "కాపీ")) {
            (a.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Habit", Talk.plain(text)))
            Toast.makeText(a, t("Copied", "కాపీ అయింది"), Toast.LENGTH_SHORT).show()
        }
        btn(if (playing == text) "⏹" else "🔊", t("Read aloud", "చదివి వినిపించు")) { v -> listen(a, store, text) { on -> main.post { v.text = if (on) "⏹" else "🔊" } } }
        btn("📤", t("Share", "షేర్")) {
            try { a.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, Talk.plain(text) + "\n\n— Habit AI"), t("Share", "షేర్ చేయి"))) } catch (e: Exception) { }
        }
        if (h.rated.isNotEmpty()) line.addView(TextView(a).apply { this.text = if (h.rated == "up") "👍✓" else "👎✓"; textSize = 15f; setTextColor(ink); setPadding(dp(9), dp(4), dp(9), dp(4)) })
        else {
            btn("👍", t("Good answer", "మంచి జవాబు")) { if (h.rate != null) h.rate.invoke(true) else Toast.makeText(a, t("Thank you!", "ధన్యవాదాలు!"), Toast.LENGTH_SHORT).show() }
            btn("👎", t("Not good", "బాగోలేదు")) { if (h.rate != null) h.rate.invoke(false) else Toast.makeText(a, t("Thank you — Habit will do better.", "ధన్యవాదాలు — Habit ఇంకా బాగా చేస్తుంది."), Toast.LENGTH_SHORT).show() }
        }
        if (h.ask != null) btn("🔄", t("Answer again", "మళ్ళీ చెప్పు")) { h.ask.invoke(t("Answer that again in a different, better way.", "అదే మళ్ళీ ఇంకా బాగా, వేరే విధంగా చెప్పు.")) }
        val n = h.sources?.length() ?: 0
        if (n > 0) btn("🔗 $n", t("Sources", "మూలాలు")) { sources(a, h.sources!!, te) }
        btn("⋯", t("More", "ఇంకా")) { more(a, store, text, h, te) }
        return HorizontalScrollView(a).apply { isHorizontalScrollBarEnabled = false; addView(line); setPadding(0, dp(4), 0, 0) }
    }

    private fun sources(a: Activity, s: JSONArray, te: Boolean) {
        val items = (0 until s.length()).mapNotNull { s.optJSONObject(it) }.filter { it.optString("url").startsWith("http") }
        if (items.isEmpty()) return
        AlertDialog.Builder(a).setTitle(if (te) "🔗 సమాచారం ఎక్కడిది" else "🔗 Where this came from")
            .setItems(items.map { it.optString("title").ifBlank { it.optString("url") } + "\n" + Uri.parse(it.optString("url")).host.orEmpty() }.toTypedArray()) { _, i ->
                try { a.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(items[i].optString("url")))) } catch (e: Exception) { }
            }.setNegativeButton(if (te) "మూసివేయి" else "Close", null).show()
    }

    private fun more(a: Activity, store: Store, text: String, h: Hooks, te: Boolean) {
        fun t(en: String, tel: String) = if (te) tel else en
        val isTe = text.any { it in 'ఀ'..'౿' }
        val opts = ArrayList<Pair<String, () -> Unit>>()
        if (h.ask != null) {
            opts.add((if (isTe) "🌐 Translate to English" else "🌐 తెలుగులోకి అనువదించు") to { h.ask.invoke(if (isTe) "Translate your last answer into English." else "నీ చివరి జవాబును తెలుగులోకి అనువదించు.") })
            opts.add(t("✂️ Shorter", "✂️ ఇంకా చిన్నగా") to { h.ask.invoke(t("Say your last answer shorter, in 3–4 lines.", "నీ చివరి జవాబును 3–4 లైన్లలో చిన్నగా చెప్పు.")) })
            opts.add(t("🧒 Simpler words", "🧒 ఇంకా సులువుగా") to { h.ask.invoke(t("Explain your last answer in very simple words, like to a child.", "నీ చివరి జవాబును చిన్న పిల్లలకి చెప్పినట్టు చాలా సులువైన మాటల్లో చెప్పు.")) })
            opts.add(t("➕ More detail", "➕ ఇంకా వివరంగా") to { h.ask.invoke(t("Explain your last answer in more detail, step by step.", "నీ చివరి జవాబును ఇంకా వివరంగా, స్టెప్ బై స్టెప్ చెప్పు.")) })
            opts.add(t("✉️ Make it a message / letter", "✉️ మెసేజ్ / లెటర్‌గా రాయి") to { h.ask.invoke(t("Write your last answer as a short message I can send.", "నీ చివరి జవాబును నేను పంపగలిగే చిన్న మెసేజ్‌గా రాయి.")) })
        }
        opts.add(t("📝 Save as a note", "📝 నోట్‌గా సేవ్ చేయి") to { store.addNote(Talk.plain(text).take(1500)); Toast.makeText(a, t("Saved in Notes", "నోట్స్‌లో సేవ్ అయింది"), Toast.LENGTH_SHORT).show() })
        if (h.ask != null) opts.add(t("⏰ Remind me about this", "⏰ దీని గురించి గుర్తు చేయి") to { h.ask.invoke(t("Remind me about this tomorrow at 9 am: ", "రేపు ఉదయం 9 గంటలకి దీని గురించి గుర్తు చేయి: ") + Talk.plain(text).take(120)) })
        opts.add(t("🔍 Search the web for this", "🔍 దీని గురించి వెబ్‌లో వెతుకు") to {
            try { a.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=" + Uri.encode((h.question.ifBlank { Talk.plain(text) }).take(200))))) } catch (e: Exception) { }
        })
        opts.add(t("🚩 Report a wrong / bad answer", "🚩 తప్పు / చెడ్డ జవాబు అని రిపోర్ట్") to {
            val body = JSONObject().put("reason", "Reported from " + h.where).put("reply", text.take(4000)).put("question", h.question.take(2000))
            Thread { try { Net.post(store, "/api/report", body, emptyMap(), 20_000) } catch (e: Exception) { } }.start()
            Toast.makeText(a, t("Reported. Thank you!", "రిపోర్ట్ చేశాం. ధన్యవాదాలు!"), Toast.LENGTH_SHORT).show()
        })
        AlertDialog.Builder(a).setItems(opts.map { it.first }.toTypedArray()) { _, i -> opts[i].second() }.show()
    }
}
