package dev.sidekick.engine.camera.replay

import android.app.Activity
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.util.Log

/**
 * `adb shell am start -a dev.sidekick.debug.REPLAY --es file SK-WALK-01.mp4 [--ez loop false] [--ef speed 1.0] [--ef start 0]`
 * puts the file where the camera is; `--ez stop true` brings the real camera back. The file is a
 * name inside <app files>/replay or an absolute path. Exists only in debug builds (src/debug) and
 * also refuses to run unless the app itself is debuggable.
 */
class ReplayActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    try {
      if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE == 0) {
        Log.w(TAG, "[replay] refused: not a debuggable build")
        return
      }
      val x = intent.extras
      val req =
        ReplayLogic.parse(
          intent.getStringExtra("file"),
          if (x?.containsKey("loop") == true) intent.getBooleanExtra("loop", true) else null,
          if (x?.containsKey("speed") == true) intent.getFloatExtra("speed", 1f) else null,
          if (x?.containsKey("start") == true) intent.getFloatExtra("start", 0f) else null,
          if (x?.containsKey("stop") == true) intent.getBooleanExtra("stop", false) else null,
        )
      if (req == null) {
        Log.w(TAG, "[replay] nothing to do: pass --es file NAME or --ez stop true")
      } else if (req.stop) {
        ReplayControl.stop()
      } else {
        ReplayControl.start(this, req)?.let { Log.w(TAG, "[replay] $it") }
      }
    } finally {
      finish()
    }
  }

  private companion object {
    const val TAG = "SidekickReplay"
  }
}
