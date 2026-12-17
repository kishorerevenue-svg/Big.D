package com.soulfriend.pet

import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject
import java.security.MessageDigest

/**
 * 📲 A program Habit wrote, as a mini-app: its own icon on the home screen, opening full-screen like an app, with its
 * own place to keep its data (each mini-app has its own storage). It runs like the code screen's Run: no internet,
 * no files, no way into Habit or the phone.
 */
class MiniAppActivity : Activity() {
    private var web: WebView? = null

    companion object {
        private const val PREFS = "miniapps"
        private val COLORS = intArrayOf(0xFF2563EB.toInt(), 0xFF16A34A.toInt(), 0xFFD97706.toInt(), 0xFFDB2777.toInt(), 0xFF7C3AED.toInt(), 0xFF0891B2.toInt())

        /** Keeps the program and asks the home screen for its icon. */
        fun make(ctx: Context, title: String, lang: String, code: String) {
            val te = Store(ctx).lang == "te"
            val l = lang.lowercase()
            if (l !in setOf("html", "javascript", "js")) { Toast.makeText(ctx, if (te) "HTML లేదా JavaScript ప్రోగ్రామ్‌లే యాప్ అవుతాయి" else "Only HTML or JavaScript programs can become an app", Toast.LENGTH_LONG).show(); return }
            val id = MessageDigest.getInstance("SHA-256").digest(code.toByteArray()).joinToString("") { "%02x".format(it) }.take(12)
            val name = title.trim().ifBlank { "Mini app" }.take(24)
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString(id, JSONObject().put("title", name).put("lang", l).put("code", code).put("at", System.currentTimeMillis()).toString()).apply()
            val sm = ctx.getSystemService(ShortcutManager::class.java)
            if (Build.VERSION.SDK_INT < 26 || sm == null || !sm.isRequestPinShortcutSupported) {
                Toast.makeText(ctx, if (te) "ఈ ఫోన్ హోమ్ స్క్రీన్ ఐకాన్ అనుమతించదు; ప్రోగ్రామ్ పేజీ › నా ప్రోగ్రామ్‌ల నుంచి తెరవండి" else "This phone doesn't allow home-screen icons; open it from Program › My programs", Toast.LENGTH_LONG).show(); return
            }
            val info = ShortcutInfo.Builder(ctx, "mini-$id").setShortLabel(name).setLongLabel(name)
                .setIcon(Icon.createWithBitmap(icon(name, COLORS[(id.take(2).toInt(16)) % COLORS.size])))
                .setIntent(Intent(ctx, MiniAppActivity::class.java).setAction(Intent.ACTION_VIEW).putExtra("id", id)).build()
            try {
                sm.requestPinShortcut(info, null)
                Toast.makeText(ctx, if (te) "“$name” హోమ్ స్క్రీన్‌కి వస్తోంది (ఫోన్ అడిగితే ‘Add’ నొక్కండి)" else "“$name” is going on your home screen (tap ‘Add’ if the phone asks)", Toast.LENGTH_LONG).show()
            } catch (e: Exception) { Toast.makeText(ctx, if (te) "ఐకాన్ పెట్టలేకపోయాం" else "Couldn't add the icon", Toast.LENGTH_LONG).show() }
        }

        /** A round-cornered square in the app's colour with the name's first letter. */
        private fun icon(name: String, color: Int): Bitmap {
            val b = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888)
            val c = Canvas(b)
            c.drawRoundRect(RectF(0f, 0f, 192f, 192f), 48f, 48f, Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color })
            val first = name.trim().let { s -> if (s.isEmpty()) "★" else String(Character.toChars(s.codePointAt(0))).uppercase() }
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = Color.WHITE; textSize = 100f; textAlign = Paint.Align.CENTER; isFakeBoldText = true }
            c.drawText(first, 96f, 96f - (p.descent() + p.ascent()) / 2, p)
            return b
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = intent.getStringExtra("id").orEmpty().filter { it.isLetterOrDigit() }.take(12)
        if (id.isBlank()) {
            showMenu()
            return
        }
        val app = try { JSONObject(getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(id, null) ?: "") } catch (e: Exception) { null }
        if (app == null) { Toast.makeText(this, "This mini-app isn't on the phone any more.", Toast.LENGTH_LONG).show(); finish(); return }
        val title = app.optString("title")
        if (Build.VERSION.SDK_INT >= 28) setTaskDescription(ActivityManager.TaskDescription(title))
        val w = WebView(this)
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true            // its own saved data (only this mini-app's)
            blockNetworkLoads = true            // no internet
            allowFileAccess = false; allowContentAccess = false
        }
        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, req: android.webkit.WebResourceRequest) = true   // it can't leave its page
        }
        val code = app.optString("code")
        val page = if (app.optString("lang") == "html") CodeActivity.withFix(code) else """<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;background:#0b1220;color:#e6edf6;font-family:system-ui,sans-serif}h1{font-size:18px;padding:14px 16px;margin:0;background:#0f2a4d}pre{padding:14px 16px;white-space:pre-wrap;font:14px/1.5 ui-monospace,monospace}</style></head>
<body><h1></h1><pre id="o"></pre><script>document.querySelector("h1").textContent=document.title;const o=document.getElementById("o");const out=(...a)=>{o.textContent+=a.map(x=>typeof x==="object"?JSON.stringify(x):String(x)).join(" ")+"\n"};console.log=out;console.error=out;console.warn=out;window.onerror=m=>out("Error: "+m);</script>
<script>""" + code.replace("</script", "<\\/script") + "</script></body></html>"
        // each mini-app has its own address, so its saved data stays its own
        w.loadDataWithBaseURL("https://$id.mini.habit.local/", page.replace("<title></title>", "<title>$title</title>"), "text/html", "utf-8", null)
        web = w
        setContentView(w)
        title.let { t -> if (app.optString("lang") != "html") w.post { w.evaluateJavascript("document.title=" + JSONObject.quote(t) + ";document.querySelector('h1')&&(document.querySelector('h1').textContent=" + JSONObject.quote(t) + ")", null) } }
    }

    private fun showMenu() {
        val store = Store(this)
        val te = store.lang == "te"
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xFF0B1220.toInt())
            setPadding(0, 0, 0, 32)
        }
        val titleBar = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xFF0F2A4D.toInt())
            setPadding(32, 40, 32, 28)
        }
        titleBar.addView(TextView(this).apply {
            text = if (te) "📲 హేబిట్ మినీ యాప్‌లు" else "📲 Habit Mini Apps"
            setTextColor(Color.WHITE)
            textSize = 20f
            setTypeface(null, android.graphics.Typeface.BOLD)
        })
        titleBar.addView(TextView(this).apply {
            text = if (te) "ప్రత్యేక మినీ యాప్‌లు మరియు మీ ప్రోగ్రామ్‌లు" else "Built-in mini-apps & your programs"
            setTextColor(0xFF94A3B8.toInt())
            textSize = 14f
            setPadding(0, 6, 0, 0)
        })
        root.addView(titleBar, LinearLayout.LayoutParams(-1, -2))

        val scroll = ScrollView(this)
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 24, 24, 24)
        }

        content.addView(TextView(this).apply {
            text = if (te) "ఫీచర్ చేసినవి" else "Featured Mini-Apps"
            setTextColor(0xFF38BDF8.toInt())
            textSize = 14f
            setTypeface(null, android.graphics.Typeface.BOLD)
            setPadding(0, 0, 0, 12)
        })

        val cropCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xFF0F2A4D.toInt())
            setPadding(24, 20, 24, 20)
            isClickable = true
            setOnClickListener { CropCalendarActivity.open(this@MiniAppActivity) }
        }
        cropCard.addView(TextView(this).apply {
            text = "🌾 " + if (te) "పంటల క్యాలెండర్ (రైతుల కోసం)" else "Crop Calendar for Farmers"
            setTextColor(Color.WHITE)
            textSize = 16f
            setTypeface(null, android.graphics.Typeface.BOLD)
        })
        cropCard.addView(TextView(this).apply {
            text = if (te) "ప్రతి నెలా వేయాల్సిన పంటలు, సాగు పనులు" else "Month-wise crop guide and farming calendar"
            setTextColor(0xFF94A3B8.toInt())
            textSize = 13f
            setPadding(0, 4, 0, 0)
        })
        content.addView(cropCard, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, 0, 0, 24) })

        val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val all = prefs.all
        if (all.isNotEmpty()) {
            content.addView(TextView(this).apply {
                text = if (te) "మీ సేవ్ చేసిన యాప్‌లు" else "Your Saved Apps"
                setTextColor(0xFF38BDF8.toInt())
                textSize = 14f
                setTypeface(null, android.graphics.Typeface.BOLD)
                setPadding(0, 0, 0, 12)
            })
            for ((savedId, value) in all) {
                if (value !is String) continue
                val appObj = try { JSONObject(value) } catch (e: Exception) { continue }
                val appTitle = appObj.optString("title").ifBlank { "Mini App" }
                val appLang = appObj.optString("lang").uppercase()

                val appCard = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setBackgroundColor(0xFF0F2A4D.toInt())
                    setPadding(24, 16, 24, 16)
                    isClickable = true
                    setOnClickListener {
                        val intent = Intent(this@MiniAppActivity, MiniAppActivity::class.java).putExtra("id", savedId)
                        startActivity(intent)
                    }
                }
                appCard.addView(TextView(this).apply {
                    text = "📱 $appTitle ($appLang)"
                    setTextColor(Color.WHITE)
                    textSize = 15f
                    setTypeface(null, android.graphics.Typeface.BOLD)
                })
                content.addView(appCard, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, 0, 0, 12) })
            }
        }

        scroll.addView(content, LinearLayout.LayoutParams(-1, -2))
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    override fun onBackPressed() { val w = web; if (w != null && w.canGoBack()) w.goBack() else @Suppress("DEPRECATION") super.onBackPressed() }
    override fun onDestroy() { try { web?.destroy() } catch (e: Exception) { }; super.onDestroy() }
}
