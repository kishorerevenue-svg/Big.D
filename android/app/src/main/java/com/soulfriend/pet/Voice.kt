package com.soulfriend.pet

import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import java.io.File

/** How each pet sounds: phone-voice pitch and speed, changed a little by mood. */
object PetVoice {
    private val BASE = mapOf(
        PuppyView.Kind.PUPPY to (1.35f to 1.0f), PuppyView.Kind.KITTEN to (1.5f to 1.05f), PuppyView.Kind.BUNNY to (1.55f to 1.05f),
        PuppyView.Kind.PANDA to (1.1f to 0.95f), PuppyView.Kind.BEAR to (0.9f to 0.92f), PuppyView.Kind.FOX to (1.3f to 1.05f),
        PuppyView.Kind.ROBOT to (1.05f to 1.0f), PuppyView.Kind.PARROT to (1.55f to 1.1f), PuppyView.Kind.MOCHI to (1.6f to 1.0f),
        PuppyView.Kind.KITTY to (1.5f to 1.05f), PuppyView.Kind.CHAMELEON to (1.42f to 1.08f)
    )

    /**
     * (pitch, speed) for the phone's own voice. [cute] = the high cartoon voice; otherwise a normal
     * grown-up voice that only changes its speed a little with the mood.
     */
    fun phone(kind: PuppyView.Kind, mood: PuppyView.Mood, cute: Boolean): Pair<Float, Float> {
        val (bp, r) = BASE[kind] ?: (1.35f to 1.0f)
        val p = if (cute) bp else 1f
        val speed = if (cute) r else 1f + (r - 1f) * 0.5f
        val (mp, ms) = tone(mood)
        // (22 Dec) the grown-up voice changes its tone too, a little, not only its speed
        return if (cute) p * mp to speed * ms else (1f + (mp - 1f) * 0.6f) to speed * (1f + (ms - 1f) * 0.6f)
    }

    /** The voice colour of each manner: (pitch, speed) before it is made cute or grown-up. */
    private fun tone(mood: PuppyView.Mood): Pair<Float, Float> = when (mood) {
        PuppyView.Mood.EXCITED, PuppyView.Mood.LAUGHING, PuppyView.Mood.LOVE, PuppyView.Mood.PROUD -> 1.06f to 1.08f
        PuppyView.Mood.SAD, PuppyView.Mood.CRYING -> 0.94f to 0.9f
        PuppyView.Mood.SLEEPY, PuppyView.Mood.YAWNING -> 0.92f to 0.84f                 // lullaby: low, slow
        PuppyView.Mood.SCARED, PuppyView.Mood.SURPRISED -> 1.04f to 1.1f
        PuppyView.Mood.CALM, PuppyView.Mood.RELIEVED -> 0.97f to 0.92f                  // soft
        PuppyView.Mood.SORRY -> 0.95f to 0.88f                                          // soft and slow
        PuppyView.Mood.NAMASTE -> 0.98f to 0.94f                                        // steady, respectful
        PuppyView.Mood.DETERMINED -> 0.99f to 1.02f                                     // steady, firm
        PuppyView.Mood.STORYTELLER -> 1.01f to 0.95f                                    // steady, with room for the story
        PuppyView.Mood.CURIOUS -> 1.05f to 1.02f                                        // lively
        else -> 1f to 1f
    }

    /** The pause after a line in a story (ms): long for a lullaby, short when it is lively. */
    fun pause(mood: PuppyView.Mood): Long = when (mood) {
        PuppyView.Mood.SLEEPY, PuppyView.Mood.YAWNING -> 600L
        PuppyView.Mood.SAD, PuppyView.Mood.CRYING, PuppyView.Mood.SORRY -> 380L
        PuppyView.Mood.CALM, PuppyView.Mood.RELIEVED, PuppyView.Mood.NAMASTE, PuppyView.Mood.STORYTELLER -> 320L
        PuppyView.Mood.EXCITED, PuppyView.Mood.LAUGHING, PuppyView.Mood.SCARED -> 150L
        else -> 220L
    }

    /** Pitch for the natural (human) voice: a small change of tone with the manner, or a gentle lift for the cute voice. */
    fun naturalPitch(kind: PuppyView.Kind, mood: PuppyView.Mood, cute: Boolean): Float =
        if (cute) 1f + (phone(kind, mood, true).first - 1f) * 0.35f else 1f + (tone(mood).first - 1f) * 0.5f
}

/** Plays the natural voice made by the server (an MP3), with the pet's pitch. */
class NaturalVoicePlayer {
    private var player: MediaPlayer? = null

    fun play(file: File, pitch: Float, onStart: () -> Unit, onDone: () -> Unit, onFail: () -> Unit) {
        stop()
        try {
            val mp = MediaPlayer()
            player = mp
            mp.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            mp.setDataSource(file.absolutePath)
            mp.setOnPreparedListener {
                try { if (Build.VERSION.SDK_INT >= 23) it.playbackParams = it.playbackParams.setPitch(pitch).setSpeed(1f) } catch (e: Exception) { }
                if (!it.isPlaying) it.start()
                onStart()
            }
            mp.setOnCompletionListener { release(); file.delete(); onDone() }
            mp.setOnErrorListener { _, _, _ -> release(); file.delete(); onFail(); true }
            mp.prepareAsync()
        } catch (e: Exception) { release(); file.delete(); onFail() }
    }

    fun stop() { try { player?.stop() } catch (e: Exception) { }; release() }
    private fun release() { try { player?.release() } catch (e: Exception) { }; player = null }
}
