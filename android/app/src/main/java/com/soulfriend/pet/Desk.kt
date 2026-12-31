package com.soulfriend.pet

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
    private fun LinearLayout.put(v: View, top: Int = 10) = addView(v, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(top) })

    fun build() {
        if (!loading && System.currentTimeMillis() - loadedAt > 60_000) load()
        m.pageHeader("Office desk · ఆఫీస్ డెస్క్", "ఆఫీస్ గ్రూపుల్లోని ఆదేశాలు, పెండింగ్ పనులు, రోజువారీ నోట్‌బుక్")
        if (BuildConfig.MESSAGE_REPLIES) setupCard()
        if (error.isNotEmpty()) m.add(ui.card(Ui.DANGER_SOFT).apply { addView(ui.text(error, 14.5f, Ui.DANGER)) }, 10)
        val d = data
        if (d == null) { m.add(ui.text(if (loading) "తెస్తున్నాను…" else "ఇంకా ఏమీ లేదు.", 14.5f, Ui.MUTED), 12); addBox(); return }

        m.add(ui.card(Ui.TEAL_SOFT).apply {
            addView(ui.text("📒 ఈరోజు నోట్‌బుక్", 16f, Ui.TEAL_DARK, bold = true))
            put(ui.text(d.optString("say"), 15f, Ui.INK), 6)
            val done = d.optJSONArray("doneToday")?.length() ?: 0
            if (done > 0) put(ui.text("✅ ఈరోజు పూర్తైనవి: $done", 13.5f, Ui.MUTED), 6)
        }, 12)

        section("🔴 గడువు దాటినవి", d.optJSONArray("late"), Ui.DANGER_SOFT)
        section("🟡 ఈరోజు గడువు", d.optJSONArray("today_"), Ui.SUN_SOFT)
        section("🗓 రాబోయేవి", d.optJSONArray("soon"), Ui.SURFACE)
        section("📌 తేదీ లేనివి", d.optJSONArray("nodate"), Ui.SURFACE)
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
        val b = listOf(
            ui.button("✅ పూర్తైంది", "primary") { setTask(id, "done") },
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
                if (m.tab == "desk") m.render()
            }
        }
    }
}
