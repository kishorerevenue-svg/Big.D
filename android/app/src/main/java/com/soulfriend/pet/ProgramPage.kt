package com.soulfriend.pet

import android.content.Context
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import org.json.JSONArray
import org.json.JSONObject

/**
 * 💻 The Program tab (bottom bar, left of Talk):
 *  1. ✍️ Write a program — say what it should do, pick a language (or Auto); the deep brains write it, explain it,
 *     and it opens in the code screen (copy, share, save, run JavaScript/HTML/Python safely on the phone).
 *  2. 📂 My programs — the last 12 programs Habit wrote for you (typed here or asked by voice), one tap to open again.
 *  3. 🏫 Code School — JavaScript, HTML and Python lessons with automatic checks.
 *  4. 👨‍💻 Programmer room (owner only) — the newest steps of the Habit team's work, live, and a button to the full room.
 */
class ProgramPage(private val m: MainActivity) {
    private val ui get() = m.ui
    private val store get() = m.store
    private fun t(en: String, te: String) = if (store.lang == "te") te else en

    private var lang = "auto"
    private var busy = false
    private var draft = ""
    private var feed: JSONObject? = null
    private var feedAt = 0L

    companion object {
        private const val PREFS = "programs"
        /** Keeps a program Habit wrote (called by the code screen), newest first, 12 at most. */
        fun remember(ctx: Context, title: String, lang: String, code: String, explain: String) {
            if (code.isBlank()) return
            try {
                val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                val old = JSONArray(p.getString("recent", "[]"))
                val out = JSONArray().put(JSONObject().put("title", title.take(80)).put("lang", lang.take(20)).put("code", code.take(20_000))
                    .put("explain", explain.take(1500)).put("at", System.currentTimeMillis()))
                for (i in 0 until old.length()) {
                    val o = old.getJSONObject(i)
                    if (o.optString("code") != code && out.length() < 12) out.put(o)
                }
                p.edit().putString("recent", out.toString()).apply()
            } catch (e: Exception) { }
        }
        fun recent(ctx: Context): List<JSONObject> = try {
            val a = JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("recent", "[]"))
            (0 until a.length()).map { a.getJSONObject(it) }
        } catch (e: Exception) { emptyList() }
    }

    private val db get() = ChatDb.get(m)
    private var box: android.widget.EditText? = null

    fun build() {
        // a quiet top (like Claude's): just the name, small
        m.add(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            addView(Ico.view(m, R.drawable.ic_code, Ui.TEAL_DARK, 18, 34, "", ui.round(Ui.TEAL_SOFT, 17)), LinearLayout.LayoutParams(m.dp(34), m.dp(34)))
            addView(ui.text(t("Habit Program", "Habit ప్రోగ్రామ్"), 14f, Ui.MUTED).apply { typeface = Fonts.semi(m) }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = m.dp(10) })
        }, 6)
        m.add(hero(), 34)
        m.add(cuteBoxes(), 22)
        m.add(window("mine", "📂", t("My programs", "నా ప్రోగ్రామ్‌లు"), recent(m).size.let { if (it == 0) t("none yet", "ఇంకా లేవు") else "$it" }, true) { body ->
            val mine = recent(m)
            if (mine.isEmpty()) body.addView(ui.text(t("Programs Habit writes for you (typed here or asked by voice) stay here.", "Habit మీకు రాసిన ప్రోగ్రామ్‌లు (ఇక్కడ టైప్ చేసినా, మాటతో అడిగినా) ఇక్కడ ఉంటాయి."), 13f, Ui.MUTED))
            mine.forEachIndexed { i, o -> body.addView(programRow(o), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(if (i == 0) 0 else 8) }) }
        }, 22)
        m.add(window("school", "🏫", t("Code School", "కోడ్ స్కూల్"), t("25 lessons", "25 పాఠాలు"), false) { body ->
            body.addView(ui.text(t("HTML (7), JavaScript (10), Python (8). Each lesson has a task that checks itself, and a teacher you can ask.",
                "HTML (7), JavaScript (10), Python (8). ప్రతి పాఠానికి తనంతట తానే చెక్ అయ్యే టాస్క్, అడగడానికి టీచర్."), 13f, Ui.MUTED))
            body.addView(ui.button(t("Start learning", "నేర్చుకోవడం మొదలుపెట్టు"), "primary") { SchoolActivity.open(m) }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
        }, 12)
        if (store.teamKey.isNotBlank()) m.add(window("room", "👨‍💻", t("Programmer room", "ప్రోగ్రామర్ గది"), "● " + t("live", "లైవ్"), false) { body -> roomBody(body) }, 12)
        m.add(View(m), 90)
    }

    // ---------- the centre: greeting + a search-style box (like Google / Claude) ----------
    private fun hero(): View = LinearLayout(m).apply {
        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
        addView(Ico.view(m, R.drawable.ic_code, Ui.SUN, 30, 64, "", ui.round(Ui.SUN_SOFT, 32)), LinearLayout.LayoutParams(m.dp(64), m.dp(64)))
        val h = java.time.ZonedDateTime.now().hour
        val greet = when (h) { in 4..11 -> t("Good morning", "శుభోదయం"); in 12..15 -> t("Good afternoon", "శుభ మధ్యాహ్నం"); in 16..20 -> t("Good evening", "శుభ సాయంత్రం"); else -> t("Good night", "శుభ రాత్రి") }
        val me = try { if (ChatSync.isSetUp(m)) ChatSync.me(m).optString("name").trim().substringBefore(' ') else "" } catch (e: Exception) { "" }
        addView(ui.text(greet + (if (me.isNotBlank()) ", $me" else ""), 25f, Ui.INK).apply {
            gravity = Gravity.CENTER; typeface = android.graphics.Typeface.create(android.graphics.Typeface.SERIF, android.graphics.Typeface.BOLD)
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(14) })
        addView(ui.text(t("What shall we build today?", "ఈరోజు ఏం తయారు చేద్దాం?"), 14.5f, Ui.MUTED).apply { gravity = Gravity.CENTER }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })

        // the search box: 🔍 · words · 🎤 · ➤
        val field = android.widget.EditText(m).apply {
            hint = t("Describe your program…", "మీ ప్రోగ్రామ్ గురించి చెప్పండి…"); setText(draft); background = null
            textSize = 15.5f; setTextColor(Ui.INK); setHintTextColor(Ui.MUTED); maxLines = 5; setPadding(m.dp(6), m.dp(12), m.dp(6), m.dp(12))
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            addTextChangedListener(object : android.text.TextWatcher {
                override fun afterTextChanged(s: android.text.Editable?) { draft = s?.toString().orEmpty() }
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            })
        }
        box = field
        val mic = Ico.view(m, R.drawable.ic_mic, Ui.INK, 20, 40, t("Speak", "మాట్లాడు"), ui.round(Ui.TEAL_SOFT, 20)).apply {
            setOnClickListener {
                background = ui.round(Ui.SUN_SOFT, 20)
                m.listen(onPartial = { w -> field.setText(w); field.setSelection(field.text.length) }, onDone = { w -> background = ui.round(Ui.TEAL_SOFT, 20); if (!w.isNullOrBlank()) { field.setText(w); field.setSelection(field.text.length) } })
            }
        }
        val send: View = if (busy) android.widget.ProgressBar(m).apply { isIndeterminate = true }
            else Ico.view(m, R.drawable.ic_send, Ui.ON_TEAL, 20, 40, t("Write it", "రాయి"), ui.round(Ui.TEAL, 20)).apply {
                setOnClickListener {
                    val want = field.text.toString().trim()
                    if (want.length < 4) { m.toast(t("Write what the program should do.", "ప్రోగ్రామ్ ఏం చేయాలో రాయండి.")); field.requestFocus(); return@setOnClickListener }
                    write(want)
                }
            }
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            background = ui.round(Ui.FIELD, 30, Ui.LINE); setPadding(m.dp(14), m.dp(4), m.dp(6), m.dp(4)); elevation = m.dp(3).toFloat()
            addView(Ico.view(m, R.drawable.ic_search, Ui.MUTED, 20, 24, ""), LinearLayout.LayoutParams(m.dp(24), m.dp(24)))
            addView(field, LinearLayout.LayoutParams(0, -2, 1f))
            addView(mic, LinearLayout.LayoutParams(m.dp(40), m.dp(40)).apply { marginEnd = m.dp(6) })
            addView(send, LinearLayout.LayoutParams(m.dp(40), m.dp(40)))
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(20) })
        if (busy) addView(ui.text("⏳ " + t("The deep brain is planning, writing and checking it (up to a minute)…", "లోతైన మెదడు ప్లాన్ చేసి, రాసి, చెక్ చేస్తోంది (ఒక నిమిషం వరకు)…"), 12.5f, Ui.MUTED).apply { gravity = Gravity.CENTER },
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
        // the language, small, under the box
        val chips = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
        listOf("auto" to t("Auto", "ఆటో"), "html" to "HTML", "javascript" to "JavaScript", "python" to "Python", "excel" to "Excel").forEach { (k, label) ->
            chips.addView(ui.chip(label, lang == k) { lang = k; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = m.dp(6) })
        }
        addView(android.widget.HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(chips) }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = m.dp(12) })
    }

    // ---------- cute boxes: start a new program in one tap ----------
    private fun cuteBoxes(): View {
        val ideas = listOf(
            Triple("✨", t("New", "కొత్తది"), ""),
            Triple("🧮", t("Calculator", "కాలిక్యులేటర్"), t("A calculator for land area: cents, acres and square yards, both ways", "భూమి విస్తీర్ణం కాలిక్యులేటర్: సెంట్లు, ఎకరాలు, చదరపు గజాలు, రెండు వైపులా")),
            Triple("📝", t("Form", "ఫారం"), t("A simple form page that collects name, phone and village, and shows a neat summary", "పేరు, ఫోన్, గ్రామం తీసుకుని చక్కని సారాంశం చూపించే చిన్న ఫారం పేజీ")),
            Triple("🎲", t("Game", "ఆట"), t("A small fun quiz game in Telugu with 5 questions and a score", "5 ప్రశ్నలు, స్కోరుతో తెలుగులో చిన్న క్విజ్ ఆట")),
            Triple("📊", "Excel", t("An Excel formula that adds up a column only for rows where the village is Pendurthi", "గ్రామం పెందుర్తి అయిన వరుసల్లో మాత్రమే కాలమ్ మొత్తం కలిపే ఎక్సెల్ ఫార్ములా")),
            Triple("⏱", t("Timer", "టైమర్"), t("A countdown timer page with start, pause and reset buttons", "స్టార్ట్, పాజ్, రీసెట్ బటన్లతో కౌంట్‌డౌన్ టైమర్ పేజీ")))
        val tints = listOf(0xFFFDE68A, 0xFFBFDBFE, 0xFFBBF7D0, 0xFFFBCFE8, 0xFFDDD6FE, 0xFFFED7AA).map { it.toInt() }
        val row = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
        ideas.forEachIndexed { i, (emoji, label, example) ->
            row.addView(LinearLayout(m).apply {
                orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
                background = ui.round(tints[i], 24); elevation = m.dp(2).toFloat()
                addView(ui.text(emoji, 26f, 0xFF111827.toInt()).apply { gravity = Gravity.CENTER })
                addView(ui.text(label, 12.5f, 0xFF1F2937.toInt(), bold = true).apply { gravity = Gravity.CENTER; maxLines = 1 }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = m.dp(4) })
                setOnClickListener {
                    animate().scaleX(0.92f).scaleY(0.92f).setDuration(90).withEndAction { animate().scaleX(1f).scaleY(1f).setDuration(120).start() }.start()
                    val f = box ?: return@setOnClickListener
                    f.setText(example); f.setSelection(f.text.length); f.requestFocus()
                    (m.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showSoftInput(f, 0)
                    m.scroll.smoothScrollTo(0, 0)
                }
            }, LinearLayout.LayoutParams(m.dp(88), m.dp(88)).apply { marginEnd = m.dp(10); topMargin = m.dp(4); bottomMargin = m.dp(6) })
        }
        return android.widget.HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; clipToPadding = false; addView(row) }
    }

    // ---------- a "window": a title bar (● ● ●, name, ⌄ / —) and a body that slides down like a curtain ----------
    private fun window(key: String, icon: String, title: String, note: String, openFirst: Boolean, fill: (LinearLayout) -> Unit): View = ui.card().apply {
        val saved = db.kv("set:prog:$key")
        var open = if (saved.isBlank()) openFirst else saved == "1"
        val body = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL; visibility = if (open) View.VISIBLE else View.GONE }
        var filled = false
        fun fillOnce() { if (!filled) { filled = true; fill(body) } }
        if (open) fillOnce()
        val ctl = ui.text(if (open) "—" else "⌄", 18f, Ui.INK, bold = true).apply { gravity = Gravity.CENTER; background = ui.round(Ui.TEAL_SOFT, 16) }
        val bar = LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            listOf(0xFFFF5F57, 0xFFFEBC2E, 0xFF28C840).forEach { c ->
                addView(View(m).apply { background = ui.round(c.toInt(), 5) }, LinearLayout.LayoutParams(m.dp(10), m.dp(10)).apply { marginEnd = m.dp(5) })
            }
            addView(ui.text("$icon  $title", 15.5f, Ui.INK, bold = true).apply { maxLines = 1 }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = m.dp(8) })
            addView(ui.text(note, 12.5f, if (key == "room") 0xFF22C55E.toInt() else Ui.MUTED, bold = key == "room"), LinearLayout.LayoutParams(-2, -2).apply { marginEnd = m.dp(10) })
            addView(ctl, LinearLayout.LayoutParams(m.dp(32), m.dp(32)))
            setOnClickListener {
                open = !open
                db.setKv("set:prog:$key", if (open) "1" else "0")
                ctl.text = if (open) "—" else "⌄"
                if (open) fillOnce()
                curtain(body, open)
            }
        }
        addView(bar)
        addView(body, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(12) })
    }

    /** Opens (slides down, fading in) or closes (rolls up) a window's body. */
    private fun curtain(body: View, open: Boolean) {
        val lp = body.layoutParams
        if (open) {
            val parent = body.parent as View
            body.measure(View.MeasureSpec.makeMeasureSpec(parent.width - parent.paddingLeft - parent.paddingRight, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED))
            val target = body.measuredHeight
            lp.height = 0; body.layoutParams = lp; body.visibility = View.VISIBLE; body.alpha = 0f
            android.animation.ValueAnimator.ofInt(0, target).apply {
                duration = 420; interpolator = android.view.animation.DecelerateInterpolator(1.6f)
                addUpdateListener { a -> lp.height = a.animatedValue as Int; body.alpha = a.animatedFraction; body.translationY = -m.dp(14) * (1 - a.animatedFraction); body.layoutParams = lp }
                addListener(object : android.animation.AnimatorListenerAdapter() {
                    override fun onAnimationEnd(a: android.animation.Animator) { lp.height = LinearLayout.LayoutParams.WRAP_CONTENT; body.layoutParams = lp; body.alpha = 1f; body.translationY = 0f }
                })
            }.start()
        } else {
            android.animation.ValueAnimator.ofInt(body.height, 0).apply {
                duration = 280; interpolator = android.view.animation.AccelerateInterpolator()
                addUpdateListener { a -> lp.height = a.animatedValue as Int; body.alpha = 1 - a.animatedFraction; body.layoutParams = lp }
                addListener(object : android.animation.AnimatorListenerAdapter() {
                    override fun onAnimationEnd(a: android.animation.Animator) { body.visibility = View.GONE; lp.height = LinearLayout.LayoutParams.WRAP_CONTENT; body.layoutParams = lp; body.alpha = 1f }
                })
            }.start()
        }
    }

    private fun write(want: String) {
        busy = true; m.render()
        val how = when (lang) {
            "html" -> " Write it as one HTML page (with its CSS and JavaScript inside) that runs on the phone."
            "javascript" -> " Write it in JavaScript."
            "python" -> " Write it in Python."
            "excel" -> " Give the Excel formula(s), and say which cell each goes in."
            else -> " Choose the best language; when it fits, prefer one HTML page that runs on the phone."
        }
        val ask = "Write a program for me (use the \"code\" action, think it through step by step, keep it correct and simple, " +
            "with short comments and a short explanation in my language).$how\nWhat it should do: $want"
        Brain(store).ask(ask, onReply = { json ->
            busy = false
            val acts = json.optJSONArray("actions") ?: JSONArray()
            val code = (0 until acts.length()).map { acts.optJSONObject(it) }.firstOrNull { it?.optString("type") == "code" && it.optString("code").isNotBlank() }
            if (code != null) {
                draft = ""
                CodeActivity.open(m, code)
            } else {
                val r = json.optString("reply").ifBlank { t("Habit couldn't write it this time. Please try again.", "ఈసారి రాయలేకపోయింది. మళ్ళీ ప్రయత్నించండి.") }
                android.app.AlertDialog.Builder(m).setTitle("💻 " + t("Program", "ప్రోగ్రామ్")).setMessage(r).setPositiveButton(t("OK", "సరే"), null).show()
            }
            m.render()
        }, onError = { err -> busy = false; m.toast(err); m.render() }, local = false)
    }

    // ---------- 📂 my programs ----------
    private fun programRow(o: JSONObject): View = ui.card().apply {
        val l = o.optString("lang").lowercase()
        val badge = ui.text(when (l) { "html" -> "</>"; "python", "py" -> "Py"; "javascript", "js" -> "JS"; else -> "{ }" }, 13f, android.graphics.Color.WHITE, bold = true).apply {
            gravity = Gravity.CENTER; background = ui.round(when (l) { "html" -> 0xFFE34F26.toInt(); "python", "py" -> 0xFF3776AB.toInt(); "javascript", "js" -> 0xFFB8860B.toInt(); else -> Ui.TEAL_DARK }, 12)
        }
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            addView(badge, LinearLayout.LayoutParams(m.dp(42), m.dp(42)))
            addView(ui.stack(ui.text(o.optString("title").ifBlank { t("Program", "ప్రోగ్రామ్") }, 15f, Ui.INK, bold = true),
                ui.text(java.text.SimpleDateFormat("d MMM, h:mm a", java.util.Locale.ENGLISH).format(java.util.Date(o.optLong("at"))) + " · " + o.optString("lang"), 12.5f, Ui.MUTED)),
                LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = m.dp(12) })
            addView(ui.text("›", 22f, Ui.MUTED, bold = true))
        })
        setOnClickListener { CodeActivity.open(m, o) }
    }

    // ---------- 👨‍💻 Programmer room (owner) ----------
    private fun loadFeed() {
        if (System.currentTimeMillis() - feedAt < 30_000) return
        feedAt = System.currentTimeMillis()
        m.io.execute {
            val r = Net.get(store, "/api/dev/feed?n=5", mapOf("X-Admin-Key" to store.teamKey))
            m.runOnUiThread { feed = if (r.ok) r.json else JSONObject().put("error", r.error(t("Couldn't reach the server.", "సర్వర్ అందలేదు."))); if (m.tab == "code") m.render() }
        }
    }

    private fun roomBody(body: LinearLayout) {
        loadFeed()
        body.addView(ui.text(t("What the team is building, testing and updating now (only you see this).", "టీమ్ ఇప్పుడు ఏం కడుతోంది, పరీక్షిస్తోంది, అప్‌డేట్ చేస్తోంది (మీకు మాత్రమే)."), 12.5f, Ui.MUTED))
        val f = feed
        val items = f?.optJSONArray("items")
        when {
            f == null -> body.addView(ui.text("⏳", 14f, Ui.MUTED), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
            f.optString("error").isNotBlank() -> body.addView(ui.text("⚠️ " + f.optString("error"), 13f, Ui.MUTED), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
            items != null -> for (i in 0 until minOf(5, items.length())) {
                val e = items.getJSONObject(i)
                val at = java.text.SimpleDateFormat("d MMM h:mm a", java.util.Locale.ENGLISH).format(java.util.Date(e.optLong("at")))
                body.addView(LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL
                    addView(ui.text(e.optString("icon", "•"), 15f, Ui.INK), LinearLayout.LayoutParams(m.dp(28), -2))
                    addView(ui.stack(ui.text(e.optString("title").take(140), 13.5f, Ui.INK).apply { maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END },
                        ui.text(at, 11.5f, Ui.MUTED)), LinearLayout.LayoutParams(0, -2, 1f))
                }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            }
        }
        body.addView(ui.button(t("Open the full room", "పూర్తి గది తెరువు")) { ProgrammerActivity.open(m) }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(12) })
    }
}
