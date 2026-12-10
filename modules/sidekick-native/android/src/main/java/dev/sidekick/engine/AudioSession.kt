package dev.sidekick.engine

import android.content.Context
import android.media.AudioManager

/**
 * One audio session id shared by the voice-chat microphone (VOICE_COMMUNICATION) and everything
 * Sidekick plays (its own AudioTrack and the system voice), so the platform echo canceller on the
 * mic's session has the playback as its reference.
 */
object AudioSession {
  @Volatile var id = 0
    private set

  @Synchronized
  fun get(ctx: Context): Int {
    if (id == 0) id = ctx.applicationContext.getSystemService(AudioManager::class.java)?.generateAudioSessionId()?.takeIf { it > 0 } ?: 0
    return id
  }
}
