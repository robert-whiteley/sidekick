package dev.sidekick.engine.camera

import android.content.Context
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/**
 * The live camera's wake-time frame functions, kept out of SidekickNativeModule.kt (one line there
 * registers them). The rest of the camera functions are still beside the others in that file.
 */
fun ModuleDefinitionBuilder.cameraFrameFunctions(context: () -> Context) {
  /** The wake word was heard (or push-to-talk began) at [atMs]: see [LiveCapture.markWake]. */
  Function("cameraMarkWake") { atMs: Double? -> LiveCapture.markWake(atMs?.toLong()?.takeIf { it > 0 } ?: System.currentTimeMillis()) }
  /** About [n] frames from around a question's wake time (0 = the last wake), as files; oldest first. */
  Function("cameraFramesAt") { atMs: Double, n: Int -> LiveCapture.framesAt(context(), atMs.toLong(), n) }
  /** Up to [n] of the last 30 s of frames between two times, spread, as files; oldest first. */
  Function("cameraRingFrames") { fromMs: Double, toMs: Double, n: Int -> LiveCapture.ringFrames(context(), fromMs.toLong(), toMs.toLong(), n) }
  /** One small picture a second from the last hour between two times (at most [n], spread; all when n <= 0): {at, path, change}. */
  Function("cameraGlances") { fromMs: Double, toMs: Double, n: Int -> LiveCapture.glanceFrames(fromMs.toLong(), toMs.toLong(), n) }
  /** The glances between two times most like a TinyCLIP vector [q], best first (at most [k]): {at, path, change, sim}. */
  AsyncFunction("cameraGlancesNear") { q: List<Double>, fromMs: Double, toMs: Double, k: Int ->
    LiveCapture.glancesNear(FloatArray(q.size) { q[it].toFloat() }, fromMs.toLong(), toMs.toLong(), k)
  }
  /** The lenses this phone really offers to apps: [{name: back|front|wide|tele, id, equivMm, facing}]. */
  Function("cameraLenses") { CameraLenses.list(context()) }
  /**
   * One file of what happened between two times, from a few seconds before (see [LiveCapture.clipBetween]);
   * null when the video no longer exists. Runs off the main thread.
   */
  AsyncFunction("cameraClipBetween") { fromMs: Double, toMs: Double, padBeforeMs: Double ->
    LiveCapture.clipBetween(context(), fromMs.toLong(), toMs.toLong(), padBeforeMs.toLong())
  }
}
