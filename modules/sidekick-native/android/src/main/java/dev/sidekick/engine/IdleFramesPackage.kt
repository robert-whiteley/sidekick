package dev.sidekick.engine

import android.app.Activity
import android.content.Context
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/**
 * Installs [IdleFrames] when the app's screen is created. Expo's autolinking finds a package only
 * in a file of its own name (…Package.kt) that imports expo.modules.core.interfaces.Package: a
 * package declared inside another file is never registered (held by __tests__/idle-cpu-test.ts).
 */
class IdleFramesPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> =
    listOf(
      object : ReactActivityLifecycleListener {
        override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
          IdleFrames.attach(activity.application)
        }
      },
    )
}
