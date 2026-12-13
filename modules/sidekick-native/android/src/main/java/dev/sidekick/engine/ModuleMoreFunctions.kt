package dev.sidekick.engine

import android.app.Activity
import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/**
 * Functions moved out of SidekickNativeModule.definition(): that one method must stay under the
 * JVM's 64 KB limit ("Method too large"), and it was full. Registered by one line there; add new
 * functions here, not there.
 */
fun ModuleDefinitionBuilder.moreFunctions(context: () -> Context, activity: () -> Activity?) {
  // Ask from the watch (WearRelay.kt): the answer's words (or why there are none) go back.
  Function("wearReply") { node: String, id: String, status: String, text: String ->
    WearRelay.send(context(), node, WearWire.reply(id, WearWire.status(status), text))
  }

  // Small JavaScript for exact sums, dates and units, in a QuickJS with nothing in it and a time
  // and memory limit (JsSandbox.kt). {ok, result} or {ok: false, error}.
  AsyncFunction("runJs") { code: String, timeoutMs: Int, memoryBytes: Int, promise: Promise ->
    JsSandbox.run(code, timeoutMs.toLong(), memoryBytes.toLong()) { promise.resolve(it) }
  }

  // Live captions (the captions screen, while it is in front): see Captions.kt.
  Function("captionsStart") { MicLoop.startCaptions(context()) }

  Function("captionsStop") { MicLoop.stopCaptions() }

  // A page that needs JavaScript: loaded in a browser view nobody sees, with nothing kept and
  // no way into the app, and its text handed back (PageRender.kt). Null when it can't be shown.
  AsyncFunction("renderPage") { url: String, userAgent: String, timeoutMs: Int, maxChars: Int, promise: Promise ->
    PageRender.render(context(), activity(), url, userAgent, timeoutMs, maxChars) {
      promise.resolve(it)
    }
  }

  // A video the user gave a link to, read in a player nobody sees (VideoPlayer.kt): captions and
  // pictures, nothing downloaded. The app asks (step) and reads back (poll); the page never calls.
  AsyncFunction("videoPlayerStart") { url: String, userAgent: String, script: String, timeoutMs: Int, promise: Promise ->
    VideoPlayer.start(context(), activity(), url, userAgent, script, timeoutMs) { promise.resolve(it) }
  }
  Function("videoPlayerStep") { name: String, args: String -> VideoPlayer.step(name, args) }
  AsyncFunction("videoPlayerPoll") { promise: Promise -> VideoPlayer.poll { promise.resolve(it) } }
  Function("videoPlayerStop") { VideoPlayer.stop() }

  // Subtitles for what the phone is playing (PlaybackCapture.kt): Android's capture prompt,
  // then lines as "onPlaybackLine". Resolves "started", "denied", "unsupported",
  // "no_mic_permission" or "failed".
  Function("playbackCaptureSupported") { PlaybackCapture.supported }
  AsyncFunction("playbackCaptureStart") { kind: String, dir: String, language: String, promise: expo.modules.kotlin.Promise ->
    PlaybackCapture.start(activity(), kind, dir, language) { promise.resolve(it) }
  }
  Function("playbackCaptureStop") { PlaybackCapture.stop(context(), "stopped") }
  OnActivityResult { _, payload -> PlaybackCapture.onResult(context(), payload.requestCode, payload.resultCode, payload.data) }

  // --- The Ask screen camera's lenses, zoom, focus and brightness (CameraReach.kt) ---
  AsyncFunction("askCameraInfo") { front: Boolean, lens: String, promise: Promise ->
    val owner = activity() as? androidx.lifecycle.LifecycleOwner
    dev.sidekick.engine.camera.CameraReach.withShared<Map<String, Any?>>(context(), owner, front, { promise.resolve(it) }) {
      dev.sidekick.engine.camera.CameraReach.abilities(context(), it, lens)
    }
  }

  AsyncFunction("askCameraApply") { front: Boolean, lens: String, zoom: Double, exposure: Int, steps: Int, promise: Promise ->
    val owner = activity() as? androidx.lifecycle.LifecycleOwner
    dev.sidekick.engine.camera.CameraReach.withShared<Boolean>(context(), owner, front, { promise.resolve(it == true) }) {
      dev.sidekick.engine.camera.CameraReach.apply(context(), it, lens, zoom, exposure, steps)
      true
    }
  }

  AsyncFunction("askCameraFocus") { front: Boolean, lens: String, x: Double, y: Double, promise: Promise ->
    val owner = activity() as? androidx.lifecycle.LifecycleOwner
    dev.sidekick.engine.camera.CameraReach.withShared<Boolean>(context(), owner, front, { promise.resolve(it == true) }) {
      val (sx, sy) = dev.sidekick.engine.camera.CameraReach.sensorPoint(x.toFloat(), y.toFloat(), it.cameraInfo.sensorRotationDegrees, front)
      dev.sidekick.engine.camera.CameraReach.focus(it, sx, sy)
      true
    }
  }

  // --- A photo's size and a part of it at full detail (closer-look.ts) ---
  Function("imageSize") { path: String ->
    ModelImage.size(path)?.let { (w, h) -> mapOf("width" to w, "height" to h) }
  }

  AsyncFunction("imageRegion") { path: String, x: Double, y: Double, w: Double, h: Double, maxEdge: Int, outPath: String ->
    ModelImage.region(path, x, y, w, h, maxEdge, outPath)
  }

}
