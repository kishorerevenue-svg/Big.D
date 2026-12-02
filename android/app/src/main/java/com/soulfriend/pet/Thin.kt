package com.soulfriend.pet

import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The calm, thin style used across the app (Program, Files…): thin outlined rows with one line of name, a tiny ?
 * (hold it: the explanation flashes up; let go: it's gone), a ⋮ menu for actions like adding a file, and windows
 * that slide open like a curtain (⌄ open · — minimise) and remember how you left them.
 */
class Thin(private val m: MainActivity) {
    private val ui get() = m.ui
    private val db get() = ChatDb.get(m)

    /** ⋮ : a small menu of actions (add a file, open on the web…). */
    private fun dots(menu: List<Pair<String, () -> Unit>>): View = ui.text("⋮", 18f, Ui.MUTED, bold = true).apply {
        gravity = Gravity.CENTER; contentDescription = "More"
        setOnClickListener { v ->
            val pm = android.widget.PopupMenu(m, v)
            menu.forEachIndexed { i, (label, _) -> pm.menu.add(0, i, i, label) }
            pm.setOnMenuItemClickListener { item -> menu.getOrNull(item.itemId)?.second?.invoke(); true }
            pm.show()
        }
    }

    /** The row itself: icon + name (one line), a small note, the tiny ?, and the action mark. */
    private fun bar(icon: String, title: String, note: String, help: String, mark: TextView, menu: List<Pair<String, () -> Unit>> = emptyList()): LinearLayout = LinearLayout(m).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; minimumHeight = m.dp(44)
        addView(ui.text("$icon  $title", 14.5f, Ui.INK).apply { typeface = Fonts.semi(m); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }, LinearLayout.LayoutParams(0, -2, 1f))
        if (note.isNotBlank()) addView(ui.text(note, 12f, if (note == "●") 0xFF22C55E.toInt() else Ui.MUTED), LinearLayout.LayoutParams(-2, -2).apply { marginEnd = m.dp(8) })
        if (help.isNotBlank()) addView(helpDot(help), LinearLayout.LayoutParams(m.dp(20), m.dp(20)).apply { marginEnd = m.dp(6) })
        if (menu.isNotEmpty()) addView(dots(menu), LinearLayout.LayoutParams(m.dp(28), m.dp(28)).apply { marginEnd = m.dp(2) })
        addView(mark, LinearLayout.LayoutParams(m.dp(26), m.dp(26)))
    }

    private fun mark(s: String) = ui.text(s, 15f, Ui.MUTED, bold = true).apply { gravity = Gravity.CENTER }

    /** A thin outlined row that does one thing when tapped (› opens a page). */
    fun row(icon: String, title: String, note: String, help: String, sign: String, menu: List<Pair<String, () -> Unit>> = emptyList(), onTap: () -> Unit): View =
        bar(icon, title, note, help, mark(sign), menu).apply {
            background = ui.round(android.graphics.Color.TRANSPARENT, 14, Ui.LINE); setPadding(m.dp(14), m.dp(2), m.dp(10), m.dp(2))
            setOnClickListener { onTap() }
        }

    /** The tiny ?: hold it and a little box flashes up with the explanation; let go and it's gone. */
    @android.annotation.SuppressLint("ClickableViewAccessibility")
    fun helpDot(help: String): View = ui.text("?", 11f, Ui.MUTED, bold = true).apply {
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
    fun window(key: String, icon: String, title: String, note: String, help: String, menu: List<Pair<String, () -> Unit>> = emptyList(), fill: (LinearLayout) -> Unit): View = LinearLayout(m).apply {
        orientation = LinearLayout.VERTICAL
        background = ui.round(android.graphics.Color.TRANSPARENT, 14, Ui.LINE); setPadding(m.dp(14), m.dp(2), m.dp(10), m.dp(2))
        var open = db.kv("set:win:$key") == "1"
        val body = LinearLayout(m).apply { orientation = LinearLayout.VERTICAL; visibility = if (open) View.VISIBLE else View.GONE; setPadding(0, 0, m.dp(4), m.dp(10)) }
        var filled = false
        fun fillOnce() { if (!filled) { filled = true; fill(body) } }
        if (open) fillOnce()
        val mk = mark(if (open) "—" else "⌄")
        addView(bar(icon, title, note, help, mk, menu).apply {
            setOnClickListener {
                open = !open
                db.setKv("set:win:$key", if (open) "1" else "0")
                mk.text = if (open) "—" else "⌄"
                if (open) fillOnce()
                curtain(body, open)
            }
        })
        addView(body, LinearLayout.LayoutParams(-1, -2))
    }

    /** Opens (slides down, fading in) or closes (rolls up) a window's body. */
    fun curtain(body: View, open: Boolean) {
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

}
