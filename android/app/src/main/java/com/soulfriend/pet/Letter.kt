package com.soulfriend.pet

import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ClipData
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.text.Editable
import android.text.TextWatcher
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject

/**
 * The letter helper on the Files page. You say or type what you need, the pet asks every detail the letter
 * needs (each question can be answered by typing or with 🎤, and read aloud with 🔊), suggests extras that make
 * the letter better, and then writes a complete, nicely laid-out Word (or Excel) file with no blanks.
 * Two kinds: Public (applications and letters for people) and Office (letters, reports, memos, proceedings,
 * notices… in government office format, with the office's details saved on the phone).
 * Papers about the matter (camera photos, photos or a PDF) can be added: the AI reads them first.
 */
class LetterHelper(private val m: MainActivity) {
    private class Q(val id: String, val q: String, val hint: String, val required: Boolean, val label: String = "")
    /** A paper about the matter: a photo (JPEG) or a PDF. */
    private class Paper(val name: String, val mime: String, val data: ByteArray, val thumb: Bitmap?)

    companion object {
        private const val MAX_PAPERS = 10      // (the server reads up to 10; the real limit is the size together)
        private const val MAX_PDF = 8 * 1024 * 1024
        private const val DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        private const val XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        private const val MAX_ALL = 13 * 1024 * 1024
        /** icon, type (sent to the AI) */
        private val OFFICE_TYPES = listOf("📨" to "Letter to higher office", "📋" to "Report", "📝" to "Memo", "↩️" to "Endorsement",
            "⚖️" to "Proceedings / Order", "📢" to "Notice", "⚠️" to "Show-cause notice", "✉️" to "Reply to a petition",
            "📎" to "Covering letter", "🗂️" to "Office order", "👥" to "Minutes of meeting", "📊" to "Excel statement")
        /** The letter helper last drawn; the pet gives it what it hears while its questions are on the screen. */
        @Volatile var showing: LetterHelper? = null
    }

    private var officeType = ""            // the chosen office document type ("" = let the AI decide)
    private val papers = mutableListOf<Paper>()
    // an example letter whose FORMAT to follow (kept on this phone for the next letters too)
    private var forExample = false
    private var example: Paper? = null
    private var exampleLoaded = false
    private fun exampleFile() = java.io.File(m.filesDir, "letter-example.bin")
    private fun loadExample() {
        if (exampleLoaded) return
        exampleLoaded = true
        try {
            val f = exampleFile(); val name = store.exampleName
            if (f.exists() && name.isNotBlank()) { val b = f.readBytes(); example = Paper(name, store.exampleMime, b, if (store.exampleMime == "application/pdf") null else thumbOf(b)) }
        } catch (e: Exception) { }
    }
    private fun setExample(p: Paper?) {
        example = p; exampleLoaded = true
        try { if (p == null) { exampleFile().delete(); store.exampleName = "" } else { exampleFile().writeBytes(p.data); store.exampleName = p.name; store.exampleMime = p.mime } } catch (e: Exception) { }
    }
    private var addingPaper = false
    private var sharedAsk = false          // a file came from Share › Give to Habit: Habit asks what to do with it
    private var sharedUris: List<Uri> = emptyList()
    private var docsAt = 0L
    private var docsId = ""                // the server keeps the papers until the letter is made (6 hours)
        set(v) { field = v; if (v.isNotBlank()) docsAt = System.currentTimeMillis() }
    /** The server forgets the papers after 6 hours: after 5, they are sent again (a change late in the day keeps its papers). */
    private fun freshDocsId(): String { if (docsId.isNotBlank() && System.currentTimeMillis() - docsAt > 5 * 3600_000L) docsId = ""; return docsId }
    private var notes = ""                 // what the AI read in the papers
    private var summary = ""               // the matter in 2 or 3 lines, from the papers
    private var showNotes = false
    private var editOffice = false
    private var officeDraft: JSONObject? = null   // the office details being typed (not saved yet)

    private var stage = "start"            // start, planning, questions, making, drafting, rough, finishing, done
    private val pieces = mutableListOf<String>()   // what they wrote about the matter, added piece by piece (➕ Add)
    private var rough: JSONObject? = null   // the rough copy: title, format, content, lines
    private var change = ""                 // what to change in the rough copy
    private var editingAt = 0L              // the "My letters" entry being changed (0: a new letter)
    private var request = ""
    private var letterLang = m.store.letterLang   // "" = same as the request, "en" or "te" (remembered)
    private var speakLang = ""             // the language the answers are spoken in ("" = the letter's language)
    private var ownWhy = ""                // why Habit's own brain makes it: limit, resting, busy, nokey, own
    private var title = ""
    private var format = "docx"
    private var say = ""
    /** Set when Habit's own brain planned this file (Claude couldn't): its skill, sent back when making the file. */
    private var ownSkill = ""
    private val questions = mutableListOf<Q>()
    private val extras = mutableListOf<Q>()
    private val answers = HashMap<String, String>()
    private val chosen = LinkedHashSet<String>()
    private var error = ""
    private var result: JSONObject? = null
    private var fileId = -1L

    private var listeningId = ""           // the field that is listening right now
    private var voiceAll = false           // "Answer all by voice" is running
    private var misses = 0
    private val fields = HashMap<String, EditText>()
    private val micButtons = HashMap<String, Button>()

    private val ui get() = m.ui
    private val store get() = m.store
    private fun LinearLayout.put(v: View, top: Int = 10) = addView(v, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(top) })

    /** Called when the pet hears "make a letter…": start with this request. */
    fun start(req: String, mode: String? = null) {
        if (mode != null) {
            // a fresh letter from another page: the right helper, and none of the papers of an earlier letter
            if (store.letterMode != mode) { m.stopListening(); listeningId = ""; store.letterMode = mode }
            papers.clear(); docsId = ""; notes = ""; summary = ""
        }
        result = null; error = ""; sharedAsk = false
        if (stage != "start" || rough != null) { pieces.clear(); rough = null; change = ""; editingAt = 0L; questions.clear(); answers.clear() }
        if (req.trim().length >= 3) pieces.add(req.trim())
        request = ""; stage = "start"; panel = ""; m.work.view = "letter"; touchedAt = System.currentTimeMillis(); m.render(); m.scrollTop()
        if (store.voiceOn && req.trim().length >= 3) m.speakOut(if (store.lang == "en") "Add all the details in the box, and the papers if any. Then tap Prepare the rough copy."
            else "వివరాలన్నీ బాక్స్‌లో చెప్పండి, పత్రాలు ఉంటే జోడించండి. తర్వాత రఫ్ కాపీ నొక్కండి.")
    }

    /** A letter is half filled (its questions on the screen, some answered). */
    fun inProgress() = (stage == "questions" && answers.values.any { it.isNotBlank() }) || stage == "rough" || (stage == "start" && pieces.isNotEmpty())

    /**
     * The pet heard [text] while this letter's questions are on the screen: it goes into the answer being filled (the one
     * listening, else the first empty one, else "Anything else"), not into a new letter. Returns where it went, or null.
     */
    fun takeVoice(text: String): String? {
        if (!m.resumedNow || m.tab != "files" || text.isBlank()) return null
        if (stage == "rough") { change = (change.trim() + " " + text.trim()).trim(); m.render(); fields["change"]?.let { m.scrollToView(it) }; return "What to change" }
        if (stage == "start" && pieces.isNotEmpty()) { request = (request.trim() + " " + text.trim()).trim(); m.render(); fields["request"]?.let { m.scrollToView(it) }; return "The matter" }
        if (stage != "questions") return null
        val list = asked()
        val q = list.firstOrNull { it.id == listeningId } ?: list.firstOrNull { answers[it.id].isNullOrBlank() }
        val id = q?.id ?: "note"
        val old = answers[id].orEmpty().trim()
        answers[id] = if (old.isEmpty()) text.trim() else "$old ${text.trim()}"
        m.render()
        fields[id]?.let { m.scrollToView(it) }
        return q?.q ?: "Anything else to add?"
    }

    /** The pet's voice typing language while this letter's questions are on the screen, or null. */
    fun petLang(): String? = if (m.resumedNow && m.tab == "files" && (stage == "questions" || stage == "rough")) voiceLang() else null

    /** Voice typing's language: the one chosen for speaking, else the letter's ("English" letter: English words, not Telugu letters). */
    private fun voiceLang(): String = if (speakLang.ifEmpty { letterLang.ifEmpty { store.lang } } == "en") "en-IN" else "te-IN"

    fun build() {
        showing = this
        fields.clear(); micButtons.clear()
        topBar()
        if (panel.isNotEmpty()) { buildPanel(); return }
        when (stage) {
            "planning" -> m.add(busy(if (papers.isNotEmpty()) "📄 Reading your papers and planning the questions… (up to a minute)" else "🐾 Thinking about what your letter needs…"), 12)
            "making" -> m.add(busy("✍️ Writing your letter… this can take up to a minute."), 12)
            "drafting" -> { thread(); typing(if (papers.isNotEmpty() || docsId.isNotBlank()) tt("📄 Reading your papers, writing, then checking it against your words… (1–2 minutes)", "📄 మీ పేపర్లు చదివి రాస్తున్నాను, మీ మాటలతో సరిచూస్తున్నాను… (1–2 నిమిషాలు)")
                else tt("✍️ Writing, then checking it against your words… (1–2 minutes)", "✍️ రాస్తున్నాను, మీ మాటలతో సరిచూస్తున్నాను… (1–2 నిమిషాలు)")) }
            "finishing" -> { thread(); typing(tt("📄 Making the Word file…", "📄 Word ఫైల్ తయారు చేస్తున్నాను…")) }
            "rough" -> { buildRough(); composer("change") }
            "questions" -> buildQuestions()
            "done" -> { buildDone(); if (rough != null) composer("change") }
            else -> { buildChat(); composer("request") }
        }
    }

    // ================= the Files page as a chat (like WhatsApp) =================
    // top: the name, Public | Office, and ⋮ (your letters & files, old files, office details, office space, the library);
    // middle: the conversation (Habit asks, your words and papers on the right); bottom: the message bar (📎 · words · 🎤 · ➤)
    internal var panel = ""                  // a ⋮ screen open over the chat: old, office, space, library
    internal var touchedAt = 0L              // when this conversation last changed (for the Work list)

    // ---------- for the Work list: the letter being made, as one conversation row ----------
    fun active() = stage != "start" || pieces.isNotEmpty() || papers.isNotEmpty() || request.isNotBlank()
    fun activeTitle(): String = result?.optString("name")?.substringBeforeLast('.')?.replace('_', ' ')?.takeIf { it.isNotBlank() && stage == "done" }
        ?: rough?.optString("title")?.takeIf { it.isNotBlank() && (stage == "rough" || stage == "done") }
        ?: officeType.takeIf { office && it.isNotBlank() }
        ?: pieces.firstOrNull()?.let { it.take(40) }
        ?: if (office) tt("New office letter", "కొత్త కార్యాలయ లేఖ") else tt("New letter", "కొత్త లేఖ")
    fun activeLine(): String = when (stage) {
        "rough" -> tt("Rough copy ready: tell me what to change", "రఫ్ కాపీ సిద్ధం: ఏం మార్చాలో చెప్పండి")
        "drafting", "making", "planning", "finishing" -> "⏳ " + tt("Writing…", "రాస్తోంది…")
        "questions" -> tt("A few questions are waiting for you", "కొన్ని ప్రశ్నలు మీ కోసం")
        "done" -> tt("Ready ✓", "సిద్ధం ✓")
        else -> if (papers.isNotEmpty()) "📎 " + papers.size + " " + tt("paper(s) added", "పేపర్లు") else tt("You", "మీరు") + ": " + (pieces.lastOrNull() ?: request).take(60)
    }
    fun isOffice() = office
    /** For the test build's screenshots only: a made-up letter at the rough-copy or the finished step. */
    internal fun demo(at: String) {
        val lines = JSONArray(listOf("From: Tahsildar, Pendurthi Mandal", "To: The Revenue Divisional Officer, Visakhapatnam", "Sir,", "Sub: Encroachment in Sy.No.43/4 – report – reg.",
            "Ref: Your Lr.No.B/123/2026, dt.01-12-2026.", "With reference to the above, the land in Sy.No.43/4 was inspected on 05-12-2026 and the encroachment is confirmed.", "Yours faithfully,", "Tahsildar"))
        pieces.clear(); pieces.add("Reply to the RDO on the encroachment in Sy.No.43/4, inspected on 05-12-2026")
        rough = JSONObject().put("title", "Reply to RDO – Sy.No.43/4").put("format", "docx").put("lines", lines).put("content", JSONObject())
        changesAsked.clear()
        if (at == "file") {        // a file with an earlier memo, the VRO's reply attached, the report being finished
            history.clear(); history.add(JSONObject().put("title", "Memo to VRO – enquiry on Sy.No.43/4").put("day", "02-12-2026")
                .put("preview", "From: Tahsildar, Pendurthi\nTo: VRO, Chinnamushidivada\nSub: Encroachment in Sy.No.43/4 – enquiry – reg.\nRef: Collector's Lr.No.C/55/2026, dt.28-11-2026.\nYou are directed to enquire and report within 3 days.")
                .put("pieces", JSONArray(listOf("Collector's representation on Sy.No.43/4: send a memo to the VRO for enquiry"))).put("changes", JSONArray()).put("p0", 0).put("p1", 0))
            pieces.clear(); pieces.add("VRO's report came: write a detailed report to the Collector")
            result = JSONObject().put("name", "Report_to_Collector_Sy43-4.docx").put("format", "docx").put("preview", (0 until lines.length()).joinToString("\n") { lines.optString(it) })
            donePapers = 0; stage = "done"; return
        }
        if (at == "done") {
            changesAsked.add("line 6: add that notice was served on 06-12-2026")
            beforeLines = (0 until lines.length()).map { lines.optString(it) }.filterIndexed { i, _ -> i != 5 }
            result = JSONObject().put("name", "Reply_to_RDO_Sy43-4.docx").put("format", "docx").put("preview", (0 until lines.length()).joinToString("\n") { lines.optString(it) })
            stage = "done"
        } else stage = "rough"
    }
    fun where() = (if (office) "office" else "public") + ", step: " + stage + (if (panel.isNotEmpty()) ", ⋮ screen: $panel" else "") + (if (rough != null && stage == "rough") ", rough copy: " + rough?.optString("title") else "")
    /** A new letter conversation (the one in progress is kept only if it's empty). */
    fun newLetter(mode: String) {
        if (active()) reset0()
        store.letterMode = mode; panel = ""; error = ""; touchedAt = System.currentTimeMillis()
    }

    private fun topBar() {
        m.add(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            // ← back to the Work list (the letter stays as it is: its row is on top of the list)
            addView(Ico.view(m, R.drawable.ic_back, Ui.INK, 22, 40, tt("Back", "వెనక్కి")) { m.stopListening(); listeningId = ""; panel = ""; m.work.view = ""; m.render(); m.scrollTop() },
                LinearLayout.LayoutParams(m.dp(40), m.dp(40)))
            addView(ui.text(activeTitle(), 17f, Ui.INK, bold = true).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END; setPadding(m.dp(8), 0, 0, 0) },
                LinearLayout.LayoutParams(0, -2, 1f))
            addView(ui.text("⋮", 24f, Ui.INK, bold = true).apply {
                gravity = Gravity.CENTER; contentDescription = "Menu"
                setOnClickListener { v -> menu(v) }
            }, LinearLayout.LayoutParams(m.dp(40), m.dp(40)))
        }, 0)
        if (panel.isEmpty() && stage == "start") m.add(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL
            addView(modePill("🙋 " + tt("Public", "ప్రజలు"), !office) { setMode("public") }, LinearLayout.LayoutParams(-2, -2))
            addView(modePill("🏢 " + tt("Office", "కార్యాలయం"), office) { setMode("office") }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = m.dp(8) })
        }, 8)
    }
    private fun tt(en: String, te: String) = if (store.lang == "te") te else en
    private fun modePill(label: String, on: Boolean, onClick: () -> Unit) = ui.text(label, 13.5f, if (on) Ui.ON_TEAL else Ui.INK, bold = on).apply {
        gravity = Gravity.CENTER; setPadding(m.dp(14), m.dp(6), m.dp(14), m.dp(6))
        background = if (on) ui.round(Ui.TEAL, 18) else ui.round(Color.TRANSPARENT, 18, Ui.LINE)
        setOnClickListener { onClick() }
    }

    /** ⋮ : everything that isn't the conversation. */
    private fun menu(anchor: View) {
        val items = mutableListOf<Pair<String, () -> Unit>>()
        if (office && (store.teamKey.isNotBlank() || store.officeCode.isNotBlank())) items += "🔎 " + tt("Old files", "పాత ఫైళ్లు") to { openPanel("old") }
        if (office) items += "🏢 " + tt("Your office details", "మీ కార్యాలయ వివరాలు") to { openPanel("office") }
        if (office) items += "🏛 " + tt("Office space", "కార్యాలయ స్థలం") to { openPanel("space") }
        items += "📚 " + tt("Library (what Habit learns from)", "గ్రంథాలయం (Habit నేర్చుకునేది)") to { openPanel("library") }
        items += "🌐 " + tt("Letter language", "లేఖ భాష") + ": " + (when (letterLang) { "en" -> "English"; "te" -> "తెలుగు"; else -> "Auto" }) to {
            letterLang = when (letterLang) { "" -> "en"; "en" -> "te"; else -> "" }; store.letterLang = letterLang; m.render()
        }
        if (stage != "start" || pieces.isNotEmpty() || papers.isNotEmpty()) items += "↺ " + tt("Start over", "మళ్ళీ మొదలు") to { reset() }
        val pm = android.widget.PopupMenu(m, anchor)
        items.forEachIndexed { i, (label, _) -> pm.menu.add(0, i, i, label) }
        pm.setOnMenuItemClickListener { it2 -> items.getOrNull(it2.itemId)?.second?.invoke(); true }
        pm.show()
    }
    private fun openPanel(p: String) { m.stopListening(); listeningId = ""; panel = p; m.render(); m.scrollTop() }

    private fun buildPanel() {
        m.add(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            addView(ui.text("← " + tt("Back to the chat", "చాట్‌కి వెనక్కి"), 14f, Ui.TEAL_DARK, bold = true).apply {
                setPadding(0, m.dp(6), m.dp(12), m.dp(6)); setOnClickListener { panel = ""; m.render(); m.scrollToEnd() }
            })
        }, 6)
        when (panel) {
            "letters" -> m.filesList()
            "old" -> oldFilesBox()
            "office" -> officeCard()
            "space" -> officeSpaceBox()
            "library" -> m.library.box()
        }
    }

    // ---------- the conversation ----------
    /** A chat bubble: Habit's on the left (full width), yours on the right (as wide as your words). */
    private fun bubble(mine: Boolean, color: Int = if (mine) Ui.TEAL_SOFT else Ui.SURFACE, full: Boolean = false, fill: LinearLayout.() -> Unit): View = LinearLayout(m).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = if (mine) Gravity.END else Gravity.START
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.VERTICAL; setPadding(m.dp(13), m.dp(10), m.dp(13), m.dp(10))
            background = ui.round(color, 18, if (mine) Color.TRANSPARENT else Ui.LINE)
            fill()
        }, LinearLayout.LayoutParams(if (full || !mine) -1 else -2, -2).apply { if (mine) marginStart = m.dp(44) else marginEnd = m.dp(24) })
    }
    private fun habitSays(text: String, color: Int = Ui.INK, more: (LinearLayout.() -> Unit)? = null) =
        m.add(bubble(false) { addView(ui.text(text, 14.5f, color).apply { setLineSpacing(0f, 1.12f) }); more?.invoke(this) }, 10)

    private fun buildChat() {
        if (history.isNotEmpty()) {
            historyView()
            habitSays(tt("This file has ${history.size} document(s). What next? Attach what came in (📎 the reply, a report) and tell me the next document — e.g. “detailed report to the Collector”. I'll use everything in this file.",
                "ఈ ఫైల్‌లో ${history.size} పత్రం(లు) ఉన్నాయి. తర్వాత ఏం? వచ్చిన జవాబు / రిపోర్ట్ 📎 తో జత చేసి, తర్వాతి పత్రం చెప్పండి — ఉదా: “కలెక్టర్‌కి వివరమైన నివేదిక”. ఈ ఫైల్‌లోని అన్నీ వాడతాను.")) { }
            pieces.forEachIndexed { i, piece -> m.add(bubble(true) { addView(ui.text(piece, 14.5f, Ui.INK).apply { setLineSpacing(0f, 1.12f); setTextIsSelectable(true) }) }, 8) }
            papers.forEachIndexed { i, p -> if (i >= turnPaperStart) m.add(bubble(true, full = true) { addView(paperRow(p, i)) }, 8) }
            if (pieces.isNotEmpty() || papers.size > turnPaperStart) habitSays(tt("Got it ✓ Add more, or I'll write it now.", "అర్థమైంది ✓ ఇంకా చేర్చండి, లేదా ఇప్పుడే రాస్తాను.")) {
                addView(ui.button("✨ " + tt("Write the next document", "తర్వాతి పత్రం తయారు చేయి"), "primary") { draft() }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            }
            if (error.isNotBlank()) habitSays("⚠️ $error", Ui.DANGER)
            return
        }
        // Habit opens the conversation
        val privacy = tt("Papers you add are read by AI (Claude, or Gemini when Claude can't) only to write this document, and kept on the Habit server until it is made (at most 6 hours). Follow your office's rules on using AI tools.",
            "మీరు చేర్చే పేపర్లను ఈ లేఖ రాయడానికి మాత్రమే AI (Claude, లేదా Gemini) చదువుతుంది; లేఖ తయారయ్యే వరకు (గరిష్ఠం 6 గంటలు) మాత్రమే సర్వర్‌లో ఉంటాయి.")
        if (office) habitSays(tt("What shall I prepare? Tell me the matter, or attach the petition or the earlier letter with 📎. I'll read it first.",
                "ఏం తయారు చేయాలి? విషయం చెప్పండి, లేదా పిటిషన్ / పాత లేఖను 📎 తో జత చేయండి. ముందు అది చదువుతాను.")) {
            addView(android.widget.HorizontalScrollView(m).apply {
                isHorizontalScrollBarEnabled = false
                addView(LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL
                    OFFICE_TYPES.sortedByDescending { it.second == officeType }.forEachIndexed { i, (icon, name) ->
                        addView(modePill("$icon $name", officeType == name) { officeType = if (officeType == name) "" else name; m.render() },
                            LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
                    }
                })
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            addView(ui.help(privacy), LinearLayout.LayoutParams(m.dp(22), m.dp(22)).apply { topMargin = m.dp(8) })
        } else habitSays(tt("What do you need? Write or speak it below, e.g. “Leave letter for 2 days, 18-11 to 19-11, for my sister's marriage”.",
                "మీకు ఏం కావాలి? కింద రాయండి లేదా మాట్లాడండి, ఉదా: “18-11 నుంచి 19-11 వరకు 2 రోజుల సెలవు లేఖ, చెల్లెలి పెళ్లి కోసం”.")) {
            addView(android.widget.HorizontalScrollView(m).apply {
                isHorizontalScrollBarEnabled = false
                addView(LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL
                    listOf("Leave letter", "Application", "Complaint letter", "Request letter", "Bank letter", "Excel list").forEachIndexed { i, idea ->
                        addView(modePill(idea, false) { request = (idea + ": " + request).trim().trimEnd(':'); m.render(); fields["request"]?.let { b -> b.requestFocus(); b.setSelection(b.text.length) } },
                            LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
                    }
                })
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            addView(ui.help(privacy), LinearLayout.LayoutParams(m.dp(22), m.dp(22)).apply { topMargin = m.dp(8) })
        }
        // what you sent: your words and your papers
        pieces.forEachIndexed { i, piece ->
            m.add(bubble(true) {
                addView(ui.text(piece, 14.5f, Ui.INK).apply { setLineSpacing(0f, 1.12f); setTextIsSelectable(true) })
                addView(ui.text("✕ " + tt("remove", "తీసేయి"), 11.5f, Ui.MUTED).apply { gravity = Gravity.END; setOnClickListener { pieces.removeAt(i); m.render() } },
                    LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })
            }, 8)
        }
        papers.forEachIndexed { i, p -> m.add(bubble(true, full = true) { addView(paperRow(p, i)) }, 8) }
        loadExample()
        example?.let { ex -> m.add(bubble(true, Ui.SUN_SOFT, full = true) {
            addView(ui.text("📑 " + tt("Format to follow", "అనుసరించాల్సిన నమూనా") + ": " + ex.name, 13.5f, Ui.INK, bold = true).apply { maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.MIDDLE })
            addView(ui.text("✕ " + tt("remove", "తీసేయి"), 11.5f, Ui.MUTED).apply { gravity = Gravity.END; setOnClickListener { setExample(null); m.render() } },
                LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })
        }, 8) }
        if (addingPaper) habitSays("⏳ " + tt("Getting the paper ready…", "పేపర్ సిద్ధం చేస్తున్నాను…"), Ui.MUTED)
        // Habit answers: ready to prepare
        if (sharedAsk && pieces.isEmpty() && papers.isNotEmpty() && !addingPaper) habitSays(tt("📎 I've got the file. What should I do with it? Tap one, or write/speak it below (e.g. “reply to the RDO with the enquiry report”).",
                "📎 ఫైల్ అందింది. దీనితో ఏం చేయాలి? ఒకటి నొక్కండి, లేదా కింద రాయండి/చెప్పండి (ఉదా: “RDO గారికి ఎంక్వైరీ రిపోర్ట్‌తో జవాబు”).")) {
            val acts = listOf(
                tt("✉️ Write the reply / forwarding letter", "✉️ జవాబు / ఫార్వర్డింగ్ లేఖ రాయి") to "Write the reply or forwarding letter for the attached paper.",
                tt("📝 Short summary note", "📝 చిన్న సారాంశం నోట్") to "Read the attached paper and write a short note in points: who, what is asked, the references, dates and numbers, and what action is needed.",
                tt("✅ Check and correct it", "✅ తప్పులు చూసి సరిచేయి") to "Check the attached letter for mistakes (spelling, grammar, format, dates, references) and write the corrected letter.",
                tt("🔤 Translate (Telugu ⇄ English)", "🔤 అనువాదం (తెలుగు ⇄ English)") to "Translate the attached paper (Telugu to English, or English to Telugu), keeping the official format.")
            acts.forEach { (label, ask) -> addView(ui.button(label, "ghost") { pieces.add(ask); sharedAsk = false; draft() }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) }) }
            addView(ui.button(tt("📁 Just keep it in my files", "📁 నా ఫైళ్లలో దాచు చాలు"), "ghost") {
                val u = sharedUris; sharedAsk = false; reset0(); m.work.view = ""; m.render(); m.library.keep(u, "my")
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
        }
        else if (pieces.isNotEmpty() || papers.isNotEmpty()) habitSays(tt("Got it ✓ Add more, or I'll prepare the rough copy now.", "అర్థమైంది ✓ ఇంకా చేర్చండి, లేదా ఇప్పుడే రఫ్ కాపీ తయారు చేస్తాను.")) {
            addView(ui.button("✨ " + tt("Prepare the rough copy", "రఫ్ కాపీ తయారు చేయి"), "primary") { draft() }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
        }
        if (error.isNotBlank()) habitSays("⚠️ $error", Ui.DANGER)
    }

    // ---------- the message bar (stays in place while you type) ----------
    private var bar: LinearLayout? = null
    private var barBox: EditText? = null
    private var barMic: TextView? = null
    private var barClip: TextView? = null
    private var barFor = ""
    private var fromDone = false             // a change asked on the finished file: make the new file right after                  // what the bar writes now: "request" (the matter) or "change" (a change to the rough copy)

    private fun composer(forId: String) {
        val box = barBox ?: EditText(m).apply {
            background = null; textSize = 15f; setTextColor(Ui.INK); setHintTextColor(Ui.MUTED); maxLines = 5
            setPadding(m.dp(6), m.dp(10), m.dp(6), m.dp(10))
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            onText { t -> if (barFor == "change") change = t else request = t }
        }.also { barBox = it }
        barFor = forId
        val want = if (forId == "change") change else request
        if (box.text.toString() != want) { box.setText(want); box.setSelection(box.text.length) }     // (cleared after sending, or filled by a quick idea)
        box.hint = if (forId == "change" && stage == "done") (if (nextMode) tt("The next document… e.g. “detailed report to the Collector”", "తర్వాతి పత్రం… ఉదా: “కలెక్టర్‌కి వివరమైన నివేదిక”")
                else tt("A change, or the next document in this file (📎 the reply)…", "మార్పు, లేదా ఇదే ఫైల్‌లో తర్వాతి పత్రం (📎 జవాబు జత చేయండి)…"))
            else if (forId == "change") tt("What to change? e.g. “line 5: the date is 12-11-2026”", "ఏం మార్చాలి? ఉదా: “5వ లైన్: తేదీ 12-11-2026”")
            else tt("Write or speak the matter…", "విషయం రాయండి లేదా మాట్లాడండి…")
        fields[forId] = box
        val mic = barMic ?: ui.text("🎤", 18f, Ui.INK).apply {
            gravity = Gravity.CENTER; contentDescription = "Speak"
            setOnClickListener {
                if (listeningId == barFor) { m.finishListening(); listeningId = ""; m.render(); return@setOnClickListener }
                if (voiceAll) stopVoiceAll()
                listenInto(barFor, barBox!!, append = true, continuous = true) { }
                refreshBar()
            }
        }.also { barMic = it }
        val clip = barClip ?: ui.text("📎", 18f, Ui.INK).apply {
            gravity = Gravity.CENTER; contentDescription = "Attach"
            setOnClickListener { v ->
                val pm = android.widget.PopupMenu(m, v)
                val acts = listOf<Pair<String, () -> Unit>>("📷 " + tt("Camera", "కెమెరా") to { camera() }, "🖼️ " + tt("Photos", "ఫోటోలు") to { pickPhotos() },
                    "📄 " + tt("PDF / document", "PDF / పత్రం") to { pickPdf() }, "📑 " + tt("Example format to follow", "అనుసరించాల్సిన నమూనా") to { forExample = true; pickPdf() })
                acts.forEachIndexed { i, (l, _) -> pm.menu.add(0, i, i, l) }
                pm.setOnMenuItemClickListener { it2 -> acts.getOrNull(it2.itemId)?.second?.invoke(); true }
                pm.show()
            }
        }.also { barClip = it }
        val b = bar ?: LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.BOTTOM
            setPadding(m.dp(12), m.dp(6), m.dp(12), m.dp(6))
            addView(LinearLayout(m).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                background = ui.round(Ui.FIELD, 26, Ui.LINE); setPadding(m.dp(6), m.dp(2), m.dp(4), m.dp(2)); elevation = m.dp(4).toFloat()
                addView(clip, LinearLayout.LayoutParams(m.dp(38), m.dp(42)))
                addView(box, LinearLayout.LayoutParams(0, -2, 1f))
                addView(mic, LinearLayout.LayoutParams(m.dp(40), m.dp(40)))
            }, LinearLayout.LayoutParams(0, -2, 1f))
            addView(ui.text("➤", 20f, Ui.ON_TEAL, bold = true).apply {
                gravity = Gravity.CENTER; background = ui.round(Ui.TEAL, 24); elevation = m.dp(4).toFloat(); contentDescription = "Send"
                setOnClickListener { send() }
            }, LinearLayout.LayoutParams(m.dp(48), m.dp(48)).apply { marginStart = m.dp(8) })
        }.also { bar = it }
        refreshBar()
        m.setBottomBar(b)
    }

    private fun refreshBar() {
        val on = listeningId.isNotEmpty() && listeningId == barFor
        barMic?.let { it.text = if (on) "⏹" else "🎤"; it.background = if (on) ui.round(Ui.DANGER_SOFT, 20) else null }
        barClip?.visibility = if (barFor == "change" && stage != "done") View.GONE else View.VISIBLE
    }

    /** ➤ : the matter goes into the chat (as your message); a change goes to the rough copy. */
    private fun send() {
        m.stopListening(); listeningId = ""
        val t = (barBox?.text?.toString() ?: "").trim()
        if (barFor == "change" && stage == "done") {
            val newPapers = donePapers in 0 until papers.size
            if (t.length < 2 && !newPapers) { m.toast(tt("Write or speak first.", "ముందు చెప్పండి.")); return }
            val isChange = CHANGE_WORDS.containsMatchIn(t); val isNext = NEXT_WORDS.containsMatchIn(t)
            when {
                nextMode || (isNext && !isChange) -> startNext(t)
                newPapers && t.length < 2 -> startNext(t)                       // only a paper (a reply came in): the next document
                isChange && !isNext -> { change = t; fromDone = true; revise() }      // a change (a paper with it goes into the change)
                else -> { whichAsk = t; barBox?.setText(""); m.render(); m.scrollToEnd() }      // both or neither: ask once
            }
            return
        }
        if (barFor == "change") { change = t; if (t.length < 2) { m.toast(tt("Write or speak what to change first.", "ఏం మార్చాలో ముందు చెప్పండి.")); return }; fromDone = stage == "done"; revise(); return }
        if (t.isEmpty()) { if (pieces.isNotEmpty() || papers.isNotEmpty()) draft() else m.toast(tt("Write or speak something first.", "ముందు ఏదైనా రాయండి లేదా మాట్లాడండి.")); return }
        pieces.add(t); request = ""; touchedAt = System.currentTimeMillis()
        error = ""; m.render(); m.scrollToEnd()
    }

    private fun busy(text: String) = ui.card(Ui.TEAL_SOFT).apply {
        addView(ui.text(text, 16f, Ui.TEAL_DARK, bold = true))
        put(ui.text("You can keep using your phone. I'll be ready soon.", 13f, Ui.MUTED), 4)
    }

    // ---------------- 1. what do you need? ----------------
    private val office get() = store.letterMode == "office"

    private fun buildStart() {
        // the switch at the top: Public or Office
        m.add(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL
            addView(modeTab("🙋 Public · ప్రజలు", "Applications and letters", !office) { setMode("public") }, LinearLayout.LayoutParams(0, -1, 1f))
            addView(modeTab("🏢 Office · కార్యాలయం", "Office letters and reports", office) { setMode("office") },
                LinearLayout.LayoutParams(0, -1, 1f).apply { marginStart = m.dp(8) })
        }, 12)
        if (office) buildOfficeStart() else buildPublicStart()
    }

    private fun modeTab(title: String, sub: String, on: Boolean, onClick: () -> Unit) = LinearLayout(m).apply {
        orientation = LinearLayout.VERTICAL; setPadding(m.dp(14), m.dp(12), m.dp(14), m.dp(12))
        background = if (on) ui.round(Ui.TEAL, 18) else ui.round(Ui.SURFACE, 18, Ui.LINE)
        addView(ui.text(title, 15f, if (on) Color.WHITE else Ui.INK, bold = true))
        addView(ui.text(sub, 12.5f, if (on) Color.parseColor("#DDFFFFFF") else Ui.MUTED))
        contentDescription = title
        setOnClickListener { onClick() }
    }

    /** Home's Office box: the Office side of the letter helper, with [type] already chosen ("" = let the AI decide). */
    fun openOffice(type: String) {
        m.stopListening(); listeningId = ""
        store.letterMode = "office"; error = ""; panel = ""; m.work.view = "letter"; touchedAt = System.currentTimeMillis()
        if (stage == "start") officeType = type
    }

    private fun setMode(mode: String) {
        if (store.letterMode == mode) return
        m.stopListening(); listeningId = ""
        store.letterMode = mode; error = ""; m.render()
    }

    /** "📥 My letters (n)" on top: goes to the downloaded letters (each can be opened, shared or changed). */
    private fun lettersButton() {
        val n = store.letters.length()
        if (n == 0) return
        m.add(ui.button("📂 Your letters & files · మీ లేఖలు ($n)", "soft") { lettersView?.let { m.scrollToView(it) } }, 8)
    }
    private var lettersView: View? = null
    private var justMade = 0L                    // the letter just made: shown first, marked ✅

    private fun buildPublicStart() {
        lettersButton()
        m.library.box()                        // 📚 the public library and 📁 my files
        m.add(ui.section("✨ Letter helper · లేఖ సహాయకుడు",
            "Write or speak 🎤 everything in one box (➕ Add more as many times as you need). I'll write a rough copy with line numbers; tell me what to change, then get the final Word file.").apply {
            matterBlock(this, "What do you need? Write everything about it here, e.g. \"Leave letter for 2 days, from 18-11 to 19-11, for my sister's marriage\"")
            put(ui.text("Or tap one:", 13f, Ui.MUTED), 14)
            val ideas = listOf("Leave letter", "Application", "Complaint letter", "Request letter", "Bank letter", "Excel list")
            ideas.chunked(2).forEach { row ->
                put(LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL
                    row.forEachIndexed { i, s ->
                        addView(ui.chip(s, false) { request = (s + ": " + request).trim().trimEnd(':'); m.render(); fields["request"]?.let { b -> b.requestFocus(); (b as? EditText)?.setSelection(b.text.length) } }, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
                    }
                }, 6)
            }
            put(ui.text("📎 Related papers (optional)", 14f, Ui.INK, bold = true), 16)
            papersBlock(this)
            exampleBlock(this)
            languageChips(this)
            if (error.isNotBlank()) put(ui.text("⚠️ $error", 13.5f, Ui.DANGER), 12)
            put(ui.button("✨ Prepare the rough copy · రఫ్ కాపీ తయారు చేయి", "primary") { draft() }, 14)
        }, 12)
    }

    // ---------- the owner's old office files: find by Sy.No., village or name (only on the owner's phone) ----------
    private var oldQ = ""
    private var oldFound: org.json.JSONArray? = null
    private var oldBusy = false
    private var oldAnswer = ""                   // Habit's own words about what the files say ("" while thinking or none)
    private var oldThinking = false
    private fun oldFilesBox() {
        if (store.teamKey.isBlank() && store.officeCode.isBlank()) return
        m.add(ui.section("🔎 Old files · పాత ఫైళ్లు", "Find every old letter about a Sy.No., village or name, with dates. Only for your office.").apply {
            val box = ui.input("Sy.No.165 Chinna Musidivada", oldQ).apply { setSingleLine(true); imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH }
            fun go() { oldQ = box.text.toString().trim(); if (oldQ.length >= 2) searchOld() }
            box.setOnEditorActionListener { _, _, _ -> go(); true }
            put(LinearLayout(m).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                addView(box, LinearLayout.LayoutParams(0, -2, 1f))
                addView(ui.button(if (oldBusy) "…" else "🔎", "primary") { go() }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = m.dp(8) })
            }, 8)
            val f = oldFound
            if (f != null && !oldBusy && f.length() > 0 && store.officeCode.isNotBlank())
                put(ui.row(ui.button(if (histBusy) "📜 Writing the history… · చరిత్ర రాస్తున్నాను…" else "📜 Full history with references · పూర్తి చరిత్ర", "primary") { if (!histBusy) askHistory(oldQ) }), 8)
            if (f != null && !oldBusy && f.length() > 0 && (oldThinking || oldAnswer.isNotBlank())) put(LinearLayout(m).apply {
                orientation = LinearLayout.VERTICAL; setPadding(m.dp(14), m.dp(12), m.dp(14), m.dp(12)); background = ui.round(Ui.TEAL_SOFT, 14, Ui.LINE)
                addView(ui.text("🧠 What Habit found · హ్యాబిట్ చెప్పేది", 14f, Ui.TEAL_DARK, bold = true))
                addView(ui.text(if (oldThinking) "Reading the files… · ఫైళ్లు చదువుతున్నాను…" else oldAnswer, 14f, Ui.INK).apply { setTextIsSelectable(true); setLineSpacing(0f, 1.15f) },
                    LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(6) })
            }, 8)
            if (f != null && !oldBusy) {
                if (f.length() == 0) put(ui.text("Nothing found for \"$oldQ\".", 13f, Ui.MUTED), 8)
                else put(ui.text(when {
                        f.optJSONObject(0)?.optBoolean("aside") == true -> "Only staff / election / other lists have these words (not land records) · tap one to read"
                        f.optJSONObject(0)?.optBoolean("weak") == true -> "${f.length()} found, but not in the same line (may not be about this) · tap one to read"
                        else -> "${f.length()} found · Sy.No. matches first · tap one to read" }, 12.5f, Ui.MUTED, bold = true), 8)
                for (i in 0 until f.length()) {
                    val o = f.optJSONObject(i) ?: continue
                    put(LinearLayout(m).apply {
                        orientation = LinearLayout.VERTICAL; setPadding(m.dp(12), m.dp(9), m.dp(12), m.dp(9)); background = ui.round(Ui.FIELD, 12, Ui.LINE)
                        addView(ui.text(listOf(o.optString("date"), o.optString("title")).filter { it.isNotBlank() }.joinToString(" · "), 14f, Ui.INK, bold = true))
                        if (o.optString("about").isNotBlank()) addView(ui.text("📌 " + o.optString("about"), 12.5f, Ui.TEAL_DARK, bold = true))
                        if (o.optString("rc").isNotBlank()) addView(ui.text(o.optString("rc"), 12f, Ui.MUTED))
                        // (11 Dec, the owner: "show only that row, not the whole Excel") the matching rows with their column names,
                        // or the paragraph that has it
                        val part = foundPart(o)
                        if (part != null) addView(part, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(6) })
                        else { val h = o.optJSONArray("hits"); if (h != null && h.length() > 0) addView(ui.text(h.optString(0), 12.5f, Ui.INK).apply { maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END }) }
                        setOnClickListener { showFound(o) }
                    }, 6)
                }
            }
        }, 12)
    }
    private fun searchOld() {
        oldBusy = true; m.render()
        m.io.execute {
            val r = try { Net.post(store, "/api/office/search", JSONObject().put("q", oldQ), owner(), 30_000) } catch (e: Exception) { null }
            m.runOnUiThread {
                oldBusy = false
                if (r != null && r.ok) {
                    oldFound = r.json.optJSONArray("found") ?: org.json.JSONArray()
                    oldAnswer = ""
                    if ((oldFound?.length() ?: 0) > 0 && store.officeCode.isNotBlank()) askOld(oldQ)
                }
                else m.toast(r?.json?.optString("error")?.ifBlank { null } ?: "Couldn't search now. Run the server update and try again.")
                m.render()
            }
        }
    }
    /** A history note of a Sy.No. / village / name from all the office's files: in date order with references, the present
     *  position, what is missing or doubtful, and ideas for the next step. */
    private var histBusy = false
    private fun askHistory(q: String) {
        histBusy = true; m.render()
        m.io.execute {
            val r = try { Net.post(store, "/api/office/ask", JSONObject().put("q", q).put("lang", store.lang).put("history", true), owner(), 180_000) } catch (e: Exception) { null }
            m.runOnUiThread {
                histBusy = false; m.render()
                val t = r?.json?.optString("answer")?.trim().orEmpty()
                if (t.isBlank()) { m.toast(if (r?.json?.optBoolean("none") == true) "Nothing about \"$q\" in the office files yet." else "No AI could write it just now (Claude resting and the home PC off). Try again later."); return@runOnUiThread }
                val v = TextView(m).apply { text = t; textSize = 14.5f; setTextColor(Ui.INK); setTextIsSelectable(true); setLineSpacing(0f, 1.2f); setPadding(m.dp(18), m.dp(8), m.dp(18), m.dp(8)) }
                android.app.AlertDialog.Builder(m).setTitle("📜 History · $q")
                    .setView(android.widget.ScrollView(m).apply { addView(v) })
                    .setPositiveButton("➕ Use in a letter") { _, _ -> pieces.add("History of $q from the office files:\n$t"); m.render(); m.toast("Added to the matter box") }
                    .setNeutralButton("📤 Share") { _, _ -> try { m.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "History · $q\n\n$t"), "Share")) } catch (e: Exception) { } }
                    .setNegativeButton("Close", null).show()
            }
        }
    }

    /** Habit reads what was found and says, in plain words, what the files show about it and what each is for. */
    private fun askOld(q: String) {
        oldThinking = true
        m.io.execute {
            val r = try { Net.post(store, "/api/office/ask", JSONObject().put("q", q).put("lang", store.lang), owner(), 90_000) } catch (e: Exception) { null }
            m.runOnUiThread {
                if (q != oldQ) return@runOnUiThread
                oldThinking = false
                oldAnswer = if (r != null && r.ok) r.json.optString("answer").trim() else ""
                m.render()
            }
        }
    }
    /** The rows found (each as "column: value" lines, like a card) or the paragraph found. */
    private fun foundPart(o: JSONObject, all: Boolean = false): View? {
        val head = o.optJSONArray("head"); val cells = o.optJSONArray("cells")
        if (cells != null && cells.length() > 0) return LinearLayout(m).apply {
            orientation = LinearLayout.VERTICAL
            val n = if (all) cells.length() else minOf(cells.length(), 2)
            for (r in 0 until n) {
                val row = cells.optJSONArray(r) ?: continue
                addView(LinearLayout(m).apply {
                    orientation = LinearLayout.VERTICAL; setPadding(m.dp(10), m.dp(6), m.dp(10), m.dp(6)); background = ui.round(Ui.TEAL_SOFT, 10)
                    for (c in 0 until row.length()) {
                        val v = row.optString(c).trim(); if (v.isBlank()) continue
                        val k = head?.optString(c)?.trim().orEmpty()
                        addView(ui.text(if (k.isNotBlank()) "$k: $v" else v, 13f, Ui.INK).apply { setTextIsSelectable(true) })
                    }
                }, LinearLayout.LayoutParams(-1, -2).apply { if (r > 0) topMargin = m.dp(6) })
            }
            if (!all && cells.length() > n) addView(ui.text("+ ${cells.length() - n} more row(s) · tap to see", 12f, Ui.MUTED), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })
        }
        val part = o.optString("part")
        if (part.isNotBlank()) return ui.text(part, 13f, Ui.INK).apply { if (!all) { maxLines = 5; ellipsize = android.text.TextUtils.TruncateAt.END }; setTextIsSelectable(true); setLineSpacing(0f, 1.12f) }
        return null
    }
    /** Only what was found in the file; the whole file one tap further. */
    private fun showFound(o: JSONObject) {
        val part = foundPart(o, all = true) ?: run { readOld(o.optString("id"), o.optString("title"), o.optString("about")); return }
        val head = o.optJSONArray("head"); val cells = o.optJSONArray("cells")
        val asText = if (cells != null && cells.length() > 0) (0 until cells.length()).joinToString("\n") { r -> val row = cells.optJSONArray(r)
            (0 until (row?.length() ?: 0)).mapNotNull { c -> row!!.optString(c).trim().takeIf { it.isNotBlank() }?.let { v -> (head?.optString(c)?.trim()?.takeIf { it.isNotBlank() }?.let { "$it: " } ?: "") + v } }.joinToString(", ") }
            else o.optString("part")
        android.app.AlertDialog.Builder(m).setTitle("🔎 " + o.optString("title"))
            .setView(android.widget.ScrollView(m).apply { addView(LinearLayout(m).apply { setPadding(m.dp(18), m.dp(8), m.dp(18), m.dp(8)); addView(part, LinearLayout.LayoutParams(-1, -2)) }) })
            .setPositiveButton("➕ Use in this letter") { _, _ -> pieces.add("From the old file \"${o.optString("title")}\" (the part about \"$oldQ\"):\n$asText"); m.render(); m.toast("Added to the matter box") }
            .setNeutralButton("📄 Whole file") { _, _ -> readOld(o.optString("id"), o.optString("title"), o.optString("about")) }
            .setNegativeButton("Close", null).show()
    }
    private fun readOld(id: String, title: String, about: String = "") {
        m.io.execute {
            val r = try { Net.post(store, "/api/office/read", JSONObject().put("id", id), owner(), 30_000) } catch (e: Exception) { null }
            m.runOnUiThread {
                val text = r?.json?.optString("text").orEmpty()
                if (r == null || !r.ok || text.isBlank()) { m.toast("Couldn't open it."); return@runOnUiThread }
                val v = TextView(m).apply { this.text = text; textSize = 14f; setTextColor(Ui.INK); setTextIsSelectable(true); setPadding(m.dp(18), m.dp(8), m.dp(18), m.dp(8)) }
                android.app.AlertDialog.Builder(m).setTitle(title)
                    .setView(android.widget.ScrollView(m).apply { addView(v) })
                    .setPositiveButton("➕ Use in this letter") { _, _ -> pieces.add("From the old file \"$title\": " + text.take(2500)); m.render(); m.toast("Added to the matter box") }
                    .setNeutralButton("✏️ What is this file?") { _, _ -> tellAbout(id, title, about) }
                    .setNegativeButton("Close", null).show()
            }
        }
    }

    /** Someone in the office says what a file is ("GO 388 regularised list", "Election: polling stations, 2024"): Habit keeps it. */
    private fun tellAbout(id: String, title: String, about: String) {
        val box = ui.input("e.g. GO 388 regularisation, approved list, 2024", about)
        android.app.AlertDialog.Builder(m).setTitle("What is \"$title\"?")
            .setMessage("Say it in a few words, so Habit and your staff understand it (what it is for, which GO or scheme, the year). This file only; only your office sees it.")
            .setView(LinearLayout(m).apply { setPadding(m.dp(20), m.dp(4), m.dp(20), 0); addView(box, LinearLayout.LayoutParams(-1, -2)) })
            .setPositiveButton("Save") { _, _ ->
                val a = box.text.toString().trim()
                m.io.execute {
                    val r = try { Net.post(store, "/api/office/about", JSONObject().put("id", id).put("about", a), owner(), 20_000) } catch (e: Exception) { null }
                    m.runOnUiThread {
                        if (r != null && r.ok) {
                            val f = oldFound
                            if (f != null) for (i in 0 until f.length()) f.optJSONObject(i)?.takeIf { it.optString("id") == id }?.put("about", r.json.optString("about"))
                            m.toast("Saved ✓ Habit knows what this file is"); m.render()
                        } else m.toast(r?.json?.optString("error")?.ifBlank { null } ?: "Couldn't save now. Run the server update and try again.")
                    }
                }
            }.setNegativeButton("Cancel", null).show()
    }

    // ---------- the office space: one person makes it, the staff join with its code, and all share the old files ----------
    private var space: JSONObject? = null        // what the server says about our office (null: not asked yet)
    private var spaceHead = false
    private var spaceFor = ""                    // the code the office was last asked for
    private var spaceBusy = ""                   // "" or what is going on ("Adding 3 of 10…")
    private var spaceForm = ""                   // "" | "create" | "join"
    private var spaceNote = ""
    private fun loadSpace() {
        if (store.officeCode.isBlank()) { space = null; return }
        spaceFor = store.officeCode; spaceNote = ""
        m.io.execute {
            var r = try { Net.post(store, "/api/office/me", JSONObject(), owner(), 20_000) } catch (e: Exception) { null }
            if (r != null && r.code == 403)          // a code saved in Settings: join with it
                r = try { Net.post(store, "/api/office/join", JSONObject().put("code", store.officeCode).put("name", store.officeName.ifBlank { "Staff" }), emptyMap(), 20_000)
                    .let { j -> if (j.ok) Net.post(store, "/api/office/me", JSONObject(), owner(), 20_000) else j } } catch (e: Exception) { null }
            m.runOnUiThread {
                if (r != null && r.ok) { space = r.json.optJSONObject("office"); spaceHead = r.json.optBoolean("head") }
                else { space = null; spaceNote = r?.error("") ?: ""; if (spaceNote.isBlank() || r?.code == 404) spaceNote = "Couldn't open the office now. Run the server update, or check the internet." }
                m.render()
            }
        }
    }
    private fun spacePost(path: String, body: JSONObject, done: (Net.Reply) -> Unit) {
        spaceBusy = "…"; m.render()
        m.io.execute {
            val r = Net.post(store, path, body, owner(), 30_000)
            m.runOnUiThread { spaceBusy = ""; if (!r.ok) m.toast(r.error("Couldn't do it now. Run the server update and try again.")); done(r); m.render() }
        }
    }
    private fun shareCode(code: String, name: String) {
        val t = "Join our office \"$name\" in Habit AI Lite:\nOffice letters › 🏢 Office space › Join, and type the code: $code"
        try { m.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), "Send the office code")) } catch (e: Exception) { }
    }
    private fun officeSpaceBox() {
        if (store.officeCode.isBlank()) { space = null; spaceHead = false } else if (spaceFor != store.officeCode) loadSpace()
        val o = space
        m.add(ui.section("🏛 Office space · కార్యాలయ స్థలం",
            if (o == null) "For your whole office: one person makes it, the staff join with its code. Then everyone gets the office's old letters (find by Sy.No.) and letters in your own office's way."
            else "Your office's old letters are shared only inside this office. Other offices learn just the way of writing, with names and numbers hidden.").apply {
            if (spaceBusy.isNotBlank()) put(ui.text("⏳ $spaceBusy", 13.5f, Ui.TEAL, bold = true), 8)
            if (o == null) {
                if (store.officeCode.isNotBlank() && spaceNote.isBlank()) { put(ui.text("Opening your office…", 13f, Ui.MUTED), 8); return@apply }
                if (spaceNote.isNotBlank()) put(ui.text("⚠️ $spaceNote", 13f, Ui.DANGER), 8)
                when (spaceForm) {
                    "create" -> {
                        val n = ui.input("Office name, e.g. Tahsildar Office, Pendurthi", store.officeInfo.optString("office"))
                        val pl = ui.input("Place / Mandal, District (optional)", store.officeInfo.optString("district"))
                        put(n, 8); put(pl, 8)
                        put(ui.row(ui.button("Make it", "primary") {
                            val name = n.text.toString().trim()
                            if (name.length < 3) { m.toast("Write the office's name."); return@button }
                            spacePost("/api/office/create", JSONObject().put("name", name).put("place", pl.text.toString().trim())) { r ->
                                if (r.ok) {
                                    store.officeCode = r.json.optString("code"); store.officeHead = r.json.optString("headKey"); spaceFor = store.officeCode
                                    space = r.json.optJSONObject("office"); spaceHead = true; spaceForm = ""; spaceNote = ""
                                    m.toast("Office space made ✓ Send the code to your staff.")
                                }
                            }
                        }, ui.button("Cancel", "ghost") { spaceForm = ""; m.render() }), 10)
                    }
                    "join" -> {
                        val c = ui.input("Office code, e.g. TAH-7K29Q").apply { setSingleLine(true) }
                        val nm = ui.input("Your name (the head sees it)", store.officeName).apply { setSingleLine(true) }
                        put(c, 8); put(nm, 8)
                        put(ui.row(ui.button("Join", "primary") {
                            val code = c.text.toString().trim().uppercase()
                            if (code.length < 5) { m.toast("Type the code your office head gave."); return@button }
                            store.officeName = nm.text.toString()
                            spacePost("/api/office/join", JSONObject().put("code", code).put("name", store.officeName.ifBlank { "Staff" })) { r ->
                                if (r.ok) { store.officeCode = code; spaceFor = code; store.officeHead = ""; space = r.json.optJSONObject("office"); spaceHead = false; spaceForm = ""; spaceNote = ""; m.toast("Joined ✓") }
                            }
                        }, ui.button("Cancel", "ghost") { spaceForm = ""; m.render() }), 10)
                    }
                    else -> put(ui.row(ui.button("➕ Make our office", "primary") { spaceForm = "create"; spaceNote = ""; m.render() },
                        ui.button("🔑 Join with a code") { spaceForm = "join"; spaceNote = ""; m.render() }), 10)
                }
                return@apply
            }
            put(ui.text("🏢 " + o.optString("name"), 16f, Ui.INK, bold = true), 10)
            put(ui.text(listOfNotNull(o.optString("place").ifBlank { null }, "${o.optInt("files")} old files", if (spaceHead) "you are the head" else null).joinToString(" · "), 12.5f, Ui.MUTED), 2)
            put(ui.text("Code: ${store.officeCode}", 14f, Ui.TEAL, bold = true).apply { setTextIsSelectable(true) }, 8)
            put(ui.row(ui.button("📤 Send the code") { shareCode(store.officeCode, o.optString("name")) },
                ui.button("📎 Add old files") { pickOfficeFiles() }), 8)
            put(ui.text("🖥 Many files or folders: on a computer open ${store.server.removePrefix("https://")}/office and drag them in.", 12f, Ui.MUTED), 6)
            if (spaceHead) {
                put(ui.text("Head only", 13f, Ui.INK, bold = true), 14)
                put(ui.chip((if (o.optBoolean("share", true)) "✅" else "⬜") + " Other offices may learn our way of writing (names & numbers hidden)", o.optBoolean("share", true)) {
                    spacePost("/api/office/settings", JSONObject().put("share", !o.optBoolean("share", true))) { r -> if (r.ok) space = r.json.optJSONObject("office") }
                }, 6)
                put(ui.row(ui.button("🔄 New code") {
                    android.app.AlertDialog.Builder(m).setMessage("Make a new code? The old code stops working for new joins, and staff must type the new one.")
                        .setPositiveButton("New code") { _, _ -> spacePost("/api/office/new-code", JSONObject()) { r -> if (r.ok) { store.officeCode = r.json.optString("code"); spaceFor = store.officeCode; m.toast("New code ready ✓") } } }
                        .setNegativeButton("Cancel", null).show()
                }), 8)
                val mem = o.optJSONArray("members")
                if (mem != null && mem.length() > 0) {
                    put(ui.text("Staff (${mem.length()})", 13f, Ui.MUTED, bold = true), 10)
                    for (i in 0 until mem.length()) {
                        val x = mem.optJSONObject(i) ?: continue
                        put(LinearLayout(m).apply {
                            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                            addView(ui.text("👤 " + x.optString("name"), 14f, Ui.INK), LinearLayout.LayoutParams(0, -2, 1f))
                            addView(ui.button("Remove", "ghost") {
                                android.app.AlertDialog.Builder(m).setMessage("Remove ${x.optString("name")}? That phone can't use the office's files any more.")
                                    .setPositiveButton("Remove") { _, _ -> spacePost("/api/office/remove", JSONObject().put("d", x.optString("d"))) { r -> if (r.ok) space = r.json.optJSONObject("office") } }
                                    .setNegativeButton("Cancel", null).show()
                            })
                        }, 4)
                    }
                }
            }
            put(ui.row(ui.button("Leave this office", "ghost") {
                android.app.AlertDialog.Builder(m).setMessage(if (spaceHead) "Leave? You are the head: keep the code safe if you want to come back (as staff). The office and its files stay." else "Leave this office on this phone?")
                    .setPositiveButton("Leave") { _, _ -> store.officeCode = ""; store.officeHead = ""; space = null; spaceHead = false; spaceFor = ""; m.render() }
                    .setNegativeButton("Cancel", null).show()
            }), 12)
        }, 12)
    }
    private fun pickOfficeFiles() {
        m.leavingForSystemScreen = true
        val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        try { m.startActivityForResult(i, MainActivity.REQ_OFFICE_FILES) } catch (e: Exception) { m.leavingForSystemScreen = false; m.toast("Couldn't open your files.") }
    }
    /** The picked old files go to the office one by one (only their text is kept there). */
    fun onOfficeFiles(uris: List<Uri>) {
        if (uris.isEmpty()) return
        spaceBusy = "Adding 1 of ${uris.size}…"; m.render()
        m.io.execute {
            var added = 0; var same = 0; var bad = 0; var waited = false
            for ((k, uri) in uris.withIndex()) {
                m.runOnUiThread { spaceBusy = "Adding ${k + 1} of ${uris.size}…"; m.render() }
                var name = "file"; var type = m.contentResolver.getType(uri) ?: ""
                try { m.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0)?.let { name = it } } } catch (e: Exception) { }
                if (uri.scheme == "file") name = (uri.lastPathSegment ?: name).substringAfter('_')
                if (type.isBlank() && name.endsWith(".docx", true)) type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                val bytes = try { m.contentResolver.openInputStream(uri)?.use { inp -> val b = inp.readBytes(); if (b.size > 15 * 1024 * 1024) null else b } } catch (e: Throwable) { null }
                if (bytes == null) { bad++; continue }
                if (waited && !(name.endsWith(".docx", true) || name.endsWith(".txt", true))) { bad++; continue }
                val r = Net.post(store, "/api/office/add", JSONObject().put("name", name).put("path", name).put("mediaType", type)
                    .put("data", android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)), owner(), 180_000)
                when {
                    r.ok && r.json.optBoolean("added") -> added++
                    r.ok && r.json.optBoolean("same") -> same++
                    r.code == 429 -> { waited = true; bad++ }
                    else -> bad++
                }
            }
            m.runOnUiThread {
                spaceBusy = ""
                m.toast(listOfNotNull("✓ $added added", if (same > 0) "$same were already there" else null, if (bad > 0) "$bad couldn't be read" else null,
                    if (waited) "PDFs/photos wait till tomorrow (Word files go now)" else null).joinToString(" · "))
                spaceFor = ""; m.render()
            }
        }
    }

    private fun buildOfficeStart() {
        lettersButton()
        oldFilesBox()
        m.library.box()                        // 📚 the public library and 📁 my files
        m.add(ui.section("🏢 Office letters · కార్యాలయ లేఖలు",
            "Letters, reports, memos, proceedings and notices in office format. Add the petition or the earlier letter, and I'll read it first.").apply {
            put(ui.text("1. What to prepare? (slide ⟷)", 14f, Ui.INK, bold = true), 12)
            put(android.widget.HorizontalScrollView(m).apply {
                isHorizontalScrollBarEnabled = false
                addView(LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL
                    // the chosen one first
                    OFFICE_TYPES.sortedByDescending { it.second == officeType }.forEachIndexed { i, (icon, name) ->
                        addView(ui.chip("$icon $name", officeType == name) { officeType = if (officeType == name) "" else name; m.render() },
                            LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
                    }
                })
            }, 6)
            put(ui.text("2. What is the matter? (write or speak everything here; ➕ Add more as many times as you need)", 14f, Ui.INK, bold = true), 16)
            matterBlock(this, "e.g. \"Report to the RDO on the joint survey in Sy.No. …: who objected, what was found…\"")
            put(ui.text("3. Related papers (optional)", 14f, Ui.INK, bold = true), 16)
            papersBlock(this)
            exampleBlock(this)
            languageChips(this)
            if (error.isNotBlank()) put(ui.text("⚠️ $error", 13.5f, Ui.DANGER), 12)
            put(ui.button("✨ Prepare the rough copy · రఫ్ కాపీ తయారు చేయి", "primary") { draft() }, 14)
        }, 12)
        officeCard()
        officeSpaceBox()
        m.add(ui.text("Papers you add are read by Claude AI only to write this document, and kept on the Habit server only until it is made (at most 6 hours). " +
            "\"Hide personal details\" doesn't cover photos and PDFs. Don't add secret or classified papers, and follow your office's rules on using AI tools.", 12f, Ui.MUTED), 10)
    }

    private fun languageChips(sec: LinearLayout) {
        sec.put(ui.text("Letter language", 14f, Ui.INK, bold = true), 16)
        sec.put(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL
            listOf("" to "Auto", "en" to "English", "te" to "తెలుగు").forEachIndexed { i, (k, l) ->
                addView(ui.chip(l, letterLang == k) { letterLang = k; store.letterLang = k; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
            }
        }, 6)
    }

    // ---------------- the office's own details (saved on this phone) ----------------
    private fun officeLine(o: JSONObject) = listOf(o.optString("desig"), o.optString("office"), o.optString("district")).filter { it.isNotBlank() }.joinToString(", ")

    private fun officeCard() {
        val o = store.officeInfo
        val line = officeLine(o)
        m.add(ui.section("🏢 Your office · మీ కార్యాలయం", "Saved only on this phone. Used for the From line, the header and the signature, so you don't type them every time.").apply {
            if (!editOffice && line.isNotBlank()) {
                val more = listOf(o.optString("name").takeIf { it.isNotBlank() }?.let { "Officer: $it" },
                    o.optString("ref").takeIf { it.isNotBlank() }?.let { "Rc.No. style: $it" }, o.optString("contact").takeIf { it.isNotBlank() }).filterNotNull()
                put(ui.text(line, 15f, Ui.INK, bold = true), 10)
                if (more.isNotEmpty()) put(ui.text(more.joinToString("\n"), 13.5f, Ui.MUTED), 2)
                put(ui.row(ui.button("✏️ Change") { officeDraft = JSONObject(o.toString()); editOffice = true; m.render() }), 8)
                return@apply
            }
            val d = officeDraft ?: JSONObject(o.toString()).also { officeDraft = it }
            fun field(key: String, hint: String) = put(ui.input(hint, d.optString(key)).apply { onText { d.put(key, it.trim()) } }, 8)
            field("desig", "Designation, e.g. Tahsildar")
            field("office", "Office, e.g. Tahsildar Office, ____ Mandal")
            field("district", "District, e.g. Visakhapatnam District")
            field("name", "Officer's name (optional)")
            field("ref", "Rc.No. style (optional), e.g. Rc.No.B")
            field("contact", "Office phone or email (optional)")
            put(ui.row(ui.button("Save", "primary") {
                if (d.optString("desig").isBlank() || d.optString("office").isBlank()) { m.toast("Write at least the designation and the office."); return@button }
                store.officeInfo = d; officeDraft = null; editOffice = false; m.toast("Office details saved ✓"); m.render()
            }, ui.button("Cancel", "ghost") { officeDraft = null; editOffice = false; m.render() }), 10)
        }, 12)
    }

    // ---------------- papers about the matter ----------------
    private fun papersBlock(sec: LinearLayout) {
        sec.put(ui.text("Add the petition, an earlier letter, an order or any paper about the matter. I'll read it to understand.", 12.5f, Ui.MUTED), 4)
        sec.put(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL
            listOf(ui.button("📷 Camera") { camera() }, ui.button("🖼️ Photos") { pickPhotos() }, ui.button("📄 PDF") { pickPdf() })
                .forEachIndexed { i, b -> addView(b, LinearLayout.LayoutParams(0, -2, 1f).apply { if (i > 0) marginStart = m.dp(6) }) }
        }, 8)
        papers.forEachIndexed { i, p -> sec.put(paperRow(p, i), 8) }
        if (addingPaper) sec.put(ui.text("⏳ Getting the paper ready…", 13f, Ui.MUTED), 6)
        if (papers.isNotEmpty()) sec.put(ui.text("${papers.size} of $MAX_PAPERS papers · ${kb(papers.sumOf { it.data.size })} · read by Claude AI only for this letter, " +
            "and deleted from the Habit server after it is made (at most 6 hours)", 12f, Ui.MUTED), 4)
    }

    /** A small box: an example letter whose format to follow (from this phone); from a computer: the Teach page. */
    private fun exampleBlock(sec: LinearLayout) {
        loadExample()
        sec.put(ui.text("📑 Example format (optional) · నమూనా", 14f, Ui.INK, bold = true), 16)
        val ex = example
        if (ex == null) {
            sec.put(ui.text("Have a letter in the format you want? Add it: I'll follow its layout, not its facts.", 12.5f, Ui.MUTED), 4)
            sec.put(LinearLayout(m).apply {
                orientation = LinearLayout.HORIZONTAL
                listOf(ui.button("📷", "soft") { forExample = true; camera() }, ui.button("🖼️", "soft") { forExample = true; pickPhotos() }, ui.button("📄 PDF", "soft") { forExample = true; pickPdf() })
                    .forEachIndexed { i, b -> addView(b, LinearLayout.LayoutParams(0, -2, 1f).apply { if (i > 0) marginStart = m.dp(6) }) }
            }, 6)
        } else sec.put(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(m.dp(8), m.dp(6), m.dp(6), m.dp(6)); background = ui.round(Ui.SUN_SOFT, 12, Ui.LINE)
            if (ex.thumb != null) addView(ImageView(m).apply { setImageBitmap(ex.thumb); scaleType = ImageView.ScaleType.CENTER_CROP; background = ui.round(Ui.LINE, 6); clipToOutline = true }, LinearLayout.LayoutParams(m.dp(36), m.dp(36)))
            else addView(TextView(m).apply { text = "📑"; textSize = 20f; gravity = Gravity.CENTER }, LinearLayout.LayoutParams(m.dp(36), m.dp(36)))
            addView(ui.stack(ui.text(ex.name, 13.5f, Ui.INK, bold = true).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.MIDDLE },
                ui.text("Format to follow · kept for the next letters too", 11.5f, Ui.MUTED)), LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = m.dp(8) })
            addView(ui.button("✕", "ghost") { setExample(null); m.render() }.apply { contentDescription = "Remove the example" })
        }, 6)
        if (office) sec.put(ui.text("🖥 From a computer: open ${store.server.removePrefix("https://")}/teach › 📑 Example letters, and upload Word, PDF or photos. Habit picks the closest one by itself.", 12f, Ui.MUTED), 6)
    }

    /** The owner's phone (with the team key) also gets their own old office files; others never do. */
    private fun owner(): Map<String, String> = buildMap {
        if (store.teamKey.isNotBlank()) put("X-Admin-Key", store.teamKey)
        if (store.officeCode.isNotBlank()) put("X-Office-Code", store.officeCode)    // office staff: the office's old files too
        if (store.officeHead.isNotBlank()) put("X-Office-Head", store.officeHead)
    }

    private fun kb(n: Int) = if (n >= 1024 * 1024) String.format(java.util.Locale.ENGLISH, "%.1f MB", n / 1048576f) else "${maxOf(1, n / 1024)} KB"

    private fun paperRow(p: Paper, i: Int) = LinearLayout(m).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        setPadding(m.dp(8), m.dp(8), m.dp(8), m.dp(8)); background = ui.round(Ui.FIELD, 14, Ui.LINE)
        if (p.thumb != null) addView(ImageView(m).apply { setImageBitmap(p.thumb); scaleType = ImageView.ScaleType.CENTER_CROP; background = ui.round(Ui.LINE, 8); clipToOutline = true },
            LinearLayout.LayoutParams(m.dp(46), m.dp(46)))
        else addView(TextView(m).apply { text = when (p.mime) { DOCX -> "📝"; XLSX -> "📊"; else -> "📄" }; textSize = 26f; gravity = Gravity.CENTER }, LinearLayout.LayoutParams(m.dp(46), m.dp(46)))
        addView(ui.stack(ui.text(p.name, 14f, Ui.INK, bold = true).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.MIDDLE },
            ui.text((when { p.mime == "application/pdf" -> "PDF"; p.mime == DOCX -> "Word"; p.mime == XLSX -> "Excel"; p.mime.startsWith("text/") -> "Text"; else -> "Photo" }) + " · " + kb(p.data.size), 12f, Ui.MUTED)),
            LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = m.dp(10) })
        addView(ui.button("✕", "ghost") { papers.removeAt(i); docsId = ""; m.render() }.apply { contentDescription = "Remove ${p.name}" })
    }

    private fun roomFor(): Int {
        if (forExample) return 1
        val left = MAX_PAPERS - nowCount()
        if (left <= 0) m.toast("You can add up to $MAX_PAPERS papers. Remove one first.")
        return left
    }

    private fun camera() {
        if (roomFor() <= 0) return
        val file = CameraFiles.file(m)
        file.parentFile?.mkdirs(); file.delete()
        val uri = CameraFiles.uri(m)
        val i = Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        i.clipData = ClipData.newRawUri("photo", uri)
        m.startCamera(i, MainActivity.REQ_LETTER_CAMERA, "No camera app found. Tap 🖼️ Photos instead.")
    }

    private fun pickPhotos() {
        val left = roomFor(); if (left <= 0) return
        m.leavingForSystemScreen = true
        val i = if (Build.VERSION.SDK_INT >= 33) Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*").apply {
                if (left > 1) putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, minOf(left, MediaStore.getPickImagesMaxLimit()))
            }
            else Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, left > 1)
        try { m.startActivityForResult(i, MainActivity.REQ_LETTER_PHOTOS) }
        catch (e: Exception) {
            try { m.startActivityForResult(Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE), MainActivity.REQ_LETTER_PHOTOS) }
            catch (e2: Exception) { m.leavingForSystemScreen = false; m.toast("Couldn't open your photos.") }
        }
    }

    private fun pickPdf() {
        if (roomFor() <= 0) return
        m.leavingForSystemScreen = true
        try { m.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, !forExample), MainActivity.REQ_LETTER_PDF) }
        catch (e: Exception) {
            try { m.startActivityForResult(Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, !forExample), MainActivity.REQ_LETTER_PDF) }
            catch (e2: Exception) { m.leavingForSystemScreen = false; m.toast("Couldn't open your files.") }
        }
    }

    /** The photo just taken with the camera. */
    fun onCamera() {
        val f = CameraFiles.file(m)
        if (!f.exists() || f.length() == 0L) { m.toast("No photo was taken."); return }
        addPhotos(listOf(Uri.fromFile(f)))
    }

    fun onPhotos(list: List<Uri>) = addPhotos(if (forExample) list.take(1) else list.take(maxOf(0, MAX_PAPERS - nowCount())))

    private fun addPhotos(list: List<Uri>) {
        if (list.isEmpty()) return
        addingPaper = true; m.render()
        m.io.execute {
            val made = list.mapNotNull { u -> Images.prepare(m, u, 1568) }
            try { CameraFiles.file(m).delete() } catch (e: Exception) { }
            m.runOnUiThread {
                addingPaper = false
                if (forExample) {
                    forExample = false
                    made.firstOrNull()?.let { setExample(Paper("Example photo.jpg", "image/jpeg", it, thumbOf(it))) } ?: m.toast("Couldn't open the photo.")
                    m.render(); return@runOnUiThread
                }
                var n = papers.count { it.mime != "application/pdf" }
                for (b in made) {
                    if (nowCount() >= MAX_PAPERS) break
                    if (nowBytes() + b.size > MAX_ALL) { m.toast("That's too much together. Remove a paper first."); break }
                    papers.add(Paper("Photo ${++n}.jpg", "image/jpeg", b, thumbOf(b))); docsId = ""
                }
                if (made.size < list.size) m.toast("Couldn't open some of the photos.")
                m.render()
            }
        }
    }

    private fun thumbOf(b: ByteArray): Bitmap? = try {
        BitmapFactory.decodeByteArray(b, 0, b.size, BitmapFactory.Options().apply { inSampleSize = 8 })
    } catch (e: Throwable) { null }

    /** The words of a PowerPoint deck, slide by slide (read from its XML, no AI). */
    private fun pptxText(inp: java.io.InputStream): String {
        val slides = sortedMapOf<Int, String>()
        val esc = { t: String -> t.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&") }
        java.util.zip.ZipInputStream(inp).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                val n = Regex("^ppt/slides/slide(\\d+)\\.xml$").find(e.name)?.groupValues?.get(1)?.toIntOrNull()
                if (n != null && slides.size < 300) {
                    val xml = z.readBytes().toString(Charsets.UTF_8)
                    val paras = Regex("<a:p>([\\s\\S]*?)</a:p>").findAll(xml).map { p -> Regex("<a:t>([^<]*)</a:t>").findAll(p.groupValues[1]).joinToString("") { esc(it.groupValues[1]) }.trim() }.filter { it.isNotBlank() }
                    slides[n] = paras.joinToString("\n")
                }
            }
        }
        return slides.entries.filter { it.value.isNotBlank() }.joinToString("\n\n") { "Slide ${it.key}:\n${it.value}" }.take(60_000)
    }

    private fun docMime(name: String, uri: Uri): String? {
        val t = m.contentResolver.getType(uri) ?: ""
        return when {
            t == DOCX || name.endsWith(".docx", true) -> DOCX
            t == XLSX || name.endsWith(".xlsx", true) -> XLSX
            t.startsWith("text/") || Regex("\\.(txt|md|csv)$", RegexOption.IGNORE_CASE).containsMatchIn(name) -> "text/plain"
            else -> null
        }
    }

    /** Shared from another app (Share › Give to Habit › "Tell Habit what to do"): the file opens in this chat, attached,
     *  and Habit asks what to do with it (a reply letter, a summary, a check, or just keep it). */
    fun takeShared(uris: List<Uri>) {
        if (uris.isEmpty()) return
        m.openLetter("", if (store.officeCode.isNotBlank()) "office" else store.letterMode)
        sharedAsk = true; sharedUris = uris
        val imgs = uris.filter { (m.contentResolver.getType(it) ?: "").startsWith("image/") }
        if (imgs.isNotEmpty()) addPhotos(imgs.take(MAX_PAPERS))
        uris.filter { it !in imgs }.take(MAX_PAPERS).forEach { onPdf(it) }
    }

    fun onPdf(uri: Uri) {
        if (nowCount() >= MAX_PAPERS && !forExample) return
        addingPaper = true; m.render()
        m.io.execute {
            var name = "Document.pdf"
            try { m.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0)?.let { name = it } } } catch (e: Exception) { }
            if (uri.scheme == "file") name = (uri.lastPathSegment ?: name).substringAfter('_')
            // PowerPoint (.pptx): its words are read here on the phone (a deck with pictures is often big) and go as text
            if (!forExample && (name.endsWith(".pptx", true) || (m.contentResolver.getType(uri) ?: "") == "application/vnd.openxmlformats-officedocument.presentationml.presentation")) {
                val text = OfficeText.read(m, uri, name)
                m.runOnUiThread {
                    addingPaper = false
                    when {
                        text.isNullOrBlank() -> m.toast(tt("No words could be read from that PowerPoint. Save it as PDF and attach the PDF.", "ఆ PowerPoint లో మాటలు చదవలేకపోయాను. PDF గా సేవ్ చేసి పంపండి."))
                        nowCount() >= MAX_PAPERS -> m.toast(tt("$MAX_PAPERS papers at most.", "గరిష్ఠం $MAX_PAPERS పేపర్లు."))
                        else -> { papers.add(Paper(name, "text/plain", text.toByteArray(Charsets.UTF_8), null)); docsId = "" }
                    }
                    m.render()
                }
                return@execute
            }
            if (!forExample && Regex("\\.(doc|ppt|xls)$", RegexOption.IGNORE_CASE).containsMatchIn(name)) {   // the old Office files can't be read
                m.runOnUiThread { addingPaper = false; m.toast(tt("That is an old Office file (.doc/.ppt/.xls). Open it and save it as .docx/.pptx/.xlsx or PDF, then attach it.", "అది పాత Office ఫైల్ (.doc/.ppt/.xls). దాన్ని తెరిచి .docx/.pptx/.xlsx లేదా PDF గా సేవ్ చేసి జత చేయండి.")); m.render() }
                return@execute
            }
            var tooBig = false
            var bytes: ByteArray? = try {
                m.contentResolver.openInputStream(uri)?.use { inp ->
                    val out = java.io.ByteArrayOutputStream(); val buf = ByteArray(64 * 1024); var total = 0
                    while (true) { val n = inp.read(buf); if (n < 0) break; total += n; if (total > MAX_PDF) { tooBig = true; return@use null }; out.write(buf, 0, n) }
                    out.toByteArray()
                }
            } catch (e: Exception) { null }
            // (9 Dec: a big scanned PDF was simply refused.) A big PDF is made lighter here: its pages as pictures in a small PDF
            var shrunk = 0
            val isPdf = name.endsWith(".pdf", true) || (m.contentResolver.getType(uri) ?: "") == "application/pdf"
            if (tooBig && isPdf) {
                val room = (if (forExample) MAX_PDF else MAX_ALL - nowBytes()).coerceAtLeast(1024 * 1024)
                OfficeText.shrinkPdf(m, uri, minOf(room, MAX_PDF))?.let { (b, pages) -> bytes = b; shrunk = pages }
            }
            val got = bytes
            m.runOnUiThread {
                addingPaper = false
                if (shrunk > 0) m.toast(tt("Big PDF: I made it lighter ($shrunk pages) so it can be read.", "పెద్ద PDF: చదవడానికి వీలుగా తేలిక చేశాను ($shrunk పేజీలు)."))
                when {
                    got == null && tooBig && isPdf -> m.toast(tt("“$name” is too big even after making it lighter. Remove another paper first, or attach fewer pages.", "“$name” తేలిక చేసినా పెద్దగానే ఉంది. ముందు వేరే పేపర్ తీసేయండి, లేదా తక్కువ పేజీలు జత చేయండి."))
                    got == null && tooBig -> m.toast(tt("“$name” is very big (more than 8 MB). Save it as PDF and attach that.", "“$name” చాలా పెద్దది (8 MB కంటే ఎక్కువ). PDF గా సేవ్ చేసి జత చేయండి."))
                    got == null -> m.toast(tt("Couldn't open “$name”. If it is in Drive or WhatsApp, download it to the phone first, then attach it.", "“$name” తెరవలేకపోయాను. Drive లేదా WhatsApp లో ఉంటే ముందు ఫోన్‌లోకి డౌన్‌లోడ్ చేసి, తర్వాత జత చేయండి."))
                    got.size >= 5 && String(got, 0, 5, Charsets.ISO_8859_1) != "%PDF-" && docMime(name, uri) != null && !forExample -> {
                        // a Word, Excel or text file: the server reads its text
                        if (nowCount() >= MAX_PAPERS) m.toast(tt("$MAX_PAPERS papers at most.", "గరిష్ఠం $MAX_PAPERS పేపర్లు."))
                        else if (nowBytes() + got.size > MAX_ALL) m.toast("That's too much together. Remove a paper first.")
                        else { papers.add(Paper(name, docMime(name, uri)!!, got, null)); docsId = "" }
                    }
                    got.size < 5 || String(got, 0, 5, Charsets.ISO_8859_1) != "%PDF-" -> m.toast(tt("That file can't be read here. Use a PDF, Word, Excel or text file, or photos.", "ఆ ఫైల్ చదవలేను. PDF, Word, Excel, టెక్స్ట్ ఫైల్ లేదా ఫోటోలు వాడండి."))
                    forExample -> setExample(Paper(name, "application/pdf", got, null))
                    nowBytes() + got.size > MAX_ALL -> m.toast("That's too much together. Remove a paper first.")
                    else -> { papers.add(Paper(name, "application/pdf", got, null)); docsId = "" }
                }
                forExample = false
                m.render()
            }
        }
    }

    private fun plan() {
        val typed = request.trim().length >= 3
        if (!typed && !(office && officeType.isNotEmpty()) && papers.isEmpty()) {
            m.toast(if (office) "Choose what to prepare, or write the matter, first." else "Tell me what you need first, for example \"leave letter\"."); return
        }
        if (addingPaper) { m.toast("Wait a moment: the paper is still getting ready."); return }
        m.stopListening(); stage = "planning"; error = ""; m.render()
        val body = JSONObject().put("request", Privacy.maybe(store, request)).put("lang", store.lang).put("mode", store.letterMode)
        if (office) { if (officeType.isNotEmpty()) body.put("docType", officeType); body.put("office", store.officeInfo) }
        if (papers.isNotEmpty()) body.put("docs", JSONArray().apply {
            papers.forEach { p -> put(JSONObject().put("name", p.name).put("mediaType", p.mime).put("data", Base64.encodeToString(p.data, Base64.NO_WRAP))) }
        })
        val withPapers = papers.isNotEmpty()
        m.io.execute {
            val r = Net.post(store, "/api/letter/plan", body, owner(), if (withPapers) 180_000 else 90_000)
            m.runOnUiThread {
                if (!r.ok) { stage = "start"; error = r.error("Couldn't start. Please try again."); m.render(); return@runOnUiThread }
                val j = r.json
                title = j.optString("title", "Letter"); format = j.optString("format", "docx"); say = j.optString("say", "")
                ownSkill = if (j.optBoolean("own")) j.optString("skill") else ""
                ownWhy = if (j.optBoolean("own")) j.optString("why") else ""
                summary = j.optString("summary"); notes = j.optString("notes"); docsId = j.optString("docsId"); showNotes = false
                questions.clear(); extras.clear(); answers.clear(); chosen.clear(); misses = 0
                j.optJSONArray("questions")?.let { a -> for (i in 0 until a.length()) a.optJSONObject(i)?.let { o ->
                    questions.add(Q(o.optString("id", "q$i"), o.optString("q"), o.optString("hint"), o.optBoolean("required", true))) } }
                j.optJSONArray("extras")?.let { a -> for (i in 0 until a.length()) a.optJSONObject(i)?.let { o ->
                    extras.add(Q("x_" + o.optString("id", "e$i"), o.optString("q"), o.optString("hint"), false, o.optString("label"))) } }
                stage = "questions"; m.render(); m.scrollTop()
                if (say.isNotBlank() && store.voiceOn) m.speakOut(say)
            }
        }
    }

    // ---------------- 2. the questions ----------------
    /** A small note when Habit's own brain (not Claude) is making the file. */
    private fun ownNote(done: Boolean) {
        val te = store.lang == "te"
        // why Claude isn't making it (so it's clear what to do)
        val why = when (ownWhy) {
            "limit" -> if (te) "ఈ ఫోన్‌కి ఈరోజు Claude మెసేజ్‌లు అయిపోయాయి; రేపు మళ్ళీ వస్తాయి." else "This phone's Claude messages for today are used up; they come back tomorrow."
            "resting" -> if (te) "సర్వర్‌లో Claude ఆగి ఉంది (నెల పరిమితి లేదా క్రెడిట్): Teach పేజీలో చూడండి." else "Claude is paused on the server (monthly limit or credit): see the Teach page."
            "busy" -> if (te) "Claude ఇప్పుడే బిజీగా ఉంది: \"↺ Start over\" నొక్కితే మళ్ళీ Claude ప్రయత్నిస్తుంది." else "Claude was busy just now: tap \"↺ Start over\" to try Claude again."
            "nokey" -> if (te) "సర్వర్‌లో Claude కీ లేదు." else "The server has no Claude key."
            else -> ""
        }
        m.add(ui.card(Ui.TEAL_SOFT).apply {
            addView(ui.text(if (te) "🧠 Habit సొంత మెదడు" else "🧠 Habit's own brain", 15f, Ui.TEAL_DARK, bold = true))
            put(ui.text(if (done) (if (te) "ఈ ఫైల్‌ను Habit తను నేర్చుకున్న ఫార్మాట్‌తో సొంతంగా తయారు చేసింది. పంపే ముందు ఒకసారి చదవండి."
                    else "Habit made this file by itself, from a format it has learned. Please read it once before you send it.")
                else (if (te) "Claude ఇప్పుడు అందుబాటులో లేదు, అందుకే Habit తను నేర్చుకున్న ఫార్మాట్‌తో ఈ ఫైల్ తయారు చేస్తుంది."
                    else "Claude can't help right now, so Habit makes this file by itself, from a format it has learned."), 13.5f, Ui.INK), 4)
            if (why.isNotBlank() && !done) put(ui.text(why, 12.5f, Ui.MUTED), 4)
        }, 12)
    }

    private fun buildQuestions() {
        thread()
        if (ownSkill.isNotBlank()) ownNote(false)
        m.add(ui.card(Ui.SUN_SOFT).apply {
            addView(ui.text("📝 $title", 19f, Ui.INK, bold = true))
            if (say.isNotBlank()) put(ui.text(say, 14f, Ui.MUTED), 4)
            put(if (voiceAll) ui.button("■ Stop voice answers", "danger") { stopVoiceAll() }
                else ui.button("🎙 Answer all by voice (I'll read each question)", "sun") { startVoiceAll() }, 12)
            put(ui.text("Or type, or tap 🎤 next to any question. Tap 🔊 to hear a question.", 12.5f, Ui.MUTED), 6)
            // the letter's language, and the language you speak (an English letter: English voice typing, so the words come
            // out in English letters, not Telugu ones)
            put(ui.text("Letter in · లేఖ భాష", 13.5f, Ui.INK, bold = true), 12)
            put(LinearLayout(m).apply {
                orientation = LinearLayout.HORIZONTAL
                listOf("" to "Auto", "en" to "English", "te" to "తెలుగు").forEachIndexed { i, (k, l) ->
                    addView(ui.chip(l, letterLang == k) { letterLang = k; store.letterLang = k; m.stopListening(); listeningId = ""; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
                }
            }, 6)
            put(ui.text("🎤 I speak in · నేను మాట్లాడే భాష", 13.5f, Ui.INK, bold = true), 10)
            val now = voiceLang().take(2)
            put(LinearLayout(m).apply {
                orientation = LinearLayout.HORIZONTAL
                listOf("en" to "English", "te" to "తెలుగు").forEachIndexed { i, (k, l) ->
                    addView(ui.chip(l, now == k) { speakLang = k; m.stopListening(); listeningId = ""; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
                }
            }, 6)
        }, 12)

        if (summary.isNotBlank() || notes.isNotBlank()) m.add(ui.card(Ui.TEAL_SOFT).apply {
            addView(ui.text("📄 What I understood from your papers", 15f, Ui.TEAL_DARK, bold = true))
            if (summary.isNotBlank()) put(ui.text(summary, 14.5f, Ui.INK), 6)
            if (notes.isNotBlank()) {
                if (showNotes) put(ui.text(notes, 13.5f, Ui.INK).apply { setTextIsSelectable(true) }, 8)
                put(ui.row(ui.button(if (showNotes) "Hide the details" else "Show the details I found", "ghost") { showNotes = !showNotes; m.render() }), 8)
            }
            put(ui.text("Something wrong? Correct it in \"Anything else to add?\" below.", 12f, Ui.MUTED), 6)
        }, 12)

        m.add(ui.section("Details · వివరాలు").apply {
            questions.forEachIndexed { i, q -> question(this, "${i + 1}. ${q.q}", q) }
        }, 12)

        if (extras.isNotEmpty()) m.add(ui.section("➕ Make it better (optional)", "Tick what you want to add to the letter.").apply {
            extras.forEach { x ->
                put(ui.check(x.label, x.id in chosen) { on -> if (on) chosen.add(x.id) else chosen.remove(x.id); m.render() }, 6)
                if (x.id in chosen) question(this, x.q, x)
            }
        }, 12)

        m.add(ui.section("📎 Earlier letter / reference papers (if you have them)",
            "Add a photo or PDF of the earlier letter, order or petition: Claude reads it while writing (references, dates, facts).").apply { papersBlock(this) }, 12)

        m.add(ui.section("Anything else to add?").apply {
            val note = ui.input("Optional. For example: \"mention that I will make up the work\"", answers["note"] ?: "", multi = true)
            note.onText { answers["note"] = it }
            fields["note"] = note
            put(note, 8)
            put(ui.row(mic("note", note, append = true)), 8)
        }, 12)

        if (error.isNotBlank()) m.add(ui.text("⚠️ $error", 13.5f, Ui.DANGER), 10)
        m.add(ui.button("✨ Make my letter", "primary") { make() }, 14)
        m.add(ui.button("↺ Start over", "ghost") { reset() }, 8)
    }

    private fun question(box: LinearLayout, label: String, q: Q) {
        val active = listeningId == q.id
        box.put(ui.line(ui.text(label, 15f, if (active) Ui.TEAL_DARK else Ui.INK, bold = true),
            ui.button("🔊", "ghost") { m.speakOut(q.q) }), 14)
        val input = ui.input(if (q.hint.isNotBlank()) "e.g. ${q.hint}" else "Type or tap 🎤", answers[q.id] ?: "", multi = true)
        if (active) input.background = ui.round(Ui.TEAL_SOFT, 14, Ui.TEAL)
        input.onText { answers[q.id] = it }
        fields[q.id] = input
        box.put(input, 6)
        box.put(ui.row(mic(q.id, input, append = false)), 6)
    }

    /** 🎤 button that fills [input] with what you say (live while you speak). */
    private fun mic(id: String, input: EditText, append: Boolean): Button {
        val b = ui.button(if (listeningId == id) "● Listening… tap to stop" else "🎤 Speak", if (listeningId == id) "danger" else "soft") {
            if (listeningId == id) { voiceAll = false; m.stopListening(); listeningId = ""; m.render(); return@button }
            if (voiceAll) stopVoiceAll()
            listenInto(id, input, append, continuous = true) { }
        }
        micButtons[id] = b
        return b
    }

    /** Fills [input] with what you say. [continuous] = keep listening through pauses until you tap stop. */
    private fun listenInto(id: String, input: EditText, append: Boolean, continuous: Boolean = false, after: (Boolean) -> Unit) {
        val before = if (append) input.text.toString().trim() else ""
        fun join(s: String) = if (before.isEmpty()) s else "$before $s"
        listeningId = id
        micButtons[id]?.let { it.text = "● Listening… tap to stop"; it.background = ui.round(Ui.DANGER_SOFT, 24); it.setTextColor(Ui.DANGER) }
        if (input !== barBox) input.background = ui.round(Ui.TEAL_SOFT, 14, Ui.TEAL)
        m.listen(lang = voiceLang(), onPartial = { p -> (fields[id] ?: input).let { it.setText(join(p)); it.setSelection(it.text.length) } }, onDone = { heard ->
            if (listeningId != id) return@listen
            listeningId = ""
            val ok = !heard.isNullOrBlank()
            if (ok) { val v = join(heard!!); answers[id] = v; if (id == "request") request = v }
            m.render()
            after(ok)
        }, continuous = continuous)
    }

    // ---------------- answer all by voice ----------------
    private fun asked() = questions + extras.filter { it.id in chosen }

    private fun startVoiceAll() {
        voiceAll = true; misses = 0
        voiceNext(0)
    }

    private fun stopVoiceAll() {
        voiceAll = false; m.stopListening(); m.stopTalking(); listeningId = ""; m.render()
    }


    private fun voiceNext(from: Int) {
        if (!voiceAll || stage != "questions") return
        val list = asked()
        val i = (from until list.size).firstOrNull { answers[list[it].id].isNullOrBlank() }
        if (i == null) {
            voiceAll = false; listeningId = ""; m.render()
            m.speakOut(if (store.lang == "en") "Thank you! Now tap Make my letter." else "ధన్యవాదాలు! ఇప్పుడు Make my letter నొక్కండి.")
            return
        }
        val q = list[i]
        listeningId = q.id; m.render()
        fields[q.id]?.let { m.scrollToView(it) }
        m.speakOut(q.q) {
            if (!voiceAll) return@speakOut
            val input = fields[q.id] ?: return@speakOut
            listenInto(q.id, input, append = false) { ok ->
                if (!voiceAll) return@listenInto
                if (ok) { misses = 0; voiceNext(i + 1) }
                else if (++misses >= 2) { misses = 0; voiceNext(i + 1) }   // skip it after two tries
                else voiceNext(i)
            }
        }
    }

    // ---------------- 3. make the letter ----------------
    private fun make() {
        val missing = questions.filter { it.required && answers[it.id].isNullOrBlank() }
        if (missing.isNotEmpty()) {
            AlertDialog.Builder(m)
                .setTitle("Some answers are empty")
                .setMessage(missing.joinToString("\n") { "• " + it.q } + "\n\nI'll write the letter without them. Or go back and answer them.")
                .setPositiveButton("Make it anyway") { _, _ -> doMake() }
                .setNegativeButton("Answer them", null).show()
            return
        }
        doMake()
    }

    private fun doMake() {
        voiceAll = false; m.stopListening(); m.stopTalking(); listeningId = ""
        stage = "making"; error = ""; m.render(); m.scrollTop()
        val ans = JSONArray(); questions.forEach { q -> answers[q.id]?.takeIf { it.isNotBlank() }?.let { ans.put(JSONObject().put("id", q.id).put("q", q.q).put("a", Privacy.maybe(store, it))) } }
        val ex = JSONArray(); extras.filter { it.id in chosen }.forEach { q -> answers[q.id]?.takeIf { it.isNotBlank() }?.let { ex.put(JSONObject().put("label", q.label).put("q", q.q).put("a", Privacy.maybe(store, it))) } }
        val body = JSONObject().put("request", Privacy.maybe(store, request.ifBlank { officeType })).put("title", title).put("format", format)
            .put("lang", letterLang.ifEmpty { store.lang }).put("answers", ans).put("extras", ex)
            .put("note", Privacy.maybe(store, answers["note"] ?: "")).put("mode", store.letterMode)
        if (office) { if (officeType.isNotEmpty()) body.put("docType", officeType); body.put("office", store.officeInfo) }
        if (notes.isNotBlank()) body.put("notes", notes)
        if (freshDocsId().isNotBlank()) body.put("docsId", docsId)
        // papers added on this screen (or changed after the questions came): they go along now, for Claude to read
        val sendPapers = docsId.isBlank() && papers.isNotEmpty()
        if (sendPapers) body.put("docs", JSONArray().apply {
            papers.forEach { p -> put(JSONObject().put("name", p.name).put("mediaType", p.mime).put("data", Base64.encodeToString(p.data, Base64.NO_WRAP))) }
        })
        if (ownSkill.isNotBlank()) body.put("skill", ownSkill)
        m.io.execute {
            val r = Net.post(store, "/api/letter/make", body, timeoutMs = if (sendPapers) 240_000 else 150_000)
            m.runOnUiThread {
                if (!r.ok || !r.json.optString("url").startsWith(store.server + "/files/")) {
                    stage = "questions"; error = r.error("Couldn't write the letter. Please try again."); m.render(); return@runOnUiThread
                }
                result = r.json
                fileId = Actions(m) { _, _ -> }.downloadFile(r.json.optString("url"), r.json.optString("name", "Letter.docx")) ?: -1L
                stage = "done"; m.render(); m.scrollTop()
                val s = r.json.optString("say")
                if (s.isNotBlank() && store.voiceOn) m.speakOut(s)
            }
        }
    }

    private fun direct() {
        if (request.trim().length < 8) { m.toast("Write all the details in the box first."); return }
        stage = "making"; error = ""; m.render()
        val acts = Actions(m) { t, body -> AlertDialog.Builder(m).setTitle(t).setMessage(body).setPositiveButton("OK", null).show() }
        Brain(store).ask("$request (make it as a file)", onReply = { json ->
            val list = json.optJSONArray("actions")
            var made = false
            if (list != null) for (i in 0 until list.length()) { val a = list.optJSONObject(i) ?: continue; if (a.optString("type") == "download") made = true; acts.run(a) }
            stage = "start"
            if (made) Diary.add(store, "", "[Letter/file made] $request", json.optString("reply"))
            if (made) { request = ""; m.toast("✅ Your file is downloading. It's in the list below.") } else error = json.optString("reply")
            m.render()
        }, onError = { err -> stage = "start"; error = err; m.render() }, local = false)
    }

    // ---------------- 4. ready ----------------
    /** Habit is working: a small "typing" bubble under the conversation (like a chat), not a big card. */
    private fun typing(text: String) = m.add(bubble(false) {
        addView(ui.text(text, 14.5f, Ui.TEAL_DARK, bold = true).apply { setLineSpacing(0f, 1.12f) })
        addView(ui.text(tt("You can keep using your phone.", "మీరు ఫోన్ వాడుకోవచ్చు."), 12f, Ui.MUTED), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })
    }, 10)

    /** The finished file as a card (like a chat file): tap to open in Word; 📤 to share. */
    private fun fileCard(name: String, xl: Boolean, ver: Int) = LinearLayout(m).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        setPadding(m.dp(10), m.dp(10), m.dp(6), m.dp(10)); background = ui.round(Ui.FIELD, 14, Ui.LINE)
        addView(ui.text(if (xl) "📊" else "📝", 22f).apply { gravity = Gravity.CENTER; background = ui.round(if (xl) 0xFF1D6F42.toInt() else 0xFF2B579A.toInt(), 10) },
            LinearLayout.LayoutParams(m.dp(46), m.dp(46)))
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.VERTICAL
            addView(ui.text(name, 14f, Ui.INK, bold = true).apply { maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.MIDDLE })
            addView(ui.text((if (xl) "Excel · XLSX" else tt("Word document · DOCX", "Word ఫైల్ · DOCX")) + (if (ver > 1) " · v$ver" else "") + " · " + tt("tap to open", "తెరవడానికి నొక్కండి"), 12f, Ui.MUTED))
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = m.dp(12) })
        // ✉️ (24 Dec) the made letter by e-mail: Habit writes the mail, sends it only after "Yes, send"
        addView(ui.text("📧", 19f).apply { gravity = Gravity.CENTER; contentDescription = "E-mail"; setOnClickListener { mailIt(name, xl) } }, LinearLayout.LayoutParams(m.dp(42), m.dp(42)))
        addView(ui.text("📤", 19f).apply { gravity = Gravity.CENTER; contentDescription = "Share"; setOnClickListener { share(xl) } }, LinearLayout.LayoutParams(m.dp(42), m.dp(42)))
        setOnClickListener { open(xl) }
    }

    /** A document as a printed page: white, the letter's own lines (numbered only in the rough copy). */
    // (11 Dec evening, the owner: "yellow is not visible, make it red") — red letters on a light pink band, only on the screen
    private val NEW_BG = 0xFFFFE3E3.toInt()
    private val NEW_INK = 0xFFC62828.toInt()
    private fun page(lines: List<String>, numbered: Boolean, fresh: Set<String> = emptySet()) = LinearLayout(m).apply {
        orientation = LinearLayout.VERTICAL; setPadding(m.dp(16), m.dp(18), m.dp(14), m.dp(20))
        background = ui.round(Color.WHITE, 8, Ui.LINE)
        if (!numbered) {
            val sb = android.text.SpannableStringBuilder()
            lines.forEachIndexed { i, l ->
                val st = sb.length; sb.append(l); if (l.trim() in fresh) { sb.setSpan(android.text.style.BackgroundColorSpan(NEW_BG), st, sb.length, 0); sb.setSpan(android.text.style.ForegroundColorSpan(NEW_INK), st, sb.length, 0) }
                if (i < lines.size - 1) sb.append("\n")
            }
            addView(ui.text("", 14.5f, 0xFF1E1E1E.toInt()).apply { text = sb; setTextIsSelectable(true); setLineSpacing(0f, 1.18f) })
        }
        else lines.forEachIndexed { i, l ->
            addView(LinearLayout(m).apply {
                orientation = LinearLayout.HORIZONTAL
                if (l.trim() in fresh) setBackgroundColor(NEW_BG)
                addView(ui.text("${i + 1}", 11.5f, 0xFF9AA0A6.toInt()).apply { gravity = Gravity.END; setPadding(0, m.dp(2), m.dp(10), 0) }, LinearLayout.LayoutParams(m.dp(28), -2))
                addView(ui.text(l, 14.5f, if (l.trim() in fresh) NEW_INK else 0xFF1E1E1E.toInt()).apply { setTextIsSelectable(true); setLineSpacing(0f, 1.18f) }, LinearLayout.LayoutParams(0, -2, 1f))
            }, LinearLayout.LayoutParams(-1, -2).apply { if (i > 0) topMargin = m.dp(5) })
        }
    }
    /** A document folded as a card in the chat (like a file in a chat): its title, how long it is, the first lines faded;
     *  tap to read the whole page. */
    private fun docCard(title: String, lines: List<String>, numbered: Boolean, fresh: Set<String> = emptySet()) = LinearLayout(m).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(m.dp(12), m.dp(12), m.dp(12), m.dp(12)); background = ui.round(Ui.FIELD, 14, Ui.LINE)
        addView(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            addView(ui.text("📄", 20f).apply { gravity = Gravity.CENTER; background = ui.round(Color.WHITE, 10, Ui.LINE) }, LinearLayout.LayoutParams(m.dp(42), m.dp(42)))
            addView(LinearLayout(m).apply {
                orientation = LinearLayout.VERTICAL
                addView(ui.text(title, 14.5f, Ui.INK, bold = true).apply { maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END })
                addView(ui.text((if (numbered) tt("Rough copy", "రఫ్ కాపీ") else tt("Letter", "లేఖ")) + " · " + lines.size + tt(" lines", " లైన్లు") + " · " + tt("tap to read", "చదవడానికి నొక్కండి"), 12f, Ui.MUTED))
            }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = m.dp(12) })
            addView(ui.text("⤢", 18f, Ui.TEAL_DARK).apply { gravity = Gravity.CENTER }, LinearLayout.LayoutParams(m.dp(36), m.dp(36)))
        })
        val first = lines.map { it.trim() }.filter { it.isNotBlank() }.take(3).joinToString("\n")
        if (first.isNotBlank()) addView(ui.text(first, 12.5f, Ui.MUTED).apply { maxLines = 3; ellipsize = android.text.TextUtils.TruncateAt.END; alpha = 0.8f },
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
        if (fresh.isNotEmpty()) addView(ui.text("🟥 " + fresh.size + tt(" new or changed line(s) — red when you open it (the Word file stays normal)", " కొత్త / మార్చిన లైన్(లు) — తెరిస్తే ఎరుపు రంగులో (Word ఫైల్ మామూలుగానే)"), 12f, NEW_INK, bold = true),
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(6) })
        setOnClickListener { readPage(title, lines, numbered, fresh) }
    }

    /** The whole page, full screen, to read (and copy from); ✕ goes back to the chat. */
    private fun readPage(title: String, lines: List<String>, numbered: Boolean, fresh: Set<String> = emptySet()) {
        val d = android.app.Dialog(m, android.R.style.Theme_DeviceDefault_NoActionBar)
        val root = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Ui.BG) }
        root.addView(LinearLayout(m).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(m.dp(8), m.dp(8), m.dp(8), m.dp(8))
            addView(ui.text("✕", 20f, Ui.INK).apply { gravity = Gravity.CENTER; setOnClickListener { d.dismiss() } }, LinearLayout.LayoutParams(m.dp(48), m.dp(48)))
            addView(ui.text(title, 15.5f, Ui.INK, bold = true).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }, LinearLayout.LayoutParams(0, -2, 1f))
        })
        root.addView(android.widget.ScrollView(m).apply {
            addView(LinearLayout(m).apply { orientation = LinearLayout.VERTICAL; setPadding(m.dp(12), m.dp(4), m.dp(12), m.dp(24))
                if (fresh.isNotEmpty()) addView(ui.text("🟥 " + tt("Red = new or changed this time. The downloaded Word file has no colours — it is one normal office letter.", "ఎరుపు = ఈసారి కొత్తగా చేర్చింది / మార్చింది. డౌన్‌లోడ్ చేసే Word ఫైల్‌లో రంగులు ఉండవు — ఒకే మామూలు ఆఫీస్ లేఖ."), 12.5f, NEW_INK, bold = true), LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = m.dp(8) })
                addView(page(lines, numbered, fresh), LinearLayout.LayoutParams(-1, -2)) })
        }, LinearLayout.LayoutParams(-1, 0, 1f))
        d.setContentView(root); d.show()
    }
    private fun small(label: String, onClick: () -> Unit) = ui.text(label, 13f, Ui.TEAL_DARK, bold = true).apply { setPadding(m.dp(2), m.dp(8), m.dp(14), m.dp(8)); setOnClickListener { onClick() } }

    private fun buildDone() {
        val r = result ?: run { stage = "start"; buildStart(); return }
        val name = r.optString("name", "Letter")
        val xl = r.optString("format") == "xlsx"
        val ver = changesAsked.size + 1
        thread()
        if (r.optBoolean("own")) ownNote(true)
        // Habit's reply: the file (as a card), the letter itself as a page, and what next — the message bar stays below
        m.add(bubble(false, full = true) {
            addView(ui.text("✅ " + (if (xl) tt("Your Excel file is ready", "మీ ఎక్సెల్ ఫైల్ సిద్ధం") else if (ver > 1) tt("Done — here is the new version", "మార్చాను — ఇదిగో కొత్త వెర్షన్") else tt("Your letter is ready", "మీ లేఖ సిద్ధం")), 15.5f, Ui.INK, bold = true))
            addView(fileCard(name, xl, ver), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            val preview = r.optString("preview")
            // (10 Dec, the owner: "like your chat": the letter stays folded as a card; tap to read the whole page)
            if (preview.isNotBlank()) preview.split("\n").let { pl -> addView(docCard(name.substringBeforeLast('.'), pl, false, freshOf(pl)), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) }) }
            addView(ui.text(if (rough != null) tt("A change? Tell me below — I'll make a new version. When a reply comes in, attach it with 📎 and ask for the next document: it stays in this same file.", "మార్పు కావాలా? కింద చెప్పండి — కొత్త వెర్షన్ తయారు చేస్తాను. జవాబు వస్తే 📎 తో జత చేసి తర్వాతి పత్రం అడగండి — ఇదే ఫైల్‌లో కొనసాగుతుంది.")
                else tt("Saved in Downloads › Habit AI and in your letters.", "Downloads › Habit AI లో, మీ లేఖల్లో సేవ్ అయింది."), 13f, Ui.MUTED).apply { setLineSpacing(0f, 1.1f) },
                LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            addView(LinearLayout(m).apply {
                orientation = LinearLayout.HORIZONTAL
                if (rough == null) addView(small("✏️ " + tt("Change my answers", "నా జవాబులు మార్చు")) { stage = "questions"; result = null; m.render(); m.scrollTop() })
                addView(small("➡️ " + tt("Next document in this file", "ఇదే ఫైల్‌లో తర్వాతి పత్రం")) { nextMode = true; m.render(); m.scrollToEnd(); barBox?.requestFocus() })
                addView(small("➕ " + tt("New file", "కొత్త ఫైల్")) { reset() })
                addView(small("🚩 " + tt("Report", "రిపోర్ట్")) { m.reportAi("letter helper", preview.ifBlank { name }, request) })
            }.let { row -> android.widget.HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(row) } }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })
        }, 10)
        // what came in after it (the VRO's reply, a report…), for the next document in this file
        if (donePapers in 0 until papers.size) {
            for (i in donePapers until papers.size) m.add(bubble(true, full = true) { addView(paperRow(papers[i], i)) }, 8)
            habitSays(tt("Got it ✓ Now tell me the next document below (e.g. “detailed report to the Collector”) and tap ➤ — I'll use this file's documents and all its papers.",
                "అందింది ✓ ఇప్పుడు తర్వాతి పత్రం కింద చెప్పి ➤ నొక్కండి (ఉదా: “కలెక్టర్‌కి వివరమైన నివేదిక”) — ఈ ఫైల్‌లోని పత్రాలు, పేపర్లు అన్నీ వాడతాను.")) { }
        }
        // not sure what the words meant: ask once, with two buttons
        if (whichAsk.isNotBlank()) {
            m.add(bubble(true) { addView(ui.text(whichAsk, 14f, Ui.INK)) }, 8)
            habitSays(tt("Is this a change to this letter, or the next document in this file?", "ఇది ఈ లేఖలో మార్పా, లేక ఇదే ఫైల్‌లో తర్వాతి పత్రమా?")) {
                addView(ui.row(ui.button("✏️ " + tt("Change this", "ఇందులో మార్పు"), "soft") { val t = whichAsk; whichAsk = ""; change = t; fromDone = true; revise() },
                    ui.button("➡️ " + tt("Next document", "తర్వాతి పత్రం"), "primary") { val t = whichAsk; whichAsk = ""; startNext(t) }, gap = 6),
                    LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            }
        }
        if (error.isNotBlank()) habitSays("⚠️ $error", Ui.DANGER)
    }

    // ---------------- one box for the matter (➕ add more, as many times as needed) ----------------
    private fun matterAll() = (pieces + request.trim()).filter { it.isNotBlank() }.joinToString("\n")

    private fun matterBlock(sec: LinearLayout, hint: String) {
        pieces.forEachIndexed { i, s ->
            sec.put(LinearLayout(m).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                setPadding(m.dp(10), m.dp(8), m.dp(4), m.dp(8)); background = ui.round(Ui.FIELD, 12, Ui.LINE)
                addView(ui.text("${i + 1}.", 14f, Ui.TEAL_DARK, bold = true), LinearLayout.LayoutParams(m.dp(30), -2))
                addView(ui.text(s, 14f, Ui.INK).apply { maxLines = 4; ellipsize = android.text.TextUtils.TruncateAt.END }, LinearLayout.LayoutParams(0, -2, 1f))
                addView(ui.button("✕", "ghost") { pieces.removeAt(i); m.render() }.apply { contentDescription = "Remove part ${i + 1}" })
            }, 6)
        }
        val box = ui.input(if (pieces.isEmpty()) hint else "Anything more? Write or speak, then ➕ Add", request, multi = true)
        box.minLines = 4
        box.onText { request = it }
        fields["request"] = box
        sec.put(box, 8)
        sec.put(ui.row(mic("request", box, append = true), ui.button("➕ Add · జోడించు", "sun") {
            val t = request.trim()
            if (t.isEmpty()) { m.toast("Write or speak something first."); return@button }
            m.stopListening(); listeningId = ""
            pieces.add(t); request = ""; m.render()
            fields["request"]?.let { m.scrollToView(it) }
        }), 8)
        if (pieces.isNotEmpty()) sec.put(ui.text("${pieces.size} part(s) added. Add more, or prepare the rough copy.", 12.5f, Ui.MUTED), 4)
    }

    // ---------------- the rough copy (numbered lines) → changes → the final file ----------------
    // (a file grows: the limits count the papers of the document being made now, not the whole file)
    private fun nowCount() = (papers.size - turnPaperStart).coerceAtLeast(0)
    private fun nowBytes() = papers.drop(turnPaperStart).sumOf { it.data.size }

    /** The papers sent with a document: all of this document's papers, then the file's first paper (where it began) and
     *  the newest earlier ones, as many as fit (the server reads 10; the earlier documents themselves go as text). */
    private fun papersToSend(): List<Paper> {
        val now = papers.drop(turnPaperStart)
        val earlier = papers.take(turnPaperStart)
        val pick = ArrayList(now); var bytes = now.sumOf { it.data.size }
        val order = (listOfNotNull(earlier.firstOrNull()) + earlier.drop(1).reversed())
        for (p in order) { if (pick.size >= MAX_PAPERS || bytes + p.data.size > MAX_ALL) continue; pick.add(p); bytes += p.data.size }
        return pick
    }
    private fun docsBody(body: JSONObject) {
        if (freshDocsId().isNotBlank()) body.put("docsId", docsId)
        else if (papers.isNotEmpty()) body.put("docs", JSONArray().apply {
            papersToSend().forEach { p -> put(JSONObject().put("name", p.name).put("mediaType", p.mime).put("data", Base64.encodeToString(p.data, Base64.NO_WRAP))) }
        })
    }

    private fun draft() {
        val all = matterAll()
        if (all.length < 3 && papers.isEmpty()) { m.toast(if (office) "Write the matter (or add the papers) first." else "Tell me what you need first."); return }
        if (addingPaper) { m.toast("Wait a moment: the paper is still getting ready."); return }
        m.stopListening(); listeningId = ""
        if (request.isNotBlank()) { pieces.add(request.trim()); request = "" }
        stage = "drafting"; error = ""; m.render(); m.scrollTop()
        val body = JSONObject().put("request", Privacy.maybe(store, pieces.joinToString("\n") { "- $it" })).put("lang", letterLang.ifEmpty { store.lang }).put("mode", store.letterMode)
        if (office) { if (officeType.isNotEmpty()) body.put("docType", officeType); body.put("office", store.officeInfo) }
        fileSoFar().takeIf { it.isNotBlank() }?.let { body.put("file", Privacy.maybe(store, it)) }
        docsBody(body)
        loadExample()
        example?.let { e -> body.put("example", JSONObject().put("name", e.name).put("mediaType", e.mime).put("data", Base64.encodeToString(e.data, Base64.NO_WRAP))) }
        val heavy = body.has("docs") || body.has("example")
        m.io.execute {
            val r = Net.post(store, "/api/letter/draft", body, owner(), 320_000)
            m.runOnUiThread {
                if (!r.ok || r.json.optJSONArray("lines") == null) { stage = "start"; error = r.error("Couldn't write the rough copy. Please try again."); m.render(); return@runOnUiThread }
                rough = r.json; change = ""; editingAt = 0L
                r.json.optString("docsId").takeIf { it.isNotBlank() }?.let { docsId = it }
                stage = "rough"; m.render(); m.scrollTop()
                if (store.voiceOn) m.speakOut(if (store.lang == "en") "Here is the rough copy. Tell me what to change, by line number." else "రఫ్ కాపీ సిద్ధం. ఏ లైన్‌లో ఏమి మార్చాలో చెప్పండి.")
            }
        }
    }

    // the conversation so far, like a chat (the owner, 8 Dec: "the files I attached don't show in the flow"): your words,
    // your attached files and every change you asked, above the rough copy, so the whole matter stays in view
    private val changesAsked = mutableListOf<String>()

    // 📁 ONE OFFICE FILE, MANY DOCUMENTS (the owner, 10 Dec): a Collector's representation comes → a memo to the VRO → the
    // VRO's reply comes → a detailed report to the Collector — all in the same file, on the same page, even days later.
    // [history] holds the documents already made in this file; the papers stay with the file; the next document is written
    // knowing all of them.
    private val history = mutableListOf<JSONObject>()
    private var turnPaperStart = 0          // the papers from here on came for the document being made now
    private var donePapers = -1              // papers attached after the finished document (for the next one)
    private var matterId = 0L                // the file's id (its papers and documents are kept on this phone)
    private var whichAsk = ""                // words on a finished document: a change to it, or the next document? (asked once)
    private var nextMode = false             // "➡️ next document in this file" was tapped
    // (11 Dec, the owner: "what was added should show in another colour; the download stays one normal Word file")
    private var beforeLines: List<String> = emptyList()      // the lines before the last change
    private fun freshOf(lines: List<String>): Set<String> {
        if (beforeLines.isEmpty()) return emptySet()
        val old = beforeLines.map { it.trim() }.toSet()
        return lines.map { it.trim() }.filter { it.isNotBlank() && it !in old }.toSet()
    }
    private val CHANGE_WORDS = Regex("(?i)(మార్చు|మార్చండి|మార్పు|సరిచేయ|సరి చేయ|తీసేయ|తొలగించ|చేర్చు|కలుపు|తప్పు|లైన్|line\\s*\\d|\\bchange|\\bcorrect|\\bfix|\\bremove|\\breplace|\\bdelete|\\badd\\b|instead|బదులు|రిఫరెన్స్|\\breference|\\bref\\b)")
    private val NEXT_WORDS = Regex("(?i)(రిపోర్ట్|రిపోర్టు|నివేదిక|మెమో|ఎండార్స్|రిప్లై|జవాబు లేఖ|తర్వాతి|ఇప్పుడు .*(రాయి|కొట్టు|తయారు)|కొట్టు|\\breport\\b|\\bmemo\\b|endorse|\\breply\\b|next (letter|document)|now (write|prepare|draft)|letter to|కలెక్టర్‌కి|ఆర్డీఓ(కి|గారికి)|వీఆర్ఓ(కి|కు))")

    /** The documents already made in this file, each with what was said and attached for it, folded as cards. */
    private fun historyView() {
        history.forEachIndexed { k, h ->
            val ps = h.optJSONArray("pieces") ?: JSONArray(); val cs = h.optJSONArray("changes") ?: JSONArray()
            val p0 = h.optInt("p0", 0); val p1 = h.optInt("p1", 0).coerceAtMost(papers.size)
            if (ps.length() > 0 || p1 > p0) m.add(bubble(true, full = true) {
                for (i in 0 until ps.length()) addView(ui.text(ps.optString(i), 14f, Ui.INK).apply { setLineSpacing(0f, 1.12f); setTextIsSelectable(true) }, LinearLayout.LayoutParams(-1, -2).apply { if (i > 0) topMargin = m.dp(6) })
                for (i in p0 until p1) addView(ui.text("📎 " + papers[i].name, 13f, Ui.INK, bold = true), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(6) })
            }, 8)
            for (i in 0 until cs.length()) m.add(bubble(true) { addView(ui.text("✏️ " + cs.optString(i), 13.5f, Ui.INK)) }, 6)
            m.add(bubble(false, full = true) {
                addView(ui.text("📄 " + (k + 1) + ". " + h.optString("title", "Letter") + "  ·  " + h.optString("day"), 13.5f, Ui.MUTED, bold = true))
                addView(docCard(h.optString("title", "Letter"), h.optString("preview").split("\n"), false), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(6) })
            }, 8)
        }
    }

    /** The finished document goes into the file's history and the next one starts, knowing everything before it. */
    private fun startNext(t: String) {
        val r = result ?: return
        history.add(turnEntry(r))
        turnPaperStart = papers.size.coerceAtMost(if (donePapers >= 0) donePapers else papers.size)
        pieces.clear(); changesAsked.clear(); rough = null; result = null; change = ""; docsId = ""; editingAt = 0L; fileId = -1L
        whichAsk = ""; nextMode = false; donePapers = -1; officeType = ""; beforeLines = emptyList()
        if (t.isNotBlank()) pieces.add(t)
        barBox?.setText("")
        draft()
    }
    private fun turnEntry(r: JSONObject) = JSONObject().put("title", rough?.optString("title")?.takeIf { it.isNotBlank() } ?: r.optString("name").substringBeforeLast('.'))
        .put("preview", r.optString("preview")).put("name", r.optString("name")).put("format", r.optString("format", "docx"))
        .put("pieces", JSONArray(pieces.toList())).put("changes", JSONArray(changesAsked.toList()))
        .put("p0", turnPaperStart).put("p1", if (donePapers >= 0) donePapers else papers.size)
        .put("day", java.text.SimpleDateFormat("dd-MM-yyyy", java.util.Locale.ENGLISH).format(java.util.Date())).put("at", editingAt)

    /** The file so far, for the brain: each earlier document in full (the newest first kept when it is long). */
    private fun fileSoFar(): String {
        if (history.isEmpty()) return ""
        // every document of the file is named (none is dropped, however long the file): the newest ones in full, the older
        // ones by their head (from, to, subject, references — what the next document needs to cite them)
        val n = history.size
        val each = if (n <= 2) 4000 else maxOf(500, (8000 - 2 * 3000) / (n - 2))
        // + the corrections asked on each (the owner, 11 Dec evening: "43/4 is wrong, it's 43/5" must carry into the next letters)
        return history.mapIndexed { i, h ->
            val cs = h.optJSONArray("changes")?.let { c -> (0 until c.length()).map { c.optString(it) }.filter { it.isNotBlank() } } ?: emptyList()
            "${i + 1}. ${h.optString("title")} (made ${h.optString("day")}):\n" + h.optString("preview").take(if (i >= n - 2) 3000 else each) +
                (if (cs.isEmpty()) "" else "\n(Corrections the person asked on this document — they hold for the whole file: " + cs.joinToString(" | ").take(800) + ")")
        }.joinToString("\n\n")
    }

    /** Kept on this phone: the file's documents and papers, so it can be continued days later (from "Your letters"). */
    private fun saveMatter() {
        try {
            if (matterId == 0L) matterId = System.currentTimeMillis()
            val dir = java.io.File(m.filesDir, "matters/$matterId").apply { mkdirs() }
            val ps = JSONArray()
            papers.forEachIndexed { i, p ->
                val f = java.io.File(dir, "p$i"); if (!f.exists() || f.length() != p.data.size.toLong()) f.writeBytes(p.data)
                ps.put(JSONObject().put("name", p.name).put("mime", p.mime).put("file", f.name))
            }
            val hs = JSONArray(); history.forEach { hs.put(it) }
            result?.let { hs.put(turnEntry(it)) }            // the document just made is part of the file too
            java.io.File(dir, "matter.json").writeText(JSONObject().put("id", matterId).put("mode", store.letterMode).put("history", hs).put("papers", ps).toString())
        } catch (e: Exception) { }
    }

    /** Opens a kept file again: its documents and papers are back, ready for the next document. */
    internal fun openMatter(id: Long) {
        try {
            val dir = java.io.File(m.filesDir, "matters/$id")
            val j = JSONObject(java.io.File(dir, "matter.json").readText())
            reset0()
            matterId = id
            if (j.optString("mode").isNotBlank()) store.letterMode = j.optString("mode")
            val ps = j.optJSONArray("papers") ?: JSONArray()
            for (i in 0 until ps.length()) { val o = ps.getJSONObject(i); val f = java.io.File(dir, o.optString("file")); if (f.exists()) papers.add(Paper(o.optString("name"), o.optString("mime"), f.readBytes(), null)) }
            val hs = j.optJSONArray("history") ?: JSONArray()
            for (i in 0 until hs.length()) history.add(hs.getJSONObject(i))
            turnPaperStart = papers.size
            stage = "start"; m.work.view = "letter"; m.render(); m.scrollToEnd()
        } catch (e: Exception) { m.toast(tt("Couldn't open this file again.", "ఈ ఫైల్ మళ్ళీ తెరవలేకపోయాను.")) }
    }
    internal fun hasMatter(id: Long) = id > 0 && java.io.File(m.filesDir, "matters/$id/matter.json").exists()

    private fun thread() {
        if (history.isNotEmpty()) historyView()
        val mine = papers.withIndex().filter { it.index >= turnPaperStart && (donePapers < 0 || it.index < donePapers || stage != "done") }
        if (pieces.isEmpty() && mine.isEmpty() && changesAsked.isEmpty()) return
        if (pieces.isNotEmpty() || mine.isNotEmpty()) m.add(bubble(true, full = true) {
            pieces.forEachIndexed { i, piece -> addView(ui.text(piece, 14f, Ui.INK).apply { setLineSpacing(0f, 1.12f); setTextIsSelectable(true) }, LinearLayout.LayoutParams(-1, -2).apply { if (i > 0) topMargin = m.dp(6) }) }
            mine.forEach { (i, p) ->
                val kind = when { p.mime == "application/pdf" -> "PDF"; p.mime.contains("word") -> "Word"; p.mime.contains("sheet") -> "Excel"; p.name.endsWith(".pptx", true) -> "PowerPoint"; p.mime.startsWith("text/") -> "Text"; else -> tt("Photo", "ఫోటో") }
                val icon = when (kind) { "Word" -> "📝"; "Excel" -> "📊"; "PowerPoint" -> "📽"; "PDF" -> "📄"; "Text" -> "📄"; else -> "🖼" }
                addView(LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(m.dp(10), m.dp(8), m.dp(10), m.dp(8))
                    background = ui.round(Ui.SURFACE, 12, Ui.LINE)
                    addView(ui.text(icon, 20f), LinearLayout.LayoutParams(-2, -2))
                    addView(LinearLayout(m).apply {
                        orientation = LinearLayout.VERTICAL
                        addView(ui.text(p.name, 13.5f, Ui.INK, bold = true).apply { maxLines = 2 })
                        addView(ui.text("$kind · " + kb(p.data.size) + " · " + tt("attached", "జత చేశారు"), 11.5f, Ui.MUTED))
                    }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = m.dp(10) })
                }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(if (i == 0 && pieces.isEmpty()) 0 else 8) })
            }
        }, 10)
        changesAsked.forEach { c -> m.add(bubble(true) { addView(ui.text("✏️ $c", 14f, Ui.INK).apply { setTextIsSelectable(true) }) }, 8) }
    }

    private fun buildRough() {
        val r = rough ?: run { stage = "start"; buildChat(); return }
        val lines = r.optJSONArray("lines") ?: JSONArray()
        thread()
        m.add(bubble(false, full = true) {
            addView(ui.text("📝 " + (if (changesAsked.isEmpty()) tt("Here is the rough copy", "ఇదిగో రఫ్ కాపీ") else tt("Changed — read it once more", "మార్చాను — ఒకసారి చదవండి")) + " · " + r.optString("title", "Letter"), 15.5f, Ui.INK, bold = true))
            // Habit's note on how it was written (e.g. "the photo couldn't be read now: written from your words")
            r.optString("say").takeIf { it.isNotBlank() }?.let { addView(ui.text("ℹ️ $it", 13f, Ui.TEAL_DARK, bold = true), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(6) }) }
            // 🗺 (12 Dec) the officer teaches Habit which law fits: ✓ = these sections are right for this kind of matter
            // (used first next time), ✗ = not these (never again for it)
            r.optJSONObject("law")?.takeIf { !r.optBoolean("_marked") }?.let { law ->
                addView(ui.text(tt("📖 Are these the right sections for this matter?", "📖 ఈ మ్యాటర్‌కి ఈ సెక్షన్లు సరైనవేనా?"), 13f, Ui.INK, bold = true),
                    LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
                addView(LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL
                    fun mark(ok: Boolean) {
                        r.put("_marked", true)
                        val body = JSONObject().put("law", law).put("ok", ok)
                        if (office) body.put("office", store.officeInfo)
                        m.io.execute {
                            val x = Net.post(store, "/api/letter/law", body, owner(), 20_000)
                            m.runOnUiThread {
                                m.toast(if (x.ok) (if (ok) tt("✓ Saved: next time Habit uses these first", "✓ సేవ్ అయింది: తర్వాత ఇవే ముందు వాడుతుంది") else tt("✗ Saved: Habit won't use these for this kind of matter", "✗ సేవ్ అయింది: ఈ రకం మ్యాటర్‌కి ఇవి వాడదు")) else x.error(tt("Couldn't save now.", "ఇప్పుడు సేవ్ కాలేదు.")))
                                m.render()
                            }
                        }
                    }
                    addView(ui.button("✓ " + tt("Right", "సరైనవే"), "primary") { mark(true) }, LinearLayout.LayoutParams(0, -2, 1f))
                    addView(ui.button("✗ " + tt("Wrong", "తప్పు"), "ghost") { mark(false) }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = m.dp(8) })
                }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })
            }
            val ls = (0 until lines.length()).map { lines.optString(it) }
            addView(docCard(r.optString("title", "Letter"), ls, true, freshOf(ls)), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            addView(ui.text(tt("Tap the card to read it. Anything to change? Tell me below with the line number. If it's right, make the file.", "కార్డు నొక్కి చదవండి. ఏదైనా మార్చాలా? కింద లైన్ నంబర్‌తో చెప్పండి. సరిగ్గా ఉంటే ఫైల్ తయారు చేయండి.") + " " +
                tt("(line numbers are only in the rough copy, not in the file)", "(లైన్ నంబర్లు రఫ్ కాపీలోనే, ఫైల్‌లో ఉండవు)"), 13f, Ui.MUTED).apply { setLineSpacing(0f, 1.1f) },
                LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            addView(ui.button("✅ " + tt("Make the Word file", "Word ఫైల్ తయారు చేయి"), "primary") { finalCopy() }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
            addView(LinearLayout(m).apply {
                orientation = LinearLayout.HORIZONTAL
                addView(small("➕ " + tt("Add to the matter", "విషయం చేర్చు")) { stage = "start"; m.render(); m.scrollTop() })
                addView(small("↺ " + tt("Start over", "మళ్ళీ మొదలు")) { reset() })
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(4) })
        }, 10)
        if (error.isNotBlank()) habitSays("⚠️ $error", Ui.DANGER)
    }

    private fun revise() {
        beforeLines = rough?.optJSONArray("lines")?.let { a -> (0 until a.length()).map { a.optString(it) } } ?: emptyList()
        val r = rough ?: return
        if (change.trim().length < 2) { m.toast("Write or speak what to change first."); return }
        m.stopListening(); listeningId = ""
        stage = "drafting"; error = ""; m.render()
        val body = JSONObject().put("content", r.optJSONObject("content")).put("title", r.optString("title")).put("format", r.optString("format", "docx"))
            .put("change", Privacy.maybe(store, change.trim())).put("lang", letterLang.ifEmpty { store.lang }).put("mode", store.letterMode)
        if (office) body.put("office", store.officeInfo)
        // (the owner, 11 Dec evening: "does a change remember all the correspondence before?") — a change sees what the
        // document was written from: their words for it, the earlier documents of this file and all the papers (one attached
        // with the change too)
        if (pieces.isNotEmpty()) body.put("request", Privacy.maybe(store, pieces.joinToString("\n") { "- $it" }))
        fileSoFar().takeIf { it.isNotBlank() }?.let { body.put("file", Privacy.maybe(store, it)) }
        docsBody(body)
        m.io.execute {
            val x = Net.post(store, "/api/letter/revise", body, owner(), 320_000)
            m.runOnUiThread {
                stage = if (fromDone && result != null) "done" else "rough"
                if (!x.ok || x.json.optJSONArray("lines") == null) { fromDone = false; error = x.error("Couldn't make the change. Please try again."); m.render(); return@runOnUiThread }
                changesAsked.add(change.trim().take(400)); rough = x.json; change = ""
                x.json.optString("docsId").takeIf { it.isNotBlank() }?.let { docsId = it }
                if (fromDone) { fromDone = false; finalCopy(); return@runOnUiThread }      // asked on the finished file: the new version of the file straight away
                m.render(); m.scrollToEnd()
            }
        }
    }

    private fun finalCopy() {
        val r = rough ?: return
        m.stopListening(); listeningId = ""
        stage = "finishing"; error = ""; m.render()
        val body = JSONObject().put("content", r.optJSONObject("content")).put("title", r.optString("title")).put("format", r.optString("format", "docx"))
            .apply { if (office && officeType.isNotEmpty()) put("docType", officeType) }
        m.io.execute {
            val x = Net.post(store, "/api/letter/final", body, owner(), 90_000)
            m.runOnUiThread {
                if (!x.ok || !x.json.optString("url").startsWith(store.server + "/files/")) { stage = "rough"; error = x.error("Couldn't make the file. Please try again."); m.render(); return@runOnUiThread }
                val lines = r.optJSONArray("lines") ?: JSONArray()
                result = JSONObject(x.json.toString()).put("preview", (0 until lines.length()).joinToString("\n") { lines.optString(it) })
                fileId = Actions(m) { _, _ -> }.downloadFile(x.json.optString("url"), x.json.optString("name", "Letter.docx")) ?: -1L
                if (matterId == 0L) matterId = System.currentTimeMillis()
                donePapers = papers.size
                keepLetter(r, x.json)
                saveMatter()
                // the finished letter, here on this page (also saved in Downloads and in your letters); ✏️ Change or ➕ New letter from here
                justMade = editingAt
                stage = "done"; touchedAt = System.currentTimeMillis(); m.render(); m.scrollToEnd()
            }
        }
    }

    /** Saved in "My letters" (on this phone): the file and its text, so it can be opened, shared or changed later. */
    private fun keepLetter(r: JSONObject, file: JSONObject) {
        val at = if (editingAt > 0) editingAt else System.currentTimeMillis()
        val e = JSONObject().put("at", at).put("when", System.currentTimeMillis()).put("title", r.optString("title", "Letter")).put("format", r.optString("format", "docx"))
            .put("name", file.optString("name")).put("url", file.optString("url")).put("file", fileId).put("mode", store.letterMode)
            .put("content", r.optJSONObject("content")).put("lines", r.optJSONArray("lines")).put("matter", matterId)
        val old = store.letters
        val list = JSONArray().put(e)
        for (i in 0 until old.length()) old.optJSONObject(i)?.let { if (it.optLong("at") != at && list.length() < 30) list.put(it) }
        store.letters = list
        editingAt = at
    }

    /** The ids (in Downloads) of the files that are letters here: the Files page doesn't list them twice. */
    fun letterFileIds(): Set<Long> { val l = store.letters; return (0 until l.length()).mapNotNull { l.optJSONObject(it)?.optLong("file", -1L)?.takeIf { f -> f >= 0 } }.toSet() }

    /** "Your letters & files": every letter made here (Open, Share, ✏️ Change, Remove); [others] adds the other files. */
    fun lettersSection(others: Int) {
        val list = store.letters
        if (list.length() == 0) { lettersView = null; return }
        m.add(ui.section("📂 Your letters & files · మీ లేఖలు (${list.length() + others})", "Saved on this phone, in Downloads › Habit AI. ✏️ Change opens the rough copy with line numbers again.").apply {
            lettersView = this
            for (i in 0 until list.length()) {
                val e = list.optJSONObject(i) ?: continue
                val day = java.text.SimpleDateFormat("dd-MM-yyyy, h:mm a", java.util.Locale.ENGLISH).format(java.util.Date(e.optLong("when", e.optLong("at"))))
                val fresh = justMade != 0L && e.optLong("at") == justMade
                put(LinearLayout(m).apply {
                    orientation = LinearLayout.VERTICAL; setPadding(m.dp(12), m.dp(10), m.dp(12), m.dp(10)); background = ui.round(if (fresh) Ui.TEAL_SOFT else Ui.FIELD, 14, Ui.LINE)
                    if (fresh) addView(ui.text("✅ Just made · ఇప్పుడే తయారైంది", 13f, Ui.TEAL_DARK, bold = true))
                    addView(ui.text((if (e.optString("format") == "xlsx") "📊 " else "📄 ") + e.optString("title", "Letter"), 15f, Ui.INK, bold = true))
                    addView(ui.text(day, 12f, Ui.MUTED))
                    addView(ui.row(ui.button("📖 Open", "soft") { openSaved(e, share = false) }, ui.button("📤 Share", "soft") { openSaved(e, share = true) },
                        ui.button("📧 " + tt("E-mail", "ఇమెయిల్"), "soft") { mailSaved(e) }, gap = 6),
                        LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
                    addView(ui.row(ui.button("✏️ Change", "primary") { changeSaved(e) }, ui.button("🗑 Remove", "ghost") { removeSaved(e) }, gap = 6),
                        LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(6) })
                    if (hasMatter(e.optLong("matter"))) addView(ui.button("➡️ " + tt("Continue this file (next document)", "ఈ ఫైల్ కొనసాగించు (తర్వాతి పత్రం)"), "soft") { openMatter(e.optLong("matter")) },
                        LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(6) })
                }, 8)
            }
        }, 12)
    }

    internal fun changeSaved(e: JSONObject) {
        m.stopListening(); listeningId = ""
        rough = JSONObject().put("title", e.optString("title")).put("format", e.optString("format", "docx")).put("content", e.optJSONObject("content")).put("lines", e.optJSONArray("lines") ?: JSONArray())
        editingAt = e.optLong("at"); change = ""; error = ""; result = null; docsId = ""
        if (e.optString("mode").isNotBlank()) store.letterMode = e.optString("mode")
        stage = "rough"; m.work.view = "letter"; m.render(); m.scrollTop()
    }

    internal fun removeSaved(e: JSONObject) {
        AlertDialog.Builder(m).setMessage("Remove \"${e.optString("title")}\"? It is deleted from this phone.")
            .setPositiveButton("Remove") { _, _ ->
                val old = store.letters; val list = JSONArray()
                for (i in 0 until old.length()) old.optJSONObject(i)?.let { if (it.optLong("at") != e.optLong("at")) list.put(it) }
                store.letters = list
                // the file in Downloads goes too (it is one list now)
                e.optLong("file", -1L).takeIf { it >= 0 }?.let { id -> try { m.getSystemService(DownloadManager::class.java).remove(id) } catch (x: Exception) { }; store.removeFile(id) }
                m.render()
            }.setNegativeButton("Cancel", null).show()
    }

    /** ✉️ The letter just made, by e-mail (the server has its file for 24 hours). */
    private fun mailIt(name: String, xl: Boolean) {
        val r = result ?: return
        val url = r.optString("url"); if (!url.startsWith(store.server + "/files/")) { m.toast(tt("Make the file first.", "ముందు ఫైల్ తయారు చేయండి.")); return }
        val c = rough?.optJSONObject("content"); val title = rough?.optString("title")?.takeIf { it.isNotBlank() } ?: name.substringBeforeLast('.')
        MailBox.sendFile(m, url, name, title, remake = if (c == null) null else { ok -> remakeFor(c, title, rough?.optString("format", "docx") ?: "docx", ok) }, share = { share(xl) })
    }

    /** ✉️ A saved letter by e-mail; if the server no longer has its file, it is made again from its text. */
    internal fun mailSaved(e: JSONObject) {
        val title = e.optString("title", "Letter"); val c = e.optJSONObject("content")
        MailBox.sendFile(m, e.optString("url"), e.optString("name", "$title.docx"), title,
            remake = if (c == null) null else { ok -> remakeFor(c, title, e.optString("format", "docx"), ok) }, share = { openSaved(e, share = true) })
    }

    private fun remakeFor(content: JSONObject, title: String, format: String, ok: (String?) -> Unit) {
        val body = JSONObject().put("content", content).put("title", title).put("format", format)
        Thread {
            val x = Net.post(store, "/api/letter/final", body, owner(), 90_000)
            m.runOnUiThread { ok(if (x.ok && x.json.optString("url").startsWith(store.server + "/files/")) x.json.optString("url") else null) }
        }.start()
    }

    /** Opens (or shares) a saved letter; if its file is gone from Downloads, it is made again from its text. */
    internal fun openSaved(e: JSONObject, share: Boolean) {
        val xl = e.optString("format") == "xlsx"
        val u = try { e.optLong("file", -1L).takeIf { it >= 0 }?.let { m.getSystemService(DownloadManager::class.java).getUriForDownloadedFile(it) } } catch (x: Exception) { null }
        if (u != null) { send(u, xl, share); return }
        m.toast("Getting the file ready…")
        val body = JSONObject().put("content", e.optJSONObject("content")).put("title", e.optString("title")).put("format", e.optString("format", "docx"))
        m.io.execute {
            val x = Net.post(store, "/api/letter/final", body, owner(), 90_000)
            m.runOnUiThread {
                if (!x.ok) { m.toast(x.error("Couldn't get the file. Check the internet.")); return@runOnUiThread }
                val id = Actions(m) { _, _ -> }.downloadFile(x.json.optString("url"), x.json.optString("name", "Letter.docx")) ?: -1L
                val old = store.letters
                for (i in 0 until old.length()) old.optJSONObject(i)?.let { if (it.optLong("at") == e.optLong("at")) it.put("file", id) }
                store.letters = old
                m.toast("Downloading… tap Open again in a moment.")
            }
        }
    }

    private fun send(u: Uri, xl: Boolean, share: Boolean) {
        m.leavingForSystemScreen = true
        try {
            if (share) m.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime(xl)).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Share your letter"))
            else m.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(u, mime(xl)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        } catch (x: Exception) { m.toast("Install Microsoft Word or Google Docs to open it.") }
    }

    private fun mime(xl: Boolean) = if (xl) "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    private fun uri() = if (fileId < 0) null else try { m.getSystemService(DownloadManager::class.java).getUriForDownloadedFile(fileId) } catch (e: Exception) { null }

    private fun open(xl: Boolean) {
        val u = uri() ?: run { m.toast("Still downloading… try again in a moment."); return }
        try { m.leavingForSystemScreen = true; m.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(u, mime(xl)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) }
        catch (e: Exception) { m.toast("Install Microsoft Word or Google Docs to open it.") }
    }

    private fun share(xl: Boolean) {
        val u = uri() ?: run { m.toast("Still downloading… try again in a moment."); return }
        m.leavingForSystemScreen = true
        m.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime(xl)).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Share your letter"))
    }

    private fun reset0() {
        m.stopListening(); m.stopTalking()
        beforeLines = emptyList()
        history.clear(); turnPaperStart = 0; donePapers = -1; matterId = 0L; whichAsk = ""; nextMode = false
        stage = "start"; request = ""; result = null; error = ""; ownSkill = ""; questions.clear(); extras.clear(); answers.clear(); chosen.clear(); panel = ""; barBox?.setText("")
        pieces.clear(); rough = null; change = ""; editingAt = 0L; changesAsked.clear()
        voiceAll = false; listeningId = ""
        papers.clear(); docsId = ""; notes = ""; summary = ""; officeType = ""; showNotes = false
    }

    private fun reset() {
        m.stopListening(); m.stopTalking()
        beforeLines = emptyList()
        history.clear(); turnPaperStart = 0; donePapers = -1; matterId = 0L; whichAsk = ""; nextMode = false
        stage = "start"; request = ""; result = null; error = ""; ownSkill = ""; questions.clear(); extras.clear(); answers.clear(); chosen.clear(); panel = ""; barBox?.setText("")
        pieces.clear(); rough = null; change = ""; editingAt = 0L; changesAsked.clear()
        voiceAll = false; listeningId = ""
        papers.clear(); docsId = ""; notes = ""; summary = ""; officeType = ""; showNotes = false
        m.render(); m.scrollTop()
    }

    fun stop() { if (voiceAll || listeningId.isNotEmpty()) { voiceAll = false; listeningId = ""; m.stopListening(); m.stopTalking() } }
}

/** Calls [f] with the new text whenever the box changes. */
fun EditText.onText(f: (String) -> Unit) = addTextChangedListener(object : TextWatcher {
    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
    override fun afterTextChanged(s: Editable?) { f(s?.toString() ?: "") }
})
