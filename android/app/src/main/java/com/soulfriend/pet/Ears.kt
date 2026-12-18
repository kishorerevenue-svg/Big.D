package com.soulfriend.pet

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.speech.RecognitionService
import android.speech.SpeechRecognizer

/**
 * Which voice typing the pet listens with. Some phones' usual voice typing gives up a second after it starts (before
 * people begin to talk) or doesn't know Telugu; then the pet tries the Google app's voice typing (when the phone has
 * it) and remembers the one that worked. Nothing is recorded or kept: this only chooses the phone's voice typing.
 */
object Ears {
    private const val GSA = "com.google.android.googlequicksearchbox"

    /** The phone's usual voice typing (Settings), when the phone says which. (18 Dec: once Habit is the phone's assistant,
     *  Android makes Habit's own placeholder recogniser the usual one — it hears nothing, so it is never used: the Google
     *  app's voice typing, or any other real one, is.) */
    fun usual(ctx: Context): ComponentName? = try {
        val set = Settings.Secure.getString(ctx.contentResolver, "voice_recognition_service")?.takeIf { it.isNotBlank() }?.let { ComponentName.unflattenFromString(it) }
        if (set != null && set.packageName != ctx.packageName) set
        else all(ctx).let { l -> l.firstOrNull { it.packageName == GSA } ?: l.firstOrNull() }
    } catch (e: Exception) { null }

    /** Every real voice typing on this phone (not Habit's own placeholder). */
    fun all(ctx: Context): List<ComponentName> = try {
        ctx.packageManager.queryIntentServices(Intent(RecognitionService.SERVICE_INTERFACE), 0)
            .mapNotNull { r -> r.serviceInfo?.let { ComponentName(it.packageName, it.name) } }.distinct()
            .filter { it.packageName != ctx.packageName }
    } catch (e: Exception) { emptyList() }

    /** The one that worked last time (if it's still on the phone), else the usual one. */
    fun start(ctx: Context): ComponentName? {
        val saved = try { Store(ctx).ears } catch (e: Exception) { "" }
        val c = saved.takeIf { it.isNotBlank() }?.let { ComponentName.unflattenFromString(it) }
        return if (c != null && c in all(ctx)) c else usual(ctx)
    }

    /**
     * Another voice typing to try when [now] keeps giving up: the Google app's (it knows Telugu well); with [anyKind]
     * (this one can't work at all: busy, broken, doesn't know the language) any other one too. Null: nothing else.
     */
    fun other(ctx: Context, now: ComponentName?, anyKind: Boolean): ComponentName? {
        val cur = now ?: usual(ctx)
        val list = all(ctx).filter { it != cur }
        return list.firstOrNull { it.packageName == GSA } ?: (if (anyKind) list.firstOrNull() else null)
    }

    /** It heard words with [c]: start with it next time (nothing to keep when it's the usual one). */
    fun worked(ctx: Context, c: ComponentName?) {
        try {
            val s = Store(ctx)
            val v = if (c == null || c == usual(ctx)) "" else c.flattenToString()
            if (s.ears != v) s.ears = v
        } catch (e: Exception) { }
    }

    /** Whether this voice typing ([key]) can take the pet's own sound ([QuietEar.attach]); not known yet: yes, try it. */
    fun feedOk(ctx: Context, key: String): Boolean = try { key !in Store(ctx).earsNoFeed.split(',') } catch (e: Exception) { true }

    /** What the last try showed: this voice typing takes the pet's own sound ([ok]), or opens the microphone itself. */
    fun fed(ctx: Context, key: String, ok: Boolean) {
        try {
            val s = Store(ctx)
            val set = s.earsNoFeed.split(',').filter { it.isNotBlank() }.toMutableSet()
            if (if (ok) set.remove(key) else set.add(key)) s.earsNoFeed = set.joinToString(",")
        } catch (e: Exception) { }
    }

    /** A recogniser: [c], else the real usual one (named, so Android's default — Habit's placeholder when Habit is the
     *  assistant — is never picked). Every place in the app that listens makes its recogniser here. */
    fun create(ctx: Context, c: ComponentName? = null): SpeechRecognizer {
        val use = c ?: usual(ctx)
        return try { if (use == null) SpeechRecognizer.createSpeechRecognizer(ctx) else SpeechRecognizer.createSpeechRecognizer(ctx, use) }
        catch (e: Exception) { SpeechRecognizer.createSpeechRecognizer(ctx) }
    }
}

/**
 * Waits for someone to start talking with the microphone alone: no voice typing runs meanwhile, so there are no beeps
 * and nothing gives up after a second of quiet. When talking starts it says so ([onTalk]). On Android 13+ it can then
 * hand its sound to the voice typing ([attach]), from a moment before the talking, so the first word isn't cut. The
 * sound is only passed on, never kept. [onDone]: nobody talked in time (true: the microphone gave only silence, so it
 * can't be used for waiting here). [key]: which voice typing it hands over to.
 */
class QuietEar(val key: String, private val onTalk: () -> Unit, private val onDone: (Boolean) -> Unit) {
    private val main = android.os.Handler(android.os.Looper.getMainLooper())
    @Volatile private var running = false
    @Volatile private var feed: android.os.ParcelFileDescriptor? = null      // where the voice typing reads (after the hand-over)
    private var readEnd: android.os.ParcelFileDescriptor? = null
    private var thread: Thread? = null
    @Volatile private var sent = 0L
    @Volatile private var stuck = false
    @Volatile private var cap = 65536                                         // how much the pipe holds
    @Volatile private var attached = false
    /** What was handed to the voice typing (at most 15 s, only in memory): for the owner's voice print, then dropped. */
    private val kept = java.io.ByteArrayOutputStream()
    fun heard(): ByteArray = synchronized(kept) { kept.toByteArray() }
    /** Above 1: only clearly louder talk counts (after noise woke it for nothing). */
    @Volatile var strict = 1.0
    /** Habit's own ear for its name ([WakeWord]): with it, only its name counts, not any talk. Set before [start]. */
    var detector: WakeWord.Detector? = null
    /** Its own ear heard its name (not just someone talking). */
    @Volatile var heardName = false
    /** (12 Dec, the owner: "the tick tick is unbearable, I'm closing my pet") the wake word is checked WITHOUT the phone's
     *  voice typing (each start and stop beeped): when talk starts the ear keeps the sound itself — the moment before and up
     *  to [clipMs] — and gives it here, to be written down quietly on the server. */
    var onClip: ((ByteArray) -> Unit)? = null
    var clipMs = 3_000L

    @android.annotation.SuppressLint("MissingPermission")
    fun start(maxMs: Long): Boolean {
        val rate = 16000
        val min = android.media.AudioRecord.getMinBufferSize(rate, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT)
        if (min <= 0) return false
        val rec = try {
            android.media.AudioRecord(android.media.MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, android.media.AudioFormat.CHANNEL_IN_MONO,
                android.media.AudioFormat.ENCODING_PCM_16BIT, maxOf(min, rate))
        } catch (e: Exception) { return false }
        if (rec.state != android.media.AudioRecord.STATE_INITIALIZED) { rec.release(); return false }
        try { rec.startRecording() } catch (e: Exception) { rec.release(); return false }
        if (rec.recordingState != android.media.AudioRecord.RECORDSTATE_RECORDING) { try { rec.stop() } catch (e: Exception) { }; rec.release(); return false }
        running = true
        thread = Thread {
            val frame = ByteArray(640)                                        // 20 ms
            val ring = java.util.ArrayDeque<ByteArray>()                      // the last moment of sound; after the hand-over: what is still to pass on
            val end = android.os.SystemClock.elapsedRealtime() + maxMs
            var floor = -1.0; var loud = 0; var frames = 0; var zeros = 0; var talked = false; var stuckSince = 0L
            var clip: java.io.ByteArrayOutputStream? = null; var clipStart = 0L; var clipQuiet = 0
            try {
                while (running) {
                    val n = rec.read(frame, 0, frame.size)
                    if (n < 0) break
                    if (n == 0) continue
                    ring.addLast(frame.copyOf(n))
                    val fd = feed
                    if (fd != null) {                                         // handed over: the moment before the talking, then the talking
                        var full = false
                        while (ring.isNotEmpty()) {
                            val f = ring.peekFirst() ?: break
                            try {
                                android.system.Os.write(fd.fileDescriptor, f, 0, f.size); ring.removeFirst(); sent += f.size
                                synchronized(kept) { if (kept.size() < 16000 * 2 * 15) kept.write(f, 0, f.size) }
                            }
                            catch (e: android.system.ErrnoException) { if (e.errno == android.system.OsConstants.EAGAIN) { full = true; break } else throw e }
                        }
                        val now = android.os.SystemClock.elapsedRealtime()
                        if (!full) stuckSince = 0L
                        else if (stuckSince == 0L) stuckSince = now
                        else if (now - stuckSince > 1_500L) { stuck = true; break }   // the voice typing isn't reading (any more)
                        continue
                    }
                    while (ring.size > 60) ring.removeFirst()                 // 1.2 s
                    val clipTo = onClip
                    if (talked && clipTo != null) {                           // keeping the sound itself (no voice typing)
                        if (clip == null) { clip = java.io.ByteArrayOutputStream(); for (f in ring) clip!!.write(f); ring.clear(); clipStart = android.os.SystemClock.elapsedRealtime(); clipQuiet = 0 }
                        else clip!!.write(frame, 0, n)
                        var sq = 0.0; var j = 0
                        while (j + 1 < n) { val v = ((frame[j].toInt() and 0xFF) or (frame[j + 1].toInt() shl 8)).toShort().toDouble(); sq += v * v; j += 2 }
                        if (Math.sqrt(sq / maxOf(1, n / 2)) < maxOf(floor * 2.0, 200.0)) clipQuiet += 20 else clipQuiet = 0
                        val long = android.os.SystemClock.elapsedRealtime() - clipStart
                        if (long >= clipMs || (long > 1_200 && clipQuiet >= 600)) { val b = clip!!.toByteArray(); main.post { if (running) { running = false; clipTo(b) } }; break }
                        continue
                    }
                    if (talked) continue                                      // waiting to be handed over
                    var sum = 0.0; var i = 0
                    while (i + 1 < n) { val s = ((frame[i].toInt() and 0xFF) or (frame[i + 1].toInt() shl 8)).toShort().toDouble(); sum += s * s; i += 2 }
                    val rms = Math.sqrt(sum / maxOf(1, n / 2))
                    frames++
                    if (rms == 0.0) zeros++
                    if (frames == 75 && zeros >= 74) { main.post { if (running) { running = false; onDone(true) } }; break }   // 1.5 s of only silence: not ours here
                    if (floor < 0 || (frames <= 10 && rms < floor)) floor = rms   // starts from the quietest of the first moments
                    val det = detector
                    if (det != null) {                                        // its own ear: only its name wakes it
                        val heard = try { det.feed(frame, n) } catch (e: Exception) { detector = null; det.close(); false }
                        if (heard) { heardName = true; talked = true; main.post { if (running) onTalk() } }
                    }
                    // (160 ms of talk, not a click or a tick)
                    else if (frames > 5 && rms > maxOf(floor * 3.0, 250.0) * strict) { if (++loud >= (8 * strict).toInt()) { talked = true; main.post { if (running) onTalk() } } }
                    else { loud = 0; floor = floor * 0.95 + rms * 0.05 }       // learns how quiet the room is
                    if (android.os.SystemClock.elapsedRealtime() > end) { main.post { if (running) { running = false; onDone(false) } }; break }
                }
            } catch (e: Exception) { }
            finally {
                try { rec.stop() } catch (e: Exception) { }
                rec.release()
                detector?.close()
                try { feed?.close() } catch (e: Exception) { }
                feed = null
            }
        }.apply { isDaemon = true; start() }
        return true
    }

    /** Android 13+: the voice typing reads this sound instead of opening the microphone. False: it opens the microphone. */
    fun attach(i: android.content.Intent): Boolean {
        if (android.os.Build.VERSION.SDK_INT < 33 || !running) return false
        val p = try { android.os.ParcelFileDescriptor.createPipe() } catch (e: Exception) { return false }
        try { android.system.Os.fcntlInt(p[1].fileDescriptor, android.system.OsConstants.F_SETFL, android.system.OsConstants.O_NONBLOCK) }
        catch (e: Exception) { try { p[0].close(); p[1].close() } catch (x: Exception) { }; return false }
        // a small pipe (F_SETPIPE_SZ), so it shows whether the voice typing really reads it
        cap = try { android.system.Os.fcntlInt(p[1].fileDescriptor, 1031, 4096).takeIf { it in 4096..65536 } ?: 65536 } catch (e: Exception) { 65536 }
        i.putExtra(android.speech.RecognizerIntent.EXTRA_AUDIO_SOURCE, p[0])
            .putExtra(android.speech.RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
            .putExtra(android.speech.RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, android.media.AudioFormat.ENCODING_PCM_16BIT)
            .putExtra(android.speech.RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, 16000)
        readEnd = p[0]                                                        // kept until the end (the voice typing may read it a little later)
        attached = true
        feed = p[1]
        return true
    }

    /** After the voice typing finished by itself: whether it read the sound (true), didn't (false: it opened the microphone
     *  itself), or it can't be told (null). */
    fun taken(): Boolean? = when { !attached -> null; sent > cap + 1280 -> true; stuck -> false; cap <= 8192 -> false; else -> null }

    fun stop() {
        running = false
        try { thread?.join(300) } catch (e: Exception) { }
        thread = null
        try { readEnd?.close() } catch (e: Exception) { }
        readEnd = null
    }
}

/**
 * 🎙 Smart listening (7 Dec, the owner: "if it doesn't listen properly, all its intelligence is no use"). The microphone
 * alone records (no voice-typing service: no tick-tick beeps, no stopping at a short thinking pause); it knows by itself
 * when you have finished (a longer quiet after your talk, or a tap), and then the server writes down what you said with a
 * big brain that knows Telugu-English mixed talk and the app's own words (pet, upload, Lab…). [onLevel]: how loud now (0..7),
 * for the little moving bars. [onEnd]: the sound (16 kHz mono 16-bit, with a moment before the first word), or null when
 * nobody talked. The sound is only sent to be written down, never kept.
 */
/** [judge] (smart cutting): asked at a short pause with the sound so far; it answers (finished thought?, the words) — when
 *  the thought is finished and nothing more was said meanwhile, listening ends at once and [judgedText] holds the words. */
class SmartEar(private val continuous: Boolean, private val onLevel: (Int) -> Unit, private val onEnd: (ByteArray?) -> Unit,
               private val judge: ((ByteArray) -> Pair<Boolean, String>?)? = null) {
    /** The words, when smart cutting already wrote them down (no need to send the sound again). */
    @Volatile var judgedText: String? = null
    @Volatile private var epoch = 0
    @Volatile private var checking = false
    private val main = android.os.Handler(android.os.Looper.getMainLooper())
    @Volatile private var running = false
    @Volatile private var finishNow = false
    private var thread: Thread? = null
    private var ended = false
    /** The microphone gave only pure silence (some phones quiet an app in the background). */
    @Volatile var silent = false

    @android.annotation.SuppressLint("MissingPermission")
    fun start(): Boolean {
        val rate = 16000
        val min = android.media.AudioRecord.getMinBufferSize(rate, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT)
        if (min <= 0) return false
        val rec = try {
            android.media.AudioRecord(android.media.MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, android.media.AudioFormat.CHANNEL_IN_MONO,
                android.media.AudioFormat.ENCODING_PCM_16BIT, maxOf(min, rate))
        } catch (e: Exception) { return false }
        if (rec.state != android.media.AudioRecord.STATE_INITIALIZED) { rec.release(); return false }
        try { rec.startRecording() } catch (e: Exception) { rec.release(); return false }
        running = true
        thread = Thread {
            val frame = ByteArray(640)                                         // 20 ms
            val out = java.io.ByteArrayOutputStream()
            val pre = java.util.ArrayDeque<ByteArray>()                         // 0.4 s before the first word
            // ms of quiet after talk = finished. With smart cutting a finished thought ends at the first short pause, so an
            // unfinished one ("…అంటే", "and…") may pause longer while the person thinks
            val endQuiet = if (judge != null) (if (continuous) 3_500 else 2_500) else if (continuous) 3_000 else 2_000
            val pauseMs = 700
            val waitTalk = if (continuous) 12_000 else 8_000                    // nobody talked
            val maxMs = if (continuous) 120_000 else 45_000
            var floor = -1.0; var frames = 0; var loud = 0; var talked = false; var quietMs = 0; var zeros = 0; var lastLevel = 0L
            // (12 Dec, the owner: "after I finish talking I still have to press — it's a smart machine"): a fan, a TV or traffic
            // getting a little louder counted as talking, so the end never came. Once they talk, it knows how loud THEIR voice
            // is: much quieter than that is the room, not talk.
            var talkLevel = 0.0
            var result: ByteArray? = null
            try {
                while (running) {
                    val n = rec.read(frame, 0, frame.size)
                    if (n < 0) break
                    if (n == 0) continue
                    frames++
                    var sum = 0.0; var i = 0
                    while (i + 1 < n) { val s = ((frame[i].toInt() and 0xFF) or (frame[i + 1].toInt() shl 8)).toShort().toDouble(); sum += s * s; i += 2 }
                    val rms = Math.sqrt(sum / maxOf(1, n / 2))
                    if (rms == 0.0) zeros++
                    if (frames == 100 && zeros >= 98) { silent = true; break }   // 2 s of pure silence: the microphone gives nothing
                    if (floor < 0 || (frames <= 10 && rms < floor)) floor = rms
                    val speechRaw = frames > 5 && rms > maxOf(floor * 2.6, 220.0)
                    if (talked) { if (speechRaw && rms > talkLevel) talkLevel = rms else talkLevel *= 0.9993 }
                    val speech = speechRaw && (talkLevel <= 0.0 || rms > talkLevel * 0.25)
                    if (!talked) {
                        pre.addLast(frame.copyOf(n)); while (pre.size > 20) pre.removeFirst()
                        if (speech) { if (++loud >= 6) { talked = true; talkLevel = rms; for (f in pre) out.write(f); pre.clear() } } else { loud = 0; floor = floor * 0.95 + rms * 0.05 }
                        if (frames * 20 > waitTalk) break
                    } else {
                        out.write(frame, 0, n)
                        if (speech) { if (quietMs >= 200) epoch++; quietMs = 0 } else { quietMs += 20; floor = floor * 0.98 + rms * 0.02 }
                        if (judge != null && quietMs == pauseMs && !checking && out.size() > 16000) {
                            checking = true; val snap = out.toByteArray(); val ep = epoch
                            Thread {
                                val r = try { judge.invoke(snap) } catch (e: Exception) { null }
                                if (r != null && r.first && r.second.isNotBlank() && epoch == ep && running) { judgedText = r.second; finishNow = true }
                                checking = false
                            }.apply { isDaemon = true; start() }
                        }
                        if (quietMs >= endQuiet || frames * 20 > maxMs) { result = out.toByteArray(); break }
                    }
                    if (finishNow) { if (talked) result = out.toByteArray(); break }
                    val now = android.os.SystemClock.elapsedRealtime()
                    if (now - lastLevel > 90) { lastLevel = now; val lv = (Math.log10(maxOf(1.0, rms / maxOf(40.0, floor))) * 7).toInt().coerceIn(0, 7); main.post { if (running) onLevel(if (talked || speech) lv else 0) } }
                }
            } catch (e: Exception) { }
            finally {
                try { rec.stop() } catch (e: Exception) { }
                rec.release()
            }
            val r = result
            main.post { if (!ended) { ended = true; running = false; onEnd(r) } }
        }.apply { isDaemon = true; start() }
        return true
    }

    /** The owner tapped 🎤 again: what was said so far goes to be written down. */
    fun finish() { finishNow = true }

    /** Stop and throw the sound away (leaving the page). */
    fun cancel() { ended = true; running = false; try { thread?.join(300) } catch (e: Exception) { }; thread = null }

    companion object {
        /** A WAV file of [pcm] (16 kHz mono 16-bit). */
        fun wav(pcm: ByteArray): ByteArray {
            val b = java.nio.ByteBuffer.allocate(44 + pcm.size).order(java.nio.ByteOrder.LITTLE_ENDIAN)
            b.put("RIFF".toByteArray()).putInt(36 + pcm.size).put("WAVE".toByteArray()).put("fmt ".toByteArray()).putInt(16)
                .putShort(1).putShort(1).putInt(16000).putInt(32000).putShort(2).putShort(16).put("data".toByteArray()).putInt(pcm.size).put(pcm)
            return b.array()
        }
    }
}
