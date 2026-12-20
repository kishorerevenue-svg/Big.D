package com.soulfriend.pet

/** What kind of file it is, by its name or format: how it opens, its sign and its name (20 Dec: PDF and PowerPoint too). */
object FileKind {
    data class Kind(val format: String, val mime: String, val sign: String, val letter: String, val color: String, val en: String, val te: String)
    private val ALL = listOf(
        Kind("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "📝", "W", "#2B579A", "Word file", "వర్డ్ ఫైల్"),
        Kind("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "📊", "X", "#1D7A47", "Excel file", "ఎక్సెల్ ఫైల్"),
        Kind("pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "🖥", "P", "#B7472A", "PowerPoint file", "పవర్‌పాయింట్ ఫైల్"),
        Kind("pdf", "application/pdf", "📕", "PDF", "#B3261E", "PDF file", "PDF ఫైల్"),
        Kind("png", "image/png", "🖼", "🖼", "#6A4CE2", "Picture", "ఫోటో"))   // (a chart as a picture)
    /** The name's ending decides; without one, the format that was kept. */
    fun of(name: String, format: String = ""): Kind =
        ALL.firstOrNull { name.endsWith("." + it.format, true) } ?: ALL.firstOrNull { it.format == format } ?: ALL[0]
}
