package com.soulfriend.pet

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.MotionEvent
import android.widget.EditText
import android.widget.Toast

/**
 * 🎤 Speak instead of typing (15 Dec, the owner: "to put it by voice, not typing — the words should appear there in the
 * box"). Every text box gets a small mic at its end: tap it and speak; the words appear in the box as you say them
 * (Telugu or English, long-press the mic to switch); tap again to stop. Then edit if you like, and send. One place, so
 * every box in the app works the same way.
 */
object Dictate {
    private var rec: SpeechRecognizer? = null
    private var box: EditText? = null
    private var base = ""
    private const val RED = 0xFFE5484D.toInt()

    private fun lang(ctx: Context): String {
        val p = ctx.getSharedPreferences("dictate", Context.MODE_PRIVATE)
        return p.getString("lang", null) ?: (if (Store(ctx).lang == "te") "te-IN" else "en-IN")
    }
    private fun te(ctx: Context) = Store(ctx).lang == "te"

    /** Puts the mic at the end of [e] (no change to the page's layout). [ink] is the mic's normal colour. */
    @SuppressLint("ClickableViewAccessibility")
    fun attach(e: EditText, ink: Int = 0xFF8A93A6.toInt()) {
        val ctx = e.context
        val d = ctx.getDrawable(R.drawable.ic_mic)?.mutate() ?: return
        val px = (22 * ctx.resources.displayMetrics.density).toInt()
        d.setBounds(0, 0, px, px); d.setTint(ink)
        e.setCompoundDrawablesRelative(e.compoundDrawablesRelative[0], e.compoundDrawablesRelative[1], d, e.compoundDrawablesRelative[3])
        e.compoundDrawablePadding = (8 * ctx.resources.displayMetrics.density).toInt()
        e.setTag(R.id.dictate_ink, ink)
        var downOnMic = false
        e.setOnTouchListener { v, ev ->
            val w = v.width; val end = w - v.paddingEnd - px - (10 * ctx.resources.displayMetrics.density).toInt()
            val onMic = ev.x >= end
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> { downOnMic = onMic; if (onMic) return@setOnTouchListener true }
                MotionEvent.ACTION_UP -> if (downOnMic && onMic) {
                    downOnMic = false
                    if (ev.eventTime - ev.downTime > 600) switchLang(ctx) else toggle(e)
                    return@setOnTouchListener true
                }
                MotionEvent.ACTION_CANCEL -> downOnMic = false
            }
            downOnMic
        }
    }

    private fun switchLang(ctx: Context) {
        val now = if (lang(ctx) == "te-IN") "en-IN" else "te-IN"
        ctx.getSharedPreferences("dictate", Context.MODE_PRIVATE).edit().putString("lang", now).apply()
        Toast.makeText(ctx, if (now == "te-IN") "🎤 తెలుగులో వింటుంది (మళ్ళీ నొక్కి పట్టుకుంటే English)" else "🎤 Listening in English (long-press again for Telugu)", Toast.LENGTH_SHORT).show()
    }

    private fun tint(e: EditText?, on: Boolean) {
        val d = e?.compoundDrawablesRelative?.getOrNull(2) ?: return
        d.setTint(if (on) RED else (e.getTag(R.id.dictate_ink) as? Int ?: Color.GRAY))
        e.invalidate()
    }

    fun listening() = rec != null

    /** Start listening into [e]; if it is already listening, stop. */
    fun toggle(e: EditText) {
        val ctx = e.context
        if (rec != null) { stop(); return }
        val a = ctx as? Activity
        if (ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            a?.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 4711)
            Toast.makeText(ctx, if (te(ctx)) "మైక్ అనుమతి ఇచ్చి, మళ్ళీ 🎤 నొక్కండి" else "Allow the mic, then tap 🎤 again", Toast.LENGTH_LONG).show(); return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(ctx)) {
            Toast.makeText(ctx, if (te(ctx)) "ఈ ఫోన్‌లో వాయిస్ టైపింగ్ లేదు (Google యాప్ అప్‌డేట్ చేయండి)" else "Voice typing isn't available on this phone (update the Google app)", Toast.LENGTH_LONG).show(); return
        }
        box = e
        val t = e.text?.toString().orEmpty()
        base = if (t.isBlank()) "" else t.trimEnd() + " "
        val r = SpeechRecognizer.createSpeechRecognizer(ctx); rec = r
        tint(e, true)
        e.hint.let { e.setTag(R.id.dictate_hint, it) }
        e.hint = if (te(ctx)) "🎤 వింటోంది… మాట్లాడండి" else "🎤 Listening… speak"
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(p: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) {}
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(t: Int, b: Bundle?) {}
            override fun onPartialResults(b: Bundle?) { show(b, false) }
            override fun onResults(b: Bundle?) { show(b, true); stop() }
            override fun onError(code: Int) {
                if (code == SpeechRecognizer.ERROR_NO_MATCH || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                    Toast.makeText(ctx, if (te(ctx)) "వినబడలేదు — మళ్ళీ 🎤 నొక్కి మాట్లాడండి" else "Didn't catch that — tap 🎤 and speak again", Toast.LENGTH_SHORT).show()
                stop()
            }
        })
        val l = lang(ctx)
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, l)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, l)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 4000L)
        })
    }

    private fun show(b: Bundle?, final: Boolean) {
        val e = box ?: return
        val said = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
        if (said.isEmpty()) return
        val txt = base + said
        e.setText(txt); e.setSelection(txt.length)
        if (final) base = txt + " "
    }

    fun stop() {
        val r = rec; rec = null
        try { r?.stopListening(); r?.destroy() } catch (x: Exception) { }
        val e = box; box = null
        if (e != null) {
            tint(e, false)
            (e.getTag(R.id.dictate_hint) as? CharSequence)?.let { e.hint = it }
        }
    }
}
