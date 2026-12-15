package com.soulfriend.pet

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Habit AI's pages (outside the chats): the colours come from [AppLook] (the colour the user chose), white cards,
 * Plus Jakarta Sans letters. The old names (TEAL, SUN…) stay so every page follows the chosen colour.
 */
class Ui(private val ctx: Context) {
    companion object {
        val BG get() = AppLook.BG
        val SURFACE get() = AppLook.CARD
        val INK get() = AppLook.TXT
        val MUTED get() = AppLook.SUB
        /** The main colour (buttons, chosen chips). */
        val TEAL get() = AppLook.PRIMARY
        /** The main colour as words. */
        val TEAL_DARK get() = AppLook.PRIMARY_TXT
        val TEAL_SOFT get() = AppLook.SOFT
        /** The second colour (the "sun" button, highlights). */
        val SUN get() = AppLook.ACCENT
        val SUN_SOFT get() = AppLook.ACCENT_SOFT
        val LINE get() = AppLook.LINE
        val DANGER get() = AppLook.DANGER
        val DANGER_SOFT get() = AppLook.DANGER_SOFT
        val GOOD get() = AppLook.GOOD
        /** Words on the main colour. */
        val ON_TEAL get() = AppLook.ON_PRIMARY
        /** Text boxes. */
        val FIELD get() = AppLook.FIELD
    }

    init { AppLook.refresh(ctx) }

    fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), ctx.resources.displayMetrics).toInt()
    fun dpf(v: Int) = dp(v).toFloat()

    fun round(color: Int, radius: Int, stroke: Int? = null) = GradientDrawable().apply {
        setColor(color); cornerRadius = dpf(radius); if (stroke != null) setStroke(dp(1), stroke)
    }

    fun text(s: String, size: Float = 15f, color: Int = INK, bold: Boolean = false) = TextView(ctx).apply {
        text = s; textSize = size; setTextColor(color); setLineSpacing(0f, 1.18f)
        typeface = if (bold) Fonts.bold(ctx) else Fonts.regular(ctx)
    }

    fun title(s: String) = text(s, 24f, INK, bold = true).apply { letterSpacing = -0.01f }
    fun label(s: String) = text(s.uppercase(), 11.5f, MUTED, bold = true).apply { letterSpacing = 0.08f }

    /** kind: "primary" (teal), "sun" (yellow), "soft" (light teal), "ghost" (outline), "danger" */
    fun button(label: String, kind: String = "soft", onClick: () -> Unit) = Button(ctx).apply {
        text = label; isAllCaps = false; textSize = 14.5f; stateListAnimator = null
        minHeight = 0; minimumHeight = 0; minWidth = 0; minimumWidth = 0
        typeface = Fonts.semi(ctx)
        setPadding(dp(16), dp(10), dp(16), dp(10))
        val (bg, fg, line) = when (kind) {
            "primary" -> Triple(TEAL, ON_TEAL, null)
            "sun" -> Triple(SUN, Color.parseColor("#1A1C24"), null)
            "ghost" -> Triple(SURFACE, TEAL_DARK, LINE)
            "danger" -> Triple(DANGER_SOFT, DANGER, null)
            else -> Triple(TEAL_SOFT, TEAL_DARK, null)
        }
        background = round(bg, 24, line); setTextColor(fg)
        setOnClickListener { onClick() }
    }

    fun card(color: Int = SURFACE): LinearLayout = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(16), dp(16), dp(16))
        background = round(color, 20, if (color == SURFACE) LINE else null)
    }

    /** A box with its name; the explanation (if any) sits in a tiny ? beside the name (hold it to read). */
    fun section(title: String, subtitle: String? = null): LinearLayout = card().apply {
        if (subtitle.isNullOrBlank()) addView(text(title, 17f, INK, bold = true))
        else addView(LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            addView(text(title, 17f, INK, bold = true), LinearLayout.LayoutParams(0, -2, 1f))
            addView(help(subtitle), LinearLayout.LayoutParams(dp(22), dp(22)).apply { marginStart = dp(8) })
        })
    }

    /** The tiny ?: hold it and a little box flashes up with the explanation; let go and it's gone. A tap shows it for 3 seconds. */
    @android.annotation.SuppressLint("ClickableViewAccessibility")
    fun help(explain: String): View = text("?", 11f, MUTED, bold = true).apply {
        gravity = Gravity.CENTER; background = round(Color.TRANSPARENT, 11, LINE); includeFontPadding = false
        contentDescription = explain
        var pop: android.widget.PopupWindow? = null
        fun hide() { try { pop?.dismiss() } catch (x: Exception) { }; pop = null }
        fun show(v: View) {
            hide()
            val tip = text(explain, 13f, INK).apply {
                setPadding(dp(12), dp(9), dp(12), dp(9)); background = round(SURFACE, 12, LINE); elevation = dp(6).toFloat()
                alpha = 0f; scaleX = 0.9f; scaleY = 0.9f
            }
            pop = android.widget.PopupWindow(tip, dp(250), LinearLayout.LayoutParams.WRAP_CONTENT, false).apply {
                elevation = dp(6).toFloat(); isTouchable = false
                showAsDropDown(v, -dp(228), dp(6))
            }
            tip.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(140).start()
        }
        var downAt = 0L
        setOnTouchListener { v, e ->
            when (e.actionMasked) {
                android.view.MotionEvent.ACTION_DOWN -> { downAt = e.eventTime; show(v); v.parent?.requestDisallowInterceptTouchEvent(true); true }
                android.view.MotionEvent.ACTION_UP -> {
                    if (e.eventTime - downAt < 250) { val p0 = pop; v.postDelayed({ if (pop === p0) hide() }, 3000) } else hide()   // a quick tap: show it a little while
                    true
                }
                android.view.MotionEvent.ACTION_CANCEL -> { hide(); true }
                else -> true
            }
        }
    }

    fun row(vararg views: View, gap: Int = 8) = LinearLayout(ctx).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        views.forEachIndexed { i, v -> addView(v, LinearLayout.LayoutParams(-2, -2).apply { if (i > 0) marginStart = dp(gap) }) }
    }

    /** A row with text on the left (taking the space) and [end] on the right. */
    fun line(main: View, end: View?) = LinearLayout(ctx).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        addView(main, LinearLayout.LayoutParams(0, -2, 1f))
        if (end != null) addView(end, LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(8) })
    }

    fun stack(vararg views: View) = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL; views.forEach { addView(it) }
    }

    fun input(hint: String, value: String = "", multi: Boolean = false, number: Boolean = false) = EditText(ctx).apply {
        this.hint = hint; setText(value); textSize = 15f; setTextColor(INK); setHintTextColor(MUTED)
        background = round(FIELD, 14, LINE)
        setPadding(dp(14), dp(12), dp(14), dp(12))
        inputType = when {
            number -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            multi -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            else -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        }
        if (multi) { setSingleLine(false); maxLines = 6; minLines = 2 } else setSingleLine()
        if (!number) Dictate.attach(this, MUTED)   // 🎤 every text box in the app: speak instead of typing
    }

    fun check(label: String, on: Boolean, change: (Boolean) -> Unit) = CheckBox(ctx).apply {
        text = label; isChecked = on; textSize = 15f; setTextColor(INK)
        buttonTintList = android.content.res.ColorStateList.valueOf(TEAL)
        setOnCheckedChangeListener { _, c -> change(c) }
    }

    fun chip(label: String, selected: Boolean, onClick: () -> Unit) = TextView(ctx).apply {
        text = label; textSize = 14f; gravity = Gravity.CENTER
        setPadding(dp(14), dp(8), dp(14), dp(8))
        setTextColor(if (selected) ON_TEAL else TEAL_DARK)
        background = round(if (selected) TEAL else TEAL_SOFT, 18)
        setOnClickListener { onClick() }
    }

    fun divider() = View(ctx).apply { setBackgroundColor(LINE) }

    fun LinearLayout.put(v: View, top: Int = 10) = addView(v, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) })
}
