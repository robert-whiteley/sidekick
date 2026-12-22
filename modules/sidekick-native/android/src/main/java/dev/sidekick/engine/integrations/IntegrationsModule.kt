package dev.sidekick.engine.integrations

import android.app.NotificationManager
import android.content.Context
import dev.sidekick.engine.NotificationCapture
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.launch

/** JS: src/integrations/native.ts. */
class IntegrationsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("No React context")

  private val activity get() = appContext.currentActivity

  override fun definition() = ModuleDefinition {
    Name("SidekickIntegrations")

    Function("isInstalled") { pkg: String -> Intents.isInstalled(context, pkg) }
    Function("setAlarm") { hour: Int, minute: Int, label: String, days: List<Int> -> Intents.setAlarm(context, activity, hour, minute, label, days) }
    Function("setTimer") { seconds: Int, label: String -> Intents.setTimer(context, activity, seconds, label) }
    Function("cancelTimer") { Intents.cancelTimer(context, activity) }
    Function("dismissTimer") { Intents.dismissTimer(context, activity) }
    Function("clockRinging") { NotificationHub.clockRinging(context) }
    Function("stopClockRinging") { NotificationHub.stopClockRinging(context) }
    Function("dismissAlarm") { hour: Int, minute: Int -> Intents.dismissAlarm(context, activity, hour, minute) }
    Function("snoozeAlarm") { Intents.snoozeAlarm(context, activity) }
    Function("showClock") { what: String -> Intents.showClock(context, activity, what) }
    Function("call") { number: String, direct: Boolean -> Intents.call(context, activity, number, direct) }
    Function("navigate") { destination: String, mode: String -> Intents.navigate(context, activity, destination, mode) }
    Function("openMessage") { app: String, number: String?, text: String ->
      Intents.openMessage(context, activity, app, number, text)
    }

    // Photos and files handed to another app (Share.kt); the person finishes in that app.
    Function("shareFiles") { paths: List<String>, mimes: List<String>, app: String, text: String, number: String? ->
      Share.shareFiles(context, activity, paths, mimes, app, text, number)
    }
    Function("emailFiles") { to: String, subject: String, body: String, paths: List<String>, mimes: List<String> ->
      Share.emailFiles(context, activity, to, subject, body, paths, mimes)
    }

    // Texts and call history, only while Sidekick is the default assistant (Telephony.kt).
    Function("telephonyStatus") { Telephony.status(context) }
    Function("readSms") { fromMs: Double, toMs: Double, max: Int, address: String ->
      Telephony.readSms(context, fromMs, toMs, max, address)
    }
    Function("sendSms") { number: String, text: String -> Telephony.sendSms(context, number, text) }
    Function("callLog") { fromMs: Double, toMs: Double, max: Int -> Telephony.callLog(context, fromMs, toMs, max) }

    // The calendar provider read directly, for when expo-calendar throws on one odd calendar (PhoneCalendar.kt).
    Function("calendarList") { PhoneCalendar.calendars(context) }
    Function("calendarEvents") { ids: List<String>, fromMs: Double, toMs: Double -> PhoneCalendar.events(context, ids, fromMs, toMs) }
    Function("calendarInsert") { calendarId: String, fields: String -> PhoneCalendar.insert(context, calendarId, fields) }
    Function("calendarDelete") { eventId: String -> PhoneCalendar.delete(context, eventId) }

    // Phone controls (PhoneControls.kt).
    Function("launchableApps") { PhoneControls.launchableApps(context) }
    Function("openApp") { pkg: String -> PhoneControls.openApp(context, activity, pkg) }
    // 1 = on, 0 = off, -1 = no torch (on: 1 on, 0 off, -1 toggle).
    Function("flashlight") { on: Int ->
      when (PhoneControls.flashlight(context, if (on < 0) null else on == 1)) { true -> 1; false -> 0; null -> -1 }
    }
    Function("volume") { dir: String, percent: Int -> PhoneControls.volume(context, dir, percent) }
    Function("streamVolume") { stream: String, dir: String, percent: Int ->
      PhoneControls.streamVolume(context, stream, dir, percent)
    }
    Function("setRinger") { mode: String, untilMs: Double? -> PhoneControls.setRinger(context, mode, (untilMs ?: 0.0).toLong()) }
    Function("setAutoRotate") { on: Boolean -> PhoneControls.setAutoRotate(context, on) }
    Function("setScreenTimeout") { seconds: Int -> PhoneControls.setScreenTimeout(context, seconds) }
    Function("requestBluetoothOn") { PhoneControls.requestBluetoothOn(context, activity) }
    Function("dndAccess") { PhoneControls.dndAccess(context) }
    Function("openDndAccess") { PhoneControls.openDndAccess(context, activity) }
    Function("setDnd") { on: Boolean, untilMs: Double -> PhoneControls.setDnd(context, on, untilMs.toLong()) }
    Function("canWriteSettings") { PhoneControls.canWriteSettings(context) }
    Function("openWriteSettings") { PhoneControls.openWriteSettings(context, activity) }
    Function("brightness") { PhoneControls.brightness(context) }
    Function("setBrightness") { percent: Int -> PhoneControls.setBrightness(context, percent) }
    Function("openPanel") { kind: String -> PhoneControls.openPanel(context, activity, kind) }
    Function("openCamera") { mode: String -> PhoneControls.openCamera(context, activity, mode) }
    Function("createNote") { title: String, text: String -> PhoneControls.createNote(context, activity, title, text) }
    Function("shareTargets") { PhoneControls.shareTargets(context) }
    Function("sendNote") { pkg: String, title: String, text: String ->
      PhoneControls.sendNote(context, activity, pkg, title, text)
    }
    Function("playFromSearch") { query: String, pkg: String, focus: String -> PhoneControls.playFromSearch(context, activity, query, pkg, focus) }
    // The phone's state, one part at a time, as JSON (PhoneStatus.kt): read when asked.
    Function("phoneStatus") { part: String -> PhoneStatus.read(context, part) }
    Function("isLocked") { PhoneControls.isLocked(context) }
    AsyncFunction("requestUnlock") { promise: Promise ->
      PhoneControls.requestUnlock(activity) { promise.resolve(it) }
    }.runOnQueue(expo.modules.kotlin.functions.Queues.MAIN)

    // Phone extras (PhoneExtras.kt): status, steps, screen time, clipboard, find my phone, links, share-in.
    Events("onShared", "onRecording", "onCall")
    // A ringing call, answered or declined by voice in hands-free mode (Calls.kt).
    Function("callsStatus") { Calls.status(context) }
    Function("callsWatch") { on: Boolean -> Calls.watch(context, on) { sendEvent("onCall", it) } }
    Function("callAnswer") { Calls.answer(context) }
    Function("callDecline") { Calls.decline(context) }
    Function("callVoiceHandling") { Calls.markVoiceHandling() }
    // "Say who's calling" (CallAnnounce.kt): on or off and its words in the app's language.
    Function("callerNameConfigure") { on: Boolean, line: String, unknown: String, lang: String ->
      CallAnnounce.configure(context, on, line, unknown, lang)
    }
    Function("chargeTimeRemaining") { PhoneExtras.chargeTimeRemaining(context) }
    Function("bootAt") { PhoneExtras.bootAt().toDouble() }
    Function("hasStepCounter") { PhoneExtras.hasStepCounter(context) }
    Function("activityAllowed") { PhoneExtras.activityAllowed(context) }
    AsyncFunction("stepCount") { promise: Promise -> PhoneExtras.stepCount(context) { promise.resolve(it) } }
      .runOnQueue(expo.modules.kotlin.functions.Queues.MAIN)
    Function("usageAccess") { PhoneExtras.usageAccess(context) }
    Function("openUsageAccess") { PhoneExtras.openUsageAccess(context, activity) }
    Function("screenTime") { from: Double, to: Double -> PhoneExtras.screenTime(context, from.toLong(), to.toLong()) }
    Function("clipboardText") { PhoneExtras.clipboardText(context) }
    Function("setClipboard") { text: String -> PhoneExtras.setClipboard(context, text) }
    Function("ringPhone") { seconds: Int -> PhoneExtras.ringPhone(context, seconds) }
    Function("stopRing") { PhoneExtras.stopRing(context) }
    Function("openLink") { url: String, pkg: String -> PhoneExtras.openLink(context, activity, url, pkg) }
    Function("takeShared") {
      PhoneExtras.noteIntent(context, activity?.intent)
      PhoneExtras.takeShared()
    }
    OnNewIntent { intent ->
      if (PhoneExtras.noteIntent(context, intent)) sendEvent("onShared", mapOf<String, Any>())
    }
    // Text selection menu (ProcessTextActivity): is the app still waiting for new text, and give it back.
    Function("processTextWaiting") { ProcessTextActivity.waiting() }
    Function("finishProcessText") { text: String? -> ProcessTextActivity.complete(text, activity) }

    // Shared recordings (Recordings.kt): transcribed on the phone in the background.
    OnCreate { dev.sidekick.engine.Recordings.onProgress = { sendEvent("onRecording", it) } }
    Function("recordingStart") { id: String, path: String -> dev.sidekick.engine.Recordings.start(context, id, path) }
    Function("recordingStatus") { id: String -> dev.sidekick.engine.Recordings.status(context, id) }
    Function("recordingLines") { id: String -> dev.sidekick.engine.Recordings.lines(context, id) }
    Function("recordingCancel") { id: String -> dev.sidekick.engine.Recordings.cancel(id) }
    Function("recordingForget") { id: String -> dev.sidekick.engine.Recordings.forget(context, id) }
    Function("recordingsUnfinished") { dev.sidekick.engine.Recordings.unfinished(context) }

    Function("notificationAccess") { NotificationCapture.accessGranted(context) }
    Function("openNotificationAccess") { NotificationCapture.openAccessSettings(context) }
    Function("messageThreads") { onlyMessages: Boolean -> NotificationHub.threads(context, onlyMessages) }
    // Which apps' notifications Sidekick may read (NotificationRules.kt), and clearing or
    // snoozing the ones it read out (NotificationHub.kt). Keys come from messageThreads.
    Function("notificationApps") { NotificationHub.apps(context) }
    Function("setNotificationAppBlocked") { pkg: String, blocked: Boolean ->
      NotificationRules.setBlocked(context, pkg, blocked)
    }
    Function("dismissNotifications") { keys: List<String> -> NotificationHub.dismiss(context, keys) }
    Function("snoozeNotifications") { keys: List<String>, minutes: Int -> NotificationHub.snooze(context, keys, minutes) }
    Function("replyToMessage") { key: String, text: String -> NotificationHub.reply(context, key, text) }
    Function("nowPlaying") { NotificationHub.nowPlaying(context) }
    Function("mediaSeek") { deltaMs: Double -> NotificationHub.seek(context, deltaMs.toLong()) }
    Function("mediaCommand") { cmd: String -> NotificationHub.media(context, cmd) }
    // Do Not Disturb: 1 = all allowed, 2 priority only, 3 none, 4 alarms only (0 = unknown).
    Function("interruptionFilter") {
      (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).currentInterruptionFilter
    }

    AsyncFunction("googleAuthorize") { scopes: List<String>, promise: Promise ->
      val a = activity ?: return@AsyncFunction promise.reject("E_NO_ACTIVITY", "Open Sidekick first", null)
      GoogleAuth.authorize(a, scopes, promise)
    }
    AsyncFunction("googleClearToken") { token: String, promise: Promise ->
      val a = activity ?: return@AsyncFunction promise.resolve(null)
      GoogleAuth.clearToken(a, token, promise)
    }

    // The user's own Tasker tasks, run by name (Tasker.kt).
    Function("taskerTasks") { Tasker.tasks(context) }
    Function("taskerRun") { name: String, input: String -> Tasker.run(context, name, input) }

    // Health Connect, read-only (Health.kt): one permission per kind of data, asked on first use.
    Function("healthStatus") { Health.status(context) }
    AsyncFunction("healthAllowed") { type: String, promise: Promise ->
      Health.scope.launch {
        try {
          promise.resolve(Health.allowed(context, type))
        } catch (e: Exception) {
          promise.resolve(false)
        }
      }
    }
    AsyncFunction("healthRequest") { type: String, promise: Promise ->
      Health.request(activity, type) { promise.resolve(it) }
    }.runOnQueue(expo.modules.kotlin.functions.Queues.MAIN)
    AsyncFunction("healthRead") { type: String, from: Double, to: Double, promise: Promise ->
      Health.scope.launch {
        try {
          promise.resolve(Health.read(context, type, from.toLong(), to.toLong()))
        } catch (e: Exception) {
          promise.reject("E_HEALTH", e.javaClass.simpleName, null)
        }
      }
    }

    OnActivityResult { act, payload -> GoogleAuth.onActivityResult(act, payload.requestCode, payload.data) }
  }
}
