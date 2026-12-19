package com.soulfriend.pet

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.util.zip.ZipInputStream

/**
 * The words inside Office files, read on the phone (no AI, any size): Word (.docx), PowerPoint (.pptx), Excel (.xlsx),
 * and text files. One place for every page that takes files (letters, programs, Improve Habit), so they all behave the
 * same. A PDF's pages can be turned into pictures for pages that send pictures.
 */
object OfficeText {
    const val DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    const val XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    const val PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"

    /** "Word", "Excel", "PowerPoint", "PDF", "Text", "Old Office" or "" (not a document). */
    fun kindOf(name: String, mime: String?): String {
        val n = name.lowercase(); val t = mime ?: ""
        return when {
            n.endsWith(".docx") || t == DOCX -> "Word"
            n.endsWith(".xlsx") || t == XLSX -> "Excel"
            n.endsWith(".pptx") || t == PPTX -> "PowerPoint"
            n.endsWith(".pdf") || t == "application/pdf" -> "PDF"
            Regex("\\.(txt|md|csv|json|html?|xml|kt|java|py|js|css)$").containsMatchIn(n) || t.startsWith("text/") -> "Text"
            Regex("\\.(doc|ppt|xls)$").containsMatchIn(n) || t == "application/msword" || t == "application/vnd.ms-excel" || t == "application/vnd.ms-powerpoint" -> "Old Office"
            else -> ""
        }
    }

    fun icon(kind: String) = when (kind) { "Word" -> "📝"; "Excel" -> "📊"; "PowerPoint" -> "📽"; "PDF" -> "📄"; "Text" -> "📄"; else -> "📎" }

    fun nameOf(ctx: Context, uri: Uri): String {
        var name = uri.lastPathSegment?.substringAfterLast('/') ?: "file"
        try { ctx.contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0)?.let { name = it } } } catch (e: Exception) { }
        return name
    }

    /** The text of a Word, PowerPoint, Excel or text file; null when it can't be read. */
    fun read(ctx: Context, uri: Uri, name: String = nameOf(ctx, uri)): String? = try {
        val kind = kindOf(name, ctx.contentResolver.getType(uri))
        ctx.contentResolver.openInputStream(uri)?.use { inp ->
            when (kind) {
                "Word" -> docx(inp)
                "PowerPoint" -> pptx(inp)
                "Excel" -> xlsx(inp)
                "Text" -> String(readCapped(inp, 400_000), Charsets.UTF_8)
                else -> null
            }
        }?.trim()?.takeIf { it.isNotBlank() }?.take(60_000)
    } catch (e: Exception) { null }

    private fun readCapped(inp: InputStream, max: Int): ByteArray {
        val out = ByteArrayOutputStream(); val buf = ByteArray(32 * 1024); var total = 0
        while (true) { val n = inp.read(buf); if (n < 0 || total >= max) break; out.write(buf, 0, minOf(n, max - total)); total += n }
        return out.toByteArray()
    }

    private fun unesc(t: String) = t.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&")

    /** Each XML entry of the zip whose name matches, in order. */
    private fun zipEntries(inp: InputStream, want: (String) -> Boolean): Map<String, String> {
        val out = sortedMapOf<String, String>(compareBy({ Regex("\\d+").find(it)?.value?.toIntOrNull() ?: 0 }, { it }))
        ZipInputStream(inp).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                if (want(e.name) && out.size < 400) out[e.name] = z.readBytes().toString(Charsets.UTF_8)
            }
        }
        return out
    }

    private fun paragraphs(xml: String, p: String, t: String): List<String> =
        Regex("<$p[ >][\\s\\S]*?</$p>").findAll(xml).map { para ->
            Regex("<$t(?: [^>]*)?>([^<]*)</$t>").findAll(para.value).joinToString("") { unesc(it.groupValues[1]) }.trim()
        }.filter { it.isNotBlank() }.toList()

    fun docx(inp: InputStream): String {
        val parts = zipEntries(inp) { it == "word/document.xml" }
        val xml = parts.values.firstOrNull() ?: return ""
        // table rows become "a | b | c" lines; other paragraphs one per line
        val rows = Regex("<w:tr[ >][\\s\\S]*?</w:tr>").findAll(xml).map { tr ->
            Regex("<w:tc[ >][\\s\\S]*?</w:tc>").findAll(tr.value).joinToString(" | ") { tc -> paragraphs(tc.value, "w:p", "w:t").joinToString(" ") }
        }.toList()
        val body = paragraphs(Regex("<w:tbl[ >][\\s\\S]*?</w:tbl>").replace(xml, " "), "w:p", "w:t")
        return (body + (if (rows.isNotEmpty()) listOf("", "Table:") + rows else emptyList())).joinToString("\n")
    }

    fun pptx(inp: InputStream): String =
        zipEntries(inp) { Regex("^ppt/slides/slide\\d+\\.xml$").matches(it) }.entries
            .mapNotNull { (name, xml) ->
                val n = Regex("slide(\\d+)").find(name)?.groupValues?.get(1)
                paragraphs(xml, "a:p", "a:t").joinToString("\n").takeIf { it.isNotBlank() }?.let { "Slide $n:\n$it" }
            }.joinToString("\n\n")

    fun xlsx(inp: InputStream): String {
        val parts = zipEntries(inp) { it == "xl/sharedStrings.xml" || Regex("^xl/worksheets/sheet\\d+\\.xml$").matches(it) }
        val shared = parts["xl/sharedStrings.xml"]?.let { x ->
            Regex("<si>([\\s\\S]*?)</si>").findAll(x).map { si -> Regex("<t(?: [^>]*)?>([^<]*)</t>").findAll(si.groupValues[1]).joinToString("") { unesc(it.groupValues[1]) } }.toList()
        } ?: emptyList()
        return parts.filterKeys { it.startsWith("xl/worksheets/") }.entries.joinToString("\n\n") { (name, xml) ->
            val rows = Regex("<row[ >][\\s\\S]*?</row>").findAll(xml).take(2000).map { row ->
                Regex("<c ([^>]*?)(?:/>|>([\\s\\S]*?)</c>)").findAll(row.value).map { c ->
                    val attrs = c.groupValues[1]; val inner = c.groupValues[2]
                    val v = Regex("<v>([^<]*)</v>").find(inner)?.groupValues?.get(1) ?: ""
                    when {
                        attrs.contains("t=\"s\"") -> v.toIntOrNull()?.let { shared.getOrNull(it) } ?: ""
                        attrs.contains("t=\"inlineStr\"") -> Regex("<t(?: [^>]*)?>([^<]*)</t>").findAll(inner).joinToString("") { unesc(it.groupValues[1]) }
                        else -> unesc(v)
                    }
                }.joinToString(" | ")
            }.filter { it.replace("|", "").isNotBlank() }.joinToString("\n")
            "Sheet ${Regex("sheet(\\d+)").find(name)?.groupValues?.get(1)}:\n$rows"
        }
    }

    /** The first pages of a PDF as JPEG pictures (for pages that send pictures to the AI). */
    fun pdfPages(ctx: Context, uri: Uri, max: Int, width: Int = 1280): List<ByteArray> {
        val out = ArrayList<ByteArray>()
        var pfd: ParcelFileDescriptor? = null; var r: PdfRenderer? = null
        try {
            pfd = ctx.contentResolver.openFileDescriptor(uri, "r") ?: return out
            r = PdfRenderer(pfd)
            for (i in 0 until minOf(max, r.pageCount)) {
                val page = r.openPage(i)
                try {
                    val h = (width.toFloat() * page.height / maxOf(1, page.width)).toInt().coerceIn(1, 4000)
                    val bmp = Bitmap.createBitmap(width, h, Bitmap.Config.ARGB_8888)
                    bmp.eraseColor(Color.WHITE)
                    page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    val bo = ByteArrayOutputStream(); bmp.compress(Bitmap.CompressFormat.JPEG, 82, bo); bmp.recycle()
                    out.add(bo.toByteArray())
                } finally { page.close() }
            }
        } catch (e: Exception) { } finally { try { r?.close() } catch (e: Exception) { }; try { pfd?.close() } catch (e: Exception) { } }
        return out
    }

    /** A big PDF (scanned pages are often 10–50 MB) made light enough to send: every page drawn as a JPEG picture and put
     *  in a new small PDF, trying smaller pictures until it fits [budget]. Null when the PDF can't be opened at all
     *  (locked with a password, damaged, or still in the cloud). The answer's second part is the number of pages. */
    fun shrinkPdf(ctx: Context, uri: Uri, budget: Int): Pair<ByteArray, Int>? {
        for ((w, q) in listOf(1240 to 72, 1050 to 62, 880 to 54, 720 to 46, 600 to 40)) {
            val pages = ArrayList<IntArray>(); val jpgs = ArrayList<ByteArray>(); var total = 0; var over = false
            var pfd: ParcelFileDescriptor? = null; var r: PdfRenderer? = null
            try {
                pfd = ctx.contentResolver.openFileDescriptor(uri, "r") ?: return null
                r = PdfRenderer(pfd)
                for (i in 0 until r.pageCount) {
                    val page = r.openPage(i)
                    try {
                        val h = (w.toFloat() * page.height / maxOf(1, page.width)).toInt().coerceIn(1, 4000)
                        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                        bmp.eraseColor(Color.WHITE)
                        page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                        val bo = ByteArrayOutputStream(); bmp.compress(Bitmap.CompressFormat.JPEG, q, bo); bmp.recycle()
                        val b = bo.toByteArray(); total += b.size + 400
                        jpgs.add(b); pages.add(intArrayOf(w, h, page.width, page.height))
                    } finally { page.close() }
                    if (total > budget) { over = true; break }
                }
            } catch (e: Throwable) { return null } finally { try { r?.close() } catch (e: Exception) { }; try { pfd?.close() } catch (e: Exception) { } }
            if (!over && jpgs.isNotEmpty()) return jpegPdf(jpgs, pages) to jpgs.size
        }
        return null
    }

    /** A plain PDF whose pages are JPEG pictures (each page keeps its own size). */
    private fun jpegPdf(jpgs: List<ByteArray>, dims: List<IntArray>): ByteArray {
        val out = ByteArrayOutputStream(); val at = ArrayList<Int>()
        fun w(t: String) = out.write(t.toByteArray(Charsets.ISO_8859_1))
        fun obj(n: Int, body: () -> Unit) { while (at.size < n) at.add(0); at[n - 1] = out.size(); w("$n 0 obj\n"); body(); w("\nendobj\n") }
        w("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n")
        val n = jpgs.size
        obj(1) { w("<</Type/Catalog/Pages 2 0 R>>") }
        obj(2) { w("<</Type/Pages/Count $n/Kids[" + (0 until n).joinToString(" ") { "${3 + it * 3} 0 R" } + "]>>") }
        for (i in 0 until n) {
            val (pw, ph, ptw, pth) = dims[i].let { listOf(it[0], it[1], it[2], it[3]) }
            val pg = 3 + i * 3
            obj(pg) { w("<</Type/Page/Parent 2 0 R/MediaBox[0 0 $ptw $pth]/Resources<</XObject<</Im0 ${pg + 2} 0 R>>>>/Contents ${pg + 1} 0 R>>") }
            val c = "q $ptw 0 0 $pth 0 0 cm /Im0 Do Q"
            obj(pg + 1) { w("<</Length ${c.length}>>\nstream\n$c\nendstream") }
            obj(pg + 2) { w("<</Type/XObject/Subtype/Image/Width $pw/Height $ph/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpgs[i].size}>>\nstream\n"); out.write(jpgs[i]); w("\nendstream") }
        }
        val xref = out.size()
        w("xref\n0 ${at.size + 1}\n0000000000 65535 f \n")
        at.forEach { w(String.format("%010d 00000 n \n", it)) }
        w("trailer\n<</Size ${at.size + 1}/Root 1 0 R>>\nstartxref\n$xref\n%%EOF\n")
        return out.toByteArray()
    }

    /** Estimates token count for a string (~3 chars per token average, weighted for Telugu/Unicode). */
    fun estimateTokens(text: String): Int {
        if (text.isEmpty()) return 0
        var tokens = 0
        for (c in text) {
            tokens += if (c.code > 127) 2 else 1
        }
        return maxOf(1, tokens / 3)
    }

    /** A small progress bar and text indicator showing estimated token usage (limit 8000), with a warning if >70%. */
    fun tokenIndicatorView(ctx: Context, text: String, isTelugu: Boolean = false): android.view.View {
        val tokens = estimateTokens(text)
        val limit = 8000
        val pct = (tokens * 100) / limit
        val over = pct > 70
        fun p(v: Int) = (ctx.resources.displayMetrics.density * v + 0.5f).toInt()

        val box = android.widget.LinearLayout(ctx).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding(p(10), p(6), p(10), p(6))
            setBackgroundColor(if (over) Color.parseColor("#33FF5722") else Color.parseColor("#1A000000"))
        }

        val infoRow = android.widget.LinearLayout(ctx).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
        }
        val label = android.widget.TextView(ctx).apply {
            this.text = if (isTelugu) "📊 టోకెన్లు: $tokens / $limit ($pct%)" else "📊 Tokens: $tokens / $limit ($pct%)"
            textSize = 12.5f
            setTextColor(if (over) Color.parseColor("#FFD32F2F") else Color.parseColor("#FF388E3C"))
        }
        infoRow.addView(label, android.widget.LinearLayout.LayoutParams(0, -2, 1f))
        box.addView(infoRow)

        val barContainer = android.widget.FrameLayout(ctx).apply {
            setBackgroundColor(Color.parseColor("#22000000"))
        }
        val fillView = android.view.View(ctx).apply {
            setBackgroundColor(if (over) Color.parseColor("#FFD32F2F") else Color.parseColor("#FF388E3C"))
        }
        val fillFraction = minOf(1f, tokens.toFloat() / limit)
        val screenW = ctx.resources.displayMetrics.widthPixels - p(20)
        val barW = maxOf(p(4), (screenW * fillFraction).toInt())
        barContainer.addView(fillView, android.widget.FrameLayout.LayoutParams(barW, p(4)))
        box.addView(barContainer, android.widget.LinearLayout.LayoutParams(-1, p(4)).apply { topMargin = p(4) })

        if (over) {
            val warn = android.widget.TextView(ctx).apply {
                this.text = if (isTelugu) "⚠️ టోకెన్ వినియోగం >70%. దయచేసి ఫైల్‌ని విభజించండి లేదా ప్రాంప్ట్‌ని తగ్గించండి." else "⚠️ High token usage (>70%). Suggest splitting the file or shortening the prompt."
                textSize = 11.5f
                setTextColor(Color.parseColor("#FFD32F2F"))
                setPadding(0, p(4), 0, 0)
            }
            box.addView(warn)
        }
        return box
    }
}
