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

    fun build() {
        m.pageHeader("💻 " + t("Program", "ప్రోగ్రామ్"), t("Tell Habit what program you need: it thinks it through, writes it and explains it. Learn to code too.",
            "మీకు ఏ ప్రోగ్రామ్ కావాలో చెప్పండి: Habit ఆలోచించి రాసి, వివరిస్తుంది. కోడింగ్ నేర్చుకోండి కూడా."))
        m.add(writeCard(), 12)
        val mine = recent(m)
        if (mine.isNotEmpty()) {
            m.add(ui.label(t("My programs", "నా ప్రోగ్రామ్‌లు")), 18)
            mine.forEach { o -> m.add(programRow(o), 8) }
        }
        m.add(schoolCard(), 18)
        if (store.teamKey.isNotBlank()) m.add(roomCard(), 14)
        m.add(View(m), 90)
    }

    // ---------- ✍️ write a program ----------
    private fun writeCard(): View = ui.card().apply {
        addView(ui.text("✍️ " + t("Write a program", "ప్రోగ్రామ్ రాయించు"), 16f, Ui.INK, bold = true))
        addView(ui.text(t("Say what it should do, in Telugu or English. Example: “a calculator for land area in cents and acres”.",
            "అది ఏం చేయాలో తెలుగులో లేదా ఇంగ్లీష్‌లో చెప్పండి. ఉదా: “సెంట్లు, ఎకరాల్లో భూమి విస్తీర్ణం లెక్కించే కాలిక్యులేటర్”."), 13f, Ui.MUTED),
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })
        val box = ui.input(t("What should the program do?", "ప్రోగ్రామ్ ఏం చేయాలి?"), draft, multi = true).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            minLines = 3
            addTextChangedListener(object : android.text.TextWatcher {
                override fun afterTextChanged(s: android.text.Editable?) { draft = s?.toString().orEmpty() }
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            })
        }
        addView(box, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
        // the language: Auto lets Habit choose (a page you can run on the phone when it fits)
        val chips = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
        listOf("auto" to t("Auto", "ఆటో"), "html" to "HTML page", "javascript" to "JavaScript", "python" to "Python", "excel" to t("Excel formula", "ఎక్సెల్ ఫార్ములా")).forEach { (k, label) ->
            chips.addView(ui.chip(label, lang == k) { lang = k; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = m.dp(8) })
        }
        addView(android.widget.HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(chips) },
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
        val go = ui.button(if (busy) "⏳ " + t("Thinking it through…", "ఆలోచిస్తోంది…") else "✨ " + t("Write it", "రాయి"), "primary") {
            if (busy) return@button
            val want = box.text.toString().trim()
            if (want.length < 4) { m.toast(t("Write what the program should do.", "ప్రోగ్రామ్ ఏం చేయాలో రాయండి.")); return@button }
            write(want)
        }
        addView(go, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(12) })
        if (busy) addView(ui.text(t("The deep brain plans it, writes it and checks it. This can take up to a minute.",
            "లోతైన మెదడు ప్లాన్ చేసి, రాసి, చెక్ చేస్తుంది. ఒక నిమిషం వరకు పట్టొచ్చు."), 12.5f, Ui.MUTED), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(6) })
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

    // ---------- 🏫 Code School ----------
    private fun schoolCard(): View = ui.card(Ui.TEAL_SOFT).apply {
        addView(ui.text("🏫 " + t("Code School", "కోడ్ స్కూల్"), 16f, Ui.INK, bold = true))
        addView(ui.text(t("25 short lessons: HTML (7), JavaScript (10), Python (8). Each has a task that checks itself, and a teacher you can ask.",
            "25 చిన్న పాఠాలు: HTML (7), JavaScript (10), Python (8). ప్రతిదానికి తనంతట తానే చెక్ అయ్యే టాస్క్, అడగడానికి టీచర్."), 13f, Ui.MUTED),
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })
        addView(ui.button(t("Start learning", "నేర్చుకోవడం మొదలుపెట్టు"), "primary") { SchoolActivity.open(m) }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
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

    private fun roomCard(): View = ui.card().apply {
        loadFeed()
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            addView(ui.text("👨‍💻 " + t("Programmer room", "ప్రోగ్రామర్ గది"), 16f, Ui.INK, bold = true), LinearLayout.LayoutParams(0, -2, 1f))
            addView(ui.text("● " + t("live", "లైవ్"), 12.5f, 0xFF22C55E.toInt(), bold = true))
        })
        addView(ui.text(t("What the team is building, testing and updating now (only you see this).", "టీమ్ ఇప్పుడు ఏం కడుతోంది, పరీక్షిస్తోంది, అప్‌డేట్ చేస్తోంది (మీకు మాత్రమే)."), 12.5f, Ui.MUTED),
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(2) })
        val f = feed
        val items = f?.optJSONArray("items")
        when {
            f == null -> addView(ui.text("⏳", 14f, Ui.MUTED), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
            f.optString("error").isNotBlank() -> addView(ui.text("⚠️ " + f.optString("error"), 13f, Ui.MUTED), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
            items != null -> for (i in 0 until minOf(5, items.length())) {
                val e = items.getJSONObject(i)
                val at = java.text.SimpleDateFormat("d MMM h:mm a", java.util.Locale.ENGLISH).format(java.util.Date(e.optLong("at")))
                addView(LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL
                    addView(ui.text(e.optString("icon", "•"), 15f, Ui.INK), LinearLayout.LayoutParams(m.dp(28), -2))
                    addView(ui.stack(ui.text(e.optString("title").take(140), 13.5f, Ui.INK).apply { maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END },
                        ui.text(at, 11.5f, Ui.MUTED)), LinearLayout.LayoutParams(0, -2, 1f))
                }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            }
        }
        addView(ui.button(t("Open the full room", "పూర్తి గది తెరువు")) { ProgrammerActivity.open(m) }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(12) })
    }
}
