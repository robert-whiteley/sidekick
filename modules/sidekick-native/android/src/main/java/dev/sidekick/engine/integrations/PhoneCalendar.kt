package dev.sidekick.engine.integrations

import android.Manifest
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.database.Cursor
import android.provider.CalendarContract
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

/** What the calendar provider's numbers and strings mean, without the provider (unit tested). */
object CalendarLogic {
  /** CalendarContract.Calendars.CAL_ACCESS_*, as the word expo-calendar uses. */
  fun accessWord(level: Int?): String =
    when (level) {
      800 -> "root"
      700 -> "owner"
      600 -> "editor"
      500 -> "contributor"
      400 -> "override"
      300 -> "respond"
      200 -> "read"
      100 -> "freebusy"
      0 -> "none"
      else -> ""
    }

  /** Android's DURATION format for a repeating event (it has no end time of its own). */
  fun duration(startMs: Long, endMs: Long, allDay: Boolean): String {
    if (allDay) return "P${maxOf(1L, (endMs - startMs + 43_200_000L) / 86_400_000L)}D"
    return "P${maxOf(60L, (endMs - startMs) / 1000)}S"
  }

  /** RRULE for the repeats the app offers (daily, weekly, monthly, yearly); null for anything else. */
  fun rrule(repeat: String?): String? =
    when (repeat) {
      "daily" -> "FREQ=DAILY"
      "weekly" -> "FREQ=WEEKLY"
      "monthly" -> "FREQ=MONTHLY"
      "yearly" -> "FREQ=YEARLY"
      else -> null
    }

  /** The numbers in a "1,2,3" list, skipping anything else (a NULL column is an empty list). */
  fun ints(list: String?): List<Int> =
    (list ?: "").split(",").mapNotNull { it.trim().toIntOrNull() }
}

/**
 * The phone's calendar read straight from the calendar provider, for when expo-calendar fails: its
 * calendar list throws as a whole when one calendar (Google Tasks, Birthdays, another sync adapter's)
 * has an empty allowed-reminders, availability or attendee-types column. Here every column is read
 * on its own, a NULL is just missing and a row that cannot be read is skipped. Needs only the
 * calendar permissions; nothing is copied or sent. JS: src/integrations/calendar.ts.
 */
object PhoneCalendar {
  private fun granted(ctx: Context, perm: String) =
    ContextCompat.checkSelfPermission(ctx, perm) == PackageManager.PERMISSION_GRANTED

  private fun Cursor.str(name: String): String? =
    try {
      val i = getColumnIndex(name)
      if (i < 0 || isNull(i)) null else getString(i)
    } catch (_: Exception) {
      null
    }

  private fun Cursor.num(name: String): Long? =
    try {
      val i = getColumnIndex(name)
      if (i < 0 || isNull(i)) null else getLong(i)
    } catch (_: Exception) {
      null
    }

  /** JSON array of {id, title, accessLevel, visible, synced, primary, ownerAccount, sourceType, sourceName}. */
  fun calendars(ctx: Context): String {
    val out = JSONArray()
    if (!granted(ctx, Manifest.permission.READ_CALENDAR)) return out.toString()
    val columns = arrayOf(
      CalendarContract.Calendars._ID,
      CalendarContract.Calendars.CALENDAR_DISPLAY_NAME,
      CalendarContract.Calendars.ACCOUNT_NAME,
      CalendarContract.Calendars.ACCOUNT_TYPE,
      CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL,
      CalendarContract.Calendars.VISIBLE,
      CalendarContract.Calendars.SYNC_EVENTS,
      CalendarContract.Calendars.OWNER_ACCOUNT,
      "isPrimary",
    )
    val c = try {
      ctx.contentResolver.query(CalendarContract.Calendars.CONTENT_URI, columns, null, null, null)
    } catch (_: Exception) {
      // A phone without the isPrimary column: the same list without it.
      try {
        ctx.contentResolver.query(CalendarContract.Calendars.CONTENT_URI, columns.copyOf(columns.size - 1), null, null, null)
      } catch (_: Exception) {
        null
      }
    } ?: return out.toString()
    c.use {
      while (it.moveToNext()) {
        try {
          val id = it.num(CalendarContract.Calendars._ID) ?: continue
          val level = it.num(CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL)?.toInt()
          out.put(
            JSONObject()
              .put("id", id.toString())
              .put("title", it.str(CalendarContract.Calendars.CALENDAR_DISPLAY_NAME) ?: "")
              .put("accessLevel", CalendarLogic.accessWord(level))
              .put("visible", it.num(CalendarContract.Calendars.VISIBLE) != 0L)
              .put("synced", it.num(CalendarContract.Calendars.SYNC_EVENTS) == 1L)
              .put("primary", it.num("isPrimary") == 1L)
              .put("ownerAccount", it.str(CalendarContract.Calendars.OWNER_ACCOUNT) ?: JSONObject.NULL)
              .put("sourceType", it.str(CalendarContract.Calendars.ACCOUNT_TYPE) ?: JSONObject.NULL)
              .put("sourceName", it.str(CalendarContract.Calendars.ACCOUNT_NAME) ?: JSONObject.NULL),
          )
        } catch (_: Exception) {
          // This calendar only.
        }
      }
    }
    return out.toString()
  }

  /**
   * JSON array of {id, title, start, end, allDay, location, notes, calendarId, repeats} for the events
   * between [fromMs] and [toMs] in [ids] (repeats expanded, hidden calendars left out by the provider).
   */
  fun events(ctx: Context, ids: List<String>, fromMs: Double, toMs: Double): String {
    val out = JSONArray()
    val wanted = ids.mapNotNull { it.toLongOrNull() }
    if (wanted.isEmpty() || !granted(ctx, Manifest.permission.READ_CALENDAR)) return out.toString()
    val uri = CalendarContract.Instances.CONTENT_URI.buildUpon()
      .also {
        ContentUris.appendId(it, fromMs.toLong())
        ContentUris.appendId(it, toMs.toLong())
      }
      .build()
    val columns = arrayOf(
      CalendarContract.Instances.EVENT_ID,
      CalendarContract.Instances.TITLE,
      CalendarContract.Instances.BEGIN,
      CalendarContract.Instances.END,
      CalendarContract.Instances.ALL_DAY,
      CalendarContract.Instances.EVENT_LOCATION,
      CalendarContract.Instances.DESCRIPTION,
      CalendarContract.Instances.CALENDAR_ID,
      CalendarContract.Instances.RRULE,
      CalendarContract.Instances.ORIGINAL_ID,
      CalendarContract.Instances.AVAILABILITY,
    )
    val selection = "${CalendarContract.Instances.CALENDAR_ID} IN (${wanted.joinToString(",")})"
    val c = ctx.contentResolver.query(uri, columns, selection, null, "${CalendarContract.Instances.BEGIN} ASC")
      ?: return out.toString()
    c.use {
      while (it.moveToNext()) {
        try {
          val start = it.num(CalendarContract.Instances.BEGIN) ?: continue
          out.put(
            JSONObject()
              .put("id", (it.num(CalendarContract.Instances.EVENT_ID) ?: continue).toString())
              .put("title", it.str(CalendarContract.Instances.TITLE) ?: "")
              .put("start", start)
              .put("end", it.num(CalendarContract.Instances.END) ?: start)
              .put("allDay", it.num(CalendarContract.Instances.ALL_DAY) == 1L)
              .put("location", it.str(CalendarContract.Instances.EVENT_LOCATION) ?: "")
              .put("notes", it.str(CalendarContract.Instances.DESCRIPTION) ?: "")
              .put("calendarId", (it.num(CalendarContract.Instances.CALENDAR_ID) ?: 0L).toString())
              .put(
                "repeats",
                !it.str(CalendarContract.Instances.RRULE).isNullOrBlank() ||
                  it.num(CalendarContract.Instances.ORIGINAL_ID) != null,
              )
              // Shown as free (a transparent event): listed, but its time is not taken.
              .put(
                "free",
                it.num(CalendarContract.Instances.AVAILABILITY) ==
                  CalendarContract.Events.AVAILABILITY_FREE.toLong(),
              ),
          )
        } catch (_: Exception) {
          // This event only.
        }
      }
    }
    return out.toString()
  }

  /**
   * Adds an event to the calendar with that id and returns its id, or "" when the provider refused.
   * [fields] is JSON: {title, start, end (ms), allDay, location, timeZone, repeat (daily, weekly,
   * monthly, yearly or empty), remind (minutes before, -1 for none)}.
   */
  fun insert(ctx: Context, calendarId: String, fields: String): String {
    val cal = calendarId.toLongOrNull() ?: return ""
    if (!granted(ctx, Manifest.permission.WRITE_CALENDAR)) return ""
    val f = try {
      JSONObject(fields)
    } catch (_: Exception) {
      return ""
    }
    val title = f.optString("title")
    val startMs = f.optDouble("start")
    val endMs = f.optDouble("end")
    val allDay = f.optBoolean("allDay")
    val location = f.optString("location")
    val timeZone = f.optString("timeZone")
    val repeat = f.optString("repeat")
    val remindMin = f.optInt("remind", -1)
    if (startMs.isNaN() || endMs.isNaN()) return ""
    val start = startMs.toLong()
    val end = endMs.toLong()
    val rule = CalendarLogic.rrule(repeat)
    val values = ContentValues().apply {
      put(CalendarContract.Events.CALENDAR_ID, cal)
      put(CalendarContract.Events.TITLE, title)
      put(CalendarContract.Events.DTSTART, start)
      put(CalendarContract.Events.ALL_DAY, if (allDay) 1 else 0)
      // An all-day event is kept in UTC, as the calendar app does.
      put(CalendarContract.Events.EVENT_TIMEZONE, if (allDay) "UTC" else timeZone.ifBlank { "UTC" })
      if (location.isNotBlank()) put(CalendarContract.Events.EVENT_LOCATION, location)
      if (rule != null) {
        put(CalendarContract.Events.RRULE, rule)
        put(CalendarContract.Events.DURATION, CalendarLogic.duration(start, end, allDay))
      } else {
        put(CalendarContract.Events.DTEND, end)
      }
    }
    return try {
      val uri = ctx.contentResolver.insert(CalendarContract.Events.CONTENT_URI, values) ?: return ""
      val id = ContentUris.parseId(uri)
      if (remindMin >= 0) {
        try {
          ctx.contentResolver.insert(
            CalendarContract.Reminders.CONTENT_URI,
            ContentValues().apply {
              put(CalendarContract.Reminders.EVENT_ID, id)
              put(CalendarContract.Reminders.MINUTES, remindMin)
              put(CalendarContract.Reminders.METHOD, CalendarContract.Reminders.METHOD_ALERT)
            },
          )
        } catch (_: Exception) {
          // The event is saved without its reminder.
        }
      }
      id.toString()
    } catch (_: Exception) {
      ""
    }
  }

  /** Deletes the event with that id; true when a row went. */
  fun delete(ctx: Context, eventId: String): Boolean {
    val id = eventId.toLongOrNull() ?: return false
    if (!granted(ctx, Manifest.permission.WRITE_CALENDAR)) return false
    return try {
      ctx.contentResolver.delete(ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, id), null, null) > 0
    } catch (_: Exception) {
      false
    }
  }
}
