package dev.sidekick.engine.integrations

import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import java.time.LocalDateTime
import java.time.Period
import java.time.ZoneId
import kotlin.reflect.KClass
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.json.JSONArray
import org.json.JSONObject

/**
 * Health Connect, read-only (JS: src/integrations/health.ts): steps, distance, sleep, heart rate
 * and workouts, read on the phone when the user asks and handed to JS as raw numbers. One read
 * permission per kind of data, asked the first time that kind is asked about. Nothing is written
 * to Health Connect, kept by Sidekick or sent anywhere.
 */
object Health {
  private const val PROVIDER = "com.google.android.apps.healthdata"

  val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

  /**
   * This build declares the Health Connect read permissions. 1.0.3 removes them (app.json
   * blockedPermissions) until Play's Health apps declaration is submitted; the feature then
   * hides itself (JS: health.ts healthOffered).
   */
  private fun declared(ctx: Context): Boolean =
    try {
      val info = ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.GET_PERMISSIONS)
      val req = info.requestedPermissions?.toSet() ?: emptySet()
      "android.permission.health.READ_STEPS" in req
    } catch (_: Exception) {
      false
    }

  /**
   * "ok", "needs_update" (Health Connect must be installed or updated), "unavailable", or
   * "not_declared" (this build has no Health Connect permissions).
   */
  fun status(ctx: Context): String =
    if (!declared(ctx)) "not_declared"
    else try {
      when (HealthConnectClient.getSdkStatus(ctx, PROVIDER)) {
        HealthConnectClient.SDK_AVAILABLE -> "ok"
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "needs_update"
        else -> "unavailable"
      }
    } catch (e: Exception) {
      "unavailable"
    }

  private fun record(type: String): KClass<out Record>? =
    when (type) {
      "steps" -> StepsRecord::class
      "distance" -> DistanceRecord::class
      "sleep" -> SleepSessionRecord::class
      "heart_rate" -> HeartRateRecord::class
      "workouts" -> ExerciseSessionRecord::class
      else -> null
    }

  private fun permission(type: String): String? = record(type)?.let { HealthPermission.getReadPermission(it) }

  suspend fun allowed(ctx: Context, type: String): Boolean {
    val p = permission(type) ?: return false
    if (status(ctx) != "ok") return false
    return HealthConnectClient.getOrCreate(ctx).permissionController.getGrantedPermissions().contains(p)
  }

  /** Health Connect's own permission screen for this one kind of data. */
  fun request(activity: Activity?, type: String, done: (Boolean) -> Unit) {
    val p = permission(type)
    val a = activity as? ComponentActivity
    if (p == null || a == null) return done(false)
    val held = arrayOfNulls<ActivityResultLauncher<Set<String>>>(1)
    val launcher =
      a.activityResultRegistry.register(
        "sidekick-health-${System.nanoTime()}",
        PermissionController.createRequestPermissionResultContract(),
      ) { granted ->
        held[0]?.unregister()
        done(granted.contains(p))
      }
    held[0] = launcher
    try {
      launcher.launch(setOf(p))
    } catch (e: Exception) {
      launcher.unregister()
      done(false)
    }
  }

  /** Raw data for [type] between [from] and [to] (ms), as JSON: {days:[…]} or {sessions:[…]}. */
  suspend fun read(ctx: Context, type: String, from: Long, to: Long): String {
    val client = HealthConnectClient.getOrCreate(ctx)
    val zone = ZoneId.systemDefault()
    val start = Instant.ofEpochMilli(from)
    val end = Instant.ofEpochMilli(to)
    val out = JSONObject()
    when (type) {
      "steps", "distance", "heart_rate" -> {
        val metrics =
          when (type) {
            "steps" -> setOf(StepsRecord.COUNT_TOTAL)
            "distance" -> setOf(DistanceRecord.DISTANCE_TOTAL)
            else -> setOf(HeartRateRecord.BPM_AVG, HeartRateRecord.BPM_MIN, HeartRateRecord.BPM_MAX)
          }
        val groups =
          client.aggregateGroupByPeriod(
            AggregateGroupByPeriodRequest(
              metrics = metrics,
              timeRangeFilter =
                TimeRangeFilter.between(LocalDateTime.ofInstant(start, zone), LocalDateTime.ofInstant(end, zone)),
              timeRangeSlicer = Period.ofDays(1),
            )
          )
        val days = JSONArray()
        for (g in groups) {
          val day = JSONObject().put("at", g.startTime.atZone(zone).toInstant().toEpochMilli())
          when (type) {
            "steps" -> g.result[StepsRecord.COUNT_TOTAL]?.let { day.put("steps", it) }
            "distance" -> g.result[DistanceRecord.DISTANCE_TOTAL]?.let { day.put("metres", it.inMeters) }
            else -> {
              g.result[HeartRateRecord.BPM_AVG]?.let { day.put("avg", it) }
              g.result[HeartRateRecord.BPM_MIN]?.let { day.put("min", it) }
              g.result[HeartRateRecord.BPM_MAX]?.let { day.put("max", it) }
            }
          }
          if (day.length() > 1) days.put(day)
        }
        out.put("days", days)
      }
      "sleep" -> {
        val rows =
          client.readRecords(ReadRecordsRequest(SleepSessionRecord::class, TimeRangeFilter.between(start, end))).records
        val sessions = JSONArray()
        for (r in rows) {
          val s =
            JSONObject().put("start", r.startTime.toEpochMilli()).put("end", r.endTime.toEpochMilli())
          val stages = JSONObject()
          for (st in r.stages) {
            val name =
              when (st.stage) {
                SleepSessionRecord.STAGE_TYPE_DEEP -> "deep"
                SleepSessionRecord.STAGE_TYPE_REM -> "rem"
                SleepSessionRecord.STAGE_TYPE_LIGHT -> "light"
                SleepSessionRecord.STAGE_TYPE_AWAKE,
                SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED,
                SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> "awake"
                else -> "asleep"
              }
            val minutes = (st.endTime.toEpochMilli() - st.startTime.toEpochMilli()) / 60000.0
            stages.put(name, stages.optDouble(name, 0.0) + minutes)
          }
          if (stages.length() > 0) s.put("stages", stages)
          sessions.put(s)
        }
        out.put("sessions", sessions)
      }
      "workouts" -> {
        val rows =
          client.readRecords(ReadRecordsRequest(ExerciseSessionRecord::class, TimeRangeFilter.between(start, end))).records
        val sessions = JSONArray()
        for (r in rows) {
          val s =
            JSONObject()
              .put("start", r.startTime.toEpochMilli())
              .put("end", r.endTime.toEpochMilli())
              .put("type", exercise(r.exerciseType))
          r.title?.let { if (it.isNotBlank()) s.put("title", it) }
          sessions.put(s)
        }
        out.put("sessions", sessions)
      }
    }
    return out.toString()
  }

  private fun exercise(type: Int): String =
    when (type) {
      ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walking"
      ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "running"
      ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "treadmill running"
      ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> "cycling"
      ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "stationary cycling"
      ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "hiking"
      ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "pool swimming"
      ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "open-water swimming"
      ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "yoga"
      ExerciseSessionRecord.EXERCISE_TYPE_PILATES -> "pilates"
      ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> "strength training"
      ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "weightlifting"
      ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "interval training"
      ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE -> "rowing machine"
      ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL -> "elliptical"
      ExerciseSessionRecord.EXERCISE_TYPE_DANCING -> "dancing"
      ExerciseSessionRecord.EXERCISE_TYPE_FOOTBALL_AMERICAN -> "american football"
      ExerciseSessionRecord.EXERCISE_TYPE_SOCCER -> "football"
      ExerciseSessionRecord.EXERCISE_TYPE_TENNIS -> "tennis"
      ExerciseSessionRecord.EXERCISE_TYPE_GOLF -> "golf"
      else -> "workout"
    }
}
