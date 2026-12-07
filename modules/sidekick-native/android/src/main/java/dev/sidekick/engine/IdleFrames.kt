package dev.sidekick.engine

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Choreographer
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.animated.NativeAnimatedModule
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.fabric.FabricUIManager
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.common.UIManagerType
import com.facebook.react.uimanager.events.EventDispatcherListener
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.lang.ref.WeakReference
import java.lang.reflect.Field
import java.util.Queue
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.atomic.AtomicBoolean

/**
 * No frames while nothing changes (requirement app-idle-cpu).
 *
 * React Native 0.88 keeps three Choreographer callbacks re-posting themselves every vsync while the
 * app is in front, with nothing to draw: Fabric's DISPATCH_UI callback (FabricUIManager's
 * DispatchUIFrameCallback ends with `finally { schedule(); }`), the batched-event callback
 * (FabricEventDispatcher) and Animated's callback (NativeAnimatedModule). On the Pixel 5 that cost
 * 4.86 s of CPU a minute on the main thread with the chat open and still, 0 frames drawn
 * (docs/phone-results-2026-12-04b.md).
 *
 * Upstream React Native fixed the first two behind experimental feature flags after 0.88
 * (facebook/react-native #58378, "stop re-arming the idle DISPATCH_UI Choreographer frame
 * callback", and #58376, "make the batched-event-dispatch frame callback one-shot", MIT). Those
 * patches change React Native's Java and C++ sources, which this app does not compile: it uses
 * the prebuilt react-android library, so a patch-package of the sources would change nothing.
 * This does the same from outside, through React Native's own public pause and resume calls:
 *
 * - After [QUIET_MS] with nothing pending (no mount items, pre-mount items or view commands in
 *   Fabric's queues, no C++ animation, no Animated operations or running Animated animations) the
 *   callbacks are paused with FabricUIManager.onHostPause, the event dispatcher's onHostPause
 *   (one-shot from then on, as #58376) and NativeAnimatedModule.onHostPause.
 * - Fabric's queues and Animated's operation queues are swapped (once, by reflection) for queues
 *   that report each item added, from any thread. A new item resumes the paused callbacks at once
 *   (FabricUIManager.onHostResume, NativeAnimatedModule.onHostResume), as #58378's onItemsQueued
 *   does. Events re-arm their own callback (FabricEventDispatcher.dispatchEvent).
 * - Going to the back and front is React Native's own pause and resume, untouched.
 *
 * If React Native's internals are not as expected (another version), or a feature flag that drives
 * animations from these callbacks every frame is on, nothing is changed and one line says why.
 */
internal class IdleFrames private constructor(
  private val fabric: FabricUIManager,
  private val dispatcher: Any,
  private val driveCxxAnimations: Field,
) : LifecycleEventListener, Choreographer.FrameCallback {
  /** Fabric's queues; swapped for reporting ones at the first pause (when they are empty). */
  private var fabricQueues: List<Queue<*>> =
    FABRIC_QUEUES.map { field(dispatcher, it).get(dispatcher) as Queue<*> }
  private var hooked = false
  private val logic = IdleFramesLogic(QUIET_MS * 1_000_000L)
  private val main = Handler(Looper.getMainLooper())
  private val wakePosted = AtomicBoolean(false)
  private val events = fabric.eventDispatcher as? LifecycleEventListener

  /** Set on the UI thread before the last look at the queues; read by [wake] after adding. */
  @Volatile private var parked = false
  @Volatile private var lastWork = 0L
  private var off = false

  private var animated: NativeAnimatedModule? = null
  private var animatedPending: (() -> Boolean)? = null
  private var ctxRef: WeakReference<ReactContext> = WeakReference(null)

  /** Work was queued (any thread). Unparks the callbacks when they are paused. */
  fun wake() {
    lastWork = System.nanoTime()
    if (!parked) return
    if (UiThreadUtil.isOnUiThread()) {
      unpark()
    } else if (wakePosted.compareAndSet(false, true)) {
      main.post {
        wakePosted.set(false)
        unpark()
      }
    }
  }

  private fun unpark() {
    if (off) return
    val w = logic.work(System.nanoTime())
    if (w.unpark) {
      parked = false
      fabric.onHostResume()
      animated?.onHostResume()
    }
    if (w.watch) Choreographer.getInstance().postFrameCallback(this)
  }

  override fun doFrame(frameTimeNanos: Long) {
    val f =
      try {
        logic.frame(System.nanoTime(), busy(), lastWork)
      } catch (e: Throwable) {
        // Not parked now (the watcher runs only then): React Native keeps its own schedule.
        Log.w(TAG, "idle frames: stopped (${e.javaClass.simpleName})")
        off = true
        return
      }
    when (f) {
      IdleFramesLogic.Frame.WATCH -> Choreographer.getInstance().postFrameCallback(this)
      IdleFramesLogic.Frame.PARK -> park()
      IdleFramesLogic.Frame.STOP -> Unit
    }
  }

  private fun park() {
    if (!hooked) {
      // Swapped here, not at the start: now nothing has been queued for a while, so no add is
      // under way on another thread while the queue changes.
      try {
        fabricQueues = FABRIC_QUEUES.map { hook(dispatcher, it) }
      } catch (e: Throwable) {
        // Nothing is paused yet: React Native keeps its own schedule.
        Log.w(TAG, "idle frames: stopped (${e.javaClass.simpleName})")
        off = true
        return
      }
      hooked = true
    }
    findAnimated()
    parked = true
    fabric.onHostPause()
    events?.onHostPause()
    animated?.onHostPause()
    // Something queued between the last look and `parked` above found parked false and did not
    // wake: look once more now that adders see it.
    val again =
      try {
        busy()
      } catch (e: Throwable) {
        // Never leave React Native paused: back to its own schedule for good.
        Log.w(TAG, "idle frames: stopped (${e.javaClass.simpleName})")
        off = true
        parked = false
        fabric.onHostResume()
        animated?.onHostResume()
        return
      }
    if (again) unpark()
  }

  private fun busy(): Boolean {
    for (q in fabricQueues) if (!q.isEmpty()) return true
    if (driveCxxAnimations.getBoolean(fabric)) return true
    if (animatedPending?.invoke() == true) return true
    return animated?.nodesManager?.hasActiveAnimations() == true
  }

  /** Animated's module once the app has made it: its operation queues report additions too. */
  private fun findAnimated() {
    if (animated != null) return
    val ctx = ctxRef.get() ?: return
    if (!ctx.hasNativeModule(NativeAnimatedModule::class.java)) return
    val module = ctx.getNativeModule(NativeAnimatedModule::class.java) ?: return
    try {
      val ops = listOf("operations", "preOperations").map { field(module, it).get(module)!! }
      val queues = ops.map { hook(it, "queue") }
      val peeked = ops.map { op -> op to field(op, "peekedOperation") }
      animatedPending = {
        queues.any { !it.isEmpty() } || peeked.any { (op, f) -> f.get(op) != null }
      }
      animated = module
    } catch (e: Throwable) {
      // Animated's callback then keeps its own schedule, as before; Fabric's still parks.
      Log.w(TAG, "idle frames: Animated left as it is (${e.javaClass.simpleName})")
      animated = null
      animatedPending = null
    }
  }

  private fun hook(owner: Any, name: String): Queue<*> = swapQueue(owner, name, main) { wake() }

  override fun onHostResume() {
    parked = false
    if (off) return
    if (logic.hostResumed(System.nanoTime())) Choreographer.getInstance().postFrameCallback(this)
  }

  override fun onHostPause() {
    parked = false
    logic.hostPaused()
    Choreographer.getInstance().removeFrameCallback(this)
  }

  override fun onHostDestroy() = onHostPause()

  /** A queue that says when something is added to it, from whatever thread adds. */
  private class ReportingQueue(private val added: () -> Unit) : ConcurrentLinkedQueue<Any>() {
    override fun offer(element: Any): Boolean {
      val r = super.offer(element)
      added()
      return r
    }

    override fun add(element: Any): Boolean = offer(element)

    override fun addAll(elements: Collection<Any>): Boolean {
      val r = super.addAll(elements)
      if (r) added()
      return r
    }
  }

  companion object {
    private const val TAG = "SidekickIdle"
    private val FABRIC_QUEUES = listOf("viewCommandMountItems", "mountItems", "preMountItems")

    /** Nothing pending for this long, then the callbacks pause (a few frames at 60 or 90 Hz). */
    const val QUIET_MS = 400L

    private var installedFor: WeakReference<ReactContext> = WeakReference(null)
    private val listening = AtomicBoolean(false)

    /** From the app screen's onCreate: installs on the current React instance and each later one. */
    fun attach(app: Application) {
      val host = (app as? ReactApplication)?.reactHost ?: return
      if (listening.compareAndSet(false, true)) {
        host.addReactInstanceEventListener(
          object : ReactInstanceEventListener {
            override fun onReactContextInitialized(context: ReactContext) {
              UiThreadUtil.runOnUiThread { install(context) }
            }
          },
        )
      }
      host.currentReactContext?.let { ctx -> UiThreadUtil.runOnUiThread { install(ctx) } }
    }

    private fun install(ctx: ReactContext) {
      if (installedFor.get() === ctx) return
      installedFor = WeakReference(ctx)
      try {
        val off =
          when {
            ReactNativeFeatureFlags.cxxNativeAnimatedEnabled() -> "cxxNativeAnimatedEnabled"
            ReactNativeFeatureFlags.useSharedAnimatedBackend() -> "useSharedAnimatedBackend"
            ReactNativeFeatureFlags.enableFabricCommitBranching() -> "enableFabricCommitBranching"
            else -> null
          }
        if (off != null) {
          Log.i(TAG, "idle frames: off ($off is on)")
          return
        }
        val fabric =
          UIManagerHelper.getUIManager(ctx, UIManagerType.FABRIC) as? FabricUIManager
            ?: run {
              Log.i(TAG, "idle frames: off (no Fabric)")
              return
            }
        val dispatcher = field(fabric, "mMountItemDispatcher").get(fabric)!!
        val drive = field(fabric, "mDriveCxxAnimations")
        drive.getBoolean(fabric)
        val g = IdleFrames(fabric, dispatcher, drive)
        g.ctxRef = WeakReference(ctx)
        fabric.eventDispatcher.addListener(EventDispatcherListener { g.wake() })
        // Calls onHostResume at once when the app is already in front.
        ctx.addLifecycleEventListener(g)
        Log.i(TAG, "idle frames: on (pause after ${QUIET_MS} ms with nothing pending)")
      } catch (e: Throwable) {
        Log.w(TAG, "idle frames: off (${e.javaClass.simpleName})")
      }
    }

    private fun field(owner: Any, name: String): Field {
      var c: Class<*>? = owner.javaClass
      while (c != null) {
        try {
          return c.getDeclaredField(name).apply { isAccessible = true }
        } catch (e: NoSuchFieldException) {
          c = c.superclass
        }
      }
      throw NoSuchFieldException(name)
    }

    /**
     * Puts a [ReportingQueue] in place of [owner]'s queue field [name], keeping what it held. An add
     * already under way on another thread may still land in the old queue: what lands there in the
     * next moments is moved over too.
     */
    @Suppress("UNCHECKED_CAST")
    private fun swapQueue(owner: Any, name: String, main: Handler, added: () -> Unit): Queue<*> {
      val f = field(owner, name)
      val old = f.get(owner) as Queue<Any>
      val q = ReportingQueue(added)
      f.set(owner, q)
      val move = Runnable {
        var moved = false
        while (true) {
          val item = old.poll() ?: break
          q.offer(item)
          moved = true
        }
        if (moved) added()
      }
      move.run()
      main.postDelayed(move, 50)
      main.postDelayed(move, 1000)
      return q
    }
  }
}

/** Found by Expo's autolinking by its name (…Package), like [EarlyLoadPackage]. */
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
