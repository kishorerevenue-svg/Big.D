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
 * 📲 Habit as the phone's assistant (15 Dec, the owner: "like Gemini: press the power button and Habit comes, even on
 * the lock screen — and the phone should unlock by itself when it can"). Android starts this when Habit is chosen as
 * the "Digital assistant app" (Settings › Apps › Default apps) and the power button is held / double-pressed (as the
 * phone allows) or the corner is swiped.
 *  • Unlocked, or the phone unlocks by face / fingerprint / trusted place → the floating pet takes over (with all its
 *    powers: calls, WhatsApp, apps…), with the listening light and a hello.
 *  • Still locked → Habit answers right here over the lock screen (talk and answers only; nothing private is opened).
 */
class AssistActivity : Activity() {
    private lateinit var store: Store
    private lateinit var glow: GlowView
    private lateinit var said: TextView
    private lateinit var answer: TextView
    private var rec: SpeechRecognizer? = null
    private var brain: Brain? = null
    private var done = false

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        store = Store(this)
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        else { @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON) }
        store.wasAssistant = true
        val km = getSystemService(KeyguardManager::class.java)
        if (km != null && km.isKeyguardLocked) {
            build()                                                   // shown at once over the lock screen…
            km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {   // …and the phone unlocks when it can
                override fun onDismissSucceeded() { handOver() }
                override fun onDismissCancelled() { startHere() }
                override fun onDismissError() { startHere() }
            })
        } else if (!handOver()) { build(); startHere() }
    }

    /** The floating pet does it (it has all the abilities). False when the pet can't float here (no overlay permission). */
    private fun handOver(): Boolean {
        if (done) return true
        if (!Settings.canDrawOverlays(this)) return false
        done = true
        try {
            startForegroundService(Intent(this, PetService::class.java).setAction(PetService.ACTION_LISTEN).putExtra("assist", true))
        } catch (e: Exception) { done = false; return false }
        finish(); overridePendingTransition(0, 0)
        return true
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun t(en: String, te: String) = if (store.lang == "en") en else te

    private fun build() {
        if (::glow.isInitialized) return
        window.setBackgroundDrawable(GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(Color.argb(120, 5, 8, 20), Color.argb(235, 5, 8, 20))))
        val root = FrameLayout(this)
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(80), dp(24), dp(250)) }
        col.addView(TextView(this).apply { text = "✨ Habit AI"; textSize = 16f; setTextColor(Color.parseColor("#F5C84A")); setTypeface(typeface, android.graphics.Typeface.BOLD) })
        said = TextView(this).apply { textSize = 24f; setTextColor(Color.WHITE); setPadding(0, dp(18), 0, dp(10)); text = t("Listening…", "వింటున్నాను…") }
        col.addView(said)
        answer = TextView(this).apply { textSize = 18f; setTextColor(Color.parseColor("#DBE3FF")); setLineSpacing(0f, 1.15f) }
        col.addView(ScrollView(this).apply { addView(answer) }, LinearLayout.LayoutParams(-1, 0, 1f))
        root.addView(col, FrameLayout.LayoutParams(-1, -1))
        glow = GlowView(this, store.glowStyle.let { if (it == "off") "aurora" else it })
        root.addView(glow, FrameLayout.LayoutParams(-1, if (store.glowStyle == "edge") -1 else dp(240), Gravity.BOTTOM))
        glow.setOnClickListener { if (rec != null) stopRec() else listen() }
        root.addView(TextView(this).apply {
            text = "✕"; textSize = 22f; setTextColor(Color.WHITE); gravity = Gravity.CENTER
            setOnClickListener { finish() }
        }, FrameLayout.LayoutParams(dp(52), dp(52), Gravity.TOP or Gravity.END).apply { topMargin = dp(28); rightMargin = dp(10) })
        setContentView(root)
    }

    /** Over the lock screen: listen, answer, speak — here. */
    private fun startHere() {
        if (done || isFinishing) return
        build()
        GlowView.buzz(this, glow.style)
        val hi = if (store.lang == "en") "Yes? Tell me." else GlowView.of(glow.style).hello.random()
        answer.text = hi
        AnswerBar.listen(this, store, hi) { on -> if (!on) runOnUiThread { if (!isFinishing && rec == null) listen() } }
    }

    private fun listen() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED || !SpeechRecognizer.isRecognitionAvailable(this)) {
            said.text = t("Unlock the phone and open Habit to allow the microphone.", "ఫోన్ అన్‌లాక్ చేసి Habit తెరిచి మైక్ అనుమతి ఇవ్వండి."); return
        }
        AnswerBar.stop()
        val r = SpeechRecognizer.createSpeechRecognizer(this); rec = r
        said.text = t("Listening…", "వింటున్నాను…"); glow.thinking = false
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
                if (q.isNotEmpty()) ask(q) else said.text = t("Tap the light and speak", "వెలుగును నొక్కి మాట్లాడండి")
            }
            override fun onError(code: Int) { stopRec(); said.text = t("Didn't catch that — tap the light and speak", "వినబడలేదు — వెలుగును నొక్కి మాట్లాడండి") }
        })
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, if (store.lang == "en") "en-IN" else "te-IN")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        })
    }

    private fun stopRec() { val r = rec; rec = null; try { r?.cancel(); r?.destroy() } catch (e: Exception) { }; glow.setLevel(0f) }

    private fun ask(q: String) {
        said.text = q; answer.text = "…"; glow.thinking = true
        val b = brain ?: Brain(store).also { brain = it }
        b.ask(q + "\n(asked from the phone's lock screen: answer by voice, short; don't open apps or show private things)", { j: JSONObject ->
            runOnUiThread {
                glow.thinking = false
                val text = Talk.plain(j.optString("reply")).ifBlank { "🐾" }
                answer.text = text
                AnswerBar.listen(this, store, text) { on -> if (!on) runOnUiThread { if (!isFinishing && rec == null) listen() } }   // then it listens for more
            }
        }, { err -> runOnUiThread { glow.thinking = false; answer.text = err } })
    }

    override fun onPause() { super.onPause(); if (!done) { stopRec(); AnswerBar.stop() } }
    override fun onDestroy() { stopRec(); super.onDestroy() }
}
