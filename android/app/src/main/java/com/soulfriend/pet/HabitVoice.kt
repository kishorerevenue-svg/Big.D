package com.soulfriend.pet

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionService
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService

/**
 * 📲 Habit as a real digital assistant (18 Dec, the owner's video: holding the power button opened Gemini, and Habit
 * wasn't in the phone's assistant settings at all). Android's "Default digital assistant app" list — the one the power
 * button, the corner swipe and the lock screen use — shows only apps with a voice-interaction service. These three small
 * services make Habit one: when the person calls the assistant, the session opens Habit's own assist screen
 * (AssistActivity: the floating pet takes over, or Habit answers over the lock screen and the phone unlocks when it can).
 */
class HabitVoiceService : VoiceInteractionService()

class HabitVoiceSessionService : VoiceInteractionSessionService() {
    override fun onNewSession(args: Bundle?): VoiceInteractionSession = HabitSession(this)
}

class HabitSession(ctx: Context) : VoiceInteractionSession(ctx) {
    override fun onShow(args: Bundle?, showFlags: Int) {
        super.onShow(args, showFlags)
        val i = Intent(context, AssistActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
        try { startAssistantActivity(i) }                                  // the assistant's own way: works over the lock screen too
        catch (e: Exception) { try { context.startActivity(i) } catch (x: Exception) { } }
        hide()                                                             // (Habit's screen does the rest; no empty session window)
    }
}

/** Android needs the assistant to name a speech recogniser; Habit listens with its own ear, so this one only says "not here". */
class HabitRecognitionService : RecognitionService() {
    override fun onStartListening(intent: Intent?, cb: Callback?) { try { cb?.error(android.speech.SpeechRecognizer.ERROR_CLIENT) } catch (e: Exception) { } }
    override fun onStopListening(cb: Callback?) { }
    override fun onCancel(cb: Callback?) { }
}
