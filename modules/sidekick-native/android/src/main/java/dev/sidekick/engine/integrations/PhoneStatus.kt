package dev.sidekick.engine.integrations

import android.app.ActivityManager
import android.app.AlarmManager
import android.app.NotificationManager
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.location.LocationManager
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.wifi.WifiManager
import android.nfc.NfcAdapter
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.provider.Telephony
import android.telecom.TelecomManager
import android.telephony.TelephonyManager
import org.json.JSONArray
import org.json.JSONObject

/**
 * The phone's state, read when the user asks ("is Bluetooth on", "how much memory is free",
 * "what's my security patch"): everything an ordinary app may read, with no root and no special
 * access. One part at a time, as JSON; a reading the phone refuses is left out, and the JS side
 * says it could not be read (src/integrations/phone-status-logic.ts). Nothing is stored or sent.
 */
object PhoneStatus {
  /** The parts JS may ask for. */
  val PARTS = listOf("memory", "battery", "connections", "sound", "display", "device", "apps")

  fun read(ctx: Context, part: String): String {
    val o = JSONObject()
    try {
      when (part) {
        "memory" -> memory(ctx, o)
        "battery" -> battery(ctx, o)
        "connections" -> connections(ctx, o)
        "sound" -> sound(ctx, o)
        "display" -> display(ctx, o)
        "device" -> device(ctx, o)
        "apps" -> apps(ctx, o)
      }
    } catch (e: Exception) {
      // What was read so far is returned.
    }
    return o.toString()
  }

  /** One reading; a refusal (no permission on this Android) or a missing service leaves it out. */
  private inline fun JSONObject.reading(key: String, f: () -> Any?) {
    try {
      val v = f()
      if (v != null) put(key, v)
    } catch (e: Exception) {
      // Left out.
    }
  }

  private fun memory(ctx: Context, o: JSONObject) {
    val mi = ActivityManager.MemoryInfo()
    (ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(mi)
    o.put("ramTotal", mi.totalMem)
    o.put("ramFree", mi.availMem)
    o.put("lowMemory", mi.lowMemory)
  }

  /** The battery minutes left at a drain: charge in µAh, current in µA. Null when not sensible. Pure. */
  fun dischargeMs(chargeUah: Int, currentUa: Int): Long? {
    if (chargeUah <= 0 || currentUa == 0 || currentUa == Int.MIN_VALUE) return null
    val ms = chargeUah.toLong() * 3_600_000L / Math.abs(currentUa.toLong())
    return if (ms in 5 * 60_000L..7 * 86_400_000L) ms else null
  }

  private fun battery(ctx: Context, o: JSONObject) {
    val i = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val bm = ctx.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
    var charging = false
    if (i != null) {
      val level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
      val scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
      if (level >= 0 && scale > 0) o.put("level", level * 100 / scale)
      val status = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
      charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL
      o.put("charging", charging)
      o.put("full", status == BatteryManager.BATTERY_STATUS_FULL)
      o.put(
        "plugged",
        when (i.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)) {
          BatteryManager.BATTERY_PLUGGED_AC -> "a wall charger"
          BatteryManager.BATTERY_PLUGGED_USB -> "USB"
          BatteryManager.BATTERY_PLUGGED_WIRELESS -> "a wireless charger"
          else -> ""
        },
      )
      o.put(
        "health",
        when (i.getIntExtra(BatteryManager.EXTRA_HEALTH, 0)) {
          BatteryManager.BATTERY_HEALTH_GOOD -> "good"
          BatteryManager.BATTERY_HEALTH_OVERHEAT -> "overheating"
          BatteryManager.BATTERY_HEALTH_DEAD -> "dead"
          BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> "over voltage"
          BatteryManager.BATTERY_HEALTH_COLD -> "too cold"
          BatteryManager.BATTERY_HEALTH_UNSPECIFIED_FAILURE -> "failing"
          else -> ""
        },
      )
      val temp = i.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE)
      if (temp != Int.MIN_VALUE) o.put("tempC", temp / 10.0)
      // Charge cycles so far (Android 14+).
      val cycles = i.getIntExtra("android.os.extra.CYCLE_COUNT", -1)
      if (cycles > 0) o.put("cycles", cycles)
    }
    if (charging) {
      o.reading("chargeMsLeft") {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) bm.computeChargeTimeRemaining().takeIf { it > 0 } else null
      }
    } else {
      o.reading("dischargeMsLeft") {
        dischargeMs(
          bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER),
          bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_AVERAGE),
        )
      }
    }
    val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
    o.reading("saver") { pm.isPowerSaveMode }
    o.reading("thermal") { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) pm.currentThermalStatus else null }
  }

  /** TelephonyManager.NETWORK_TYPE_* as the generation people say. Pure. */
  fun generation(type: Int): String =
    when (type) {
      20 -> "5G"
      13, 19 -> "4G"
      3, 5, 6, 8, 9, 10, 12, 14, 15, 17 -> "3G"
      1, 2, 4, 7, 11, 16 -> "2G"
      else -> ""
    }

  private fun connections(ctx: Context, o: JSONObject) {
    val cr = ctx.contentResolver
    o.reading("airplane") { Settings.Global.getInt(cr, Settings.Global.AIRPLANE_MODE_ON, 0) == 1 }
    o.reading("bluetooth") {
      try {
        (ctx.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter?.isEnabled
      } catch (e: SecurityException) {
        Settings.Global.getInt(cr, "bluetooth_on") == 1
      }
    }
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    o.reading("bluetoothAudio") {
      val names = JSONArray()
      val seen = HashSet<String>()
      for (d in am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
        if (!isBluetooth(d.type)) continue
        val name = d.productName?.toString()?.trim().orEmpty()
        if (name.isNotEmpty() && seen.add(name)) names.put(name)
      }
      names
    }
    // Other connected devices (watches, trackers): only with the Nearby devices permission, which
    // is asked the first time the user says "turn Bluetooth on" (Android 12+).
    o.reading("bluetoothDevices") {
      val allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
        ctx.checkSelfPermission("android.permission.BLUETOOTH_CONNECT") == android.content.pm.PackageManager.PERMISSION_GRANTED
      if (!allowed) null
      else {
        val names = JSONArray()
        val bt = ctx.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        for (d in bt.getConnectedDevices(android.bluetooth.BluetoothProfile.GATT)) {
          val name = d.name?.trim().orEmpty()
          if (name.isNotEmpty()) names.put(name)
        }
        names
      }
    }
    val wm = ctx.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    o.reading("wifi") { wm.isWifiEnabled }
    val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val caps = try { cm.getNetworkCapabilities(cm.activeNetwork) } catch (e: Exception) { null }
    val onWifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
    o.put(
      "network",
      when {
        caps == null -> "none"
        onWifi -> "wifi"
        caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "mobile"
        caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
        else -> "other"
      },
    )
    if (caps != null) {
      o.put("internet", caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))
      o.put("vpn", caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN))
    }
    if (onWifi) {
      @Suppress("DEPRECATION")
      val info = try { wm.connectionInfo } catch (e: Exception) { null }
      if (info != null) {
        // The name is given only with the location permission and location on; else a placeholder.
        @Suppress("DEPRECATION")
        val ssid = info.ssid?.trim('"').orEmpty()
        if (ssid.isNotEmpty() && ssid != "<unknown ssid>") o.put("wifiName", ssid)
        // 0 (weakest) to 4.
        @Suppress("DEPRECATION")
        o.reading("wifiBars") { WifiManager.calculateSignalLevel(info.rssi, 5) }
      }
    }
    val tm = ctx.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
    o.reading("sim") { tm.simState == TelephonyManager.SIM_STATE_READY }
    o.reading("mobileData") { tm.isDataEnabled }
    // Needs the basic phone state permission (Android 13+); refused, it is left out.
    o.reading("mobileType") { generation(tm.dataNetworkType).takeIf { it.isNotEmpty() } }
    o.reading("carrier") { tm.networkOperatorName?.takeIf { it.isNotBlank() } }
    o.reading("simCarrier") { tm.simOperatorName?.takeIf { it.isNotBlank() } }
    o.reading("roaming") { tm.isNetworkRoaming }
    o.reading("nfc") {
      val nfc = NfcAdapter.getDefaultAdapter(ctx)
      if (nfc == null) "none" else if (nfc.isEnabled) "on" else "off"
    }
    o.reading("location") {
      val lm = ctx.getSystemService(Context.LOCATION_SERVICE) as LocationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) lm.isLocationEnabled
      else lm.isProviderEnabled(LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
    }
    o.reading("dataSaver") { cm.restrictBackgroundStatus == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED }
    o.reading("saver") { (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isPowerSaveMode }
    o.reading("dnd") { dnd(ctx) }
  }

  private fun isBluetooth(type: Int): Boolean =
    type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
      type == AudioDeviceInfo.TYPE_HEARING_AID || type == 26 || type == 27 // BLE headset, BLE speaker

  private fun dnd(ctx: Context): String =
    when ((ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).currentInterruptionFilter) {
      NotificationManager.INTERRUPTION_FILTER_ALL -> "off"
      NotificationManager.INTERRUPTION_FILTER_PRIORITY -> "on (priority only)"
      NotificationManager.INTERRUPTION_FILTER_NONE -> "on (total silence)"
      NotificationManager.INTERRUPTION_FILTER_ALARMS -> "on (alarms only)"
      else -> ""
    }

  private fun sound(ctx: Context, o: JSONObject) {
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val streams = listOf(
      "media" to AudioManager.STREAM_MUSIC,
      "ring" to AudioManager.STREAM_RING,
      "notification" to AudioManager.STREAM_NOTIFICATION,
      "alarm" to AudioManager.STREAM_ALARM,
      "call" to AudioManager.STREAM_VOICE_CALL,
    )
    val volumes = JSONObject()
    for ((name, s) in streams) {
      volumes.reading(name) { am.getStreamVolume(s) * 100 / am.getStreamMaxVolume(s).coerceAtLeast(1) }
    }
    o.put("volumes", volumes)
    o.reading("ringer") {
      when (am.ringerMode) {
        AudioManager.RINGER_MODE_SILENT -> "silent"
        AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
        else -> "ring"
      }
    }
    o.reading("dnd") { dnd(ctx) }
    o.reading("playing") { am.isMusicActive }
    o.reading("outputs") {
      val names = JSONArray()
      val seen = HashSet<String>()
      for (d in am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
        val kind = when {
          isBluetooth(d.type) -> "Bluetooth"
          d.type == AudioDeviceInfo.TYPE_WIRED_HEADSET || d.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES -> "wired headphones"
          d.type == AudioDeviceInfo.TYPE_USB_HEADSET || d.type == AudioDeviceInfo.TYPE_USB_DEVICE -> "USB audio"
          else -> continue
        }
        val name = d.productName?.toString()?.trim().orEmpty()
        val label = if (name.isNotEmpty() && kind != "wired headphones") "$name ($kind)" else kind
        if (seen.add(label)) names.put(label)
      }
      names
    }
    // 0 with none set, so that it differs from one that could not be read (left out).
    o.reading("nextAlarmAt") {
      (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).nextAlarmClock?.triggerTime ?: 0L
    }
  }

  private fun display(ctx: Context, o: JSONObject) {
    val cr = ctx.contentResolver
    o.reading("brightness") { (Settings.System.getInt(cr, Settings.System.SCREEN_BRIGHTNESS) * 100 / 255).coerceIn(0, 100) }
    o.reading("autoBrightness") {
      Settings.System.getInt(cr, Settings.System.SCREEN_BRIGHTNESS_MODE) == Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
    }
    o.reading("dark") {
      (ctx.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    }
    o.reading("autoRotate") { Settings.System.getInt(cr, Settings.System.ACCELEROMETER_ROTATION) == 1 }
    o.reading("timeoutMs") { Settings.System.getInt(cr, Settings.System.SCREEN_OFF_TIMEOUT) }
    o.reading("fontScale") { ctx.resources.configuration.fontScale.toDouble() }
  }

  /** An app's own name for its package, else the package name; "" for none. */
  private fun label(ctx: Context, pkg: String?): String {
    if (pkg.isNullOrBlank() || pkg == "android") return ""
    return try {
      val pm = ctx.packageManager
      pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) {
      pkg
    }
  }

  private fun device(ctx: Context, o: JSONObject) {
    o.put("maker", Build.MANUFACTURER)
    o.put("model", Build.MODEL)
    o.put("os", "Android ${Build.VERSION.RELEASE}")
    o.reading("securityPatch") { Build.VERSION.SECURITY_PATCH }
    o.put("uptimeMs", SystemClock.elapsedRealtime())
    val cr = ctx.contentResolver
    val pm = ctx.packageManager
    val defaults = JSONObject()
    defaults.reading("assistant") {
      label(ctx, Settings.Secure.getString(cr, "assistant")?.substringBefore('/')).takeIf { it.isNotEmpty() }
    }
    defaults.reading("keyboard") {
      label(ctx, Settings.Secure.getString(cr, Settings.Secure.DEFAULT_INPUT_METHOD)?.substringBefore('/')).takeIf { it.isNotEmpty() }
    }
    defaults.reading("browser") {
      val i = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com")).addCategory(Intent.CATEGORY_BROWSABLE)
      label(ctx, pm.resolveActivity(i, android.content.pm.PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName).takeIf { it.isNotEmpty() }
    }
    defaults.reading("home screen") {
      val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
      label(ctx, pm.resolveActivity(i, android.content.pm.PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName).takeIf { it.isNotEmpty() }
    }
    defaults.reading("phone") {
      label(ctx, (ctx.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).defaultDialerPackage).takeIf { it.isNotEmpty() }
    }
    defaults.reading("texts") { label(ctx, Telephony.Sms.getDefaultSmsPackage(ctx)).takeIf { it.isNotEmpty() } }
    o.put("defaults", defaults)
  }

  /** Apps with a home-screen icon and their versions: [{label, version}], by name. */
  private fun apps(ctx: Context, o: JSONObject) {
    val pm = ctx.packageManager
    val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val seen = HashSet<String>()
    val rows = ArrayList<Pair<String, String>>()
    for (ri in pm.queryIntentActivities(main, 0)) {
      val pkg = ri.activityInfo?.packageName ?: continue
      if (!seen.add(pkg)) continue
      val version = try { pm.getPackageInfo(pkg, 0).versionName ?: "" } catch (e: Exception) { "" }
      rows.add(ri.loadLabel(pm).toString() to version)
    }
    val out = JSONArray()
    for ((label, version) in rows.sortedBy { it.first.lowercase() }) {
      out.put(JSONObject().put("label", label).put("version", version))
    }
    o.put("apps", out)
  }
}
