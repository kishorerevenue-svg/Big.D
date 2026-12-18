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
import kotlin.math.cos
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

        /** (18 Dec, the owner: "many kinds inside the bar") styles made only for the power-button bar; with every pet
         *  light above they are its open list (more can be added here, nothing else to change). id, English, Telugu */
        val BAR_ONLY = listOf(
            Triple("bars", "Voice bars (Gemini)", "గొంతు బార్లు (Gemini)"),
            Triple("spectrum", "Spectrum — a rainbow equaliser, mirrored", "స్పెక్ట్రమ్ — రంగుల ఈక్వలైజర్, అద్దంలా"),
            Triple("pulse", "Heartbeat — a pulse line that jumps with the voice", "గుండె చప్పుడు — గొంతుతో ఎగిరే పల్స్ గీత"),
            Triple("sparkle", "Sparkles — little stars twinkling", "మెరుపులు — మిణుకుమనే చిన్న నక్షత్రాలు"),
            Triple("comet", "Comet — a bright comet running to and fro", "తోకచుక్క — అటూ ఇటూ పరుగెత్తే తోకచుక్క"),
            Triple("beads", "Beads — a row of beads bouncing like a wave", "పూసలు — అలలా ఎగిరే పూసల వరుస"),
            Triple("flame", "Flame — colour flames rising from below", "జ్వాల — కింద నుంచి లేచే రంగుల మంటలు"),
            Triple("neon", "Neon — a neon tube wave", "నియాన్ — నియాన్ ట్యూబ్ అల"),
        )
        /** every style the bar can have, in order: its own first, then the pet's lights */
        fun barStyles(te: Boolean): List<Pair<String, String>> =
            BAR_ONLY.map { it.first to (if (te) it.third else it.second).substringBefore(" —") } +
            STYLES.filter { s -> BAR_ONLY.none { it.first == s.id } }.map { it.id to (if (te) it.te else it.en).substringBefore(" —") }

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

    /** (18 Dec, the owner with Gemini's bar beside ours: "the listening inside the bar, in 6-7 styles") drawn small,
     *  inside the power-button bar, in the style chosen for the bar ([Store.assistStyle]); the pet keeps its own light. */
    var pill = false

    override fun onDraw(c: Canvas) {
        val t = (System.nanoTime() - t0) / 1e9f
        val goal = if (thinking) 0.25f + 0.2f * sin(t * 3f) else target
        lv += (goal - lv) * 0.18f
        target *= 0.93f                       // falls back when the voice stops
        val w = width.toFloat(); val h = height.toFloat()
        if (w <= 0 || h <= 0) return
        if (pill) { inPill(c, w, h, t); postInvalidateOnAnimation(); return }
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

    /** Every style, small, inside the bar (the middle of Gemini's bar shows its live voice bars like this). */
    private fun inPill(c: Canvas, w: Float, h: Float, t: Float) {
        val cy = h / 2
        when (style) {
            "waves" -> {
                p.style = Paint.Style.STROKE; p.strokeCap = Paint.Cap.ROUND
                for (k in 0 until 3) {
                    val amp = (2 * d + lv * h * 0.38f) * (1f - k * 0.25f); val ph = t * (3f + k) * (if (k % 2 == 0) 1 else -1)
                    path.reset(); var x = 0f
                    while (x <= w) { val y = cy + amp * sin(PI.toFloat() * x / w) * sin(x / w * 2 * PI.toFloat() * (1.5f + k * 0.4f) + ph); if (x == 0f) path.moveTo(x, y) else path.lineTo(x, y); x += 4 * d }
                    p.strokeWidth = (2.6f - k * 0.6f) * d; p.color = col(k, 235); c.drawPath(path, p)
                }
            }
            "dots" -> {
                p.style = Paint.Style.FILL; val gap = 22 * d; val x0 = w / 2 - gap * 1.5f
                for (i in 0 until 4) { val j = (2 * d + lv * h * 0.32f) * abs(sin(t * 5f + i * 0.8f)); p.color = col(i, 255); c.drawCircle(x0 + i * gap, cy - j + 3 * d, 5.5f * d * (1f + 0.25f * lv), p) }
            }
            "orb" -> {
                p.style = Paint.Style.FILL; val r = min(h * 0.42f, 10 * d + lv * 10 * d + 1.5f * d * sin(t * 2.2f))
                p.shader = RadialGradient(w / 2, cy, r * 2.4f, intArrayOf(col(1, 140 + (80 * lv).toInt()), col(0, 0)), null, Shader.TileMode.CLAMP); c.drawCircle(w / 2, cy, r * 2.4f, p)
                val sw = SweepGradient(w / 2, cy, intArrayOf(C[0], C[1], C[2], C[3], C[0]), null); m.setRotate(t * 90f, w / 2, cy); sw.setLocalMatrix(m)
                p.shader = sw; c.drawCircle(w / 2, cy, r, p); p.shader = null
            }
            "line", "edge" -> {
                if (style == "edge") {   // the bar's own outline lights up and turns
                    val sw = SweepGradient(w / 2, cy, intArrayOf(C[0], C[1], C[2], C[3], C[4], C[0]), null); m.setRotate(t * 80f, w / 2, cy); sw.setLocalMatrix(m)
                    p.shader = sw; p.style = Paint.Style.STROKE; p.strokeWidth = (2f + 3f * lv) * d; c.drawRoundRect(RectF(2 * d, 2 * d, w - 2 * d, h - 2 * d), h / 2, h / 2, p); p.shader = null
                } else {
                    val off = (t * 140f) % (w * 2)
                    p.shader = LinearGradient(-off, 0f, w * 1.2f - off, 0f, intArrayOf(C[0], C[1], C[2], C[3], C[4], C[0]), null, Shader.TileMode.MIRROR)
                    p.style = Paint.Style.FILL; val th = 2f * d + 6f * d * lv
                    p.alpha = 90; c.drawRoundRect(RectF(w * 0.06f, cy - th * 2.2f, w * 0.94f, cy + th * 2.2f), th * 2.2f, th * 2.2f, p)
                    p.alpha = 255; c.drawRoundRect(RectF(w * 0.06f, cy - th, w * 0.94f, cy + th), th, th, p); p.shader = null
                }
            }
            "aurora" -> {
                p.style = Paint.Style.FILL
                for (i in 0 until 4) {
                    val cx = w * (0.15f + 0.7f * (0.5f + 0.5f * sin(t * (0.6f + i * 0.17f) + i * 1.7f))); val r = h * (0.6f + 0.7f * lv)
                    p.shader = RadialGradient(cx, cy, max(1f, r), intArrayOf(col(i, (140 + 100 * lv).toInt()), col(i, 0)), null, Shader.TileMode.CLAMP); c.drawRect(0f, 0f, w, h, p)
                }
                p.shader = null
            }
            "ripple" -> {
                if (t - lastRing > 0.7f - 0.45f * lv) { rings.add(floatArrayOf(4 * d, 230f)); lastRing = t }
                p.style = Paint.Style.STROKE; val it = rings.iterator(); var i = 0
                while (it.hasNext()) { val r = it.next(); r[0] += (1.2f + 2.5f * lv) * d; r[1] -= 6f; if (r[1] <= 0 || r[0] > w / 2) { it.remove(); continue }; p.strokeWidth = 2 * d; p.color = col(i++, r[1].toInt()); c.drawCircle(w / 2, cy, r[0], p) }
            }
            "spectrum" -> {
                p.style = Paint.Style.FILL; val n = 21; val bw = 4f * d; val gap = 3.2f * d
                var x = (w - (n * bw + (n - 1) * gap)) / 2
                for (i in 0 until n) {
                    val e = 0.25f + 0.75f * abs(sin(t * (3.5f + (i % 5) * 0.9f) + i * 0.6f))
                    val bh = max(4 * d, h * 0.4f * (0.15f + lv) * e)
                    p.shader = LinearGradient(0f, cy - bh, 0f, cy + bh, intArrayOf(col(i, 255), col(i + 2, 255), col(i, 255)), null, Shader.TileMode.CLAMP)
                    c.drawRoundRect(RectF(x, cy - bh, x + bw, cy + bh), bw / 2, bw / 2, p); x += bw + gap
                }
                p.shader = null
            }
            "pulse" -> {
                p.style = Paint.Style.STROKE; p.strokeCap = Paint.Cap.ROUND; p.strokeJoin = Paint.Join.ROUND; p.strokeWidth = 2.6f * d
                path.reset(); var x = 0f; val beat = (t * 0.6f) % 1f
                while (x <= w) {
                    val u = x / w; val dd = u - beat
                    val spike = if (abs(dd) < 0.06f) sin(dd / 0.06f * PI.toFloat() * 2) * h * 0.42f * (0.25f + lv) else 0f
                    val y = cy - spike + 1.5f * d * sin(u * 30f + t * 4f) * lv
                    if (x == 0f) path.moveTo(x, y) else path.lineTo(x, y); x += 2 * d
                }
                p.shader = LinearGradient(0f, 0f, w, 0f, intArrayOf(C[0], C[1], C[2]), null, Shader.TileMode.CLAMP); c.drawPath(path, p); p.shader = null
            }
            "sparkle" -> {
                p.style = Paint.Style.FILL
                for (i in 0 until 16) {
                    val sx = w * ((i * 0.618f) % 1f); val sy = h * (0.2f + 0.6f * ((i * 0.37f + 0.2f) % 1f))
                    val tw = 0.5f + 0.5f * sin(t * (2.5f + i % 4) + i * 1.3f); val r = (1.5f + 3.5f * tw * (0.4f + lv)) * d
                    p.color = col(i, (120 + 135 * tw).toInt()); path.reset()
                    path.moveTo(sx, sy - r * 2); path.lineTo(sx + r * 0.5f, sy - r * 0.5f); path.lineTo(sx + r * 2, sy); path.lineTo(sx + r * 0.5f, sy + r * 0.5f)
                    path.lineTo(sx, sy + r * 2); path.lineTo(sx - r * 0.5f, sy + r * 0.5f); path.lineTo(sx - r * 2, sy); path.lineTo(sx - r * 0.5f, sy - r * 0.5f); path.close()
                    c.drawPath(path, p)
                }
            }
            "comet" -> {
                p.style = Paint.Style.FILL; val u = 0.5f + 0.5f * sin(t * (1.6f + 1.4f * lv)); val hx = w * (0.08f + 0.84f * u)
                val dir = if (cos(t * (1.6f + 1.4f * lv)) >= 0) 1 else -1
                for (k in 0 until 18) { val x = hx - dir * k * 6 * d; val r = (5f + 5f * lv) * d * (1f - k / 20f); p.color = col(k / 4, (230 * (1f - k / 18f)).toInt()); c.drawCircle(x, cy + sin(t * 6f + k * 0.4f) * 2 * d * lv, r, p) }
            }
            "beads" -> {
                p.style = Paint.Style.FILL; val n = 15; val gap = w / (n + 1)
                for (i in 0 until n) { val y = cy - sin(t * 5f - i * 0.55f) * h * 0.32f * (0.15f + lv); p.color = col(i, 255); c.drawCircle(gap * (i + 1), y, (3.2f + 1.8f * lv) * d, p) }
            }
            "flame" -> {
                p.style = Paint.Style.FILL; val n = 18; val fw = w / n
                for (i in 0 until n) {
                    val fh = h * (0.2f + 0.7f * (0.2f + lv) * (0.5f + 0.5f * abs(sin(t * (4f + i % 3) + i * 1.1f))))
                    p.shader = LinearGradient(0f, h, 0f, h - fh, intArrayOf(col(i, 230), col(i + 1, 120), col(i + 2, 0)), null, Shader.TileMode.CLAMP)
                    path.reset(); val x = i * fw; path.moveTo(x, h); path.quadTo(x + fw * 0.1f, h - fh * 0.6f, x + fw / 2, h - fh); path.quadTo(x + fw * 0.9f, h - fh * 0.6f, x + fw, h); path.close(); c.drawPath(path, p)
                }
                p.shader = null
            }
            "neon" -> {
                p.style = Paint.Style.STROKE; p.strokeCap = Paint.Cap.ROUND
                path.reset(); var x = w * 0.05f
                while (x <= w * 0.95f) { val y = cy + sin(x / w * 4 * PI.toFloat() + t * 4f) * h * 0.3f * (0.15f + lv); if (x <= w * 0.05f + 0.1f) path.moveTo(x, y) else path.lineTo(x, y); x += 3 * d }
                val gc = col(((t * 0.5f).toInt()) % 5, 255)
                p.color = gc; p.alpha = 60; p.strokeWidth = 12 * d; c.drawPath(path, p)
                p.alpha = 130; p.strokeWidth = 6 * d; c.drawPath(path, p)
                p.color = Color.WHITE; p.alpha = 255; p.strokeWidth = 2 * d; c.drawPath(path, p)
            }
            else -> {   // "bars": Gemini's live voice bars (white, quiet at the sides, tall in the middle)
                p.style = Paint.Style.FILL; val n = 13; val bw = 3.2f * d; val gap = 7f * d
                var x = (w - (n * bw + (n - 1) * gap)) / 2
                for (i in 0 until n) {
                    val centre = 1f - abs(i - (n - 1) / 2f) / (n / 2f) * 0.65f
                    val bh = max(5 * d, h * 0.72f * centre * (0.18f + lv) * (0.55f + 0.45f * abs(sin(t * (5f + i * 0.7f) + i))))
                    p.color = if (lv > 0.08f) col(i, 255) else Color.argb(235, 255, 255, 255)
                    c.drawRoundRect(RectF(x, cy - bh / 2, x + bw, cy + bh / 2), bw / 2, bw / 2, p); x += bw + gap
                }
            }
        }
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
