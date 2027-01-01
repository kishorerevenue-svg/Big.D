package com.soulfriend.pet

import android.app.AlertDialog
import android.app.DownloadManager
import android.content.Intent
import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * 💼 Work (పని): letters, office letters, programs and files in ONE list, like WhatsApp's chats. Every one is a
 * conversation, newest on top, in thin rows (icon · name · its last line · time). Tap a row to open its chat; the
 * + button starts a new one; ⋮ holds the rest (old files, the library, office details, Code School, Programmer room).
 */
class WorkPage(private val m: MainActivity) {
    private val ui get() = m.ui
    private val store get() = m.store
    private fun t(en: String, te: String) = if (store.lang == "te") te else en

    var view = ""                 // "" = the list · "letter" = the letter chat · "program" = the program chat
    private var filter = "all"    // all · letters · programs
    private var searching = false
    private var q = ""

    private class Row(val kind: String, val icon: String, val tint: Int, val ink: Int, val title: String, val line: String, val at: Long,
                      val fresh: Boolean = false, val open: () -> Unit, val more: (() -> Unit)? = null)

    fun build() {
        when (view) {
            "letter" -> { m.letter.build(); return }
            "program" -> { m.program.chat(); return }
            // 🧩 the programs' home: My programs, Code School, the Model box (it was built but never opened — 11 Dec)
            "models" -> {
                m.add(LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    addView(Ico.view(m, R.drawable.ic_back, Ui.INK, 22, 40, t("Back", "వెనక్కి")) { view = ""; m.render(); m.scrollTop() }, LinearLayout.LayoutParams(m.dp(40), m.dp(40)))
                    addView(ui.text("🧩 " + t("Model box & programs", "మోడల్ బాక్స్ & ప్రోగ్రామ్‌లు"), 17f, Ui.INK, bold = true).apply { setPadding(m.dp(8), 0, 0, 0) }, LinearLayout.LayoutParams(0, -2, 1f))
                }, 0)
                m.program.build(); return
            }
        }
        top()
        m.workExtras()            // 💬 the section's chat box and 🗂 the office desk card, under the title (1 Jan)
        val box = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL }
        listBox = box
        fill(box)
        m.add(box, 4)
        m.add(View(m), 130)       // (room under the last row: the + button doesn't cover its date)
    }

    private var listBox: LinearLayout? = null
    private fun fill(box: LinearLayout) {
        box.removeAllViews()
        val rows = rows().filter { r ->
            (filter == "all" || (filter == "letters" && r.kind == "letter") || (filter == "programs" && r.kind == "program")) &&
                (q.isBlank() || r.title.contains(q, true) || r.line.contains(q, true))
        }
        if (rows.isEmpty()) box.addView(ui.text(if (q.isNotBlank()) t("Nothing found.", "ఏమీ దొరకలేదు.") else t("Tap + to start: a letter, an office letter or a program.", "మొదలుపెట్టడానికి + నొక్కండి: లేఖ, కార్యాలయ లేఖ లేదా ప్రోగ్రామ్."), 14f, Ui.MUTED).apply {
            gravity = Gravity.CENTER; setPadding(0, m.dp(40), 0, 0)
        })
        if (q.isBlank() && filter != "letters") box.addView(rowView(Row("program", "🧩", VIOLET_BG, VIOLET_INK, t("Model box", "మోడల్ బాక్స్"),
            t("Habit's own sample apps: ▶ try · 🛠 make me one like it", "Habit తయారుచేసిన నమూనా యాప్‌లు: ▶ ప్రయత్నించు · 🛠 ఇలాంటిది చేయి"), 0, open = { openModelBox() }), last = rows.isEmpty()), 0)
        rows.forEachIndexed { i, r -> box.addView(rowView(r, last = i == rows.size - 1)) }
    }

    // ---------- the top: name, 🔍, ⋮, and the thin pills ----------
    private fun top() {
        m.add(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            addView(ui.title(t("My work", "నా పని")), LinearLayout.LayoutParams(0, -2, 1f))
            addView(Ico.view(m, R.drawable.ic_search, Ui.INK, 22, 40, t("Search", "వెతుకు")) { searching = !searching; if (!searching) q = ""; m.render() }, LinearLayout.LayoutParams(m.dp(40), m.dp(40)))
            addView(ui.text("⋮", 24f, Ui.INK, bold = true).apply { gravity = Gravity.CENTER; contentDescription = "Menu"; setOnClickListener { v -> menu(v) } },
                LinearLayout.LayoutParams(m.dp(40), m.dp(40)))
        }, 0)
        if (searching) m.add(ui.input(t("Search your work", "మీ పనిలో వెతకండి"), q).apply {
            setSingleLine(true); onText { q = it; listBox?.let { b -> fill(b) } }
            post { requestFocus() }
        }, 8)
        m.add(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL
            listOf("all" to t("All", "అన్నీ"), "letters" to t("Letters", "లేఖలు"), "programs" to t("Programs", "ప్రోగ్రామ్‌లు")).forEachIndexed { i, (k, l) ->
                addView(pill(l, filter == k) { filter = k; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
            }
        }, 8)
    }

    private fun pill(label: String, on: Boolean, onClick: () -> Unit) = ui.text(label, 13f, if (on) Ui.ON_TEAL else Ui.INK, bold = on).apply {
        gravity = Gravity.CENTER; setPadding(m.dp(14), m.dp(5), m.dp(14), m.dp(5))
        background = if (on) ui.round(Ui.TEAL, 16) else ui.round(Color.TRANSPARENT, 16, Ui.LINE)
        setOnClickListener { onClick() }
    }

    /** ⋮ : old files, the library, office details, office space, Code School, Programmer room. */
    private fun menu(anchor: View) {
        val items = mutableListOf<Pair<String, () -> Unit>>()
        if (store.teamKey.isNotBlank() || store.officeCode.isNotBlank()) items += "🔎 " + t("Old files", "పాత ఫైళ్లు") to { openLetterPanel("old", office = true) }
        items += "📚 " + t("Library (what Habit learns from)", "గ్రంథాలయం (Habit నేర్చుకునేది)") to { openLetterPanel("library", office = null) }
        items += "🏢 " + t("Your office details", "మీ కార్యాలయ వివరాలు") to { openLetterPanel("office", office = true) }
        items += "🏛 " + t("Office space", "కార్యాలయ స్థలం") to { openLetterPanel("space", office = true) }
        items += "🧩 " + t("Model box (Habit's own sample apps)", "మోడల్ బాక్స్ (Habit తయారుచేసిన నమూనా యాప్‌లు)") to { openModelBox() }
        items += "🏫 " + t("Code School", "కోడ్ స్కూల్") to { SchoolActivity.open(m) }
        if (store.teamKey.isNotBlank()) items += "👨‍💻 " + t("Programmer room", "ప్రోగ్రామర్ గది") to { ProgrammerActivity.open(m) }
        val pm = android.widget.PopupMenu(m, anchor)
        items.forEachIndexed { i, (l, _) -> pm.menu.add(0, i, i, l) }
        pm.setOnMenuItemClickListener { it2 -> items.getOrNull(it2.itemId)?.second?.invoke(); true }
        pm.show()
    }
    /** 🧩 The Model box: the small working apps Habit makes by itself (opened, not hidden in "New program"). */
    internal fun openModelBox() {
        ChatDb.get(m).setKv("set:win:prog:models", "1")
        view = "models"; m.render(); m.scrollTop()
        m.toast(t("🧩 Model box — Habit's own sample apps: ▶ try · 🛠 make me one like it", "🧩 మోడల్ బాక్స్ — Habit తయారుచేసిన నమూనా యాప్‌లు: ▶ ప్రయత్నించు · 🛠 ఇలాంటిది నాకు చేయి"))
    }
    internal fun openLetterPanel(p: String, office: Boolean?) {
        if (office == true) store.letterMode = "office"
        m.letter.panel = p; view = "letter"; m.render(); m.scrollTop()
    }

    /** + : something new. */
    fun plus(anchor: View) {
        val items = listOf<Pair<String, () -> Unit>>(
            "📄 " + t("New letter (public)", "కొత్త లేఖ (ప్రజలు)") to { m.letter.newLetter("public"); view = "letter"; m.render(); m.scrollTop() },
            "🏢 " + t("New office letter", "కొత్త కార్యాలయ లేఖ") to { m.letter.newLetter("office"); view = "letter"; m.render(); m.scrollTop() },
            "💻 " + t("New program", "కొత్త ప్రోగ్రామ్") to { m.program.newChat(); view = "program"; m.render(); m.scrollTop() },
            "📊 " + t("Excel sheet", "ఎక్సెల్ షీట్") to { m.letter.newLetter("public"); m.letter.start("Excel list", null); view = "letter"; m.render() },
            // (28 Dec, the owner looked for "upload a file" here: it was hidden in ⋮ › Library)
            "📁 " + t("Add my file (Habit reads it)", "నా ఫైల్ చేర్చు (Habit చదువుతుంది)") to { openLetterPanel("library", office = null); m.library.pick("my") }) +
            // (the owner: tell Habit what to improve in itself; its junior programmer starts on it at once)
            (if (store.teamKey.isNotBlank()) listOf<Pair<String, () -> Unit>>("🛠 " + t("Improve Habit", "Habit ని మెరుగుపరచు") to { m.program.newChat(); m.program.habitMode(); view = "program"; m.render(); m.scrollTop() }) else emptyList())
        val pm = android.widget.PopupMenu(m, anchor)
        items.forEachIndexed { i, (l, _) -> pm.menu.add(0, i, i, l) }
        pm.setOnMenuItemClickListener { it2 -> items.getOrNull(it2.itemId)?.second?.invoke(); true }
        pm.show()
    }

    // ---------- the rows ----------
    private val BLUE_BG = 0xFF1E3A5F.toInt(); private val BLUE_INK = 0xFFB5D4F4.toInt()
    private val VIOLET_BG = 0xFF33305E.toInt(); private val VIOLET_INK = 0xFFCECBF6.toInt()
    private val GREEN_BG = 0xFF1C4532.toInt(); private val GREEN_INK = 0xFFC0DD97.toInt()

    private fun rows(): List<Row> {
        val out = mutableListOf<Row>()
        // the letter being made (on top while it's going on)
        val L = m.letter
        if (L.active()) out += Row("letter", if (L.isOffice()) "🏢" else "📄", BLUE_BG, BLUE_INK, L.activeTitle(), L.activeLine(),
            maxOf(L.touchedAt, System.currentTimeMillis() - 1000), fresh = true, open = { view = "letter"; m.render(); m.scrollToEnd() })
        // letters made before
        val letters = store.letters
        // 📁 one office file = one row (its newest document on top of it), like a file in the office almirah
        val inFile = HashMap<Long, Int>(); val newestOf = HashMap<Long, Int>()
        for (i in 0 until letters.length()) { val e = letters.optJSONObject(i) ?: continue; val mid = e.optLong("matter", 0L)
            if (mid > 0 && L.hasMatter(mid)) { inFile[mid] = (inFile[mid] ?: 0) + 1
                val cur = newestOf[mid]; if (cur == null || e.optLong("when", e.optLong("at")) >= (letters.optJSONObject(cur)?.optLong("when", letters.optJSONObject(cur)?.optLong("at") ?: 0L) ?: 0L)) newestOf[mid] = i } }
        for (i in 0 until letters.length()) {
            val e = letters.optJSONObject(i) ?: continue
            val mid = e.optLong("matter", 0L)
            if (mid > 0 && newestOf.containsKey(mid)) {
                if (newestOf[mid] != i) continue
                val n = inFile[mid] ?: 1
                out += Row("letter", "📁", BLUE_BG, BLUE_INK, e.optString("title", t("Office file", "కార్యాలయ ఫైల్")),
                    "📁 " + (if (n > 1) t("$n documents in this file · tap to continue", "ఈ ఫైల్‌లో $n పత్రాలు · కొనసాగించడానికి నొక్కండి") else t("Office file · tap to continue or change", "కార్యాలయ ఫైల్ · కొనసాగించడానికి / మార్చడానికి నొక్కండి")),
                    e.optLong("when", e.optLong("at")), open = { L.openMatter(mid) }, more = { savedMenu(e) })
                continue
            }
            val xl = e.optString("format") == "xlsx"
            out += Row("letter", if (xl) "📊" else if (e.optString("mode") == "office") "🏢" else "📄", if (xl) GREEN_BG else BLUE_BG, if (xl) GREEN_INK else BLUE_INK,
                e.optString("title", t("Letter", "లేఖ")), if (xl) t("Excel · ready", "ఎక్సెల్ · సిద్ధం") else t("Word · ready · tap to change", "వర్డ్ · సిద్ధం · మార్చడానికి నొక్కండి"),
                e.optLong("when", e.optLong("at")),
                open = { L.changeSaved(e) },
                more = { savedMenu(e) })
        }
        // programs
        ProgramPage.recent(m).forEach { o ->
            out += Row("program", "💻", VIOLET_BG, VIOLET_INK, o.optString("title").ifBlank { t("Program", "ప్రోగ్రామ్") },
                o.optString("lang").uppercase(Locale.ENGLISH).ifBlank { "CODE" } + " · " + t("tap to run, copy or make it an app", "రన్, కాపీ లేదా యాప్ చేయడానికి నొక్కండి"),
                o.optLong("at"), open = { m.program.openExisting(o); view = "program"; m.render(); m.scrollToEnd() },
                more = { CodeActivity.open(m, o) })
        }
        // other files (made by the pet: Excel lists…)
        val mine = L.letterFileIds()
        // (11 Dec: each change of a letter left its older Word file in the list — one letter showed 4 times) a file whose
        // name is a saved letter's name (with or without "-1", "(2)"…) is an older version of it: shown inside the letter
        val stem = { n: String -> n.substringBeforeLast('.').lowercase(Locale.ENGLISH).replace(Regex("[\\s_\\-()]+|\\d+$"), "").replace(Regex("\\d+$"), "") }
        val letterStems = (0 until store.letters.length()).mapNotNull { store.letters.optJSONObject(it) }.flatMap { listOf(stem(it.optString("name")), stem(it.optString("title"))) }.filter { it.length > 3 }.toSet()
        store.files().filter { it.id !in mine && stem(it.name) !in letterStems }.forEach { f ->
            val xl = f.format == "xlsx"
            out += Row("letter", if (xl) "📊" else "📄", if (xl) GREEN_BG else BLUE_BG, if (xl) GREEN_INK else BLUE_INK, f.name,
                if (xl) t("Excel file", "ఎక్సెల్ ఫైల్") else t("Word file", "వర్డ్ ఫైల్"), f.at, open = { openFile(f, false) }, more = { fileMenu(f) })
        }
        return out.sortedByDescending { it.at }
    }

    /** One thin row: a round icon, the name and its last line, the time on the right, a hairline below. */
    private fun rowView(r: Row, last: Boolean): View = LinearLayout(m).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        setPadding(0, m.dp(10), 0, m.dp(10))
        addView(ui.text(r.icon, 19f, r.ink).apply { gravity = Gravity.CENTER; background = ui.round(r.tint, 22) }, LinearLayout.LayoutParams(m.dp(44), m.dp(44)))
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.VERTICAL
            addView(ui.text(r.title, 15f, Ui.INK).apply { typeface = Fonts.semi(m); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END })
            addView(ui.text(r.line, 12.5f, if (r.fresh) Ui.TEAL else Ui.MUTED).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END })
            // the hairline under the words (like WhatsApp: it starts after the icon)
            if (!last) addView(View(m).apply { setBackgroundColor(Ui.LINE) }, LinearLayout.LayoutParams(-1, 1).apply { topMargin = m.dp(14) })
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = m.dp(12) })
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.END
            addView(ui.text(whenText(r.at), 11.5f, if (r.fresh) Ui.TEAL else Ui.MUTED))
            if (r.fresh) addView(View(m).apply { background = ui.round(Ui.TEAL, 5) }, LinearLayout.LayoutParams(m.dp(10), m.dp(10)).apply { topMargin = m.dp(6); gravity = Gravity.END })
        }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = m.dp(8) })
        setOnClickListener { r.open() }
        r.more?.let { mo -> setOnLongClickListener { mo(); true } }
    }

    private fun whenText(at: Long): String {
        if (at <= 0) return ""
        val z = Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()); val d = z.toLocalDate(); val today = LocalDate.now()
        return when {
            d == today -> z.format(DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH)).lowercase(Locale.ENGLISH)
            d == today.minusDays(1) -> t("Yesterday", "నిన్న")
            else -> z.format(DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH))
        }
    }

    // ---------- long-press menus ----------
    private fun savedMenu(e: JSONObject) {
        val items = listOf<Pair<String, () -> Unit>>(t("📖 Open", "📖 తెరువు") to { m.letter.openSaved(e, share = false) },
            t("📤 Share", "📤 పంపు") to { m.letter.openSaved(e, share = true) },
            t("✏️ Change", "✏️ మార్చు") to { m.letter.changeSaved(e) },
            t("🗑 Remove", "🗑 తీసేయి") to { m.letter.removeSaved(e) })
        AlertDialog.Builder(m).setTitle(e.optString("title")).setItems(items.map { it.first }.toTypedArray()) { _, w -> items[w].second() }.show()
    }
    private fun fileMenu(f: SavedFile) {
        val items = listOf<Pair<String, () -> Unit>>(t("📖 Open", "📖 తెరువు") to { openFile(f, false) }, t("📤 Share", "📤 పంపు") to { openFile(f, true) },
            t("🗑 Remove", "🗑 తీసేయి") to {
                AlertDialog.Builder(m).setMessage(t("Remove ${f.name}? The file will be deleted from this phone.", "${f.name} తీసేయాలా? ఈ ఫోన్ నుంచి తొలగిపోతుంది."))
                    .setPositiveButton(t("Remove", "తీసేయి")) { _, _ -> try { m.getSystemService(DownloadManager::class.java).remove(f.id) } catch (e: Exception) { }; store.removeFile(f.id); m.render() }
                    .setNegativeButton(t("Keep", "ఉంచు"), null).show()
            })
        AlertDialog.Builder(m).setTitle(f.name).setItems(items.map { it.first }.toTypedArray()) { _, w -> items[w].second() }.show()
    }
    private fun openFile(f: SavedFile, share: Boolean) {
        val xl = f.format == "xlsx"
        val mime = if (xl) "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        val uri = try { m.getSystemService(DownloadManager::class.java).getUriForDownloadedFile(f.id) } catch (e: Exception) { null }
            ?: run { m.toast(t("This file is not on the phone any more.", "ఈ ఫైల్ ఫోన్‌లో లేదు.")); return }
        m.leavingForSystemScreen = true
        try {
            if (share) m.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), f.name))
            else m.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        } catch (e: Exception) { m.leavingForSystemScreen = false; m.toast(t("Install Microsoft Word / Excel or Google Docs / Sheets to open it.", "తెరవడానికి Word / Excel లేదా Google Docs / Sheets ఇన్‌స్టాల్ చేయండి.")) }
    }
}

/** A message bar like WhatsApp's: words · 🎤 · ➤ (stays the same view between renders, so typing isn't interrupted). */
class ChatBar(private val m: MainActivity, private val onAttach: ((View) -> Unit)? = null, private val onSend: (String) -> Unit) {
    private val ui get() = m.ui
    val box: EditText = EditText(m).apply {
        background = null; textSize = 15f; setTextColor(Ui.INK); setHintTextColor(Ui.MUTED); maxLines = 5
        setPadding(m.dp(10), m.dp(10), m.dp(6), m.dp(10))
        inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
    }
    private var listening = false
    private val mic: TextView = ui.text("🎤", 18f, Ui.INK).apply {
        gravity = Gravity.CENTER; contentDescription = "Speak"
        setOnClickListener {
            if (listening) { m.finishListening(); return@setOnClickListener }
            val before = box.text.toString().trim()
            fun join(p: String) = if (before.isEmpty()) p else "$before $p"
            listening = true; look()
            m.listen(onPartial = { p -> box.setText(join(p)); box.setSelection(box.text.length) },
                onDone = { w -> listening = false; look(); scaleX = 1f; scaleY = 1f
                    if (!w.isNullOrBlank()) {
                        box.setText(join(w)); box.setSelection(box.text.length)
                        // ✨ smart listening: fix what the phone surely heard wrong, only if you haven't changed the text meanwhile
                        val heard = box.text.toString()
                        m.tidyHeard(w, "a message typed by voice in the Habit AI app (" + (box.hint ?: "") + ")") { fixed ->
                            if (fixed != null && box.text.toString() == heard) { box.setText(join(fixed)); box.setSelection(box.text.length)
                                android.widget.Toast.makeText(m, if (m.store.lang == "en") "✨ Habit fixed what it heard wrong. Check it before sending." else "✨ తప్పుగా విన్నది Habit సరిచేసింది. పంపే ముందు చూడండి.", android.widget.Toast.LENGTH_SHORT).show() }
                        }
                    } },
                continuous = true, onLevel = { lv -> val k = 1f + lv * 0.35f; scaleX = k; scaleY = k })
        }
    }
    /** 📎 (shown when the page lets you attach something) */
    private val clip: TextView = ui.text("📎", 18f, Ui.INK).apply {
        gravity = Gravity.CENTER; contentDescription = "Attach"; visibility = View.GONE
        setOnClickListener { v -> onAttach?.invoke(v) }
    }
    fun showClip(on: Boolean) { clip.visibility = if (on && onAttach != null) View.VISIBLE else View.GONE }
    val view: LinearLayout = LinearLayout(m).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.BOTTOM
        setPadding(m.dp(12), m.dp(6), m.dp(12), m.dp(6))
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            background = ui.round(Ui.FIELD, 26, Ui.LINE); setPadding(m.dp(4), m.dp(2), m.dp(4), m.dp(2)); elevation = m.dp(4).toFloat()
            addView(clip, LinearLayout.LayoutParams(m.dp(38), m.dp(42)))
            addView(box, LinearLayout.LayoutParams(0, -2, 1f))
            addView(mic, LinearLayout.LayoutParams(m.dp(40), m.dp(40)))
        }, LinearLayout.LayoutParams(0, -2, 1f))
        addView(ui.text("➤", 20f, Ui.ON_TEAL, bold = true).apply {
            gravity = Gravity.CENTER; background = ui.round(Ui.TEAL, 24); elevation = m.dp(4).toFloat(); contentDescription = "Send"
            setOnClickListener { if (listening) m.stopListening(); val t = box.text.toString().trim(); if (t.isNotEmpty()) onSend(t) }
        }, LinearLayout.LayoutParams(m.dp(48), m.dp(48)).apply { marginStart = m.dp(8) })
    }
    private fun look() { mic.text = if (listening) "⏹" else "🎤"; mic.background = if (listening) ui.round(Ui.DANGER_SOFT, 20) else null }
    fun hint(h: String) { box.hint = h }
}
