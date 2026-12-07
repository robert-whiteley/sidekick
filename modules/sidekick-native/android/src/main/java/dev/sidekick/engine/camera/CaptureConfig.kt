package dev.sidekick.engine.camera

/** Live capture settings from JS (all optional; defaults are the plan's Recommended values). */
data class CaptureConfig(
  /** "auto" (a USB camera when one is open, else the phone's; Recommended), "usb" or "phone". */
  val source: String = "auto",
  /** "back", "front", "wide" or "tele" (phone camera; a lens the phone lacks is the back one). */
  val lens: String = "back",
  /** Zoom on top of the lens (1 = the lens's own view). */
  val zoom: Float = 1f,
  /** Frames looked at per second (embedded unless near-identical). */
  val sampleFps: Float = 2f,
  val recordVideo: Boolean = true,
  val videoFps: Int = 10,
  val videoHeight: Int = 720,
  val segmentSec: Int = 3,
  /** ≈ 0.5 GB per hour at 720p 10 fps. */
  val videoBitrate: Int = 1_100_000,
  /** "avc" (plays everywhere) or "hevc" (about half the size, where the phone can encode it). */
  val codec: String = "avc",
  val keepVideoHours: Int = 48,
  /** 0 = no cap besides the free-space reserve. */
  val maxVideoMb: Long = 0,
  /** 0 = keep stills as long as their memories. */
  val keepStillsDays: Int = 0,
  /** 0 = Recommended: max(2 GB, 10 % of storage). */
  val reserveMb: Long = 0,
  /** Mean brightness-grid difference (0..1) below which a frame counts as a repeat. */
  val dedupeThreshold: Float = FrameDedupe.DEFAULT_THRESHOLD,
  /** A still scene still gets a keyframe this often. */
  val keyframeMaxGapSec: Int = (FrameDedupe.DEFAULT_GAP_MS / 1000).toInt(),
  /** Longest edge of stored keyframes. */
  val keyframeEdge: Int = 640,
  /** How many recent frames are kept for live questions. */
  val liveFrames: Int = 4,
  /** EmbeddingGemma 2 model (null: frames are journalled without a vector). */
  val embedModelPath: String? = null,
  val dims: Int = 256,
  /** PaddleOCR files (null: no text check). */
  val ocrDetPath: String? = null,
  val ocrRecPath: String? = null,
  val ocrDictPath: String? = null,
  /** The fast live-frame embedder's vision model (TinyCLIP int8 ONNX); null: no fast vectors. */
  val fastVisionPath: String? = null,
  /** Text check at most this often (ms). */
  val ocrEveryMs: Long = 2_000,
  /** Keep filming with the screen off / locked (Recommended); false pauses it until unlocked. */
  val whileLocked: Boolean = true,
  /** Low-power profile ([CaptureProfile]): a smaller analysis picture, longer sampler windows. */
  val lowPower: Boolean = false,
) {
  companion object {
    /**
     * The settings in [m] over [base]: a key left out keeps [base]'s value, a key sent as null
     * clears an optional path. The storage check sends only its keep periods and reserve; read
     * over the defaults, that dropped the model paths and the lens and rates, so the camera
     * restarted itself at 2 fps and journaled frames with no vectors, fast or big, for 35 min
     * (Pixel 5, 7 Dec 2026, app-live-camera-fast-vectors).
     */
    fun from(m: Map<String, Any?>?, base: CaptureConfig = CaptureConfig()): CaptureConfig {
      if (m == null) return base
      val d = base
      fun num(k: String) = (m[k] as? Number)
      fun str(k: String) = m[k] as? String
      return CaptureConfig(
        source = str("source") ?: d.source,
        lens = str("lens") ?: d.lens,
        zoom = num("zoom")?.toFloat()?.coerceIn(0.1f, 10f) ?: d.zoom,
        sampleFps = num("sampleFps")?.toFloat()?.coerceIn(0.1f, 10f) ?: d.sampleFps,
        recordVideo = m["recordVideo"] as? Boolean ?: d.recordVideo,
        videoFps = num("videoFps")?.toInt()?.coerceIn(1, 30) ?: d.videoFps,
        videoHeight = num("videoHeight")?.toInt()?.coerceIn(240, 2160) ?: d.videoHeight,
        segmentSec = num("segmentSec")?.toInt()?.coerceIn(1, 600) ?: d.segmentSec,
        videoBitrate = num("videoBitrate")?.toInt()?.coerceIn(100_000, 50_000_000) ?: d.videoBitrate,
        codec = str("codec") ?: d.codec,
        keepVideoHours = num("keepVideoHours")?.toInt()?.coerceAtLeast(1) ?: d.keepVideoHours,
        maxVideoMb = num("maxVideoMb")?.toLong()?.coerceAtLeast(0) ?: d.maxVideoMb,
        keepStillsDays = num("keepStillsDays")?.toInt()?.coerceAtLeast(0) ?: d.keepStillsDays,
        reserveMb = num("reserveMb")?.toLong()?.coerceAtLeast(0) ?: d.reserveMb,
        dedupeThreshold = num("dedupeThreshold")?.toFloat()?.coerceIn(0f, 1f) ?: d.dedupeThreshold,
        keyframeMaxGapSec = num("keyframeMaxGapSec")?.toInt()?.coerceAtLeast(1) ?: d.keyframeMaxGapSec,
        keyframeEdge = num("keyframeEdge")?.toInt()?.coerceIn(128, 2048) ?: d.keyframeEdge,
        liveFrames = num("liveFrames")?.toInt()?.coerceIn(1, 10) ?: d.liveFrames,
        embedModelPath = if (m.containsKey("embedModelPath")) str("embedModelPath") else d.embedModelPath,
        dims = num("dims")?.toInt() ?: d.dims,
        ocrDetPath = if (m.containsKey("ocrDetPath")) str("ocrDetPath") else d.ocrDetPath,
        ocrRecPath = if (m.containsKey("ocrRecPath")) str("ocrRecPath") else d.ocrRecPath,
        ocrDictPath = if (m.containsKey("ocrDictPath")) str("ocrDictPath") else d.ocrDictPath,
        fastVisionPath = if (m.containsKey("fastVisionPath")) str("fastVisionPath") else d.fastVisionPath,
        ocrEveryMs = num("ocrEveryMs")?.toLong()?.coerceAtLeast(200) ?: d.ocrEveryMs,
        whileLocked = m["whileLocked"] as? Boolean ?: d.whileLocked,
        lowPower = m["lowPower"] as? Boolean ?: d.lowPower,
      )
    }
  }
}
