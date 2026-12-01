package com.soulfriend.pet

import android.content.Context
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.TextView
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
        // the top: three thin outlined rows (name · ? · arrow); the ? explains only while held
        m.add(window("mine", "📂", t("My programs", "నా ప్రోగ్రామ్‌లు"), recent(m).size.let { if (it == 0) "" else "$it" },
            t("Programs Habit wrote for you, typed here or asked by voice. Tap one to open, run, copy or save it.",
              "Habit మీకు రాసిన ప్రోగ్రామ్‌లు (టైప్ చేసినా, మాటతో అడిగినా). తెరవడానికి, రన్ చేయడానికి, కాపీ/సేవ్ చేయడానికి నొక్కండి.")) { body ->
            val mine = recent(m)
            if (mine.isEmpty()) body.addView(ui.text("—", 13f, Ui.MUTED))
            mine.forEachIndexed { i, o -> body.addView(programRow(o), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(if (i == 0) 0 else 6) }) }
        }, 4)
        m.add(thinRow("🏫", t("Code School", "కోడ్ స్కూల్"), t("25 lessons", "25 పాఠాలు"),
            t("25 short lessons: HTML (7), JavaScript (10), Python (8). Each task checks itself, and you can ask the teacher.",
              "25 చిన్న పాఠాలు: HTML (7), JavaScript (10), Python (8). ప్రతి టాస్క్ తనంతట తానే చెక్ అవుతుంది, టీచర్‌ని అడగొచ్చు."), "›") { SchoolActivity.open(m) }, 8)
        if (store.teamKey.isNotBlank()) m.add(window("room", "👨‍💻", t("Programmer room", "ప్రోగ్రామర్ గది"), "●",
            t("Only you see this: what the team is building, testing and updating now, newest first.",
              "మీకు మాత్రమే: టీమ్ ఇప్పుడు ఏం కడుతోంది, పరీక్షిస్తోంది, అప్‌డేట్ చేస్తోంది, కొత్తది ముందు.")) { body -> roomBody(body) }, 8)
        m.add(hero(), 30)
        m.add(starters(), 16)
        m.add(View(m), 90)
    }

    // ---------- the centre: greeting + a search-style box ----------
    private fun hero(): View = LinearLayout(m).apply {
        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
        val h = java.time.ZonedDateTime.now().hour
        val greet = when (h) { in 4..11 -> t("Good morning", "శుభోదయం"); in 12..15 -> t("Good afternoon", "శుభ మధ్యాహ్నం"); in 16..20 -> t("Good evening", "శుభ సాయంత్రం"); else -> t("Good night", "శుభ రాత్రి") }
        val me = try { if (ChatSync.isSetUp(m)) ChatSync.me(m).optString("name").trim().substringBefore(' ') else "" } catch (e: Exception) { "" }
        addView(ui.text(greet + (if (me.isNotBlank()) ", $me" else ""), 22f, Ui.INK).apply {
            gravity = Gravity.CENTER; typeface = android.graphics.Typeface.create(android.graphics.Typeface.SERIF, android.graphics.Typeface.BOLD)
        }, LinearLayout.LayoutParams(-1, -2))

        // the search box: 🔍 · words · 🎤 · ➤
        val field = android.widget.EditText(m).apply {
            hint = if (lang == "habit") t("What should change in Habit?", "Habit లో ఏం మారాలి?") else t("What program do you need?", "మీకు ఏ ప్రోగ్రామ్ కావాలి?"); setText(draft); background = null
            textSize = 15f; setTextColor(Ui.INK); setHintTextColor(Ui.MUTED); maxLines = 5; setPadding(m.dp(6), m.dp(10), m.dp(6), m.dp(10))
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            addTextChangedListener(object : android.text.TextWatcher {
                override fun afterTextChanged(s: android.text.Editable?) { draft = s?.toString().orEmpty() }
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            })
        }
        box = field
        val mic = Ico.view(m, R.drawable.ic_mic, Ui.INK, 18, 36, t("Speak", "మాట్లాడు"), ui.round(Ui.TEAL_SOFT, 18)).apply {
            setOnClickListener {
                background = ui.round(Ui.SUN_SOFT, 18)
                m.listen(onPartial = { w -> field.setText(w); field.setSelection(field.text.length) }, onDone = { w -> background = ui.round(Ui.TEAL_SOFT, 18); if (!w.isNullOrBlank()) { field.setText(w); field.setSelection(field.text.length) } })
            }
        }
        val send: View = if (busy) android.widget.ProgressBar(m).apply { isIndeterminate = true }
            else Ico.view(m, R.drawable.ic_send, Ui.ON_TEAL, 18, 36, t("Write it", "రాయి"), ui.round(Ui.TEAL, 18)).apply {
                setOnClickListener {
                    val want = field.text.toString().trim()
                    if (want.length < 4) { field.requestFocus(); return@setOnClickListener }
                    if (lang == "habit") change(want) else write(want)
                }
            }
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            background = ui.round(Ui.FIELD, 26, Ui.LINE); setPadding(m.dp(12), m.dp(3), m.dp(5), m.dp(3))
            addView(Ico.view(m, R.drawable.ic_search, Ui.MUTED, 18, 22, ""), LinearLayout.LayoutParams(m.dp(22), m.dp(22)))
            addView(field, LinearLayout.LayoutParams(0, -2, 1f))
            addView(mic, LinearLayout.LayoutParams(m.dp(36), m.dp(36)).apply { marginEnd = m.dp(5) })
            addView(send, LinearLayout.LayoutParams(m.dp(36), m.dp(36)))
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(16) })
        // the language: small thin pills
        val chips = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
        // (the owner also gets 🛠 Habit: a change to Habit itself goes to Habit's junior programmer)
        (listOf("auto" to t("Auto", "ఆటో"), "html" to "HTML", "javascript" to "JavaScript", "python" to "Python", "excel" to "Excel") +
            (if (store.teamKey.isNotBlank()) listOf("habit" to "🛠 Habit") else emptyList())).forEach { (k, label) ->
            chips.addView(pill(label, lang == k) { lang = k; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = m.dp(6) })
        }
        addView(android.widget.HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(chips) }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = m.dp(10) })
    }

    /** A thin outlined pill (filled when chosen). */
    private fun pill(label: String, on: Boolean, onClick: () -> Unit) = ui.text(label, 13f, if (on) Ui.ON_TEAL else Ui.INK).apply {
        gravity = Gravity.CENTER; setPadding(m.dp(12), m.dp(5), m.dp(12), m.dp(5))
        background = if (on) ui.round(Ui.TEAL, 16) else ui.round(android.graphics.Color.TRANSPARENT, 16, Ui.LINE)
        setOnClickListener { onClick() }
    }

    // ---------- quick starts: thin pills that fill the box with an example ----------
    private fun starters(): View {
        val ideas = listOf(
            "✨ " + t("New", "కొత్తది") to "",
            "🧮 " + t("Calculator", "కాలిక్యులేటర్") to t("A calculator for land area: cents, acres and square yards, both ways", "భూమి విస్తీర్ణం కాలిక్యులేటర్: సెంట్లు, ఎకరాలు, చదరపు గజాలు, రెండు వైపులా"),
            "📝 " + t("Form", "ఫారం") to t("A simple form page that collects name, phone and village, and shows a neat summary", "పేరు, ఫోన్, గ్రామం తీసుకుని చక్కని సారాంశం చూపించే చిన్న ఫారం పేజీ"),
            "🎲 " + t("Game", "ఆట") to t("A small fun quiz game in Telugu with 5 questions and a score", "5 ప్రశ్నలు, స్కోరుతో తెలుగులో చిన్న క్విజ్ ఆట"),
            "📊 Excel" to t("An Excel formula that adds up a column only for rows where the village is Pendurthi", "గ్రామం పెందుర్తి అయిన వరుసల్లో మాత్రమే కాలమ్ మొత్తం కలిపే ఎక్సెల్ ఫార్ములా"),
            "⏱ " + t("Timer", "టైమర్") to t("A countdown timer page with start, pause and reset buttons", "స్టార్ట్, పాజ్, రీసెట్ బటన్లతో కౌంట్‌డౌన్ టైమర్ పేజీ"))
        val row = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
        ideas.forEach { (label, example) ->
            row.addView(pill(label, false) {
                val f = box ?: return@pill
                f.setText(example); f.setSelection(f.text.length); f.requestFocus()
                (m.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showSoftInput(f, 0)
            }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = m.dp(8) })
        }
        return android.widget.HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(row) }
    }

    // ---------- thin rows ----------
    /** The row itself: icon + name (one line), a small note, the tiny ?, and the action mark. */
    private fun bar(icon: String, title: String, note: String, help: String, mark: TextView): LinearLayout = LinearLayout(m).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; minimumHeight = m.dp(44)
        addView(ui.text("$icon  $title", 14.5f, Ui.INK).apply { typeface = Fonts.semi(m); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }, LinearLayout.LayoutParams(0, -2, 1f))
        if (note.isNotBlank()) addView(ui.text(note, 12f, if (note == "●") 0xFF22C55E.toInt() else Ui.MUTED), LinearLayout.LayoutParams(-2, -2).apply { marginEnd = m.dp(8) })
        addView(helpDot(help), LinearLayout.LayoutParams(m.dp(20), m.dp(20)).apply { marginEnd = m.dp(8) })
        addView(mark, LinearLayout.LayoutParams(m.dp(26), m.dp(26)))
    }

    private fun mark(s: String) = ui.text(s, 15f, Ui.MUTED, bold = true).apply { gravity = Gravity.CENTER }

    private fun thinRow(icon: String, title: String, note: String, help: String, sign: String, onTap: () -> Unit): View =
        bar(icon, title, note, help, mark(sign)).apply {
            background = ui.round(android.graphics.Color.TRANSPARENT, 14, Ui.LINE); setPadding(m.dp(14), m.dp(2), m.dp(10), m.dp(2))
            setOnClickListener { onTap() }
        }

    /** The tiny ?: hold it and a little box flashes up with the explanation; let go and it's gone. */
    @android.annotation.SuppressLint("ClickableViewAccessibility")
    private fun helpDot(help: String): View = ui.text("?", 11f, Ui.MUTED, bold = true).apply {
        gravity = Gravity.CENTER; background = ui.round(android.graphics.Color.TRANSPARENT, 10, Ui.LINE); includeFontPadding = false
        contentDescription = help
        var pop: android.widget.PopupWindow? = null
        setOnTouchListener { v, e ->
            when (e.actionMasked) {
                android.view.MotionEvent.ACTION_DOWN -> {
                    val tip = ui.text(help, 13f, Ui.INK).apply {
                        setPadding(m.dp(12), m.dp(9), m.dp(12), m.dp(9)); background = ui.round(Ui.SURFACE, 12, Ui.LINE); elevation = m.dp(6).toFloat()
                        alpha = 0f; scaleX = 0.9f; scaleY = 0.9f
                    }
                    pop = android.widget.PopupWindow(tip, m.dp(240), LinearLayout.LayoutParams.WRAP_CONTENT, false).apply {
                        elevation = m.dp(6).toFloat(); isTouchable = false
                        showAsDropDown(v, -m.dp(220), m.dp(6))
                    }
                    tip.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(140).start()
                    v.parent?.requestDisallowInterceptTouchEvent(true)
                    true
                }
                android.view.MotionEvent.ACTION_UP, android.view.MotionEvent.ACTION_CANCEL -> { try { pop?.dismiss() } catch (x: Exception) { }; pop = null; true }
                else -> true
            }
        }
    }

    // ---------- a window: a thin outlined row that slides its body down like a curtain (⌄ open · — minimise) ----------
    private fun window(key: String, icon: String, title: String, note: String, help: String, fill: (LinearLayout) -> Unit): View = LinearLayout(m).apply {
        orientation = LinearLayout.VERTICAL
        background = ui.round(android.graphics.Color.TRANSPARENT, 14, Ui.LINE); setPadding(m.dp(14), m.dp(2), m.dp(10), m.dp(2))
        var open = db.kv("set:prog:$key") == "1"
        val body = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL; visibility = if (open) View.VISIBLE else View.GONE; setPadding(0, 0, m.dp(4), m.dp(10)) }
        var filled = false
        fun fillOnce() { if (!filled) { filled = true; fill(body) } }
        if (open) fillOnce()
        val mk = mark(if (open) "—" else "⌄")
        addView(bar(icon, title, note, help, mk).apply {
            setOnClickListener {
                open = !open
                db.setKv("set:prog:$key", if (open) "1" else "0")
                mk.text = if (open) "—" else "⌄"
                if (open) fillOnce()
                curtain(body, open)
            }
        })
        addView(body, LinearLayout.LayoutParams(-1, -2))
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

    /** 🛠 A change to Habit itself (owner): the junior programmer studies it now, tests a fix on a copy, Claude reviews, you approve. */
    private fun change(want: String) {
        busy = true; m.render()
        m.io.execute {
            val r = Net.post(store, "/api/workshop/request", JSONObject().put("text", want), mapOf("X-Admin-Key" to store.teamKey), 30_000)
            m.runOnUiThread {
                busy = false
                if (r.ok) {
                    draft = ""
                    db.setKv("set:prog:room", "1"); feedAt = 0
                    android.app.AlertDialog.Builder(m).setTitle("🛠 " + t("Noted for Habit", "Habit కోసం నోట్ చేశాం"))
                        .setMessage(t("The junior programmer has started on it: it finds the code, writes a fix and checks it. In a few minutes it shows in the Programmer room: tap ▶ Build test app, install the test app and try it, then 🚀 Release. Nothing changes for anyone until you release.",
                            "జూనియర్ ప్రోగ్రామర్ మొదలుపెట్టాడు: కోడ్ వెతికి, ఫిక్స్ రాసి, చెక్ చేస్తాడు. కొన్ని నిమిషాల్లో ప్రోగ్రామర్ గదిలో కనిపిస్తుంది: ▶ టెస్ట్ యాప్ నొక్కి, టెస్ట్ యాప్ ఇన్‌స్టాల్ చేసి ప్రయత్నించి, తర్వాత 🚀 విడుదల. మీరు విడుదల చేసే వరకు ఎవరికీ ఏదీ మారదు."))
                        .setPositiveButton(t("OK", "సరే"), null).show()
                } else m.toast(r.error(t("Couldn't send it. Please try again.", "పంపలేకపోయాం. మళ్ళీ ప్రయత్నించండి.")))
                m.render()
            }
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

    // ---------- 📂 my programs: one thin line each ----------
    private fun programRow(o: JSONObject): View = LinearLayout(m).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; minimumHeight = m.dp(38)
        background = ui.round(android.graphics.Color.TRANSPARENT, 10, Ui.LINE); setPadding(m.dp(10), 0, m.dp(10), 0)
        val l = o.optString("lang").lowercase()
        addView(ui.text(when (l) { "html" -> "HTML"; "python", "py" -> "PY"; "javascript", "js" -> "JS"; else -> "{ }" }, 10.5f, Ui.TEAL_DARK, bold = true), LinearLayout.LayoutParams(m.dp(38), -2))
        addView(ui.text(o.optString("title").ifBlank { t("Program", "ప్రోగ్రామ్") }, 13.5f, Ui.INK).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }, LinearLayout.LayoutParams(0, -2, 1f))
        addView(ui.text(java.text.SimpleDateFormat("d MMM", java.util.Locale.ENGLISH).format(java.util.Date(o.optLong("at"))) + "  ›", 11.5f, Ui.MUTED))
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
