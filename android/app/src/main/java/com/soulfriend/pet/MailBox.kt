package com.soulfriend.pet

import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.text.InputType
import android.view.View
import android.widget.LinearLayout
import android.widget.ScrollView
import org.json.JSONObject

/**
 * ✉️ E-mail part 2 (24 Dec): the "Connect e-mail" screen (Settings) and the "📧 E-mail" button of the letter page and the
 * office page. The server (mail.js) does the work: it writes the mail, and sends it ONLY when the person taps "Yes, send" on
 * the mail they see (one tap = one mail). The address comes only from what they type here. The app keeps no password.
 */
object MailBox {
    private fun tt(m: MainActivity, en: String, te: String) = if (m.store.lang == "te") te else en
    private fun body(m: MainActivity) = JSONObject().put("lang", if (m.store.lang == "te") "te" else "en")
    private fun later(m: MainActivity, work: () -> Net.Reply, done: (Net.Reply) -> Unit) = Thread { val r = work(); m.runOnUiThread { done(r) } }.start()
    private fun LinearLayout.put(m: MainActivity, v: View, top: Int = 10) = addView(v, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m.dp(top) })
    private fun wrap(m: MainActivity, inner: LinearLayout) = ScrollView(m).apply { setPadding(m.dp(20), m.dp(8), m.dp(20), m.dp(4)); addView(inner) }

    /** Settings › "✉️ Your e-mail": connected or not, what Habit may do, Connect / Remove. */
    fun settingsSection(m: MainActivity): LinearLayout = m.ui.section("✉️ " + tt(m, "Your e-mail", "మీ ఇమెయిల్"),
        tt(m, "Habit can read your mails and send mails for you, only with your own login and your yes before every mail. Your password stays with your mail company: you give an \"app password\".",
            "మీ సొంత లాగిన్‌తో, ప్రతి మెయిల్‌కి ముందు మీ \"అవును\"తోనే Habit మెయిల్స్ చదువుతుంది, పంపుతుంది. మీ అసలు పాస్‌వర్డ్ ఇవ్వనక్కర్లేదు: \"యాప్ పాస్‌వర్డ్\" చాలు.")).apply {
        val sec = this
        val line = m.ui.text(tt(m, "Checking…", "చూస్తున్నాను…"), 13.5f, Ui.MUTED)
        val buttons = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL }
        sec.put(m, line, 6); sec.put(m, buttons, 6)
        fun fill() {
            later(m, { Net.post(m.store, "/api/mail/me", body(m), timeoutMs = 20_000) }) { r ->
                buttons.removeAllViews()
                if (!r.ok) { line.text = r.error(tt(m, "Couldn't check now. Check the internet.", "ఇప్పుడు చూడలేకపోయాను. ఇంటర్నెట్ చూడండి.")); line.setTextColor(Ui.MUTED); return@later }
                val j = r.json
                if (j.optBoolean("connected")) {
                    val can = listOfNotNull(if (j.optBoolean("read")) tt(m, "read", "చదవడం") else null, if (j.optBoolean("send")) tt(m, "send (after your yes)", "పంపడం (మీ అవును తర్వాత)") else null).joinToString(", ")
                    line.text = "✅ " + j.optString("email") + "\n" + tt(m, "Habit may: ", "Habit చేయగలిగేది: ") + can +
                        (if (j.optBoolean("send")) "\n" + tt(m, "Sent today: ", "ఈరోజు పంపినవి: ") + j.optInt("sentToday") + " / " + j.optInt("limit", 20) else "")
                    line.setTextColor(Ui.INK)
                    buttons.addView(m.ui.row(m.ui.button("🔁 " + tt(m, "Connect again", "మళ్ళీ కలపండి"), "soft") { connect(m) { fill() } },
                        m.ui.button("🗑 " + tt(m, "Remove", "తీసెయ్యి"), "danger") { disconnect(m) { fill() } }, gap = 6))
                } else {
                    line.text = tt(m, "Not connected. Connect once; then say to the pet \"any new mails?\", or tap 📧 on a letter.",
                        "ఇంకా కలపలేదు. ఒక్కసారి కలపండి; తర్వాత పెట్‌తో \"కొత్త మెయిల్స్ వచ్చాయా?\" అనండి, లేదా లేఖ దగ్గర 📧 నొక్కండి.")
                    line.setTextColor(Ui.MUTED)
                    buttons.addView(m.ui.row(m.ui.button("✉️ " + tt(m, "Connect e-mail", "మెయిల్ కలపండి"), "primary") { connect(m) { fill() } }))
                }
            }
        }
        fill()
    }

    /** A one-time code from the server, and the page bigdai.tech/mail opened in the browser (the person types their app password THERE). */
    fun connect(m: MainActivity, after: (() -> Unit)? = null) {
        m.toast(tt(m, "Getting your code…", "మీ కోడ్ తెస్తున్నాను…"))
        later(m, { Net.post(m.store, "/api/mail/code", body(m), timeoutMs = 20_000) }) { r ->
            if (!r.ok || r.json.optString("link").isBlank()) { m.toast(r.error(tt(m, "Couldn't get a code now. Try again.", "ఇప్పుడు కోడ్ రాలేదు. మళ్ళీ ప్రయత్నించండి."))); return@later }
            val link = r.json.optString("link"); val code = r.json.optString("code")
            val inner = LinearLayout(m).apply {
                orientation = LinearLayout.VERTICAL
                put(m, m.ui.text(tt(m, "Your code", "మీ కోడ్") + ": " + code.take(4) + "-" + code.drop(4), 20f, Ui.TEAL_DARK, bold = true), 4)
                put(m, m.ui.text(r.json.optString("steps"), 13.5f, Ui.INK), 10)
                put(m, m.ui.text(tt(m, "After it says ✅ on that page, come back here.", "ఆ పేజీలో ✅ వచ్చాక ఇక్కడికి తిరిగి రండి."), 12.5f, Ui.MUTED), 10)
            }
            AlertDialog.Builder(m).setTitle("✉️ " + tt(m, "Connect your e-mail", "మీ ఇమెయిల్ కలపండి")).setView(wrap(m, inner))
                .setPositiveButton("🌐 " + tt(m, "Open the page", "పేజీ తెరవండి")) { _, _ ->
                    m.leavingForSystemScreen = true
                    try { m.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link))) } catch (e: Exception) { m.toast(tt(m, "Open Chrome and go to: ", "Chrome తెరిచి ఇది తెరవండి: ") + link) }
                }
                .setNegativeButton(tt(m, "Close", "మూసివేయి")) { _, _ -> }
                .setOnDismissListener { after?.invoke() }.show()
        }
    }

    fun disconnect(m: MainActivity, after: (() -> Unit)? = null) {
        AlertDialog.Builder(m).setMessage(tt(m, "Remove your e-mail login from Habit? Habit can't read or send your mails after this.", "మీ మెయిల్ లాగిన్‌ని Habit నుండి తీసేయాలా? తర్వాత Habit మీ మెయిల్స్ చదవదు, పంపదు."))
            .setPositiveButton(tt(m, "Remove", "తీసెయ్యి")) { _, _ ->
                later(m, { Net.post(m.store, "/api/mail/disconnect", body(m), timeoutMs = 20_000) }) { r ->
                    m.toast(if (r.ok) tt(m, "Removed ✅ You can also delete the app password in your Google account.", "తీసేశాను ✅ మీ Google ఖాతాలో ఆ యాప్ పాస్‌వర్డ్‌ని కూడా తీసేయవచ్చు.") else r.error("Couldn't remove it now. Try again."))
                    after?.invoke()
                }
            }.setNegativeButton(tt(m, "Cancel", "వద్దు"), null).show()
    }

    /**
     * "📧 E-mail" for a file Habit made ([url] = its link on the server). [remake] makes the file again when the server no
     * longer has it (files are kept 24 hours) and gives the new link (or null); [share] is the old way: send it yourself.
     */
    fun sendFile(m: MainActivity, url: String, name: String, title: String, remake: ((ok: (String?) -> Unit) -> Unit)? = null, share: (() -> Unit)? = null) {
        val to = m.ui.input(tt(m, "To: their e-mail, e.g. tahsildar@gmail.com", "ఎవరికి: వారి ఇమెయిల్, ఉదా: tahsildar@gmail.com"), "")
        to.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        val note = m.ui.input(tt(m, "What to say (you may leave it empty)", "ఏం రాయాలి (ఖాళీగా వదిలేయవచ్చు)"), "", multi = true)
        val inner = LinearLayout(m).apply {
            orientation = LinearLayout.VERTICAL
            put(m, m.ui.text("📎 $name", 14f, Ui.INK, bold = true), 4)
            put(m, to, 10); put(m, note, 8)
            put(m, m.ui.text(tt(m, "Habit writes the mail and shows it to you. Nothing is sent before you tap \"Yes, send\".", "Habit మెయిల్ రాసి మీకు చూపిస్తుంది. మీరు \"అవును, పంపు\" నొక్కే వరకు ఏదీ పంపదు."), 12.5f, Ui.MUTED), 8)
        }
        AlertDialog.Builder(m).setTitle("📧 " + tt(m, "Send by e-mail", "ఇమెయిల్‌లో పంపండి")).setView(wrap(m, inner))
            .setPositiveButton(tt(m, "✍️ Write the mail", "✍️ మెయిల్ రాయి")) { _, _ -> draft(m, url, name, title, to.text.toString(), note.text.toString(), remake, share, true) }
            .setNegativeButton(tt(m, "Cancel", "వద్దు"), null).show()
    }

    private fun draft(m: MainActivity, url: String, name: String, title: String, to: String, note: String, remake: ((ok: (String?) -> Unit) -> Unit)?, share: (() -> Unit)?, first: Boolean) {
        if (to.isBlank()) { m.toast(tt(m, "Write their e-mail address.", "వారి ఇమెయిల్ అడ్రస్ రాయండి.")); return }
        m.toast(tt(m, "Writing the mail…", "మెయిల్ రాస్తున్నాను…"))
        val b = body(m).put("url", url).put("name", name).put("title", title).put("to", to).put("note", note)
        later(m, { Net.post(m.store, "/api/mail/draft", b, timeoutMs = 60_000) }) { r ->
            // the server keeps files for 24 hours: an old letter is made again from its text, once
            if (r.code == 410 && first && remake != null) { remake { nu -> if (nu != null) draft(m, nu, name, title, to, note, null, share, false) else m.toast(tt(m, "Couldn't make the file again. Check the internet.", "ఫైల్ మళ్ళీ చేయలేకపోయాను. ఇంటర్నెట్ చూడండి.")) }; return@later }
            if (!r.ok) {
                if (r.json.optBoolean("needProfile")) AlertDialog.Builder(m).setMessage(r.error("")).setPositiveButton("OK", null).show() else m.toast(r.error(tt(m, "Couldn't write the mail now. Try again.", "ఇప్పుడు మెయిల్ రాయలేకపోయాను. మళ్ళీ ప్రయత్నించండి.")))
                return@later
            }
            show(m, r.json, share)
        }
    }

    /** The mail as it will go: To, subject, the words (all can be changed here), the file; "Yes, send" sends only this one. */
    private fun show(m: MainActivity, d: JSONObject, share: (() -> Unit)?) {
        val toList = d.optJSONArray("to"); val toText = (0 until (toList?.length() ?: 0)).joinToString(", ") { toList!!.optString(it) }
        val to = m.ui.input(tt(m, "To", "ఎవరికి"), toText).apply { inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS }
        val subject = m.ui.input(tt(m, "Subject", "విషయం"), d.optString("subject"))
        val words = m.ui.input(tt(m, "The mail", "మెయిల్"), d.optString("body"), multi = true).apply { maxLines = 14 }
        val check = d.optJSONArray("check")
        val canSend = d.optBoolean("canSend"); val connected = d.optBoolean("connected")
        val inner = LinearLayout(m).apply {
            orientation = LinearLayout.VERTICAL
            if (connected) put(m, m.ui.text(tt(m, "From: ", "నుండి: ") + d.optString("email"), 12.5f, Ui.MUTED), 2)
            put(m, m.ui.label(tt(m, "To", "ఎవరికి")), 8); put(m, to, 4)
            put(m, m.ui.label(tt(m, "Subject", "విషయం")), 10); put(m, subject, 4)
            put(m, m.ui.label(tt(m, "The mail", "మెయిల్")), 10); put(m, words, 4)
            put(m, m.ui.text("📎 " + d.optString("file"), 14f, Ui.INK, bold = true), 10)
            if (check != null && check.length() > 0) put(m, m.ui.text("⚠️ " + tt(m, "You didn't give these numbers, check them: ", "ఈ సంఖ్యలు మీరు చెప్పలేదు, సరిచూడండి: ") +
                (0 until check.length()).joinToString(", ") { check.optString(it) }, 13f, Ui.DANGER), 10)
            put(m, m.ui.text(d.optString("ask"), 13f, if (canSend) Ui.TEAL_DARK else Ui.MUTED, bold = canSend), 12)
        }
        val dlg = AlertDialog.Builder(m).setTitle(if (canSend) "✉️ " + tt(m, "Check before sending", "పంపే ముందు చూడండి") else "✉️ " + tt(m, "Your mail", "మీ మెయిల్")).setView(wrap(m, inner))
        if (canSend) dlg.setPositiveButton("✅ " + tt(m, "Yes, send", "అవును, పంపు")) { _, _ ->
            val b = body(m).put("id", d.optString("id")).put("yes", true).put("to", to.text.toString()).put("subject", subject.text.toString()).put("body", words.text.toString())
            m.toast(tt(m, "Sending…", "పంపుతున్నాను…"))
            later(m, { Net.post(m.store, "/api/mail/send", b, timeoutMs = 60_000) }) { r ->
                AlertDialog.Builder(m).setMessage(if (r.ok) r.json.optString("reply") else "⚠️ " + r.error(tt(m, "Couldn't send now. Try again.", "ఇప్పుడు పంపలేకపోయాను. మళ్ళీ ప్రయత్నించండి.")))
                    .setPositiveButton("OK", null).apply { if (!r.ok && r.json.optBoolean("needConnect")) setNeutralButton("✉️ " + tt(m, "Connect e-mail", "మెయిల్ కలపండి")) { _, _ -> connect(m) } }.show()
            }
        } else {
            if (share != null) dlg.setPositiveButton("📤 Share") { _, _ -> share() }
            dlg.setNeutralButton("✉️ " + tt(m, "Connect e-mail", "మెయిల్ కలపండి")) { _, _ -> connect(m) }
        }
        dlg.setNegativeButton(tt(m, "Cancel", "వద్దు"), null).show()
    }
}
