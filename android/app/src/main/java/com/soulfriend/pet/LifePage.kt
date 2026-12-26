package com.soulfriend.pet

import android.app.AlertDialog
import android.content.Intent
import android.graphics.BitmapFactory
import android.os.Build
import android.provider.MediaStore
import android.view.View
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import org.json.JSONObject

/**
 * 📅 The life timeline on the memory page (18 Dec, the owner: "do all of them"): locked with the fingerprint, seen by
 * kind (family / office / travel / health / money…), searched, each event opened to correct it by hand, with its
 * photos (chosen, or the ones the phone took that day), added by hand, and the whole year made into a PDF book.
 * Corrections by voice ("no, it was the 3rd") are done by the memory brain (it gets the events with their ids).
 */
class LifePage(private val m: MainActivity) {
    companion object {
        @Volatile var open = false             // unlocked in this run of the app
        var kind = ""                           // "" = all
        var find = ""
        var photoFor = ""                       // the event a chosen photo goes to
    }
    private val ui get() = m.ui
    private val store = Store(m)
    private fun t(en: String, te: String) = if (store.lang == "en") en else te
    private fun dp(v: Int) = m.dp(v)
    private fun kindName(k: String) = if (store.lang == "en") LifeBook.KINDS_EN[k] ?: k else LifeBook.KINDS.firstOrNull { it.first == k }?.second ?: k
    private fun relativeDate(dateStr: String): String {
        if (dateStr.isBlank()) return "—"
        try {
            val d = java.time.LocalDate.parse(dateStr)
            val today = java.time.LocalDate.now()
            val days = java.time.temporal.ChronoUnit.DAYS.between(today, d)
            val isTe = store.lang != "en"
            return when (days) {
                0L -> if (isTe) "ఈరోజు" else "Today"
                1L -> if (isTe) "రేపు" else "Tomorrow"
                -1L -> if (isTe) "నిన్న" else "Yesterday"
                in 2..30 -> if (isTe) "$days రోజుల తరువాత" else "In $days days"
                in -30..-2 -> if (isTe) "${-days} రోజుల క్రితం" else "${-days} days ago"
                else -> dateStr
            }
        } catch (e: Exception) {
            return dateStr
        }
    }
    private fun secure() = m.getSystemService(android.app.KeyguardManager::class.java)?.isDeviceSecure == true && Build.VERSION.SDK_INT >= 28

    fun view(): View {
        val box = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL }
        val evs = LifeBook.events(m)
        box.addView(ui.text("📅 " + t("Life timeline: ${evs.size} events · ${LifeBook.size(m)} talks kept for good on this phone. Ask any time: \"when did we go to …, why?\" — Habit answers with the date, and reminds you of what is coming up.",
            "జీవిత కాలక్రమం: ${evs.size} సంఘటనలు · ${LifeBook.size(m)} మాటలు ఈ ఫోన్‌లో శాశ్వతంగా. ఎప్పుడైనా అడగండి: \"మనం … కి ఎప్పుడు వెళ్ళాం, ఎందుకు?\" — తేదీతో చెబుతుంది, రాబోయేవి గుర్తుచేస్తుంది."), 13.5f))
        if (store.lifeLock && secure() && !open) {
            box.addView(ui.row(ui.button(t("🔒 Open my timeline", "🔒 నా కాలక్రమం తెరువు"), "primary") { unlock() }), lp(8))
            return box
        }
        box.addView(ui.check(t("🔒 Lock the timeline with my fingerprint / phone lock", "🔒 కాలక్రమానికి వేలిముద్ర / ఫోన్ లాక్"), store.lifeLock) { store.lifeLock = it }, lp(6))
        // the kinds
        val chips = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
        (listOf("" to t("All", "అన్నీ")) + LifeBook.KINDS.map { it.first to kindName(it.first) }).forEach { (k, name) ->
            val n = if (k == "") evs.size else evs.count { it.optString("kind") == k }
            if (k != "" && n == 0) return@forEach
            chips.addView(ui.button("$name $n", if (kind == k) "primary" else "ghost") { kind = k; m.render() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(6) })
        }
        box.addView(HorizontalScrollView(m).apply { isHorizontalScrollBarEnabled = false; addView(chips) }, lp(8))
        val search = ui.input(t("Search (a place, a person, a word)", "వెతకండి (ఊరు, వ్యక్తి, ఏదైనా మాట)"), find)
        box.addView(search, lp(6))
        val list = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL }
        fun show() {
            list.removeAllViews()
            val f = find.trim()
            val pick = evs.filter { e -> (kind == "" || e.optString("kind") == kind) && (f.isBlank() || listOf("date", "title", "where", "who", "what", "why", "next").any { e.optString(it).contains(f, true) }) }
                .reversed().take(if (f.isBlank()) 40 else 150)
            if (pick.isEmpty()) list.addView(ui.text(t("Nothing here yet. Talk with Habit about your trips, work and plans — they come here by themselves.", "ఇంకా ఏమీ లేవు. మీ ప్రయాణాలు, పనులు, ప్లాన్‌ల గురించి Habit తో మాట్లాడండి — అవే ఇక్కడికి వస్తాయి."), 13f, Ui.MUTED))
            pick.forEach { e ->
                val card = ui.card()
                val k = e.optString("kind").ifBlank { "other" }
                val icon = when (k) {
                    "work" -> "🏛️"
                    "health" -> "🏥"
                    "travel" -> "🏖️"
                    "family" -> "👪"
                    "money" -> "💰"
                    "study" -> "📚"
                    "home" -> "🏠"
                    "social" -> "🎉"
                    else -> "📌"
                }
                val dateStr = e.optString("date")
                val relDate = relativeDate(dateStr)
                val title = e.optString("title").ifBlank { "—" }
                val photosCount = LifeBook.photos(m, e.optString("id")).size

                val topRow = LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = android.view.Gravity.CENTER_VERTICAL
                    addView(ui.text("$icon ", 16f), LinearLayout.LayoutParams(-2, -2))
                    addView(ui.text(title, 15f, Ui.INK, bold = true).apply {
                        maxLines = 2
                        ellipsize = android.text.TextUtils.TruncateAt.END
                    }, LinearLayout.LayoutParams(0, -2, 1f))
                    if (photosCount > 0) {
                        addView(ui.text("🖼 $photosCount", 12f, Ui.MUTED).apply {
                            setPadding(dp(6), dp(2), dp(6), dp(2))
                            background = ui.round(Ui.SURFACE_ALT, 8, Ui.LINE)
                        }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(6) })
                    }
                }
                card.addView(topRow)

                val metaRow = LinearLayout(m).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = android.view.Gravity.CENTER_VERTICAL
                    setPadding(0, dp(4), 0, dp(4))
                    addView(ui.text("📅 $dateStr ($relDate)", 12.5f, Ui.MUTED), LinearLayout.LayoutParams(0, -2, 1f))
                    val kName = kindName(k)
                    if (kName.isNotBlank()) {
                        addView(ui.text(kName, 12f, Ui.TEAL_DARK).apply {
                            setPadding(dp(8), dp(2), dp(8), dp(2))
                            background = ui.round(Ui.TEAL_SOFT, 10, null)
                        }, LinearLayout.LayoutParams(-2, -2))
                    }
                }
                card.addView(metaRow)

                listOf("where" to "📍 ", "who" to "👥 ", "what" to "").forEach { (field, prefix) ->
                    val valStr = e.optString(field)
                    if (valStr.isNotBlank()) {
                        card.addView(ui.text("$prefix$valStr", 13.5f, Ui.INK).apply {
                            setPadding(0, dp(2), 0, dp(2))
                        })
                    }
                }

                val whyStr = e.optString("why")
                val nextStr = e.optString("next")
                if (whyStr.isNotBlank() || nextStr.isNotBlank()) {
                    val drawerContainer = LinearLayout(m).apply {
                        orientation = LinearLayout.VERTICAL
                        visibility = View.GONE
                        setPadding(0, dp(6), 0, dp(2))
                        if (whyStr.isNotBlank()) {
                            addView(ui.text(t("💡 Why: ", "💡 ఎందుకు: ") + whyStr, 13f, Ui.MUTED).apply {
                                setPadding(0, dp(2), 0, dp(2))
                            })
                        }
                        if (nextStr.isNotBlank()) {
                            addView(ui.text(t("➡️ Next: ", "➡️ తర్వాత: ") + nextStr, 13f, Ui.TEAL_DARK).apply {
                                setPadding(0, dp(2), 0, dp(2))
                            })
                        }
                    }

                    val toggleBtn = ui.button(t("▼ View Why & Next", "▼ ఎందుకు & తదుపరి చూడండి"), "ghost") {
                        val expanded = drawerContainer.visibility == View.VISIBLE
                        drawerContainer.visibility = if (expanded) View.GONE else View.VISIBLE
                        (it as? android.widget.Button)?.text = if (expanded) t("▼ View Why & Next", "▼ ఎందుకు & తదుపరి చూడండి") else t("▲ Hide Why & Next", "▲ దాచు")
                    }
                    card.addView(toggleBtn, lp(6))
                    card.addView(drawerContainer)
                }

                card.setOnClickListener { edit(e) }
                list.addView(card, lp(8))
            }
        }
        search.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(x: android.text.Editable?) { find = x?.toString().orEmpty(); show() }
            override fun beforeTextChanged(x: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(x: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        box.addView(list, lp(8)); show()
        box.addView(ui.row(
            ui.button(t("➕ Add an event", "➕ సంఘటన జోడించు")) { edit(JSONObject().put("date", java.time.LocalDate.now().toString())) },
            ui.button(t("📖 Year book (PDF)", "📖 ఏడాది పుస్తకం (PDF)")) { yearBook(evs) }), lp(10))
        return box
    }

    private fun lp(top: Int) = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) }

    private fun unlock() {
        val te = store.lang != "en"
        val b = android.hardware.biometrics.BiometricPrompt.Builder(m).setTitle(if (te) "కాలక్రమం తెరవండి" else "Open your timeline")
            .setSubtitle(if (te) "వేలిముద్ర లేదా ఫోన్ లాక్" else "Use your fingerprint or phone lock")
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG or android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL)
        else @Suppress("DEPRECATION") b.setDeviceCredentialAllowed(true)
        try {
            b.build().authenticate(android.os.CancellationSignal(), m.mainExecutor, object : android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: android.hardware.biometrics.BiometricPrompt.AuthenticationResult?) { open = true; m.render() }
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) { m.toast(errString?.toString() ?: "") }
            })
        } catch (e: Exception) { open = true; m.render() }
    }

    /** one event: correct it by hand, its kind, its photos (chosen ones, and the phone's pictures of that day) */
    private fun edit(e: JSONObject) {
        val col = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(8), dp(18), dp(8)) }
        val fields = listOf("date" to t("Date (YYYY-MM-DD)", "తేదీ (YYYY-MM-DD)"), "title" to t("What (a few words)", "ఏమిటి (కొన్ని మాటల్లో)"), "where" to t("Where", "ఎక్కడ"),
            "who" to t("Who was there", "ఎవరితో"), "what" to t("What happened", "ఏం జరిగింది"), "why" to t("Why", "ఎందుకు"), "next" to t("What next / left to do", "తర్వాత ఏం చేయాలి"))
        val boxes = fields.map { (k, h) -> k to ui.input(h, e.optString(k), multi = k in setOf("what", "why", "next")).also { col.addView(ui.text(h, 12f, Ui.MUTED), lp(8)); col.addView(it) } }
        var k = e.optString("kind").ifBlank { "other" }
        val kinds = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
        fun paintKinds() { kinds.removeAllViews(); LifeBook.KINDS.forEach { (id, _) -> kinds.addView(ui.button(kindName(id), if (k == id) "primary" else "ghost") { k = id; paintKinds() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(6) }) } }
        paintKinds()
        col.addView(HorizontalScrollView(m).apply { addView(kinds) }, lp(10))
        val id = e.optString("id")
        if (id.isNotBlank()) {
            val mine = LifeBook.photos(m, id)
            if (mine.isNotEmpty()) col.addView(strip(mine.map { f -> { iv: ImageView -> iv.setImageBitmap(BitmapFactory.decodeFile(f.absolutePath, BitmapFactory.Options().apply { inSampleSize = 4 })) } }, null), lp(10))
            col.addView(ui.button(t("📷 Add photos", "📷 ఫోటోలు జోడించు")) { photoFor = id; pickPhotos() }, lp(8))
            val day = LifeBook.dayPhotos(m, e.optString("date"))
            if (day.isNotEmpty()) {
                col.addView(ui.text(t("Pictures the phone took that day — tap one to keep it with this event", "ఆ రోజు ఫోన్‌లో తీసిన ఫోటోలు — ఈ సంఘటనతో దాచాలంటే తాకండి"), 12f, Ui.MUTED), lp(10))
                col.addView(strip(day.map { u -> { iv: ImageView -> try { if (Build.VERSION.SDK_INT >= 29) iv.setImageBitmap(m.contentResolver.loadThumbnail(u, android.util.Size(300, 300), null)) } catch (x: Exception) { } } })
                    { i -> Thread { val ok = LifeBook.addPhoto(m, id, day[i]); m.runOnUiThread { m.toast(if (ok) t("Kept with the event ✓", "సంఘటనతో దాచాను ✓") else t("Couldn't keep it", "దాచలేకపోయాను")) } }.start() }, lp(6))
            }
        }
        val d = AlertDialog.Builder(m).setView(ScrollView(m).apply { addView(col) })
            .setPositiveButton(t("Save", "సేవ్")) { _, _ ->
                boxes.forEach { (key, b) -> e.put(key, b.text.toString().trim()) }; e.put("kind", k)
                if (e.optString("title").isNotBlank()) { LifeBook.update(m, e); m.render() }
            }
            .setNegativeButton(t("Close", "మూసివేయి"), null)
        if (id.isNotBlank()) d.setNeutralButton(t("🗑 Forget", "🗑 మర్చిపో")) { _, _ ->
            AlertDialog.Builder(m).setMessage(t("Forget this event and its photos?", "ఈ సంఘటన, దాని ఫోటోలు మర్చిపోవాలా?"))
                .setPositiveButton(t("Forget", "మర్చిపో")) { _, _ -> LifeBook.forget(m, e); m.render() }.setNegativeButton(t("No", "వద్దు"), null).show()
        }
        d.show()
    }

    private fun strip(items: List<(ImageView) -> Unit>, tap: ((Int) -> Unit)?): View {
        val row = LinearLayout(m).apply { orientation = LinearLayout.HORIZONTAL }
        items.forEachIndexed { i, load ->
            val iv = ImageView(m).apply { scaleType = ImageView.ScaleType.CENTER_CROP; if (tap != null) setOnClickListener { tap(i) } }
            row.addView(iv, LinearLayout.LayoutParams(dp(88), dp(88)).apply { marginEnd = dp(6) })
            Thread { m.runOnUiThread { try { load(iv) } catch (x: Exception) { } } }.start()
        }
        return HorizontalScrollView(m).apply { addView(row) }
    }

    private fun pickPhotos() {
        m.leavingForSystemScreen = true
        val i = if (Build.VERSION.SDK_INT >= 33) Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*").putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, 20)
            else Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        try { m.startActivityForResult(i, MainActivity.REQ_LIFE_PHOTOS) } catch (e: Exception) { m.leavingForSystemScreen = false; m.toast(t("Couldn't open your photos.", "ఫోటోలు తెరవలేకపోయాను.")) }
    }

    /** the photos they chose (from MainActivity.onActivityResult) */
    fun onPhotos(data: Intent?) {
        val id = photoFor; if (id.isBlank() || data == null) return
        val uris = ArrayList<android.net.Uri>()
        data.clipData?.let { c -> for (i in 0 until c.itemCount) uris.add(c.getItemAt(i).uri) } ?: data.data?.let { uris.add(it) }
        Thread { val n = uris.count { LifeBook.addPhoto(m, id, it) }; m.runOnUiThread { m.toast(t("$n photo(s) kept with the event ✓", "$n ఫోటో(లు) సంఘటనతో దాచాను ✓")); m.render() } }.start()
    }

    private fun yearBook(evs: List<JSONObject>) {
        val years = evs.mapNotNull { it.optString("date").take(4).toIntOrNull() }.distinct().sortedDescending()
        if (years.isEmpty()) { m.toast(t("No dated events yet.", "తేదీ ఉన్న సంఘటనలు ఇంకా లేవు.")); return }
        AlertDialog.Builder(m).setTitle(t("Which year?", "ఏ సంవత్సరం?")).setItems(years.map { it.toString() }.toTypedArray()) { _, w ->
            m.toast(t("Making the book…", "పుస్తకం తయారవుతోంది…"))
            Thread {
                val f = LifeBook.yearBook(m, years[w], store.lang != "en")
                m.runOnUiThread {
                    if (f == null) m.toast(t("Couldn't make it now.", "ఇప్పుడు తయారు చేయలేకపోయాను."))
                    else try {
                        val u = ShareFiles.uri(m, f.name)
                        m.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), t("Open or share the book", "పుస్తకం తెరవండి / పంపండి")))
                    } catch (e: Exception) { m.toast(t("Couldn't open it.", "తెరవలేకపోయాను.")) }
                }
            }.start()
        }.show()
    }
}
