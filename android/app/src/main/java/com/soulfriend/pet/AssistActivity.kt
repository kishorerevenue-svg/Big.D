package com.soulfriend.pet

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject

/**
 * 📲 Habit as the phone's assistant (15 Dec; 18 Dec, the owner's video: "the power button plays hide and seek — it should
 * be a bar at the bottom like Gemini's; the pet is separate"). Android starts this when Habit is the "Digital assistant
 * app" and the power button is held (or the corner swiped). It is its own thing, not the floating pet: a Gemini-style card
 * at the bottom of whatever is on the screen, with the flowing line of light under it. It listens at once, shows the words
 * as they are spoken, answers in the card and out loud, and does phone actions (call, alarm, open an app…) when the phone
 * is unlocked. Over the lock screen it only talks (nothing private is opened). A tap above the card closes it.
 */
class AssistActivity : Activity() {
    private lateinit var store: Store
    private lateinit var glow: GlowView
    private lateinit var said: TextView
    private lateinit var answer: TextView
    private lateinit var card: LinearLayout
    private lateinit var tools: LinearLayout
    private lateinit var speak: TextView
    private lateinit var mic: TextView
    private lateinit var live: TextView
    private lateinit var input: android.widget.EditText
    private var rec: SpeechRecognizer? = null
    private var brain: Brain? = null
    private var locked = false
    private var lastQ = ""
    private var lastReply = ""
    private var lastRid = ""
    private val black = Color.parseColor("#0B0B10")
    private lateinit var thread: LinearLayout       // every exchange, oldest at the top
    private lateinit var scroll: ScrollView
    private var turnOpen = false                    // the bottom exchange is still being asked / answered

    // (18 Dec, the owner: "it shows the old message again — keep everything we talked and add to it next time") the
    // bar's conversation is kept on the phone (the last 300 exchanges); it opens where it was, new ones go underneath,
    // and the last few go to the brain so a new question follows on.
    private val chatFile by lazy { java.io.File(filesDir, "assist_chat.json") }
    private fun loadChat(): org.json.JSONArray = try { org.json.JSONArray(chatFile.readText()) } catch (e: Exception) { org.json.JSONArray() }
    private fun saveTurn(q: String, a: String, rid: String) {
        val arr = loadChat(); arr.put(JSONObject().put("q", q).put("a", a).put("rid", rid).put("t", System.currentTimeMillis()))
        val keep = org.json.JSONArray(); for (i in maxOf(0, arr.length() - 300) until arr.length()) keep.put(arr.get(i))
        try { chatFile.writeText(keep.toString()) } catch (e: Exception) { }
    }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        store = Store(this)
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        else { @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON) }
        store.wasAssistant = true
        locked = getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true
        build()
        restore()
        GlowView.buzz(this, "line")
        listen()
    }

    // (20 Dec, the owner's screenshot: "after a restart the old message came, and listening didn't start") every press of
    // the power button opens a FRESH bar that is listening, like Gemini; the kept conversation is behind the
    // "🕘 Earlier" chip (with ▶ going on from where the last reading stopped), and the brain still knows the last few
    // exchanges when they were in the last half hour, so "tell me more" follows on.
    private var historyShown = false
    private lateinit var histChip: TextView
    private fun restore() {
        val arr = loadChat(); val b = brain ?: Brain(store).also { brain = it }
        b.noDiary = locked
        val lastT = if (arr.length() > 0) arr.optJSONObject(arr.length() - 1)?.optLong("t") ?: 0L else 0L
        if (!locked && System.currentTimeMillis() - lastT < 30 * 60_000L)
            for (i in maxOf(0, arr.length() - 3) until arr.length()) arr.optJSONObject(i)?.let { b.remember(it.optString("q"), it.optString("a")) }
        histChip.visibility = if (!locked && arr.length() > 0) View.VISIBLE else View.GONE   // (never over the lock screen)
    }

    /** the kept conversation, scrolled to the newest; ▶ under the last answer goes on from where its reading stopped */
    private fun showHistory() {
        if (locked || turnOpen) { toBottom(); return }
        historyShown = true; histChip.visibility = View.GONE
        val arr = loadChat(); if (arr.length() == 0) return
        val hadTools = tools.childCount > 0
        thread.removeAllViews()                       // (today's answers are in the kept talk already: all of it, in order)
        for (i in maxOf(0, arr.length() - 40) until arr.length()) arr.optJSONObject(i)?.let { addTurn(it.optString("q"), it.optString("a")) }
        arr.optJSONObject(arr.length() - 1)?.let { o ->
            lastQ = o.optString("q"); lastReply = o.optString("a"); lastRid = o.optString("rid")
            if (!hadTools) { tools(lastReply); speak.text = "▶" }
        }
        card.visibility = View.VISIBLE; toBottom()
    }

    /** the power button pressed again while the bar is open (or kept after the screen went off): start fresh, listening */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent); setIntent(intent)
        locked = getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true
        AnswerBar.stop(); stopRec(); handler.removeCallbacks(sendNow)
        thread.removeAllViews(); tools.removeAllViews(); card.visibility = View.GONE; turnOpen = false; historyShown = false
        restore()
        GlowView.buzz(this, "line")
        listen()
    }

    // (18 Dec, the owner: "when the screen time runs out it closes — it isn't treated like a running app") while Habit
    // listens or talks (and a minute after) the screen stays on; if the screen does go off, the reading goes on and the
    // bar is still there with everything when the phone is opened again.
    private val screenOff = Runnable { window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    private fun awake() { window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); handler.removeCallbacks(screenOff); handler.postDelayed(screenOff, 60_000) }
    private fun toBottom() { scroll.post { scroll.fullScroll(View.FOCUS_DOWN) } }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun t(en: String, te: String) = if (store.lang == "en") en else te
    private fun round(c: Int, r: Int, stroke: Int = 0) = GradientDrawable().apply { setColor(c); cornerRadius = dp(r).toFloat(); if (stroke != 0) setStroke(dp(1), stroke) }
    private fun icon(txt: String, size: Float, say: String, click: (TextView) -> Unit) = TextView(this).apply {
        text = txt; textSize = size; setTextColor(Color.WHITE); gravity = Gravity.CENTER; contentDescription = say
        setOnClickListener { click(this) }
    }

    /**
     * Like Gemini's (the owner's screenshots, 18 Dec): a black bar at the bottom — ＋ · "Ask Habit" · 🎤 · 🗣 Live — whose
     * middle turns into the live listening animation (the style chosen for the bar); above it a black card with the words
     * and the answer, and under the answer the same row as every Habit answer (copy · read aloud · share · 👍 · 👎 · ⋯)
     * with a big ⏸ / ▶ for the voice. "Minimise" (or a tap above) closes it.
     */
    private fun build() {
        window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(Color.argb(if (locked) 150 else 40, 0, 0, 0)))
        val root = FrameLayout(this)
        root.setOnClickListener { finish() }
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.BOTTOM }
        // "🕘 Earlier" (the kept conversation) and "Minimise" chips
        val chips = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        histChip = TextView(this).apply {
            text = t("🕘  Earlier", "🕘  ముందు మాట్లాడినవి"); textSize = 14f; setTextColor(Color.WHITE); setPadding(dp(16), dp(9), dp(16), dp(9))
            background = round(black, 22); visibility = View.GONE; setOnClickListener { showHistory() }
        }
        chips.addView(histChip, LinearLayout.LayoutParams(-2, -2))
        chips.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        chips.addView(TextView(this).apply {
            text = t("⤡  Minimise", "⤡  చిన్నది చేయి"); textSize = 14f; setTextColor(Color.WHITE); setPadding(dp(16), dp(9), dp(16), dp(9))
            background = round(black, 22); setOnClickListener { finish() }
        }, LinearLayout.LayoutParams(-2, -2))
        col.addView(chips, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(8) })
        // the answer card
        card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(12), dp(14), dp(12)); isClickable = true
            background = round(black, 30, Color.parseColor("#22232E")); visibility = View.GONE
        }
        card.addView(View(this).apply { background = round(Color.parseColor("#55576A"), 3) }, LinearLayout.LayoutParams(dp(40), dp(4)).apply { gravity = Gravity.CENTER_HORIZONTAL; bottomMargin = dp(8) })
        thread = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        scroll = object : ScrollView(this) {
            override fun onMeasure(w: Int, h: Int) { super.onMeasure(w, View.MeasureSpec.makeMeasureSpec((resources.displayMetrics.heightPixels * 0.5f).toInt(), View.MeasureSpec.AT_MOST)) }
        }.apply { addView(thread) }
        card.addView(scroll, LinearLayout.LayoutParams(-1, -2))
        card.addView(TextView(this).apply { text = t("Habit is AI and can make mistakes.", "Habit AI — తప్పులు చేయొచ్చు, ముఖ్యమైనవి సరిచూసుకోండి."); textSize = 12f; setTextColor(Color.parseColor("#7C8196")); setPadding(0, dp(8), 0, dp(4)) })
        tools = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        card.addView(tools, LinearLayout.LayoutParams(-1, -2))
        col.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(10) })
        // the bar
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(10), 0, dp(10), 0); isClickable = true
            background = round(black, 34, Color.parseColor("#22232E")); elevation = dp(8).toFloat()
        }
        bar.addView(icon("＋", 24f, t("Open Habit", "Habit తెరువు")) {
            try { startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { }
            finish()
        }, LinearLayout.LayoutParams(dp(48), dp(48)))
        val middle = FrameLayout(this)
        input = android.widget.EditText(this).apply {
            hint = t("Ask Habit", "Habit ని అడగండి"); setHintTextColor(Color.parseColor("#B8BCCB")); setTextColor(Color.WHITE); textSize = 18f
            background = null; maxLines = 3; imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_SEND
            setOnEditorActionListener { v, _, _ -> val q = v.text.toString().trim(); if (q.isNotEmpty()) { v.text = ""; stopRec(); ask(q) }; true }
            setOnFocusChangeListener { _, f -> if (f) stopRec() }
        }
        middle.addView(input, FrameLayout.LayoutParams(-1, -1))
        glow = GlowView(this, store.assistStyle).apply { pill = true; visibility = View.GONE }
        middle.addView(glow, FrameLayout.LayoutParams(-1, -1))
        bar.addView(middle, LinearLayout.LayoutParams(0, dp(68), 1f))
        mic = icon("🎤", 20f, t("Speak", "మాట్లాడండి")) { if (rec != null) { if (heard.isNotBlank()) { handler.removeCallbacks(sendNow); sendNow.run() } else stopRec() } else { AnswerBar.stop(); listen() } }
        bar.addView(mic, LinearLayout.LayoutParams(dp(52), dp(52)))
        live = icon("🗣", 19f, t("Live: keep talking", "లైవ్: మాట్లాడుతూనే ఉండండి")) { v ->
            store.assistLive = !store.assistLive; paintLive()
            android.widget.Toast.makeText(this, if (store.assistLive) t("Live on: after each answer Habit listens again", "లైవ్ ఆన్: ప్రతి జవాబు తర్వాత మళ్ళీ వింటుంది") else t("Live off", "లైవ్ ఆఫ్"), android.widget.Toast.LENGTH_SHORT).show()
        }
        bar.addView(live, LinearLayout.LayoutParams(dp(48), dp(48)).apply { marginStart = dp(4) })
        paintLive()
        col.addView(bar, LinearLayout.LayoutParams(-1, dp(74)))
        val colLp = FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM).apply { leftMargin = dp(12); rightMargin = dp(12); bottomMargin = dp(16) }
        root.addView(col, colLp)
        // (the app draws edge to edge) above the ◁ ▢ ≡ buttons and the keyboard
        root.setOnApplyWindowInsetsListener { _, ins ->
            val bottom = if (Build.VERSION.SDK_INT >= 30) ins.getInsets(android.view.WindowInsets.Type.systemBars() or android.view.WindowInsets.Type.ime()).bottom
                else @Suppress("DEPRECATION") ins.systemWindowInsetBottom
            colLp.bottomMargin = dp(12) + bottom; col.layoutParams = colLp
            ins
        }
        setContentView(root)
    }

    private fun paintLive() { live.background = if (store.assistLive) GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.parseColor("#3A4A7A")) } else null }

    /** listening: the bar's middle becomes the live animation and the mic turns into ⏹ */
    private fun listeningLook(on: Boolean) {
        glow.visibility = if (on) View.VISIBLE else View.GONE
        input.visibility = if (on) View.INVISIBLE else View.VISIBLE
        mic.text = if (on) "⏹" else "🎤"
        mic.background = if (on) GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.parseColor("#3A4A7A")) } else null
    }

    /** one exchange in the conversation: what was said (grey) and Habit's answer (white) */
    private fun addTurn(q: String, a: String) {
        card.visibility = View.VISIBLE
        if (thread.childCount > 0) thread.addView(View(this).apply { setBackgroundColor(Color.parseColor("#22232E")) }, LinearLayout.LayoutParams(-1, dp(1)).apply { topMargin = dp(12); bottomMargin = dp(12) })
        said = TextView(this).apply { textSize = 14f; setTextColor(Color.parseColor("#9AA0B8")); setPadding(0, 0, 0, dp(6)); setTextIsSelectable(true) }
        answer = TextView(this).apply { textSize = 18f; setTextColor(Color.WHITE); setLineSpacing(0f, 1.2f); setTextIsSelectable(true) }
        thread.addView(said); thread.addView(answer)
        said.text = q; said.visibility = if (q.isBlank()) View.GONE else View.VISIBLE; answer.text = a
    }

    /** the exchange being asked now: a new one under the kept conversation (the old ones are never written over) */
    private fun showCard(q: String, a: String) {
        if (!turnOpen) { addTurn(q, a); turnOpen = true; tools.removeAllViews() }
        card.visibility = View.VISIBLE
        said.text = q; said.visibility = if (q.isBlank()) View.GONE else View.VISIBLE
        answer.text = a
        toBottom()
    }

    // (18 Dec, the owner: "it doesn't keep listening — it switched off as soon as I started") the voice typing stops at
    // the first short pause; Habit keeps the bar open: what was heard is kept, listening starts again, and the question
    // goes only after a real pause (~1.6 s with no new words) — or when ⏹ is tapped. A start with no words tries again.
    private val heard = StringBuilder()
    private var empties = 0
    private val handler = android.os.Handler(android.os.Looper.getMainLooper())
    private val sendNow = Runnable { val q = heard.toString().trim(); heard.setLength(0); stopRec(); if (q.isNotEmpty()) ask(q) }

    private fun listen(more: Boolean = false) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED || !SpeechRecognizer.isRecognitionAvailable(this)) {
            showCard("", t("Type in the bar — or open Habit once to allow the microphone.", "బార్‌లో టైప్ చేయండి — లేదా ఒకసారి Habit తెరిచి మైక్ అనుమతి ఇవ్వండి.")); return
        }
        AnswerBar.stop()
        if (!more) { heard.setLength(0); empties = 0 }
        try { rec?.destroy() } catch (e: Exception) { }
        val r = Ears.create(this); rec = r
        listeningLook(true); glow.thinking = false; awake()
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(p: Bundle?) {}
            override fun onBeginningOfSpeech() { handler.removeCallbacks(sendNow) }
            override fun onRmsChanged(v: Float) { glow.setLevel(((v + 2f) / 12f).coerceIn(0f, 1f)) }
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(t: Int, b: Bundle?) {}
            override fun onPartialResults(b: Bundle?) {
                b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.takeIf { it.isNotBlank() }?.let {
                    handler.removeCallbacks(sendNow); showCard((heard.toString() + " " + it).trim(), "")
                }
            }
            override fun onResults(b: Bundle?) {
                val q = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty().trim()
                if (q.isNotEmpty()) { heard.append(' ').append(q); showCard(heard.toString().trim(), "") }
                if (heard.isNotBlank()) { handler.removeCallbacks(sendNow); handler.postDelayed(sendNow, 1600); listen(true) }   // keep listening for more
                else retryOrStop()
            }
            override fun onError(code: Int) {
                if (heard.isNotBlank()) { handler.removeCallbacks(sendNow); sendNow.run(); return }   // a pause after words: ask now
                retryOrStop()
            }
        })
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, if (store.lang == "en") "en-IN" else "te-IN")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 4000L)
        })
    }

    /** nothing heard yet: listen again (twice), then wait for a tap */
    private fun retryOrStop() {
        // (after a phone restart the voice service may still be waking up: "busy" / "client" errors) wait a little each time
        if (++empties <= 3 && !isFinishing) { val r = rec; rec = null; try { r?.cancel(); r?.destroy() } catch (e: Exception) { }; handler.postDelayed({ if (!isFinishing && rec == null) listen(true) }, 500L * empties); return }
        stopRec()
        android.widget.Toast.makeText(this, t("Didn't hear — tap 🎤 or type", "వినబడలేదు — 🎤 నొక్కండి లేదా టైప్ చేయండి"), android.widget.Toast.LENGTH_SHORT).show()
    }

    private fun stopRec() { val r = rec; rec = null; try { r?.cancel(); r?.destroy() } catch (e: Exception) { }; if (::glow.isInitialized) { glow.setLevel(0f); listeningLook(false) } }

    private fun ask(q: String) {
        lastQ = q
        showCard(q, "…"); tools.removeAllViews()
        val b = brain ?: Brain(store).also { brain = it }
        b.noDiary = locked
        val note = if (locked) "\n(asked from the phone's lock screen: answer by voice, short; don't open apps or show private things)"
            else "\n(asked with the phone's assistant button: answer short; do the phone action if one is asked)"
        b.ask(q + note, { j: JSONObject ->
            runOnUiThread {
                val reply = Talk.plain(j.optString("reply")).ifBlank { "🐾" }
                var text = reply
                // unlocked: the phone actions happen right here (call, alarm, reminder, open an app…)
                if (!locked) j.optJSONArray("actions")?.let { arr ->
                    val acts = Actions(this, null) { title, body -> answer.post { answer.append("\n\n" + title + "\n" + body) } }
                    WebShot.onSay = { w -> runOnUiThread { ask(w) } }       // (🌐 a tap on a website's picture says its words here)
                    val done = (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }.filter { it.optString("type") !in setOf("look", "speaker") }
                        .mapNotNull { try { acts.run(it) } catch (e: Exception) { null } }
                    if (done.isNotEmpty()) text += "\n\n" + done.joinToString("\n") { if (it.startsWith("⚠")) it else "✓ $it" }
                }
                lastReply = reply; lastRid = j.optString("rid")
                showCard(q, text); turnOpen = false
                saveTurn(q, text, lastRid); store.assistAt = 0
                Diary.add(store, store.speakerNow() ?: "", q, reply)   // (into the diary, the memory and the life book like every talk)
                tools(text)
                speakNow()
            }
        }, { err -> runOnUiThread { showCard(q, err); turnOpen = false } })
    }

    /** the same row as under every Habit answer, and a big ⏸ / ▶ for the voice on the right (like Gemini's) */
    private fun tools(text: String) {
        tools.removeAllViews()
        val row = AnswerBar.row(this, store, text, Color.WHITE, AnswerBar.Hooks(
            rate = { good -> (brain ?: Brain(store)).rate(lastRid, lastQ, lastReply, good, "") { } ; android.widget.Toast.makeText(this, t("Thank you!", "ధన్యవాదాలు!"), android.widget.Toast.LENGTH_SHORT).show() },
            ask = { follow -> ask(follow) }, question = lastQ, where = "Assistant"))
        tools.addView(row, LinearLayout.LayoutParams(0, -2, 1f))
        speak = icon("⏸", 20f, t("Pause / play", "ఆపు / వినిపించు")) { if (it.text == "⏸") { AnswerBar.stop(); it.text = "▶" } else speakNow(store.assistAt) }
        speak.background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.parseColor("#3A4A7A")) }
        tools.addView(speak, LinearLayout.LayoutParams(dp(50), dp(50)))
    }

    private fun speakNow(from: Int = 0) {
        if (::speak.isInitialized) speak.text = "⏸"
        awake()
        val reply = lastReply
        AnswerBar.listen(this, store, reply, from) { on ->
            if (!on) store.assistAt = AnswerBar.stoppedAt   // where it stopped (0 = read to the end)
            runOnUiThread {
                if (!on) {
                    if (::speak.isInitialized) speak.text = "▶"; awake()
                    val screenOn = getSystemService(android.os.PowerManager::class.java)?.isInteractive != false
                    if (store.assistLive && AnswerBar.stoppedAt == 0 && !isFinishing && rec == null && screenOn) listen()
                }
            }
        }
    }

    // the screen going off is not "closing": the reading goes on; only Minimise / a tap above / back closes it
    override fun onPause() { super.onPause(); stopRec(); if (isFinishing) AnswerBar.stop() }
    override fun onDestroy() { try { Diary.tidy(this, afterTalk = true) } catch (e: Exception) { }; handler.removeCallbacks(sendNow); handler.removeCallbacks(screenOff); stopRec(); if (isFinishing) AnswerBar.stop(); super.onDestroy() }
}
