package dev.sidekick.engine

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.app.NotificationManager
import android.os.VibrationEffect
import android.os.Vibrator
import kotlin.math.PI
import kotlin.math.sin

/**
 * The short quiet sound that says "listening" began or ended (and, in voice chat, that it is the
 * user's turn). Respects silent mode and Do Not Disturb: there it is a short buzz only, never a
 * sound. Pure decisions and the tone are in [ListenCueLogic] (tested on the JVM).
 */
object ListenCue {
  fun play(ctx: Context, kind: String, soundOn: Boolean = true): String {
    val am = ctx.getSystemService(AudioManager::class.java)
    val nm = ctx.getSystemService(NotificationManager::class.java)
    val how = ListenCueLogic.how(am?.ringerMode ?: AudioManager.RINGER_MODE_NORMAL, nm?.currentInterruptionFilter ?: 1, soundOn)
    when (how) {
      ListenCueLogic.How.TONE -> Thread { tone(kind) }.apply { isDaemon = true; start() }
      ListenCueLogic.How.BUZZ ->
        runCatching {
          @Suppress("DEPRECATION")
          val v = ctx.getSystemService(Vibrator::class.java)
          v?.vibrate(VibrationEffect.createOneShot(18, VibrationEffect.DEFAULT_AMPLITUDE))
        }
      ListenCueLogic.How.NONE -> {}
    }
    return how.name
  }

  private fun tone(kind: String) {
    val pcm = ListenCueLogic.samples(kind)
    if (pcm.isEmpty()) return
    runCatching {
      val t =
        AudioTrack.Builder()
          .setAudioAttributes(
            // Sonification follows the ring / notification volume and silent mode.
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
          )
          .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(ListenCueLogic.RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
          .setBufferSizeInBytes(pcm.size * 2)
          .setTransferMode(AudioTrack.MODE_STATIC)
          .build()
      t.write(pcm, 0, pcm.size)
      t.play()
      Thread.sleep(ListenCueLogic.durationMs(kind) + 60L)
      t.release()
    }
  }
}

object ListenCueLogic {
  const val RATE = 24_000
  enum class How { TONE, BUZZ, NONE }

  /** A sound only when the ringer is on and Do Not Disturb is off; else a buzz; nothing when the cue is off. */
  fun how(ringerMode: Int, interruptionFilter: Int, soundOn: Boolean): How {
    if (!soundOn) return How.NONE
    val silent = ringerMode != 2 // AudioManager.RINGER_MODE_NORMAL
    // 1 = INTERRUPTION_FILTER_ALL, 0 = unknown (treated as all)
    val dnd = interruptionFilter > 1
    return if (silent || dnd) How.BUZZ else How.TONE
  }

  private data class Note(val hz: Double, val ms: Int)

  private fun notes(kind: String): List<Note> =
    when (kind) {
      "start" -> listOf(Note(660.0, 45), Note(880.0, 55)) // rising: I am listening
      "stop" -> listOf(Note(880.0, 45), Note(660.0, 55)) // falling: done listening
      "turn" -> listOf(Note(740.0, 40)) // voice chat: your turn, subtler
      else -> emptyList()
    }

  fun durationMs(kind: String) = notes(kind).sumOf { it.ms }

  /** Quiet (peak 0.18) sine notes with a 6 ms fade at each end so there is no click. */
  fun samples(kind: String): ShortArray {
    val peak = if (kind == "turn") 0.10 else 0.18
    val out = ArrayList<Short>()
    for (n in notes(kind)) {
      val len = RATE * n.ms / 1000
      val fade = RATE * 6 / 1000
      for (i in 0 until len) {
        val env = minOf(1.0, i.toDouble() / fade, (len - 1 - i).toDouble() / fade)
        out.add((sin(2 * PI * n.hz * i / RATE) * env * peak * Short.MAX_VALUE).toInt().toShort())
      }
    }
    return out.toShortArray()
  }
}
