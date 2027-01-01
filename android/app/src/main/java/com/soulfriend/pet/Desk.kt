package com.soulfriend.pet

import android.app.AlertDialog
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.view.View
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * 🗂 Office desk (31 Dec, the owner): the WhatsApp groups the person marks as office groups (office, higher officers,
 * legal, VROs) are read from their notifications; the server finds the instructions in them (who asked, what, by when)
 * with plain rules and the home PC's brain — never the free cloud brains — and keeps the pending list and a daily
 * notebook (MeeSeva / online pendency counts and other work). Other chats are never sent.
 */
object Desk {
    private val pool = Executors.newSingleThreadExecutor()
    val KINDS = listOf("office" to "ఆఫీస్", "higher" to "పై అధికారులు", "legal" to "లీగల్", "vro" to "VROలు", "other" to "ఇతర")

    fun groups(store: Store): JSONObject = try { JSONObject(store.deskGroups) } catch (e: Exception) { JSONObject() }
    fun isOffice(store: Store, chat: String) = groups(store).has(chat)

    /** Remembers group names seen lately, so the person can pick the office groups from a list. */
    @Synchronized fun seen(store: Store, chat: String) {
        if (chat.isBlank()) return
        val a = try { JSONArray(store.deskSeen) } catch (e: Exception) { JSONArray() }
        val list = (0 until a.length()).map { a.optString(it) }.filter { it.isNotBlank() && it != chat }
        store.deskSeen = JSONArray(listOf(chat) + list.take(39)).toString()
    }

    /** Sends one office message to the desk (kept and sent again later if there is no internet). */
    fun send(store: Store, m: Incoming) {
        val o = JSONObject().put("app", m.app).put("chat", m.chat).put("sender", m.sender).put("text", m.text.take(4000)).put("at", m.at)
        pool.execute {
            val q = queue(store).apply { put(o) }
            val r = Net.post(store, "/api/desk/msg", JSONObject().put("msgs", q), timeoutMs = 30_000)
            synchronized(this) { store.deskQueue = if (r.ok) "[]" else JSONArray((0 until q.length()).map { q.get(it) }.takeLast(200)).toString() }
        }
    }
    private fun queue(store: Store): JSONArray = try { JSONArray(store.deskQueue) } catch (e: Exception) { JSONArray() }

    /** The groups and the "Claude check" choice, told to the server. */
    fun pushGroups(store: Store, done: (Boolean) -> Unit = {}) {
        val g = groups(store); val list = JSONArray()
        g.keys().forEach { list.put(JSONObject().put("name", it).put("kind", g.optString(it, "office"))) }
        pool.execute { val r = Net.post(store, "/api/desk/groups", JSONObject().put("groups", list).put("check", store.deskCheck), timeoutMs = 20_000); done(r.ok) }
    }

    /** One short line for the good-morning briefing (blocking; empty when the desk is off or can't be reached). */
    fun briefLine(store: Store): String {
        if (!store.deskOn) return ""
        val r = Net.get(store, "/api/desk")
        return if (r.ok) "🗂 " + r.json.optString("say") else ""
    }
}

class DeskPage(private val m: MainActivity) {
    private val ui get() = m.ui
    private val store get() = m.store
    private var data: JSONObject? = null
    private var loading = false
    private var loadedAt = 0L
    private var error = ""
    private var adding = ""
    private var pendName = ""
    private var pendCount = ""
    private var showGroups = false
    private val open = HashSet<String>()
    // 📊 an Excel file being filled (part 2)
    private var xl: JSONObject? = null
    private val xlRemarks = HashMap<Int, String>()          // Excel row → remark
    private var xlSay = ""
    private var xlBusy = false
    private var xlTask = ""
    /** A file shared to Habit from WhatsApp (Share › Habit) while the desk is on. */
    var pendingXlsx: Uri? = null
    private fun LinearLayout.put(v: View, top: Int = 10) = addView(v, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(top) })

    /** One line for the My work tab: today's notebook, and how many replies are waiting. */
    fun topLine(): String {
        if (!m.store.deskOn) return ""
        if (!loading && System.currentTimeMillis() - loadedAt > 5 * 60_000) load()
        val d = data ?: return ""
        val must = d.optInt("mustReply")
        return d.optString("say").lineSequence().firstOrNull().orEmpty() + (if (must > 0) "  · 💬 $must జవాబులు ఇవ్వాలి" else "")
    }

    fun build() {
        if (!loading && System.currentTimeMillis() - loadedAt > 60_000) load()
        m.pageHeader("Office desk · ఆఫీస్ డెస్క్", "ఆఫీస్ గ్రూపుల్లోని ఆదేశాలు, పెండింగ్ పనులు, రోజువారీ నోట్‌బుక్")
        pendingXlsx?.let { pendingXlsx = null; onXlsx(it) }
        if (xl != null || xlBusy) { xlsxView(); return }
        if (BuildConfig.MESSAGE_REPLIES) setupCard()
        m.add(ui.button("📊 Excel ఫైల్‌లో remarks రాయండి", "sun") { pickXlsx("") }, 12)
        if (error.isNotEmpty()) m.add(ui.card(Ui.DANGER_SOFT).apply { addView(ui.text(error, 14.5f, Ui.DANGER)) }, 10)
        val d = data
        if (d == null) { m.add(ui.text(if (loading) "తెస్తున్నాను…" else "ఇంకా ఏమీ లేదు.", 14.5f, Ui.MUTED), 12); addBox(); return }

        m.add(ui.card(Ui.TEAL_SOFT).apply {
            addView(ui.text("📒 ఈరోజు నోట్‌బుక్", 16f, Ui.TEAL_DARK, bold = true))
            put(ui.text(d.optString("say"), 15f, Ui.INK), 6)
            val done = d.optJSONArray("doneToday")?.length() ?: 0
            if (done > 0) put(ui.text("✅ ఈరోజు పూర్తైనవి: $done", 13.5f, Ui.MUTED), 6)
        }, 12)

        // 🔗 (1 Jan) interlinked: replies to give, "maybe" instructions, and the desk's own watch
        d.optJSONObject("health")?.let { hl ->
            if (hl.optInt("msgs") > 0) m.add(ui.text("📊 గత ${hl.optInt("days")} రోజులు: ${hl.optInt("msgs")} మెసేజ్‌లు · ${hl.optInt("found")} ఆదేశాలు" +
                (if (!hl.isNull("right")) " · సరైనవి ${hl.optInt("right")}%" else "") + (if (!hl.isNull("caught")) " · పట్టుకున్నవి ${hl.optInt("caught")}%" else "") +
                " · కలిపినవి ${hl.optInt("linked")} · రిమైండర్లు ${hl.optInt("reminders")} · జవాబులు ${hl.optInt("replied")}", 12.5f, Ui.MUTED), 8)
        }
        section("🔴 గడువు దాటినవి", d.optJSONArray("late"), Ui.DANGER_SOFT)
        section("🟡 ఈరోజు గడువు", d.optJSONArray("today_"), Ui.SUN_SOFT)
        section("🗓 రాబోయేవి", d.optJSONArray("soon"), Ui.SURFACE)
        section("📌 తేదీ లేనివి", d.optJSONArray("nodate"), Ui.SURFACE)
        maybeCard(d.optJSONArray("maybe"))
        addBox()
        pendCard(d.optJSONArray("pend") ?: JSONArray())
        m.add(ui.text("ఆఫీస్ మెసేజ్‌లు Habit సర్వర్‌లో 30 రోజులు మాత్రమే ఉంటాయి. ఉచిత cloud AI లకు పంపబడవు. సారాంశం మీ ఇంటి PC brain రాస్తుంది.", 12.5f, Ui.MUTED), 14)
    }

    private fun setupCard() {
        val on = store.deskOn
        m.add(ui.card(if (on) Ui.SURFACE else Ui.SUN_SOFT).apply {
            if (!on) {
                addView(ui.text("WhatsApp ఆఫీస్ గ్రూపులు", 16f, Ui.INK, bold = true))
                put(ui.text("మీరు ఎంచుకున్న ఆఫీస్ గ్రూపుల్లోని కొత్త మెసేజ్‌లను మాత్రమే Habit notification నుంచి చదువుతుంది. ఆదేశాలు, గడువు ఇక్కడ పట్టికలా వస్తాయి. ఇతర chats పంపదు.", 14f, Ui.MUTED), 6)
                put(ui.button("ఆన్ చేయండి", "primary") {
                    if (!MessageHub.accessGranted(m)) { m.toast("Notification access లో Habit ని ఆన్ చేయండి, తర్వాత తిరిగి రండి."); MessageHub.openAccessSettings(m) }
                    store.deskOn = true; showGroups = true; m.render()
                }, 12)
                return@apply
            }
            val g = Desk.groups(store)
            addView(ui.line(ui.text("👥 ఆఫీస్ గ్రూపులు: ${g.length()}", 15f, Ui.INK, bold = true),
                ui.button(if (showGroups) "మూసివేయి" else "మార్చండి", "ghost") { showGroups = !showGroups; m.render() }))
            if (!MessageHub.accessGranted(m)) put(ui.button("⚠️ Notification access ఇవ్వండి", "sun") { MessageHub.openAccessSettings(m) }, 8)
            if (!showGroups) return@apply
            put(ui.text("గ్రూపు పేరు పక్కన దాని రకం ఎంచుకోండి. 'వద్దు' అంటే ఆ గ్రూపు పంపబడదు. ఇక్కడ కనిపించాలంటే ఆ గ్రూపు నుంచి ఒక మెసేజ్ రావాలి.", 13f, Ui.MUTED), 6)
            val seen = try { JSONArray(store.deskSeen) } catch (e: Exception) { JSONArray() }
            val names = (g.keys().asSequence().toList() + (0 until seen.length()).map { seen.optString(it) }).distinct().filter { it.isNotBlank() }
            if (names.isEmpty()) put(ui.text("ఇంకా ఏ గ్రూపు మెసేజ్ రాలేదు.", 13.5f, Ui.MUTED), 8)
            names.take(30).forEach { name ->
                put(ui.text(name, 14.5f, Ui.INK, bold = true), 12)
                val row = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
                val cur = g.optString(name, "")
                (listOf("" to "వద్దు") + Desk.KINDS).forEachIndexed { i, (k, l) ->
                    row.addView(ui.chip(l, cur == k) {
                        val n = Desk.groups(store); if (k.isEmpty()) n.remove(name) else n.put(name, k)
                        store.deskGroups = n.toString(); Desk.pushGroups(store); m.render()
                    }, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
                }
                put(HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(row) }, 4)
            }
            put(ui.check("రోజూ Claude సరిచూడాలి (తప్పిపోయిన ఆదేశాలు, తప్పుగా పట్టుకున్నవి)", store.deskCheck) { store.deskCheck = it; Desk.pushGroups(store) }, 12)
            put(ui.text("💡 గ్రూపును mute చేస్తే notification రాదు, అప్పుడు Habit కి కనిపించదు. mute కి బదులు: గ్రూపు → పేరు → Notifications → Notification tone: None, Vibrate: Off.", 12.5f, Ui.MUTED), 10)
            put(ui.button("ఆఫ్ చేయండి", "ghost") { store.deskOn = false; m.render() }, 10)
        }, 12)
    }

    private fun section(title: String, a: JSONArray?, color: Int) {
        if (a == null || a.length() == 0) return
        m.add(ui.label("$title  ${a.length()}"), 18)
        for (i in 0 until a.length()) a.optJSONObject(i)?.let { m.add(taskCard(it, color), 8) }
    }

    private fun taskCard(t: JSONObject, color: Int) = ui.card(color).apply {
        val id = t.optString("id")
        val what = t.optString("pcWhat").ifBlank { t.optString("what") }
        val icon = when (t.optString("kind")) { "meeting" -> "🧑‍💼"; "report" -> "📄"; else -> "🛠" }
        addView(ui.text("$icon $what" + (if (t.optBoolean("urgent")) "  ⚡అర్జెంట్" else "") + (if (t.optBoolean("doubt")) "  ❓" else ""), 15f, Ui.INK, bold = true))
        val due = t.optJSONObject("due")
        val dueTxt = if (due != null) "⏰ " + due.optString("day").let { d -> if (d.length == 10) d.substring(8) + "-" + d.substring(5, 7) else d } + (if (due.optString("time").isNotBlank()) " " + due.optString("time") else "") else ""
        val from = listOf(t.optString("from"), t.optJSONArray("chats")?.let { c -> (0 until c.length()).joinToString(", ") { c.optString(it) } } ?: "").filter { it.isNotBlank() }.joinToString(" · ")
        put(ui.text(listOf(dueTxt, from).filter { it.isNotBlank() }.joinToString("   "), 13f, Ui.MUTED), 4)
        if (t.optBoolean("wip")) put(ui.text("⏳ చేస్తున్నాం" + (t.optString("note").let { if (it.isNotBlank()) ": $it" else "" }), 13f, Ui.TEAL_DARK), 4)
        if (id in open) put(ui.text(t.optString("full"), 14f, Ui.INK).apply { setTextIsSelectable(true) }, 8)
        setOnClickListener { if (!open.add(id)) open.remove(id); m.render() }
        t.optJSONObject("ask")?.let { ask ->
            val rep = t.optJSONObject("replies"); val got = rep?.keys()?.asSequence()?.toList() ?: emptyList()
            val wait = t.optJSONArray("waiting")?.let { w -> (0 until w.length()).map { w.optString(it) } } ?: emptyList()
            put(ui.text("📣 ${ask.optString("chat")} లో అడిగాం (${ask.optInt("times", 1)})" +
                (if (got.isNotEmpty()) "\n✅ పంపినవారు ${got.size}: " + got.joinToString(", ") else "") +
                (if (wait.isNotEmpty()) "\n⏳ ఇంకా ${wait.size}: " + wait.joinToString(", ") else ""), 13f, Ui.TEAL_DARK), 6)
        }
        if (t.optString("note").startsWith("📊")) put(ui.text(t.optString("note"), 13f, Ui.MUTED), 4)
        // 🔗 the messages joined to this instruction (reminders, the same order again, questions about it)
        val th = t.optJSONArray("thread")
        if (th != null && th.length() > 0) {
            val rem = t.optInt("reminded")
            put(ui.text("🔗 ${th.length()} మెసేజ్‌లు దీనికి కలిపాం" + (if (rem > 0) " · 🔔 $rem సార్లు గుర్తు చేశారు" else ""), 13f, if (rem > 0) Ui.DANGER else Ui.TEAL_DARK), 4)
            if (id in open) for (k in 0 until th.length()) th.optJSONObject(k)?.let { x -> put(ui.text("↳ ${x.optString("from")} (${x.optString("chat")}): ${x.optString("text")}", 13f, Ui.MUTED).apply { setTextIsSelectable(true) }, 4) }
        }
        // 💬 the reply it needs, and WHERE it goes
        val rp = t.optJSONObject("reply")
        val replied = t.optJSONObject("replied")
        if (replied != null) put(ui.text("✅ జవాబిచ్చాం → ${replied.optString("chat")}", 13f, Ui.TEAL_DARK), 4)
        else if (rp != null && rp.optBoolean("must")) put(ui.text("💬 జవాబు ఇవ్వాలి → \"${rp.optString("chat")}\" (${rp.optString("to")})", 13f, Ui.DANGER), 4)
        val b = listOfNotNull(
            if (rp != null) ui.button(if (replied != null) "💬 మళ్ళీ జవాబు" else "💬 జవాబు పంపండి", if (rp.optBoolean("must") && replied == null) "sun" else "soft") { replyDialog(id, rp.optString("chat"), rp.optString("text")) } else null,
            ui.button("✅ పూర్తైంది", "primary") { setTask(id, "done") },
            ui.button(if (t.has("ask")) "🔔 గుర్తుచేయండి" else "📣 VROలను అడగండి") { askVros(id, t.has("ask")) },
            ui.button("📊 Excel") { pickXlsx(id) },
            ui.button("⏳ చేస్తున్నాం") { setTask(id, "wip") },
            ui.button("❌ చేయలేం", "ghost") { setTask(id, "cant") },
            ui.button("ఆదేశం కాదు", "ghost") { setTask(id, null, notTask = true) })
        put(HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(ui.row(*b.toTypedArray())) }, 10)
    }

    private fun addBox() {
        m.add(ui.section("➕ పని చేర్చండి", "టైప్ చేయండి లేదా 🎤 తో చెప్పండి: \"రేపు 11 గంటలకు RDO మీటింగ్\"").apply {
            val box = ui.input("పని, గడువు…", adding, multi = true); box.onText { adding = it }
            put(box, 10)
            put(ui.button("చేర్చు", "primary") {
                val text = adding.trim(); if (text.length < 3) { m.toast("పని రాయండి."); return@button }
                post("/api/desk/add", JSONObject().put("text", text)) { adding = "" }
            }, 10)
        }, 16)
    }

    private fun pendCard(a: JSONArray) {
        m.add(ui.section("📊 పెండెన్సీ", "మీసేవ, ఆన్‌లైన్ పెండెన్సీ, ఇతర పనుల సంఖ్య రోజూ రాయండి. నిన్నటి కంటే ఎంత మారిందో చూపిస్తుంది.").apply {
            for (i in 0 until a.length()) {
                val p = a.optJSONObject(i) ?: continue
                val ch = if (p.isNull("change")) "" else p.optInt("change").let { c -> if (c > 0) "  🔺$c" else if (c < 0) "  🔻${-c}" else "  ＝" }
                put(ui.line(ui.text(p.optString("name") + ": " + (if (p.isNull("count")) "-" else p.optInt("count").toString()) + ch, 15f, Ui.INK),
                    ui.button("✎", "ghost") { pendName = p.optString("name"); m.render() }), 8)
            }
            val chips = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
            listOf("మీసేవ", "ఆన్‌లైన్ పెండెన్సీ", "కోర్టు కేసులు", "ఇతర పనులు").forEachIndexed { i, n ->
                chips.addView(ui.chip(n, pendName == n) { pendName = n; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
            }
            put(HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(chips) }, 12)
            val name = ui.input("పేరు", pendName); name.onText { pendName = it }
            val count = ui.input("సంఖ్య", pendCount, number = true).apply { inputType = android.text.InputType.TYPE_CLASS_NUMBER }; count.onText { pendCount = it }
            put(name, 8); put(count, 8)
            put(ui.button("సేవ్", "primary") {
                val n = pendCount.trim().toIntOrNull(); if (pendName.isBlank() || n == null) { m.toast("పేరు, సంఖ్య రాయండి."); return@button }
                post("/api/desk/pend", JSONObject().put("name", pendName.trim()).put("count", n)) { pendCount = "" }
            }, 8)
        }, 16)
    }

    // ================= 📣 part 3: asking the VRO group, and who has sent it =================
    /** 💬 the answer to the group the instruction came from: read, change if needed, send (through its Reply, or WhatsApp). */
    private fun replyDialog(id: String, chat: String, text0: String) {
        val box = ui.input("జవాబు", text0, multi = true)
        val wrap = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL; setPadding(m.dp(18), m.dp(8), m.dp(18), 0) }
        wrap.addView(ui.text("→ \"$chat\" గ్రూపుకి, మీ పేరుతో వెళ్తుంది.", 13.5f, Ui.TEAL_DARK))
        wrap.addView(box, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
        AlertDialog.Builder(m).setTitle("💬 జవాబు").setView(wrap)
            .setPositiveButton("పంపండి") { _, _ ->
                val text = box.text.toString().trim(); if (text.length < 3) { m.toast("జవాబు రాయండి."); return@setPositiveButton }
                openGroup(chat, text)
                post("/api/desk/replied", JSONObject().put("id", id).put("chat", chat).put("text", text)) { load() }
            }.setNegativeButton("వద్దు", null).show()
    }
    /** 🤔 messages the rules weren't sure of: one tap makes them a task, or drops them. */
    private fun maybeCard(a: JSONArray?) {
        if (a == null || a.length() == 0) return
        m.add(ui.label("🤔 ఇవి ఆదేశాలేమో?  ${a.length()}"), 18)
        for (i in 0 until a.length()) a.optJSONObject(i)?.let { x ->
            m.add(ui.card(Ui.SURFACE).apply {
                addView(ui.text(x.optString("text"), 14f, Ui.INK))
                put(ui.text("${x.optString("from")} · ${x.optString("chat")}", 12.5f, Ui.MUTED), 4)
                put(ui.row(ui.button("✅ ఆదేశమే", "primary") { post("/api/desk/promote", JSONObject().put("sig", x.optString("sig"))) { load() } },
                    ui.button("కాదు", "ghost") { post("/api/desk/promote", JSONObject().put("sig", x.optString("sig")).put("drop", true)) { load() } }), 8)
            }, 8)
        }
    }

    private fun askVros(id: String, remind: Boolean) {
        m.io.execute {
            val r = Net.post(store, "/api/desk/askdraft", JSONObject().put("id", id).put("remind", remind), timeoutMs = 20_000)
            m.runOnUiThread { if (r.ok) askDialog(id, r.json.optString("chat"), r.json.optString("text")) else m.toast(r.error("ఇప్పుడు కాలేదు.")) }
        }
    }

    private fun askDialog(id: String, chat0: String, text0: String) {
        val g = Desk.groups(store)
        val vro = g.keys().asSequence().toList().sortedBy { if (g.optString(it) == "vro") 0 else 1 }
        if (vro.isEmpty()) { m.toast("ముందు ఆఫీస్ గ్రూపులు ఎంచుకోండి (VROల గ్రూపు)."); showGroups = true; m.render(); return }
        var chat = if (chat0 in vro) chat0 else vro.first()
        val box = ui.input("మెసేజ్", text0, multi = true)
        val wrap = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL; setPadding(m.dp(18), m.dp(8), m.dp(18), 0) }
        val chips = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
        fun drawChips() { chips.removeAllViews(); vro.forEachIndexed { i, n -> chips.addView(ui.chip(n, n == chat) { chat = n; drawChips() }, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) }) } }
        drawChips()
        wrap.addView(HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(chips) })
        wrap.addView(box, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(10) })
        wrap.addView(ui.text("మీ పేరుతో గ్రూపుకి వెళ్తుంది. చదివి, అవసరమైతే మార్చి, పంపండి నొక్కండి.", 12.5f, Ui.MUTED), LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(8) })
        AlertDialog.Builder(m).setTitle("📣 VRO గ్రూపుకి మెసేజ్").setView(wrap)
            .setPositiveButton("పంపండి") { _, _ -> sendToGroup(id, chat, box.text.toString().trim()) }
            .setNegativeButton("వద్దు", null).show()
    }

    /** Through that group's own notification Reply button when Habit has one; otherwise WhatsApp opens with the words ready. */
    private fun sendToGroup(id: String, chat: String, text: String) {
        if (text.length < 5) { m.toast("మెసేజ్ రాయండి."); return }
        openGroup(chat, text)
        post("/api/desk/asked", JSONObject().put("id", id).put("chat", chat).put("text", text)) {}
    }
    private fun openGroup(chat: String, text: String) {
        val inc = MessageHub.recentGroup(chat)
        val sent = inc != null && MessageHub.send(m, inc, text)
        if (sent) m.toast("✅ \"$chat\" కి పంపాను.")
        else {
            m.toast("WhatsApp తెరుస్తున్నాను: \"$chat\" ఎంచుకుని పంపండి.")
            m.leavingForSystemScreen = true
            val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
            try { m.startActivity(Intent(i).setPackage("com.whatsapp")) } catch (e: Exception) {
                try { m.startActivity(Intent(i).setPackage("com.whatsapp.w4b")) } catch (e2: Exception) { m.startActivity(Intent.createChooser(i, "Send")) } }
        }
    }

    // ================= 📊 part 2: remarks in their own Excel file =================
    private fun pickXlsx(task: String) {
        xlTask = task
        m.leavingForSystemScreen = true
        val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel", "application/octet-stream"))
        try { m.startActivityForResult(i, MainActivity.REQ_DESK_XLSX) } catch (e: Exception) { m.toast("ఫైల్స్ తెరవలేకపోయాను.") }
    }

    fun onXlsx(uri: Uri) {
        var name = "file.xlsx"
        try { m.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0)?.let { name = it } } } catch (e: Exception) { }
        if (name.lowercase().endsWith(".xls")) { m.toast("ఇది పాత .xls ఫైల్. Excel / Google Sheets లో తెరిచి .xlsx గా సేవ్ చేసి మళ్ళీ ఇవ్వండి."); return }
        xlBusy = true; xl = null; xlRemarks.clear(); xlSay = ""; m.render()
        m.io.execute {
            val bytes = try { m.contentResolver.openInputStream(uri)?.use { inp -> val o = java.io.ByteArrayOutputStream(); val buf = ByteArray(65536); var n = 0
                while (true) { val r = inp.read(buf); if (r < 0) break; n += r; if (n > 10_000_000) throw IllegalStateException("big"); o.write(buf, 0, r) }; o.toByteArray() } } catch (e: Exception) { null }
            if (bytes == null) { m.runOnUiThread { xlBusy = false; m.toast("ఫైల్ చదవలేకపోయాను (10 MB కంటే పెద్దదా?)."); m.render() }; return@execute }
            val body = JSONObject().put("name", name).put("data", Base64.encodeToString(bytes, Base64.NO_WRAP)).put("task", xlTask)
            val r = Net.post(store, "/api/desk/xlsx/open", body, timeoutMs = 90_000)
            m.runOnUiThread { xlBusy = false; if (r.ok) { xl = r.json; takeRemarks(r.json) } else m.toast(r.error("ఫైల్ తెరవలేకపోయాను.")); if (m.tab == "desk") m.render() }
        }
    }
    private fun takeRemarks(j: JSONObject) { val a = j.optJSONArray("rows") ?: return; for (i in 0 until a.length()) a.optJSONObject(i)?.let { if (it.optString("remark").isNotBlank()) xlRemarks[it.optInt("r")] = it.optString("remark") } }
    private fun openSheet(ix: Int) {
        val f = xl ?: return; xlBusy = true; m.render()
        m.io.execute {
            val r = Net.post(store, "/api/desk/xlsx/open", JSONObject().put("fid", f.optString("fid")).put("sheet", ix), timeoutMs = 60_000)
            m.runOnUiThread { xlBusy = false; if (r.ok) { xl = r.json; xlRemarks.clear(); takeRemarks(r.json) } else m.toast(r.error("తెరవలేకపోయాను.")); m.render() }
        }
    }

    private fun xlsxView() {
        val f = xl
        m.add(ui.button("← ఆఫీస్ డెస్క్", "ghost") { xl = null; xlBusy = false; m.render() }, 10)
        if (f == null) { m.add(ui.text("📊 ఫైల్ తెరుస్తున్నాను…", 15f, Ui.MUTED), 12); return }
        val rows = f.optJSONArray("rows") ?: JSONArray()
        m.add(ui.card(Ui.TEAL_SOFT).apply {
            addView(ui.text("📊 " + f.optString("name"), 16f, Ui.INK, bold = true))
            put(ui.text("Remarks column: ${f.optString("colName")} (${f.optString("colHead")})" + (if (f.optBoolean("isNew")) " — కొత్తగా చేరుస్తాను" else "") +
                " · వరుసలు ${rows.length()}" + (if (f.optInt("more") > 0) " (+${f.optInt("more")})" else ""), 13.5f, Ui.MUTED), 4)
            // 📊 (1 Jan) the sheet's dashboard, worked out by the server's code: pending, by village / officer / service, totals
            f.optJSONArray("dash")?.let { dsh -> if (dsh.length() > 0) {
                put(ui.text("📊 ఈ షీట్ లెక్క", 14.5f, Ui.TEAL_DARK, bold = true), 10)
                for (i in 0 until dsh.length()) put(ui.text(dsh.optString(i), 13.5f, if (dsh.optString(i).startsWith("⏳")) Ui.DANGER else Ui.INK).apply { setTextIsSelectable(true) }, 3)
            } }
            val sheets = f.optJSONArray("sheets")
            if (sheets != null && sheets.length() > 1) {
                val row = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
                for (i in 0 until sheets.length()) row.addView(ui.chip(sheets.optString(i), f.optInt("sheet") == i) { openSheet(i) }, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = m.dp(6) })
                put(HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(row) }, 8)
            }
        }, 10)
        m.add(ui.section("🎤 చెప్పండి లేదా రాయండి", "ఉదా: \"1 నుండి 5 చేస్తాం, 6, 8 చేయలేం - కోర్టు స్టే ఉంది, మిగతావి పూర్తైంది\"").apply {
            val box = ui.input("వరుస నంబర్లు + remark", xlSay, multi = true); box.onText { xlSay = it }
            put(box, 10)
            put(ui.button("అర్థం చేసుకో", "primary") {
                if (xlSay.isBlank()) return@button
                m.io.execute {
                    val r = Net.post(store, "/api/desk/xlsx/say", JSONObject().put("fid", f.optString("fid")).put("sheet", f.optInt("sheet")).put("text", xlSay), timeoutMs = 30_000)
                    m.runOnUiThread {
                        val o = r.json.optJSONObject("remarks")
                        if (r.ok && o != null && o.length() > 0) { o.keys().forEach { k -> xlRemarks[k.toInt()] = o.optString(k) }; xlSay = ""; m.toast("${o.length()} వరుసలకు రాశాను. కింద చూసి సేవ్ చేయండి.") }
                        else m.toast("వరుస నంబర్లు అర్థం కాలేదు. ఉదా: \"1 నుండి 3 చేస్తాం\"")
                        m.render()
                    }
                }
            }, 8)
            val all = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
            all.addView(ui.text("అన్నిటికీ: ", 13.5f, Ui.MUTED))
            listOf("చేస్తాం", "చేయలేం", "పూర్తైంది").forEach { w -> all.addView(ui.chip(w, false) { for (i in 0 until rows.length()) rows.optJSONObject(i)?.let { xlRemarks[it.optInt("r")] = w }; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = m.dp(6) }) }
            put(HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(all) }, 10)
        }, 12)
        val done = rows.length().let { n -> (0 until n).count { rows.optJSONObject(it)?.let { r -> !xlRemarks[r.optInt("r")].isNullOrBlank() } == true } }
        m.add(ui.row(ui.button("💾 సేవ్ చేసి WhatsApp లో పంపండి", "primary") { saveXlsx(true) }, ui.button("సేవ్ మాత్రమే", "ghost") { saveXlsx(false) }), 12)
        m.add(ui.text("remarks రాసినవి: $done / ${rows.length()}", 13.5f, Ui.MUTED), 6)
        for (i in 0 until minOf(rows.length(), 200)) {
            val r = rows.optJSONObject(i) ?: continue
            val er = r.optInt("r"); val cur = xlRemarks[er].orEmpty()
            m.add(ui.card(if (cur.isBlank()) Ui.SURFACE else Ui.TEAL_SOFT).apply {
                addView(ui.text("${r.optInt("n")}. ${r.optString("text")}", 14f, Ui.INK))
                if (cur.isNotBlank()) put(ui.text("✎ $cur", 14f, Ui.TEAL_DARK, bold = true), 4)
                val ch = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
                (listOf("చేస్తాం", "చేయలేం", "పూర్తైంది", "✎")).forEachIndexed { k, w ->
                    ch.addView(ui.chip(w, cur == w) { if (w == "✎") editRemark(er, cur) else { xlRemarks[er] = if (cur == w) "" else w; m.render() } }, LinearLayout.LayoutParams(-2, -2).apply { if (k > 0) marginStart = m.dp(6) })
                }
                put(HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(ch) }, 8)
            }, 6)
        }
        if (rows.length() > 200) m.add(ui.text("మొదటి 200 వరుసలు చూపించాను. మిగతావాటికి పైన \"మిగతావి …\" అని చెప్పండి.", 12.5f, Ui.MUTED), 8)
    }

    private fun editRemark(er: Int, cur: String) {
        val box = ui.input("remark", cur, multi = true)
        val wrap = LinearLayout(m).apply { setPadding(m.dp(18), m.dp(8), m.dp(18), 0); addView(box, LinearLayout.LayoutParams(-1, -2)) }
        AlertDialog.Builder(m).setTitle("Remark").setView(wrap).setPositiveButton("సరే") { _, _ -> xlRemarks[er] = box.text.toString().trim(); m.render() }.setNegativeButton("వద్దు", null).show()
    }

    private fun saveXlsx(share: Boolean) {
        val f = xl ?: return
        val rem = JSONObject(); xlRemarks.forEach { (k, v) -> rem.put(k.toString(), v) }
        if (rem.length() == 0) { m.toast("ముందు remarks రాయండి."); return }
        val body = JSONObject().put("fid", f.optString("fid")).put("sheet", f.optInt("sheet")).put("col", f.optInt("col")).put("remarks", rem)
        if (f.optBoolean("isNew")) body.put("header", f.optString("colHead")).put("headerRow", f.optInt("headerRow"))
        m.toast("సేవ్ చేస్తున్నాను…")
        m.io.execute {
            val r = Net.post(store, "/api/desk/xlsx/save", body, timeoutMs = 90_000)
            val name = r.json.optString("name", "remarks.xlsx").replace(Regex("[^\\p{L}\\p{N} ._-]"), "_")
            val bytes = if (r.ok) try { Base64.decode(r.json.optString("data"), Base64.DEFAULT) } catch (e: Exception) { null } else null
            if (bytes == null) { m.runOnUiThread { m.toast(r.error("సేవ్ కాలేదు.")) }; return@execute }
            val saved = saveDownload(name, bytes)
            val shareFile = java.io.File(ShareFiles.dir(m), name).apply { writeBytes(bytes) }
            m.runOnUiThread {
                f.put("isNew", false)                     // the column is there now
                m.toast(if (saved) "✅ Downloads › Habit AI › Office లో సేవ్ అయింది." else "✅ సిద్ధం.")
                if (share) {
                    m.leavingForSystemScreen = true
                    val i = Intent(Intent.ACTION_SEND).setType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                        .putExtra(Intent.EXTRA_STREAM, ShareFiles.uri(m, shareFile.name)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    try { m.startActivity(Intent(i).setPackage("com.whatsapp")) } catch (e: Exception) { try { m.startActivity(Intent.createChooser(i, "Send")) } catch (e2: Exception) { } }
                }
                load()
            }
        }
    }

    private fun saveDownload(name: String, bytes: ByteArray): Boolean = try {
        if (Build.VERSION.SDK_INT >= 29) {
            val v = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name); put(MediaStore.Downloads.MIME_TYPE, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Habit AI/Office")
            }
            val u = m.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) ?: throw Exception("no place")
            m.contentResolver.openOutputStream(u)?.use { it.write(bytes) }; true
        } else { val d = java.io.File(m.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Office").apply { mkdirs() }; java.io.File(d, name).writeBytes(bytes); true }
    } catch (e: Exception) { false }

    private fun setTask(id: String, status: String?, notTask: Boolean = false) {
        val b = JSONObject().put("id", id); if (status != null) b.put("status", status); if (notTask) b.put("notTask", true)
        post("/api/desk/task", b) {}
    }

    private fun post(path: String, body: JSONObject, ok: () -> Unit) {
        m.io.execute {
            val r = Net.post(store, path, body, timeoutMs = 20_000)
            m.runOnUiThread { if (r.ok) { ok(); error = ""; load() } else { m.toast(r.error("ఇప్పుడు కాలేదు. మళ్ళీ ప్రయత్నించండి.")) } }
        }
    }

    fun load() {
        loading = true
        m.io.execute {
            val r = Net.get(store, "/api/desk")
            m.runOnUiThread {
                loading = false; loadedAt = System.currentTimeMillis()
                if (r.ok && r.json.has("say")) { data = r.json; error = "" } else error = r.error("ఆఫీస్ డెస్క్ తెరవలేకపోయాను.")
                if (m.tab == "desk" || (m.tab == "files" && m.work.view == "")) m.render()
            }
        }
    }
}
