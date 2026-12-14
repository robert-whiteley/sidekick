package dev.sidekick.engine

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.util.Log

/**
 * Which connected audio device voice chat talks through (pure choice, unit-tested): a headset with
 * a microphone, if one is connected, so the chat goes through the earbuds and not the phone. LE
 * Audio first (clearer, lower power), then a classic Bluetooth call link (SCO), then a USB or
 * wired headset. Device types are AudioDeviceInfo.TYPE_* numbers.
 */
object HeadsetPick {
  const val BLE_HEADSET = 26
  const val BLE_BROADCAST = 30
  const val BLUETOOTH_SCO = 7
  const val USB_HEADSET = 22
  const val WIRED_HEADSET = 3

  private val ORDER = listOf(BLE_HEADSET, BLUETOOTH_SCO, USB_HEADSET, WIRED_HEADSET)

  /** The type to route to from the [available] communication device types, or null for the phone. */
  fun pick(available: List<Int>): Int? = ORDER.firstOrNull { it in available }

  /** Whether the type is a Bluetooth link that needs to be switched on for a call. */
  fun isBluetooth(type: Int) = type == BLE_HEADSET || type == BLUETOOTH_SCO
}

/**
 * Routes voice chat's microphone and voice through a connected headset, and puts everything back
 * when the chat ends. Android 12+ chooses the communication device; before that a Bluetooth
 * headset is brought up as a call link. Never touches audio outside a chat, and a failure only
 * means the phone's own mic and speaker are used.
 */
object Headset {
  private const val TAG = "SidekickHeadset"
  @Volatile private var routed = false
  @Volatile private var legacySco = false

  fun route(ctx: Context) {
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    try {
      if (Build.VERSION.SDK_INT >= 31) {
        val devices = am.availableCommunicationDevices
        val type = HeadsetPick.pick(devices.map { it.type }) ?: return
        val device = devices.firstOrNull { it.type == type } ?: return
        routed = am.setCommunicationDevice(device)
        Log.i(TAG, "voice chat routed to device type $type: $routed")
      } else if (am.isBluetoothScoAvailableOffCall) {
        val wired = am.getDevices(AudioManager.GET_DEVICES_INPUTS).map { it.type }
        val bluetooth = wired.contains(HeadsetPick.BLUETOOTH_SCO)
        if (bluetooth) {
          @Suppress("DEPRECATION") am.startBluetoothSco()
          @Suppress("DEPRECATION") am.isBluetoothScoOn = true
          legacySco = true
          routed = true
          Log.i(TAG, "voice chat routed to the Bluetooth call link")
        }
      }
    } catch (t: Throwable) {
      Log.w(TAG, "headset routing failed; using the phone", t)
    }
  }

  fun release(ctx: Context) {
    if (!routed) return
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    try {
      if (Build.VERSION.SDK_INT >= 31) am.clearCommunicationDevice()
      if (legacySco) {
        @Suppress("DEPRECATION") am.stopBluetoothSco()
        @Suppress("DEPRECATION") am.isBluetoothScoOn = false
        legacySco = false
      }
    } catch (t: Throwable) {
      Log.w(TAG, "headset release failed", t)
    }
    routed = false
  }
}
