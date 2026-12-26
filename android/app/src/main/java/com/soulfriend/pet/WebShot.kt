package com.soulfriend.pet

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject
import java.io.File

/**
 * 🌐 A website's page, as the Habit server sees it for the person (website steps part 2, 26 Dec): the picture with its
 * yellow numbers, big on the screen. A tap on a box or a button in it only SAYS the same words the person could say
 * ("5 నొక్కు", "2 లో Ravi అని రాయి", "3 లో Guntur ఎంచుకో", "కిందికి") to the pet or the Habit AI chat that showed it,
 * so every safety step stays on the server: anything that would send is still shown first and pressed only after "అవును".
 * A password, OTP or PIN box is never written here either (the person does those on their own phone).
 */
object WebShot {
    /** Who hears the words a tap says: the floating pet, the assistant or the Habit AI chat that showed the picture. */
    @Volatile var onSay: ((String) -> Unit)? = null

    /** A "download" action from the website helper (its link is under /files/web/ and it says what is where in it). */
    fun isPage(store: Store, a: JSONObject) = a.optJSONObject("web") != null && a.optString("url").startsWith(store.server + "/files/web/")

    /** Opens the picture big (from its link, or from a file the chat already keeps). */
    fun open(ctx: Context, a: JSONObject, local: String = ""): Boolean = try {
        ctx.startActivity(Intent(ctx, WebShotActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra("url", a.optString("url")).putExtra("local", local).putExtra("web", (a.optJSONObject("web") ?: JSONObject()).toString()))
        true
    } catch (e: Exception) { false }

    /** The words a tap says, in the person's language. Null: nothing to say for it (a secret box). */
    fun words(te: Boolean, kind: String, n: Int, value: String = ""): String? = when (kind) {
        "button", "link" -> if (te) "$n నొక్కు" else "press $n"
        "field" -> if (value.isBlank()) null else if (te) "$n లో $value అని రాయి" else "fill $n with $value"
        "choice" -> if (value.isBlank()) null else if (te) "$n లో $value ఎంచుకో" else "choose $value in $n"
        "tick" -> if (te) "$n టిక్ చెయ్యి" else "tick $n"
        "down" -> if (te) "కిందికి" else "scroll down"
        "up" -> if (te) "పైకి" else "scroll up"
        "close" -> if (te) "సైట్ మూసెయ్యి" else "close the site"
        else -> null
    }

    /** The box under a tap at (x, y) in the picture's own pixels: the smallest one that holds it, a little slack around each. */
    fun hit(boxes: List<Box>, x: Float, y: Float): Box? {
        val slack = 10f
        return boxes.filter { x >= it.x - slack && x <= it.x + it.w + slack && y >= it.y - slack && y <= it.y + it.h + slack }
            .minByOrNull { b -> val cx = b.x + b.w / 2f; val cy = b.y + b.h / 2f; (cx - x) * (cx - x) + (cy - y) * (cy - y) + b.w * b.h / 50f }
    }

    class Box(val n: Int, val kind: String, val label: String, val x: Float, val y: Float, val w: Float, val h: Float, val secret: Boolean, val options: List<String>)

    fun boxes(web: JSONObject): List<Box> {
        val arr = web.optJSONArray("boxes") ?: return emptyList()
        return (0 until arr.length()).mapNotNull { i -> arr.optJSONObject(i)?.let { o ->
            val b = o.optJSONArray("box") ?: return@let null
            val opts = o.optJSONArray("options")
            Box(o.optInt("n"), o.optString("kind"), o.optString("label"), b.optDouble(0).toFloat(), b.optDouble(1).toFloat(), b.optDouble(2).toFloat(), b.optDouble(3).toFloat(),
                o.optBoolean("secret"), if (opts == null) emptyList() else (0 until opts.length()).map { opts.optString(it) })
        } }.filter { it.n > 0 && it.w > 0 && it.h > 0 }
    }
}

class WebShotActivity : Activity() {
    private lateinit var store: Store
    private var te = true
    private var boxes: List<WebShot.Box> = emptyList()
    private var picW = 412f
    private var bmp: Bitmap? = null
    private lateinit var pic: View
    private lateinit var note: TextView

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun t(en: String, tel: String) = if (te) tel else en

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        store = Store(this); te = store.lang != "en"
        val web = try { JSONObject(intent.getStringExtra("web") ?: "{}") } catch (e: Exception) { JSONObject() }
        boxes = WebShot.boxes(web); picW = web.optDouble("w", 412.0).toFloat()
        val part = web.optJSONObject("part")

        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.parseColor("#14182B")) }
        val head = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = 15f; setPadding(dp(14), dp(12), dp(14), dp(4))
            text = "🌐 " + web.optString("title").ifBlank { web.optString("host") } + (if (web.optString("host").isNotBlank()) "\n" + web.optString("host") else "")
        }
        note = TextView(this).apply {
            setTextColor(Color.parseColor("#FFD400")); textSize = 13.5f; setPadding(dp(14), 0, dp(14), dp(8))
            text = t("Tap a yellow number's box or button. Nothing is sent without your yes.", "పసుపు నంబర్ ఉన్న బాక్స్ లేదా బటన్ మీద నొక్కండి. మీ \"అవును\" లేకుండా ఏదీ పంపను.")
        }
        root.addView(head); root.addView(note)

        pic = object : View(this) {
            private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2f * resources.displayMetrics.density; color = Color.parseColor("#88FFD400") }
            override fun onMeasure(wm: Int, hm: Int) {
                val w = MeasureSpec.getSize(wm); val bm = bmp
                setMeasuredDimension(w, if (bm == null) dp(320) else (w.toFloat() * bm.height / bm.width).toInt())
            }
            override fun onDraw(c: Canvas) {
                val bm = bmp ?: return
                c.drawBitmap(bm, null, RectF(0f, 0f, width.toFloat(), height.toFloat()), null)
                val k = width / picW
                for (x in boxes) c.drawRoundRect(RectF(x.x * k - 3, x.y * k - 3, (x.x + x.w) * k + 3, (x.y + x.h) * k + 3), 8f, 8f, ring)
            }
        }
        pic.setOnTouchListener { v, e ->
            if (e.action == MotionEvent.ACTION_UP) { val k = picW / v.width; tapped(e.x * k, e.y * k); v.performClick() }
            true
        }
        val scroll = ScrollView(this).apply { addView(pic, FrameLayout.LayoutParams(-1, -2)) }
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))

        val bar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(dp(8), dp(6), dp(8), dp(10)); gravity = Gravity.CENTER }
        fun button(label: String, go: () -> Unit) = bar.addView(Button(this).apply { text = label; isAllCaps = false; setOnClickListener { go() } }, LinearLayout.LayoutParams(0, -2, 1f))
        val of = part?.optInt("of", 1) ?: 1
        if (of > 1 && (part?.optInt("at", 1) ?: 1) > 1) button(t("⬆️ Up", "⬆️ పైకి")) { say(WebShot.words(te, "up", 0)) }
        if (of > 1 && part?.optBoolean("end") != true) button(t("⬇️ Down", "⬇️ కిందికి")) { say(WebShot.words(te, "down", 0)) }
        button(t("💬 Back to chat", "💬 చాట్‌కి")) { finish() }
        root.addView(bar)
        setContentView(root)
        load(intent.getStringExtra("url") ?: "", intent.getStringExtra("local") ?: "")
    }

    private fun load(url: String, local: String) {
        Thread {
            val f = if (local.isNotBlank() && File(local).isFile) File(local)
                else if (url.startsWith(store.server + "/files/web/")) ShareFiles.download(this, url, "web-" + url.substringAfterLast('/').filter { it.isLetterOrDigit() || it == '.' }.take(40))
                else null
            val bm = try { f?.let { BitmapFactory.decodeFile(it.path) } } catch (e: Exception) { null }
            runOnUiThread {
                if (bm == null) { note.text = t("The picture has expired. Say \"show the page\".", "ఫోటో గడువు అయిపోయింది. \"పేజీ చూపించు\" అనండి."); return@runOnUiThread }
                bmp = bm; pic.requestLayout(); pic.invalidate()
            }
        }.start()
    }

    private fun tapped(x: Float, y: Float) {
        val b = WebShot.hit(boxes, x, y) ?: run { toast(t("Tap on a box or a button with a yellow number.", "పసుపు నంబర్ ఉన్న బాక్స్ లేదా బటన్ మీద నొక్కండి.")); return }
        val name = "${b.n}) " + b.label.ifBlank { "#${b.n}" }
        when (b.kind) {
            "field" -> {
                if (b.secret) { toast(t("🔒 A password / OTP box: do it yourself on your own phone. I never write those.", "🔒 ఇది పాస్‌వర్డ్ / OTP బాక్స్: మీ ఫోన్‌లో మీరే చేయండి. ఇది నేను ఎప్పుడూ రాయను.")); return }
                val box = EditText(this).apply { inputType = InputType.TYPE_CLASS_TEXT; setSingleLine(); hint = b.label }
                AlertDialog.Builder(this).setTitle(t("What to write in $name?", "$name లో ఏమి రాయాలి?")).setView(box)
                    .setPositiveButton(t("Write", "రాయి")) { _, _ -> say(WebShot.words(te, "field", b.n, box.text.toString().trim().take(200))) }
                    .setNegativeButton(t("Cancel", "వద్దు"), null).show()
            }
            "choice" -> {
                val opts = b.options.filter { it.isNotBlank() }
                if (opts.isEmpty()) { toast(name); return }
                AlertDialog.Builder(this).setTitle(t("Choose in $name", "$name లో ఎంచుకోండి")).setItems(opts.toTypedArray()) { _, i -> say(WebShot.words(te, "choice", b.n, opts[i])) }
                    .setNegativeButton(t("Cancel", "వద్దు"), null).show()
            }
            "tick" -> say(WebShot.words(te, "tick", b.n))
            "button", "link" -> AlertDialog.Builder(this).setTitle(t("Press $name?", "$name నొక్కాలా?"))
                .setMessage(t("If it would send something, I'll show you what goes and ask once more.", "ఏదైనా పంపేది అయితే, ఏమి వెళ్తుందో చూపించి మళ్ళీ అడుగుతాను."))
                .setPositiveButton(t("Press", "నొక్కు")) { _, _ -> say(WebShot.words(te, b.kind, b.n)) }
                .setNegativeButton(t("Cancel", "వద్దు"), null).show()
            else -> toast(name)
        }
    }

    private fun say(words: String?) {
        if (words.isNullOrBlank()) return
        val to = WebShot.onSay
        if (to == null) { toast(t("Say it to Habit: \"$words\"", "Habit కి చెప్పండి: \"$words\"")); return }
        to(words); toast("🐾 \"$words\""); finish()
    }

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()
}
