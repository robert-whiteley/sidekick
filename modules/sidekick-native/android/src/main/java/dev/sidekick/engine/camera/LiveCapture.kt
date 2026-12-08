package dev.sidekick.engine.camera

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.os.StatFs
import android.os.SystemClock
import android.util.Log
import dev.sidekick.engine.Embedder
import dev.sidekick.engine.Engines
import dev.sidekick.engine.Ocr
import dev.sidekick.engine.Places
import dev.sidekick.engine.frames.FastEmbedder
import dev.sidekick.engine.usb.UsbCameras
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

/**
 * Live camera memory, run by the foreground service while the camera is on:
 * - video in short closed segments (SegmentRecorder), deleted on a rolling basis;
 * - frames sampled at [CaptureConfig.sampleFps]; every sample goes into a ring of the last 30 s
 *   (what a question is shown, [framesAt]); [FrameSampler] keeps the sharpest frame of each
 *   2 s window and skips repeats; kept ones are saved as small keyframes and embedded with
 *   EmbeddingGemma 2 (never while the chat model holds the RAM on a small phone, nor from the
 *   wake word until the answer is done); text in view triggers a full-resolution still for OCR;
 * - slows down for heat, low battery and low memory, telling JS why (a notice).
 * Embedded frames go to [FrameJournal] for JS to drain into memory (kind "frame").
 */
object LiveCapture {
  private const val TAG = "SidekickCapture"
  private const val MB = 1024L * 1024
  private const val WAKE_MS = 10 * 60_000L
  /** Frames embedded in one go before the queue is looked at again. */
  private const val EMBED_RUN = 4
  /** CPU threads for the fast embedder: its frames are cheap, so two keep a burst short without a spike. */
  private const val FAST_THREADS = 2
  /** Glance vectors made per background run, and at most before a search of the glances. */
  private const val GLANCE_VEC_RUN = 2
  private const val GLANCE_VEC_CATCH_UP = 8
  private const val THUMB_EDGE = 320
  private const val SHARP_EDGE = 160
  /** The frames a question is shown: 768 px (what the answer pass reads), the last 30 s, at most 8 MB. */
  private const val RING_EDGE = 768
  private const val RING_MS = 30_000L
  private const val RING_BYTES = 8L * 1024 * 1024

  /** Events for JS ("onCamera"): {kind: "status" | "throttle" | "storage" | "lost", ...}. */
  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  /** Makes the USB camera source (null when none is open); replaceable for tests. */
  @Volatile var usbSourceFactory: (Context, CaptureConfig, Rates) -> FrameSource? = { _, _, r ->
    UsbCameras.source?.let { UsbCameraAdapter(it, r) }
  }

  /** "usb" or "phone": what is actually filming (a USB camera wins when one is open). */
  @Volatile var activeSource: String? = null
    private set

  @Volatile var config = CaptureConfig()
    private set
  @Volatile var running = false
    private set
  /** JS holds background work while it answers (frames still get saved, just not embedded). */
  @Volatile var hold = false
    private set
  /** When the wake word was last heard (0 = never): [framesAt] with no time uses it. */
  @Volatile var lastWakeAt = 0L
    private set

  /** The wake word or push-to-talk began: no frame is embedded until the answer ends (see [EmbedGate]). */
  @Volatile private var holdUntil = 0L

  /** JS holds (an answer begins) or lets go: its own hold takes over from the wake word's. */
  fun holdForAnswer(on: Boolean) {
    hold = on
    if (on) holdUntil = 0L
  }

  /** A question is coming (wake word heard, push-to-talk begun): stop starting frame embeddings now. */
  fun questionComing() {
    holdUntil = EmbedGate.holdFrom(holdUntil, System.currentTimeMillis())
  }

  /** Paused from the notification (or by voice): the camera is released until resumed. */
  @Volatile var userPaused = false
    private set
  /** Screen off with [CaptureConfig.whileLocked] false: released until the phone is unlocked. */
  @Volatile var lockPaused = false
    private set
  /** Keeps the CPU running with the screen off while filming (frames, encoder, USB transfers). */
  private var wakeLock: PowerManager.WakeLock? = null

  private var app: Context? = null
  private var source: FrameSource? = null
  private var recorder: SegmentRecorder? = null
  private val governor = ThrottleGovernor()
  @Volatile private var rates: Rates? = null
  @Volatile private var videoBlockedForSpace = false
  @Volatile private var lastOcrAt = 0L
  @Volatile private var lastStorageEventAt = 0L
  @Volatile private var framesKept = 0
  @Volatile private var framesSeen = 0
  @Volatile private var startedAt = 0L
  /** Tries to open the camera again since its last frame ([OpenRetry]). */
  @Volatile private var openTries = 0
  /** Frames from the current source (0: not open yet, or opened but silent). */
  @Volatile private var sourceFrames = 0
  private var firstFrameCheck: ScheduledFuture<*>? = null
  private val dedupe = FrameDedupe()
  private val sampler = FrameSampler<Bitmap>(dedupe)
  /** The last [RING_MS] of samples as 768 px JPEGs in RAM. */
  private val ring = FrameRing<ByteArray>(RING_MS, RING_BYTES)
  @Volatile private var prevSignature: FloatArray? = null
  /** One small picture a second for the last hour, for counts ([GlanceStore]); made at the first frame. */
  @Volatile private var glances: GlanceStore? = null
  /** Kept frames are written one at a time, whether the source's thread or the window timer closes them. */
  private val commitLock = Any()
  private var flusher: ScheduledFuture<*>? = null
  /** The USB camera opened but sent no picture: use the phone camera until it is re-plugged. */
  @Volatile private var usbNoPicture = false

  private val work = Executors.newSingleThreadScheduledExecutor { Thread(it, "sidekick-capture") }
  // Background priority: an answer's model must win the CPU when the two meet.
  private val embedExec =
    Executors.newSingleThreadScheduledExecutor { task ->
      Thread({
        runCatching { Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND) }
        task.run()
      }, "sidekick-embed-frames")
    }
  private var monitor: ScheduledFuture<*>? = null
  private var retention: ScheduledFuture<*>? = null
  @Volatile private var embedScheduled = false
  private val budget = EmbedBudget()
  @Volatile private var avgEmbedMs = 3_000L
  /** What the small picture model costs a frame (a running average), and how long frames waited to be searchable. */
  @Volatile private var avgFastMs = 300L
  private val indexLag = IndexPace.Lag()
  @Volatile private var lastIndexLogAt = 0L
  @Volatile private var droppedForPace = 0
  private val sizeCache = HashMap<String, Long>()

  fun root(ctx: Context) = File(ctx.filesDir, "camera")
  private fun videoDir(ctx: Context) = File(root(ctx), "video")
  private fun framesDir(ctx: Context) = File(root(ctx), "frames")
  private fun stillsDir(ctx: Context) = File(root(ctx), "stills")
  private fun pendingDir(ctx: Context) = File(root(ctx), "pending").apply { mkdirs() }
  private fun thumbsDir(ctx: Context) = File(root(ctx), "thumbs")
  private fun liveDir(ctx: Context) = File(ctx.cacheDir, "camera-live").apply { mkdirs() }

  /** New settings; applied now if the camera is running (the camera restarts briefly). */
  @Synchronized
  fun configure(cfg: CaptureConfig) {
    val changed = cfg != config
    config = cfg
    dedupe.threshold = cfg.dedupeThreshold
    dedupe.maxGapMs = cfg.keyframeMaxGapSec * 1000L
    sampler.windowMs = CaptureProfile.windowMs(cfg.lowPower)
    if (changed && running) {
      work.execute {
        governor.reset()
        rates = null
        checkDevice()
      }
    }
  }

  /** Called by the foreground service (camera type) once it runs. */
  @Synchronized
  fun start(ctx: Context) {
    if (running) return
    val c = ctx.applicationContext
    app = c
    running = true
    startedAt = System.currentTimeMillis()
    framesKept = 0
    framesSeen = 0
    openTries = 0
    sampler.reset()
    ring.clear()
    glances?.restart()
    prevSignature = null
    lastSamplerLogAt = 0L
    governor.reset()
    rates = null
    // USB camera plugged in or out while filming: switch camera (USB first, else the phone's).
    usbNoPicture = false
    UsbCameras.onSource = { src ->
      if (src != null) usbNoPicture = false
      if (running && config.source != "phone") work.execute {
        if (src == null && activeSource == "usb") emit(mapOf("kind" to "lost", "reason" to "usb unplugged", "fallback" to "phone"))
        restartSource()
      }
    }
    work.execute {
      SegmentRecorder.cleanParts(videoDir(c))
      checkDevice()
      if (rates == null) restartSource()
    }
    monitor = work.scheduleWithFixedDelay({ safely { checkDevice() } }, 15, 15, TimeUnit.SECONDS)
    retention = work.scheduleWithFixedDelay({ safely { enforceRetention() } }, 5, 60, TimeUnit.SECONDS)
    // A window closes by time even when no newer frame comes to close it.
    flusher = work.scheduleWithFixedDelay({ safely { flushWindow(c) } }, 500, 500, TimeUnit.MILLISECONDS)
    scheduleEmbed(0)
    acquireWake(c)
    emit(mapOf("kind" to "status", "running" to true))
  }

  /** Pause or resume from the notification / a voice command (the service keeps running). */
  fun setUserPaused(p: Boolean) {
    if (userPaused == p) return
    userPaused = p
    if (running) work.execute { restartSource() }
    emit(mapOf("kind" to "status", "running" to running, "userPaused" to p))
  }

  /** Screen turned off ([off]) or the phone was unlocked: pauses only if filming while locked is off. */
  fun onScreen(off: Boolean) {
    val pause = off && !config.whileLocked
    if (pause == lockPaused) return
    lockPaused = pause
    if (running) work.execute { restartSource() }
  }

  @Synchronized
  private fun acquireWake(ctx: Context) {
    if (wakeLock?.isHeld == true) return
    val pm = ctx.getSystemService(PowerManager::class.java) ?: return
    // Renewed by the 15 s device check while filming; the timeout is a safety net if stop is missed.
    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sidekick:camera").apply {
      setReferenceCounted(false)
      acquire(WAKE_MS)
    }
  }

  @Synchronized
  private fun releaseWake() {
    runCatching { wakeLock?.takeIf { it.isHeld }?.release() }
    wakeLock = null
  }

  @Synchronized
  fun stop() {
    if (!running) return
    running = false
    monitor?.cancel(false)
    retention?.cancel(false)
    flusher?.cancel(false)
    UsbCameras.onSource = null
    work.execute {
      stopSource()
      activeSource = null
      safely { app?.let { flushWindow(it, all = true) } }
      ring.clear()
      prevSignature = null
    }
    embedExec.execute { FastEmbedder.unload() }
    releaseWake()
    lockPaused = false
    emit(mapOf("kind" to "status", "running" to false))
  }

  fun status(): Map<String, Any?> {
    val r = rates
    return mapOf(
      "running" to running,
      "source" to config.source,
      "activeSource" to activeSource,
      "paused" to (r?.paused ?: false),
      "sampleFps" to (r?.sampleFps ?: config.sampleFps).toDouble(),
      "videoFps" to (r?.videoFps ?: config.videoFps),
      "recording" to (running && r?.recordVideo == true && !videoBlockedForSpace && r?.paused != true),
      "reason" to r?.reason,
      "videoBlockedForSpace" to videoBlockedForSpace,
      "framesSeen" to framesSeen,
      "framesKept" to framesKept,
      "userPaused" to userPaused,
      "lockPaused" to lockPaused,
      "pendingEmbeds" to (app?.let { pendingDir(it).list()?.size } ?: 0),
      "startedAt" to if (running) startedAt else null,
    )
  }

  // --- camera ---------------------------------------------------------------------------------

  /** On [work]. Stops the current source and starts one at the current rates (unless paused). */
  private fun restartSource() {
    val ctx = app ?: return
    stopSource()
    // The fast embedder starts afresh with the camera: its session is opened again on the next frame.
    embedExec.execute { FastEmbedder.unload() }
    if (!running) return
    val r = rates ?: ThrottlePolicy.rates(config.sampleFps, config.videoFps, config.recordVideo, DeviceState()).also { rates = it }
    if (r.paused || !CaptureLogicLock.shouldFilm(userPaused, lockPaused)) return
    val cfg = config
    val usb = if (cfg.source != "phone" && !usbNoPicture) runCatching { usbSourceFactory(ctx, cfg, r) }.getOrNull() else null
    val src = usb ?: PhoneCameraSource(ctx, cfg, r)
    val now = if (usb != null) "usb" else "phone"
    if (cfg.source == "usb" && usb == null && activeSource != "phone") emit(mapOf("kind" to "lost", "reason" to "no usb camera", "fallback" to "phone"))
    activeSource = now
    if (r.recordVideo && !videoBlockedForSpace) {
      val rec = SegmentRecorder(videoDir(ctx), r.videoFps, cfg.videoBitrate, cfg.segmentSec * 1000L, cfg.codec) { seg -> onSegment(seg) }
      recorder = rec
      src.videoSink = rec
    }
    src.onLost = { reason ->
      work.execute {
        if (source !== src) return@execute // an older source, already replaced
        if (reason == UsbCameraAdapter.NO_PICTURE) {
          // Open but silent: film with the phone camera until the USB camera is plugged in again.
          usbNoPicture = true
          emit(mapOf("kind" to "lost", "reason" to "usb no picture", "fallback" to "phone"))
          activeSource = "phone" // so the restart doesn't report it again as unplugged
          restartSource()
        } else {
          openFailed(src, reason)
        }
      }
    }
    source = src
    sourceFrames = 0
    // Opened with no error but no picture either: the same as a failed open.
    firstFrameCheck?.cancel(false)
    firstFrameCheck = work.schedule({
      if (running && source === src && sourceFrames == 0) openFailed(src, "no picture from the camera")
    }, OpenRetry.FIRST_FRAME_MS, TimeUnit.MILLISECONDS)
    Log.i(TAG, "camera source $now: sample ${r.sampleFps} fps, video ${if (r.recordVideo) "${r.videoFps} fps ${cfg.videoHeight}p ${cfg.videoBitrate / 1000} kbit/s" else "off"}${if (cfg.lowPower) ", low power" else ""}")
    src.start { frame -> safely { onFrame(ctx, frame) } }
  }

  private fun stopSource() {
    source?.stop()
    source = null
    val rec = recorder
    recorder = null
    // The camera releases the encoder surface itself; close anyway in case it never does.
    if (rec != null) work.schedule({ rec.close() }, 2, TimeUnit.SECONDS)
  }

  /**
   * On [work]. The camera did not open, or sent nothing: try again after a growing wait; when the
   * tries are used up, stop and say so (the status goes off, so nothing shows the camera as on).
   */
  private fun openFailed(src: FrameSource, reason: String) {
    if (!running || source !== src) return
    val wait = OpenRetry.nextDelayMs(openTries)
    if (wait != null) {
      openTries++
      Log.w(TAG, "camera open failed ($reason): try $openTries in $wait ms")
      stopSource()
      work.schedule({ if (running && source == null) restartSource() }, wait, TimeUnit.MILLISECONDS)
      return
    }
    Log.w(TAG, "camera open failed ($reason): giving up after $openTries tries")
    stopSource()
    emit(mapOf("kind" to "lost", "reason" to "open failed: $reason"))
    // Off for real (the service too), so nothing goes on showing the camera as on.
    val ctx = app
    if (ctx != null) dev.sidekick.engine.ListenService.stopCamera(ctx) else stop()
  }

  private fun onSegment(seg: Segment) {
    Log.i(TAG, "video segment ${File(seg.path).name}")
    synchronized(sizeCache) { sizeCache.remove(File(seg.path).parent) }
  }

  // --- frames ---------------------------------------------------------------------------------

  /** On the source's frame thread. */
  private fun onFrame(ctx: Context, frame: Frame) {
    if (!running) return
    framesSeen++
    if (sourceFrames++ == 0) {
      openTries = 0
      firstFrameCheck?.cancel(false)
      // The camera is really on only now: JS says "Live camera on" on this, not on the start.
      if (framesSeen == 1) emit(mapOf("kind" to "status", "running" to true, "seeing" to true))
    }
    val bmp = frame.bitmap
    val at = frame.atMs
    val grid = lumaGrid(bmp)
    val sig = FrameDedupe.signature(grid)
    val (small, sw, sh) = lumaSmall(bmp)
    val sharp = Quality.sharpness(small, sw, sh)
    val motion = Quality.motion(prevSignature, sig)
    prevSignature = sig
    // Every sample is in the ring, kept as a memory or not: a question is shown what was in view
    // when the wake word was heard, which is rarely a kept frame.
    addToRing(bmp, at, sharp)
    addGlance(ctx, bmp, at, sig)
    val step = sampler.offer(Sample(at, sharp, Quality.dark(grid), motion, sig, bmp))
    step.dropped.forEach { runCatching { it.payload.recycle() } }
    step.keep?.let { commit(ctx, it) }
    logSampler()
  }

  /** Closes the sampler's window when its time is up (timer), or at once with [all] (stopping). */
  private fun flushWindow(ctx: Context, all: Boolean = false) {
    val s = (if (all) sampler.flushAll() else sampler.flushDue(System.currentTimeMillis())) ?: return
    commit(ctx, s)
  }

  /** Saves a kept frame (keyframe, small picture, maybe a full-size still) and queues it for embedding. */
  private fun commit(ctx: Context, kept: Sample<Bitmap>) {
    synchronized(commitLock) {
      val cfg = config
      val bmp = kept.payload
      // Phone storage full: frames are still seen live (questions, watches) but none is stored.
      val space = dev.sidekick.engine.StorageGuard.now(ctx)
      if (space == dev.sidekick.engine.StorageGuard.Level.FULL) {
        noteStorageFull()
        return
      }
      framesKept++
      val at = kept.at
      val bucket = HourBuckets.name(at)
      val key = File(File(framesDir(ctx), bucket).apply { mkdirs() }, "$at.jpg")
      writeJpeg(scaled(bmp, cfg.keyframeEdge), key, 75)
      val thumb = File(File(thumbsDir(ctx), bucket).apply { mkdirs() }, "$at.jpg")
      writeJpeg(scaled(bmp, THUMB_EDGE), thumb, 70)

      var stillPath: String? = null
      val r = rates
      // Under the reserve: no full-size stills (keyframes carry on). Not while an answer runs: reading
      // text takes seconds of CPU the model needs; the text is read from the still afterwards.
      val stillsAllowed = space == dev.sidekick.engine.StorageGuard.Level.OK
      if (stillsAllowed && !held() && cfg.ocrDetPath != null && cfg.ocrRecPath != null && cfg.ocrDictPath != null && r?.reason == null && at - lastOcrAt >= cfg.ocrEveryMs) {
        lastOcrAt = at
        val text = runCatching { Ocr.hasText(cfg.ocrDetPath, cfg.ocrRecPath, cfg.ocrDictPath, bmp) }.getOrDefault(false)
        if (text) {
          val still = File(File(stillsDir(ctx), bucket).apply { mkdirs() }, "$at.jpg")
          stillPath = still.absolutePath
          val src = source
          if (src == null) writeJpeg(bmp, still, 92)
          else src.takeStill(still) { ok -> if (!ok) safely { writeJpeg(bmp, still, 92) } }
        }
      }
      val usb = activeSource == "usb"
      val entry =
        Places.tag(
          JSONObject()
            .put("kind", "frame")
            // Version 2 adds the small picture, the sampler's quality numbers and where it came from.
            // Version 1 readers ignore what they don't know.
            .put("v", 2)
            .put("at", at)
            .put("path", key.absolutePath)
            .put("thumb", thumb.absolutePath)
            .put("ocrNeeded", stillPath != null)
            .put("stillPath", stillPath ?: JSONObject.NULL)
            .put("source", activeSource ?: cfg.source)
            .put("src", if (usb) "usb" else "phone")
            .put("lens", if (usb) "usb" else cfg.lens)
            .put("sharp", kept.sharp.toDouble())
            .put("dark", kept.dark.toDouble())
            .put("motion", kept.motion.toDouble())
            .put("wake", kept.pinned)
        )
      File(pendingDir(ctx), "$at.json").writeText(entry.toString())
      scheduleEmbed(0)
    }
  }

  @Volatile private var lastSamplerLogAt = 0L

  /** `[sampler] kept=K dropped=D reason=…` about once a minute (and at the first kept frame). */
  private fun logSampler() {
    val now = System.currentTimeMillis()
    if (sampler.kept == 0 || now - lastSamplerLogAt < 60_000) return
    lastSamplerLogAt = now
    val dropped = sampler.droppedRepeat + sampler.droppedBlurred
    Log.i(TAG, "[sampler] kept=${sampler.kept} dropped=$dropped reason=repeat:${sampler.droppedRepeat},blurred:${sampler.droppedBlurred} of $framesSeen")
    logGlances()
  }

  @Volatile private var lastFullEventAt = 0L

  /** Tells JS (at most hourly) that frames aren't stored for lack of space. */
  private fun noteStorageFull() {
    val now = System.currentTimeMillis()
    if (now - lastFullEventAt < HourBuckets.HOUR_MS) return
    lastFullEventAt = now
    Log.i(TAG, "storage full: frames not stored")
    emit(mapOf("kind" to "storage", "reason" to "full", "shortBytes" to 0L, "video" to false))
  }

  private fun addToRing(bmp: Bitmap, at: Long, sharp: Float) {
    val small = scaled(bmp, RING_EDGE)
    val out = ByteArrayOutputStream(64 * 1024)
    small.compress(Bitmap.CompressFormat.JPEG, 80, out)
    if (small !== bmp) small.recycle()
    val bytes = out.toByteArray()
    ring.add(at, bytes.size, sharp, bytes)
  }

  private fun addGlance(ctx: Context, bmp: Bitmap, at: Long, sig: FloatArray) {
    val g = glances ?: GlanceStore(File(ctx.cacheDir, "camera-glance")).also { glances = it }
    if (!g.due(at)) return
    val t0 = SystemClock.elapsedRealtime()
    val small = scaled(bmp, GlanceStore.EDGE)
    val out = ByteArrayOutputStream(32 * 1024)
    small.compress(Bitmap.CompressFormat.JPEG, GlanceStore.QUALITY, out)
    if (small !== bmp) small.recycle()
    safely { g.add(at, sig, out.toByteArray(), SystemClock.elapsedRealtime() - t0) }
    // A new view gets a picture vector (TinyCLIP), so a question can search the glances by what
    // they show, not only the kept frames (one per scene: 15 for a desk video where the keys were
    // in few, video_desk D1 8 Dec). Made in the background, never while a question is answered.
    if (config.fastVisionPath?.let { File(it).exists() } == true && g.wantVector(at, sig))
      embedExec.execute { safely { embedGlances(GLANCE_VEC_RUN) } }
  }

  /** Makes up to [max] waiting glance vectors (between [fromMs] and [toMs]); how many it made. */
  private fun embedGlances(max: Int, fromMs: Long = 0, toMs: Long = Long.MAX_VALUE, asked: Boolean = false): Int {
    val g = glances ?: return 0
    val fast = config.fastVisionPath?.takeIf { File(it).exists() } ?: return 0
    var made = 0
    while (made < max) {
      // In the background the question's model comes first; a question itself waits for these.
      if (!asked && held()) break
      val next = g.nextWanted(fromMs, toMs) ?: break
      val v = runCatching { FastEmbedder.embedImageFile(fast, FAST_THREADS, next.path) }
        .onFailure { Log.w(TAG, "[glance] embed failed: ${it.javaClass.simpleName}: ${it.message}") }
        .getOrNull() ?: continue
      g.putVector(next.at, v)
      made++
    }
    return made
  }

  /**
   * The glances between two times most like the picture vector [q] (a question in TinyCLIP's
   * space), best first, at most [k]: {at, path, change, sim}. Glances in the span still waiting
   * for a vector get one first (at most [GLANCE_VEC_CATCH_UP]), so what was just seen is searched.
   */
  fun glancesNear(q: FloatArray, fromMs: Long, toMs: Long, k: Int): List<Map<String, Any>> {
    val g = glances ?: return emptyList()
    val t0 = SystemClock.elapsedRealtime()
    val made = safely { embedGlances(GLANCE_VEC_CATCH_UP, fromMs, toMs, asked = true) } ?: 0
    val near = g.nearest(q, fromMs, toMs, k)
    Log.i(TAG, "[glance] search glances=${g.written} vectors=${g.vectors} caught up=$made waiting=${g.waiting()} nearest=${near.size} in ${SystemClock.elapsedRealtime() - t0} ms")
    return near.map { (x, sim) -> mapOf("at" to x.at, "path" to x.path, "change" to x.change.toDouble(), "sim" to sim.toDouble()) }
  }

  /** The glances between two times (at most [n], spread; all when [n] ≤ 0), oldest first: {at, path, change}. */
  fun glanceFrames(fromMs: Long, toMs: Long, n: Int): List<Map<String, Any>> {
    safely { logGlances() }
    val inside = glances?.between(fromMs, toMs) ?: emptyList()
    val picked =
      if (n <= 0 || inside.size <= n) inside
      else List(n) { i -> inside[(i * (inside.size - 1).toDouble() / (n - 1).coerceAtLeast(1)).toInt()] }.distinct()
    return picked.map { mapOf("at" to it.at, "path" to it.path, "change" to it.change.toDouble()) }
  }

  /** Cost of the glances: size per picture, per hour at one a second, and the CPU to scale and encode one. */
  private fun logGlances() {
    val g = glances ?: return
    if (g.written == 0L) return
    val (files, onDisk) = g.usage()
    val kb = g.bytes / 1024.0 / g.written
    Log.i(TAG, "[glance] written=${g.written} kb/frame=${"%.1f".format(kb)} mb/hour=${"%.0f".format(kb * 3600 / 1024)} encode ms/frame=${g.encodeMs / g.written} window=$files files ${onDisk / 1024} KB")
  }

  /** 32×18 brightness grid for [FrameDedupe]. */
  private fun lumaGrid(bmp: Bitmap): IntArray {
    val small = Bitmap.createScaledBitmap(bmp, 32, 18, true)
    val px = IntArray(32 * 18)
    small.getPixels(px, 0, 32, 0, 0, 32, 18)
    if (small !== bmp) small.recycle()
    return IntArray(px.size) {
      val p = px[it]
      ((p shr 16 and 0xff) * 299 + (p shr 8 and 0xff) * 587 + (p and 0xff) * 114) / 1000
    }
  }

  /** A [SHARP_EDGE] px brightness image (for sharpness), keeping the picture's shape. */
  private fun lumaSmall(bmp: Bitmap): Triple<IntArray, Int, Int> {
    val long = maxOf(bmp.width, bmp.height).coerceAtLeast(1)
    val k = SHARP_EDGE.toFloat() / long
    val w = (bmp.width * k).toInt().coerceAtLeast(3)
    val h = (bmp.height * k).toInt().coerceAtLeast(3)
    val small = Bitmap.createScaledBitmap(bmp, w, h, true)
    val px = IntArray(w * h)
    small.getPixels(px, 0, w, 0, 0, w, h)
    if (small !== bmp) small.recycle()
    return Triple(
      IntArray(px.size) {
        val p = px[it]
        ((p shr 16 and 0xff) * 299 + (p shr 8 and 0xff) * 587 + (p and 0xff) * 114) / 1000
      },
      w,
      h,
    )
  }

  // --- embedding ------------------------------------------------------------------------------

  private fun scheduleEmbed(delaySec: Long) {
    synchronized(this) {
      if (embedScheduled) return
      embedScheduled = true
    }
    embedExec.schedule({
      synchronized(this) { embedScheduled = false }
      val next = safely { embedPending() } ?: 30L
      if (next >= 0) scheduleEmbed(next)
    }, delaySec, TimeUnit.SECONDS)
  }

  /**
   * Embeds waiting frames one at a time (a photo takes 6 s on a cool Pixel 5, 70 s or more when it
   * is hot), stopping as soon as an answer or the wake word holds the CPU: a batch of four started
   * just before a question kept the answering model waiting for minutes (router 42 s instead of 11 s,
   * phone check 26 Nov). Returns seconds until the next try, or -1 if none wait.
   */
  private fun embedPending(): Long {
    val ctx = app ?: return -1
    var files = pendingDir(ctx).listFiles { f -> f.name.endsWith(".json") }?.sortedBy { it.name } ?: return -1
    if (files.isEmpty()) return -1
    files = trimQueue(files)
    val cfg = config
    val model = cfg.embedModelPath?.takeIf { File(it).exists() }
    // The fast model (small, a fraction of a second a frame) makes every frame searchable at once,
    // even while EmbeddingGemma waits for its CPU budget or for the chat model's memory.
    val fast = cfg.fastVisionPath?.takeIf { File(it).exists() }
    if (fast != null && EmbedGate.held(hold, holdUntil, System.currentTimeMillis())) return 5
    if (fast == null && model != null && !canEmbed(ctx)) return 5
    val started = System.currentTimeMillis()
    var done = 0
    var embedded = 0
    var fastDone = 0
    for (f in files.take(EMBED_RUN)) {
      // EmbeddingGemma's picture vector (seconds a frame) is never in the way of the small model's: only when
      // nothing else waits and the phone is charging (IndexPace). Searching never depends on it.
      val gemmaOk = model != null && canEmbed(ctx) && budget.mayStart(System.currentTimeMillis(), avgEmbedMs) &&
        (fast == null || IndexPace.bigVectorAllowed(files.size - done - 1, deviceState(ctx).charging, held()))
      // Without the fast model, behave as before: wait for the big model's turn.
      if (fast == null && model != null && !gemmaOk) break
      if (fast != null && EmbedGate.held(hold, holdUntil, System.currentTimeMillis())) break
      val e = runCatching { JSONObject(f.readText()) }.getOrNull()
      if (e == null || !File(e.optString("path")).exists()) {
        f.delete()
        continue
      }
      if (fast != null) {
        val tf = System.currentTimeMillis()
        val v2 = runCatching { FastEmbedder.embedImageFile(fast, FAST_THREADS, e.getString("path")) }
          .onFailure {
            // Said, and a fresh session next frame: a failure here used to vanish without a word.
            Log.w(TAG, "[frame] fast embed failed: ${it.javaClass.simpleName}: ${it.message}")
            FastEmbedder.unload()
          }
          .getOrNull()
        e.put("vec2", v2?.let { JSONArray().apply { it.forEach { x -> put(x) } } } ?: JSONObject.NULL)
        if (v2 != null) {
          fastDone++
          val took = System.currentTimeMillis() - tf
          avgFastMs = (avgFastMs * 3 + took) / 4
          // Capture to searchable: the frame is in the journal (and so in recall) once this run writes it.
          indexLag.record(System.currentTimeMillis() - e.optLong("at", tf))
          Log.i(TAG, "[frame] embedded in $took ms (fast)")
        }
      }
      val t1 = System.currentTimeMillis()
      val v = if (!gemmaOk) null else Embedder.embedImages(ctx, model!!, listOf(e.getString("path")), cfg.dims).firstOrNull()
      if (v != null) {
        val took1 = System.currentTimeMillis() - t1
        budget.record(System.currentTimeMillis(), took1)
        avgEmbedMs = (avgEmbedMs * 3 + took1) / 4
      }
      e.put("vector", v?.let { JSONArray().apply { it.forEach { x -> put(x.toDouble()) } } } ?: JSONObject.NULL)
      FrameJournal.append(ctx, e)
      f.delete()
      done++
      if (v != null) embedded++
    }
    val tookMs = System.currentTimeMillis() - started
    Log.i(TAG, "journaled $done frames ($embedded embedded, $fastDone fast) in $tookMs ms")
    paceSampler(ctx)
    logIndex(ctx, files.size - done)
    // Pace the work: a phone filming and embedding flat out was at 5 cores and hot within 5 minutes.
    // Idle for as long again (twice when already slowed for heat or battery) unless charging.
    val rest = EmbedPace.restSec(tookMs, embedded, charging = deviceState(ctx).charging, throttled = rates?.reason != null)
    if (fast != null) return if (files.size > done) maxOf(rest, 1L) else -1
    if (model != null && files.size > done && !budget.mayStart(System.currentTimeMillis(), avgEmbedMs)) {
      Log.i(TAG, "[frame] embed budget full: cores=${"%.1f".format(budget.coresUsed(System.currentTimeMillis()))}, $done waiting")
      return maxOf(rest, budget.waitMs(System.currentTimeMillis()) / 1000).coerceAtMost(30L)
    }
    return if (files.size > done && done > 0) rest else if (done == 0 && model != null) 5 else -1
  }

  /**
   * Keeps the queue of frames waiting for a vector short: when more wait than [IndexPace.MAX_QUEUE], the
   * ones most like their neighbour are dropped (their files too; the video still holds the footage), never
   * a wake-word frame or the newest. Returns the files that stay.
   */
  private fun trimQueue(files: List<File>): List<File> {
    if (files.size <= IndexPace.MAX_QUEUE) return files
    val queue = files.map { f ->
      val e = runCatching { JSONObject(f.readText()) }.getOrNull()
      IndexPace.Queued(e?.optLong("at") ?: 0L, e?.optDouble("motion", 0.0)?.toFloat() ?: 0f, e?.optBoolean("wake", false) ?: false)
    }
    val drop = IndexPace.drops(queue).toSet()
    if (drop.isEmpty()) return files
    for (i in drop) {
      val e = runCatching { JSONObject(files[i].readText()) }.getOrNull()
      e?.optString("path")?.takeIf { it.isNotEmpty() }?.let { File(it).delete() }
      e?.optString("thumb")?.takeIf { it.isNotEmpty() && it != "null" }?.let { File(it).delete() }
      files[i].delete()
    }
    droppedForPace += drop.size
    Log.i(TAG, "[index] queue over ${IndexPace.MAX_QUEUE}: dropped ${drop.size} most alike (total $droppedForPace)")
    return files.filterIndexed { i, _ -> i !in drop }
  }

  /** The sampler's window follows what the small model costs and the share of the CPU it may have now. */
  private fun paceSampler(ctx: Context) {
    val cfg = config
    val s = deviceState(ctx)
    val share = IndexPace.share(s.thermalStatus, s.batteryPct, s.charging, held())
    sampler.windowMs = IndexPace.windowMs(CaptureProfile.windowMs(cfg.lowPower), avgFastMs, share)
  }

  /** `[index] ...` about once a minute: the rate the pipeline can keep up with and how long frames wait. */
  private fun logIndex(ctx: Context, waiting: Int) {
    val now = System.currentTimeMillis()
    if (now - lastIndexLogAt < 60_000) return
    lastIndexLogAt = now
    val s = deviceState(ctx)
    val share = IndexPace.share(s.thermalStatus, s.batteryPct, s.charging, held())
    Log.i(
      TAG,
      "[index] sustainable=${"%.2f".format(IndexPace.sustainableFps(avgFastMs, share))} fps avgMs=$avgFastMs share=${"%.2f".format(share)} " +
        "window=${sampler.windowMs} ms waiting=$waiting lag p50=${indexLag.percentile(0.5f)} p95=${indexLag.percentile(0.95f)} ms dropped=$droppedForPace",
    )
  }

  /** Never the embedder beside the chat model on a small phone, and never while a question comes or is answered. */
  private fun canEmbed(ctx: Context): Boolean {
    val now = System.currentTimeMillis()
    if (EmbedGate.held(hold, holdUntil, now)) return false
    return EmbedGate.mayEmbed(hold, holdUntil, now, Embedder.mustBeAlone(ctx), Engines.llm(ctx).loaded != null)
  }

  private fun held() = EmbedGate.held(hold, holdUntil, System.currentTimeMillis())

  // --- wake-time frames -----------------------------------------------------------------------

  /**
   * The wake word was heard at [atMs]: the frame at that time is kept as a memory, background
   * work (embedding, reading text) stops so the question's model has the CPU, and [framesAt]
   * knows what to show. Called by the listening loop the moment the word is heard.
   */
  fun markWake(atMs: Long = System.currentTimeMillis()) {
    lastWakeAt = atMs
    questionComing()
    if (!running) {
      Log.i(TAG, "[wake] mark at $atMs, frames=0")
      return
    }
    sampler.pin(atMs)
    Log.i(TAG, "[wake] mark at $atMs, frames=${ring.between(atMs - 3_000, atMs).size}")
  }

  /**
   * About [n] frames for a question whose wake word was heard at [atMs] (0 = the last wake): from
   * just before it to a few seconds after, so they show what the person was looking at while they
   * asked, not what the camera sees when the answer starts. From the ring while the camera runs;
   * else the nearest keyframes. Written to files for the model; oldest first.
   */
  fun framesAt(ctx: Context, atMs: Long, n: Int): List<Map<String, Any>> {
    val at = if (atMs > 0) atMs else lastWakeAt.takeIf { it > 0 } ?: System.currentTimeMillis()
    val fromRing = if (running) ring.around(at, n) else emptyList()
    val out =
      if (fromRing.isNotEmpty()) fromRing.map { mapOf("at" to it.at, "path" to materialize(ctx, it.at, it.payload)) }
      else framesAround(ctx, at, n, 1_000)
    Log.i(TAG, "[wake] frames at $at n=${out.size} from=${if (fromRing.isNotEmpty()) "ring" else "keyframes"}")
    return out
  }

  /** The ring's frames between [fromMs] and [toMs] (at most [n], spread), written to files, oldest first. */
  fun ringFrames(ctx: Context, fromMs: Long, toMs: Long, n: Int): List<Map<String, Any>> {
    val inside = ring.between(fromMs, toMs)
    val picked =
      if (n <= 0) emptyList()
      else if (inside.size <= n) inside
      else List(n) { i -> inside[(i * (inside.size - 1).toDouble() / (n - 1).coerceAtLeast(1)).toInt().coerceIn(0, inside.size - 1)] }.distinct()
    return picked.map { mapOf("at" to it.at, "path" to materialize(ctx, it.at, it.payload)) }
  }

  /** Writes a ring frame to a file the model can read (once; old ones are removed after 5 minutes). */
  private fun materialize(ctx: Context, at: Long, jpeg: ByteArray): String {
    val dir = liveDir(ctx)
    val f = File(dir, "ring_$at.jpg")
    if (!f.exists()) {
      val tmp = File(dir, "ring_$at.jpg.tmp")
      tmp.writeBytes(jpeg)
      tmp.renameTo(f)
    }
    val old = System.currentTimeMillis() - 5 * 60_000L
    dir.listFiles()?.forEach { x -> if ((x.name.startsWith("ring_") || x.name.startsWith("live_")) && x.lastModified() < old) x.delete() }
    return f.absolutePath
  }

  // --- device state ---------------------------------------------------------------------------

  /** On [work]. Reads heat / battery / memory and changes rates when needed. */
  private fun checkDevice() {
    val ctx = app ?: return
    if (!running) return
    wakeLock?.let { if (it.isHeld) it.acquire(WAKE_MS) }
    val s = deviceState(ctx)
    val cfg = config
    val wanted = ThrottlePolicy.rates(cfg.sampleFps, cfg.videoFps, cfg.recordVideo, s)
    val before = rates
    val now = governor.update(wanted, System.currentTimeMillis()) ?: return
    if (now == before) return
    rates = now
    if (before != null) {
      emit(
        mapOf(
          "kind" to "throttle",
          "from" to before.sampleFps.toDouble(),
          "to" to now.sampleFps.toDouble(),
          "videoFrom" to if (before.recordVideo) before.videoFps else 0,
          "videoTo" to if (now.recordVideo) now.videoFps else 0,
          "paused" to now.paused,
          "reason" to now.reason,
          "tempC" to s.tempC?.toDouble(),
          "batteryPct" to s.batteryPct,
        )
      )
    }
    restartSource()
  }

  fun deviceState(ctx: Context): DeviceState {
    val thermal =
      if (Build.VERSION.SDK_INT >= 29) ctx.getSystemService(PowerManager::class.java)?.currentThermalStatus ?: 0 else 0
    val battery = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
    val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
    val status = battery?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
    val temp = battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE) ?: Int.MIN_VALUE
    val mem = ActivityManager.MemoryInfo()
    (ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(mem)
    return DeviceState(
      thermalStatus = thermal,
      batteryPct = if (level >= 0 && scale > 0) level * 100 / scale else 100,
      charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL,
      lowMemory = mem.lowMemory,
      tempC = if (temp == Int.MIN_VALUE) null else temp / 10f,
    )
  }

  // --- storage --------------------------------------------------------------------------------

  /** On [work]: deletes old video (and stills past their keep period); keeps the reserve free. */
  private fun enforceRetention() {
    val ctx = app ?: return
    val cfg = config
    val stat = StatFs(ctx.filesDir.absolutePath)
    val reserve = if (cfg.reserveMb > 0) cfg.reserveMb * MB else Retention.recommendedReserve(stat.totalBytes)
    val buckets = buckets(ctx, "video", videoDir(ctx)) + buckets(ctx, "stills", stillsDir(ctx))
    val plan =
      Retention.plan(
        buckets,
        now = System.currentTimeMillis(),
        freeBytes = stat.availableBytes,
        reserveBytes = reserve,
        keepVideoMs = cfg.keepVideoHours * HourBuckets.HOUR_MS,
        maxVideoBytes = cfg.maxVideoMb * MB,
        keepStillsMs = cfg.keepStillsDays * 24 * HourBuckets.HOUR_MS,
      )
    plan.delete.forEach {
      File(it).deleteRecursively()
      synchronized(sizeCache) { sizeCache.remove(it) }
    }
    if (plan.delete.isNotEmpty()) Log.i(TAG, "freed ${plan.freedBytes / MB} MB (${plan.delete.size} hours)")
    val blocked = plan.stillShortBytes > 0
    if (blocked != videoBlockedForSpace) {
      videoBlockedForSpace = blocked
      if (running) restartSource()
    }
    val now = System.currentTimeMillis()
    if (blocked && now - lastStorageEventAt > HourBuckets.HOUR_MS) {
      lastStorageEventAt = now
      emit(mapOf("kind" to "storage", "reason" to "reserve", "shortBytes" to plan.stillShortBytes, "video" to false))
    } else if (!blocked && lastStorageEventAt != 0L) {
      lastStorageEventAt = 0L
      emit(mapOf("kind" to "storage", "reason" to "ok", "shortBytes" to 0L, "video" to true))
    }
  }

  private fun buckets(ctx: Context, kind: String, dir: File): List<Bucket> {
    val currentHour = HourBuckets.name(System.currentTimeMillis())
    return dir.listFiles()?.mapNotNull { d ->
      val start = HourBuckets.start(d.name) ?: return@mapNotNull null
      val path = d.absolutePath
      val bytes =
        if (d.name == currentHour) dirBytes(d)
        else synchronized(sizeCache) { sizeCache.getOrPut(path) { dirBytes(d) } }
      Bucket(kind, path, start, bytes)
    } ?: emptyList()
  }

  /** Total length of the closed segments under [dir] (from their names), in ms. */
  private fun recordedMs(dir: File): Long =
    dir.listFiles()?.sumOf { hour ->
      hour.listFiles()?.sumOf { f -> SegmentIndex.parse(f.name)?.let { it.second - it.first } ?: 0L } ?: 0L
    } ?: 0L

  private fun dirBytes(d: File): Long = d.listFiles()?.sumOf { if (it.isDirectory) dirBytes(it) else it.length() } ?: 0L

  /** Bytes per kind (video, stills, keyframes, waiting) plus free / total / reserve. */
  fun storageUsage(ctx: Context): Map<String, Any?> {
    val stat = StatFs(ctx.filesDir.absolutePath)
    val cfg = config
    return mapOf(
      "videoBytes" to dirBytes(videoDir(ctx)),
      // Hours of video on disk (closed segments), so JS can work out bytes per hour of filming
      // from this phone's own recording for the "keep video for" estimates.
      "videoRecordedMs" to recordedMs(videoDir(ctx)),
      // This phone can record HEVC (about half the size of AVC).
      "hevcEncoder" to runCatching { SegmentRecorder.canEncode("video/hevc") }.getOrDefault(false),
      "stillsBytes" to dirBytes(stillsDir(ctx)),
      "framesBytes" to dirBytes(framesDir(ctx)),
      "thumbsBytes" to dirBytes(thumbsDir(ctx)),
      "pendingBytes" to dirBytes(pendingDir(ctx)),
      "freeBytes" to stat.availableBytes,
      "totalBytes" to stat.totalBytes,
      "reserveBytes" to if (cfg.reserveMb > 0) cfg.reserveMb * MB else Retention.recommendedReserve(stat.totalBytes),
      "oldestVideoAt" to (videoDir(ctx).list()?.mapNotNull { HourBuckets.start(it) }?.minOrNull()),
    )
  }

  // --- queries --------------------------------------------------------------------------------

  /** Closed video segments between [fromMs] and [toMs] (a segment may start up to 10 min earlier than its folder's hour). */
  private fun segmentsBetween(ctx: Context, fromMs: Long, toMs: Long): List<Segment> {
    val root = videoDir(ctx)
    return HourBuckets.covering(fromMs, toMs, slackMs = 10 * 60_000).flatMap { b ->
      File(root, b).listFiles()?.mapNotNull { f -> SegmentIndex.parse(f.name)?.let { Segment(f.absolutePath, it.first, it.second) } }
        ?: emptyList()
    }
  }

  /** Closed video segments overlapping [fromMs, toMs], each with where to start and how long. */
  fun videoSegmentsBetween(ctx: Context, fromMs: Long, toMs: Long): List<Map<String, Any>> =
    SegmentIndex.between(segmentsBetween(ctx, fromMs, toMs), fromMs, toMs).map {
      mapOf("path" to it.path, "startMs" to it.startMs, "endMs" to it.endMs, "offsetMs" to it.offsetMs, "durationMs" to it.durationMs)
    }

  /**
   * One file of what happened between [fromMs] and [toMs], from [padBeforeMs] before it to a
   * couple of seconds after (segments joined without re-encoding). Play [path] from [offsetMs]
   * for [playMs]; [coveredFromMs] and [coveredToMs] are the part of the wanted time the video
   * really has, [partial] says it is less than asked (video deleted by the keep period, or the
   * camera off). Null when no video covers any of it: use the keyframes. Heavy: off the main thread.
   */
  fun clipBetween(ctx: Context, fromMs: Long, toMs: Long, padBeforeMs: Long): Map<String, Any>? {
    val plan = Clips.plan(segmentsBetween(ctx, fromMs - padBeforeMs, toMs + 2_000), fromMs, toMs, padBeforeMs) ?: return null
    val dir = File(ctx.cacheDir, "camera-clips")
    ClipStitcher.cleanOld(dir)
    val out = File(dir, "clip_${plan.coveredFromMs}_${plan.coveredToMs}.mp4")
    if (!out.exists() && ClipStitcher.stitch(plan, out) == 0) return null
    Log.i(TAG, "[clip] ${plan.segments.size} segments, play ${plan.playMs} ms from ${plan.offsetMs} partial=${plan.partial}")
    return mapOf(
      "path" to out.absolutePath,
      "fileStartMs" to plan.fileStartMs,
      "offsetMs" to plan.offsetMs,
      "playMs" to plan.playMs,
      "coveredFromMs" to plan.coveredFromMs,
      "coveredToMs" to plan.coveredToMs,
      "partial" to plan.partial,
    )
  }

  /** Up to [n] keyframes [spacingMs] apart around [atMs] (paths with times, oldest first). */
  fun framesAround(ctx: Context, atMs: Long, n: Int, spacingMs: Long): List<Map<String, Any>> {
    val reach = n * spacingMs + 60_000
    val files = keyframes(ctx, atMs - reach, atMs + reach)
    return FrameIndex.around(files.keys.toList(), atMs, n, spacingMs).map { mapOf("at" to it, "path" to files.getValue(it)) }
  }

  /** The newest [n] frames for a live question (oldest first); from keyframes if the camera is off. */
  fun latestFrames(ctx: Context, n: Int): List<Map<String, Any>> {
    // The sharpest of the last few seconds (a blurred frame made the model say "too blurry" every time).
    val fromRing = if (running) ring.sharpest(n, System.currentTimeMillis()) else emptyList()
    if (fromRing.isNotEmpty()) return fromRing.map { mapOf("at" to it.at, "path" to materialize(ctx, it.at, it.payload)) }
    val now = System.currentTimeMillis()
    val files = keyframes(ctx, now - 2 * HourBuckets.HOUR_MS, now)
    return FrameIndex.latest(files.keys.toList(), n).map { mapOf("at" to it, "path" to files.getValue(it)) }
  }

  private fun keyframes(ctx: Context, fromMs: Long, toMs: Long): Map<Long, String> {
    val out = HashMap<Long, String>()
    for (b in HourBuckets.covering(fromMs, toMs)) {
      File(framesDir(ctx), b).listFiles()?.forEach { f -> FrameIndex.parse(f.name)?.let { if (it in fromMs..toMs) out[it] = f.absolutePath } }
    }
    return out
  }

  // --- helpers --------------------------------------------------------------------------------

  private fun emit(body: Map<String, Any?>) {
    runCatching { listener?.invoke(body) }
  }

  private inline fun <T> safely(block: () -> T): T? =
    try {
      block()
    } catch (e: Throwable) {
      Log.w(TAG, "capture step failed", e)
      null
    }

  private fun scaled(bmp: Bitmap, edge: Int): Bitmap {
    val long = maxOf(bmp.width, bmp.height)
    if (long <= edge) return bmp
    val s = edge.toFloat() / long
    return Bitmap.createScaledBitmap(bmp, (bmp.width * s).toInt(), (bmp.height * s).toInt(), true)
  }

  private fun writeJpeg(bmp: Bitmap, f: File, quality: Int) {
    val tmp = File(f.parentFile, f.name + ".tmp")
    FileOutputStream(tmp).use { bmp.compress(Bitmap.CompressFormat.JPEG, quality, it) }
    tmp.renameTo(f)
  }
}

/** Embedded frames waiting for JS (JSON lines {kind:"frame", at, path, vector, ocrNeeded, stillPath, source, lat?, lon?}). */
object FrameJournal {
  private fun file(ctx: Context) = File(ctx.filesDir, "data/frames.jsonl").apply { parentFile?.mkdirs() }

  @Synchronized
  fun append(ctx: Context, entry: JSONObject) {
    file(ctx).appendText(entry.toString() + "\n")
  }

  /** Everything since the last drain (cleared). [max] caps a drain so JS can work in chunks. */
  @Synchronized
  fun drain(ctx: Context, max: Int = Int.MAX_VALUE): List<String> {
    val f = file(ctx)
    if (!f.exists()) return emptyList()
    val lines = f.readLines().filter { it.isNotBlank() }
    if (lines.size <= max) {
      f.delete()
      return lines
    }
    f.writeText(lines.drop(max).joinToString("\n", postfix = "\n"))
    return lines.take(max)
  }
}
