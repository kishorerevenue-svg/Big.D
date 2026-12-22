package com.soulfriend.pet

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.widget.GridLayout
import android.widget.LinearLayout
import android.widget.TextView

/**
 * TEST BUILDS ONLY (src/debug): every pet with the new faces (calm, namaste, sorry, curious, determined, relieved,
 * storyteller), so the CI's screenshots show how they look:
 *   adb shell am start -n <app>/com.soulfriend.pet.FacesDemoActivity --ei part 1|2
 */
class FacesDemoActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val kinds = PuppyView.Kind.values().toList().let { if (intent.getIntExtra("part", 1) == 2) it.drop(6) else it.take(6) }
        val moods = listOf(PuppyView.Mood.CALM, PuppyView.Mood.NAMASTE, PuppyView.Mood.SORRY, PuppyView.Mood.CURIOUS,
            PuppyView.Mood.DETERMINED, PuppyView.Mood.RELIEVED, PuppyView.Mood.STORYTELLER)
        val dp = resources.displayMetrics.density
        val cell = ((resources.displayMetrics.widthPixels - 90 * dp) / kinds.size).toInt()
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.parseColor("#FFF8EE")); setPadding((4 * dp).toInt(), (28 * dp).toInt(), (4 * dp).toInt(), 0) }
        val grid = GridLayout(this).apply { columnCount = kinds.size + 1 }
        grid.addView(TextView(this).apply { width = (86 * dp).toInt() })
        for (k in kinds) grid.addView(TextView(this).apply { text = k.label; textSize = 11f; width = cell; gravity = Gravity.CENTER; setTextColor(Color.DKGRAY) })
        for (m in moods) {
            grid.addView(TextView(this).apply { text = m.name.lowercase(); textSize = 12f; width = (86 * dp).toInt(); height = cell; gravity = Gravity.CENTER_VERTICAL; setTextColor(Color.BLACK) })
            for (k in kinds) grid.addView(PuppyView(this).apply { kind = k; mood = m }, GridLayout.LayoutParams().apply { width = cell; height = cell })
        }
        root.addView(grid)
        setContentView(root)
    }
}
