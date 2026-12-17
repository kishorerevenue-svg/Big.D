package com.soulfriend.pet

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.SweepGradient
import android.graphics.Matrix
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.View
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * ✨ Habit's listening light (15 Dec, the owner: "like Gemini's light at the bottom when you call it — not a thin line;
 * several good designs, each with its own feel, voice and vibration"). It moves with the voice ([setLevel] 0..1) and
 * breathes while quiet. Styles are an open list: add one here and it appears in the picker by itself.
 */
class GlowView(ctx: Context, var style: String = "aurora", private val compact: Boolean = false) : View(ctx) {

    class Style(val id: String, val en: String, val te: String, val buzz: LongArray, val hello: List<String>)

    companion object {
        val STYLES = listOf(
            // (18 Dec, the owner: "a line at the bottom, like Gemini's") the first one, and the one Habit starts with
            Style("line", "Line — a bright flowing line along the bottom with a soft glow (like Gemini)", "గీత — కింద అంచున మెరిసే రంగుల గీత, మెత్తని వెలుగుతో (Gemini లాగా)",
                longArrayOf(0, 14, 50, 22), listOf("చెప్పండి 😊", "హా, వింటున్నాను", "ఏం కావాలి?")),
            Style("aurora", "Aurora — a soft coloured glow rising from the bottom (like Gemini)", "అరోరా — కింద నుండి లేచే రంగుల వెలుగు (Gemini లాగా)",
                longArrayOf(0, 18, 60, 28), listOf("చెప్పండి 😊", "హా, వింటున్నాను", "ఏం కావాలి?")),
            Style("waves", "Waves — flowing voice waves (like Siri)", "అలలు — గొంతుతో కదిలే అలలు (Siri లాగా)",
                longArrayOf(0, 12, 40, 12, 40, 12), listOf("చెప్పండి…", "వింటున్నాను, చెప్పండి", "హాయ్! ఏంటి?")),
            Style("orb", "Orb — a glowing ball that breathes with your voice", "గోళం — మీ గొంతుతో ఊపిరి పీల్చే వెలుగు బంతి",
                longArrayOf(0, 40), listOf("హా?", "చెప్పండి, నేనున్నాను", "ఏం చేయాలి?")),
            Style("bars", "Bars — a lively equaliser", "బార్స్ — ఉత్సాహంగా ఎగిరే గీతలు",
                longArrayOf(0, 10, 30, 10, 30, 10, 30, 10), listOf("రెడీ! చెప్పండి", "చెప్పండి బాస్", "ఆర్డర్ ఇవ్వండి!")),
            Style("edge", "Edge — the whole screen's border lights up", "అంచు — స్క్రీన్ అంచులన్నీ వెలుగుతాయి",
                longArrayOf(0, 25, 80, 25), listOf("వచ్చేశాను! చెప్పండి", "హా, చెప్పండి", "ఏం సహాయం కావాలి?")),
            Style("ripple", "Ripple — circles spreading like water", "తరంగాలు — నీటిలా వ్యాపించే వలయాలు",
                longArrayOf(0, 15, 120, 15), listOf("చెప్పండి", "వింటున్నాను…", "మాట్లాడండి")),
            Style("dots", "Dots — four bouncing dots", "చుక్కలు — ఎగిరే నాలుగు చుక్కలు",
                longArrayOf(0, 8, 25, 8, 25, 8, 25, 8), listOf("హాయ్! చెప్పండి", "రెడీ!", "చెప్పండి, వింటున్నాను")),
        )
        fun of(id: String) = STYLES.firstOrNull { it.id == id } ?: STYLES[0]

        /** The style's own little vibration when the light comes on. */
        fun buzz(ctx: Context, id: String) {
            try {
                val v = if (Build.VERSION.SDK_INT >= 31) (ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
                    else ctx.getSystemService(Vibrator::class.java)
                v.vibrate(VibrationEffect.createWaveform(of(id).buzz, -1))
            } catch (e: Exception) { }
        }
    }

    private val C = intArrayOf(Color.parseColor("#4F7CFF"), Color.parseColor("#9B5CFF"), Color.parseColor("#FF6FA0"), Color.parseColor("#F5C84A"), Color.parseColor("#3DD6F5"))
    private val d = resources.displayMetrics.density
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val m = Matrix()
    private var target = 0f
    private var lv = 0f
    private var t0 = System.nanoTime()
    var thinking = false                     // waiting for the answer: a slow, even pulse
    private val rings = ArrayList<FloatArray>()   // ripple: [radius, alpha]
    private var lastRing = 0f

    fun setLevel(v: Float) { target = v.coerceIn(0f, 1f) }

    override fun onDraw(c: Canvas) {
        val t = (System.nanoTime() - t0) / 1e9f
        val goal = if (thinking) 0.25f + 0.2f * sin(t * 3f) else target
        lv += (goal - lv) * 0.18f
        target *= 0.93f                       // falls back when the voice stops
        val w = width.toFloat(); val h = height.toFloat()
        if (w <= 0 || h <= 0) return
        if (compact) pocket(c, w, h, t) else when (style) {
            "waves" -> waves(c, w, h, t)
            "orb" -> orb(c, w, h, t)
            "bars" -> bars(c, w, h, t)
            "edge" -> edge(c, w, h, t)
            "ripple" -> ripple(c, w, h, t)
            "dots" -> dots(c, w, h, t)
            "line" -> line(c, w, h, t)
            else -> aurora(c, w, h, t)
        }
        postInvalidateOnAnimation()
    }

    private fun col(i: Int, a: Int) = (C[((i % C.size) + C.size) % C.size] and 0x00FFFFFF) or (a.coerceIn(0, 255) shl 24)

    /** The resting pill at the bottom (the pet in its pocket): a slowly flowing colour line with a soft halo. */
    private fun pocket(c: Canvas, w: Float, h: Float, t: Float) {
        val k = 0.5f + 0.5f * sin(t * 1.6f)
        val lw = w * (0.62f + 0.08f * k + 0.25f * lv); val x0 = (w - lw) / 2
        val off = (t * 90f) % (lw * 2)
        p.shader = LinearGradient(x0 - off, 0f, x0 - off + lw, 0f, intArrayOf(C[0], C[1], C[2], C[3], C[0]), null, Shader.TileMode.MIRROR)
        p.style = Paint.Style.FILL
        val bh = h * 0.34f + h * 0.2f * lv
        p.alpha = (70 + 50 * k).toInt(); c.drawRoundRect(RectF(x0 - 6 * d, h / 2 - bh, x0 + lw + 6 * d, h / 2 + bh), bh, bh, p)
        val th = 2.6f * d + 3f * d * lv
        p.alpha = 255; c.drawRoundRect(RectF(x0, h / 2 - th, x0 + lw, h / 2 + th), th, th, p)
        p.shader = null
    }

    /** Gemini's way: one bright line hugging the bottom edge, colours flowing along it, a low glow that rises with the voice. */
    private fun line(c: Canvas, w: Float, h: Float, t: Float) {
        p.style = Paint.Style.FILL
        val off = (t * 160f) % (w * 2)
        val flow = LinearGradient(-off, 0f, w * 1.2f - off, 0f, intArrayOf(C[0], C[1], C[2], C[3], C[4], C[0]), null, Shader.TileMode.MIRROR)
        // the soft glow above the line (taller and brighter while speaking)
        val gh = h * (0.35f + 0.65f * lv) + 6 * d * sin(t * 2.4f)
        p.shader = LinearGradient(0f, h - gh, 0f, h, intArrayOf(Color.TRANSPARENT, col(1, (60 + 120 * lv).toInt()), col(0, (120 + 110 * lv).toInt())), floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP)
        c.drawRect(0f, h - gh, w, h, p)
        // the line itself
        p.shader = flow
        val th = 3f * d + 3f * d * lv
        p.alpha = 255; c.drawRoundRect(RectF(0f, h - th, w, h), th, th, p)
        p.alpha = 120; c.drawRoundRect(RectF(0f, h - th * 2.6f, w, h), th * 2.6f, th * 2.6f, p)
        p.alpha = 255; p.shader = null
    }

    private fun aurora(c: Canvas, w: Float, h: Float, t: Float) {
        p.style = Paint.Style.FILL
        val n = 5
        for (i in 0 until n) {
            val cx = w * (0.1f + 0.8f * (0.5f + 0.5f * sin(t * (0.35f + i * 0.11f) + i * 1.7f)))
            val r = h * (0.55f + 0.55f * lv + 0.12f * sin(t * 1.3f + i))
            p.shader = RadialGradient(cx, h + r * 0.15f, max(1f, r), intArrayOf(col(i, (150 + 90 * lv).toInt()), col(i + 1, 60), col(i, 0)), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
            c.drawRect(0f, 0f, w, h, p)
        }
        // a bright line along the very bottom
        p.shader = LinearGradient(0f, 0f, w, 0f, intArrayOf(C[0], C[1], C[2], C[3]), null, Shader.TileMode.CLAMP)
        p.alpha = 230; c.drawRect(0f, h - 3 * d - 3 * d * lv, w, h, p)
        p.shader = null
    }

    private fun waves(c: Canvas, w: Float, h: Float, t: Float) {
        // a soft bed of light under the waves
        p.style = Paint.Style.FILL
        p.shader = LinearGradient(0f, h * 0.35f, 0f, h, intArrayOf(col(1, 0), col(1, 70 + (90 * lv).toInt())), null, Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, w, h, p)
        p.style = Paint.Style.STROKE; p.strokeCap = Paint.Cap.ROUND
        val mid = h * 0.62f
        for (k in 0 until 4) {
            val amp = (6 * d + lv * h * 0.33f) * (1f - k * 0.18f)
            val freq = (1.4f + k * 0.45f) * 2 * PI.toFloat() / w
            val ph = t * (2.2f + k * 0.7f) * (if (k % 2 == 0) 1 else -1)
            path.reset()
            var x = 0f
            while (x <= w) {
                val env = sin(PI.toFloat() * x / w)                // quiet at the sides, big in the middle
                val y = mid + amp * env * sin(freq * x + ph)
                if (x == 0f) path.moveTo(x, y) else path.lineTo(x, y)
                x += 6 * d
            }
            p.strokeWidth = (3.2f - k * 0.5f) * d
            p.shader = LinearGradient(0f, 0f, w, 0f, intArrayOf(col(k, 230), col(k + 1, 230), col(k + 2, 230)), null, Shader.TileMode.CLAMP)
            c.drawPath(path, p)
        }
        p.shader = null
    }

    private fun orb(c: Canvas, w: Float, h: Float, t: Float) {
        p.style = Paint.Style.FILL
        val cx = w / 2; val cy = h * 0.58f
        val r = 34 * d + lv * 34 * d + 4 * d * sin(t * 2.2f)
        p.shader = RadialGradient(cx, cy, r * 2.6f, intArrayOf(col(1, 120 + (80 * lv).toInt()), col(0, 40), col(0, 0)), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, r * 2.6f, p)
        val sw = SweepGradient(cx, cy, intArrayOf(C[0], C[1], C[2], C[3], C[0]), null)
        m.setRotate(t * 70f, cx, cy); sw.setLocalMatrix(m)
        p.shader = sw; c.drawCircle(cx, cy, r, p)
        p.shader = RadialGradient(cx - r * 0.3f, cy - r * 0.35f, r, intArrayOf(Color.argb(210, 255, 255, 255), Color.argb(0, 255, 255, 255)), null, Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, r, p)
        p.shader = null
    }

    private fun bars(c: Canvas, w: Float, h: Float, t: Float) {
        p.style = Paint.Style.FILL
        val n = 9; val bw = 9 * d; val gap = 8 * d
        val total = n * bw + (n - 1) * gap; var x = (w - total) / 2
        val base = h * 0.7f
        p.shader = RadialGradient(w / 2, h, w * 0.6f, intArrayOf(col(0, 80 + (80 * lv).toInt()), col(1, 0)), null, Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, w, h, p)
        for (i in 0 until n) {
            val centre = 1f - abs(i - (n - 1) / 2f) / (n / 2f) * 0.6f
            val bh = 8 * d + (h * 0.5f) * centre * (0.15f + lv) * (0.6f + 0.4f * abs(sin(t * (5f + i * 0.9f) + i)))
            p.shader = LinearGradient(0f, base - bh, 0f, base, intArrayOf(col(i + 2, 255), col(i, 255)), null, Shader.TileMode.CLAMP)
            c.drawRoundRect(RectF(x, base - bh, x + bw, base), bw / 2, bw / 2, p)
            x += bw + gap
        }
        p.shader = null
    }

    private fun edge(c: Canvas, w: Float, h: Float, t: Float) {
        val cx = w / 2; val cy = h / 2
        val sw = SweepGradient(cx, cy, intArrayOf(C[0], C[1], C[2], C[3], C[4], C[0]), null)
        m.setRotate(t * 60f, cx, cy); sw.setLocalMatrix(m)
        p.shader = sw; p.style = Paint.Style.STROKE
        val rr = 28 * d
        for ((wide, a) in listOf(26f to 50, 14f to 110, 5f to 255)) {
            p.strokeWidth = (wide + 18 * lv) * d; p.alpha = a
            c.drawRoundRect(RectF(0f, 0f, w, h), rr, rr, p)
        }
        p.shader = null; p.alpha = 255
    }

    private fun ripple(c: Canvas, w: Float, h: Float, t: Float) {
        val cx = w / 2; val cy = h * 0.95f
        if (t - lastRing > 0.9f - 0.6f * lv) { rings.add(floatArrayOf(18 * d, 230f)); lastRing = t }
        p.style = Paint.Style.STROKE
        val it = rings.iterator(); var i = 0
        while (it.hasNext()) {
            val r = it.next()
            r[0] += (2.2f + 4f * lv) * d; r[1] -= 3.2f
            if (r[1] <= 0 || r[0] > max(w, h)) { it.remove(); continue }
            p.strokeWidth = (3 + 3 * lv) * d; p.color = col(i++, r[1].toInt())
            c.drawCircle(cx, cy, r[0], p)
        }
        p.style = Paint.Style.FILL
        p.shader = RadialGradient(cx, cy, 70 * d + 50 * d * lv, intArrayOf(col(0, 200), col(1, 0)), null, Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, 70 * d + 50 * d * lv, p); p.shader = null
    }

    private fun dots(c: Canvas, w: Float, h: Float, t: Float) {
        p.style = Paint.Style.FILL
        val r = 9 * d; val gap = 30 * d; val x0 = w / 2 - gap * 1.5f; val base = h * 0.62f
        for (i in 0 until 4) {
            val jump = (6 * d + lv * 26 * d) * abs(sin(t * 5f + i * 0.8f))
            val rr = r * (1f + 0.25f * lv)
            p.color = col(i, 255)
            c.drawCircle(x0 + i * gap, base - jump, rr, p)
            p.color = col(i, 60); c.drawCircle(x0 + i * gap, base - jump, rr * 2f, p)
        }
    }
}
