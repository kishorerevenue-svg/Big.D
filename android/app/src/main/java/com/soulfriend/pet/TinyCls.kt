package com.soulfriend.pet

import android.content.Context
import org.json.JSONObject
import java.text.Normalizer
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.sqrt

/**
 * 🧩 Habit's tiny classifiers on the phone (26 Dec): free, instant, offline — the same features and hash as
 * server/tiny/train.py and server/tinycls.js. Models in assets/tiny/<name>.json (scam, doc).
 */
object TinyCls {
    class Model(val labels: List<String>, val b: Int, val scale: FloatArray, val bias: FloatArray, val w: ByteArray)
    data class Result(val label: String, val p: Float, val all: List<Pair<String, Float>>)
    private val models = HashMap<String, Model?>()

    private fun load(ctx: Context, name: String): Model? = synchronized(models) {
        if (models.containsKey(name)) return models[name]
        val m = try {
            val o = JSONObject(ctx.assets.open("tiny/$name.json").bufferedReader().use { it.readText() })
            val lab = o.getJSONArray("labels").let { a -> (0 until a.length()).map { a.getString(it) } }
            val sc = o.getJSONArray("scale").let { a -> FloatArray(a.length()) { a.getDouble(it).toFloat() } }
            val bi = o.getJSONArray("bias").let { a -> FloatArray(a.length()) { a.getDouble(it).toFloat() } }
            Model(lab, o.getInt("B"), sc, bi, android.util.Base64.decode(o.getString("w"), android.util.Base64.DEFAULT))
        } catch (e: Exception) { null }
        models[name] = m; m
    }

    private fun keep(cp: Int): Boolean {
        if (Character.isLetterOrDigit(cp)) return true
        return when (Character.getType(cp).toByte()) {
            Character.NON_SPACING_MARK, Character.COMBINING_SPACING_MARK, Character.ENCLOSING_MARK, Character.LETTER_NUMBER, Character.OTHER_NUMBER -> true
            else -> false
        }
    }
    fun norm(t: String): String {
        val s = Normalizer.normalize(t, Normalizer.Form.NFC).lowercase()
        val sb = StringBuilder()
        s.codePoints().forEach { cp -> if (keep(cp)) sb.appendCodePoint(cp) else sb.append(' ') }
        return sb.toString().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
    }
    private fun fnv(s: String): Long {
        var h = 0x811C9DC5L
        for (b in s.toByteArray(Charsets.UTF_8)) { h = h xor (b.toLong() and 0xFF); h = (h * 0x01000193L) and 0xFFFFFFFFL }
        return h
    }
    private fun feats(text: String, b: Int): Map<Int, Double> {
        val t = norm(text); val out = HashMap<Int, Int>()
        fun add(s: String) { val k = (fnv(s) % b).toInt(); out[k] = (out[k] ?: 0) + 1 }
        val cps = " $t ".codePoints().toArray()
        for (n in 2..4) for (i in 0..cps.size - n) add("c" + String(cps, i, n))
        val ws = t.split(" ").filter { it.isNotEmpty() }
        for (w in ws) add("w$w")
        for (i in 0 until ws.size - 1) add("b" + ws[i] + " " + ws[i + 1])
        val v = out.mapValues { 1 + ln(it.value.toDouble()) }
        val s = sqrt(v.values.sumOf { it * it }).takeIf { it > 0 } ?: 1.0
        return v.mapValues { it.value / s }
    }
    fun classify(ctx: Context, name: String, text: String): Result? {
        if (text.isBlank()) return null
        val m = load(ctx, name) ?: return null
        val f = feats(text, m.b); val c = m.labels.size
        val z = DoubleArray(c) { k -> var s = 0.0; val row = k * m.b; for ((i, x) in f) s += m.w[row + i] * x; s * m.scale[k] + m.bias[k] }
        val mx = z.maxOrNull() ?: 0.0; val e = z.map { exp(it - mx) }; val sum = e.sum()
        val all = m.labels.mapIndexed { i, l -> l to (e[i] / sum).toFloat() }.sortedByDescending { it.second }
        return Result(all[0].first, all[0].second, all)
    }
}
