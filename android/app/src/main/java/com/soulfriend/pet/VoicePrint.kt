package com.soulfriend.pet

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.log2
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * The owner's voice print (fix #3): the owner says 5 sentences once; Habit keeps only a few numbers about how the voice
 * sounds (the shape of the voice and how high it is), never the sound itself, and only on this phone. Afterwards, while
 * the pet listens, it compares what it hears with those numbers: "it's the owner", "it's someone else" (only when it is
 * clearly different, e.g. a higher or lower voice), or "can't tell" (too short, too noisy, or not enrolled).
 * Version 1 works on the phone with no AI model; a trained voice model (Ear v2, Kaggle) can replace [features] later.
 */
object VoicePrint {
    private const val RATE = 16000
    private const val FRAME = 400          // 25 ms
    private const val HOP = 160            // 10 ms
    private const val NFFT = 512
    private const val MELS = 26
    private const val CEPS = 19            // c1..c19 (c0, the loudness, is left out)
    private const val KEY = "voice:print"

    /** The sentences the owner says once (about 4 seconds each). */
    val SENTENCES_TE = listOf(
        "హలో హ్యాబిట్, ఈరోజు వాతావరణం ఎలా ఉంది?",
        "నాకు రేపు ఉదయం ఆరు గంటలకు అలారం పెట్టు.",
        "మా అమ్మకి ఫోన్ చేసి నేను వస్తున్నానని చెప్పు.",
        "ఈ వారం ఆఫీసులో చాలా పని ఉంది, గుర్తు పెట్టుకో.",
        "ఒక మంచి పాట పెట్టు, కాసేపు విశ్రాంతి తీసుకుంటాను.")
    val SENTENCES_EN = listOf(
        "Hello Habit, how is the weather today?",
        "Set an alarm for six o'clock tomorrow morning.",
        "Call my mother and tell her I am coming.",
        "There is a lot of work at the office this week, remember it.",
        "Play a nice song, I want to relax for a while.")

    class Feat(val v: DoubleArray, val pitch: Double, val voiced: Int)

    // ---------------- the numbers from a piece of sound ----------------
    private val window = DoubleArray(FRAME) { 0.54 - 0.46 * cos(2 * PI * it / (FRAME - 1)) }
    private val melBank: Array<DoubleArray> by lazy {
        fun mel(f: Double) = 2595.0 * Math.log10(1 + f / 700.0)
        fun hz(m: Double) = 700.0 * (Math.pow(10.0, m / 2595.0) - 1)
        val lo = mel(100.0); val hi = mel(7600.0)
        val pts = DoubleArray(MELS + 2) { hz(lo + (hi - lo) * it / (MELS + 1)) }
        val bins = pts.map { it * NFFT / RATE }
        Array(MELS) { m ->
            DoubleArray(NFFT / 2 + 1) { k ->
                val a = bins[m]; val b = bins[m + 1]; val c = bins[m + 2]
                when { k < a || k > c -> 0.0; k <= b -> (k - a) / max(1e-9, b - a); else -> (c - k) / max(1e-9, c - b) }
            }
        }
    }

    private fun fft(re: DoubleArray, im: DoubleArray) {
        val n = re.size
        var j = 0
        for (i in 1 until n) {
            var bit = n shr 1
            while (j and bit != 0) { j = j xor bit; bit = bit shr 1 }
            j = j xor bit
            if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t }
        }
        var len = 2
        while (len <= n) {
            val ang = -2 * PI / len
            val wr = cos(ang); val wi = Math.sin(ang)
            var i = 0
            while (i < n) {
                var cr = 1.0; var ci = 0.0
                for (k in 0 until len / 2) {
                    val ur = re[i + k]; val ui = im[i + k]
                    val vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci
                    val vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr
                    re[i + k] = ur + vr; im[i + k] = ui + vi
                    re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi
                    val nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr
                }
                i += len
            }
            len = len shl 1
        }
    }

    /** How high the voice is in one frame (Hz), or 0 when it isn't a clear voiced sound. */
    private fun pitchOf(x: DoubleArray, from: Int): Double {
        val n = 640                                                   // 40 ms
        if (from + n + 230 > x.size) return 0.0
        val minLag = RATE / 400; val maxLag = RATE / 70
        var e0 = 0.0
        for (i in 0 until n) e0 += x[from + i] * x[from + i]
        if (e0 <= 0) return 0.0
        val rs = DoubleArray(maxLag + 1)
        var best = 0.0
        for (lag in minLag..maxLag) {
            var s = 0.0; var e1 = 0.0
            for (i in 0 until n) { s += x[from + i] * x[from + i + lag]; e1 += x[from + i + lag] * x[from + i + lag] }
            rs[lag] = s / sqrt(e0 * max(e1, 1e-9))
            if (rs[lag] > best) best = rs[lag]
        }
        if (best < 0.5) return 0.0
        // the SHORTEST repeat that is nearly as good (twice the repeat is just as good and would halve the pitch)
        for (lag in minLag..maxLag) if (rs[lag] >= best * 0.9 && (lag == minLag || rs[lag] >= rs[lag - 1]) && (lag == maxLag || rs[lag] >= rs[lag + 1])) return RATE.toDouble() / lag
        return 0.0
    }

    /** The voice numbers of 16 kHz 16-bit mono sound; null when there is too little clear talk in it. */
    fun features(pcm: ByteArray): Feat? {
        val n = pcm.size / 2
        if (n < RATE) return null                                     // under a second
        val x = DoubleArray(n) { ((pcm[2 * it].toInt() and 0xFF) or (pcm[2 * it + 1].toInt() shl 8)).toShort().toDouble() / 32768.0 }
        for (i in n - 1 downTo 1) x[i] = x[i] - 0.97 * x[i - 1]       // pre-emphasis
        val frames = (n - FRAME) / HOP
        if (frames < 50) return null
        val energy = DoubleArray(frames)
        for (f in 0 until frames) { var s = 0.0; val o = f * HOP; for (i in 0 until FRAME) s += x[o + i] * x[o + i]; energy[f] = 10 * Math.log10(s / FRAME + 1e-12) }
        val top = energy.sortedDescending()[max(0, frames / 20)]      // the loud end of the talk (not one click)
        val keep = (0 until frames).filter { energy[it] > top - 25 && energy[it] > -55 }
        if (keep.size < 60) return null                               // under 0.6 s of clear talk
        val sum = DoubleArray(CEPS); val sq = DoubleArray(CEPS)
        val re = DoubleArray(NFFT); val im = DoubleArray(NFFT); val logMel = DoubleArray(MELS)
        for (f in keep) {
            java.util.Arrays.fill(re, 0.0); java.util.Arrays.fill(im, 0.0)
            val o = f * HOP
            for (i in 0 until FRAME) re[i] = x[o + i] * window[i]
            fft(re, im)
            for (m in 0 until MELS) {
                var s = 0.0; val w = melBank[m]
                for (k in 0..NFFT / 2) if (w[k] > 0) s += w[k] * (re[k] * re[k] + im[k] * im[k])
                logMel[m] = ln(s + 1e-10)
            }
            for (c in 1..CEPS) {
                var s = 0.0
                for (m in 0 until MELS) s += logMel[m] * cos(PI * c * (m + 0.5) / MELS)
                sum[c - 1] += s; sq[c - 1] += s * s
            }
        }
        val k = keep.size.toDouble()
        val v = DoubleArray(CEPS * 2)
        for (c in 0 until CEPS) { val mu = sum[c] / k; v[c] = mu; v[CEPS + c] = sqrt(max(0.0, sq[c] / k - mu * mu)) }
        // how high the voice is: the middle of the clear voiced frames
        val pitches = ArrayList<Double>()
        var i = 0
        while (i < keep.size) { val p = pitchOf(x, keep[i] * HOP); if (p > 0) pitches.add(p); i += 3 }
        val pitch = if (pitches.size >= 8) pitches.sorted()[pitches.size / 2] else 0.0
        return Feat(v, pitch, keep.size)
    }

    // ---------------- the owner's print ----------------
    class Print(val mean: DoubleArray, val scale: DoubleArray, val pitch: Double, val limit: Double)

    fun enrolled(ctx: Context): Boolean = load(ctx) != null

    fun load(ctx: Context): Print? = try {
        val s = ChatDb.get(ctx).kv(KEY)
        if (s.isBlank()) null else JSONObject(s).let { o ->
            val m = o.getJSONArray("mean"); val sc = o.getJSONArray("scale")
            Print(DoubleArray(m.length()) { m.getDouble(it) }, DoubleArray(sc.length()) { sc.getDouble(it) }, o.optDouble("pitch", 0.0), o.getDouble("limit"))
        }
    } catch (e: Exception) { null }

    fun forget(ctx: Context) { try { ChatDb.get(ctx).setKv(KEY, "") } catch (e: Exception) { } }

    private fun semis(a: Double, b: Double) = if (a > 0 && b > 0) abs(12 * log2(a / b)) else 0.0

    private fun distance(p: Print, f: Feat): Double {
        var s = 0.0
        for (d in p.mean.indices) { val z = (f.v[d] - p.mean[d]) / p.scale[d]; s += z * z }
        val shape = sqrt(s / p.mean.size)
        return shape + semis(p.pitch, f.pitch) / 3.0                  // a voice 3 semitones higher or lower adds 1
    }

    /** A print from some of the owner's sentences (mean, how much each number moves, how high the voice is). */
    private fun printOf(fs: List<Feat>, limit: Double): Print {
        val dims = fs[0].v.size
        val mean = DoubleArray(dims) { d -> fs.sumOf { it.v[d] } / fs.size }
        // how much each number moves between the owner's own sentences (with a floor, so a few sentences don't make it too strict)
        val scale = DoubleArray(dims) { d ->
            val sd = if (fs.size > 1) sqrt(fs.sumOf { (it.v[d] - mean[d]) * (it.v[d] - mean[d]) } / (fs.size - 1)) else 0.0
            max(sd, if (d < CEPS) 0.8 else 0.4)
        }
        val ps = fs.map { it.pitch }.filter { it > 0 }.sorted()
        return Print(mean, scale, if (ps.isNotEmpty()) ps[ps.size / 2] else 0.0, limit)
    }

    /** Makes the print from the owner's sentences. Returns how many sentences were clear enough (needs 3). */
    fun enroll(ctx: Context, takes: List<ByteArray>): Int {
        val fs = takes.mapNotNull { features(it) }
        if (fs.size < 3) return fs.size
        // each sentence against a print made from the OTHER sentences: how far a new sentence of the owner can be
        val own = fs.indices.map { i -> distance(printOf(fs.filterIndexed { j, _ -> j != i }, 0.0), fs[i]) }
        val limit = max(1.8, own.maxOrNull()!! * 1.3 + 0.5)
        val p = printOf(fs, limit)
        val o = JSONObject().put("mean", JSONArray(p.mean.toList())).put("scale", JSONArray(p.scale.toList())).put("pitch", p.pitch).put("limit", limit)
            .put("made", System.currentTimeMillis()).put("takes", fs.size).put("v", 1)
        ChatDb.get(ctx).setKv(KEY, o.toString())
        return fs.size
    }

    /** true: the owner; false: clearly someone else; null: can't tell (not enrolled, too short, too noisy). */
    fun isOwner(ctx: Context, pcm: ByteArray?): Boolean? {
        if (pcm == null || pcm.size < RATE * 2) return null
        val p = load(ctx) ?: return null
        val last = if (pcm.size > RATE * 2 * 8) pcm.copyOfRange(pcm.size - RATE * 2 * 8, pcm.size) else pcm   // the last 8 seconds are enough
        val f = features(last) ?: return null
        val d = distance(p, f)
        if (p.pitch > 0 && f.pitch > 0 && semis(p.pitch, f.pitch) >= 6 && d > p.limit * 0.8) return false   // a much higher or lower voice
        return when { d <= p.limit -> true; d >= p.limit * 1.6 -> false; else -> null }   // "someone else" only when clearly far
    }

    // ---------------- "Only me" ----------------
    fun onlyMe(ctx: Context): Boolean = try { ChatDb.get(ctx).kv("voice:onlyMe") == "1" } catch (e: Exception) { false }
    fun setOnlyMe(ctx: Context, on: Boolean) { try { ChatDb.get(ctx).setKv("voice:onlyMe", if (on) "1" else "") } catch (e: Exception) { } }

    // ---------------- recording one sentence for the print (kept only in memory) ----------------
    /** Records up to [ms] of sound from the microphone, on a background thread; [done] gets it on the main thread. */
    @SuppressLint("MissingPermission")
    fun record(ms: Long, level: (Int) -> Unit, done: (ByteArray?) -> Unit) {
        val main = android.os.Handler(android.os.Looper.getMainLooper())
        Thread {
            val minBuf = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            val r = try { AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, max(minBuf, RATE)) } catch (e: Exception) { null }
            if (r == null || r.state != AudioRecord.STATE_INITIALIZED) { r?.release(); main.post { done(null) }; return@Thread }
            val out = java.io.ByteArrayOutputStream()
            try {
                r.startRecording()
                val buf = ByteArray(3200)
                val end = System.currentTimeMillis() + ms
                while (System.currentTimeMillis() < end) {
                    val n = r.read(buf, 0, buf.size)
                    if (n <= 0) continue
                    out.write(buf, 0, n)
                    var pk = 0; var i = 0
                    while (i + 1 < n) { pk = max(pk, abs(((buf[i].toInt() and 0xFF) or (buf[i + 1].toInt() shl 8)).toShort().toInt())); i += 2 }
                    val lv = min(100, pk * 100 / 12000)
                    main.post { level(lv) }
                }
            } catch (e: Exception) { }
            finally { try { r.stop() } catch (e: Exception) { }; r.release() }
            val b = out.toByteArray()
            main.post { done(if (b.isEmpty()) null else b) }
        }.apply { isDaemon = true; start() }
    }
}
