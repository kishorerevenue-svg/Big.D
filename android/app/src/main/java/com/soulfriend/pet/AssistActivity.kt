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
    private lateinit var mic: TextView
    private lateinit var input: android.widget.EditText
    private var rec: SpeechRecognizer? = null
    private var brain: Brain? = null
    private var locked = false

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        store = Store(this)
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        else { @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON) }
        store.wasAssistant = true
        locked = getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true
        build()
        start()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun t(en: String, te: String) = if (store.lang == "en") en else te

    private fun build() {
        window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(Color.argb(if (locked) 150 else 70, 0, 0, 0)))
        val root = FrameLayout(this)
        root.setOnClickListener { finish() }                                   // a tap above the card closes it
        // the card, like Gemini's: dark, rounded, at the bottom
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(14), dp(14), dp(12)); isClickable = true
            background = GradientDrawable().apply { setColor(Color.parseColor("#1E1F2B")); cornerRadius = dp(28).toFloat() }
            elevation = dp(10).toFloat()
        }
        card.addView(LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            addView(TextView(context).apply { text = "✨ Habit"; textSize = 14f; setTextColor(Color.parseColor("#F5C84A")); setTypeface(typeface, android.graphics.Typeface.BOLD) }, LinearLayout.LayoutParams(0, -2, 1f))
            addView(TextView(context).apply { text = "✕"; textSize = 18f; setTextColor(Color.parseColor("#9AA0B8")); gravity = Gravity.CENTER; setOnClickListener { finish() } }, LinearLayout.LayoutParams(dp(36), dp(36)))
        })
        said = TextView(this).apply { textSize = 18f; setTextColor(Color.WHITE); setPadding(0, dp(4), 0, dp(4)); text = t("Listening…", "వింటున్నాను…") }
        card.addView(said)
        answer = TextView(this).apply { textSize = 16f; setTextColor(Color.parseColor("#DBE3FF")); setLineSpacing(0f, 1.15f); setTextIsSelectable(true) }
        card.addView(object : ScrollView(this) {
            override fun onMeasure(w: Int, h: Int) { super.onMeasure(w, View.MeasureSpec.makeMeasureSpec((resources.displayMetrics.heightPixels * 0.45f).toInt(), View.MeasureSpec.AT_MOST)) }
        }.apply { addView(answer) }, LinearLayout.LayoutParams(-1, -2))
        // "Ask Habit" + the mic, like Gemini's bar
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(14), 0, dp(4), 0)
            background = GradientDrawable().apply { setColor(Color.parseColor("#2A2C3B")); cornerRadius = dp(24).toFloat() }
        }
        input = android.widget.EditText(this).apply {
            hint = t("Ask Habit", "Habit ని అడగండి"); setHintTextColor(Color.parseColor("#8A90A8")); setTextColor(Color.WHITE); textSize = 15f
            background = null; maxLines = 3; imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_SEND
            setOnEditorActionListener { v, _, _ -> val q = v.text.toString().trim(); if (q.isNotEmpty()) { v.text = ""; stopRec(); ask(q) }; true }
        }
        row.addView(input, LinearLayout.LayoutParams(0, dp(48), 1f))
        mic = TextView(this).apply {
            text = "🎤"; textSize = 20f; gravity = Gravity.CENTER
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.parseColor("#4F7CFF")) }
            setOnClickListener { if (rec != null) stopRec() else { AnswerBar.stop(); listen() } }
        }
        row.addView(mic, LinearLayout.LayoutParams(dp(42), dp(42)))
        card.addView(row, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
        val cardLp = FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM).apply { leftMargin = dp(10); rightMargin = dp(10); bottomMargin = dp(26) }
        root.addView(card, cardLp)
        // (the app draws edge to edge) the card sits above the ◁ ▢ ≡ buttons and the keyboard; the line stays at the very bottom
        root.setOnApplyWindowInsetsListener { _, ins ->
            val bottom = if (Build.VERSION.SDK_INT >= 30) ins.getInsets(android.view.WindowInsets.Type.systemBars() or android.view.WindowInsets.Type.ime()).bottom
                else @Suppress("DEPRECATION") ins.systemWindowInsetBottom
            cardLp.bottomMargin = dp(18) + bottom; card.layoutParams = cardLp
            ins
        }
        // Gemini's flowing line of light along the very bottom (always the line here; the pet keeps the light it was given)
        glow = GlowView(this, "line")
        root.addView(glow, FrameLayout.LayoutParams(-1, dp(70), Gravity.BOTTOM))
        setContentView(root)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
    }

    private fun start() {
        GlowView.buzz(this, "line")
        listen()
    }

    private fun listen() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED || !SpeechRecognizer.isRecognitionAvailable(this)) {
            said.text = t("Type below — or open Habit once to allow the microphone.", "కింద టైప్ చేయండి — లేదా ఒకసారి Habit తెరిచి మైక్ అనుమతి ఇవ్వండి."); return
        }
        AnswerBar.stop()
        val r = SpeechRecognizer.createSpeechRecognizer(this); rec = r
        said.text = t("Listening…", "వింటున్నాను…"); glow.thinking = false; mic.alpha = 1f; mic.text = "⏹"
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(p: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) { glow.setLevel(((v + 2f) / 12f).coerceIn(0f, 1f)) }
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(t: Int, b: Bundle?) {}
            override fun onPartialResults(b: Bundle?) { b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { said.text = it } }
            override fun onResults(b: Bundle?) {
                val q = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty().trim()
                stopRec()
                if (q.isNotEmpty()) ask(q) else said.text = t("Tap 🎤 and speak, or type", "🎤 నొక్కి మాట్లాడండి, లేదా టైప్ చేయండి")
            }
            override fun onError(code: Int) { stopRec(); said.text = t("Didn't catch that — tap 🎤 and speak", "వినబడలేదు — 🎤 నొక్కి మాట్లాడండి") }
        })
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, if (store.lang == "en") "en-IN" else "te-IN")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        })
    }

    private fun stopRec() { val r = rec; rec = null; try { r?.cancel(); r?.destroy() } catch (e: Exception) { }; if (::glow.isInitialized) glow.setLevel(0f); if (::mic.isInitialized) mic.text = "🎤" }

    private fun ask(q: String) {
        said.text = q; answer.text = "…"; glow.thinking = true
        val b = brain ?: Brain(store).also { brain = it }
        val note = if (locked) "\n(asked from the phone's lock screen: answer by voice, short; don't open apps or show private things)"
            else "\n(asked with the phone's assistant button: answer short; do the phone action if one is asked)"
        b.ask(q + note, { j: JSONObject ->
            runOnUiThread {
                glow.thinking = false
                var text = Talk.plain(j.optString("reply")).ifBlank { "🐾" }
                // unlocked: the phone actions happen right here (call, alarm, reminder, open an app…)
                if (!locked) j.optJSONArray("actions")?.let { arr ->
                    val acts = Actions(this, null) { title, body -> answer.post { answer.append("\n\n" + title + "\n" + body) } }
                    val done = (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }.filter { it.optString("type") !in setOf("look", "speaker") }
                        .mapNotNull { try { acts.run(it) } catch (e: Exception) { null } }
                    if (done.isNotEmpty()) text += "\n\n" + done.joinToString("\n") { if (it.startsWith("⚠")) it else "✓ $it" }
                }
                answer.text = text
                AnswerBar.listen(this, store, Talk.plain(j.optString("reply"))) { on -> if (!on) runOnUiThread { if (!isFinishing && rec == null && hasWindowFocus()) listen() } }   // then it listens for more
            }
        }, { err -> runOnUiThread { glow.thinking = false; answer.text = err } })
    }

    override fun onPause() { super.onPause(); stopRec(); AnswerBar.stop() }
    override fun onDestroy() { stopRec(); super.onDestroy() }
}
