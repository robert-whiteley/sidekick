package dev.sidekick.engine

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.LinkedBlockingDeque
import kotlin.concurrent.thread

/**
 * Subtitles for what the phone is playing (src/engine/subtitles.ts): the sound of other apps,
 * taken with Android's playback capture, cut into lines (PlaybackCut) and turned into text with
 * the interpreter's speech-to-text (InterpretAsr). Each line goes to JS as "onPlaybackLine";
 * nothing is written to storage and the sound is dropped once it is text.
 *
 * What Android allows, and so what this can do:
 * - Android 10 or later only.
 * - The user agrees on Android's own screen-capture prompt every time it starts (the consent is
 *   one use; nothing is remembered), and a notification shows while it runs.
 * - Only apps that allow capture, and only media, game and unmarked sound. Phone and internet
 *   calls (voice-communication sound) are never given to a capturing app, nor is sound from apps
 *   that opt out (most paid video and music apps): for those there is simply silence.
 * - Only the sound is read. The projection also permits the screen, which is never asked for
 *   (no virtual display is made).
 */
object PlaybackCapture {
  private const val TAG = "SidekickPlayback"
  const val REQUEST = 7411

  /** Sends "onPlaybackLine" {at, text} and "onPlaybackState" {on, reason} to JS. */
  @Volatile var listener: ((String, Map<String, Any?>) -> Unit)? = null

  private class Want(val kind: String, val dir: String, val language: String, val done: (String) -> Unit)

  @Volatile private var want: Want? = null
  @Volatile private var running: Running? = null

  val supported: Boolean
    get() = Build.VERSION.SDK_INT >= 29

  val active: Boolean
    get() = running != null

  /**
   * Shows Android's prompt. [done] gets "started", "denied" (the user said no), "unsupported"
   * (before Android 10), "no_mic_permission" (playback capture needs the record-audio
   * permission), or "failed".
   */
  fun start(activity: Activity?, kind: String, dir: String, language: String, done: (String) -> Unit) {
    if (!supported) return done("unsupported")
    if (activity == null) return done("failed")
    if (ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
      return done("no_mic_permission")
    stop(activity, "restarted")
    want = Want(kind, dir, language, done)
    try {
      val mpm = activity.getSystemService(MediaProjectionManager::class.java)
      activity.startActivityForResult(mpm.createScreenCaptureIntent(), REQUEST)
      Log.i(TAG, "asking to capture what is playing")
    } catch (e: Exception) {
      Log.w(TAG, "prompt not shown: ${e.message}")
      want = null
      done("failed")
    }
  }

  /** The answer to Android's prompt (SidekickNativeModule OnActivityResult). */
  fun onResult(ctx: Context, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQUEST) return
    val w = want ?: return
    if (resultCode != Activity.RESULT_OK || data == null || !supported) {
      Log.i(TAG, "capture not allowed")
      want = null
      w.done("denied")
      return
    }
    try {
      // The projection may only be taken inside a foreground service of the mediaProjection type.
      ctx.startForegroundService(
        Intent(ctx, PlaybackCaptureService::class.java).putExtra("code", resultCode).putExtra("data", data)
      )
    } catch (e: Exception) {
      Log.w(TAG, "service not started: ${e.message}")
      want = null
      w.done("failed")
    }
  }

  /** Called by the service once it is in the foreground. */
  @RequiresApi(29)
  internal fun begin(service: Service, projection: MediaProjection): Boolean {
    val w = want
    want = null
    if (w == null) return false
    return try {
      val r = Running(service.applicationContext, projection, w.kind, w.dir, w.language)
      running = r
      r.start()
      Log.i(TAG, "capturing what is playing (${w.language})")
      w.done("started")
      listener?.invoke("onPlaybackState", mapOf("on" to true, "reason" to ""))
      true
    } catch (e: Exception) {
      Log.w(TAG, "capture failed to start: ${e.message}")
      runCatching { projection.stop() }
      w.done("failed")
      false
    }
  }

  internal fun failed() {
    want?.done?.invoke("failed")
    want = null
  }

  fun stop(ctx: Context, reason: String = "stopped") {
    val r = running
    running = null
    if (r != null) {
      r.stop()
      Log.i(TAG, "capture ended ($reason), ${r.lines} line(s), ${r.dropped} dropped")
      listener?.invoke("onPlaybackState", mapOf("on" to false, "reason" to reason))
    }
    runCatching { ctx.stopService(Intent(ctx, PlaybackCaptureService::class.java)) }
  }

  @RequiresApi(29)
  private class Running(
    private val ctx: Context,
    private val projection: MediaProjection,
    private val kind: String,
    private val dir: String,
    private val language: String,
  ) {
    @Volatile private var on = true
    @Volatile var lines = 0
    @Volatile var dropped = 0
    private var record: AudioRecord? = null
    private val waiting = LinkedBlockingDeque<FloatArray>()
    private val callback =
      object : MediaProjection.Callback() {
        // The user ended it from Android's own chip or notification, or another capture began.
        override fun onStop() {
          if (on) PlaybackCapture.stop(ctx, "ended by Android")
        }
      }

    @android.annotation.SuppressLint("MissingPermission")
    fun start() {
      projection.registerCallback(callback, Handler(Looper.getMainLooper()))
      val config =
        AudioPlaybackCaptureConfiguration.Builder(projection)
          .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
          .addMatchingUsage(AudioAttributes.USAGE_GAME)
          .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
          // Never Sidekick's own voice.
          .excludeUid(android.os.Process.myUid())
          .build()
      val format =
        AudioFormat.Builder()
          .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
          .setSampleRate(SAMPLE_RATE)
          .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
          .build()
      val rec =
        AudioRecord.Builder()
          .setAudioFormat(format)
          .setBufferSizeInBytes(SAMPLE_RATE * 2 * 2)
          .setAudioPlaybackCaptureConfig(config)
          .build()
      check(rec.state == AudioRecord.STATE_INITIALIZED) { "playback capture not available" }
      record = rec
      rec.startRecording()
      thread(name = "playback-read", isDaemon = true) { read(rec) }
      thread(name = "playback-text", isDaemon = true) { transcribe() }
    }

    private fun read(rec: AudioRecord) {
      val cut = PlaybackCut(SAMPLE_RATE)
      val buf = ShortArray(SAMPLE_RATE / 10)
      while (on) {
        val n = rec.read(buf, 0, buf.size)
        if (n <= 0) {
          if (n < 0) break
          continue
        }
        for (piece in cut.accept(FloatArray(n) { buf[it] / 32768f })) offer(piece)
      }
      cut.flush()?.let { if (on) offer(it) }
    }

    /** Speech-to-text is slower than some talk: the oldest waiting piece gives way. */
    private fun offer(piece: FloatArray) {
      while (waiting.size >= PlaybackCut.MAX_WAITING) {
        if (waiting.pollFirst() != null) dropped++
      }
      waiting.offerLast(piece)
    }

    private fun transcribe() {
      while (on) {
        val piece = waiting.pollFirst(500, java.util.concurrent.TimeUnit.MILLISECONDS) ?: continue
        val at = System.currentTimeMillis() - piece.size * 1000L / SAMPLE_RATE
        val text =
          try {
            InterpretAsr.hear(ctx, kind, dir, language, piece).trim()
          } catch (e: Exception) {
            Log.w(TAG, "speech-to-text failed: ${e.message}")
            ""
          }
        if (!on || text.isEmpty()) continue
        lines++
        listener?.invoke("onPlaybackLine", mapOf("at" to at.toDouble(), "text" to text))
      }
    }

    fun stop() {
      on = false
      waiting.clear()
      runCatching { record?.stop() }
      runCatching { record?.release() }
      record = null
      runCatching { projection.unregisterCallback(callback) }
      runCatching { projection.stop() }
      runCatching { InterpretAsr.unload() }
    }
  }
}

/** Keeps the capture alive and visible: Android requires a foreground service of this type. */
class PlaybackCaptureService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val code = intent?.getIntExtra("code", Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
    @Suppress("DEPRECATION") val data = intent?.getParcelableExtra<Intent>("data")
    if (Build.VERSION.SDK_INT < 29 || data == null) {
      PlaybackCapture.failed()
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      startForeground(ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
      val projection = getSystemService(MediaProjectionManager::class.java).getMediaProjection(code, data)
      if (projection == null || !PlaybackCapture.begin(this, projection)) stopSelf()
    } catch (e: Exception) {
      Log.w("SidekickPlayback", "can't capture: ${e.message}")
      PlaybackCapture.failed()
      stopSelf()
    }
    // Never restarted by Android: the consent was for this one time.
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    PlaybackCapture.stop(this, "service ended")
    super.onDestroy()
  }

  private fun notification(): Notification {
    val nm = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "Subtitles for playing audio", NotificationManager.IMPORTANCE_LOW).apply {
          description = "Shown while Sidekick turns what the phone is playing into subtitles, on this phone"
          setShowBadge(false)
        }
      )
    }
    val open =
      PendingIntent.getActivity(this, 0, packageManager.getLaunchIntentForPackage(packageName), PendingIntent.FLAG_IMMUTABLE)
    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setContentTitle("Subtitles are on")
      .setContentText("Reading what the phone plays · on this phone, nothing saved")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(open)
      .build()
  }

  companion object {
    private const val ID = 7412
    private const val CHANNEL = "playback_subtitles"
  }
}
