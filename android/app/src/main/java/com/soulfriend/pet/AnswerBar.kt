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

    fun stop() {
        playing = null
        try { player?.stop(); player?.release() } catch (e: Exception) { }
        player = null
        try { tts?.stop() } catch (e: Exception) { }
        val f = onStop; onStop = null; f?.invoke()
    }

    /** Reads [text] aloud: Habit's natural voice in parts (the first part starts as soon as it is ready), else the phone's voice. */
    fun listen(ctx: Context, store: Store, text: String, changed: (Boolean) -> Unit) {
        if (playing == text) { stop(); return }
        stop()
        playing = text; onStop = { changed(false) }; changed(true)
        val parts = Speech.chunks(Talk.plain(text).replace(Regex("[*#_`>]+"), " "), 380)
        if (parts.isEmpty()) { stop(); return }
        if (naturalOff || !store.naturalVoice || !store.server.startsWith("https://")) { phone(ctx, parts, text); return }
        val brain = Brain(store)
        val dir = ctx.cacheDir
        fun play(i: Int, next: java.io.File?) {
            if (playing != text) return
            if (i >= parts.size) { stop(); return }
            val f = next ?: brain.ttsBlocking(parts[i], store.petKind, "happy", dir) { naturalOff = true }
            if (f == null) { main.post { if (playing == text) phone(ctx, parts.drop(i), text) }; return }
            // the next part is fetched while this one plays
            var nf: java.io.File? = null
            val pre = Thread { if (i + 1 < parts.size) nf = brain.ttsBlocking(parts[i + 1], store.petKind, "happy", dir) { naturalOff = true } }.also { it.start() }
            main.post {
                if (playing != text) return@post
                try {
                    val mp = MediaPlayer().apply { setDataSource(f.absolutePath); prepare() }
                    player = mp
                    mp.setOnCompletionListener { try { mp.release() } catch (e: Exception) { }; f.delete(); if (player === mp) player = null
                        Thread { pre.join(); play(i + 1, nf) }.start() }
                    mp.start()
                } catch (e: Exception) { phone(ctx, parts.drop(i), text) }
            }
        }
        Thread { play(0, null) }.start()
    }

    private fun phone(ctx: Context, parts: List<String>, text: String) {
        val t = tts
        if (t == null) { tts = TextToSpeech(ctx.applicationContext) { st -> ttsOk = st == TextToSpeech.SUCCESS; main.post { if (playing == text) phone(ctx, parts, text) } }; return }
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
            override fun onStart(u: String?) {}
            override fun onDone(u: String?) { if (u == last) main.post { if (playing == text) stop() } }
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
